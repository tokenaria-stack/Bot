package market

import (
	"trading_bot/data"
	"trading_bot/exchange"
)

// NavigatorMaxWindowBars is the hard Execute and retained-hist cap for one active island window.
const NavigatorMaxWindowBars = 9000

// NavigatorMaxExpandedNativeTFs is how many native catalog TFs may hold a non-default island at once.
const NavigatorMaxExpandedNativeTFs = 3

type navigatorIslandGroup struct {
	fromMs, toMs int64
	pendingFrom  int64
	pendingTo    int64
	seriesFirst  int64
	seriesLast   int64
	liveTip      bool
	expanded     bool
}

var navigatorLoadHistoryRange = func(rest *exchange.BinanceExchange, symbol, interval string, fromMs, toMs int64, n int) []exchange.Kline {
	return LoadRAMHistoryRange(rest, symbol, interval, fromMs, toMs, n)
}

func SetNavigatorLoadHistoryRangeForTest(fn func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline) {
	if fn == nil {
		navigatorLoadHistoryRange = func(rest *exchange.BinanceExchange, symbol, interval string, fromMs, toMs int64, n int) []exchange.Kline {
			return LoadRAMHistoryRange(rest, symbol, interval, fromMs, toMs, n)
		}
		return
	}
	navigatorLoadHistoryRange = fn
}

func loadNavigatorHistoryRange(rest *exchange.BinanceExchange, symbol, interval string, fromMs, toMs int64, n int) []exchange.Kline {
	navCache.histLoads.Add(1)
	return navigatorLoadHistoryRange(rest, symbol, interval, fromMs, toMs, n)
}

func NavigatorWarmupBars(specs []NavigatorStreamSpec) int {
	max := 0
	for _, s := range specs {
		w := s.Settings.SwingLength + s.Settings.PivotRight
		if s.Settings.PivotRight <= 0 {
			w = s.Settings.SwingLength + navigatorDefaultPivotRight
		}
		w++
		if w > max {
			max = w
		}
	}
	if max < 2 {
		max = 2
	}
	return max
}

func NavigatorStreamLiveTip(key string) bool {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	if st, ok := navCache.streams[key]; ok && st != nil {
		return st.windowLiveTip
	}
	return false
}

func NavigatorDropIsland(symbol, interval string) {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	delete(navCache.islands, navigatorSourceOpKey(symbol, interval))
}

func NavigatorGroupIsland(symbol, interval string) (fromMs, toMs int64, ok bool) {
	fromMs, toMs, _, _, ok = navigatorIslandPublished(symbol, interval)
	return fromMs, toMs, ok
}

func NavigatorIslandPublished(symbol, interval string) (fromMs, toMs, seriesFirst, seriesLast int64, ok bool) {
	return navigatorIslandPublished(symbol, interval)
}

func navigatorIslandPublished(symbol, interval string) (fromMs, toMs, seriesFirst, seriesLast int64, ok bool) {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	return islandPublishedLocked(symbol, interval)
}

func islandPublishedLocked(symbol, interval string) (fromMs, toMs, seriesFirst, seriesLast int64, ok bool) {
	g := navCache.islands[navigatorSourceOpKey(symbol, interval)]
	if g == nil || (g.fromMs == 0 && g.toMs == 0) {
		return 0, 0, 0, 0, false
	}
	return g.fromMs, g.toMs, g.seriesFirst, g.seriesLast, true
}

func expandedNativeTFCountLocked() int {
	n := 0
	for _, g := range navCache.islands {
		if g != nil && g.expanded {
			n++
		}
	}
	return n
}

func admitIslandExpansion(symbol, interval string) bool {
	op := navigatorSourceOpKey(symbol, interval)
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	if navCache.islands == nil {
		navCache.islands = make(map[string]*navigatorIslandGroup)
	}
	if g := navCache.islands[op]; g != nil && g.expanded {
		return true
	}
	if expandedNativeTFCountLocked() >= NavigatorMaxExpandedNativeTFs {
		return false
	}
	return true
}

func notePendingIsland(symbol, interval string, fromMs, toMs int64) {
	op := navigatorSourceOpKey(symbol, interval)
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	if navCache.islands == nil {
		navCache.islands = make(map[string]*navigatorIslandGroup)
	}
	g := navCache.islands[op]
	if g == nil {
		g = &navigatorIslandGroup{}
		navCache.islands[op] = g
	}
	g.pendingFrom, g.pendingTo = fromMs, toMs
}

func takePendingIsland(symbol, interval string) (fromMs, toMs int64) {
	op := navigatorSourceOpKey(symbol, interval)
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	g := navCache.islands[op]
	if g == nil {
		return 0, 0
	}
	fromMs, toMs = g.pendingFrom, g.pendingTo
	return fromMs, toMs
}

func publishIslandMeta(symbol, interval string, fromMs, toMs, seriesFirst, seriesLast int64, liveTip, expanded bool) {
	op := navigatorSourceOpKey(symbol, interval)
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	if navCache.islands == nil {
		navCache.islands = make(map[string]*navigatorIslandGroup)
	}
	g := navCache.islands[op]
	if g == nil {
		g = &navigatorIslandGroup{}
		navCache.islands[op] = g
	}
	g.fromMs, g.toMs = fromMs, toMs
	g.pendingFrom, g.pendingTo = fromMs, toMs
	g.seriesFirst, g.seriesLast = seriesFirst, seriesLast
	g.liveTip = liveTip
	g.expanded = expanded
}

func islandSeriesOpenBounds(series []exchange.Kline) (first, last int64) {
	if len(series) == 0 {
		return 0, 0
	}
	return series[0].OpenTime, series[len(series)-1].OpenTime
}

func islandUnchanged(symbol, interval string, fromMs, toMs int64) bool {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	g := navCache.islands[navigatorSourceOpKey(symbol, interval)]
	if g == nil || fromMs <= 0 || toMs <= 0 || g.fromMs <= 0 || g.toMs <= 0 {
		return false
	}
	if g.fromMs == fromMs && g.toMs == toMs {
		return true
	}
	if fromMs >= g.fromMs && toMs <= g.toMs {
		return true
	}
	if g.liveTip && fromMs >= g.fromMs {
		next, err := data.NextBarOpen(g.toMs, interval)
		if err == nil && toMs <= next {
			return true
		}
	}
	return false
}

// NavigatorStreamsCoverPublishedIsland is true when every spec is usable and
// its histTimes cover the published island series bounds.
func NavigatorStreamsCoverPublishedIsland(specs []NavigatorStreamSpec, symbol, interval string) bool {
	return navigatorStreamsCoverPublishedIsland(specs, symbol, interval)
}

func navigatorStreamsCoverPublishedIsland(specs []NavigatorStreamSpec, symbol, interval string) bool {
	if len(specs) == 0 {
		return false
	}
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	_, _, seriesFirst, seriesLast, ok := islandPublishedLocked(symbol, interval)
	if !ok || seriesFirst <= 0 || seriesLast <= 0 {
		return false
	}
	for _, spec := range specs {
		st := navCache.streams[spec.Key]
		if !streamUsableLocked(st) {
			return false
		}
		ht := st.engine.histTimes
		if len(ht) == 0 || ht[0] > seriesFirst || ht[len(ht)-1] < seriesLast {
			return false
		}
	}
	return true
}

func clipSeriesToLastN(ks []exchange.Kline, n int) []exchange.Kline {
	if n > 0 && len(ks) > n {
		return ks[len(ks)-n:]
	}
	return ks
}

func seriesContainsOpen(ks []exchange.Kline, open int64) bool {
	if open <= 0 || len(ks) == 0 {
		return false
	}
	return ks[len(ks)-1].OpenTime == open
}

func liveTipOpen(snapFn func() []exchange.Kline) int64 {
	if snapFn == nil {
		return 0
	}
	snap := snapFn()
	if len(snap) == 0 {
		return 0
	}
	return snap[len(snap)-1].OpenTime
}

func warmupFromMs(fromMs int64, interval string, extra int) int64 {
	if extra <= 0 || fromMs <= 0 {
		return fromMs
	}
	start, err := data.RetreatBarOpen(fromMs, extra, interval)
	if err != nil || start <= 0 {
		return fromMs
	}
	return start
}

func clipKlinesToOpenRange(ks []exchange.Kline, fromMs, toMs int64) []exchange.Kline {
	if len(ks) == 0 {
		return nil
	}
	out := make([]exchange.Kline, 0, len(ks))
	for _, k := range ks {
		if fromMs > 0 && k.OpenTime < fromMs {
			continue
		}
		if toMs > 0 && k.OpenTime > toMs {
			continue
		}
		out = append(out, k)
	}
	return out
}

func buildIslandSeries(rest *exchange.BinanceExchange, symbol, interval string, fromMs, toMs int64, specs []NavigatorStreamSpec, snap1 []exchange.Kline) []exchange.Kline {
	warmup := NavigatorWarmupBars(specs)
	loadFrom := warmupFromMs(fromMs, interval, warmup)
	var history []exchange.Kline
	if exchange.IsSparseSecondChild(interval) {
		history = LoadSparseSecondIslandSeries(symbol, interval, loadFrom, toMs, NavigatorMaxWindowBars)
		snap := clipKlinesToOpenRange(snap1, loadFrom, toMs)
		merged := history
		if len(snap) > 0 {
			if len(history) == 0 {
				merged = snap
			} else {
				merged = exchange.MergeKlineSeries(history, snap, exchange.AuthoritySettled, exchange.AuthorityFinal)
			}
		}
		merged = clipKlinesToOpenRange(merged, loadFrom, toMs)
		return clipSeriesToLastN(merged, NavigatorMaxWindowBars)
	}
	if exchange.IsLiveSecond(interval) {
		history = loadNavigatorMicroRange(symbol, loadFrom, toMs, NavigatorMaxWindowBars)
	} else {
		history = loadNavigatorHistoryRange(rest, symbol, interval, loadFrom, toMs, NavigatorMaxWindowBars)
	}
	snap := clipKlinesToOpenRange(snap1, loadFrom, toMs)
	merged := MergeNavigatorBootstrapSeries(history, snap, navigatorNowMs(), NavigatorMaxWindowBars)
	return clipSeriesToLastN(merged, NavigatorMaxWindowBars)
}

// NavigatorNativePriceIsland replaces engines for the loaded chart island (≤9000 bars).
func NavigatorNativePriceIsland(specs []NavigatorStreamSpec, rest *exchange.BinanceExchange, symbol, interval string, fromMs, toMs int64, snapFn func() []exchange.Kline) bool {
	if !NavigatorUsesPriceIsland(interval) || len(specs) == 0 || fromMs <= 0 || toMs <= 0 {
		return false
	}
	// 1s / 5s–45s are a different source class; do not let native extra-TF expansion cap block them.
	if !exchange.IsLiveSecond(interval) && !exchange.IsSparseSecondChild(interval) && !admitIslandExpansion(symbol, interval) {
		return false
	}
	notePendingIsland(symbol, interval, fromMs, toMs)
	if islandUnchanged(symbol, interval, fromMs, toMs) && navigatorStreamsCoverPublishedIsland(specs, symbol, interval) {
		return true
	}
	keys := make([]string, len(specs))
	for i, s := range specs {
		keys[i] = s.Key
	}
	release, joined := beginNavigatorSourceOp(navigatorSourceOpKey(symbol, interval), keys)
	if joined {
		return finishNativeIslandAfterJoin(specs, rest, symbol, interval, fromMs, toMs, snapFn)
	}
	defer release()
	return runNativePriceIslandHandoff(specs, rest, symbol, interval, snapFn)
}

func nativeIslandCoversRequest(specs []NavigatorStreamSpec, symbol, interval string, fromMs, toMs int64) bool {
	if !navigatorStreamsCoverPublishedIsland(specs, symbol, interval) {
		return false
	}
	_, _, _, seriesLast, ok := navigatorIslandPublished(symbol, interval)
	if !ok || seriesLast <= 0 {
		return false
	}
	if toMs > 0 && seriesLast < toMs {
		next, err := data.NextBarOpen(seriesLast, interval)
		if err != nil || toMs > next {
			return false
		}
	}
	_ = fromMs
	return true
}

func finishNativeIslandAfterJoin(specs []NavigatorStreamSpec, rest *exchange.BinanceExchange, symbol, interval string, fromMs, toMs int64, snapFn func() []exchange.Kline) bool {
	if pFrom, pTo := takePendingIsland(symbol, interval); pFrom > 0 && pTo > 0 {
		fromMs, toMs = pFrom, pTo
	}
	if nativeIslandCoversRequest(specs, symbol, interval, fromMs, toMs) {
		return true
	}
	keys := make([]string, len(specs))
	for i, s := range specs {
		keys[i] = s.Key
	}
	release, joined := beginNavigatorSourceOp(navigatorSourceOpKey(symbol, interval), keys)
	if joined {
		return nativeIslandCoversRequest(specs, symbol, interval, fromMs, toMs)
	}
	defer release()
	return runNativePriceIslandHandoff(specs, rest, symbol, interval, snapFn)
}

func runNativePriceIslandHandoff(specs []NavigatorStreamSpec, rest *exchange.BinanceExchange, symbol, interval string, snapFn func() []exchange.Kline) bool {
	navCache.mu.Lock()
	heads := snapshotStreamHeadsLocked(specs)
	withholdStreamsLocked(specs)
	navCache.mu.Unlock()
	ok := false
	defer func() {
		if !ok {
			restoreStreamHeadsAfterFailedHandoff(specs, heads)
		}
	}()
	for attempt := 0; attempt < navigatorHandoffMaxAttempts; attempt++ {
		fromMs, toMs := takePendingIsland(symbol, interval)
		if fromMs <= 0 || toMs <= 0 {
			return false
		}
		liveOpen := liveTipOpen(snapFn)
		var snap1 []exchange.Kline
		if snapFn != nil {
			snap1 = snapFn()
		}
		series := buildIslandSeries(rest, symbol, interval, fromMs, toMs, specs, snap1)
		if len(series) == 0 {
			continue
		}
		if len(series) > NavigatorMaxWindowBars {
			series = series[len(series)-NavigatorMaxWindowBars:]
		}
		liveTip := liveOpen > 0 && liveOpen >= fromMs && liveOpen <= toMs && seriesContainsOpen(series, liveOpen)
		cands := executeNativeCandidates(specs, series)
		if len(cands) == 0 {
			continue
		}
		if liveTip && snapFn != nil {
			snap2 := snapFn()
			heal, retry := false, false
			for i := range cands {
				switch reconcileCandidateTail(&cands[i], snap2) {
				case navigatorTailHeal:
					heal = true
				case navigatorTailRetry:
					retry = true
				}
			}
			if retry {
				continue
			}
			if heal {
				for i := range cands {
					cands[i].heal = true
				}
			}
			for i := range cands {
				if cands[i].eng != nil {
					cands[i].eng.BoundHistWindow(NavigatorMaxWindowBars)
				}
			}
		}
		from2, to2 := takePendingIsland(symbol, interval)
		if from2 != fromMs || to2 != toMs {
			continue
		}
		publishNativeCandidates(cands, true)
		tagIslandOnStreams(specs, fromMs, toMs, liveTip)
		sFirst, sLast := islandSeriesOpenBounds(series)
		publishIslandMeta(symbol, interval, fromMs, toMs, sFirst, sLast, liveTip, true)
		ok = true
		return true
	}
	return false
}

func tagIslandOnStreams(specs []NavigatorStreamSpec, fromMs, toMs int64, liveTip bool) {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	for _, spec := range specs {
		st := navCache.streams[spec.Key]
		if st == nil {
			continue
		}
		st.windowLiveTip = liveTip
		st.islandFromMs = fromMs
		st.islandToMs = toMs
	}
}

func runNativeGapOrBootstrap(specs []NavigatorStreamSpec, rest *exchange.BinanceExchange, symbol, interval string, snapFn func() []exchange.Kline, bumpEpoch bool) bool {
	from, to, ok := NavigatorGroupIsland(symbol, interval)
	if ok && from > 0 && to > 0 {
		notePendingIsland(symbol, interval, from, to)
		keys := make([]string, len(specs))
		for i, s := range specs {
			keys[i] = s.Key
		}
		release, joined := beginNavigatorSourceOp(navigatorSourceOpKey(symbol, interval), keys)
		if joined {
			return finishNativeIslandAfterJoin(specs, rest, symbol, interval, from, to, snapFn)
		}
		defer release()
		return runNativePriceIslandHandoff(specs, rest, symbol, interval, snapFn)
	}
	return NavigatorNativePriceBootstrap(specs, rest, symbol, interval, snapFn, bumpEpoch)
}
