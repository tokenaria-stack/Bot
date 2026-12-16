package market_test

import (
	"testing"

	"trading_bot/exchange"
	"trading_bot/market"
)

func TestUnusableReconcileRequiredTriggersRebuild(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	short := n31Closed(20, 60_000)
	full := n31Closed(80, 60_000)
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline {
		return full
	})
	frame := market.NewFrame(short, "1m", market.ChaosConfig{})
	rt := market.NewRuntime(map[string]*market.Frame{"1m": frame}, nil, nil, true, false, "BTCUSDT", "1m")
	rt.SetNavigatorPanes(n31Panes())
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	if err := market.NavigatorSyncHolder("tf:1m", keysOf(specs)); err != nil {
		t.Fatal(err)
	}
	market.NavigatorBootstrapPrice(specs, short)
	if !market.NavigatorStreamUsable(specs[0].Key) {
		t.Fatal("want usable after bootstrap")
	}
	market.NavigatorSetStreamUnusableForTest(specs[0].Key, false)
	if market.NavigatorStreamUsable(specs[0].Key) {
		t.Fatal("key must not be usable when reconcileRequired")
	}
	if market.PackLiveNavigators("BTCUSDT", "1m", n31Panes(), 0, 0)["price"].PackStatus != market.NavigatorPackIncomplete {
		t.Fatal("pack must stay incomplete")
	}
	if err := rt.SyncNavigatorWorkspace("1m"); err != nil {
		t.Fatal(err)
	}
	if !market.NavigatorStreamUsable(specs[0].Key) {
		t.Fatal("reconcileRequired key was not rebuilt")
	}
	if market.NavigatorStreamN(specs[0].Key) <= len(short) {
		t.Fatalf("n=%d want rebuilt window > %d", market.NavigatorStreamN(specs[0].Key), len(short))
	}
}

func TestUnusableNilEngineTriggersRebuild(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryForTest(nil)
	short := n31Closed(20, 60_000)
	full := n31Closed(80, 60_000)
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline {
		return full
	})
	frame := market.NewFrame(short, "1m", market.ChaosConfig{})
	rt := market.NewRuntime(map[string]*market.Frame{"1m": frame}, nil, nil, true, false, "BTCUSDT", "1m")
	rt.SetNavigatorPanes(n31Panes())
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	if err := market.NavigatorSyncHolder("tf:1m", keysOf(specs)); err != nil {
		t.Fatal(err)
	}
	market.NavigatorBootstrapPrice(specs, short)
	market.NavigatorSetStreamUnusableForTest(specs[0].Key, true)
	if market.NavigatorStreamUsable(specs[0].Key) {
		t.Fatal("nil engine must be unusable")
	}
	if err := rt.SyncNavigatorWorkspace("1m"); err != nil {
		t.Fatal(err)
	}
	if !market.NavigatorStreamUsable(specs[0].Key) {
		t.Fatal("nil-engine key was not rebuilt")
	}
}

func TestFailedHandoffRestoresUsableStream(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	hist := n31Closed(40, 60_000)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	if err := market.NavigatorSyncHolder("tf:1m", keysOf(specs)); err != nil {
		t.Fatal(err)
	}
	market.NavigatorBootstrapPrice(specs, hist)
	if !market.NavigatorStreamUsable(specs[0].Key) {
		t.Fatal("bootstrap")
	}
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline {
		return nil
	})
	from, to := hist[0].OpenTime, hist[len(hist)-1].OpenTime
	if market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", from, to, func() []exchange.Kline { return nil }) {
		t.Fatal("empty island should fail")
	}
	if !market.NavigatorStreamUsable(specs[0].Key) {
		t.Fatal("failed handoff left stream withheld")
	}
	if market.PackLiveNavigators("BTCUSDT", "1m", n31Panes(), 0, 0)["price"].PackStatus != market.NavigatorPackReady {
		t.Fatal("restored stream must pack READY")
	}
}

func TestDemandIslandRequiresUsableCoverage(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	hist := n31Closed(40, 60_000)
	market.SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline {
		return hist
	})
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	if err := market.NavigatorSyncHolder("tf:1m", keysOf(specs)); err != nil {
		t.Fatal(err)
	}
	from, to := hist[0].OpenTime, hist[len(hist)-1].OpenTime
	if !market.NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", from, to, func() []exchange.Kline { return hist }) {
		t.Fatal("island")
	}
	_, _, _, _, meta := market.NavigatorIslandPublished("BTCUSDT", "1m")
	if !meta {
		t.Fatal("want island metadata")
	}
	if !market.NavigatorStreamsCoverPublishedIsland(specs, "BTCUSDT", "1m") {
		t.Fatal("want coverage while usable")
	}
	market.NavigatorSetStreamUnusableForTest(specs[0].Key, false)
	if market.NavigatorStreamsCoverPublishedIsland(specs, "BTCUSDT", "1m") {
		t.Fatal("island metadata must not imply usable coverage")
	}
}

func TestOneHourIslandReconcilePacksReady(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	defer market.SetNavigatorLoadHistoryRangeForTest(nil)
	hist := n31Closed(80, 3_600_000)
	market.SetNavigatorLoadHistoryRangeForTest(func(_ *exchange.BinanceExchange, _, interval string, _, _ int64, n int) []exchange.Kline {
		if interval != "1h" {
			t.Fatalf("interval=%s", interval)
		}
		if n > 0 && len(hist) > n {
			return hist[len(hist)-n:]
		}
		return hist
	})
	frame := market.NewFrame(n31Closed(20, 3_600_000), "1h", market.ChaosConfig{})
	rt := market.NewRuntime(map[string]*market.Frame{"1h": frame}, nil, nil, true, false, "BTCUSDT", "1h")
	rt.SetNavigatorPanes(n31Panes())
	from, to := hist[0].OpenTime, hist[len(hist)-1].OpenTime
	if err := rt.SyncNavigatorWorkspaceIsland("1h", from, to, nil); err != nil {
		t.Fatal(err)
	}
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1h", n31Panes())
	if !market.NavigatorStreamUsable(specs[0].Key) {
		t.Fatal("1h stream not usable")
	}
	if !market.NavigatorStreamsCoverPublishedIsland(specs, "BTCUSDT", "1h") {
		t.Fatal("1h island not covered")
	}
	got := market.PackLiveNavigators("BTCUSDT", "1h", n31Panes(), from, to)
	if got["price"].PackStatus != market.NavigatorPackReady {
		t.Fatalf("packStatus=%q", got["price"].PackStatus)
	}
	if len(got["price"].Lines) == 0 {
		t.Fatal("READY with no geometry")
	}
}
