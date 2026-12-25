package market

import (
	"math"
	"testing"

	"trading_bot/data"
	"trading_bot/exchange"
)

func testKlines(n int, interval string, start int64) []exchange.Kline {
	out := make([]exchange.Kline, n)
	open := start
	for i := 0; i < n; i++ {
		closeMs, err := data.BarCloseTimeMs(open, interval)
		if err != nil {
			panic(err)
		}
		out[i] = exchange.Kline{
			OpenTime: open, CloseTime: closeMs,
			Open: 100, High: 101, Low: 99, Close: 100, Volume: 1,
		}
		next, err := data.NextBarOpen(open, interval)
		if err != nil {
			panic(err)
		}
		open = next
	}
	return out
}

func TestReplayClosedRSXKeepsBar0(t *testing.T) {
	// len 64 is a power of two: ReplayClosedBars would hide index 0.
	ks := testKlines(64, "15m", StarResearch15mFirstOpen)
	got, err := ReplayClosedRSX(ks, "15m")
	if err != nil {
		t.Fatal(err)
	}
	if len(got.RSX) != 64 || len(got.Opens) != 64 {
		t.Fatalf("len %d", len(got.RSX))
	}
	if got.Opens[0] != StarResearch15mFirstOpen {
		t.Fatalf("bar0 open %d", got.Opens[0])
	}
	if math.IsNaN(got.RSX[0]) || math.IsInf(got.RSX[0], 0) {
		t.Fatalf("bar0 rsx %v", got.RSX[0])
	}
}

func TestReplayClosedRSXDoesNotTrimWarmup(t *testing.T) {
	if IndicatorWarmupBars != 300 {
		t.Fatalf("warmup const %d", IndicatorWarmupBars)
	}
	n := 10
	ks := testKlines(n, "15m", StarResearch15mFirstOpen)
	got, err := ReplayClosedRSX(ks, "15m")
	if err != nil {
		t.Fatal(err)
	}
	if len(got.RSX) != n {
		t.Fatalf("trimmed to %d", len(got.RSX))
	}
}

func TestLatestCloseIndexCausal(t *testing.T) {
	closes := []int64{10, 20, 30}
	if LatestCloseIndex(closes, 20) != 1 {
		t.Fatal("eq")
	}
	if LatestCloseIndex(closes, 19) != 0 {
		t.Fatal("before")
	}
	if LatestCloseIndex(closes, 9) != -1 {
		t.Fatal("missing")
	}
}

func TestStarResearchKlineSpan(t *testing.T) {
	s, ok := StarResearchKlineSpan("15m")
	if !ok || s.FirstOpen != StarResearch15mFirstOpen || s.LastOpen != StarResearch15mLastOpen {
		t.Fatalf("%+v", s)
	}
	if _, ok := StarResearchKlineSpan("3m"); ok {
		t.Fatal("3m")
	}
}
