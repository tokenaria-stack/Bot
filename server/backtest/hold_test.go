package backtest

import (
	"math"
	"testing"

	"trading_bot/exchange"
	"trading_bot/starbacktest"
)

func TestPackHoldUsesPeriodBoundsNotMembership(t *testing.T) {
	first := int64(1_700_000_000_000)
	first, err := firstEligibleOpen(first, starbacktest.Interval15m)
	if err != nil {
		t.Fatal(err)
	}
	step := int64(900000)
	bars := make([]exchange.Kline, 6)
	for i := 0; i < 6; i++ {
		o := first + int64(i)*step
		open, close := 100.0, 100.0
		if i == 0 {
			open = 100
		}
		if i == 4 {
			close = 110
		}
		bars[i] = exchange.Kline{OpenTime: o, CloseTime: o + 899999, Open: open, High: 120, Low: 90, Close: close, Volume: 1}
	}
	periodFrom := first
	periodTo := first + 5*step
	req := Request{
		StartingEquity: 10_000, ExecutionInterval: starbacktest.Interval15m,
		TakerRate: 0.0005, EntrySlippageBps: 0, ExitSlippageBps: 0,
	}
	h := packHold(bars, periodFrom, periodTo, req)
	if h.Unavailable != "" {
		t.Fatalf("%+v", h)
	}
	lastOpen := first + 4*step
	if h.EntryOpenMs != first || h.ExitOpenMs != lastOpen {
		t.Fatalf("bounds %+v", h)
	}
	if h.EntryRef != 100 || h.ExitRef != 110 {
		t.Fatalf("refs %+v", h)
	}
	qty := 10_000 / 100.0
	wantNet := (110-100)*qty - 10_000*0.0005 - (qty*110)*0.0005
	if math.Abs(h.NetPnl-wantNet) > 1e-9 {
		t.Fatalf("net %v want %v", h.NetPnl, wantNet)
	}
	if math.Abs(h.NetReturnPercent-wantNet/100) > 1e-9 {
		t.Fatalf("pct %v", h.NetReturnPercent)
	}
	if h.Note == "" {
		t.Fatal("missing price-only note")
	}
}

func TestPackHoldAppliesSlippageAndMissingBar(t *testing.T) {
	first := int64(1_700_000_000_000)
	first, _ = firstEligibleOpen(first, starbacktest.Interval15m)
	step := int64(900000)
	periodTo := first + 2*step
	req := Request{StartingEquity: 10_000, ExecutionInterval: starbacktest.Interval15m, EntrySlippageBps: 10, ExitSlippageBps: 10}
	empty := packHold(nil, first, periodTo, req)
	if empty.Unavailable != "missing_period_bar" {
		t.Fatalf("%+v", empty)
	}
	k := []exchange.Kline{
		{OpenTime: first, Open: 100, Close: 101},
		{OpenTime: first + step, Open: 101, Close: 102},
	}
	h := packHold(k, first, periodTo, req)
	entry := 100 * (1 + 10.0/10000)
	exit := 102 * (1 - 10.0/10000)
	qty := 10_000 / entry
	want := (exit - entry) * qty
	if math.Abs(h.EntryPrice-entry) > 1e-12 || math.Abs(h.NetPnl-want) > 1e-9 {
		t.Fatalf("%+v want entry %v net %v", h, entry, want)
	}
	noEq := packHold(k, first, periodTo, Request{ExecutionInterval: starbacktest.Interval15m})
	if noEq.Unavailable != "missing_starting_equity" {
		t.Fatalf("%+v", noEq)
	}
}
