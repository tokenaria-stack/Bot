package market_test

import (
	"testing"

	"trading_bot/exchange"
	"trading_bot/market"
)

func TestV113_BootstrapHistTimesMatchClosedSeries(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	closed := n31Closed(400, 60_000)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	if err := market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key}); err != nil {
		t.Fatal(err)
	}
	market.NavigatorBootstrapPrice(specs, closed)
	rows := market.InspectNavigatorCoverage("BTCUSDT", "1m")
	if len(rows) == 0 {
		t.Fatal("expected coverage row")
	}
	row := rows[0]
	if row.HistN != 400 {
		t.Fatalf("histN=%d want 400 (FrameBootKlineLimit class)", row.HistN)
	}
	if row.HistFirst != closed[0].OpenTime || row.HistLast != closed[399].OpenTime {
		t.Fatalf("hist [%d,%d] want [%d,%d]", row.HistFirst, row.HistLast, closed[0].OpenTime, closed[399].OpenTime)
	}
	if row.CoverageFirst != closed[0].OpenTime {
		t.Fatalf("coverageFirst")
	}
}

func TestV113_GapRebuildReplacesYesterdayGeometry(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	yesterday := n31Closed(800, 60_000)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	key := specs[0].Key
	if err := market.NavigatorSyncHolder("tf:1m", []string{key}); err != nil {
		t.Fatal(err)
	}
	market.NavigatorBootstrapPrice(specs, yesterday)
	before := market.NavigatorRebuildCount()

	// Reconnect Frame only has post-gap RAM (last 200).
	rebuild := append([]exchange.Kline{}, yesterday[len(yesterday)-200:]...)
	last := yesterday[len(yesterday)-1]
	gap := last
	gap.OpenTime = last.OpenTime + 7*60*60*1000
	gap.CloseTime = gap.OpenTime + 59_999
	st := market.NavigatorLivePrice("BTCUSDT", "1m", n31Panes(), gap, nil, append(rebuild, gap))
	if st[key] != market.NavigatorApplyRebuilt {
		t.Fatalf("status=%v want rebuilt", st[key])
	}
	if market.NavigatorRebuildCount() != before+1 {
		t.Fatalf("rebuilds")
	}
	rows := market.InspectNavigatorCoverage("BTCUSDT", "1m")
	if len(rows) == 0 {
		t.Fatal("row")
	}
	row := rows[0]
	if row.HistN != 200 {
		t.Fatalf("histN=%d want 200 (post-gap Frame; forming gap bar excluded), not yesterday 800", row.HistN)
	}
	if row.HistFirst != rebuild[0].OpenTime {
		t.Fatalf("histFirst=%d want rebuild start %d", row.HistFirst, rebuild[0].OpenTime)
	}
	if row.HistFirst == yesterday[0].OpenTime {
		t.Fatal("yesterday geometry must not survive gap rebuild")
	}
}

func TestV113_PackDoesNotCreate400WhenEngineHasMore(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	closed := n31Closed(800, 60_000)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	if err := market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key}); err != nil {
		t.Fatal(err)
	}
	market.NavigatorBootstrapPrice(specs, closed)
	from := closed[0].OpenTime
	to := closed[len(closed)-1].OpenTime
	packed := market.PackLiveNavigators("BTCUSDT", "1m", n31Panes(), from, to)
	price := packed["price"]
	if len(price.Lines) == 0 {
		t.Fatal("expected packed lines")
	}
	var earliest int64
	for _, line := range price.Lines {
		if line.Time1 > 0 && (earliest == 0 || line.Time1 < earliest) {
			earliest = line.Time1
		}
	}
	cut400 := closed[len(closed)-400].OpenTime
	if earliest >= cut400 {
		t.Fatalf("pack earliest=%d is inside last 400 (from %d); engine had 800 bars", earliest, cut400)
	}
	rows := market.InspectNavigatorCoverage("BTCUSDT", "1m")
	if rows[0].HistN != 800 {
		t.Fatalf("histN=%d", rows[0].HistN)
	}
}

func TestV113_FrameBootLimitIs400NotRenderer(t *testing.T) {
	if market.FrameBootKlineLimit != 400 {
		t.Fatalf("FrameBootKlineLimit=%d", market.FrameBootKlineLimit)
	}
	if market.LiveKlineRAMCap != 3000 || market.MicroKlineRAMCap != 9000 {
		t.Fatalf("ram caps native=%d 1s=%d", market.LiveKlineRAMCap, market.MicroKlineRAMCap)
	}
}
