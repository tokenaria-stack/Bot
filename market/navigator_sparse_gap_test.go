package market

import (
	"testing"

	"trading_bot/exchange"
)

func TestSparseGapReloadsFoldedIslandNotFrameTail(t *testing.T) {
	ResetNavigatorCacheForTest()
	defer SetNavigatorLoadMicroRangeForTest(nil)
	start := int64(1_700_002_000_000)
	parents := make([]exchange.Kline, 80)
	for i := range parents {
		ot := start + int64(i)*1000
		parents[i] = exchange.Kline{OpenTime: ot, CloseTime: ot + 999, Open: 1, High: 2, Low: 0.5, Close: 1.1, Volume: 1}
	}
	SetNavigatorLoadMicroRangeForTest(func(_ string, _, _ int64, n int) []exchange.Kline {
		if n < len(parents) {
			return parents[len(parents)-n:]
		}
		return parents
	})
	res, err := exchange.FoldSparseSecondParents(parents, "5s", nil)
	if err != nil || len(res.Closed) < 4 {
		t.Fatalf("fold %v n=%d", err, len(res.Closed))
	}
	panes := map[string]NavigatorUISettings{
		"price": {
			Enabled: true, Source: "Price", TrendType: NavigatorTrendWicks,
			UseLong: true, LongLen: 5, UseMedium: false, UseShort: false,
		},
	}
	specs := NavigatorPriceSpecs("BTCUSDT", "5s", panes)
	_ = NavigatorSyncHolder("tf:5s", []string{specs[0].Key})
	from, to := res.Closed[0].OpenTime, res.Closed[len(res.Closed)-1].OpenTime
	if !NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "5s", from, to, func() []exchange.Kline { return res.Closed }) {
		t.Fatal("island")
	}
	want := NavigatorStreamN(specs[0].Key)
	tail := res.Closed[len(res.Closed)-2:]
	loads := NavigatorMicroLoadCount()
	if !runNativeGapOrBootstrap(specs, nil, "BTCUSDT", "5s", func() []exchange.Kline { return tail }, true) {
		t.Fatal("gap")
	}
	if NavigatorMicroLoadCount() <= loads {
		t.Fatal("gap did not reload 1s parents")
	}
	if NavigatorStreamN(specs[0].Key) != want || want != len(res.Closed) {
		t.Fatalf("n=%d want %d (frame tail %d)", NavigatorStreamN(specs[0].Key), want, len(tail))
	}
}
