package market_test

import (
	"testing"

	"trading_bot/exchange"
	"trading_bot/market"
)

func extraLenPanes(long, med, short int) map[string]market.NavigatorUISettings {
	return map[string]market.NavigatorUISettings{
		"price": {
			Enabled: true, Source: "Price", TrendType: market.NavigatorTrendWicks,
			UseLong: true, LongLen: long, UseMedium: true, MediumLen: med, UseShort: true, ShortLen: short,
		},
	}
}

func TestDemandExtra1hSettingsPackReady(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	hist := n31Closed(200, 3_600_000)
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline {
		return hist
	})
	extra := extraLenPanes(60, 30, 10)
	frame := market.NewFrame(n31Closed(20, 3_600_000), "1h", market.ChaosConfig{})
	rt := market.NewRuntime(map[string]*market.Frame{"1h": frame}, nil, nil, true, false, "BTCUSDT", "1h")
	rt.SetNavigatorPanes(n31Panes())
	from, to := hist[0].OpenTime, hist[len(hist)-1].OpenTime
	if err := rt.SyncNavigatorWorkspaceIsland("1h", from, to, []map[string]market.NavigatorUISettings{extra}); err != nil {
		t.Fatal(err)
	}
	demandKeys := market.UnionNavigatorPriceSpecs("BTCUSDT", "1h", []map[string]market.NavigatorUISettings{extra})
	packKeys := market.NavigatorPriceSpecs("BTCUSDT", "1h", extra)
	if len(demandKeys) == 0 || len(demandKeys) != len(packKeys) {
		t.Fatalf("demand %d pack %d", len(demandKeys), len(packKeys))
	}
	for i := range demandKeys {
		if demandKeys[i].Key != packKeys[i].Key {
			t.Fatalf("key mismatch %s vs %s", demandKeys[i].Key, packKeys[i].Key)
		}
		if !market.NavigatorStreamUsable(demandKeys[i].Key) {
			t.Fatal("extra 1h key not usable")
		}
	}
	got := market.PackLiveNavigators("BTCUSDT", "1h", extra, from, to)
	if got["price"].PackStatus != market.NavigatorPackReady {
		t.Fatalf("packStatus=%q", got["price"].PackStatus)
	}
	if market.NavigatorStreamN(demandKeys[0].Key) < 1 {
		t.Fatal("admitted extra 1h stream has no history")
	}
}

func TestDemandPrimary15mUnchangedByExtra1h(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	m15 := n31Closed(40, 900_000)
	h1 := n31Closed(40, 3_600_000)
	market.SetNavigatorLoadHistoryRangeForTest(func(_ *exchange.BinanceExchange, _, interval string, _, _ int64, n int) []exchange.Kline {
		if interval == "1h" {
			return h1
		}
		return m15
	})
	p15 := n31Panes()
	if err := market.NavigatorSyncHolder("tf:15m", keysOf(market.NavigatorPriceSpecs("BTCUSDT", "15m", p15))); err != nil {
		t.Fatal(err)
	}
	market.NavigatorBootstrapPrice(market.NavigatorPriceSpecs("BTCUSDT", "15m", p15), m15)
	k15 := market.NavigatorPriceSpecs("BTCUSDT", "15m", p15)[0].Key
	n15 := market.NavigatorStreamN(k15)
	frame := market.NewFrame(n31Closed(20, 3_600_000), "1h", market.ChaosConfig{})
	rt := market.NewRuntime(map[string]*market.Frame{
		"1h": frame,
		"15m": market.NewFrame(m15, "15m", market.ChaosConfig{}),
	}, nil, nil, true, false, "BTCUSDT", "15m")
	rt.SetNavigatorPanes(p15)
	from, to := h1[0].OpenTime, h1[len(h1)-1].OpenTime
	if err := rt.SyncNavigatorWorkspaceIsland("1h", from, to, []map[string]market.NavigatorUISettings{extraLenPanes(60, 30, 10)}); err != nil {
		t.Fatal(err)
	}
	if !market.NavigatorStreamUsable(k15) {
		t.Fatal("15m unusable")
	}
	if market.NavigatorStreamN(k15) != n15 {
		t.Fatalf("15m n=%d want %d", market.NavigatorStreamN(k15), n15)
	}
}

func TestDemandTwoSettingsSameTf(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	hist := n31Closed(200, 3_600_000)
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline {
		return hist
	})
	a := extraLenPanes(60, 30, 10)
	b := extraLenPanes(83, 31, 13)
	ka := market.NavigatorPriceSpecs("BTCUSDT", "1h", a)
	kb := market.NavigatorPriceSpecs("BTCUSDT", "1h", b)
	if ka[0].Key == kb[0].Key {
		t.Fatal("different lengths must differ")
	}
	frame := market.NewFrame(n31Closed(20, 3_600_000), "1h", market.ChaosConfig{})
	rt := market.NewRuntime(map[string]*market.Frame{"1h": frame}, nil, nil, true, false, "BTCUSDT", "1h")
	rt.SetNavigatorPanes(a)
	from, to := hist[0].OpenTime, hist[len(hist)-1].OpenTime
	if err := rt.SyncNavigatorWorkspaceIsland("1h", from, to, []map[string]market.NavigatorUISettings{a, b}); err != nil {
		t.Fatal(err)
	}
	for _, s := range append(ka, kb...) {
		if !market.NavigatorStreamUsable(s.Key) {
			t.Fatalf("unusable %s", s.Key)
		}
	}
	if market.PackLiveNavigators("BTCUSDT", "1h", a, from, to)["price"].PackStatus != market.NavigatorPackReady {
		t.Fatal("a")
	}
	if market.PackLiveNavigators("BTCUSDT", "1h", b, from, to)["price"].PackStatus != market.NavigatorPackReady {
		t.Fatal("b")
	}
}

func TestDemandIdenticalSettingsSameKeys(t *testing.T) {
	a := extraLenPanes(60, 30, 10)
	b := extraLenPanes(60, 30, 10)
	got := market.UnionNavigatorPriceSpecs("BTCUSDT", "1h", []map[string]market.NavigatorUISettings{a, b})
	one := market.NavigatorPriceSpecs("BTCUSDT", "1h", a)
	if len(got) != len(one) {
		t.Fatalf("dup specs %d want %d", len(got), len(one))
	}
	for i := range got {
		if got[i].Key != one[i].Key {
			t.Fatal(got[i].Key)
		}
	}
}

func TestDemandHistoryWindowDoesNotLiveTipBootstrap(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	live := n31Closed(40, 60_000)
	hist := n31Closed(80, 60_000)
	olderFrom, olderTo := hist[0].OpenTime, hist[20].OpenTime
	var bootLoads, rangeLoads int
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline {
		bootLoads++
		return live
	})
	market.SetNavigatorLoadHistoryRangeForTest(func(_ *exchange.BinanceExchange, _, _ string, from, to int64, n int) []exchange.Kline {
		rangeLoads++
		if from <= olderFrom {
			return hist
		}
		return live
	})
	frame := market.NewFrame(live, "1m", market.ChaosConfig{})
	rt := market.NewRuntime(map[string]*market.Frame{"1m": frame}, nil, nil, true, false, "BTCUSDT", "15m")
	rt.SetNavigatorPanes(n31Panes())
	if err := rt.SyncNavigatorWorkspace("1m"); err != nil {
		t.Fatal(err)
	}
	if bootLoads < 1 {
		t.Fatal("zero-coverage demand still bootstraps live tip")
	}
	panes := n31Panes()
	if err := rt.SyncNavigatorWorkspaceIsland("1m", olderFrom, olderTo, []map[string]market.NavigatorUISettings{panes}); err != nil {
		t.Fatal(err)
	}
	if rangeLoads < 1 {
		t.Fatal("history coverage must use range load")
	}
	got := market.PackLiveNavigators("BTCUSDT", "1m", panes, olderFrom, olderTo)
	if got["price"].PackStatus != market.NavigatorPackReady {
		t.Fatalf("history pack %q", got["price"].PackStatus)
	}
	bootAfter := bootLoads
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline {
		return nil
	})
	missFrom := olderFrom - 80*60_000
	if err := rt.SyncNavigatorWorkspaceIsland("1m", missFrom, olderTo, []map[string]market.NavigatorUISettings{panes}); err != nil {
		t.Fatal(err)
	}
	if bootLoads != bootAfter {
		t.Fatal("failed history must not fall through to live-tip bootstrap")
	}
	miss := market.PackLiveNavigators("BTCUSDT", "1m", panes, missFrom, olderTo)
	if miss["price"].PackStatus != market.NavigatorPackIncomplete {
		t.Fatalf("honest incomplete %q", miss["price"].PackStatus)
	}
}

func TestDemandNoIslandWithoutUsableRequestedSpecs(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	extra := extraLenPanes(60, 30, 10)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1h", extra)
	if market.NavigatorStreamsCoverPublishedIsland(specs, "BTCUSDT", "1h") {
		t.Fatal("unadmitted extra settings must not report island coverage")
	}
}
