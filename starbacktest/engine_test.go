package starbacktest

import (
	"math"
	"testing"

	"trading_bot/core/nodes"
	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/forecast"
	"trading_bot/forecast/starlens"
	"trading_bot/market"
)

func TestRun_LongHitsTargetWithFeesAndSlippage(t *testing.T) {
	k15, ref := longFixture(t)
	spec := baseSpec()
	spec.Qty = 2
	spec.TakerRate = 0.0005
	spec.EntrySlippageBps = 10
	spec.ExitSlippageBps = 20
	spec.TargetR = 1

	got, err := Run(spec, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Trades) != 1 || got.Trades[0].Status != StatusClosed || got.Trades[0].ExitReason != ExitTarget {
		t.Fatalf("trade %+v signals %+v", got.Trades, got.Signals)
	}
	if len(got.Fills) != 2 {
		t.Fatalf("fills %d", len(got.Fills))
	}
	tr := got.Trades[0]
	entry, exit := got.Fills[0], got.Fills[1]
	if entry.Price == tr.GeometryEntry {
		t.Fatal("entry fill must differ from geometry when slippage > 0")
	}
	if tr.StopPrice == 0 || tr.TPPrice == tr.GeometryEntry {
		t.Fatalf("geometry %+v", tr)
	}
	wantEntry := tr.GeometryEntry * (1 + 10/10000.0)
	if entry.Price != wantEntry {
		t.Fatalf("entry fill %v want %v", entry.Price, wantEntry)
	}
	wantExit := tr.TPPrice * (1 - 20/10000.0)
	if exit.Price != wantExit || exit.RefPrice != tr.TPPrice {
		t.Fatalf("exit %+v tp %v", exit, tr.TPPrice)
	}
	if entry.FeeCash != entry.Notional*spec.TakerRate || exit.FeeCash != exit.Notional*spec.TakerRate {
		t.Fatalf("fees %+v %+v", entry, exit)
	}
	wantPnL := (exit.Price-entry.Price)*spec.Qty - entry.FeeCash - exit.FeeCash
	if tr.RealizedPnl != wantPnL {
		t.Fatalf("pnl %v want %v", tr.RealizedPnl, wantPnL)
	}
	wantR := wantPnL / (spec.Qty * tr.PlannedR)
	if tr.RealizedR != wantR {
		t.Fatalf("R %v want %v", tr.RealizedR, wantR)
	}
	if got.Signals[0].SkipCode != "" || got.Signals[0].TradeID != tr.TradeID {
		t.Fatalf("signal %+v", got.Signals[0])
	}
}

func TestRun_SkipNoFillAndIgnoreOccupancy(t *testing.T) {
	k15, ref := longFixture(t)
	spec := baseSpec()
	spec.ConcurrentMode = ConcurrentIgnore
	starBar := k15[len(k15)-1]
	tail := starlens.StarRef{Index: 1, DecisionAt: starBar.OpenTime, Side: nodes.WozduhXoverSideUp}

	got, err := Run(spec, []starlens.StarRef{ref, tail}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Signals) != 2 || got.Signals[1].SkipCode != SkipNoFill {
		t.Fatalf("signals %+v", got.Signals)
	}

	k2 := append([]exchange.Kline(nil), k15...)
	second := starlens.StarRef{Index: 1, DecisionAt: k15[38].OpenTime, Side: nodes.WozduhXoverSideUp}
	got, err = Run(spec, []starlens.StarRef{ref, second}, k2, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Trades) != 1 {
		t.Fatalf("trades %d signals %+v", len(got.Trades), got.Signals)
	}
	var ignored bool
	for _, s := range got.Signals {
		if s.SkipCode == SkipIgnoredOpen {
			ignored = true
		}
	}
	if !ignored {
		t.Fatalf("expected ignored_open %+v", got.Signals)
	}
}

func TestRun_DualTouchUnavailableAndMinuteStop(t *testing.T) {
	k15, ref := longFixture(t)
	stop := mustStop(t, k15, ref)
	planned := stop.EntryPrice - stop.StopPrice
	tp := stop.EntryPrice + planned
	entry := k15Index(k15, stop.EntryAt)
	k15[entry].Open = stop.EntryPrice
	k15[entry].Close = stop.EntryPrice
	k15[entry].Low = stop.StopPrice - 1
	k15[entry].High = tp + 1
	if k15[entry].High <= tp || k15[entry].Low >= stop.StopPrice {
		t.Fatalf("mutate %+v tp %g stop %g", k15[entry], tp, stop.StopPrice)
	}

	spec := baseSpec()
	got, err := Run(spec, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Trades) != 1 || got.Trades[0].ExitReason != ExitUnavailable {
		t.Fatalf("nil minutes %+v", got.Trades)
	}

	parent := k15[entry].OpenTime
	mid := stop.EntryPrice
	mins := minuteBars(parent, 15, mid, func(i int, k *exchange.Kline) {
		if i == 3 {
			k.Low = stop.StopPrice - 1
		}
		if i == 8 {
			k.High = tp + 1
		}
	})
	got, err = Run(spec, []starlens.StarRef{ref}, k15, func(open int64) ([]exchange.Kline, error) {
		if open != parent {
			t.Fatalf("parent %d", open)
		}
		return mins, nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if got.Trades[0].ExitReason != ExitStop {
		t.Fatalf("1m stop %+v", got.Trades[0])
	}
	if got.Fills[1].Time != parent {
		t.Fatalf("fill time %d", got.Fills[1].Time)
	}
}

func TestRun_RejectsNonPositiveQty(t *testing.T) {
	spec := baseSpec()
	spec.Qty = math.NaN()
	if err := spec.validate(); err == nil {
		t.Fatal("nan qty")
	}
	spec.Qty = 0
	if err := spec.validate(); err == nil {
		t.Fatal("zero qty")
	}
}

func TestRun_GeometryIndependentOfSlippage(t *testing.T) {
	k15, ref := longFixture(t)
	a := baseSpec()
	b := baseSpec()
	b.EntrySlippageBps = 50
	b.ExitSlippageBps = 50
	ra, err := Run(a, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	rb, err := Run(b, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if ra.Trades[0].StopPrice != rb.Trades[0].StopPrice || ra.Trades[0].TPPrice != rb.Trades[0].TPPrice || ra.Trades[0].PlannedR != rb.Trades[0].PlannedR {
		t.Fatalf("geometry moved with slippage")
	}
	if ra.Fills[0].Price == rb.Fills[0].Price {
		t.Fatal("actual fill should move")
	}
}

func baseSpec() Spec {
	return Spec{
		Symbol:            "BTCUSDT",
		Market:            MarketUSDMfutures,
		ExecutionInterval: Interval15m,
		MembershipID:      "test",
		TargetR:           1,
		SizingMode:        SizingFixedQty,
		Qty:               1,
		ConcurrentMode:    ConcurrentIgnore,
	}
}

func longFixture(t *testing.T) ([]exchange.Kline, starlens.StarRef) {
	t.Helper()
	k15 := syntheticBars(48, 100)
	k15[20].Low = 90
	k15[20].Open = 100
	k15[20].Close = 99
	k15[20].High = 101
	star := 36
	ref := starlens.StarRef{Index: 0, DecisionAt: k15[star].OpenTime, Side: nodes.WozduhXoverSideUp}
	stop := mustStop(t, k15, ref)
	if stop.Status != forecast.StarStopStatusValid {
		t.Fatalf("fixture stop %+v", stop)
	}
	entry := k15Index(k15, stop.EntryAt)
	planned := stop.EntryPrice - stop.StopPrice
	tp := stop.EntryPrice + planned
	for i := entry; i < len(k15); i++ {
		k15[i].Low = stop.EntryPrice - planned*0.2
		k15[i].High = stop.EntryPrice + planned*0.2
		k15[i].Open = stop.EntryPrice
		k15[i].Close = stop.EntryPrice
	}
	k15[entry+3].High = tp + 0.5
	k15[entry+3].Low = stop.EntryPrice
	k15[entry+3].Open = stop.EntryPrice
	return k15, ref
}

func mustStop(t *testing.T, k15 []exchange.Kline, ref starlens.StarRef) forecast.StarStop {
	t.Helper()
	star := market.StarSnapshot{Side: ref.Side, AnchorAt: ref.DecisionAt, ConfirmedAt: ref.DecisionAt}
	path, err := market.BuildPricePath(star, k15, 8)
	if err != nil {
		t.Fatal(err)
	}
	st, err := starStopFromPath(k15, star, path)
	if err != nil {
		t.Fatal(err)
	}
	return st
}

func k15Index(k15 []exchange.Kline, open int64) int {
	for i := range k15 {
		if k15[i].OpenTime == open {
			return i
		}
	}
	return -1
}

func syntheticBars(n int, base float64) []exchange.Kline {
	const step int64 = 15 * 60 * 1000
	start := int64(1_700_000_000_000)
	start -= start % step
	out := make([]exchange.Kline, n)
	for i := range out {
		px := base
		open := start + int64(i)*step
		ct, err := data.BarCloseTimeMs(open, "15m")
		if err != nil {
			panic(err)
		}
		out[i] = exchange.Kline{
			OpenTime: open, CloseTime: ct,
			Open: px, High: px + 2, Low: px - 1, Close: px, Volume: 1,
		}
	}
	return out
}

func minuteBars(parent int64, n int, mid float64, edit func(i int, k *exchange.Kline)) []exchange.Kline {
	out := make([]exchange.Kline, n)
	t := parent
	for i := range out {
		ct, err := data.BarCloseTimeMs(t, "1m")
		if err != nil {
			panic(err)
		}
		out[i] = exchange.Kline{OpenTime: t, CloseTime: ct, Open: mid, High: mid + 0.05, Low: mid - 0.05, Close: mid, Volume: 1}
		if edit != nil {
			edit(i, &out[i])
		}
		next, err := data.NextBarOpen(t, "1m")
		if err != nil {
			panic(err)
		}
		t = next
	}
	return out
}
