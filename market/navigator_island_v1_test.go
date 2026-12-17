package market_test

import (
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/market"
)

func TestIsland_Bootstrap3000ThenReplace(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	boot := v1Closed(3000, 60_000)
	island := v1Closed(5000, 60_000)
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline { return boot })
	market.SetNavigatorLoadHistoryRangeForTest(func(_ *exchange.BinanceExchange, _, _ string, _, _ int64, n int) []exchange.Kline {
		if n < len(island) {
			return island[len(island)-n:]
		}
		return island
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	snap := func() []exchange.Kline { return boot }
	if !market.NavigatorNativePriceBootstrap(specs, nil, "BTCUSDT", "1m", snap, false) {
		t.Fatal("boot")
	}
	if market.NavigatorStreamN(specs[0].Key) != 3000 {
		t.Fatalf("boot n=%d", market.NavigatorStreamN(specs[0].Key))
	}
	from, to := island[0].OpenTime, island[len(island)-1].OpenTime
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", from, to, func() []exchange.Kline { return island }) {
		t.Fatal("island")
	}
	n := market.NavigatorStreamN(specs[0].Key)
	if n != 5000 {
		t.Fatalf("island n=%d want 5000", n)
	}
	if n > market.NavigatorMaxWindowBars {
		t.Fatalf("exceeded cap")
	}
}

func TestIsland_NeverExceeds9000(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	huge := v1Closed(12000, 60_000)
	market.SetNavigatorLoadHistoryRangeForTest(func(_ *exchange.BinanceExchange, _, _ string, _, _ int64, n int) []exchange.Kline {
		if n < len(huge) {
			return huge[len(huge)-n:]
		}
		return huge
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	from, to := huge[0].OpenTime, huge[len(huge)-1].OpenTime
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", from, to, func() []exchange.Kline { return huge[len(huge)-400:] }) {
		t.Fatal("island")
	}
	n := market.NavigatorStreamN(specs[0].Key)
	warm := market.NavigatorWarmupBars(specs)
	if n > market.NavigatorMaxWindowBars+warm {
		t.Fatalf("n=%d cap=%d+%d", n, market.NavigatorMaxWindowBars, warm)
	}
	output := huge[len(huge)-market.NavigatorMaxWindowBars:]
	rows := market.InspectNavigatorCoverage("BTCUSDT", "1m")
	if len(rows) == 0 {
		t.Fatal("coverage")
	}
	if rows[0].HistLast != output[len(output)-1].OpenTime {
		t.Fatalf("histLast=%d want %d", rows[0].HistLast, output[len(output)-1].OpenTime)
	}
	if rows[0].HistFirst > output[0].OpenTime {
		t.Fatalf("histFirst=%d dropped requested output left %d", rows[0].HistFirst, output[0].OpenTime)
	}
}

func TestIsland_PrependReplacesNotAccumulates(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	a := v1Closed(4000, 60_000)
	b := v1Closed(4500, 60_000)
	var which atomic.Int64
	market.SetNavigatorLoadHistoryRangeForTest(func(_ *exchange.BinanceExchange, _, _ string, _, _ int64, n int) []exchange.Kline {
		if which.Load() == 0 {
			return a
		}
		return b
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", a[0].OpenTime, a[len(a)-1].OpenTime, func() []exchange.Kline { return a }) {
		t.Fatal("a")
	}
	which.Store(1)
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", b[0].OpenTime, b[len(b)-1].OpenTime, func() []exchange.Kline { return b }) {
		t.Fatal("b")
	}
	if market.NavigatorStreamN(specs[0].Key) != 4500 {
		t.Fatalf("n=%d want 4500 not 4000+4500", market.NavigatorStreamN(specs[0].Key))
	}
}

func TestIsland_ChunkedPrependCoalesce(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	started := make(chan struct{})
	block := make(chan struct{})
	var loads atomic.Int64
	final := v1Closed(6000, 60_000)
	mid := final[1000:]
	first := final[2000:]
	market.SetNavigatorLoadHistoryRangeForTest(func(_ *exchange.BinanceExchange, _, _ string, from, to int64, n int) []exchange.Kline {
		loads.Add(1)
		if loads.Load() == 1 {
			close(started)
			<-block
		}
		out := make([]exchange.Kline, 0, len(final))
		for _, k := range final {
			if k.OpenTime >= from && k.OpenTime <= to {
				out = append(out, k)
			}
		}
		if len(out) > n {
			out = out[len(out)-n:]
		}
		return out
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		_ = market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", first[0].OpenTime, first[len(first)-1].OpenTime, func() []exchange.Kline { return first })
	}()
	<-started
	wg.Add(2)
	go func() {
		defer wg.Done()
		_ = market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", mid[0].OpenTime, mid[len(mid)-1].OpenTime, func() []exchange.Kline { return mid })
	}()
	go func() {
		defer wg.Done()
		_ = market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", final[0].OpenTime, final[len(final)-1].OpenTime, func() []exchange.Kline { return final })
	}()
	close(block)
	wg.Wait()
	if loads.Load() > 3 {
		t.Fatalf("loads=%d", loads.Load())
	}
	n := market.NavigatorStreamN(specs[0].Key)
	rows := market.InspectNavigatorCoverage("BTCUSDT", "1m")
	if len(rows) == 0 {
		t.Fatal("expected coverage after coalesced island")
	}
	wantLast := final[len(final)-1].OpenTime
	if rows[0].HistLast != wantLast {
		t.Fatalf("joined waiter histLast=%d n=%d want last=%d (latest pending window)", rows[0].HistLast, n, wantLast)
	}
}

func TestIsland_HistoryOnlyNoLiveUpdate(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	hist := v1Closed(80, 60_000)
	live := v1Closed(40, 60_000)
	live[0].OpenTime = hist[len(hist)-1].OpenTime + 3600_000
	for i := 1; i < len(live); i++ {
		live[i].OpenTime = live[i-1].OpenTime + 60_000
		live[i].CloseTime = live[i].OpenTime + 59_999
	}
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline { return hist })
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", hist[0].OpenTime, hist[len(hist)-1].OpenTime, func() []exchange.Kline { return live }) {
		t.Fatal("island")
	}
	if market.NavigatorStreamLiveTip(specs[0].Key) {
		t.Fatal("expected history-only window")
	}
	n0 := market.NavigatorStreamN(specs[0].Key)
	nxt := live[len(live)-1]
	st := market.NavigatorLivePriceNative("BTCUSDT", "1m", n31Panes(), nxt, nil, live, nil, func() []exchange.Kline { return live })
	if st[specs[0].Key] == market.NavigatorApplyUpdated {
		t.Fatal("live Update on history window")
	}
	if market.NavigatorStreamN(specs[0].Key) != n0 {
		t.Fatal("n changed")
	}
}

func TestIsland_LiveTipStillUpdates(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	hist := v1Closed(80, 60_000)
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline { return hist })
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", hist[0].OpenTime, hist[len(hist)-1].OpenTime, func() []exchange.Kline { return hist }) {
		t.Fatal("island")
	}
	if !market.NavigatorStreamLiveTip(specs[0].Key) {
		t.Fatal("want live tip")
	}
	nxt := hist[len(hist)-1]
	nxt.OpenTime, _ = data.NextBarOpen(nxt.OpenTime, "1m")
	nxt.CloseTime, _ = data.BarCloseTimeMs(nxt.OpenTime, "1m")
	nxt.High, nxt.Low, nxt.Close = 120, 80, 100
	st := market.NavigatorLivePriceNative("BTCUSDT", "1m", n31Panes(), nxt, nil, append(hist, nxt), nil, func() []exchange.Kline { return append(hist, nxt) })
	if st[specs[0].Key] != market.NavigatorApplyUpdated {
		t.Fatalf("status=%v", st[specs[0].Key])
	}
}

func TestIsland_SameBoundsNoExecute(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	hist := v1Closed(80, 60_000)
	var loads atomic.Int64
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline {
		loads.Add(1)
		return hist
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	from, to := hist[0].OpenTime, hist[len(hist)-1].OpenTime
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", from, to, func() []exchange.Kline { return hist }) {
		t.Fatal("first")
	}
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", from, to, func() []exchange.Kline { return hist }) {
		t.Fatal("second")
	}
	if loads.Load() != 1 {
		t.Fatalf("loads=%d want 1 (pan/same island)", loads.Load())
	}
}

func TestIsland_ContainedDemandNoExecute(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	hist := v1Closed(200, 60_000)
	var loads atomic.Int64
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline {
		loads.Add(1)
		return hist
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	from, to := hist[0].OpenTime, hist[len(hist)-1].OpenTime
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", from, to, func() []exchange.Kline { return hist }) {
		t.Fatal("full")
	}
	innerFrom, innerTo := hist[40].OpenTime, hist[180].OpenTime
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", innerFrom, innerTo, func() []exchange.Kline { return hist[40:181] }) {
		t.Fatal("inner")
	}
	if loads.Load() != 1 {
		t.Fatalf("loads=%d want 1 (contained island)", loads.Load())
	}
}

func TestIsland_LiveTipToMsAdvanceNoExecute(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	hist := v1Closed(80, 60_000)
	var loads atomic.Int64
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline {
		loads.Add(1)
		return hist
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	from, to := hist[0].OpenTime, hist[len(hist)-1].OpenTime
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", from, to, func() []exchange.Kline { return hist }) {
		t.Fatal("first")
	}
	next, err := data.NextBarOpen(to, "1m")
	if err != nil {
		t.Fatal(err)
	}
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", from, next, func() []exchange.Kline { return hist }) {
		t.Fatal("forming tip")
	}
	if loads.Load() != 1 {
		t.Fatalf("loads=%d want 1 (live tip +1 bar)", loads.Load())
	}
}

func TestIsland_ChangedLeftEdgeReplaces(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	a := v1Closed(80, 60_000)
	b := v1Closed(80, 60_000)
	delta := a[0].OpenTime - 40*86_400_000 - b[len(b)-1].OpenTime
	for i := range b {
		b[i].OpenTime += delta
		b[i].CloseTime = b[i].OpenTime + 59_999
	}
	var which atomic.Int64
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline {
		if which.Load() == 0 {
			return a
		}
		return b
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", a[0].OpenTime, a[len(a)-1].OpenTime, func() []exchange.Kline { return a }) {
		t.Fatal("a")
	}
	which.Store(1)
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", b[0].OpenTime, b[len(b)-1].OpenTime, func() []exchange.Kline { return b }) {
		t.Fatal("b")
	}
	if market.NavigatorStreamN(specs[0].Key) != 80 {
		t.Fatalf("n=%d", market.NavigatorStreamN(specs[0].Key))
	}
}

func TestIsland_BoundHistWindowLive(t *testing.T) {
	e := market.NewNavigatorEngine(market.NavigatorSettings{SwingLength: 2, PivotRight: 1, MaxLineBars: 50})
	n := 120
	h := make([]float64, n)
	l := make([]float64, n)
	c := make([]float64, n)
	tm := make([]int64, n)
	for i := 0; i < n; i++ {
		h[i], l[i], c[i] = 100, 90, 95
		tm[i] = int64(i) * 60_000
	}
	e.Execute(h, l, c, tm)
	e.BoundHistWindow(40)
	if market.NavigatorEngineHistNForTest(e) != 40 {
		t.Fatalf("n=%d", market.NavigatorEngineHistNForTest(e))
	}
}

func TestIsland_ReturnToLiveRebuilds(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	live := v1Closed(90, 60_000)
	old := v1Closed(80, 60_000)
	delta := live[0].OpenTime - 30*86_400_000 - old[len(old)-1].OpenTime
	for i := range old {
		old[i].OpenTime += delta
		old[i].CloseTime = old[i].OpenTime + 59_999
	}
	var which atomic.Int64
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline {
		if which.Load() == 0 {
			return old
		}
		return live
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", old[0].OpenTime, old[len(old)-1].OpenTime, func() []exchange.Kline { return live }) {
		t.Fatal("hist")
	}
	if market.NavigatorStreamLiveTip(specs[0].Key) {
		t.Fatal("hist should not be live tip")
	}
	which.Store(1)
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", live[0].OpenTime, live[len(live)-1].OpenTime, func() []exchange.Kline { return live }) {
		t.Fatal("live")
	}
	if !market.NavigatorStreamLiveTip(specs[0].Key) {
		t.Fatal("want live tip after return")
	}
}

func TestIsland_GapUsesActiveWindow(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	hist := v1Closed(80, 60_000)
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline {
		t.Fatal("gap must not use 3000 bootstrap loader")
		return nil
	})
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline { return hist })
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", hist[0].OpenTime, hist[len(hist)-1].OpenTime, func() []exchange.Kline { return hist }) {
		t.Fatal("island")
	}
	gap := hist[len(hist)-1]
	gap.OpenTime, _ = data.NextBarOpen(gap.OpenTime, "1m")
	gap.OpenTime, _ = data.NextBarOpen(gap.OpenTime, "1m")
	gap.CloseTime, _ = data.BarCloseTimeMs(gap.OpenTime, "1m")
	st := market.NavigatorLivePriceNative("BTCUSDT", "1m", n31Panes(), gap, nil, hist, nil, func() []exchange.Kline { return hist })
	if st[specs[0].Key] != market.NavigatorApplyRebuilt {
		t.Fatalf("status=%v", st[specs[0].Key])
	}
	if market.NavigatorStreamN(specs[0].Key) != 80 {
		t.Fatalf("gap n=%d", market.NavigatorStreamN(specs[0].Key))
	}
}

func TestIsland_ExecuteTimingNear9000(t *testing.T) {
	settings := market.NavigatorSettings{SwingLength: 5, PivotRight: 1, MaxLineBars: 5000}
	for _, n := range []int{3000, 9000} {
		kl := v1Closed(n, 60_000)
		highs, lows, _ := market.ExtractTrendlineData(kl, market.NavigatorTrendWicks)
		closes := market.ExtractCloses(kl)
		times := market.ExtractBarTimes(kl)
		eng := market.NewNavigatorEngine(settings)
		start := time.Now()
		eng.Execute(highs, lows, closes, times)
		t.Logf("Execute n=%d elapsed=%s histN=%d", n, time.Since(start), market.NavigatorEngineHistNForTest(eng))
		if market.NavigatorEngineHistNForTest(eng) != n {
			t.Fatalf("hist")
		}
	}
}

func TestIsland_Requested9000ReadyKeepsWarmupAndOutput(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	warm := market.NavigatorWarmupBars(specs)
	full := v1Closed(market.NavigatorMaxWindowBars+warm, 60_000)
	from := full[warm].OpenTime
	to := full[len(full)-1].OpenTime
	market.SetNavigatorLoadHistoryRangeForTest(func(_ *exchange.BinanceExchange, _, _ string, _, _ int64, n int) []exchange.Kline {
		if n < len(full) {
			return full[len(full)-n:]
		}
		return full
	})
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", from, to, func() []exchange.Kline { return full[warm:] }) {
		t.Fatal("island")
	}
	rows := market.InspectNavigatorCoverage("BTCUSDT", "1m")
	if len(rows) == 0 {
		t.Fatal("coverage")
	}
	if rows[0].HistFirst > from {
		t.Fatalf("histFirst=%d > fromMs=%d", rows[0].HistFirst, from)
	}
	if rows[0].HistLast < full[len(full)-1].OpenTime {
		t.Fatalf("histLast")
	}
	var outputN int
	for _, k := range full[warm:] {
		if k.OpenTime >= from && k.OpenTime <= to {
			outputN++
		}
	}
	if outputN != market.NavigatorMaxWindowBars {
		t.Fatalf("outputN=%d", outputN)
	}
	packed := market.PackLiveNavigators("BTCUSDT", "1m", n31Panes(), from, to)
	if packed["price"].PackStatus != market.NavigatorPackReady {
		t.Fatalf("status=%s", packed["price"].PackStatus)
	}
}

func TestIsland_ShortSeriesRemainsIncomplete(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	full := v1Closed(9000, 60_000)
	short := full[len(full)-3000:]
	from, to := full[0].OpenTime, full[len(full)-1].OpenTime
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline {
		return short
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", from, to, func() []exchange.Kline { return short }) {
		t.Fatal("island")
	}
	packed := market.PackLiveNavigators("BTCUSDT", "1m", n31Panes(), from, to)
	if packed["price"].PackStatus != market.NavigatorPackIncomplete {
		t.Fatalf("status=%s want incomplete", packed["price"].PackStatus)
	}
}
