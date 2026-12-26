package starbacktest

import (
	"math"
	"testing"
)

func TestProject_EmptyClosedUnavailableRatios(t *testing.T) {
	led := Ledger{
		RunID: "r",
		Spec:  Spec{StartingEquity: 10_000, DataFromMs: 100},
	}
	rep, err := Project(led)
	if err != nil {
		t.Fatal(err)
	}
	if rep.Closed != 0 || rep.Wins != 0 || rep.Losses != 0 || rep.Breakeven != 0 {
		t.Fatalf("counts %+v", rep)
	}
	if rep.NetRealizedPnl != 0 || rep.GrossProfit != 0 || rep.GrossLoss != 0 {
		t.Fatalf("sums %+v", rep)
	}
	if rep.WinRate.Unavailable != UnavailableEmptyClosed || rep.Expectancy.Unavailable != UnavailableEmptyClosed {
		t.Fatalf("win/exp %+v %+v", rep.WinRate, rep.Expectancy)
	}
	if rep.AverageTrade.Unavailable != UnavailableEmptyClosed || rep.AverageRealizedR.Unavailable != UnavailableEmptyClosed {
		t.Fatalf("avg %+v", rep)
	}
	if rep.ProfitFactor.Unavailable != UnavailableZeroGrossLoss {
		t.Fatalf("pf %+v", rep.ProfitFactor)
	}
	if rep.AverageWin.Unavailable != UnavailableEmptyWins || rep.AverageLoss.Unavailable != UnavailableEmptyLosses {
		t.Fatalf("w/l avg")
	}
	if len(rep.Equity) != 1 || rep.Equity[0].Equity != 10_000 || rep.Equity[0].Time != 100 || rep.Equity[0].TradeID != "" {
		t.Fatalf("equity0 %+v", rep.Equity)
	}
	if rep.EndingEquity != 10_000 || rep.TotalReturnPercent != 0 || rep.MaxDrawdownCash != 0 {
		t.Fatalf("end %+v", rep)
	}
}

func TestProject_HappyPathReconciles(t *testing.T) {
	led := sampleLedger()
	rep, err := Project(led)
	if err != nil {
		t.Fatal(err)
	}
	if rep.Closed != 3 || rep.Incomplete != 1 || rep.Wins != 1 || rep.Losses != 1 || rep.Breakeven != 1 {
		t.Fatalf("class %+v", rep)
	}
	if rep.Wins+rep.Losses+rep.Breakeven != rep.Closed {
		t.Fatal("count identity")
	}
	if len(rep.IncompleteTradeIDs) != 1 || rep.IncompleteTradeIDs[0] != "Tinc" {
		t.Fatalf("inc %v", rep.IncompleteTradeIDs)
	}
	wantNet := 200.0 + (-50.0) + 0.0
	if rep.NetRealizedPnl != wantNet || rep.GrossProfit != 200 || rep.GrossLoss != 50 {
		t.Fatalf("pnl %+v", rep)
	}
	if rep.ProfitFactor.Unavailable != "" || mustVal(t, rep.ProfitFactor) != 200.0/50.0 {
		t.Fatalf("pf %+v", rep.ProfitFactor)
	}
	if mustVal(t, rep.WinRate) != 1.0/3.0 || mustVal(t, rep.AverageWin) != 200 || mustVal(t, rep.AverageLoss) != -50 {
		t.Fatalf("rates %+v", rep)
	}
	wantAvg := wantNet / 3
	if mustVal(t, rep.AverageTrade) != wantAvg || mustVal(t, rep.Expectancy) != wantAvg {
		t.Fatalf("exp %v %v", rep.AverageTrade, rep.Expectancy)
	}
	wantR := (1.0 + (-0.25) + 0.0) / 3
	if math.Abs(mustVal(t, rep.AverageRealizedR)-wantR) > 1e-15 {
		t.Fatalf("R %v want %v", mustVal(t, rep.AverageRealizedR), wantR)
	}
	if len(rep.Equity) != 4 {
		t.Fatalf("eq len %d", len(rep.Equity))
	}
	if rep.Equity[0].Equity != 1000 || rep.Equity[1].PnL != 200 || rep.Equity[1].Equity != 1200 {
		t.Fatalf("walk0 %+v", rep.Equity)
	}
	if rep.Equity[2].PnL != -50 || rep.Equity[2].Equity != 1150 || rep.Equity[3].PnL != 0 || rep.Equity[3].Equity != 1150 {
		t.Fatalf("walk %+v", rep.Equity)
	}
	if rep.EndingEquity != 1150 || rep.EndingEquity != 1000+wantNet {
		t.Fatal("ending")
	}
	if rep.TotalReturnPercent != 15 {
		t.Fatalf("ret %v", rep.TotalReturnPercent)
	}
	for i := 1; i < len(rep.Equity); i++ {
		if rep.Equity[i].TradeID == "" || rep.Equity[i].ExitFillID == "" {
			t.Fatalf("unref %+v", rep.Equity[i])
		}
	}
	// peak 1200 after first close; trough after -50 at 1150 → dd cash 50
	if rep.MaxDrawdownCash != 50 {
		t.Fatalf("maxdd %v", rep.MaxDrawdownCash)
	}
	if rep.TroughTradeID != "Tloss" || rep.PeakTradeID != "Twin" {
		t.Fatalf("peak/trough %s %s", rep.PeakTradeID, rep.TroughTradeID)
	}
	if math.Abs(mustVal(t, rep.MaxDrawdownFraction)-50.0/1200.0) > 1e-15 {
		t.Fatalf("ddf %v", rep.MaxDrawdownFraction)
	}
	for i, d := range rep.Drawdown {
		peak := d.Peak
		cash := peak - rep.Equity[i].Equity
		if d.DrawdownCash != cash {
			t.Fatalf("dd[%d] %v want %v", i, d.DrawdownCash, cash)
		}
	}
}

func TestProject_ExitTimeThenLexicalTie(t *testing.T) {
	led := Ledger{
		Spec: Spec{StartingEquity: 100},
		Trades: []Trade{
			closedTrade("T2", 10, "e2", "x2"),
			closedTrade("T10", 1, "e10", "x10"),
			closedTrade("Tlate", 5, "el", "xl"),
		},
		Fills: []Fill{
			entry("e2", "T2", 50), exit("x2", "T2", 200),
			entry("e10", "T10", 40), exit("x10", "T10", 200),
			entry("el", "Tlate", 10), exit("xl", "Tlate", 100),
		},
	}
	rep, err := Project(led)
	if err != nil {
		t.Fatal(err)
	}
	if got := []string{rep.Equity[1].TradeID, rep.Equity[2].TradeID, rep.Equity[3].TradeID}; got[0] != "Tlate" || got[1] != "T10" || got[2] != "T2" {
		t.Fatalf("order %v (want Tlate then T10 then T2)", got)
	}
}

func TestProject_AllWinsProfitFactorUnavailable(t *testing.T) {
	led := Ledger{
		Spec:   Spec{StartingEquity: 500},
		Trades: []Trade{closedTrade("T1", 10, "e", "x")},
		Fills:  []Fill{entry("e", "T1", 1), exit("x", "T1", 2)},
	}
	rep, err := Project(led)
	if err != nil {
		t.Fatal(err)
	}
	if rep.GrossLoss != 0 || rep.ProfitFactor.Unavailable != UnavailableZeroGrossLoss {
		t.Fatalf("pf %+v gl %v", rep.ProfitFactor, rep.GrossLoss)
	}
	if rep.AverageLoss.Unavailable != UnavailableEmptyLosses {
		t.Fatalf("avg loss %+v", rep.AverageLoss)
	}
}

func TestProject_IncompleteExcludedFromRealized(t *testing.T) {
	led := sampleLedger()
	base, err := Project(led)
	if err != nil {
		t.Fatal(err)
	}
	led.Trades = led.Trades[:3] // drop incomplete
	led.Fills = led.Fills[:6]
	cut, err := Project(led)
	if err != nil {
		t.Fatal(err)
	}
	if cut.NetRealizedPnl != base.NetRealizedPnl || cut.Closed != base.Closed || cut.EndingEquity != base.EndingEquity {
		t.Fatal("incomplete changed realized")
	}
	if cut.Incomplete != 0 || base.Incomplete != 1 {
		t.Fatalf("inc %d %d", cut.Incomplete, base.Incomplete)
	}
	if len(cut.Equity) != len(base.Equity) {
		t.Fatal("equity grew from incomplete")
	}
}

func TestProject_RejectsStartingEquity(t *testing.T) {
	for _, eq := range []float64{0, -1, math.NaN(), math.Inf(1)} {
		_, err := Project(Ledger{Spec: Spec{StartingEquity: eq}})
		if !isReject(err, ReasonMissingStartingEquity) {
			t.Fatalf("eq %v err %v", eq, err)
		}
	}
}

func TestProject_RejectsBrokenLedgers(t *testing.T) {
	ok := sampleLedger()
	t.Run("missing_exit", func(t *testing.T) {
		led := ok
		led.Trades = append([]Trade{}, ok.Trades...)
		led.Trades[0].ExitFillID = ""
		if _, err := Project(led); !isReject(err, ReasonInvalidClosedTrade) {
			t.Fatalf("%v", err)
		}
	})
	t.Run("missing_fill_id", func(t *testing.T) {
		led := ok
		led.Trades = append([]Trade{}, ok.Trades...)
		led.Trades[0].ExitFillID = "nope"
		if _, err := Project(led); !isReject(err, ReasonInvalidClosedTrade) {
			t.Fatalf("%v", err)
		}
	})
	t.Run("wrong_role", func(t *testing.T) {
		led := copyLedger(ok)
		for i := range led.Fills {
			if led.Fills[i].FillID == "xw" {
				led.Fills[i].Role = FillEntry
			}
		}
		if _, err := Project(led); !isReject(err, ReasonInconsistentFills) {
			t.Fatalf("%v", err)
		}
	})
	t.Run("wrong_tradeId_on_fill", func(t *testing.T) {
		led := copyLedger(ok)
		for i := range led.Fills {
			if led.Fills[i].FillID == "xw" {
				led.Fills[i].TradeID = "other"
			}
		}
		if _, err := Project(led); !isReject(err, ReasonInconsistentFills) {
			t.Fatalf("%v", err)
		}
	})
	t.Run("extra_fill", func(t *testing.T) {
		led := copyLedger(ok)
		led.Fills = append(led.Fills, Fill{FillID: "extra", TradeID: "Twin", Role: FillExit, Time: 9})
		if _, err := Project(led); !isReject(err, ReasonInvalidClosedTrade) {
			t.Fatalf("%v", err)
		}
	})
	t.Run("incomplete_with_exit", func(t *testing.T) {
		led := copyLedger(ok)
		led.Trades[3].ExitFillID = "xw"
		if _, err := Project(led); !isReject(err, ReasonInvalidIncomplete) {
			t.Fatalf("%v", err)
		}
	})
	t.Run("incomplete_pnl", func(t *testing.T) {
		led := copyLedger(ok)
		led.Trades[3].RealizedPnl = 1
		if _, err := Project(led); !isReject(err, ReasonInvalidIncomplete) {
			t.Fatalf("%v", err)
		}
	})
	t.Run("unknown_status", func(t *testing.T) {
		led := copyLedger(ok)
		led.Trades[0].Status = "open"
		if _, err := Project(led); !isReject(err, ReasonUnknownTradeStatus) {
			t.Fatalf("%v", err)
		}
	})
}

func sampleLedger() Ledger {
	return Ledger{
		RunID: "hand",
		Spec:  Spec{StartingEquity: 1000, DataFromMs: 1},
		Trades: []Trade{
			closedTrade("Twin", 200, "ew", "xw"),
			closedTrade("Tloss", -50, "el", "xl"),
			closedTrade("Tbe", 0, "eb", "xb"),
			{
				TradeID: "Tinc", Status: StatusOpenIncomplete, Qty: 1, PlannedR: 1,
				EntryFillID: "ei",
			},
		},
		Fills: []Fill{
			entry("ew", "Twin", 10), exit("xw", "Twin", 30),
			entry("el", "Tloss", 10), exit("xl", "Tloss", 40),
			entry("eb", "Tbe", 10), exit("xb", "Tbe", 50),
			entry("ei", "Tinc", 20),
		},
	}
}

func closedTrade(id string, pnl float64, en, ex string) Trade {
	r := 0.0
	if pnl > 0 {
		r = 1
	}
	if pnl < 0 {
		r = -0.25
	}
	return Trade{
		TradeID: id, Status: StatusClosed, Qty: 1, PlannedR: 2,
		EntryFillID: en, ExitFillID: ex, RealizedPnl: pnl, RealizedR: r,
	}
}

func entry(id, trade string, tm int64) Fill {
	return Fill{FillID: id, TradeID: trade, Role: FillEntry, Time: tm, Price: 1, Qty: 1}
}

func exit(id, trade string, tm int64) Fill {
	return Fill{FillID: id, TradeID: trade, Role: FillExit, Time: tm, Price: 1, Qty: 1}
}

func mustVal(t *testing.T, o Optional) float64 {
	t.Helper()
	if o.Unavailable != "" || o.Value == nil {
		t.Fatalf("unavailable %+v", o)
	}
	return *o.Value
}

func isReject(err error, code string) bool {
	r, ok := err.(Reject)
	return ok && r.Code == code
}

func copyLedger(l Ledger) Ledger {
	out := l
	out.Trades = append([]Trade{}, l.Trades...)
	out.Fills = append([]Fill{}, l.Fills...)
	return out
}
