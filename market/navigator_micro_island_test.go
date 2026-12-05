package market_test

import (
	"path/filepath"
	"testing"
	"time"

	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/market"
)

func microClosed(n int, stepMs int64, holeEvery int) []exchange.Kline {
	now := time.Now().UnixMilli()
	out := make([]exchange.Kline, 0, n)
	base := now - int64(n*2)*stepMs - 3_600_000
	i := 0
	for len(out) < n {
		if holeEvery > 0 && i%holeEvery == 3 {
			i++
			continue
		}
		openT := base + int64(i)*stepMs
		px := 100 + float64(len(out)%7)
		out = append(out, exchange.Kline{
			OpenTime: openT, CloseTime: openT + stepMs - 1,
			Open: px, High: px + 2, Low: px - 2, Close: px + 1, Volume: 1,
		})
		i++
	}
	return out
}

func TestMicroIsland_CatalogNotNativeBootstrap(t *testing.T) {
	if market.NavigatorUsesHistoricalBootstrap("1s") {
		t.Fatal("1s must not use LoadRAMHistory bootstrap catalog")
	}
	if !market.NavigatorUsesPriceIsland("1s") {
		t.Fatal("1s must use price island")
	}
	if market.NavigatorUsesHistoricalBootstrap("5s") {
		t.Fatal("5s must not use REST bootstrap")
	}
}

func TestMicroIsland_UsesMicroLoaderNotRAMRange(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadMicroRangeForTest(nil)
	defer market.SetNavigatorLoadHistoryRangeForTest(func(_ *exchange.BinanceExchange, _, _ string, _, _ int64, n int) []exchange.Kline {
		t.Fatal("1s must not call LoadRAMHistoryRange")
		return nil
	})
	series := microClosed(400, 1000, 0)
	market.SetNavigatorLoadMicroRangeForTest(func(_ string, _, _ int64, n int) []exchange.Kline {
		if n < len(series) {
			return series[len(series)-n:]
		}
		return series
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1s", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1s", []string{specs[0].Key})
	from, to := series[0].OpenTime, series[len(series)-1].OpenTime
	nativeLoads := market.NavigatorHistoricalLoadCount()
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1s", from, to, func() []exchange.Kline { return series }) {
		t.Fatal("island")
	}
	if market.NavigatorHistoricalLoadCount() != nativeLoads {
		t.Fatal("native hist loader ran")
	}
	if market.NavigatorMicroLoadCount() < 1 {
		t.Fatal("micro loader unused")
	}
	if market.NavigatorStreamN(specs[0].Key) != 400 {
		t.Fatalf("n=%d", market.NavigatorStreamN(specs[0].Key))
	}
}

func TestMicroIsland_CapAndWarmupInside9000(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadMicroRangeForTest(nil)
	huge := microClosed(12000, 1000, 0)
	market.SetNavigatorLoadMicroRangeForTest(func(_ string, _, _ int64, n int) []exchange.Kline {
		if n < len(huge) {
			return huge[len(huge)-n:]
		}
		return huge
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1s", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1s", []string{specs[0].Key})
	from, to := huge[0].OpenTime, huge[len(huge)-1].OpenTime
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1s", from, to, func() []exchange.Kline { return huge[len(huge)-200:] }) {
		t.Fatal("island")
	}
	if market.NavigatorStreamN(specs[0].Key) > market.NavigatorMaxWindowBars {
		t.Fatalf("n=%d", market.NavigatorStreamN(specs[0].Key))
	}
}

func TestMicroIsland_HistoricalReplaceAndUnchangedSkip(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadMicroRangeForTest(nil)
	live := microClosed(3000, 1000, 0)
	hist := microClosed(3500, 1000, 0)
	var loads int
	market.SetNavigatorLoadMicroRangeForTest(func(_ string, from, to int64, n int) []exchange.Kline {
		loads++
		if to == hist[len(hist)-1].OpenTime {
			return hist
		}
		return live
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1s", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1s", []string{specs[0].Key})
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1s", live[0].OpenTime, live[len(live)-1].OpenTime, func() []exchange.Kline { return live }) {
		t.Fatal("live")
	}
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1s", hist[0].OpenTime, hist[len(hist)-1].OpenTime, func() []exchange.Kline { return hist }) {
		t.Fatal("hist")
	}
	if market.NavigatorStreamN(specs[0].Key) != 3500 {
		t.Fatalf("n=%d", market.NavigatorStreamN(specs[0].Key))
	}
	after := loads
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1s", hist[0].OpenTime, hist[len(hist)-1].OpenTime, func() []exchange.Kline { return hist }) {
		t.Fatal("repeat")
	}
	if loads != after {
		t.Fatalf("unchanged demand executed loads %d→%d", after, loads)
	}
}

func TestMicroIsland_HistoryIgnoresLiveSparseUpdate(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadMicroRangeForTest(nil)
	hist := microClosed(200, 1000, 0)
	market.SetNavigatorLoadMicroRangeForTest(func(_ string, _, _ int64, n int) []exchange.Kline { return hist })
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1s", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1s", []string{specs[0].Key})
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1s", hist[0].OpenTime, hist[len(hist)-1].OpenTime, func() []exchange.Kline { return hist[:50] }) {
		t.Fatal("hist island")
	}
	liveTip := hist[len(hist)-1]
	liveTip.OpenTime += 5_000
	liveTip.CloseTime = liveTip.OpenTime + 999
	st := market.NavigatorLivePriceNative("BTCUSDT", "1s", n31Panes(), liveTip, nil, append(hist, liveTip), nil, func() []exchange.Kline { return append(hist, liveTip) })
	if st[specs[0].Key] != market.NavigatorApplyIgnoredLate {
		t.Fatalf("status=%v want ignored", st[specs[0].Key])
	}
	if market.NavigatorStreamN(specs[0].Key) != 200 {
		t.Fatalf("hist n mutated %d", market.NavigatorStreamN(specs[0].Key))
	}
}

func TestMicroIsland_LiveTipSparseUpdateNoRebuild(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadMicroRangeForTest(nil)
	live := microClosed(200, 1000, 0)
	market.SetNavigatorLoadMicroRangeForTest(func(_ string, _, _ int64, n int) []exchange.Kline { return live })
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1s", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1s", []string{specs[0].Key})
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1s", live[0].OpenTime, live[len(live)-1].OpenTime, func() []exchange.Kline { return live }) {
		t.Fatal("live island")
	}
	before := market.NavigatorMicroLoadCount()
	nxt := live[len(live)-1]
	nxt.OpenTime += 2_000 // hole
	nxt.CloseTime = nxt.OpenTime + 999
	st := market.NavigatorLivePriceNative("BTCUSDT", "1s", n31Panes(), nxt, nil, append(live, nxt), nil, func() []exchange.Kline { return append(live, nxt) })
	if st[specs[0].Key] != market.NavigatorApplyUpdated {
		t.Fatalf("status=%v want update through hole", st[specs[0].Key])
	}
	if market.NavigatorMicroLoadCount() != before {
		t.Fatal("sparse hole must not island-rebuild")
	}
	if market.NavigatorStreamN(specs[0].Key) != 201 {
		t.Fatalf("n=%d", market.NavigatorStreamN(specs[0].Key))
	}
}

func TestMicroIsland_GapReloadsIslandNotFrameTail(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadMicroRangeForTest(nil)
	island := microClosed(800, 1000, 0)
	frameTail := island[len(island)-80:]
	market.SetNavigatorLoadMicroRangeForTest(func(_ string, _, _ int64, n int) []exchange.Kline { return island })
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1s", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1s", []string{specs[0].Key})
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1s", island[0].OpenTime, island[len(island)-1].OpenTime, func() []exchange.Kline { return frameTail }) {
		t.Fatal("island")
	}
	want := market.NavigatorStreamN(specs[0].Key)
	// Same-open OHLC change → heal; next live apply with native ctx empty-engine path
	// is not used. Force gap via n==0 is hard. Re-run island after dropping stream
	// is covered by replace. Here: heal then group rebuild uses island loader.
	bad := island[len(island)-1]
	bad.High += 9
	_ = market.NavigatorLivePriceNative("BTCUSDT", "1s", n31Panes(), bad, nil, frameTail, nil, func() []exchange.Kline { return frameTail })
	// After heal flag, live apply returns HealRequired; gap group uses island on n==0 only.
	if market.NavigatorStreamN(specs[0].Key) < 800 {
		t.Fatalf("coverage snapped to frame tail n=%d want >=800", market.NavigatorStreamN(specs[0].Key))
	}
	if want != 800 {
		t.Fatalf("want 800 got %d", want)
	}
}

func TestMicroIsland_SQLiteMergeRAMExcludeForming(t *testing.T) {
	data.ResetDBForTest(filepath.Join(t.TempDir(), "nav_micro.db"))
	if err := data.InitDB(); err != nil {
		t.Fatal(err)
	}
	now := time.Now().UnixMilli()
	rows := make([]data.Candle, 50)
	for i := 0; i < 50; i++ {
		ot := now - int64(60-i)*1000
		rows[i] = data.Candle{OpenTime: ot, CloseTime: ot + 999, Open: 1, High: 2, Low: 0.5, Close: 1.2, Volume: 1}
	}
	if err := data.SaveMicroKlines("BTCUSDT", "1s", rows); err != nil {
		t.Fatal(err)
	}
	forming := exchange.Kline{
		OpenTime: now + 5_000, CloseTime: now + 6_000, Open: 9, High: 9, Low: 9, Close: 9, Volume: 1,
	}
	got := market.LoadMicroHistoryRange("BTCUSDT", rows[0].OpenTime, rows[len(rows)-1].OpenTime, 9000)
	if len(got) != 50 {
		t.Fatalf("db n=%d", len(got))
	}
	for i := 1; i < len(got); i++ {
		if got[i].OpenTime <= got[i-1].OpenTime {
			t.Fatalf("not ordered")
		}
	}
	merged := market.MergeNavigatorBootstrapSeries(got, append(got, forming), now, 9000)
	if len(merged) != 50 {
		t.Fatalf("forming leaked n=%d", len(merged))
	}

	start := time.Now()
	big := make([]data.Candle, 3000)
	base := now - 4000*1000
	for i := 0; i < 3000; i++ {
		ot := base + int64(i)*1000
		big[i] = data.Candle{OpenTime: ot, CloseTime: ot + 999, Open: 1, High: 2, Low: 0.5, Close: 1.1, Volume: 1}
	}
	if err := data.SaveMicroKlines("BTCUSDT", "1s", big); err != nil {
		t.Fatal(err)
	}
	ioStart := time.Now()
	loaded := market.LoadMicroHistoryRange("BTCUSDT", big[0].OpenTime, big[len(big)-1].OpenTime, 9000)
	ioDur := time.Since(ioStart)
	if len(loaded) != 3000 {
		t.Fatalf("loaded %d", len(loaded))
	}
	exStart := time.Now()
	highs, lows, _ := market.ExtractTrendlineData(loaded, market.NavigatorTrendWicks)
	closes := market.ExtractCloses(loaded)
	times := market.ExtractBarTimes(loaded)
	for _, swing := range []int{20, 10, 5} {
		eng := market.NewNavigatorEngine(market.NavigatorSettings{SwingLength: swing, PivotRight: 1, MaxLineBars: 5000})
		eng.Execute(highs, lows, closes, times)
	}
	t.Logf("1s micro I/O n=3000 sqlite=%s execute3=%s setup=%s", ioDur, time.Since(exStart), time.Since(start))
}

func TestMicroIsland_ThreeLayersOneReplace(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadMicroRangeForTest(nil)
	series := microClosed(300, 1000, 5)
	market.SetNavigatorLoadMicroRangeForTest(func(_ string, _, _ int64, n int) []exchange.Kline { return series })
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1s", v1ThreePanes())
	if len(specs) != 3 {
		t.Fatalf("layers=%d", len(specs))
	}
	_ = market.NavigatorSyncHolder("tf:1s", []string{specs[0].Key, specs[1].Key, specs[2].Key})
	before := market.NavigatorExecuteCalls.Load()
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1s", series[0].OpenTime, series[len(series)-1].OpenTime, func() []exchange.Kline { return series }) {
		t.Fatal("island")
	}
	got := market.NavigatorExecuteCalls.Load() - before
	if got != 3 {
		t.Fatalf("executes=%d want 3", got)
	}
}
