package backtest

import (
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
