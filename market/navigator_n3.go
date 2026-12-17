package market

import (
	"errors"
	"math"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"trading_bot/data"
	"trading_bot/exchange"
)

// ErrNavigatorAdmission is returned when pinning another unique identity would exceed navigatorCacheMax.
var ErrNavigatorAdmission = errors.New("navigator: pinned stream budget exceeded")

// ErrNavigatorHealRequired is returned when a same-OpenTime closed-bar correction is seen (N3.2).
var ErrNavigatorHealRequired = errors.New("navigator: closed-bar correction requires heal")

// NavigatorApplyStatus is the live-notify outcome.
type NavigatorApplyStatus int

const (
	NavigatorApplyNone NavigatorApplyStatus = iota
	NavigatorApplyUpdated
	NavigatorApplyDuplicate
	NavigatorApplyIgnoredLate
	NavigatorApplyStaleEpoch
	NavigatorApplyHealRequired
	NavigatorApplyRebuilt
	NavigatorApplyBootstrapped
	NavigatorApplyInvalidSource
	navigatorApplyNeedNativeGroup
)

func (c *navigatorLayerCache) resetN3Locked() {
	c.holders = make(map[string]map[string]struct{})
	c.demand = make(map[string]int)
	c.pinned = make(map[string]struct{})
	c.liveUpdates.Store(0)
	c.liveIgnores.Store(0)
	c.bootstraps.Store(0)
	c.rebuilds.Store(0)
}

// NavigatorStreamSpec is one Price (or future osc) calculation identity plus engine settings.
type NavigatorStreamSpec struct {
	Key       string
	Symbol    string
	Interval  string
	Source    string
	Layer     string
	OscGen    int64
	Settings  NavigatorSettings
	TrendType string
}

// NavigatorPriceSpecs returns Price layer identities for enabled panes. Oscillator panes are ignored in N3.1.
func NavigatorPriceSpecs(symbol, interval string, panes map[string]NavigatorUISettings) []NavigatorStreamSpec {
	ui, ok := panes["price"]
	if !ok {
		for _, v := range panes {
			if v.Enabled && normalizeNavigatorSource(v.Source) == navigatorSourcePrice {
				ui = v
				ok = true
				break
			}
		}
	}
	if !ok || !ui.Enabled {
		return nil
	}
	ui = normalizeNavigatorUISettings(ui)
	if normalizeNavigatorSource(ui.Source) != navigatorSourcePrice {
		return nil
	}
	trendType := ui.TrendType
	if trendType == "" {
		trendType = NavigatorTrendWicks
	}
	var out []NavigatorStreamSpec
	add := func(layer string, swing int, style string) {
		if swing < 1 {
			return
		}
		digest := navigatorLayerSpecDigest(ui, swing, style, trendType)
		out = append(out, NavigatorStreamSpec{
			Key:       navigatorStreamKey(symbol, interval, navigatorSourcePrice, layer, digest, 0),
			Symbol:    symbol,
			Interval:  interval,
			Source:    navigatorSourcePrice,
			Layer:     layer,
			Settings:  navigatorEngineSettings(ui, swing, style, trendType),
			TrendType: trendType,
		})
	}
	if ui.UseLong {
		n := ui.LongLen
		if n <= 0 {
			n = navigatorDefaultLongLen
		}
		add(NavigatorLayerLong, n, NavigatorStyleSolid)
	}
	if ui.UseMedium {
		n := ui.MediumLen
		if n <= 0 {
			n = navigatorDefaultMediumLen
		}
		add(NavigatorLayerMedium, n, NavigatorStyleDashed)
	}
	if ui.UseShort {
		n := ui.ShortLen
		if n <= 0 {
			n = navigatorDefaultShortLen
		}
		add(NavigatorLayerShort, n, NavigatorStyleDotted)
	}
	return out
}

// UnionNavigatorPriceSpecs concatenates Price specs for each pane set, unique by stream key.
func UnionNavigatorPriceSpecs(symbol, interval string, paneSets []map[string]NavigatorUISettings) []NavigatorStreamSpec {
	if len(paneSets) == 0 {
		return nil
	}
	seen := make(map[string]struct{})
	var out []NavigatorStreamSpec
	for _, panes := range paneSets {
		for _, s := range NavigatorPriceSpecs(symbol, interval, panes) {
			if _, ok := seen[s.Key]; ok {
				continue
			}
			seen[s.Key] = struct{}{}
			out = append(out, s)
		}
	}
	return out
}

// NavigatorSyncHolder replaces one workspace holder's stream-key set. Admission is all-or-nothing.
func NavigatorSyncHolder(holder string, keys []string) error {
	return navCache.syncHolder(holder, keys)
}

func (c *navigatorLayerCache) syncHolder(holder string, keys []string) error {
	if holder == "" {
		return errors.New("navigator: empty demand holder")
	}
	uniq := make([]string, 0, len(keys))
	seen := make(map[string]struct{}, len(keys))
	for _, k := range keys {
		if k == "" {
			continue
		}
		if _, ok := seen[k]; ok {
			continue
		}
		seen[k] = struct{}{}
		uniq = append(uniq, k)
	}

	c.mu.Lock()
	defer c.mu.Unlock()
	if c.holders == nil {
		c.resetN3Locked()
	}
	old := c.holders[holder]
	next := make(map[string]int, len(c.demand)+len(uniq))
	for k, n := range c.demand {
		next[k] = n
	}
	for k := range old {
		next[k]--
	}
	for _, k := range uniq {
		next[k]++
	}
	pinned := 0
	for _, n := range next {
		if n > 0 {
			pinned++
		}
	}
	if pinned > navigatorCacheMax {
		return ErrNavigatorAdmission
	}
	c.holders[holder] = seen
	if len(seen) == 0 {
		delete(c.holders, holder)
	}
	c.demand = make(map[string]int, len(next))
	c.pinned = make(map[string]struct{}, pinned)
	for k, n := range next {
		if n > 0 {
			c.demand[k] = n
			c.pinned[k] = struct{}{}
		}
	}
	idle := map[string][2]string{}
	for k := range old {
		sym, iv := navigatorKeySymbolInterval(k)
		if sym == "" || iv == "" {
			continue
		}
		pair := sym + "|" + iv
		alive := false
		for dk, dn := range c.demand {
			if dn <= 0 {
				continue
			}
			s2, i2 := navigatorKeySymbolInterval(dk)
			if s2 == sym && i2 == iv {
				alive = true
				break
			}
		}
		if !alive {
			idle[pair] = [2]string{sym, iv}
		}
	}
	c.mu.Unlock()
	for _, p := range idle {
		CancelNavigatorCapTimersForStream(p[0], p[1])
	}
	c.mu.Lock()
	return nil
}

func navigatorKeySymbolInterval(key string) (symbol, interval string) {
	// symbol|interval|source|layer|digest|oscGen — digest may contain '|'.
	field := 0
	start := 0
	for i := 0; i < len(key); i++ {
		if key[i] != '|' {
			continue
		}
		if field == 0 {
			symbol = key[start:i]
		} else if field == 1 {
			interval = key[start:i]
			return symbol, interval
		}
		field++
		start = i + 1
	}
	if field == 0 {
		return key, ""
	}
	if field == 1 {
		return symbol, key[start:]
	}
	return symbol, interval
}

func NavigatorDemandCount(key string) int {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	return navCache.demand[key]
}

func NavigatorPinned(key string) bool {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	_, ok := navCache.pinned[key]
	return ok
}

func NavigatorPinnedCount() int {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	return len(navCache.pinned)
}

func NavigatorStreamEpoch(key string) uint64 {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	if e, ok := navCache.streams[key]; ok {
		return e.epoch
	}
	return 0
}

func NavigatorStreamN(key string) int {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	if e, ok := navCache.streams[key]; ok {
		return e.n
	}
	return 0
}

func NavigatorReconcileRequired(key string) bool {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	if e, ok := navCache.streams[key]; ok {
		return e.reconcileRequired
	}
	return false
}

func NavigatorLiveUpdateCount() int64 { return navCache.liveUpdates.Load() }
func NavigatorBootstrapCount() int64  { return navCache.bootstraps.Load() }
func NavigatorRebuildCount() int64    { return navCache.rebuilds.Load() }

// NavigatorCoverageRow is a read-only census of one retained Price stream.
// Not a REST DTO. Does not change N3.1 pack JSON.
type NavigatorCoverageRow struct {
	Key               string
	Layer             string
	Interval          string
	Epoch             uint64
	ReconcileRequired bool
	HistN             int
	HistFirst         int64
	HistLast          int64
	CanonicalLineN    int
	CanonicalEarliest int64
	CanonicalLatest   int64
	CoverageFirst     int64
	CoverageLast      int64
}

// InspectNavigatorCoverage reports engine histTimes and canonical line anchors
// for retained Price streams on symbol/interval. Empty if none retained.
func InspectNavigatorCoverage(symbol, interval string) []NavigatorCoverageRow {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	out := make([]NavigatorCoverageRow, 0, 3)
	prefix := symbol + "|" + interval + "|"
	for key, st := range navCache.streams {
		if st == nil || len(key) < len(prefix) || key[:len(prefix)] != prefix {
			continue
		}
		row := NavigatorCoverageRow{
			Key:               key,
			Layer:             st.layer,
			Interval:          st.interval,
			Epoch:             st.epoch,
			ReconcileRequired: st.reconcileRequired,
			CoverageFirst:     st.coverageFirst,
			CoverageLast:      st.coverageLast,
		}
		if st.engine != nil {
			ht := st.engine.histTimes
			row.HistN = len(ht)
			if len(ht) > 0 {
				row.HistFirst = ht[0]
				row.HistLast = ht[len(ht)-1]
			}
		}
		earliest, latest, n := navigatorLineAnchorRange(st.can.Lines)
		row.CanonicalLineN = n
		row.CanonicalEarliest = earliest
		row.CanonicalLatest = latest
		out = append(out, row)
	}
	return out
}

func navigatorLineAnchorRange(lines []NavigatorLineDTO) (earliest, latest int64, n int) {
	for _, line := range lines {
		if line.Time1 <= 0 || line.Time2 <= 0 {
			continue
		}
		n++
		lo, hi := line.Time1, line.Time2
		if hi < lo {
			lo, hi = hi, lo
		}
		if earliest == 0 || lo < earliest {
			earliest = lo
		}
		if latest == 0 || hi > latest {
			latest = hi
		}
	}
	return earliest, latest, n
}

func NavigatorLastClose(key string) float64 {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	if e, ok := navCache.streams[key]; ok {
		return e.lastClose
	}
	return 0
}

func NavigatorHasStream(key string) bool {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	_, ok := navCache.streams[key]
	return ok
}

func streamUsableLocked(st *navigatorRetain) bool {
	return st != nil && st.engine != nil && !st.reconcileRequired
}

// NavigatorStreamUsable is true when PackLiveNavigators can clone this key.
// Key existence alone is not enough (withheld / nil engine).
func NavigatorStreamUsable(key string) bool {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	return streamUsableLocked(navCache.streams[key])
}

// NavigatorSetStreamUnusableForTest marks a retained key withheld (and optionally nil-engine).
func NavigatorSetStreamUnusableForTest(key string, nilEngine bool) {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	st := navCache.streams[key]
	if st == nil {
		return
	}
	st.reconcileRequired = true
	if nilEngine {
		st.engine = nil
	}
}

func NavigatorForceEvictForTest(key string) {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	delete(navCache.streams, key)
	for i, k := range navCache.order {
		if k == key {
			navCache.order = append(navCache.order[:i], navCache.order[i+1:]...)
			break
		}
	}
}

// NavigatorBootstrapPrice Execute-once each Price spec against Cap-closed Frame klines.
func NavigatorBootstrapPrice(specs []NavigatorStreamSpec, klines []exchange.Kline) {
	closed := EligibleClosedNavigatorKlines(klines, navigatorNowMs())
	if len(closed) == 0 {
		return
	}
	for _, spec := range specs {
		if spec.Source != "" && spec.Source != navigatorSourcePrice {
			continue
		}
		bootstrapPriceSpec(spec, closed)
	}
}

func bootstrapPriceSpec(spec NavigatorStreamSpec, closed []exchange.Kline) {
	highs, lows, _ := ExtractTrendlineData(closed, spec.TrendType)
	closes := ExtractCloses(closed)
	times := ExtractBarTimes(closed)
	engine := NewNavigatorEngine(spec.Settings)
	engine.Execute(highs, lows, closes, times)
	fp := navigatorSeriesFingerprint(highs, lows, closes, times)
	can := canonicalFromEngine(engine, engine.histTimes)
	can = tagCanonicalLayer(can, spec.Layer)
	navCache.mu.Lock()
	navCache.storeStreamLocked(spec.Key, engine, fp, len(highs), can)
	st := navCache.streams[spec.Key]
	if st != nil {
		if st.epoch == 0 {
			st.epoch = 1
		}
		st.interval = spec.Interval
		st.settings = spec.Settings
		st.trendType = spec.TrendType
		st.source = navigatorSourcePrice
		st.layer = spec.Layer
		st.reconcileRequired = false
		if n := len(engine.histHigh); n > 0 {
			st.lastHigh = engine.histHigh[n-1]
			st.lastLow = engine.histLow[n-1]
			st.lastClose = engine.histClose[n-1]
		}
		st.coverageFirst = times[0]
		st.coverageLast = times[len(times)-1]
		st.windowLiveTip = true
	}
	navCache.mu.Unlock()
	navCache.bootstraps.Add(1)
	navCache.executes.Add(1)
}

// NavigatorLivePrice is one closed Price bar for demanded streams on interval.
func NavigatorLivePrice(symbol, interval string, panes map[string]NavigatorUISettings, k exchange.Kline, epochByKey map[string]uint64, rebuild []exchange.Kline) map[string]NavigatorApplyStatus {
	return navigatorLivePrice(symbol, interval, panes, k, epochByKey, navigatorLiveCtx{rebuild: rebuild})
}

func NavigatorLivePriceNative(symbol, interval string, panes map[string]NavigatorUISettings, k exchange.Kline, epochByKey map[string]uint64, rebuild []exchange.Kline, rest *exchange.BinanceExchange, snapFn func() []exchange.Kline) map[string]NavigatorApplyStatus {
	return navigatorLivePrice(symbol, interval, panes, k, epochByKey, navigatorLiveCtx{
		rebuild: rebuild,
		rest:    rest,
		snapFn:  snapFn,
		native:  NavigatorUsesPriceIsland(interval) && snapFn != nil,
	})
}

func navigatorLivePrice(symbol, interval string, panes map[string]NavigatorUISettings, k exchange.Kline, epochByKey map[string]uint64, ctx navigatorLiveCtx) map[string]NavigatorApplyStatus {
	specs := NavigatorPriceSpecs(symbol, interval, panes)
	out := make(map[string]NavigatorApplyStatus, len(specs))
	var demanded []NavigatorStreamSpec
	for _, spec := range specs {
		if NavigatorDemandCount(spec.Key) <= 0 {
			continue
		}
		demanded = append(demanded, spec)
		ep := uint64(0)
		if epochByKey != nil {
			ep = epochByKey[spec.Key]
		}
		out[spec.Key] = applyLivePrice(spec, k, ep, ctx)
	}
	needGroup := false
	bump := false
	for _, spec := range demanded {
		switch out[spec.Key] {
		case navigatorApplyNeedNativeGroup:
			needGroup = true
		}
	}
	if needGroup && (ctx.native || navigatorHasPublishedIsland(symbol, interval)) {
		// Gap vs first-demand: bump epoch when any demanded stream already existed.
		for _, spec := range demanded {
			if NavigatorHasStream(spec.Key) {
				bump = true
				break
			}
		}
		if runNativeGapOrBootstrap(demanded, ctx.rest, symbol, interval, ctx.snapFn, bump) {
			for _, spec := range demanded {
				if out[spec.Key] == navigatorApplyNeedNativeGroup {
					if bump {
						out[spec.Key] = NavigatorApplyRebuilt
					} else {
						out[spec.Key] = NavigatorApplyBootstrapped
					}
				}
			}
		} else {
			for _, spec := range demanded {
				if out[spec.Key] == navigatorApplyNeedNativeGroup {
					out[spec.Key] = NavigatorApplyNone
				}
			}
		}
	}
	return out
}

func applyLivePrice(spec NavigatorStreamSpec, k exchange.Kline, epoch uint64, ctx navigatorLiveCtx) NavigatorApplyStatus {
	key := spec.Key
	rebuild := ctx.rebuild
	for {
		navCache.mu.Lock()
		if busy, ok := navCache.streamBusy[key]; ok {
			navCache.mu.Unlock()
			busy.Wait()
			continue
		}
		st, ok := navCache.streams[key]
		if !ok || st == nil || st.engine == nil {
			if ctx.native {
				navCache.mu.Unlock()
				return navigatorApplyNeedNativeGroup
			}
			busy := &sync.WaitGroup{}
			busy.Add(1)
			navCache.streamBusy[key] = busy
			navCache.mu.Unlock()
			if len(rebuild) == 0 {
				deleteBusy(key, busy)
				return NavigatorApplyNone
			}
			bootstrapPriceSpec(spec, rebuild)
			deleteBusy(key, busy)
			return NavigatorApplyBootstrapped
		}
		if epoch != 0 && st.epoch != epoch {
			navCache.mu.Unlock()
			navCache.liveIgnores.Add(1)
			return NavigatorApplyStaleEpoch
		}
		if st.reconcileRequired {
			navCache.mu.Unlock()
			return NavigatorApplyHealRequired
		}
		if !st.windowLiveTip {
			navCache.mu.Unlock()
			navCache.liveIgnores.Add(1)
			return NavigatorApplyIgnoredLate
		}
		eng := st.engine
		n := len(eng.histHigh)
		busy := &sync.WaitGroup{}
		busy.Add(1)
		navCache.streamBusy[key] = busy
		navCache.mu.Unlock()

		h, l := priceHL(k, spec.TrendType)
		c := k.Close
		status := NavigatorApplyNone
		if n == 0 {
			if ctx.native {
				deleteBusy(key, busy)
				return navigatorApplyNeedNativeGroup
			}
			if len(rebuild) > 0 {
				bootstrapPriceSpec(spec, rebuild)
				status = NavigatorApplyBootstrapped
			}
			deleteBusy(key, busy)
			return status
		}
		lastT := eng.histTimes[n-1]
		lastH, lastL, lastC := eng.histHigh[n-1], eng.histLow[n-1], eng.histClose[n-1]
		if k.OpenTime == lastT {
			if lastH == h && lastL == l && lastC == c {
				navCache.liveIgnores.Add(1)
				deleteBusy(key, busy)
				return NavigatorApplyDuplicate
			}
			navCache.mu.Lock()
			if cur, ok := navCache.streams[key]; ok && cur == st {
				cur.reconcileRequired = true
			}
			navCache.mu.Unlock()
			deleteBusy(key, busy)
			return NavigatorApplyHealRequired
		}
		if k.OpenTime < lastT {
			navCache.liveIgnores.Add(1)
			deleteBusy(key, busy)
			return NavigatorApplyIgnoredLate
		}
		next, err := data.NextBarOpen(lastT, spec.Interval)
		if err != nil || k.OpenTime != next {
			if (exchange.IsLiveSecond(spec.Interval) || exchange.IsSparseSecondChild(spec.Interval)) && k.OpenTime > lastT {
				// Sparse hole: engine hist is existing bars, not wall-clock slots.
			} else if ctx.native || navigatorHasPublishedIsland(spec.Symbol, spec.Interval) {
				deleteBusy(key, busy)
				return navigatorApplyNeedNativeGroup
			} else {
				closed := EligibleClosedNavigatorKlines(rebuild, navigatorNowMs())
				if len(closed) == 0 {
					deleteBusy(key, busy)
					return NavigatorApplyNone
				}
				rebuildPriceSpec(spec, closed)
				deleteBusy(key, busy)
				return NavigatorApplyRebuilt
			}
		}
		if math.IsNaN(h) || math.IsNaN(l) || math.IsNaN(c) {
			deleteBusy(key, busy)
			return NavigatorApplyInvalidSource
		}
		eng.Update(h, l, c, k.OpenTime, n)
		if len(eng.histHigh) != n+1 {
			deleteBusy(key, busy)
			return NavigatorApplyNone
		}
		eng.BoundHistWindow(navigatorIslandCalcBars(NavigatorWarmupBars([]NavigatorStreamSpec{spec})))
		fp := navigatorSeriesFingerprint(eng.histHigh, eng.histLow, eng.histClose, eng.histTimes)
		can := tagCanonicalLayer(canonicalFromEngine(eng, eng.histTimes), spec.Layer)
		navCache.mu.Lock()
		if cur, ok := navCache.streams[key]; ok && cur == st && cur.engine == eng {
			cur.fp = fp
			cur.n = len(eng.histHigh)
			cur.can = can
			cur.lastHigh, cur.lastLow, cur.lastClose = h, l, c
			cur.coverageLast = k.OpenTime
			if len(eng.histTimes) > 0 {
				cur.coverageFirst = eng.histTimes[0]
			}
			navCache.touchLocked(key)
			navCache.updates.Add(1)
			navCache.liveUpdates.Add(1)
			status = NavigatorApplyUpdated
		}
		navCache.mu.Unlock()
		deleteBusy(key, busy)
		return status
	}
}

func rebuildPriceSpec(spec NavigatorStreamSpec, closed []exchange.Kline) {
	highs, lows, _ := ExtractTrendlineData(closed, spec.TrendType)
	closes := ExtractCloses(closed)
	times := ExtractBarTimes(closed)
	engine := NewNavigatorEngine(spec.Settings)
	engine.Execute(highs, lows, closes, times)
	fp := navigatorSeriesFingerprint(highs, lows, closes, times)
	can := tagCanonicalLayer(canonicalFromEngine(engine, engine.histTimes), spec.Layer)
	navCache.mu.Lock()
	st := navCache.streams[spec.Key]
	navCache.storeStreamLocked(spec.Key, engine, fp, len(highs), can)
	st = navCache.streams[spec.Key]
	if st != nil {
		st.epoch++
		if st.epoch == 0 {
			st.epoch = 1
		}
		st.interval = spec.Interval
		st.settings = spec.Settings
		st.trendType = spec.TrendType
		st.source = navigatorSourcePrice
		st.layer = spec.Layer
		st.reconcileRequired = false
		if n := len(engine.histHigh); n > 0 {
			st.lastHigh = engine.histHigh[n-1]
			st.lastLow = engine.histLow[n-1]
			st.lastClose = engine.histClose[n-1]
		}
		if len(times) > 0 {
			st.coverageFirst = times[0]
			st.coverageLast = times[len(times)-1]
		}
		st.windowLiveTip = true
	}
	navCache.mu.Unlock()
	navCache.rebuilds.Add(1)
	navCache.executes.Add(1)
	if spec.Symbol != "" && spec.Interval != "" {
		CancelNavigatorCapTimersForStream(spec.Symbol, spec.Interval)
	}
}

func deleteBusy(key string, busy *sync.WaitGroup) {
	navCache.mu.Lock()
	if cur, ok := navCache.streamBusy[key]; ok && cur == busy {
		delete(navCache.streamBusy, key)
	}
	navCache.mu.Unlock()
	busy.Done()
}

func priceHL(k exchange.Kline, trendType string) (h, l float64) {
	if trendType == NavigatorTrendBody {
		return math.Max(k.Open, k.Close), math.Min(k.Open, k.Close)
	}
	return k.High, k.Low
}

// PackLiveNavigators clones canonical Price geometry and clips copies to [fromMs,toMs].
// fromMs/toMs <= 0 means no bound on that side. Never Execute/Update.
func PackLiveNavigators(symbol, interval string, panes map[string]NavigatorUISettings, fromMs, toMs int64) map[string]NavigatorResultDTO {
	out := make(map[string]NavigatorResultDTO)
	if len(panes) == 0 {
		return out
	}
	for pane, ui := range panes {
		if !ui.Enabled {
			continue
		}
		ui.Source = navigatorPaneToSource(pane)
		if normalizeNavigatorSource(ui.Source) != navigatorSourcePrice {
			continue
		}
		specs := NavigatorPriceSpecs(symbol, interval, map[string]NavigatorUISettings{"price": ui})
		dto := NavigatorResultDTO{PackStatus: NavigatorPackReady}
		var termHist []int
		term := normalizeNavigatorTerm(ui.Term)
		closeBreakTerm := normalizeNavigatorTerm(ui.CloseBreakTerm)
		navCache.mu.Lock()
		_, _, _, seriesLast, islandOK := islandPublishedLocked(symbol, interval)
		incomplete := false
		covered := 0
		for _, spec := range specs {
			st, ok := navCache.streams[spec.Key]
			if !ok || st == nil || st.reconcileRequired || st.engine == nil {
				incomplete = true
				continue
			}
			can := cloneCanonical(st.can)
			can = tagCanonicalLayer(can, spec.Layer)
			dto.Lines = append(dto.Lines, can.Lines...)
			keepStruct := stringsEqualFoldTerm(term, spec.Layer)
			keepClose := stringsEqualFoldTerm(closeBreakTerm, spec.Layer)
			dto.Markers = appendNavigatorLayerMarkers(dto.Markers, can.Markers, keepStruct, keepClose)
			if keepStruct {
				termHist = can.TrendHistory
				dto.barTimes = append([]int64(nil), can.BarTimes...)
			}
			if navigatorEngineCoverageIncompleteLocked(st, fromMs, toMs, seriesLast, islandOK) {
				incomplete = true
			}
			covered++
		}
		navCache.mu.Unlock()
		if len(specs) > 0 && (incomplete || covered < len(specs)) {
			dto.PackStatus = NavigatorPackIncomplete
		}
		dto.trendHistory = termHist
		dto = tagNavigatorResultInterval(dto, interval)
		dto.Lines = ClipNavigatorLinesToTimeRange(dto.Lines, fromMs, toMs)
		dto.Markers = clipNavigatorMarkersToTimeRange(dto.Markers, fromMs, toMs)
		out[pane] = dto
	}
	return out
}

func navigatorHasPublishedIsland(symbol, interval string) bool {
	if symbol == "" || interval == "" {
		return false
	}
	_, _, ok := NavigatorGroupIsland(symbol, interval)
	return ok
}

func navigatorEngineCoverageIncompleteLocked(st *navigatorRetain, fromMs, toMs, seriesLast int64, islandOK bool) bool {
	if st == nil || st.engine == nil {
		return true
	}
	if fromMs <= 0 && toMs <= 0 {
		return false
	}
	ht := st.engine.histTimes
	if len(ht) == 0 {
		return true
	}
	histFirst, histLast := ht[0], ht[len(ht)-1]
	if fromMs > 0 && histFirst > fromMs {
		return true
	}
	requiredLast := toMs
	if islandOK && seriesLast > 0 {
		if requiredLast <= 0 || requiredLast > seriesLast {
			requiredLast = seriesLast
		}
	}
	if requiredLast > 0 && histLast < requiredLast {
		interval := ""
		if st != nil {
			interval = st.interval
		}
		if interval != "" {
			ct, err := data.BarCloseTimeMs(requiredLast, interval)
			if err == nil && data.IsFormingCloseTime(ct, navigatorNowMs()) {
				prev, errPrev := data.PreviousBarOpen(requiredLast, interval)
				if errPrev == nil && histLast >= prev {
					return false
				}
			}
		}
		return true
	}
	return false
}

func normalizeNavigatorTerm(term string) string {
	switch strings.ToLower(strings.TrimSpace(term)) {
	case "medium":
		return "Medium"
	case "short":
		return "Short"
	default:
		return "Long"
	}
}

func stringsEqualFoldTerm(term, layer string) bool {
	if equalFoldASCII(term, layer) {
		return true
	}
	return (term == "Long" && layer == NavigatorLayerLong) ||
		(term == "Medium" && layer == NavigatorLayerMedium) ||
		(term == "Short" && layer == NavigatorLayerShort)
}

func equalFoldASCII(a, b string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := 0; i < len(a); i++ {
		ca, cb := a[i], b[i]
		if ca >= 'A' && ca <= 'Z' {
			ca += 'a' - 'A'
		}
		if cb >= 'A' && cb <= 'Z' {
			cb += 'a' - 'A'
		}
		if ca != cb {
			return false
		}
	}
	return true
}

// ClipNavigatorLinesToTimeRange is presentation-only intersection clip.
func ClipNavigatorLinesToTimeRange(lines []NavigatorLineDTO, fromMs, toMs int64) []NavigatorLineDTO {
	if len(lines) == 0 {
		return lines
	}
	if fromMs <= 0 && toMs <= 0 {
		return append([]NavigatorLineDTO(nil), lines...)
	}
	minMs, maxMs := fromMs, toMs
	if minMs <= 0 {
		minMs = 1
	}
	if maxMs <= 0 {
		maxMs = math.MaxInt64 / 4
	}
	out := make([]NavigatorLineDTO, 0, len(lines))
	for _, line := range lines {
		clipped, keep := clipNavigatorLineToWindow(line, minMs, maxMs)
		if keep {
			out = append(out, clipped)
		}
	}
	return out
}

func clipNavigatorMarkersToTimeRange(markers []NavigatorMarkerDTO, fromMs, toMs int64) []NavigatorMarkerDTO {
	if len(markers) == 0 || (fromMs <= 0 && toMs <= 0) {
		return append([]NavigatorMarkerDTO(nil), markers...)
	}
	maxMs := toMs
	if maxMs <= 0 {
		maxMs = math.MaxInt64 / 4
	}
	out := make([]NavigatorMarkerDTO, 0, len(markers))
	for _, m := range markers {
		if m.Time > 0 && m.Time < fromMs {
			continue
		}
		if m.Time > maxMs {
			continue
		}
		out = append(out, m)
	}
	return out
}

// Cap timer: at most one per symbol|interval|openTime.
type navigatorCapTimer struct {
	cancel func()
	epoch  map[string]uint64
	k      exchange.Kline
	symbol string
	tf     string
}

var (
	navCapMu     sync.Mutex
	navCapTimers = map[string]*navigatorCapTimer{}
)

// navigatorArmTimer is replaced in tests. Returns cancel.
var navigatorArmTimer = func(delay time.Duration, fire func()) func() {
	t := time.AfterFunc(delay, fire)
	return func() { t.Stop() }
}

func navigatorCapKey(symbol, tf string, openTime int64) string {
	return symbol + "|" + tf + "|" + navigatorItoa64(openTime)
}

func navigatorItoa64(v int64) string {
	if v == 0 {
		return "0"
	}
	neg := v < 0
	if neg {
		v = -v
	}
	var buf [32]byte
	i := len(buf)
	for v > 0 {
		i--
		buf[i] = byte('0' + v%10)
		v /= 10
	}
	if neg {
		i--
		buf[i] = '-'
	}
	return string(buf[i:])
}

func CancelNavigatorCapTimer(symbol, tf string, openTime int64) {
	key := navigatorCapKey(symbol, tf, openTime)
	navCapMu.Lock()
	t := navCapTimers[key]
	delete(navCapTimers, key)
	navCapMu.Unlock()
	if t != nil && t.cancel != nil {
		t.cancel()
	}
}

func CancelNavigatorCapTimersForStream(symbol, tf string) {
	navCapMu.Lock()
	var drop []string
	for k, t := range navCapTimers {
		if t != nil && t.symbol == symbol && t.tf == tf {
			drop = append(drop, k)
		}
	}
	for _, k := range drop {
		if t := navCapTimers[k]; t != nil && t.cancel != nil {
			t.cancel()
		}
		delete(navCapTimers, k)
	}
	navCapMu.Unlock()
}

func ScheduleNavigatorCapTimer(symbol, tf string, k exchange.Kline, epochs map[string]uint64, fire func()) {
	key := navigatorCapKey(symbol, tf, k.OpenTime)
	navCapMu.Lock()
	if old := navCapTimers[key]; old != nil {
		navCapMu.Unlock()
		return
	}
	deadline := k.CloseTime
	if deadline <= 0 {
		if ct, err := data.BarCloseTimeMs(k.OpenTime, tf); err == nil {
			deadline = ct
		} else {
			navCapMu.Unlock()
			return
		}
	}
	now := navigatorNowMs()
	delay := time.Duration(deadline+1-now) * time.Millisecond
	if delay < 0 {
		delay = 0
	}
	entry := &navigatorCapTimer{symbol: symbol, tf: tf, k: k, epoch: cloneEpochMap(epochs)}
	navCapTimers[key] = entry
	navCapMu.Unlock()
	cancel := navigatorArmTimer(delay, fire)
	navCapMu.Lock()
	if cur := navCapTimers[key]; cur == entry {
		entry.cancel = cancel
	} else {
		navCapMu.Unlock()
		cancel()
		return
	}
	navCapMu.Unlock()
}

func cloneEpochMap(in map[string]uint64) map[string]uint64 {
	if in == nil {
		return nil
	}
	out := make(map[string]uint64, len(in))
	for k, v := range in {
		out[k] = v
	}
	return out
}

func NavigatorCapTimerCount() int {
	navCapMu.Lock()
	defer navCapMu.Unlock()
	return len(navCapTimers)
}

// CancelAllNavigatorCapTimers drops every pending Cap timer (Runtime shutdown).
func CancelAllNavigatorCapTimers() {
	navCapMu.Lock()
	for k, t := range navCapTimers {
		if t != nil && t.cancel != nil {
			t.cancel()
		}
		delete(navCapTimers, k)
	}
	navCapMu.Unlock()
}

func NavigatorCapTimerCountFor(symbol, tf string) int {
	navCapMu.Lock()
	defer navCapMu.Unlock()
	n := 0
	for _, t := range navCapTimers {
		if t != nil && t.symbol == symbol && t.tf == tf {
			n++
		}
	}
	return n
}

func NavigatorTakeCapTimerEpochs(symbol, tf string, openTime int64) (exchange.Kline, map[string]uint64, bool) {
	key := navigatorCapKey(symbol, tf, openTime)
	navCapMu.Lock()
	t := navCapTimers[key]
	delete(navCapTimers, key)
	navCapMu.Unlock()
	if t == nil {
		return exchange.Kline{}, nil, false
	}
	if t.cancel != nil {
		t.cancel()
	}
	return t.k, t.epoch, true
}

var (
	ExtractDAGNavigatorSeriesCalls atomic.Int64
	ReplayDAGKlinesCalls           atomic.Int64
	NavigatorExecuteCalls          atomic.Int64
	NavigatorUpdateCalls           atomic.Int64
	NavigatorResolveCalls          atomic.Int64
)
