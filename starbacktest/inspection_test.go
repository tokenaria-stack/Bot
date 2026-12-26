package starbacktest

import (
	"bytes"
	"encoding/json"
	"testing"

	"trading_bot/forecast/starlens"
)

func TestInspect_OneRealStarClosed(t *testing.T) {
	led, spec, row := runOneRealStar(t)
	if len(led.Trades) == 0 {
		t.Skip("archive star skipped; no ledger trade")
	}
	tr := led.Trades[0]
	if tr.Status != StatusClosed {
		t.Skip("archive star open_incomplete; closed inspect covered by engine fixture")
	}
	view, err := Inspect(led, tr.TradeID)
	if err != nil {
		t.Fatal(err)
	}
	if view.TradeID != tr.TradeID || view.SignalID != tr.SignalID || view.RunID != led.RunID {
		t.Fatalf("ids %+v", view)
	}
	sig := led.Signals[0]
	if view.StarRef != sig.Trigger.Ref || view.KnownAt != sig.Trigger.KnownAt || view.SignalPrice != sig.Trigger.SignalPrice {
		t.Fatalf("origin %+v want %+v", view.StarRef, sig.Trigger)
	}
	if view.StarRef.DecisionAt != row.DecisionAt || view.StarRef.Side != row.Side {
		t.Fatalf("ref %+v row %+v", view.StarRef, row)
	}
	if view.Side == view.StarRef.Side {
		t.Fatal("must not treat Trade.Side as StarRef.Side")
	}
	if view.Symbol != spec.Symbol || view.ExecutionInterval != spec.ExecutionInterval {
		t.Fatalf("spec context %+v", view)
	}
	if view.GeometryEntry != tr.GeometryEntry || view.StopPrice != tr.StopPrice || view.TPPrice != tr.TPPrice || view.PlannedR != tr.PlannedR || view.TargetR != tr.TargetR {
		t.Fatalf("geometry %+v vs %+v", view, tr)
	}
	en := fillByID(t, led, tr.EntryFillID)
	ex := fillByID(t, led, tr.ExitFillID)
	if view.Entry != en {
		t.Fatalf("entry %+v want %+v", view.Entry, en)
	}
	if view.Exit == nil || *view.Exit != ex {
		t.Fatalf("exit %+v want %+v", view.Exit, ex)
	}
	if view.Entry.Notional != en.Notional || view.Entry.TakerRate != en.TakerRate || view.Entry.FeeCash != en.FeeCash || view.Entry.SlippageBps != en.SlippageBps {
		t.Fatalf("entry cost %+v", view.Entry)
	}
	if view.Exit.Notional != ex.Notional || view.Exit.TakerRate != ex.TakerRate {
		t.Fatalf("exit cost %+v", view.Exit)
	}
	if mustVal(t, view.RealizedPnl) != tr.RealizedPnl || mustVal(t, view.RealizedR) != tr.RealizedR {
		t.Fatalf("realized view %+v ledger pnl %v R %v", view.RealizedPnl, tr.RealizedPnl, tr.RealizedR)
	}
	if view.MAEPrice != tr.MAEPrice || view.MFEPrice != tr.MFEPrice || view.ExitReason != tr.ExitReason {
		t.Fatalf("excursion/reason %+v vs %+v", view, tr)
	}
	if view.MAEAt.Value == nil || *view.MAEAt.Value != tr.MAEAt || view.MFEAt.Value == nil || *view.MFEAt.Value != tr.MFEAt {
		t.Fatalf("maeAt %+v mfeAt %+v", view.MAEAt, view.MFEAt)
	}
}

func TestInspect_OpenIncomplete(t *testing.T) {
	k15, ref := longFixture(t)
	stop := mustStop(t, k15, ref)
	entry := klineIndex(k15, stop.EntryAt)
	k15 = k15[:entry+2]
	led, err := Run(baseSpec(), []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(led.Trades) != 1 || led.Trades[0].Status != StatusOpenIncomplete {
		t.Fatalf("want incomplete %+v", led.Trades)
	}
	tr := led.Trades[0]
	view, err := Inspect(led, tr.TradeID)
	if err != nil {
		t.Fatal(err)
	}
	if view.Status != StatusOpenIncomplete || view.IncompleteReason != IncompleteDataEnd {
		t.Fatalf("status %+v", view)
	}
	if view.Exit != nil || view.ExitReason != "" || view.ExitUnavailable != InspectNotClosed {
		t.Fatalf("invented exit %+v", view)
	}
	if view.RealizedPnl.Unavailable != InspectNotClosed || view.RealizedR.Unavailable != InspectNotClosed {
		t.Fatalf("realized %+v %+v", view.RealizedPnl, view.RealizedR)
	}
	if view.RealizedPnl.Value != nil || view.RealizedR.Value != nil {
		t.Fatal("incomplete must not define realized")
	}
	en := fillByID(t, led, tr.EntryFillID)
	if view.Entry != en || view.GeometryEntry != tr.GeometryEntry {
		t.Fatalf("entry %+v", view.Entry)
	}
	if view.MAEPrice != tr.MAEPrice || view.MFEPrice != tr.MFEPrice {
		t.Fatalf("mae/mfe %v %v", view.MAEPrice, view.MFEPrice)
	}
	if view.StarRef.Side == view.Side {
		t.Fatal("must not require Trade.Side == StarRef.Side")
	}
}

func TestInspect_FailClosed(t *testing.T) {
	ok := inspectSampleClosed()
	t.Run("missing_trade", func(t *testing.T) {
		if _, err := Inspect(ok, ""); !isInspect(err, InspectMissingTrade) {
			t.Fatalf("%v", err)
		}
		if _, err := Inspect(ok, "nope"); !isInspect(err, InspectMissingTrade) {
			t.Fatalf("%v", err)
		}
	})
	t.Run("missing_signal", func(t *testing.T) {
		led := copyInspect(ok)
		led.Signals = nil
		if _, err := Inspect(led, "T1"); !isInspect(err, InspectMissingSignal) {
			t.Fatalf("%v", err)
		}
	})
	t.Run("closed_missing_exit", func(t *testing.T) {
		led := copyInspect(ok)
		led.Trades[0].ExitFillID = ""
		led.Fills = led.Fills[:1]
		if _, err := Inspect(led, "T1"); !isInspect(err, ReasonInvalidClosedTrade) {
			t.Fatalf("%v", err)
		}
	})
	t.Run("incomplete_with_exit", func(t *testing.T) {
		led := inspectSampleIncomplete()
		led.Trades[0].ExitFillID = "Fx"
		led.Fills = append(led.Fills, Fill{FillID: "Fx", TradeID: "T1", Role: FillExit, Qty: 1})
		if _, err := Inspect(led, "T1"); !isInspect(err, ReasonInvalidIncomplete) {
			t.Fatalf("%v", err)
		}
	})
	t.Run("incomplete_nonzero_realized", func(t *testing.T) {
		led := inspectSampleIncomplete()
		led.Trades[0].RealizedPnl = 1
		if _, err := Inspect(led, "T1"); !isInspect(err, ReasonInvalidIncomplete) {
			t.Fatalf("%v", err)
		}
	})
	t.Run("wrong_fill_tradeId", func(t *testing.T) {
		led := copyInspect(ok)
		led.Fills[0].TradeID = "other"
		if _, err := Inspect(led, "T1"); !isInspect(err, ReasonInconsistentFills) {
			t.Fatalf("%v", err)
		}
	})
	t.Run("wrong_fill_role", func(t *testing.T) {
		led := copyInspect(ok)
		led.Fills[1].Role = FillEntry
		if _, err := Inspect(led, "T1"); !isInspect(err, ReasonInconsistentFills) {
			t.Fatalf("%v", err)
		}
	})
	t.Run("duplicate_fill_ids", func(t *testing.T) {
		led := copyInspect(ok)
		led.Fills = append(led.Fills, led.Fills[0])
		if _, err := Inspect(led, "T1"); !isInspect(err, ReasonInconsistentFills) {
			t.Fatalf("%v", err)
		}
	})
	t.Run("unknown_status", func(t *testing.T) {
		led := copyInspect(ok)
		led.Trades[0].Status = "open"
		if _, err := Inspect(led, "T1"); !isInspect(err, ReasonUnknownTradeStatus) {
			t.Fatalf("%v", err)
		}
	})
}

func TestInspect_DefinedZeroVsUnavailable(t *testing.T) {
	closed := inspectSampleClosed()
	closed.Trades[0].RealizedPnl = 0
	closed.Trades[0].RealizedR = 0
	view, err := Inspect(closed, "T1")
	if err != nil {
		t.Fatal(err)
	}
	raw, err := json.Marshal(view)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Contains(raw, []byte(`"realizedPnl":{"value":0}`)) && !bytes.Contains(raw, []byte(`"value":0`)) {
		t.Fatalf("defined zero missing: %s", raw)
	}
	if mustVal(t, view.RealizedPnl) != 0 || view.RealizedPnl.Unavailable != "" {
		t.Fatalf("closed zero %+v", view.RealizedPnl)
	}

	inc := inspectSampleIncomplete()
	iv, err := Inspect(inc, "T1")
	if err != nil {
		t.Fatal(err)
	}
	iraw, err := json.Marshal(iv)
	if err != nil {
		t.Fatal(err)
	}
	if iv.RealizedPnl.Unavailable != InspectNotClosed || bytes.Contains(iraw, []byte(`"realizedPnl":{"value"`)) {
		t.Fatalf("incomplete realized %s", iraw)
	}
	if bytes.Contains(iraw, []byte(`"exit":{`)) {
		t.Fatalf("incomplete json has exit: %s", iraw)
	}
}

func TestInspect_NoMutation(t *testing.T) {
	led := inspectSampleClosed()
	before, err := json.Marshal(led)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := Inspect(led, "T1"); err != nil {
		t.Fatal(err)
	}
	after, err := json.Marshal(led)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(before, after) {
		t.Fatal("ledger mutated")
	}
	led.Fills[0].Price = 99
	view, err := Inspect(led, "T1")
	if err != nil {
		t.Fatal(err)
	}
	led.Fills[0].Price = 1
	if view.Entry.Price != 99 {
		t.Fatalf("view should hold copy, got %v", view.Entry.Price)
	}
}

func inspectSampleClosed() Ledger {
	return Ledger{
		RunID: "r1",
		Spec: Spec{
			Symbol: "BTCUSDT", ExecutionInterval: Interval15m, MembershipID: "m",
			TargetR: 1, TakerRate: 0.0004,
		},
		Signals: []Signal{{
			SignalID: "S1", RunID: "r1", TradeID: "T1",
			Trigger: Trigger{Type: TriggerStar, Ref: starlens.StarRef{Index: 0, DecisionAt: 10, Side: "up"}, KnownAt: 20, SignalPrice: 100},
		}},
		Trades: []Trade{{
			TradeID: "T1", RunID: "r1", SignalID: "S1", Side: SideLong, Qty: 1,
			Status: StatusClosed, GeometryEntry: 100, StopPrice: 90, TPPrice: 110, PlannedR: 10, TargetR: 1,
			EntryFillID: "Fe", ExitFillID: "Fx", ExitReason: ExitTarget,
			RealizedPnl: 8, RealizedR: 0.8, MAEPrice: 1, MFEPrice: 2, MAEAt: 30, MFEAt: 40,
		}},
		Fills: []Fill{
			{FillID: "Fe", TradeID: "T1", Role: FillEntry, Time: 30, RefPrice: 100, SlippageBps: 0, Price: 100, Qty: 1, Notional: 100, TakerRate: 0.0004, FeeCash: 0.04},
			{FillID: "Fx", TradeID: "T1", Role: FillExit, Time: 50, RefPrice: 110, SlippageBps: 0, Price: 110, Qty: 1, Notional: 110, TakerRate: 0.0004, FeeCash: 0.044},
		},
	}
}

func inspectSampleIncomplete() Ledger {
	led := inspectSampleClosed()
	led.Trades[0].Status = StatusOpenIncomplete
	led.Trades[0].ExitFillID = ""
	led.Trades[0].ExitReason = ""
	led.Trades[0].IncompleteReason = IncompleteDataEnd
	led.Trades[0].RealizedPnl = 0
	led.Trades[0].RealizedR = 0
	led.Fills = led.Fills[:1]
	return led
}

func copyInspect(l Ledger) Ledger {
	out := l
	out.Signals = append([]Signal{}, l.Signals...)
	out.Trades = append([]Trade{}, l.Trades...)
	out.Fills = append([]Fill{}, l.Fills...)
	return out
}

func isInspect(err error, code string) bool {
	r, ok := err.(InspectReject)
	return ok && r.Code == code
}
