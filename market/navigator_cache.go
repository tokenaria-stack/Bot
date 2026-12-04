package market

import (
	"encoding/binary"
	"fmt"
	"hash/fnv"
	"math"
	"sync"
	"sync/atomic"

	"trading_bot/exchange"
)

const (
	navigatorCacheMax = 48

	NavigatorLayerLong   = "long"
	NavigatorLayerMedium = "medium"
	NavigatorLayerShort  = "short"

	NavigatorEndReplaced   = "replaced"
	NavigatorEndExpired    = "expired"
	NavigatorEndCloseBreak = "close_break"

	NavigatorMarkerCloseBreak = "CloseBreak"
)

// navigatorCanonical is the unclipped calculation result for one layer.
type navigatorCanonical struct {
	Lines        []NavigatorLineDTO
	Markers      []NavigatorMarkerDTO
	TrendHistory []int
	BarTimes     []int64
}

type navigatorCacheEntry struct {
	key string
	val navigatorCanonical
}

type navigatorInflight struct {
	wg  sync.WaitGroup
	val navigatorCanonical
}

type navigatorLayerCache struct {
	mu       sync.Mutex
	entries  map[string]*navigatorCacheEntry
	order    []string
	inflight map[string]*navigatorInflight
	hits     atomic.Int64
	misses   atomic.Int64
}

var navCache = newNavigatorLayerCache()

func newNavigatorLayerCache() *navigatorLayerCache {
	return &navigatorLayerCache{
		entries:  make(map[string]*navigatorCacheEntry),
		inflight: make(map[string]*navigatorInflight),
	}
}

func ResetNavigatorCacheForTest() {
	navCache.mu.Lock()
	navCache.entries = make(map[string]*navigatorCacheEntry)
	navCache.order = nil
	navCache.inflight = make(map[string]*navigatorInflight)
	navCache.mu.Unlock()
	navCache.hits.Store(0)
	navCache.misses.Store(0)
}

func NavigatorCacheStats() (hits, misses int64) {
	return navCache.hits.Load(), navCache.misses.Load()
}

func (c *navigatorLayerCache) getOrCompute(key string, compute func() navigatorCanonical) navigatorCanonical {
	c.mu.Lock()
	if e, ok := c.entries[key]; ok {
		c.touchLocked(key)
		c.mu.Unlock()
		c.hits.Add(1)
		return cloneCanonical(e.val)
	}
	if w, ok := c.inflight[key]; ok {
		c.mu.Unlock()
		w.wg.Wait()
		c.hits.Add(1)
		return cloneCanonical(w.val)
	}
	w := &navigatorInflight{}
	w.wg.Add(1)
	c.inflight[key] = w
	c.mu.Unlock()

	val := compute()
	w.val = val
	w.wg.Done()

	c.mu.Lock()
	delete(c.inflight, key)
	c.storeLocked(key, val)
	c.mu.Unlock()
	c.misses.Add(1)
	return cloneCanonical(val)
}

func (c *navigatorLayerCache) storeLocked(key string, val navigatorCanonical) {
	if _, ok := c.entries[key]; ok {
		c.entries[key].val = val
		c.touchLocked(key)
		return
	}
	for len(c.order) >= navigatorCacheMax {
		old := c.order[0]
		c.order = c.order[1:]
		delete(c.entries, old)
	}
	c.entries[key] = &navigatorCacheEntry{key: key, val: val}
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

func navigatorLayerCacheKey(
	symbol, interval, source, layer string,
	digest string,
	seriesFP uint64,
	lastClosedOpen, htfBound, oscGen int64,
) string {
	return fmt.Sprintf("%s|%s|%s|%s|%s|%d|%d|%d|%d",
		symbol, interval, source, layer, digest, seriesFP, lastClosedOpen, htfBound, oscGen)
}

func lastClosedOpenTime(klines []exchange.Kline) int64 {
	if len(klines) == 0 {
		return 0
	}
	return klines[len(klines)-1].OpenTime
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
