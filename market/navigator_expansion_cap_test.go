package market_test

import (
	"sync/atomic"
	"testing"

	"trading_bot/exchange"
	"trading_bot/market"
)

func expandNativeTF(t *testing.T, tf string, n int) bool {
	t.Helper()
	hist := v1Closed(n, 60_000)
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline {
		return hist
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", tf, n31Panes())
	if len(specs) == 0 {
		t.Fatalf("no specs %s", tf)
	}
	_ = market.NavigatorSyncHolder("tf:"+tf, []string{specs[0].Key})
	return market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", tf, hist[0].OpenTime, hist[len(hist)-1].OpenTime, func() []exchange.Kline { return hist })
}

func TestIsland_FiveNativeIntervalsExpand(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	tfs := []string{"1m", "5m", "15m", "30m", "1h"}
	for _, tf := range tfs {
		if !expandNativeTF(t, tf, 80) {
			t.Fatalf("%s denied", tf)
		}
	}
}

func TestIsland_SameIntervalReuses(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	var loads atomic.Int64
	hist := v1Closed(80, 60_000)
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
		t.Fatalf("loads=%d want 1 (reuse)", loads.Load())
	}
}

func TestIsland_UnsupportedIntervalUnchanged(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:10m", []string{specs[0].Key})
	hist := v1Closed(40, 60_000)
	if market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "10m", hist[0].OpenTime, hist[len(hist)-1].OpenTime, func() []exchange.Kline { return hist }) {
		t.Fatal("10m must stay unsupported")
	}
	if market.NavigatorUsesHistoricalBootstrap("10m") || market.NavigatorUsesPriceIsland("10m") {
		t.Fatal("10m must not be a native price island")
	}
}
