package market_test

import (
	"testing"
	"time"

	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/market"
)

var htfNative = []string{"2h", "4h", "6h", "8h", "12h", "1d"}

func htfStep(tf string) int64 {
	ms, err := data.IntervalDurationMs(tf)
	if err != nil {
		panic(err)
	}
	return ms
}

func TestHTFIsland_CatalogAndBoundaries(t *testing.T) {
	for _, tf := range htfNative {
		if !exchange.IsNativeBinance(tf) {
			t.Fatalf("%s not native", tf)
		}
		if !market.NavigatorUsesHistoricalBootstrap(tf) {
			t.Fatalf("%s not admitted", tf)
		}
		if !market.NavigatorUsesPriceIsland(tf) {
			t.Fatalf("%s not price island", tf)
		}
		step := htfStep(tf)
		open, err := data.CurrentBarOpen(int64(1_700_000_000_000), tf)
		if err != nil {
			t.Fatal(tf, err)
		}
		next, err := data.NextBarOpen(open, tf)
		if err != nil || next != open+step {
			t.Fatalf("%s next=%d want %d", tf, next, open+step)
		}
		prev, err := data.RetreatBarOpen(open, 1, tf)
		if err != nil || prev != open-step {
			t.Fatalf("%s retreat=%d want %d", tf, prev, open-step)
		}
		ct, err := data.BarCloseTimeMs(open, tf)
		if err != nil || ct != next-1 {
			t.Fatalf("%s close=%d want %d", tf, ct, next-1)
		}
		capped, err := data.CapKlineEndToLastClosed(time.Now().UnixMilli()+step, tf)
		if err != nil {
			t.Fatal(tf, err)
		}
		cur, err := data.CurrentBarOpen(time.Now().UnixMilli()-data.KlineSettleGraceMs, tf)
		if err != nil {
			t.Fatal(err)
		}
		wantLast, err := data.PreviousBarOpen(cur, tf)
		if err != nil || capped != wantLast {
			t.Fatalf("%s Cap=%d want last closed %d", tf, capped, wantLast)
		}
	}
	for _, tf := range []string{"1w", "1M", "3h", "10m", "1s", "5s"} {
		if market.NavigatorUsesHistoricalBootstrap(tf) {
			t.Fatalf("%s must stay out of native REST bootstrap", tf)
		}
	}
	for _, tf := range []string{"1m", "3m", "5m", "15m", "30m", "1h"} {
		if !market.NavigatorUsesHistoricalBootstrap(tf) {
			t.Fatalf("%s regression", tf)
		}
	}
}

func TestHTFIsland_LoadRAMRangeNotMicro(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	defer market.SetNavigatorLoadMicroRangeForTest(nil)
	market.SetNavigatorLoadMicroRangeForTest(func(_ string, _, _ int64, n int) []exchange.Kline {
		t.Fatal("HTF used micro loader")
		return nil
	})
	for _, tf := range htfNative {
		market.ResetNavigatorCacheForTest()
		step := htfStep(tf)
		series := v1Closed(80, step)
		market.SetNavigatorLoadHistoryRangeForTest(func(_ *exchange.BinanceExchange, _, interval string, _, _ int64, n int) []exchange.Kline {
			if interval != tf {
				t.Fatalf("interval=%s want %s", interval, tf)
			}
			return series
		})
		specs := market.NavigatorPriceSpecs("BTCUSDT", tf, n31Panes())
		_ = market.NavigatorSyncHolder("tf:"+tf, []string{specs[0].Key})
		from, to := series[0].OpenTime, series[len(series)-1].OpenTime
		micro0 := market.NavigatorMicroLoadCount()
		if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", tf, from, to, func() []exchange.Kline { return series }) {
			t.Fatal(tf, "island")
		}
		if market.NavigatorMicroLoadCount() != micro0 {
			t.Fatalf("%s micro loads", tf)
		}
		if market.NavigatorStreamN(specs[0].Key) != 80 {
			t.Fatalf("%s n=%d", tf, market.NavigatorStreamN(specs[0].Key))
		}
	}
}

func TestHTFIsland_FormingExcluded(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	closed := v1Closed(40, htfStep("4h"))
	form := closed[len(closed)-1]
	form.OpenTime += htfStep("4h")
	form.CloseTime = time.Now().UnixMilli() + 3_600_000
	market.SetNavigatorLoadHistoryRangeForTest(func(_ *exchange.BinanceExchange, _, _ string, _, _ int64, n int) []exchange.Kline {
		return closed
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "4h", n31Panes())
	_ = market.NavigatorSyncHolder("tf:4h", []string{specs[0].Key})
	from, to := closed[0].OpenTime, form.OpenTime
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "4h", from, to, func() []exchange.Kline { return append(closed, form) }) {
		t.Fatal("island")
	}
	if market.NavigatorStreamN(specs[0].Key) != 40 {
		t.Fatalf("forming leaked n=%d", market.NavigatorStreamN(specs[0].Key))
	}
}

func TestHTFIsland_LiveUpdate(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	hist := v1Closed(80, htfStep("2h"))
	market.SetNavigatorLoadHistoryRangeForTest(func(_ *exchange.BinanceExchange, _, _ string, _, _ int64, n int) []exchange.Kline { return hist })
	specs := market.NavigatorPriceSpecs("BTCUSDT", "2h", n31Panes())
	_ = market.NavigatorSyncHolder("tf:2h", []string{specs[0].Key})
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "2h", hist[0].OpenTime, hist[len(hist)-1].OpenTime, func() []exchange.Kline { return hist }) {
		t.Fatal("island")
	}
	if !market.NavigatorStreamLiveTip(specs[0].Key) {
		t.Fatal("want live tip")
	}
	nxt := hist[len(hist)-1]
	nxt.OpenTime, _ = data.NextBarOpen(nxt.OpenTime, "2h")
	nxt.CloseTime, _ = data.BarCloseTimeMs(nxt.OpenTime, "2h")
	nxt.High, nxt.Low, nxt.Close = 120, 80, 100
	st := market.NavigatorLivePriceNative("BTCUSDT", "2h", n31Panes(), nxt, nil, append(hist, nxt), nil, func() []exchange.Kline { return append(hist, nxt) })
	if st[specs[0].Key] != market.NavigatorApplyUpdated {
		t.Fatalf("status=%v", st[specs[0].Key])
	}
}

func TestHTFIsland_HistoryOnlyNoLiveUpdate(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	hist := v1Closed(80, htfStep("6h"))
	live := v1Closed(40, htfStep("6h"))
	live[0].OpenTime = hist[len(hist)-1].OpenTime + 7*24*3600_000
	for i := 1; i < len(live); i++ {
		live[i].OpenTime = live[i-1].OpenTime + htfStep("6h")
		live[i].CloseTime = live[i].OpenTime + htfStep("6h") - 1
	}
	market.SetNavigatorLoadHistoryRangeForTest(func(_ *exchange.BinanceExchange, _, _ string, _, _ int64, n int) []exchange.Kline { return hist })
	specs := market.NavigatorPriceSpecs("BTCUSDT", "6h", n31Panes())
	_ = market.NavigatorSyncHolder("tf:6h", []string{specs[0].Key})
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "6h", hist[0].OpenTime, hist[len(hist)-1].OpenTime, func() []exchange.Kline { return live }) {
		t.Fatal("island")
	}
	if market.NavigatorStreamLiveTip(specs[0].Key) {
		t.Fatal("expected history-only window")
	}
	n0 := market.NavigatorStreamN(specs[0].Key)
	nxt := live[len(live)-1]
	st := market.NavigatorLivePriceNative("BTCUSDT", "6h", n31Panes(), nxt, nil, live, nil, func() []exchange.Kline { return live })
	if st[specs[0].Key] == market.NavigatorApplyUpdated {
		t.Fatal("live Update on history window")
	}
	if market.NavigatorStreamN(specs[0].Key) != n0 {
		t.Fatal("n changed")
	}
}

func TestHTFIsland_GapUsesRangeLoader(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	hist := v1Closed(80, htfStep("8h"))
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline {
		t.Fatal("gap must not use 3000 bootstrap loader")
		return nil
	})
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline { return hist })
	specs := market.NavigatorPriceSpecs("BTCUSDT", "8h", n31Panes())
	_ = market.NavigatorSyncHolder("tf:8h", []string{specs[0].Key})
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "8h", hist[0].OpenTime, hist[len(hist)-1].OpenTime, func() []exchange.Kline { return hist }) {
		t.Fatal("island")
	}
	gap := hist[len(hist)-1]
	gap.OpenTime, _ = data.NextBarOpen(gap.OpenTime, "8h")
	gap.OpenTime, _ = data.NextBarOpen(gap.OpenTime, "8h")
	gap.CloseTime, _ = data.BarCloseTimeMs(gap.OpenTime, "8h")
	st := market.NavigatorLivePriceNative("BTCUSDT", "8h", n31Panes(), gap, nil, hist, nil, func() []exchange.Kline { return hist })
	if st[specs[0].Key] != market.NavigatorApplyRebuilt {
		t.Fatalf("status=%v", st[specs[0].Key])
	}
	if market.NavigatorStreamN(specs[0].Key) != 80 {
		t.Fatalf("gap n=%d", market.NavigatorStreamN(specs[0].Key))
	}
}

func TestHTFIsland_NeverExceeds9000(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	huge := v1Closed(12000, htfStep("12h"))
	market.SetNavigatorLoadHistoryRangeForTest(func(_ *exchange.BinanceExchange, _, _ string, _, _ int64, n int) []exchange.Kline {
		if n < len(huge) {
			return huge[len(huge)-n:]
		}
		return huge
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "12h", n31Panes())
	_ = market.NavigatorSyncHolder("tf:12h", []string{specs[0].Key})
	from, to := huge[0].OpenTime, huge[len(huge)-1].OpenTime
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "12h", from, to, func() []exchange.Kline { return huge[len(huge)-200:] }) {
		t.Fatal("island")
	}
	if market.NavigatorStreamN(specs[0].Key) > market.NavigatorMaxWindowBars {
		t.Fatalf("n=%d", market.NavigatorStreamN(specs[0].Key))
	}
}

func TestHTFIsland_RESTNeedsPaging(t *testing.T) {
	count, err := data.ExpectedKlineCount("2h", 0, 9000*htfStep("2h"))
	if err != nil {
		t.Fatal(err)
	}
	if count < 1000 {
		t.Fatalf("9000-bar 2h island must exceed one REST page, count=%d", count)
	}
}
