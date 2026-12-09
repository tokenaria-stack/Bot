package market

import (
	"encoding/binary"
	"fmt"
	"hash/fnv"
	"math"
	"strconv"
	"sync"
	"sync/atomic"
)

const (
	navigatorCacheMax = 48

	NavigatorLayerLong   = "long"
	NavigatorLayerMedium = "medium"
	NavigatorLayerShort  = "short"

	NavigatorEndReplaced   = "replaced"
	NavigatorEndExpired    = "expired"
	NavigatorEndCloseBreak = "close_break"

	NavigatorMarkerCloseBreak      = "CloseBreak"
	NavigatorMarkerCloseBreakLong  = "CloseBreakLong"
	NavigatorMarkerCloseBreakShort = "CloseBreakShort"

	NavigatorPackReady       = "ready"
	NavigatorPackIncomplete  = "incomplete"
	NavigatorPackFailed      = "failed"
	NavigatorMarkerPrevH      = "PrevH"
	NavigatorMarkerPrevL      = "PrevL"
	NavigatorMarkerWickBreak  = "WickBreak"
	NavigatorMarkerLabel      = "Label"
)

// navigatorCanonical is the unclipped calculation result for one layer.
type navigatorCanonical struct {
	Lines        []NavigatorLineDTO
	Markers      []NavigatorMarkerDTO
	TrendHistory []int
	BarTimes     []int64
}

type navigatorInflight struct {
	wg  sync.WaitGroup
	val navigatorCanonical
}

// navigatorRetain is one layer calculation stream: engine + last proven series.
type navigatorRetain struct {
	engine *NavigatorEngine
	fp     uint64
	n      int
	gen    uint64
	epoch  uint64
	can    navigatorCanonical

	interval          string
	source            string
	layer             string
	settings          NavigatorSettings
	trendType         string
	lastHigh          float64
	lastLow           float64
	lastClose         float64
	reconcileRequired bool
	coverageFirst     int64
	coverageLast      int64
	windowLiveTip     bool
	islandFromMs      int64
	islandToMs        int64
}

type navigatorLayerCache struct {
	mu         sync.Mutex
	streams    map[string]*navigatorRetain
	order      []string
	inflight   map[string]*navigatorInflight
	streamBusy map[string]*sync.WaitGroup
	hits       atomic.Int64
	misses     atomic.Int64
	executes   atomic.Int64
	updates    atomic.Int64

	holders map[string]map[string]struct{}
	demand  map[string]int
	pinned  map[string]struct{}

	liveUpdates atomic.Int64
	liveIgnores atomic.Int64
	bootstraps  atomic.Int64
	rebuilds    atomic.Int64

	sourceOps  map[string]*sync.WaitGroup
	histLoads  atomic.Int64
	microLoads atomic.Int64
	islands    map[string]*navigatorIslandGroup
}

var navCache = newNavigatorLayerCache()

func newNavigatorLayerCache() *navigatorLayerCache {
	c := &navigatorLayerCache{
		streams:    make(map[string]*navigatorRetain),
		inflight:   make(map[string]*navigatorInflight),
		streamBusy: make(map[string]*sync.WaitGroup),
		sourceOps:  make(map[string]*sync.WaitGroup),
		islands:    make(map[string]*navigatorIslandGroup),
	}
	c.resetN3Locked()
	return c
}

func ResetNavigatorCacheForTest() {
	navCapMu.Lock()
	for _, t := range navCapTimers {
		if t != nil && t.cancel != nil {
			t.cancel()
		}
	}
	navCapTimers = map[string]*navigatorCapTimer{}
	navCapMu.Unlock()

	navCache.mu.Lock()
	navCache.streams = make(map[string]*navigatorRetain)
	navCache.order = nil
	navCache.inflight = make(map[string]*navigatorInflight)
	navCache.streamBusy = make(map[string]*sync.WaitGroup)
	navCache.sourceOps = make(map[string]*sync.WaitGroup)
	navCache.islands = make(map[string]*navigatorIslandGroup)
	navCache.resetN3Locked()
	navCache.mu.Unlock()
	navCache.histLoads.Store(0)
	navCache.microLoads.Store(0)
	navCache.hits.Store(0)
	navCache.misses.Store(0)
	navCache.executes.Store(0)
	navCache.updates.Store(0)
	ExtractDAGNavigatorSeriesCalls.Store(0)
	ReplayDAGKlinesCalls.Store(0)
	NavigatorExecuteCalls.Store(0)
	NavigatorUpdateCalls.Store(0)
	NavigatorResolveCalls.Store(0)
}

func NavigatorCacheStats() (hits, misses int64) {
	return navCache.hits.Load(), navCache.misses.Load()
}

// NavigatorCacheN21Stats returns hit / full-Execute / one-bar-Update counts.
func NavigatorCacheN21Stats() (hits, executes, updates int64) {
	return navCache.hits.Load(), navCache.executes.Load(), navCache.updates.Load()
}

func canonicalFromEngine(engine *NavigatorEngine, barTimes []int64) navigatorCanonical {
	dto := engine.GetResultDTO()
	return navigatorCanonical{
		Lines:        dto.Lines,
		Markers:      dto.Markers,
		TrendHistory: append([]int(nil), engine.TrendHistory...),
		BarTimes:     append([]int64(nil), barTimes...),
	}
}

func (c *navigatorLayerCache) resolve(
	streamKey string,
	seriesFP uint64,
	highs, lows, closes []float64,
	barTimes []int64,
	settings NavigatorSettings,
) navigatorCanonical {
	NavigatorResolveCalls.Add(1)
	n := len(highs)
	opKey := streamKey + "|" + strconv.FormatUint(seriesFP, 10)

	for {
		c.mu.Lock()
		if e, ok := c.streams[streamKey]; ok && e.fp == seriesFP && e.n == n {
			c.touchLocked(streamKey)
			c.mu.Unlock()
			c.hits.Add(1)
			return cloneCanonical(e.can)
		}
		if w, ok := c.inflight[opKey]; ok {
			c.mu.Unlock()
			w.wg.Wait()
			c.hits.Add(1)
			return cloneCanonical(w.val)
		}
		if busy, ok := c.streamBusy[streamKey]; ok {
			c.mu.Unlock()
			busy.Wait()
			continue // reread retained fp/n; do not keep a pre-wait snapshot
		}
		break
	}

	w := &navigatorInflight{}
	w.wg.Add(1)
	c.inflight[opKey] = w
	busy := &sync.WaitGroup{}
	busy.Add(1)
	c.streamBusy[streamKey] = busy

	st, ok := c.streams[streamKey]
	appendOK := false
	var gen uint64
	var eng *NavigatorEngine
	var idx int
	if ok && st != nil && st.engine != nil && n == st.n+1 && st.n > 0 && n <= len(lows) && n <= len(closes) && n <= len(barTimes) {
		prefix := navigatorSeriesFingerprint(highs[:st.n], lows[:st.n], closes[:st.n], barTimes[:st.n])
		if prefix == st.fp {
			appendOK = true
			gen = st.gen
			eng = st.engine
			idx = st.n
		}
	}
	c.mu.Unlock()

	var can navigatorCanonical
	usedUpdate := false
	if appendOK {
		eng.Update(highs[idx], lows[idx], closes[idx], barTimes[idx], idx)
		if len(eng.histHigh) == n {
			can = canonicalFromEngine(eng, barTimes)
			usedUpdate = true
		}
	}
	if !usedUpdate {
		engine := NewNavigatorEngine(settings)
		engine.Execute(highs, lows, closes, barTimes)
		can = canonicalFromEngine(engine, barTimes)
		eng = engine
	}

	c.mu.Lock()
	delete(c.inflight, opKey)
	if usedUpdate {
		if cur, ok := c.streams[streamKey]; ok && cur == st && cur.gen == gen && cur.engine == eng {
			cur.fp = seriesFP
			cur.n = n
			cur.can = can
			c.touchLocked(streamKey)
			c.updates.Add(1)
			c.misses.Add(1)
		} else if cur, ok := c.streams[streamKey]; ok && cur.fp == seriesFP && cur.n == n {
			can = cur.can
			c.hits.Add(1)
		} else {
			usedUpdate = false
			engine := NewNavigatorEngine(settings)
			c.mu.Unlock()
			engine.Execute(highs, lows, closes, barTimes)
			can = canonicalFromEngine(engine, barTimes)
			c.mu.Lock()
			c.storeStreamLocked(streamKey, engine, seriesFP, n, can)
			c.executes.Add(1)
			c.misses.Add(1)
		}
	} else {
		c.storeStreamLocked(streamKey, eng, seriesFP, n, can)
		c.executes.Add(1)
		c.misses.Add(1)
	}
	w.val = can
	delete(c.streamBusy, streamKey)
	w.wg.Done()
	busy.Done()
	c.mu.Unlock()
	return cloneCanonical(can)
}

func (c *navigatorLayerCache) storeStreamLocked(key string, engine *NavigatorEngine, fp uint64, n int, can navigatorCanonical) {
	if e, ok := c.streams[key]; ok {
		e.engine = engine
		e.fp = fp
		e.n = n
		e.gen++
		e.can = can
		c.touchLocked(key)
		return
	}
	for len(c.order) >= navigatorCacheMax {
		evicted := false
		for i, old := range c.order {
			if _, pin := c.pinned[old]; pin {
				continue
			}
			c.order = append(c.order[:i], c.order[i+1:]...)
			delete(c.streams, old)
			evicted = true
			break
		}
		if !evicted {
			break
		}
	}
	if len(c.order) >= navigatorCacheMax {
		if _, pin := c.pinned[key]; !pin {
			return
		}
		return
	}
	c.streams[key] = &navigatorRetain{engine: engine, fp: fp, n: n, can: can, epoch: 1}
	c.order = append(c.order, key)
}

func (c *navigatorLayerCache) touchLocked(key string) {
	for i, k := range c.order {
		if k == key {
			c.order = append(c.order[:i], c.order[i+1:]...)
			c.order = append(c.order, key)
			return
		}
	}
}

func cloneCanonical(in navigatorCanonical) navigatorCanonical {
	out := navigatorCanonical{}
	if len(in.Lines) > 0 {
		out.Lines = append([]NavigatorLineDTO(nil), in.Lines...)
	}
	if len(in.Markers) > 0 {
		out.Markers = append([]NavigatorMarkerDTO(nil), in.Markers...)
	}
	if len(in.TrendHistory) > 0 {
		out.TrendHistory = append([]int(nil), in.TrendHistory...)
	}
	if len(in.BarTimes) > 0 {
		out.BarTimes = append([]int64(nil), in.BarTimes...)
	}
	return out
}

func navigatorSeriesFingerprint(highs, lows, closes []float64, times []int64) uint64 {
	h := fnv.New64a()
	var buf [8]byte
	writeF64 := func(v float64) {
		binary.LittleEndian.PutUint64(buf[:], math.Float64bits(v))
		_, _ = h.Write(buf[:])
	}
	writeI64 := func(v int64) {
		binary.LittleEndian.PutUint64(buf[:], uint64(v))
		_, _ = h.Write(buf[:])
	}
	n := len(highs)
	writeI64(int64(n))
	for i := 0; i < n; i++ {
		writeI64(timesSafe(times, i))
		writeF64(highs[i])
		if i < len(lows) {
			writeF64(lows[i])
		}
		if i < len(closes) {
			writeF64(closes[i])
		}
	}
	return h.Sum64()
}

// NavigatorSeriesFingerprintForTest exposes the cache-identity fingerprint (N2).
func NavigatorSeriesFingerprintForTest(highs, lows, closes []float64, times []int64) uint64 {
	return navigatorSeriesFingerprint(highs, lows, closes, times)
}

func timesSafe(times []int64, i int) int64 {
	if i >= 0 && i < len(times) {
		return times[i]
	}
	return 0
}

func navigatorLayerSpecDigest(ui NavigatorUISettings, swingLen int, style, trendType string) string {
	return fmt.Sprintf("len=%d|style=%s|tt=%s|mom=%t|mb=%d|mp=%g|hold=%t|hb=%d",
		swingLen, style, trendType,
		ui.MomentumEnabled, ui.MomentumBars, ui.MomentumPercent,
		ui.TimeHoldEnabled, ui.TimeHoldBars)
}

func navigatorStreamKey(symbol, interval, source, layer, digest string, oscGen int64) string {
	return fmt.Sprintf("%s|%s|%s|%s|%s|%d", symbol, interval, source, layer, digest, oscGen)
}

func tagCanonicalLayer(can navigatorCanonical, layer string) navigatorCanonical {
	for i := range can.Lines {
		can.Lines[i].Layer = layer
	}
	for i := range can.Markers {
		can.Markers[i].Layer = layer
	}
	return can
}
