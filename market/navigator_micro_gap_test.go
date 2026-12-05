package market

import (
	"testing"
	"time"

	"trading_bot/exchange"
)

func TestMicroGapOrBootstrapReloadsPublishedIsland(t *testing.T) {
	ResetNavigatorCacheForTest()
	defer SetNavigatorLoadMicroRangeForTest(nil)
	now := time.Now().UnixMilli()
	island := make([]exchange.Kline, 500)
	for i := range island {
		ot := now - int64(600-i)*1000
		island[i] = exchange.Kline{OpenTime: ot, CloseTime: ot + 999, Open: 1, High: 2, Low: 0.5, Close: 1.1, Volume: 1}
	}
	SetNavigatorLoadMicroRangeForTest(func(_ string, _, _ int64, n int) []exchange.Kline { return island })
	panes := map[string]NavigatorUISettings{
		"price": {
			Enabled: true, Source: "Price", TrendType: NavigatorTrendWicks,
			UseLong: true, LongLen: 5, UseMedium: true, MediumLen: 4, UseShort: true, ShortLen: 3,
		},
	}
	specs := NavigatorPriceSpecs("BTCUSDT", "1s", panes)
	keys := make([]string, len(specs))
	for i, s := range specs {
		keys[i] = s.Key
	}
	_ = NavigatorSyncHolder("tf:1s", keys)
	from, to := island[0].OpenTime, island[len(island)-1].OpenTime
	if !NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1s", from, to, func() []exchange.Kline { return island }) {
		t.Fatal("island")
	}
	tail := island[len(island)-40:]
	loads := NavigatorMicroLoadCount()
	if !runNativeGapOrBootstrap(specs, nil, "BTCUSDT", "1s", func() []exchange.Kline { return tail }, true) {
		t.Fatal("gap")
	}
	if NavigatorMicroLoadCount() <= loads {
		t.Fatal("gap did not reload micro island")
	}
	if NavigatorStreamN(specs[0].Key) != 500 {
		t.Fatalf("n=%d snapped to frame tail", NavigatorStreamN(specs[0].Key))
	}
}
