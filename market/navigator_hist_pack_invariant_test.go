package market

import (
	"testing"

	"trading_bot/data"
	"trading_bot/exchange"
)

func histPackClosed(n int, stepMs int64) []exchange.Kline {
	out := make([]exchange.Kline, n)
	base := int64(1_700_000_000_000)
	for i := 0; i < n; i++ {
		openT := base + int64(i)*stepMs
		out[i] = exchange.Kline{
			OpenTime: openT, CloseTime: openT + stepMs - 1,
			Open: 100, High: 102, Low: 98, Close: 101, Volume: 1,
		}
	}
	return out
}

func histPackPanes() map[string]NavigatorUISettings {
	return map[string]NavigatorUISettings{"price": {
		Enabled: true, Source: "Price", TrendType: NavigatorTrendWicks,
		UseLong: true, LongLen: 5,
	}}
}

func TestClipIslandCalcSeriesKeepsRequestedOutputAndWarmup(t *testing.T) {
	warmup := 12
	ks := histPackClosed(NavigatorMaxWindowBars+warmup, 60_000)
	from := ks[warmup].OpenTime
	to := ks[len(ks)-1].OpenTime
	got := clipIslandCalcSeries(ks, from, to, warmup)
	if len(got) != len(ks) {
		t.Fatalf("len=%d want %d", len(got), len(ks))
	}
	if got[0].OpenTime != ks[0].OpenTime {
		t.Fatalf("warmup left clipped")
	}
	if got[warmup].OpenTime != from {
		t.Fatalf("oldest requested output missing")
	}
	lastN := clipSeriesToLastN(ks, NavigatorMaxWindowBars)
	if lastN[0].OpenTime != from {
		t.Fatalf("sanity: combined last-N starts at %d want requested from %d (warmup dropped)", lastN[0].OpenTime, from)
	}
}

func TestClipIslandCalcSeriesCapsPublishableOutputAt9000(t *testing.T) {
	warmup := 8
	ks := histPackClosed(NavigatorMaxWindowBars+500, 60_000)
	from := ks[0].OpenTime
	to := ks[len(ks)-1].OpenTime
	got := clipIslandCalcSeries(ks, from, to, warmup)
	outLeft := ks[len(ks)-NavigatorMaxWindowBars].OpenTime
	var body int
	for _, k := range got {
		if k.OpenTime >= outLeft {
			body++
		}
	}
	if body != NavigatorMaxWindowBars {
		t.Fatalf("publishable body=%d want %d", body, NavigatorMaxWindowBars)
	}
	if got[len(got)-1].OpenTime != to {
		t.Fatalf("tip")
	}
	if got[len(got)-NavigatorMaxWindowBars].OpenTime != outLeft {
		t.Fatalf("output left")
	}
}

func TestNativeIslandCoversRequestBothBoundaries(t *testing.T) {
	ResetNavigatorCacheForTest()
	defer SetNavigatorLoadHistoryRangeForTest(nil)
	hist := histPackClosed(80, 60_000)
	SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline {
		return hist
	})
	specs := NavigatorPriceSpecs("BTCUSDT", "1m", histPackPanes())
	_ = NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	from, to := hist[0].OpenTime, hist[len(hist)-1].OpenTime
	if !NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", from, to, func() []exchange.Kline { return hist }) {
		t.Fatal("island")
	}
	if !nativeIslandCoversRequest(specs, "BTCUSDT", "1m", from, to) {
		t.Fatal("both bounds")
	}
	older, err := data.RetreatBarOpen(from, 40, "1m")
	if err != nil {
		t.Fatal(err)
	}
	if nativeIslandCoversRequest(specs, "BTCUSDT", "1m", older, to) {
		t.Fatal("missing left must not cover")
	}
	later, err := data.NextBarOpen(to, "1m")
	if err != nil {
		t.Fatal(err)
	}
	later2, err := data.NextBarOpen(later, "1m")
	if err != nil {
		t.Fatal(err)
	}
	if nativeIslandCoversRequest(specs, "BTCUSDT", "1m", from, later2) {
		t.Fatal("missing right must not cover")
	}
	if !nativeIslandCoversRequest(specs, "BTCUSDT", "1m", from, later) {
		t.Fatal("live-tip slack on toMs only")
	}
}

func TestNativeIslandReuseRequiresSeriesCoverageNotIdentity(t *testing.T) {
	ResetNavigatorCacheForTest()
	defer SetNavigatorLoadHistoryRangeForTest(nil)
	live := histPackClosed(80, 60_000)[40:]
	full := histPackClosed(80, 60_000)
	var loads int
	SetNavigatorLoadHistoryRangeForTest(func(_ *exchange.BinanceExchange, _, _ string, from, to int64, n int) []exchange.Kline {
		loads++
		if from <= full[0].OpenTime {
			return full
		}
		return live
	})
	specs := NavigatorPriceSpecs("BTCUSDT", "1m", histPackPanes())
	_ = NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	liveFrom, liveTo := live[0].OpenTime, live[len(live)-1].OpenTime
	if !NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", liveFrom, liveTo, func() []exchange.Kline { return live }) {
		t.Fatal("live island")
	}
	firstLoads := loads
	if nativeIslandCoversRequest(specs, "BTCUSDT", "1m", full[0].OpenTime, liveTo) {
		t.Fatal("older left must not reuse live-tip series")
	}
	if !NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", full[0].OpenTime, liveTo, func() []exchange.Kline { return full }) {
		t.Fatal("history rebuild")
	}
	if loads <= firstLoads {
		t.Fatal("insufficient coverage must load history")
	}
	if !nativeIslandCoversRequest(specs, "BTCUSDT", "1m", full[0].OpenTime, liveTo) {
		t.Fatal("rebuilt island must cover request")
	}
	key := specs[0].Key
	loadsAfter := loads
	if !NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", full[10].OpenTime, liveTo, func() []exchange.Kline { return full }) {
		t.Fatal("contained reuse")
	}
	if loads != loadsAfter {
		t.Fatal("contained request must not rebuild")
	}
	if !NavigatorStreamUsable(key) {
		t.Fatal("shared stream")
	}
}

func TestNativeIslandHistoryMissStaysIncomplete(t *testing.T) {
	ResetNavigatorCacheForTest()
	defer SetNavigatorLoadHistoryForTest(nil)
	defer SetNavigatorLoadHistoryRangeForTest(nil)
	live := histPackClosed(40, 60_000)
	SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline { return live })
	SetNavigatorLoadHistoryRangeForTest(func(*exchange.BinanceExchange, string, string, int64, int64, int) []exchange.Kline {
		return nil
	})
	specs := NavigatorPriceSpecs("BTCUSDT", "1m", histPackPanes())
	_ = NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	if !NavigatorNativePriceBootstrap(specs, nil, "BTCUSDT", "1m", func() []exchange.Kline { return live }, false) {
		t.Fatal("boot")
	}
	older := live[0].OpenTime - 40*60_000
	if NavigatorNativePriceIsland(specs, nil, "BTCUSDT", "1m", older, live[10].OpenTime, func() []exchange.Kline { return nil }) {
		t.Fatal("empty history must not publish a covering island")
	}
	packed := PackLiveNavigators("BTCUSDT", "1m", histPackPanes(), older, live[10].OpenTime)
	if packed["price"].PackStatus != NavigatorPackIncomplete {
		t.Fatalf("status=%s", packed["price"].PackStatus)
	}
}
