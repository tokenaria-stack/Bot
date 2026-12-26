package starbacktest

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"

	"trading_bot/core/nodes"
	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/forecast"
	"trading_bot/forecast/starlens"
)

func TestRun_RepeatableLedgerBytes(t *testing.T) {
	k15, ref := longFixture(t)
	spec := baseSpec()
	spec.TakerRate = 0.0004
	spec.EntrySlippageBps = 7
	spec.ExitSlippageBps = 3
	a, err := Run(spec, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	b, err := Run(spec, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	ja, err := json.Marshal(a)
	if err != nil {
		t.Fatal(err)
	}
	jb, err := json.Marshal(b)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(ja, jb) {
		t.Fatalf("ledger bytes differ\n%s\n%s", ja, jb)
	}
}

func TestRun_StarBarNeverFills(t *testing.T) {
	k15, ref := longFixture(t)
	stop := mustStop(t, k15, ref)
	star := k15Index(k15, ref.DecisionAt)
	k15[star].Low = stop.StopPrice - 50
	k15[star].High = stop.StopPrice - 40
	next, err := data.NextBarOpen(ref.DecisionAt, Interval15m)
	if err != nil {
		t.Fatal(err)
	}
	got, err := Run(baseSpec(), []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Trades) != 1 {
		t.Fatalf("trades %+v", got.Trades)
	}
	for _, f := range got.Fills {
		if f.Time == ref.DecisionAt {
			t.Fatalf("fill on star bar %+v", f)
		}
	}
	if got.Fills[0].Time != next || got.Fills[0].Time != stop.EntryAt {
		t.Fatalf("entry time %d want %d", got.Fills[0].Time, next)
	}
}

func TestRun_GapThroughStopAndTarget(t *testing.T) {
	t.Run("stop", func(t *testing.T) {
		k15, ref := longFixture(t)
		stop := mustStop(t, k15, ref)
		entry := k15Index(k15, stop.EntryAt)
		open := stop.StopPrice - 3
		k15[entry+1].Open = open
		k15[entry+1].Low = open - 1
		k15[entry+1].High = open + 0.1
		k15[entry+1].Close = open
		spec := baseSpec()
		spec.ExitSlippageBps = 25
		spec.TakerRate = 0.001
		got, err := Run(spec, []starlens.StarRef{ref}, k15, nil)
		if err != nil {
			t.Fatal(err)
		}
		assertGapExit(t, got, ExitStop, open, spec)
	})
	t.Run("target", func(t *testing.T) {
		k15, ref := longFixture(t)
		stop := mustStop(t, k15, ref)
		tp := stop.EntryPrice + (stop.EntryPrice - stop.StopPrice)
		entry := k15Index(k15, stop.EntryAt)
		open := tp + 4
		k15[entry+1].Open = open
		k15[entry+1].High = open + 1
		k15[entry+1].Low = open - 0.1
		k15[entry+1].Close = open
		spec := baseSpec()
		spec.ExitSlippageBps = 25
		spec.TakerRate = 0.001
		got, err := Run(spec, []starlens.StarRef{ref}, k15, nil)
		if err != nil {
			t.Fatal(err)
		}
		assertGapExit(t, got, ExitTarget, open, spec)
	})
}

func assertGapExit(t *testing.T, got Ledger, reason string, open float64, spec Spec) {
	t.Helper()
	if len(got.Trades) != 1 || got.Trades[0].Status != StatusClosed || got.Trades[0].ExitReason != reason {
		t.Fatalf("trade %+v", got.Trades)
	}
	exit := got.Fills[1]
	if exit.RefPrice != open {
		t.Fatalf("ref %v want open %v (not stop/tp)", exit.RefPrice, open)
	}
	want := open * (1 - spec.ExitSlippageBps/10000)
	if exit.Price != want {
		t.Fatalf("slipped %v want %v", exit.Price, want)
	}
	if exit.FeeCash != exit.Qty*exit.Price*spec.TakerRate {
		t.Fatalf("fee %+v", exit)
	}
}

func TestRun_DualTouchFavorableDualAndGap(t *testing.T) {
	k15, ref, stop, tp, parent := dualEntry(t)
	mid := stop.EntryPrice
	spec := baseSpec()

	t.Run("favorable", func(t *testing.T) {
		mins := minuteBars(parent, 15, mid, func(i int, k *exchange.Kline) {
			if i == 2 {
				k.High = tp + 1
			}
			if i == 6 {
				k.Low = stop.StopPrice - 1
			}
		})
		got := mustRunDual(t, spec, ref, k15, mins, parent)
		if got.Trades[0].ExitReason != ExitTarget {
			t.Fatalf("%s", got.Trades[0].ExitReason)
		}
		if got.Fills[1].RefPrice != tp || got.Fills[1].Time != parent {
			t.Fatalf("exit %+v tp %v", got.Fills[1], tp)
		}
	})
	t.Run("finer_dual", func(t *testing.T) {
		mins := minuteBars(parent, 15, mid, func(i int, k *exchange.Kline) {
			if i == 1 {
				k.High = tp + 1
				k.Low = stop.StopPrice - 1
			}
		})
		got := mustRunDual(t, spec, ref, k15, mins, parent)
		if got.Trades[0].ExitReason != ExitUnavailable {
			t.Fatalf("%s", got.Trades[0].ExitReason)
		}
		if got.Fills[1].RefPrice != stop.StopPrice {
			t.Fatalf("ref %v want stop", got.Fills[1].RefPrice)
		}
	})
	t.Run("finer_gap", func(t *testing.T) {
		mins := minuteBars(parent, 15, mid, nil)
		mins = append(mins[:1], mins[2:]...)
		got := mustRunDual(t, spec, ref, k15, mins, parent)
		if got.Trades[0].ExitReason != ExitUnavailable {
			t.Fatalf("%s", got.Trades[0].ExitReason)
		}
		if got.Fills[1].RefPrice != stop.StopPrice {
			t.Fatalf("ref %v want stop", got.Fills[1].RefPrice)
		}
	})
	t.Run("finer_inconsistent", func(t *testing.T) {
		mins := minuteBars(parent, 15, mid, nil)
		got := mustRunDual(t, spec, ref, k15, mins, parent)
		if got.Trades[0].ExitReason != ExitUnavailable {
			t.Fatalf("%s", got.Trades[0].ExitReason)
		}
		if got.Fills[1].RefPrice != stop.StopPrice {
			t.Fatalf("ref %v want stop", got.Fills[1].RefPrice)
		}
	})
}

func TestRun_IncompleteDataEndAndPrimaryGap(t *testing.T) {
	t.Run("data_end", func(t *testing.T) {
		k15, ref := longFixture(t)
		stop := mustStop(t, k15, ref)
		entry := k15Index(k15, stop.EntryAt)
		k15 = k15[:entry+2]
		got, err := Run(baseSpec(), []starlens.StarRef{ref}, k15, nil)
		if err != nil {
			t.Fatal(err)
		}
		assertIncomplete(t, got, IncompleteDataEnd)
	})
	t.Run("primary_gap", func(t *testing.T) {
		k15, ref := longFixture(t)
		stop := mustStop(t, k15, ref)
		entry := k15Index(k15, stop.EntryAt)
		k15 = append(k15[:entry+2], k15[entry+3:]...)
		got, err := Run(baseSpec(), []starlens.StarRef{ref}, k15, nil)
		if err != nil {
			t.Fatal(err)
		}
		assertIncomplete(t, got, IncompletePrimaryGap)
	})
}

func TestRun_IndependentKeepsOverlappingTrades(t *testing.T) {
	k15, a := longFixture(t)
	b := starlens.StarRef{Index: 1, DecisionAt: k15[38].OpenTime, Side: nodes.WozduhXoverSideUp}
	spec := baseSpec()
	spec.ConcurrentMode = ConcurrentIndependent
	spec.Qty = 3
	got, err := Run(spec, []starlens.StarRef{a, b}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Trades) != 2 {
		t.Fatalf("trades %d signals %+v", len(got.Trades), got.Signals)
	}
	if got.Trades[0].TradeID == got.Trades[1].TradeID {
		t.Fatal("same trade id")
	}
	if got.Trades[0].Qty != 3 || got.Trades[1].Qty != 3 {
		t.Fatalf("qty %+v", got.Trades)
	}
	if got.Trades[0].EntryFillID == got.Trades[1].EntryFillID {
		t.Fatal("shared fills")
	}
	if got.Trades[0].StopPrice == 0 || got.Trades[1].StopPrice == 0 {
		t.Fatalf("stops %+v", got.Trades)
	}
}

func TestRun_RiskFractionUsesClosedEquityOnly(t *testing.T) {
	k15, a := longFixture(t)
	stop := mustStop(t, k15, a)
	entry := k15Index(k15, stop.EntryAt)
	planned := stop.EntryPrice - stop.StopPrice
	for i := entry; i < entry+3; i++ {
		k15[i].High = stop.EntryPrice + planned*0.9
		k15[i].Low = stop.EntryPrice - planned*0.1
		k15[i].Open = stop.EntryPrice
	}
	k15[entry+4].High = stop.EntryPrice + planned + 0.5
	k15[entry+4].Low = stop.EntryPrice
	k15[entry+4].Open = stop.EntryPrice
	b := starlens.StarRef{Index: 1, DecisionAt: k15[entry].OpenTime, Side: nodes.WozduhXoverSideUp}
	spec := baseSpec()
	spec.ConcurrentMode = ConcurrentIndependent
	spec.SizingMode = SizingRiskFraction
	spec.Qty = 0
	spec.RiskFraction = 0.01
	spec.StartingEquity = 10_000
	spec.TakerRate = 0.0005
	got, err := Run(spec, []starlens.StarRef{a, b}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Trades) != 2 {
		t.Fatalf("trades %d %+v", len(got.Trades), got.Signals)
	}
	first, second := got.Trades[0], got.Trades[1]
	if second.EntryFillID == "" {
		t.Fatal("second missing entry")
	}
	var secondEntry int64
	for _, f := range got.Fills {
		if f.FillID == second.EntryFillID {
			secondEntry = f.Time
		}
	}
	if first.Status == StatusClosed {
		var firstExit int64
		for _, f := range got.Fills {
			if f.FillID == first.ExitFillID {
				firstExit = f.Time
			}
		}
		if firstExit > 0 && firstExit <= secondEntry {
			t.Fatalf("first already closed at second entry")
		}
	}
	wantQty := spec.StartingEquity * spec.RiskFraction / second.PlannedR
	if math.Abs(second.Qty-wantQty) > 1e-12 {
		t.Fatalf("qty %v want closed-only %v (mtm would include first)", second.Qty, wantQty)
	}
	mtmBump := 0.9 * first.Qty * first.PlannedR
	mtmQty := (spec.StartingEquity + mtmBump) * spec.RiskFraction / second.PlannedR
	if math.Abs(second.Qty-mtmQty) < 1e-6 {
		t.Fatalf("qty matches MTM %v", mtmQty)
	}
}

func TestRun_MAEMFEStopsAtExitBar(t *testing.T) {
	k15, ref := longFixture(t)
	stop := mustStop(t, k15, ref)
	entry := k15Index(k15, stop.EntryAt)
	planned := stop.EntryPrice - stop.StopPrice
	tp := stop.EntryPrice + planned
	exitI := entry + 3
	got, err := Run(baseSpec(), []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if got.Trades[0].ExitReason != ExitTarget {
		t.Fatalf("%s", got.Trades[0].ExitReason)
	}
	mfe, mae := got.Trades[0].MFEPrice, got.Trades[0].MAEPrice
	mfeAt, maeAt := got.Trades[0].MFEAt, got.Trades[0].MAEAt
	if mfeAt != k15[exitI].OpenTime && mfeAt != k15[entry].OpenTime {
		// exit bar must be eligible; fixture sets TP on exitI so MFE is that high
	}
	if mfeAt > k15[exitI].OpenTime || maeAt > k15[exitI].OpenTime {
		t.Fatalf("extreme after exit mfeAt=%d maeAt=%d exit=%d", mfeAt, maeAt, k15[exitI].OpenTime)
	}
	exitHigh := k15[exitI].High - got.Fills[0].Price
	if got.Trades[0].MFEPrice+1e-12 < exitHigh && k15[exitI].High >= tp {
		t.Fatalf("exit bar excluded from MFE %v barFav %v", got.Trades[0].MFEPrice, exitHigh)
	}
	k15[exitI+2].High = tp + 80
	k15[exitI+2].Low = stop.StopPrice - 80
	again, err := Run(baseSpec(), []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if again.Trades[0].MFEPrice != mfe || again.Trades[0].MAEPrice != mae {
		t.Fatalf("post-exit bar moved MFE/MAE %v/%v -> %v/%v", mfe, mae, again.Trades[0].MFEPrice, again.Trades[0].MAEPrice)
	}
}

func TestRun_ClosedLedgerReconcilesFromFills(t *testing.T) {
	k15, ref := longFixture(t)
	spec := baseSpec()
	spec.Qty = 1.5
	spec.TakerRate = 0.0004
	spec.EntrySlippageBps = 5
	spec.ExitSlippageBps = 8
	got, err := Run(spec, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Trades) != 1 || got.Trades[0].Status != StatusClosed {
		t.Fatalf("%+v", got.Trades)
	}
	var entry, exit Fill
	n := 0
	for _, f := range got.Fills {
		if f.TradeID != got.Trades[0].TradeID {
			t.Fatalf("fill trade %s", f.TradeID)
		}
		n++
		switch f.Role {
		case FillEntry:
			entry = f
		case FillExit:
			exit = f
		default:
			t.Fatalf("role %s", f.Role)
		}
	}
	if n != 2 || entry.FillID == "" || exit.FillID == "" {
		t.Fatalf("fills %+v", got.Fills)
	}
	if entry.FeeCash != entry.Qty*entry.Price*entry.TakerRate || exit.FeeCash != exit.Qty*exit.Price*exit.TakerRate {
		t.Fatalf("fees %+v %+v", entry, exit)
	}
	wantPnL := (exit.Price-entry.Price)*entry.Qty - entry.FeeCash - exit.FeeCash
	tr := got.Trades[0]
	if tr.RealizedPnl != wantPnL {
		t.Fatalf("pnl %v want %v", tr.RealizedPnl, wantPnL)
	}
	wantR := wantPnL / (tr.Qty * tr.PlannedR)
	if tr.RealizedR != wantR {
		t.Fatalf("R %v want %v", tr.RealizedR, wantR)
	}
}

func dualEntry(t *testing.T) ([]exchange.Kline, starlens.StarRef, forecast.StarStop, float64, int64) {
	t.Helper()
	k15, ref := longFixture(t)
	stop := mustStop(t, k15, ref)
	planned := stop.EntryPrice - stop.StopPrice
	tp := stop.EntryPrice + planned
	entry := k15Index(k15, stop.EntryAt)
	k15[entry].Open = stop.EntryPrice
	k15[entry].Close = stop.EntryPrice
	k15[entry].Low = stop.StopPrice - 1
	k15[entry].High = tp + 1
	return k15, ref, stop, tp, k15[entry].OpenTime
}

func mustRunDual(t *testing.T, spec Spec, ref starlens.StarRef, k15 []exchange.Kline, mins []exchange.Kline, parent int64) Ledger {
	t.Helper()
	got, err := Run(spec, []starlens.StarRef{ref}, k15, func(open int64) ([]exchange.Kline, error) {
		if open != parent {
			t.Fatalf("parent %d", open)
		}
		return mins, nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Trades) != 1 || len(got.Fills) != 2 {
		t.Fatalf("%+v", got)
	}
	return got
}

func assertIncomplete(t *testing.T, got Ledger, reason string) {
	t.Helper()
	if len(got.Trades) != 1 {
		t.Fatalf("trades %+v signals %+v", got.Trades, got.Signals)
	}
	tr := got.Trades[0]
	if tr.Status != StatusOpenIncomplete || tr.IncompleteReason != reason {
		t.Fatalf("%+v want %s", tr, reason)
	}
	if tr.ExitFillID != "" || tr.ExitReason != "" || tr.RealizedPnl != 0 || tr.RealizedR != 0 {
		t.Fatalf("invented exit %+v", tr)
	}
	if len(got.Fills) != 1 || got.Fills[0].Role != FillEntry {
		t.Fatalf("fills %+v", got.Fills)
	}
}
