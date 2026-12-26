package starbacktest

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"
)

func TestProject_OneRealStarLedger(t *testing.T) {
	led, _, _ := runOneRealStar(t)
	if len(led.Trades) == 0 {
		t.Skip("archive star skipped; no ledger trade")
	}
	// Execution fixedQty does not require starting equity. Analytics input does.
	// Do not change Run; stamp a valid start on a copy of the completed ledger spec.
	const start = 10_000.0
	led.Spec.StartingEquity = start

	rep, err := Project(led)
	if err != nil {
		t.Fatal(err)
	}

	closed, incomplete := 0, 0
	var closedTr *Trade
	for i := range led.Trades {
		switch led.Trades[i].Status {
		case StatusClosed:
			closed++
			closedTr = &led.Trades[i]
		case StatusOpenIncomplete:
			incomplete++
		default:
			t.Fatalf("status %s", led.Trades[i].Status)
		}
	}
	if rep.Closed != closed || rep.Incomplete != incomplete {
		t.Fatalf("counts closed %d/%d incomplete %d/%d", rep.Closed, closed, rep.Incomplete, incomplete)
	}

	if closedTr == nil {
		if rep.NetRealizedPnl != 0 || len(rep.Equity) != 1 || rep.Equity[0].Equity != start {
			t.Fatalf("incomplete-only %+v", rep)
		}
		if rep.AverageRealizedR.Unavailable == "" {
			t.Fatal("empty closed must not define average R")
		}
		t.Logf("open_incomplete only; analytics empty-closed")
		assertReportJSON(t, rep)
		return
	}
	if closed != 1 {
		t.Fatalf("want one closed trade, got %d", closed)
	}

	tr := *closedTr
	if rep.NetRealizedPnl != tr.RealizedPnl {
		t.Fatalf("net %v ledger %v", rep.NetRealizedPnl, tr.RealizedPnl)
	}
	if mustVal(t, rep.AverageRealizedR) != tr.RealizedR {
		t.Fatalf("R %v ledger %v", mustVal(t, rep.AverageRealizedR), tr.RealizedR)
	}
	entryF, exitF := fillByID(t, led, tr.EntryFillID), fillByID(t, led, tr.ExitFillID)
	fees := entryF.FeeCash + exitF.FeeCash
	if fees <= 0 {
		t.Fatal("expected fees on the real fills")
	}
	move := (exitF.Price - entryF.Price) * tr.Qty
	if tr.Side == SideShort {
		move = (entryF.Price - exitF.Price) * tr.Qty
	}
	if tr.RealizedPnl != move-fees {
		t.Fatalf("ledger pnl %v want move-fees %v", tr.RealizedPnl, move-fees)
	}
	if tr.RealizedPnl == move {
		t.Fatal("fees not in stored realizedPnl")
	}

	if len(rep.Equity) != 2 {
		t.Fatalf("equity points %d", len(rep.Equity))
	}
	if rep.Equity[0].Equity != start || rep.Equity[0].TradeID != "" {
		t.Fatalf("start %+v", rep.Equity[0])
	}
	if rep.Equity[1].PnL != tr.RealizedPnl || rep.Equity[1].Equity != start+tr.RealizedPnl {
		t.Fatalf("step %+v pnl %v", rep.Equity[1], tr.RealizedPnl)
	}
	if rep.Equity[1].TradeID != tr.TradeID || rep.Equity[1].ExitFillID != tr.ExitFillID {
		t.Fatalf("refs %+v trade %s exit %s", rep.Equity[1], tr.TradeID, tr.ExitFillID)
	}
	if rep.EndingEquity != start+tr.RealizedPnl {
		t.Fatalf("end %v", rep.EndingEquity)
	}
	wantRet := (rep.EndingEquity - start) / start * 100
	if rep.TotalReturnPercent != wantRet {
		t.Fatalf("return %v want %v", rep.TotalReturnPercent, wantRet)
	}

	peak := rep.Equity[0].Equity
	maxCash := 0.0
	for i, p := range rep.Equity {
		if p.Equity > peak {
			peak = p.Equity
		}
		cash := peak - p.Equity
		if rep.Drawdown[i].DrawdownCash != cash {
			t.Fatalf("dd[%d] %v want %v", i, rep.Drawdown[i].DrawdownCash, cash)
		}
		if cash > maxCash {
			maxCash = cash
		}
	}
	if rep.MaxDrawdownCash != maxCash {
		t.Fatalf("maxdd %v want %v", rep.MaxDrawdownCash, maxCash)
	}
	t.Logf("projected closed pnl=%g R=%g end=%g maxdd=%g", tr.RealizedPnl, tr.RealizedR, rep.EndingEquity, rep.MaxDrawdownCash)
	assertReportJSON(t, rep)
}

func TestOptional_JSONDefinedZeroVsUnavailable(t *testing.T) {
	zero := defined(0)
	raw, err := json.Marshal(zero)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Contains(raw, []byte(`"value":0`)) {
		t.Fatalf("defined zero missing value: %s", raw)
	}
	if bytes.Contains(raw, []byte(`unavailable`)) {
		t.Fatalf("defined zero has unavailable: %s", raw)
	}
	miss := unavailable(UnavailableEmptyClosed)
	raw, err = json.Marshal(miss)
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(raw, []byte(`"value"`)) {
		t.Fatalf("unavailable still has value: %s", raw)
	}
	if !bytes.Contains(raw, []byte(UnavailableEmptyClosed)) {
		t.Fatalf("reason missing: %s", raw)
	}
}

func fillByID(t *testing.T, led Ledger, id string) Fill {
	t.Helper()
	for _, f := range led.Fills {
		if f.FillID == id {
			return f
		}
	}
	t.Fatalf("fill %s", id)
	return Fill{}
}

func assertReportJSON(t *testing.T, rep Report) {
	t.Helper()
	raw, err := json.Marshal(rep)
	if err != nil {
		t.Fatal(err)
	}
	s := string(raw)
	if strings.Contains(s, "NaN") || strings.Contains(s, "Inf") {
		t.Fatalf("NaN/Inf in JSON %s", s)
	}
	if len(rep.Equity) != len(rep.Drawdown) {
		t.Fatal("equity/drawdown length")
	}
	for i := range rep.Equity {
		if rep.Equity[i].Time != rep.Drawdown[i].Time {
			t.Fatalf("time mismatch %d", i)
		}
	}
}
