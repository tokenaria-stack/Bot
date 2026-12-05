package market_test

import (
	"testing"
	"time"

	"trading_bot/exchange"
	"trading_bot/market"
)

func dense1s(n int, start int64) []exchange.Kline {
	out := make([]exchange.Kline, n)
	for i := 0; i < n; i++ {
		ot := start + int64(i)*1000
		px := 100 + float64(i%5)
		out[i] = exchange.Kline{
			OpenTime: ot, CloseTime: ot + 999,
			Open: px, High: px + 1, Low: px - 1, Close: px + 0.2, Volume: 1,
		}
	}
	return out
}

func TestSparseIsland_Catalog(t *testing.T) {
	for _, tf := range []string{"5s", "10s", "15s", "30s", "45s"} {
		if market.NavigatorUsesHistoricalBootstrap(tf) {
			t.Fatalf("%s must not use native REST bootstrap", tf)
		}
		if !market.NavigatorUsesPriceIsland(tf) {
			t.Fatalf("%s must use price island", tf)
		}
	}
	if market.NavigatorUsesPriceIsland("20s") {
		t.Fatal("20s is not a catalog TF")
	}
	if !market.NavigatorUsesPriceIsland("1s") {
		t.Fatal("1s still island")
	}
}

func TestSparseIsland_ParentRows(t *testing.T) {
	n, err := exchange.SparseSecondParentRows(9000, "5s")
	if err != nil || n != 45000 {
		t.Fatalf("5s parentN=%d err=%v want 45000", n, err)
	}
	n, err = exchange.SparseSecondParentRows(9000, "45s")
	if err != nil || n != 405000 {
		t.Fatalf("45s parentN=%d", n)
	}
}

func TestSparseIsland_FoldMatchesChartAndExcludesForming(t *testing.T) {
	start := time.Now().UnixMilli()
	start = start - start%5000
	parents := dense1s(25, start) // 5 full 5s buckets of 1s; last bucket forming until 6th
	res, err := exchange.FoldSparseSecondParents(parents, "5s", nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(res.Closed) != 4 {
		t.Fatalf("closed=%d want 4 (5th forming)", len(res.Closed))
	}
	if res.Forming == nil || res.Forming.OpenTime != start+20_000 {
		t.Fatalf("forming=%v", res.Forming)
	}
	want, err := exchange.AssembleChildOHLCV(start, "5s", parents[:5])
	if err != nil {
		t.Fatal(err)
	}
	got := res.Closed[0]
	if got.Open != want.Open || got.High != want.High || got.Low != want.Low || got.Close != want.Close || got.Volume != want.Volume {
		t.Fatalf("ohlcv %+v want %+v", got, want)
	}
}

func TestSparseIsland_AllFiveTFsExecuteClosedOnly(t *testing.T) {
	start := time.UnixMilli(1_700_000_000_000).UnixMilli()
	parents := dense1s(500, start)
	defer market.SetNavigatorLoadMicroRangeForTest(nil)
	for _, tf := range []string{"5s", "10s", "15s", "30s", "45s"} {
		market.ResetNavigatorCacheForTest()
		market.SetNavigatorLoadMicroRangeForTest(func(_ string, _, _ int64, n int) []exchange.Kline {
			if n < len(parents) {
				return parents[len(parents)-n:]
			}
			return parents
		})
		res, err := exchange.FoldSparseSecondParents(parents, tf, nil)
		if err != nil {
			t.Fatal(tf, err)
		}
		if len(res.Closed) < 1 {
			t.Fatalf("%s no closed", tf)
		}
		if res.Forming == nil {
			t.Fatalf("%s expected forming last bucket", tf)
		}
		specs := market.NavigatorPriceSpecs("BTCUSDT", tf, n31Panes())
		_ = market.NavigatorSyncHolder("tf:"+tf, []string{specs[0].Key})
		from, to := res.Closed[0].OpenTime, res.Closed[len(res.Closed)-1].OpenTime
		if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", tf, from, to, func() []exchange.Kline { return res.Closed }) {
			t.Fatal(tf, "island")
		}
		n := market.NavigatorStreamN(specs[0].Key)
		if n != len(res.Closed) {
			t.Fatalf("%s n=%d closed=%d (forming leaked?)", tf, n, len(res.Closed))
		}
		if n > market.NavigatorMaxWindowBars {
			t.Fatalf("%s exceeded cap", tf)
		}
	}
}

func TestSparseIsland_QuietSkipsBucket(t *testing.T) {
	start := int64(1_700_000_000_000)
	var parents []exchange.Kline
	parents = append(parents, dense1s(5, start)...)      // 5s bucket 0
	parents = append(parents, dense1s(5, start+10_000)...) // skip 5s bucket at +5s
	parents = append(parents, dense1s(5, start+15_000)...)
	res, err := exchange.FoldSparseSecondParents(parents, "5s", nil)
	if err != nil {
		t.Fatal(err)
	}
	opens := map[int64]bool{}
	for _, c := range res.Closed {
		opens[c.OpenTime] = true
	}
	if opens[start+5_000] {
		t.Fatal("quiet 5s bucket must not emit a child")
	}
}

func TestSparseIsland_HistoryIgnoresLiveClose(t *testing.T) {
	start := int64(1_700_000_100_000)
	parents := dense1s(40, start)
	res, _ := exchange.FoldSparseSecondParents(parents, "5s", nil)
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadMicroRangeForTest(nil)
	market.SetNavigatorLoadMicroRangeForTest(func(_ string, _, _ int64, n int) []exchange.Kline { return parents })
	specs := market.NavigatorPriceSpecs("BTCUSDT", "5s", n31Panes())
	_ = market.NavigatorSyncHolder("tf:5s", []string{specs[0].Key})
	from, to := res.Closed[0].OpenTime, res.Closed[len(res.Closed)-1].OpenTime
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "5s", from, to, func() []exchange.Kline { return res.Closed[:2] }) {
		t.Fatal("island")
	}
	live := res.Closed[len(res.Closed)-1]
	live.OpenTime += 50_000
	live.CloseTime = live.OpenTime + 4999
	st := market.NavigatorLivePriceNative("BTCUSDT", "5s", n31Panes(), live, nil, append(res.Closed, live), nil, func() []exchange.Kline { return res.Closed[:2] })
	if st[specs[0].Key] != market.NavigatorApplyIgnoredLate {
		t.Fatalf("status=%v", st[specs[0].Key])
	}
}

func TestSparseIsland_LiveTipSparseChildUpdate(t *testing.T) {
	start := int64(1_700_000_200_000)
	parents := dense1s(40, start)
	res, _ := exchange.FoldSparseSecondParents(parents, "5s", nil)
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadMicroRangeForTest(nil)
	market.SetNavigatorLoadMicroRangeForTest(func(_ string, _, _ int64, n int) []exchange.Kline { return parents })
	specs := market.NavigatorPriceSpecs("BTCUSDT", "5s", n31Panes())
	_ = market.NavigatorSyncHolder("tf:5s", []string{specs[0].Key})
	from, to := res.Closed[0].OpenTime, res.Closed[len(res.Closed)-1].OpenTime
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "5s", from, to, func() []exchange.Kline { return res.Closed }) {
		t.Fatal("island")
	}
	nxt := res.Closed[len(res.Closed)-1]
	nxt.OpenTime += 10_000 // skipped quiet child
	nxt.CloseTime = nxt.OpenTime + 4999
	st := market.NavigatorLivePriceNative("BTCUSDT", "5s", n31Panes(), nxt, nil, append(res.Closed, nxt), nil, func() []exchange.Kline { return append(res.Closed, nxt) })
	if st[specs[0].Key] != market.NavigatorApplyUpdated {
		t.Fatalf("status=%v", st[specs[0].Key])
	}
}

func TestSparseIsland_Cap9000Children(t *testing.T) {
	start := int64(1_700_001_000_000)
	// 9000*5+20 1s → many closed 5s; island clips 9000
	n1s := market.NavigatorMaxWindowBars*5 + 40
	parents := dense1s(n1s, start)
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadMicroRangeForTest(nil)
	market.SetNavigatorLoadMicroRangeForTest(func(_ string, _, _ int64, n int) []exchange.Kline {
		if n < len(parents) {
			return parents[len(parents)-n:]
		}
		return parents
	})
	res, _ := exchange.FoldSparseSecondParents(parents, "5s", nil)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "5s", n31Panes())
	_ = market.NavigatorSyncHolder("tf:5s", []string{specs[0].Key})
	from, to := res.Closed[0].OpenTime, res.Closed[len(res.Closed)-1].OpenTime
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "5s", from, to, func() []exchange.Kline { return res.Closed }) {
		t.Fatal("island")
	}
	if market.NavigatorStreamN(specs[0].Key) > market.NavigatorMaxWindowBars {
		t.Fatalf("n=%d", market.NavigatorStreamN(specs[0].Key))
	}
}
