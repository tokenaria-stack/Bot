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

func v1ThreePanes() map[string]market.NavigatorUISettings {
	return map[string]market.NavigatorUISettings{
		"price": {
			Enabled: true, Source: "Price", TrendType: market.NavigatorTrendWicks,
			UseLong: true, LongLen: 5, UseMedium: true, MediumLen: 4, UseShort: true, ShortLen: 3,
		},
	}
}

func v1Closed(n int, stepMs int64) []exchange.Kline {
	now := time.Now().UnixMilli()
	out := make([]exchange.Kline, n)
	base := now - int64(n)*stepMs - 3_600_000
	for i := 0; i < n; i++ {
		openT := base + int64(i)*stepMs
		px := 100 + float64(i%7)
		out[i] = exchange.Kline{
			OpenTime: openT, CloseTime: openT + stepMs - 1,
			Open: px, High: px + 2, Low: px - 2, Close: px + 1, Volume: 1,
		}
	}
	return out
}

func TestV1_CatalogIDsOnly(t *testing.T) {
	for _, id := range []string{"1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "6h", "8h", "12h", "1d"} {
		if !market.NavigatorUsesHistoricalBootstrap(id) {
			t.Fatalf("%s should use V1 bootstrap", id)
		}
	}
	for _, id := range []string{"1s", "5s", "2m", "10m", "3h", "1w", "1M"} {
		if market.NavigatorUsesHistoricalBootstrap(id) {
			t.Fatalf("%s must not use V1 bootstrap", id)
		}
	}
	if market.FrameBootKlineLimit != 400 {
		t.Fatalf("FrameBootKlineLimit=%d", market.FrameBootKlineLimit)
	}
	if market.NavigatorBootstrapNativeBars != 3000 {
		t.Fatalf("policyN=%d", market.NavigatorBootstrapNativeBars)
	}
}

func TestV1_MergeCapAndPrecedence(t *testing.T) {
	hist := v1Closed(3000, 60_000)
	frame := v1Closed(400, 60_000)
	// Overlap last 400 of history with different Close; Frame must win (Final).
	base := hist[len(hist)-400].OpenTime
	for i := range frame {
		frame[i].OpenTime = base + int64(i)*60_000
		frame[i].CloseTime = frame[i].OpenTime + 59_999
		frame[i].Close = 999
		frame[i].Open = 999
		frame[i].High = 1000
		frame[i].Low = 998
	}
	merged := market.MergeNavigatorBootstrapSeries(hist, frame, time.Now().UnixMilli(), 3000)
	if len(merged) != 3000 {
		t.Fatalf("len=%d want 3000 (not 3000+400)", len(merged))
	}
	for i := 1; i < len(merged); i++ {
		if merged[i].OpenTime <= merged[i-1].OpenTime {
			t.Fatalf("not chronological at %d", i)
		}
	}
	last := merged[len(merged)-1]
	if last.Close != 999 {
		t.Fatalf("Frame precedence Close=%v", last.Close)
	}
	seen := map[int64]int{}
	for _, k := range merged {
		seen[k.OpenTime]++
		if seen[k.OpenTime] > 1 {
			t.Fatalf("duplicate OpenTime %d", k.OpenTime)
		}
	}
}

func TestV1_OneLoadSharedByThreeLayers(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	hist := v1Closed(80, 60_000)
	var loads atomic.Int64
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline {
		loads.Add(1)
		return hist
	})
	panes := v1ThreePanes()
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", panes)
	if len(specs) != 3 {
		t.Fatalf("layers=%d", len(specs))
	}
	keys := make([]string, len(specs))
	for i, s := range specs {
		keys[i] = s.Key
	}
	if err := market.NavigatorSyncHolder("tf:1m", keys); err != nil {
		t.Fatal(err)
	}
	snap := hist
	if !market.NavigatorNativePriceBootstrap(specs, nil, "BTCUSDT", "1m", func() []exchange.Kline { return snap }, false) {
		t.Fatal("bootstrap")
	}
	if loads.Load() != 1 {
		t.Fatalf("loads=%d want 1", loads.Load())
	}
	if market.NavigatorHistoricalLoadCount() != 1 {
		t.Fatalf("histLoads=%d", market.NavigatorHistoricalLoadCount())
	}
	for _, s := range specs {
		if market.NavigatorStreamN(s.Key) != 80 {
			t.Fatalf("%s n=%d", s.Layer, market.NavigatorStreamN(s.Key))
		}
	}
}

func TestV1_HandoffCapturesBarDuringIO(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	hist := v1Closed(40, 60_000)
	frame := append([]exchange.Kline{}, hist...)
	started := make(chan struct{})
	release := make(chan struct{})
	var snapN atomic.Int64
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline {
		close(started)
		<-release
		return hist
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	snapFn := func() []exchange.Kline {
		n := snapN.Add(1)
		if n >= 2 {
			last := frame[len(frame)-1]
			extra := last
			extra.OpenTime, _ = data.NextBarOpen(last.OpenTime, "1m")
			extra.CloseTime, _ = data.BarCloseTimeMs(extra.OpenTime, "1m")
			extra.High, extra.Low, extra.Close = 121, 79, 101
			frame = append(frame, extra)
		}
		out := make([]exchange.Kline, len(frame))
		copy(out, frame)
		return out
	}
	done := make(chan struct{})
	go func() {
		_ = market.NavigatorNativePriceBootstrap(specs, nil, "BTCUSDT", "1m", snapFn, false)
		close(done)
	}()
	<-started
	close(release)
	<-done
	if market.NavigatorStreamN(specs[0].Key) != 41 {
		t.Fatalf("n=%d want 41 (bar during I/O)", market.NavigatorStreamN(specs[0].Key))
	}
}

func TestV1_DuplicateCloseNotDoubleApplied(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	hist := v1Closed(40, 60_000)
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline { return hist })
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	snapFn := func() []exchange.Kline { return hist }
	if !market.NavigatorNativePriceBootstrap(specs, nil, "BTCUSDT", "1m", snapFn, false) {
		t.Fatal("boot")
	}
	st := market.NavigatorLivePriceNative("BTCUSDT", "1m", n31Panes(), hist[len(hist)-1], nil, hist, nil, snapFn)
	if st[specs[0].Key] != market.NavigatorApplyDuplicate {
		t.Fatalf("status=%v", st[specs[0].Key])
	}
	if market.NavigatorStreamN(specs[0].Key) != 40 {
		t.Fatalf("n changed")
	}
}

func TestV1_ConsecutiveCloseUpdateOnce(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	hist := v1Closed(40, 60_000)
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline { return hist })
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	snapFn := func() []exchange.Kline { return hist }
	if !market.NavigatorNativePriceBootstrap(specs, nil, "BTCUSDT", "1m", snapFn, false) {
		t.Fatal("boot")
	}
	_, _, upd0 := market.NavigatorCacheN21Stats()
	nxt := hist[len(hist)-1]
	nxt.OpenTime, _ = data.NextBarOpen(nxt.OpenTime, "1m")
	nxt.CloseTime, _ = data.BarCloseTimeMs(nxt.OpenTime, "1m")
	nxt.High, nxt.Low, nxt.Close = 120, 80, 100
	st := market.NavigatorLivePriceNative("BTCUSDT", "1m", n31Panes(), nxt, nil, append(hist, nxt), nil, snapFn)
	if st[specs[0].Key] != market.NavigatorApplyUpdated {
		t.Fatalf("status=%v", st[specs[0].Key])
	}
	_, _, upd1 := market.NavigatorCacheN21Stats()
	if upd1 != upd0+1 {
		t.Fatalf("updates %d→%d", upd0, upd1)
	}
}

func TestV1_CorrectionDuringBootstrapWithholdsREST(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	hist := v1Closed(40, 60_000)
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline { return hist })
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	var snapN atomic.Int64
	snapFn := func() []exchange.Kline {
		out := append([]exchange.Kline{}, hist...)
		if snapN.Add(1) >= 2 {
			out[len(out)-1].Close = hist[len(hist)-1].Close + 5
			out[len(out)-1].High = hist[len(hist)-1].High + 5
		}
		return out
	}
	if !market.NavigatorNativePriceBootstrap(specs, nil, "BTCUSDT", "1m", snapFn, false) {
		t.Fatal("boot")
	}
	if !market.NavigatorReconcileRequired(specs[0].Key) {
		t.Fatal("expected reconcileRequired")
	}
	packed := market.PackLiveNavigators("BTCUSDT", "1m", n31Panes(), 0, 0)
	if len(packed["price"].Lines) != 0 {
		t.Fatalf("REST saw withheld geometry: %d lines", len(packed["price"].Lines))
	}
}

func TestV1_CandidateNotVisibleDuringLoad(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	hist := v1Closed(40, 60_000)
	started := make(chan struct{})
	block := make(chan struct{})
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline {
		close(started)
		<-block
		return hist
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	go func() {
		_ = market.NavigatorNativePriceBootstrap(specs, nil, "BTCUSDT", "1m", func() []exchange.Kline { return hist }, false)
	}()
	<-started
	if market.NavigatorHasStream(specs[0].Key) {
		t.Fatal("partial candidate published during I/O")
	}
	packed := market.PackLiveNavigators("BTCUSDT", "1m", n31Panes(), 0, 0)
	if len(packed["price"].Lines) != 0 {
		t.Fatal("REST saw partial candidate")
	}
	close(block)
}

func TestV1_LiveWaitsDuringBootstrap(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	hist := v1Closed(40, 60_000)
	started := make(chan struct{})
	block := make(chan struct{})
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline {
		close(started)
		<-block
		return hist
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	snapFn := func() []exchange.Kline { return hist }
	go func() {
		_ = market.NavigatorNativePriceBootstrap(specs, nil, "BTCUSDT", "1m", snapFn, false)
	}()
	<-started
	nxt := hist[len(hist)-1]
	nxt.OpenTime, _ = data.NextBarOpen(nxt.OpenTime, "1m")
	nxt.CloseTime, _ = data.BarCloseTimeMs(nxt.OpenTime, "1m")
	nxt.High, nxt.Low, nxt.Close = 120, 80, 100
	var status market.NavigatorApplyStatus
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		st := market.NavigatorLivePriceNative("BTCUSDT", "1m", n31Panes(), nxt, nil, append(hist, nxt), nil, snapFn)
		status = st[specs[0].Key]
	}()
	time.Sleep(30 * time.Millisecond)
	close(block)
	wg.Wait()
	if status != market.NavigatorApplyUpdated {
		t.Fatalf("status=%v want Updated (wait+retry)", status)
	}
	if market.NavigatorStreamN(specs[0].Key) != 41 {
		t.Fatalf("n=%d", market.NavigatorStreamN(specs[0].Key))
	}
}

func TestV1_ConcurrentFirstDemandOneLoad(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	hist := v1Closed(50, 60_000)
	var loads atomic.Int64
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline {
		time.Sleep(20 * time.Millisecond)
		loads.Add(1)
		return hist
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", v1ThreePanes())
	keys := make([]string, len(specs))
	for i, s := range specs {
		keys[i] = s.Key
	}
	_ = market.NavigatorSyncHolder("tf:1m", keys)
	snapFn := func() []exchange.Kline { return hist }
	var wg sync.WaitGroup
	for i := 0; i < 4; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_ = market.NavigatorNativePriceBootstrap(specs, nil, "BTCUSDT", "1m", snapFn, false)
		}()
	}
	wg.Wait()
	if loads.Load() != 1 {
		t.Fatalf("loads=%d want 1", loads.Load())
	}
}

func TestV1_GapRebuildUsesSameLoaderNewEpoch(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	hist := v1Closed(80, 60_000)
	var loads atomic.Int64
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline {
		loads.Add(1)
		return hist
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	snapFn := func() []exchange.Kline { return hist }
	if !market.NavigatorNativePriceBootstrap(specs, nil, "BTCUSDT", "1m", snapFn, false) {
		t.Fatal("boot")
	}
	ep0 := market.NavigatorStreamEpoch(specs[0].Key)
	gap := hist[len(hist)-1]
	gap.OpenTime, _ = data.NextBarOpen(gap.OpenTime, "1m")
	gap.OpenTime, _ = data.NextBarOpen(gap.OpenTime, "1m") // skip one
	gap.CloseTime, _ = data.BarCloseTimeMs(gap.OpenTime, "1m")
	st := market.NavigatorLivePriceNative("BTCUSDT", "1m", n31Panes(), gap, nil, hist, nil, snapFn)
	if st[specs[0].Key] != market.NavigatorApplyRebuilt {
		t.Fatalf("status=%v", st[specs[0].Key])
	}
	if loads.Load() != 2 {
		t.Fatalf("loads=%d want 2 (boot+rebuild)", loads.Load())
	}
	if market.NavigatorStreamEpoch(specs[0].Key) <= ep0 {
		t.Fatalf("epoch not bumped")
	}
	if market.NavigatorStreamN(specs[0].Key) != 80 {
		t.Fatalf("rebuild n=%d want 80 (not Frame-only)", market.NavigatorStreamN(specs[0].Key))
	}
}

func TestV1_1wStaysFramePath(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	var loads atomic.Int64
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline {
		loads.Add(1)
		return v1Closed(80, 60_000)
	})
	kl := v1Closed(20, 7*24*3600_000)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1w", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1w", []string{specs[0].Key})
	market.NavigatorBootstrapPrice(specs, kl)
	if market.NavigatorStreamN(specs[0].Key) != 20 {
		t.Fatalf("1w n=%d", market.NavigatorStreamN(specs[0].Key))
	}
	gap := kl[len(kl)-1]
	gap.OpenTime = kl[len(kl)-1].OpenTime + 7*24*3600_000*3
	gap.CloseTime = gap.OpenTime + 7*24*3600_000 - 1
	st := market.NavigatorLivePrice("BTCUSDT", "1w", n31Panes(), gap, nil, kl)
	if st[specs[0].Key] != market.NavigatorApplyRebuilt {
		t.Fatalf("1w status=%v", st[specs[0].Key])
	}
	if loads.Load() != 0 {
		t.Fatalf("1w loaded native history %d times", loads.Load())
	}
}

func TestV1_SetNavigatorPanesDoesNotEagerBootstrap(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	var loads atomic.Int64
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline {
		loads.Add(1)
		return v1Closed(120, 60_000)
	})
	frame := market.NewFrame(v1Closed(20, 60_000), "1m", market.ChaosConfig{})
	rt := market.NewRuntime(map[string]*market.Frame{"1m": frame}, nil, nil, true, false, "BTCUSDT", "1m")
	rt.SetNavigatorPanes(n31Panes())
	if loads.Load() != 0 {
		t.Fatalf("eager hist loads=%d", loads.Load())
	}
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	if market.NavigatorHasStream(specs[0].Key) {
		t.Fatal("stream admitted without workspace demand")
	}
}

func TestV1_RuntimeSyncUsesNativePolicy(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	frameBars := v1Closed(20, 60_000)
	hist := v1Closed(120, 60_000)
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline { return hist })
	frame := market.NewFrame(frameBars, "1m", market.ChaosConfig{})
	rt := market.NewRuntime(map[string]*market.Frame{"1m": frame}, nil, nil, true, false, "BTCUSDT", "1m")
	rt.SetNavigatorPanes(n31Panes())
	if err := rt.SyncNavigatorWorkspace("1m"); err != nil {
		t.Fatal(err)
	}
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	if market.NavigatorStreamN(specs[0].Key) != 120 {
		t.Fatalf("n=%d want 120 (not Frame 20)", market.NavigatorStreamN(specs[0].Key))
	}
	rows := market.InspectNavigatorCoverage("BTCUSDT", "1m")
	if len(rows) == 0 || rows[0].HistN != 120 || rows[0].HistFirst != hist[0].OpenTime {
		t.Fatalf("coverage %+v", rows)
	}
}

func TestV1_ConcurrentGapRebuildOneLoad(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	hist := v1Closed(60, 60_000)
	var loads atomic.Int64
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline {
		time.Sleep(15 * time.Millisecond)
		loads.Add(1)
		return hist
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	snapFn := func() []exchange.Kline { return hist }
	if !market.NavigatorNativePriceBootstrap(specs, nil, "BTCUSDT", "1m", snapFn, false) {
		t.Fatal("boot")
	}
	last := hist[len(hist)-1]
	mid := last
	mid.OpenTime, _ = data.NextBarOpen(last.OpenTime, "1m")
	mid.CloseTime, _ = data.BarCloseTimeMs(mid.OpenTime, "1m")
	gap := mid
	gap.OpenTime, _ = data.NextBarOpen(mid.OpenTime, "1m")
	gap.CloseTime, _ = data.BarCloseTimeMs(gap.OpenTime, "1m")
	full := append(append([]exchange.Kline{}, hist...), mid, gap)
	snapFull := func() []exchange.Kline { return full }
	started := make(chan struct{})
	block := make(chan struct{})
	var once sync.Once
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline {
		loads.Add(1)
		once.Do(func() { close(started) })
		<-block
		return full
	})
	bootLoads := loads.Load()
	var wg sync.WaitGroup
	for i := 0; i < 3; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_ = market.NavigatorLivePriceNative("BTCUSDT", "1m", n31Panes(), gap, nil, full, nil, snapFull)
		}()
	}
	<-started
	close(block)
	wg.Wait()
	if loads.Load() != bootLoads+1 {
		t.Fatalf("loads=%d boot=%d want +1 shared rebuild", loads.Load(), bootLoads)
	}
}
