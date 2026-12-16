package market

import (
	"sync"

	"trading_bot/data"
	"trading_bot/exchange"
)

// NavigatorBootstrapNativeBars is the server-owned V1 closed-bar policy for native Price.
const NavigatorBootstrapNativeBars = 3000

const navigatorHandoffMaxAttempts = 2

var navigatorHistoricalBootstrapIDs = map[string]struct{}{
	"1m":  {},
	"3m":  {},
	"5m":  {},
	"15m": {},
	"30m": {},
	"1h":  {},
	"2h":  {},
	"4h":  {},
	"6h":  {},
	"8h":  {},
	"12h": {},
	"1d":  {},
}

var navigatorLoadHistory = func(rest *exchange.BinanceExchange, symbol, interval string, n int) []exchange.Kline {
	return LoadRAMHistory(rest, symbol, interval, n)
}

type navigatorLiveCtx struct {
	rebuild []exchange.Kline
	rest    *exchange.BinanceExchange
	snapFn  func() []exchange.Kline
	native  bool
}

type navigatorCandidate struct {
	spec NavigatorStreamSpec
	eng  *NavigatorEngine
	fp   uint64
	can  navigatorCanonical
	heal bool
}

type navigatorTailResult int

const (
	navigatorTailOK navigatorTailResult = iota
	navigatorTailHeal
	navigatorTailRetry
)

// NavigatorUsesHistoricalBootstrap reports native Price intervals that use LoadRAMHistory / LoadRAMHistoryRange.
// 1w/1M are native but calendar-boundary and are not admitted here.
func NavigatorUsesHistoricalBootstrap(interval string) bool {
	_, ok := navigatorHistoricalBootstrapIDs[interval]
	return ok
}

// NavigatorHistoricalLoadCount is how many LoadRAMHistory calls the native bootstrap path made.
func NavigatorHistoricalLoadCount() int64 { return navCache.histLoads.Load() }

// SetNavigatorLoadHistoryForTest replaces LoadRAMHistory on the native bootstrap path.
func SetNavigatorLoadHistoryForTest(fn func(*exchange.BinanceExchange, string, string, int) []exchange.Kline) {
	if fn == nil {
		navigatorLoadHistory = func(rest *exchange.BinanceExchange, symbol, interval string, n int) []exchange.Kline {
			return LoadRAMHistory(rest, symbol, interval, n)
		}
		return
	}
	navigatorLoadHistory = fn
}

func navigatorSourceOpKey(symbol, interval string) string {
	return symbol + "|" + interval + "|" + navigatorSourcePrice
}

func loadNavigatorHistory(rest *exchange.BinanceExchange, symbol, interval string, n int) []exchange.Kline {
	navCache.histLoads.Add(1)
	return navigatorLoadHistory(rest, symbol, interval, n)
}

// MergeNavigatorBootstrapSeries unions history with a Frame snapshot, Cap-closes, and keeps the last policyN bars.
func MergeNavigatorBootstrapSeries(history, frameSnap []exchange.Kline, nowMs int64, policyN int) []exchange.Kline {
	var merged []exchange.Kline
	switch {
	case len(history) == 0:
		merged = frameSnap
	case len(frameSnap) == 0:
		merged = history
	default:
		merged = exchange.MergeKlineSeries(history, frameSnap, exchange.AuthoritySettled, exchange.AuthorityFinal)
	}
	closed := EligibleClosedNavigatorKlines(merged, nowMs)
	if policyN > 0 && len(closed) > policyN {
		closed = closed[len(closed)-policyN:]
	}
	return closed
}

func beginNavigatorSourceOp(opKey string, keys []string) (release func(), joined bool) {
	for {
		navCache.mu.Lock()
		if op, ok := navCache.sourceOps[opKey]; ok {
			navCache.mu.Unlock()
			op.Wait()
			return func() {}, true
		}
		var wait *sync.WaitGroup
		for _, k := range keys {
			if b, ok := navCache.streamBusy[k]; ok {
				wait = b
				break
			}
		}
		if wait != nil {
			navCache.mu.Unlock()
			wait.Wait()
			continue
		}
		op := &sync.WaitGroup{}
		op.Add(1)
		if navCache.sourceOps == nil {
			navCache.sourceOps = make(map[string]*sync.WaitGroup)
		}
		navCache.sourceOps[opKey] = op
		busies := make([]*sync.WaitGroup, len(keys))
		for i, k := range keys {
			b := &sync.WaitGroup{}
			b.Add(1)
			navCache.streamBusy[k] = b
			busies[i] = b
		}
		navCache.mu.Unlock()
		return func() {
			navCache.mu.Lock()
			if cur, ok := navCache.sourceOps[opKey]; ok && cur == op {
				delete(navCache.sourceOps, opKey)
			}
			for i, k := range keys {
				if cur, ok := navCache.streamBusy[k]; ok && cur == busies[i] {
					delete(navCache.streamBusy, k)
				}
			}
			navCache.mu.Unlock()
			for _, b := range busies {
				b.Done()
			}
			op.Done()
		}, false
	}
}

func withholdStreamsLocked(specs []NavigatorStreamSpec) {
	for _, spec := range specs {
		if st, ok := navCache.streams[spec.Key]; ok && st != nil {
			st.reconcileRequired = true
		}
	}
}

type navigatorStreamHead struct {
	usable            bool
	reconcileRequired bool
	engine            *NavigatorEngine
	can               navigatorCanonical
	fp                uint64
	n                 int
	coverageFirst     int64
	coverageLast      int64
}

func snapshotStreamHeadsLocked(specs []NavigatorStreamSpec) map[string]navigatorStreamHead {
	out := make(map[string]navigatorStreamHead, len(specs))
	for _, spec := range specs {
		st := navCache.streams[spec.Key]
		if st == nil {
			continue
		}
		out[spec.Key] = navigatorStreamHead{
			usable:            streamUsableLocked(st),
			reconcileRequired: st.reconcileRequired,
			engine:            st.engine,
			can:               st.can,
			fp:                st.fp,
			n:                 st.n,
			coverageFirst:     st.coverageFirst,
			coverageLast:      st.coverageLast,
		}
	}
	return out
}

func restoreStreamHeadsAfterFailedHandoff(specs []NavigatorStreamSpec, heads map[string]navigatorStreamHead) {
	navCache.mu.Lock()
	defer navCache.mu.Unlock()
	for _, spec := range specs {
		st := navCache.streams[spec.Key]
		if st == nil {
			continue
		}
		prev, had := heads[spec.Key]
		if had && prev.usable {
			st.reconcileRequired = prev.reconcileRequired
			st.engine = prev.engine
			st.can = prev.can
			st.fp = prev.fp
			st.n = prev.n
			st.coverageFirst = prev.coverageFirst
			st.coverageLast = prev.coverageLast
			continue
		}
		st.reconcileRequired = true
	}
}

func executeNativeCandidates(specs []NavigatorStreamSpec, closed []exchange.Kline) []navigatorCandidate {
	out := make([]navigatorCandidate, 0, len(specs))
	if len(closed) == 0 {
		return out
	}
	for _, spec := range specs {
		if spec.Source != "" && spec.Source != navigatorSourcePrice {
			continue
		}
		highs, lows, _ := ExtractTrendlineData(closed, spec.TrendType)
		closes := ExtractCloses(closed)
		times := ExtractBarTimes(closed)
		eng := NewNavigatorEngine(spec.Settings)
		eng.Execute(highs, lows, closes, times)
		fp := navigatorSeriesFingerprint(highs, lows, closes, times)
		can := tagCanonicalLayer(canonicalFromEngine(eng, eng.histTimes), spec.Layer)
		out = append(out, navigatorCandidate{spec: spec, eng: eng, fp: fp, can: can})
	}
	return out
}

func reconcileCandidateTail(c *navigatorCandidate, snap2 []exchange.Kline) navigatorTailResult {
	if c == nil || c.eng == nil {
		return navigatorTailRetry
	}
	closed := EligibleClosedNavigatorKlines(snap2, navigatorNowMs())
	n := len(c.eng.histHigh)
	if n == 0 {
		if len(closed) == 0 {
			return navigatorTailRetry
		}
		return navigatorTailRetry
	}
	lastT := c.eng.histTimes[n-1]
	for _, k := range closed {
		if k.OpenTime < lastT {
			continue
		}
		h, l := priceHL(k, c.spec.TrendType)
		cl := k.Close
		if k.OpenTime == lastT {
			lh, ll, lc := c.eng.histHigh[n-1], c.eng.histLow[n-1], c.eng.histClose[n-1]
			if lh == h && ll == l && lc == cl {
				continue
			}
			c.heal = true
			return navigatorTailHeal
		}
		next, err := data.NextBarOpen(lastT, c.spec.Interval)
		if err != nil || k.OpenTime != next {
			return navigatorTailRetry
		}
		c.eng.Update(h, l, cl, k.OpenTime, n)
		if len(c.eng.histHigh) != n+1 {
			return navigatorTailRetry
		}
		n = len(c.eng.histHigh)
		lastT = c.eng.histTimes[n-1]
		c.fp = navigatorSeriesFingerprint(c.eng.histHigh, c.eng.histLow, c.eng.histClose, c.eng.histTimes)
		c.can = tagCanonicalLayer(canonicalFromEngine(c.eng, c.eng.histTimes), c.spec.Layer)
	}
	return navigatorTailOK
}

func publishNativeCandidates(cands []navigatorCandidate, bumpEpoch bool) {
	navCache.mu.Lock()
	for _, c := range cands {
		navCache.storeStreamLocked(c.spec.Key, c.eng, c.fp, len(c.eng.histHigh), c.can)
		st := navCache.streams[c.spec.Key]
		if st == nil {
			continue
		}
		if bumpEpoch {
			st.epoch++
			if st.epoch == 0 {
				st.epoch = 1
			}
		} else if st.epoch == 0 {
			st.epoch = 1
		}
		st.interval = c.spec.Interval
		st.settings = c.spec.Settings
		st.trendType = c.spec.TrendType
		st.source = navigatorSourcePrice
		st.layer = c.spec.Layer
		st.reconcileRequired = c.heal
		if n := len(c.eng.histHigh); n > 0 {
			st.lastHigh = c.eng.histHigh[n-1]
			st.lastLow = c.eng.histLow[n-1]
			st.lastClose = c.eng.histClose[n-1]
		}
		if len(c.eng.histTimes) > 0 {
			st.coverageFirst = c.eng.histTimes[0]
			st.coverageLast = c.eng.histTimes[len(c.eng.histTimes)-1]
		}
	}
	navCache.mu.Unlock()
	n := int64(len(cands))
	if bumpEpoch {
		navCache.rebuilds.Add(n)
	} else {
		navCache.bootstraps.Add(n)
	}
	navCache.executes.Add(n)
	for _, c := range cands {
		if c.spec.Symbol != "" && c.spec.Interval != "" {
			CancelNavigatorCapTimersForStream(c.spec.Symbol, c.spec.Interval)
			break
		}
	}
}

func runNativePriceHandoff(specs []NavigatorStreamSpec, rest *exchange.BinanceExchange, symbol, interval string, snapFn func() []exchange.Kline, bumpEpoch bool) bool {
	if len(specs) == 0 || snapFn == nil {
		return false
	}
	if bumpEpoch {
		navCache.mu.Lock()
		withholdStreamsLocked(specs)
		navCache.mu.Unlock()
	}
	for attempt := 0; attempt < navigatorHandoffMaxAttempts; attempt++ {
		history := loadNavigatorHistory(rest, symbol, interval, NavigatorBootstrapNativeBars)
		snap1 := snapFn()
		series := MergeNavigatorBootstrapSeries(history, snap1, navigatorNowMs(), NavigatorBootstrapNativeBars)
		if len(series) == 0 {
			continue
		}
		cands := executeNativeCandidates(specs, series)
		if len(cands) == 0 {
			continue
		}
		snap2 := snapFn()
		heal := false
		retry := false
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
		publishNativeCandidates(cands, bumpEpoch)
		return true
	}
	return false
}

// NavigatorNativePriceBootstrap is the V1 two-snapshot Execute for demanded Price layers.
func NavigatorNativePriceBootstrap(specs []NavigatorStreamSpec, rest *exchange.BinanceExchange, symbol, interval string, snapFn func() []exchange.Kline, bumpEpoch bool) bool {
	if !NavigatorUsesHistoricalBootstrap(interval) || len(specs) == 0 {
		return false
	}
	keys := make([]string, len(specs))
	for i, s := range specs {
		keys[i] = s.Key
	}
	release, joined := beginNavigatorSourceOp(navigatorSourceOpKey(symbol, interval), keys)
	if joined {
		all := true
		for _, s := range specs {
			if !NavigatorHasStream(s.Key) {
				all = false
				break
			}
		}
		return all
	}
	defer release()
	ok := runNativePriceHandoff(specs, rest, symbol, interval, snapFn, bumpEpoch)
	if ok {
		tagIslandOnStreams(specs, 0, 0, true)
	}
	return ok
}
