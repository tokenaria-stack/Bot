package backtest

import (
	"bytes"
	"encoding/json"
	"fmt"
	"testing"

	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/forecast/starlens"
	"trading_bot/starbacktest"
)

func TestFilterPeriodHalfOpen(t *testing.T) {
	pass := []starlens.StarRef{
		{Index: 0, DecisionAt: 10},
		{Index: 1, DecisionAt: 20},
		{Index: 2, DecisionAt: 30},
	}
	got := FilterPeriod(pass, 20, 30)
	if len(got) != 1 || got[0].Index != 1 {
		t.Fatalf("%+v", got)
	}
	if len(FilterPeriod(pass, 20, 20)) != 0 {
		t.Fatal("empty interval")
	}
}

func TestResolvePeriodPresetUsesArchiveTip(t *testing.T) {
	tip := int64(1_700_000_000_000)
	tip, err := data.CurrentBarOpen(tip, starbacktest.Interval15m)
	if err != nil {
		t.Fatal(err)
	}
	deps := Deps{ArchiveTip: func(string, string) (int64, error) { return tip, nil }}
	from, to, preset, err := resolvePeriod(Request{
		Symbol: "BTCUSDT", ExecutionInterval: starbacktest.Interval15m, PeriodPreset: "3month",
	}, deps)
	if err != nil {
		t.Fatal(err)
	}
	wantTo, err := data.NextBarOpen(tip, starbacktest.Interval15m)
	if err != nil {
		t.Fatal(err)
	}
	if to != wantTo || preset != "3month" || from >= to {
		t.Fatalf("from %d to %d wantTo %d", from, to, wantTo)
	}
}

func TestExecuteBacktest_ZeroMembersEmptyReport(t *testing.T) {
	req, k15, tip := coveredRequest(t)
	sess := &Session{}
	deps := pipeDeps(k15, tip, nil, func(starbacktest.Spec, []starlens.StarRef, []exchange.Kline, starbacktest.Minutes) (starbacktest.Ledger, error) {
		return starbacktest.Ledger{RunID: "empty", Spec: starbacktest.Spec{Symbol: req.Symbol, ExecutionInterval: req.ExecutionInterval}}, nil
	})
	pack, err := Execute(req, sess, deps)
	if err != nil {
		t.Fatal(err)
	}
	if pack.MembersAfterPeriod != 0 || pack.Report.Closed != 0 {
		t.Fatalf("%+v", pack)
	}
	if pack.Report.WinRate.Unavailable == "" {
		t.Fatal("empty closed must be unavailable")
	}
	if sess.Len() != 1 {
		t.Fatalf("session %d", sess.Len())
	}
}

func TestExecuteBacktest_PeriodFilterNotWarmup(t *testing.T) {
	req, k15, tip := coveredRequest(t)
	early := k15[0].OpenTime
	in := req.PeriodFromMs
	sess := &Session{}
	deps := pipeDeps(k15, tip, []starlens.StarRef{
		{Index: 1, DecisionAt: early},
		{Index: 2, DecisionAt: in},
	}, okRun)
	pack, err := Execute(req, sess, deps)
	if err != nil {
		t.Fatal(err)
	}
	if pack.MembersBeforePeriod != 2 || pack.MembersAfterPeriod != 1 {
		t.Fatalf("before %d after %d", pack.MembersBeforePeriod, pack.MembersAfterPeriod)
	}
}

func TestExecuteBacktest_ExitAfterPeriodTo(t *testing.T) {
	req, k15, tip := coveredRequest(t)
	exitAt := req.PeriodToMs + 15*60*1000
	sess := &Session{}
	deps := pipeDeps(k15, tip, []starlens.StarRef{{Index: 1, DecisionAt: req.PeriodFromMs}}, func(spec starbacktest.Spec, members []starlens.StarRef, _ []exchange.Kline, _ starbacktest.Minutes) (starbacktest.Ledger, error) {
		return closedLedger("T1", req.PeriodFromMs, exitAt, 10), nil
	})
	pack, err := Execute(req, sess, deps)
	if err != nil {
		t.Fatal(err)
	}
	if len(pack.Trades) != 1 || pack.Trades[0].ExitTime == nil || *pack.Trades[0].ExitTime != exitAt {
		t.Fatalf("%+v", pack.Trades)
	}
	if *pack.Trades[0].ExitTime < req.PeriodToMs {
		t.Fatal("expected exit after periodTo")
	}
}

func TestExecuteBacktest_CoverageFailNoCommit(t *testing.T) {
	req, _, _ := coveredRequest(t)
	req.PeriodToMs = req.PeriodFromMs + 90*24*3600*1000
	sess := &Session{}
	shortTip := req.PeriodFromMs
	deps := pipeDeps(nil, shortTip, nil, okRun)
	deps.Load = func(string, string, int64, int64) ([]exchange.Kline, error) {
		t.Fatal("load after coverage fail")
		return nil, nil
	}
	if _, err := Execute(req, sess, deps); err == nil {
		t.Fatal("want coverage")
	} else if be, ok := err.(Error); !ok || be.Code != "coverage" {
		t.Fatalf("%v", err)
	}
	if sess.Len() != 0 {
		t.Fatal("partial run")
	}
}

func TestExecuteBacktest_RunFailNoCommit(t *testing.T) {
	req, k15, tip := coveredRequest(t)
	sess := &Session{}
	deps := pipeDeps(k15, tip, []starlens.StarRef{{DecisionAt: req.PeriodFromMs}}, func(starbacktest.Spec, []starlens.StarRef, []exchange.Kline, starbacktest.Minutes) (starbacktest.Ledger, error) {
		return starbacktest.Ledger{}, fmt.Errorf("boom")
	})
	if _, err := Execute(req, sess, deps); err == nil {
		t.Fatal("want run fail")
	}
	if sess.Len() != 0 {
		t.Fatal("partial")
	}
}

func TestExecuteBacktest_ProjectFailNoCommit(t *testing.T) {
	req, k15, tip := coveredRequest(t)
	sess := &Session{}
	deps := pipeDeps(k15, tip, []starlens.StarRef{{DecisionAt: req.PeriodFromMs}}, func(starbacktest.Spec, []starlens.StarRef, []exchange.Kline, starbacktest.Minutes) (starbacktest.Ledger, error) {
		return starbacktest.Ledger{
			RunID: "bad",
			Trades: []starbacktest.Trade{{
				TradeID: "T1", Status: starbacktest.StatusClosed, Qty: 1, PlannedR: 1,
				EntryFillID: "e", ExitFillID: "x",
			}},
		}, nil
	})
	if _, err := Execute(req, sess, deps); err == nil {
		t.Fatal("want analytics fail")
	} else if be, ok := err.(Error); !ok || be.Code != "analytics" {
		t.Fatalf("%v", err)
	}
	if sess.Len() != 0 {
		t.Fatal("partial")
	}
}

func TestExecuteBacktest_CapitalAllocationPutsStartOnEngine(t *testing.T) {
	req, k15, tip := coveredRequest(t)
	req.SizingMode = starbacktest.SizingCapitalAllocation
	req.Qty = 0
	req.AllocationFraction = 1
	req.HoldBars = 4
	req.StartingEquity = 12_500
	var engineSpec starbacktest.Spec
	sess := &Session{}
	deps := pipeDeps(k15, tip, nil, func(spec starbacktest.Spec, _ []starlens.StarRef, _ []exchange.Kline, _ starbacktest.Minutes) (starbacktest.Ledger, error) {
		engineSpec = spec
		return starbacktest.Ledger{RunID: "r", Spec: spec}, nil
	})
	pack, err := Execute(req, sess, deps)
	if err != nil {
		t.Fatal(err)
	}
	if engineSpec.StartingEquity != 12_500 || engineSpec.AllocationFraction != 1 || engineSpec.HoldBars != 4 {
		t.Fatalf("engine %+v", engineSpec)
	}
	if pack.Spec.StartingEquity != 12_500 {
		t.Fatalf("pack spec %v", pack.Spec.StartingEquity)
	}
}

func TestExecuteBacktest_StampEquityOnCopy(t *testing.T) {
	req, k15, tip := coveredRequest(t)
	req.StartingEquity = 12_500
	var engineSpec starbacktest.Spec
	sess := &Session{}
	deps := pipeDeps(k15, tip, nil, func(spec starbacktest.Spec, _ []starlens.StarRef, _ []exchange.Kline, _ starbacktest.Minutes) (starbacktest.Ledger, error) {
		engineSpec = spec
		return starbacktest.Ledger{RunID: "r", Spec: spec}, nil
	})
	pack, err := Execute(req, sess, deps)
	if err != nil {
		t.Fatal(err)
	}
	if engineSpec.StartingEquity != 0 {
		t.Fatalf("engine spec stamped %v", engineSpec.StartingEquity)
	}
	if pack.Report.StartingEquity != 12_500 {
		t.Fatalf("report %v", pack.Report.StartingEquity)
	}
	if pack.Spec.StartingEquity != 0 {
		t.Fatalf("returned execution spec %v", pack.Spec.StartingEquity)
	}
}

func TestSnapshotLensIndependentOfRequest(t *testing.T) {
	delta := 0.15
	req := Request{
		Source: "all",
		Clauses: []starlens.Clause{{
			Kind: starlens.KindContinuous, Field: "mfe", Cmp: ">=", Bound: 0.2, MinStepDelta: &delta,
		}},
		Expression: &starlens.Expr{ID: "g1", Op: starlens.OpAllOf, Children: []starlens.Expr{
			{ID: "c1", Clause: &starlens.Clause{Kind: starlens.KindSide, Side: "up"}},
		}},
		ValidationContext: starlens.ContextLens,
	}
	snap, err := snapshotLens(req)
	if err != nil {
		t.Fatal(err)
	}
	req.Source = "mutated"
	req.Clauses[0].Bound = 9
	*req.Clauses[0].MinStepDelta = 9
	req.Expression.Children[0].Clause.Side = "down"
	if snap.Source != "all" || snap.Clauses[0].Bound != 0.2 || snap.Clauses[0].MinStepDelta == nil || *snap.Clauses[0].MinStepDelta != 0.15 {
		t.Fatalf("%+v", snap)
	}
	if snap.Expression == nil || snap.Expression.Children[0].Clause.Side != "up" {
		t.Fatalf("%+v", snap.Expression)
	}
	if snap.Expression.ID != "g1" || snap.Expression.Children[0].ID != "c1" {
		t.Fatalf("ids %+v", snap.Expression)
	}
	if snap.ValidationContext != starlens.ContextLens {
		t.Fatalf("context %q", snap.ValidationContext)
	}
	raw, err := json.Marshal(snap)
	if err != nil {
		t.Fatal(err)
	}
	var round LensSnapshot
	if err := json.Unmarshal(raw, &round); err != nil {
		t.Fatal(err)
	}
	again, _ := json.Marshal(round)
	if string(again) != string(raw) {
		t.Fatalf("round-trip\n%s\n%s", raw, again)
	}
}

func TestExecuteRejectsInvalidStrategyEntryBeforeEvaluate(t *testing.T) {
	req, k15, tip := coveredRequest(t)
	req.ValidationContext = starlens.ContextStrategyEntry
	empty := starlens.Expr{ID: "g1", Op: starlens.OpAllOf}
	req.Expression = &empty
	called := false
	deps := pipeDeps(k15, tip, nil, okRun)
	deps.Evaluate = func(Request) ([]starlens.StarRef, starlens.Population, error) {
		called = true
		return []starlens.StarRef{{Index: 0, DecisionAt: 1, Side: "up"}}, starlens.Population{ID: "all"}, nil
	}
	_, err := Execute(req, &Session{}, deps)
	if err == nil {
		t.Fatal("invalid strategy entry must fail closed")
	}
	if called {
		t.Fatal("Evaluate must not run for an invalid Strategy Entry")
	}
}

func TestExecuteBacktest_LensSnapshotOnPack(t *testing.T) {
	req, k15, tip := coveredRequest(t)
	req.Source = "based"
	req.Clauses = []starlens.Clause{starlens.Side("up")}
	expr := starlens.CondExpr(req.Clauses[0])
	req.Expression = &expr
	sess := &Session{}
	deps := pipeDeps(k15, tip, nil, okRun)
	pack, err := Execute(req, sess, deps)
	if err != nil {
		t.Fatal(err)
	}
	if pack.Lens.Source != "based" || len(pack.Lens.Clauses) != 1 || pack.Lens.Clauses[0].Side != "up" {
		t.Fatalf("%+v", pack.Lens)
	}
	if pack.Lens.Expression == nil || pack.Lens.Expression.Clause == nil || pack.Lens.Expression.Clause.Side != "up" {
		t.Fatalf("%+v", pack.Lens.Expression)
	}
	got, err := sess.Run(pack.RunID)
	if err != nil {
		t.Fatal(err)
	}
	wb, _ := json.Marshal(pack.Lens)
	gb, _ := json.Marshal(got.Run.Lens)
	if string(wb) != string(gb) {
		t.Fatalf("GET lens != POST\n%s\n%s", gb, wb)
	}
	hb, _ := json.Marshal(sess.Snapshot().Runs[0])
	if bytes.Contains(hb, []byte(`"clauses"`)) || bytes.Contains(hb, []byte(`"expression"`)) {
		t.Fatalf("headline carried lens %s", hb)
	}
}

func TestTradeRowsResultMatchesProject(t *testing.T) {
	led := starbacktest.Ledger{
		RunID: "mix",
		Spec:  starbacktest.Spec{StartingEquity: 10_000, DataFromMs: 1},
		Signals: []starbacktest.Signal{
			{SignalID: "Sw", TradeID: "Tw", Trigger: starbacktest.Trigger{KnownAt: 1, Ref: starlens.StarRef{Index: 4}}},
			{SignalID: "Sl", TradeID: "Tl", Trigger: starbacktest.Trigger{KnownAt: 1, Ref: starlens.StarRef{Index: 8}}},
			{SignalID: "Sb", TradeID: "Tb", Trigger: starbacktest.Trigger{KnownAt: 1, Ref: starlens.StarRef{Index: 12}}},
			{SignalID: "Si", TradeID: "Ti", Trigger: starbacktest.Trigger{KnownAt: 1, Ref: starlens.StarRef{Index: 21}}},
			{SignalID: "Skip", SkipCode: "overlap", Trigger: starbacktest.Trigger{KnownAt: 1, Ref: starlens.StarRef{Index: 99}}},
		},
		Trades: []starbacktest.Trade{
			{TradeID: "Tw", SignalID: "Sw", Side: starbacktest.SideLong, Qty: 1, Status: starbacktest.StatusClosed,
				StopPrice: 90, TPPrice: 110, PlannedR: 10, EntryFillID: "Ew", ExitFillID: "Xw", RealizedPnl: 8, RealizedR: 0.8},
			{TradeID: "Tl", SignalID: "Sl", Side: starbacktest.SideLong, Qty: 1, Status: starbacktest.StatusClosed,
				StopPrice: 90, TPPrice: 110, PlannedR: 10, EntryFillID: "El", ExitFillID: "Xl", RealizedPnl: -5, RealizedR: -0.5},
			{TradeID: "Tb", SignalID: "Sb", Side: starbacktest.SideLong, Qty: 1, Status: starbacktest.StatusClosed,
				StopPrice: 90, TPPrice: 110, PlannedR: 10, EntryFillID: "Eb", ExitFillID: "Xb", RealizedPnl: 0, RealizedR: 0},
			{TradeID: "Ti", SignalID: "Si", Side: starbacktest.SideLong, Qty: 1, Status: starbacktest.StatusOpenIncomplete,
				StopPrice: 88, TPPrice: 112, PlannedR: 10, EntryFillID: "Ei", IncompleteReason: starbacktest.IncompleteDataEnd},
		},
		Fills: []starbacktest.Fill{
			{FillID: "Ew", TradeID: "Tw", Role: starbacktest.FillEntry, Time: 10, Price: 100, Qty: 1, Notional: 100},
			{FillID: "Xw", TradeID: "Tw", Role: starbacktest.FillExit, Time: 20, Price: 110, Qty: 1},
			{FillID: "El", TradeID: "Tl", Role: starbacktest.FillEntry, Time: 11, Price: 100, Qty: 1, Notional: 100},
			{FillID: "Xl", TradeID: "Tl", Role: starbacktest.FillExit, Time: 21, Price: 90, Qty: 1},
			{FillID: "Eb", TradeID: "Tb", Role: starbacktest.FillEntry, Time: 12, Price: 100, Qty: 1, Notional: 100},
			{FillID: "Xb", TradeID: "Tb", Role: starbacktest.FillExit, Time: 22, Price: 100, Qty: 1},
			{FillID: "Ei", TradeID: "Ti", Role: starbacktest.FillEntry, Time: 13, Price: 100, Qty: 1, Notional: 50},
		},
	}
	rep, err := starbacktest.Project(led)
	if err != nil {
		t.Fatal(err)
	}
	rows := projectTradeRows(led)
	by := map[string]TradeRow{}
	for _, r := range rows {
		by[r.TradeID] = r
	}
	if by["Tw"].Result != ResultWin || by["Tl"].Result != ResultLoss || by["Tb"].Result != ResultBreakeven {
		t.Fatalf("%+v", rows)
	}
	if by["Ti"].Result != ResultIncomplete || by["Ti"].Status != starbacktest.StatusOpenIncomplete {
		t.Fatalf("incomplete %+v", by["Ti"])
	}
	if by["Ti"].RealizedPnl.Unavailable == "" || by["Ti"].ExitTime != nil {
		t.Fatalf("incomplete invented values %+v", by["Ti"])
	}
	wins, losses, be, inc := 0, 0, 0, 0
	for _, r := range rows {
		switch r.Result {
		case ResultWin:
			wins++
		case ResultLoss:
			losses++
		case ResultBreakeven:
			be++
		case ResultIncomplete:
			inc++
		}
	}
	if wins != rep.Wins || losses != rep.Losses || be != rep.Breakeven || inc != rep.Incomplete {
		t.Fatalf("rows %d/%d/%d/%d report %d/%d/%d/%d", wins, losses, be, inc, rep.Wins, rep.Losses, rep.Breakeven, rep.Incomplete)
	}
	if by["Tw"].StopPrice != 90 || by["Tw"].TPPrice != 110 || by["Ti"].StopPrice != 88 || by["Ti"].TPPrice != 112 {
		t.Fatalf("stop/tp %+v %+v", by["Tw"], by["Ti"])
	}
	if by["Tw"].EntryNotional != 100 || by["Ti"].EntryNotional != 50 {
		t.Fatalf("entry notional %+v %+v", by["Tw"], by["Ti"])
	}
	if by["Tw"].StarRef.Index != 4 || by["Ti"].StarRef.Index != 21 {
		t.Fatalf("starRef %+v %+v", by["Tw"].StarRef, by["Ti"].StarRef)
	}
	if _, ok := by["Skip"]; ok {
		t.Fatalf("skipped signal must not become a trade row")
	}
	if len(rows) != 4 {
		t.Fatalf("walk membership %d", len(rows))
	}
}

func TestPackReturnSeriesAlignsWithEquity(t *testing.T) {
	start := 10_000.0
	eq := []starbacktest.EquityPoint{
		{Time: 1, Equity: start},
		{Time: 2, TradeID: "T1", ExitFillID: "X1", PnL: 250, Equity: 10_250},
		{Time: 3, TradeID: "T2", ExitFillID: "X2", PnL: -250, Equity: 10_000},
	}
	got, err := packReturnSeries(start, eq)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != len(eq) {
		t.Fatalf("len %d", len(got))
	}
	for i := range eq {
		if got[i].Time != eq[i].Time || got[i].TradeID != eq[i].TradeID || got[i].ExitFillID != eq[i].ExitFillID {
			t.Fatalf("%d %+v vs %+v", i, got[i], eq[i])
		}
		want := (eq[i].Equity - start) / start * 100
		if got[i].Percent != want {
			t.Fatalf("%d percent %v want %v", i, got[i].Percent, want)
		}
	}
	if got[0].Percent != 0 || got[2].Percent != 0 {
		t.Fatalf("defined zeros %+v", got)
	}
	other, err := packReturnSeries(20_000, eq)
	if err != nil {
		t.Fatal(err)
	}
	if other[1].Percent == got[1].Percent {
		t.Fatal("must use that run starting equity")
	}
}

func TestExecuteBacktest_ReturnSeriesOnPack(t *testing.T) {
	req, k15, tip := coveredRequest(t)
	req.StartingEquity = 12_500
	led := closedLedger("T1", req.PeriodFromMs, req.PeriodFromMs+900000, 125)
	led.Trades[0].StopPrice = 90
	led.Trades[0].TPPrice = 110
	sess := &Session{}
	deps := pipeDeps(k15, tip, []starlens.StarRef{{DecisionAt: req.PeriodFromMs}}, func(starbacktest.Spec, []starlens.StarRef, []exchange.Kline, starbacktest.Minutes) (starbacktest.Ledger, error) {
		return led, nil
	})
	pack, err := Execute(req, sess, deps)
	if err != nil {
		t.Fatal(err)
	}
	if len(pack.EquityReturnPercent) != len(pack.Report.Equity) {
		t.Fatalf("align %d %d", len(pack.EquityReturnPercent), len(pack.Report.Equity))
	}
	for i, p := range pack.Report.Equity {
		rp := pack.EquityReturnPercent[i]
		if rp.Time != p.Time || rp.TradeID != p.TradeID {
			t.Fatalf("%d %+v vs %+v", i, rp, p)
		}
		want := (p.Equity - pack.Report.StartingEquity) / pack.Report.StartingEquity * 100
		if rp.Percent != want {
			t.Fatalf("percent %v want %v", rp.Percent, want)
		}
	}
	if pack.Trades[0].StopPrice != 90 || pack.Trades[0].TPPrice != 110 || pack.Trades[0].Result != ResultWin {
		t.Fatalf("%+v", pack.Trades[0])
	}
}

func TestExecuteBacktest_TradeRowsMatchLedger(t *testing.T) {
	req, k15, tip := coveredRequest(t)
	led := closedLedger("T1", req.PeriodFromMs, req.PeriodFromMs+900000, 7.5)
	sess := &Session{}
	deps := pipeDeps(k15, tip, []starlens.StarRef{{DecisionAt: req.PeriodFromMs}}, func(starbacktest.Spec, []starlens.StarRef, []exchange.Kline, starbacktest.Minutes) (starbacktest.Ledger, error) {
		return led, nil
	})
	pack, err := Execute(req, sess, deps)
	if err != nil {
		t.Fatal(err)
	}
	if len(pack.Trades) != 1 {
		t.Fatal(pack.Trades)
	}
	row := pack.Trades[0]
	if row.TradeID != "T1" || row.Status != starbacktest.StatusClosed {
		t.Fatalf("%+v", row)
	}
	if row.RealizedPnl.Value == nil || *row.RealizedPnl.Value != 7.5 {
		t.Fatalf("pnl %+v", row.RealizedPnl)
	}
	if row.ExitPrice == nil || *row.ExitPrice != 110 {
		t.Fatalf("exit %+v", row)
	}
	if row.EntryNotional != 100 {
		t.Fatalf("entry notional from qty*price got %v", row.EntryNotional)
	}
}

func coveredRequest(t *testing.T) (Request, []exchange.Kline, int64) {
	t.Helper()
	start := int64(1_700_000_000_000)
	start, err := data.CurrentBarOpen(start, starbacktest.Interval15m)
	if err != nil {
		t.Fatal(err)
	}
	warm := backtestWarmupBars()
	periodFrom := start + int64(warm)*900000
	periodTo, err := data.NextBarOpen(periodFrom, starbacktest.Interval15m)
	if err != nil {
		t.Fatal(err)
	}
	n := warm + 8
	k15 := make([]exchange.Kline, n)
	for i := 0; i < n; i++ {
		o := start + int64(i)*900000
		k15[i] = exchange.Kline{OpenTime: o, CloseTime: o + 899999, Open: 100, High: 101, Low: 99, Close: 100, Volume: 1}
	}
	tip := k15[len(k15)-1].OpenTime
	req := Request{
		Symbol: "BTCUSDT", Market: starbacktest.MarketUSDMfutures, ExecutionInterval: starbacktest.Interval15m,
		TargetR: 1, SizingMode: starbacktest.SizingFixedQty, Qty: 1, StartingEquity: 10_000,
		ConcurrentMode: starbacktest.ConcurrentIgnore,
		PeriodFromMs:   periodFrom, PeriodToMs: periodTo,
	}
	return req, k15, tip
}

func pipeDeps(k15 []exchange.Kline, tip int64, pass []starlens.StarRef, run func(starbacktest.Spec, []starlens.StarRef, []exchange.Kline, starbacktest.Minutes) (starbacktest.Ledger, error)) Deps {
	return Deps{
		Evaluate: func(Request) ([]starlens.StarRef, starlens.Population, error) {
			return append([]starlens.StarRef(nil), pass...), starlens.Population{ID: "all"}, nil
		},
		ArchiveTip: func(string, string) (int64, error) { return tip, nil },
		Load: func(_ string, _ string, from, to int64) ([]exchange.Kline, error) {
			var out []exchange.Kline
			for _, k := range k15 {
				if k.OpenTime >= from && k.OpenTime <= to {
					out = append(out, k)
				}
			}
			return out, nil
		},
		Run: run,
	}
}

func okRun(spec starbacktest.Spec, _ []starlens.StarRef, _ []exchange.Kline, _ starbacktest.Minutes) (starbacktest.Ledger, error) {
	return starbacktest.Ledger{RunID: "r1", Spec: spec}, nil
}

func closedLedger(id string, entryAt, exitAt int64, pnl float64) starbacktest.Ledger {
	r := pnl
	return starbacktest.Ledger{
		RunID: "led",
		Signals: []starbacktest.Signal{{
			SignalID: "S1", RunID: "led", TradeID: id,
			Trigger: starbacktest.Trigger{KnownAt: entryAt - 1},
		}},
		Trades: []starbacktest.Trade{{
			TradeID: id, RunID: "led", SignalID: "S1", Side: starbacktest.SideLong,
			Qty: 1, Status: starbacktest.StatusClosed, PlannedR: 1, TargetR: 1,
			EntryFillID: "Fe", ExitFillID: "Fx", ExitReason: starbacktest.ExitTarget,
			RealizedPnl: pnl, RealizedR: r,
		}},
		Fills: []starbacktest.Fill{
			{FillID: "Fe", TradeID: id, Role: starbacktest.FillEntry, Time: entryAt, Price: 100, Qty: 1},
			{FillID: "Fx", TradeID: id, Role: starbacktest.FillExit, Time: exitAt, Price: 110, Qty: 1},
		},
	}
}
