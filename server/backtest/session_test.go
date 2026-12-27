package backtest

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"trading_bot/forecast/starlens"
	"trading_bot/starbacktest"
)

func TestInspectRun_ClosedMatchesEngineInspect(t *testing.T) {
	sess := &Session{}
	led := sampleClosed("rA", "T1")
	mustCommit(t, sess, led)
	got, err := InspectRun(sess, "rA", "T1")
	if err != nil {
		t.Fatal(err)
	}
	want, err := starbacktest.Inspect(led, "T1")
	if err != nil {
		t.Fatal(err)
	}
	if got.RunID != "rA" || got.TradeID != "T1" {
		t.Fatalf("%+v", got)
	}
	jb, _ := json.Marshal(got.View)
	wb, _ := json.Marshal(want)
	if string(jb) != string(wb) {
		t.Fatalf("view mismatch\n%s\n%s", jb, wb)
	}
}

func TestInspectRun_IncompleteSemantics(t *testing.T) {
	sess := &Session{}
	led := sampleIncomplete("rB", "T1")
	mustCommit(t, sess, led)
	got, err := InspectRun(sess, "rB", "T1")
	if err != nil {
		t.Fatal(err)
	}
	if got.View.Status != starbacktest.StatusOpenIncomplete || got.View.Exit != nil {
		t.Fatalf("%+v", got.View)
	}
	if got.View.RealizedPnl.Unavailable != starbacktest.InspectNotClosed || got.View.RealizedR.Unavailable != starbacktest.InspectNotClosed {
		t.Fatalf("realized %+v %+v", got.View.RealizedPnl, got.View.RealizedR)
	}
	if got.View.IncompleteReason != starbacktest.IncompleteDataEnd {
		t.Fatalf("reason %s", got.View.IncompleteReason)
	}
}

func TestInspectRun_MissingRunAndTrade(t *testing.T) {
	sess := &Session{}
	mustCommit(t, sess, sampleClosed("rA", "T1"))
	if _, err := InspectRun(sess, "nope", "T1"); !isCode(err, "missing_run") {
		t.Fatalf("%v", err)
	}
	if Status(Error{Code: "missing_run"}) != 404 {
		t.Fatal("missing run status")
	}
	if _, err := InspectRun(sess, "rA", "nope"); !isCode(err, starbacktest.InspectMissingTrade) {
		t.Fatalf("%v", err)
	}
	if Status(Error{Code: starbacktest.InspectMissingTrade}) != 404 {
		t.Fatal("missing trade status")
	}
}

func TestInspectRun_NoCrossResolve(t *testing.T) {
	sess := &Session{}
	a := sampleClosed("rA", "T1")
	b := sampleClosed("rB", "T1")
	b.Trades[0].RealizedPnl = 99
	b.Trades[0].RealizedR = 9.9
	mustCommit(t, sess, a)
	mustCommit(t, sess, b)
	ga, err := InspectRun(sess, "rA", "T1")
	if err != nil {
		t.Fatal(err)
	}
	gb, err := InspectRun(sess, "rB", "T1")
	if err != nil {
		t.Fatal(err)
	}
	if mustVal(t, ga.View.RealizedPnl) != 8 || mustVal(t, gb.View.RealizedPnl) != 99 {
		t.Fatalf("cross %v %v", ga.View.RealizedPnl, gb.View.RealizedPnl)
	}
	if ga.View.RunID != "rA" || gb.View.RunID != "rB" {
		t.Fatalf("run %s %s", ga.View.RunID, gb.View.RunID)
	}
}

func TestPinLifecycle(t *testing.T) {
	sess := &Session{}
	ids := []string{"a", "b", "c", "d", "e"}
	for _, id := range ids {
		mustCommit(t, sess, sampleClosed(id, "T1"))
	}
	for _, id := range ids[:4] {
		rep, err := sess.Pin(id)
		if err != nil || !rep.Pinned {
			t.Fatalf("%s %v %+v", id, err, rep)
		}
	}
	again, err := sess.Pin("a")
	if err != nil || !again.Pinned || again.Session.PinCount != 4 {
		t.Fatalf("idempotent %v %+v", err, again)
	}
	if _, err := sess.Pin("e"); !isCode(err, "pin_full") {
		t.Fatalf("fifth %v", err)
	}
	if sess.PinCount() != 4 {
		t.Fatalf("fifth mutated %d", sess.PinCount())
	}
	un, err := sess.Unpin("b")
	if err != nil || un.Pinned || un.Session.PinCount != 3 {
		t.Fatalf("unpin %+v %v", un, err)
	}
	if _, err := sess.Run("b"); err != nil {
		t.Fatal("unpin deleted run")
	}
	led, err := sess.Ledger("b")
	if err != nil || led.RunID != "b" {
		t.Fatalf("ledger %v", err)
	}
	againUn, err := sess.Unpin("b")
	if err != nil || againUn.Pinned || againUn.Session.PinCount != 3 {
		t.Fatalf("repeat unpin %+v %v", againUn, err)
	}
	if sess.Len() != 5 {
		t.Fatalf("unpin must not free ledger %d", sess.Len())
	}
}

func TestSessionCapFailClosed(t *testing.T) {
	sess := &Session{}
	for i := 0; i < SessionCap; i++ {
		id := string(rune('A' + i))
		mustCommit(t, sess, sampleClosed(id, "T1"))
	}
	snap := sess.Snapshot()
	if _, err := sess.commit(sampleClosed("Z", "T1"), Pack{RunID: "Z"}); !isCode(err, "session_full") {
		t.Fatalf("%v", err)
	}
	if sess.Len() != SessionCap {
		t.Fatalf("len %d", sess.Len())
	}
	after := sess.Snapshot()
	if after.RunCount != snap.RunCount {
		t.Fatal("ninth mutated")
	}
	if _, err := sess.Run("A"); err != nil {
		t.Fatal("evicted")
	}
	if _, err := sess.Run("Z"); !isCode(err, "missing_run") {
		t.Fatal("ninth stored")
	}
}

func TestSnapshotMatchesStore(t *testing.T) {
	sess := &Session{}
	mustCommit(t, sess, sampleClosed("r1", "T1"))
	mustCommit(t, sess, sampleClosed("r2", "T1"))
	if _, err := sess.Pin("r2"); err != nil {
		t.Fatal(err)
	}
	s := sess.Snapshot()
	if !s.SessionOnly || s.RunCapacity != 8 || s.PinCapacity != 4 {
		t.Fatalf("%+v", s)
	}
	if s.RunCount != 2 || s.PinCount != 1 || len(s.PinnedRunIDs) != 1 || s.PinnedRunIDs[0] != "r2" {
		t.Fatalf("%+v", s)
	}
	if len(s.Runs) != 2 || s.Runs[0].RunID != "r1" || s.Runs[1].Pinned != true {
		t.Fatalf("%+v", s.Runs)
	}
	if s.Runs[1].Report.Closed != 1 {
		t.Fatalf("headline %+v", s.Runs[1].Report)
	}
}

func TestConcurrentSession(t *testing.T) {
	sess := &Session{}
	mustCommit(t, sess, sampleClosed("r1", "T1"))
	mustCommit(t, sess, sampleClosed("r2", "T1"))
	var wg sync.WaitGroup
	for i := 0; i < 40; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, _ = sess.Pin("r1")
			_, _ = InspectRun(sess, "r1", "T1")
			_ = sess.Snapshot()
			_, _ = sess.Unpin("r1")
			_, _ = sess.Pin("r2")
			_, _ = sess.Unpin("r2")
		}()
	}
	wg.Wait()
	if sess.Len() != 2 {
		t.Fatalf("len %d", sess.Len())
	}
	if c := sess.PinCount(); c > PinCap {
		t.Fatalf("pins %d", c)
	}
}

func TestPackGetEqualsCommittedJSON(t *testing.T) {
	sess := &Session{}
	led := sampleClosed("rPack", "T1")
	zero := 0.0
	exitT := int64(50)
	exitP := 110.0
	posted := Pack{
		RunID: "rPack", Spec: led.Spec,
		PeriodFromMs: 10, PeriodToMs: 100, PeriodPreset: "3month",
		WarmupFromMs: 1, WarmupBars: 16, ExecutionFromMs: 1, ExecutionToMs: 90,
		MembersBeforePeriod: 4, MembersAfterPeriod: 1, ParentID: "all",
		Report: starbacktest.Report{
			RunID: "rPack", StartingEquity: 10_000, EndingEquity: 10_008, TotalReturnPercent: 0.08,
			Closed: 1, Incomplete: 0, Wins: 1, NetRealizedPnl: 8,
			WinRate: starbacktest.Optional{Value: &[]float64{1}[0]},
			ProfitFactor: starbacktest.Optional{Unavailable: starbacktest.UnavailableZeroGrossLoss},
			Expectancy:   starbacktest.Optional{Value: &[]float64{8}[0]},
			Equity: []starbacktest.EquityPoint{{Time: 50, TradeID: "T1", ExitFillID: "Fx", PnL: 8, Equity: 10008}},
			Drawdown: []starbacktest.DrawdownPoint{{Time: 50, Peak: 10008, Equity: 10008, DrawdownCash: 0,
				DrawdownFraction: starbacktest.Optional{Value: &zero}}},
			MaxDrawdownCash: 0, MaxDrawdownFraction: starbacktest.Optional{Value: &zero},
		},
		Lens: LensSnapshot{Source: "all", Clauses: []starlens.Clause{starlens.Side("up")}},
		EquityReturnPercent: []ReturnPoint{{Time: 50, TradeID: "T1", ExitFillID: "Fx", Percent: 0.08}},
		Trades: []TradeRow{{
			TradeID: "T1", SignalID: "S1", Side: starbacktest.SideLong, Status: starbacktest.StatusClosed,
			KnownAt: 20, EntryTime: 30, EntryPrice: 100, StopPrice: 90, TPPrice: 110, Result: ResultWin,
			ExitTime: &exitT, ExitPrice: &exitP,
			RealizedPnl: starbacktest.Optional{Value: &[]float64{8}[0]},
			RealizedR:   starbacktest.Optional{Value: &[]float64{0.8}[0]},
			ExitReason:  starbacktest.ExitTarget,
		}},
	}
	committed, err := sess.commit(led, posted)
	if err != nil {
		t.Fatal(err)
	}
	reply, err := sess.Run("rPack")
	if err != nil {
		t.Fatal(err)
	}
	want, err := json.Marshal(committed)
	if err != nil {
		t.Fatal(err)
	}
	got, err := json.Marshal(reply.Run)
	if err != nil {
		t.Fatal(err)
	}
	if string(want) != string(got) {
		t.Fatalf("GET run pack != committed POST pack\n%s\n%s", want, got)
	}
	var round Pack
	if err := json.Unmarshal(got, &round); err != nil {
		t.Fatal(err)
	}
	again, _ := json.Marshal(round)
	if string(again) != string(got) {
		t.Fatalf("pack JSON round-trip lost fields\n%s\n%s", got, again)
	}
	if len(round.Report.Equity) != 1 || round.Report.Equity[0].TradeID != "T1" || len(round.Trades) != 1 {
		t.Fatalf("lost series/rows %+v", round)
	}
	if round.PeriodFromMs != posted.PeriodFromMs || round.ParentID != posted.ParentID {
		t.Fatalf("lost provenance %+v", round)
	}
	if round.Lens.Source != "all" || len(round.Lens.Clauses) != 1 || len(round.EquityReturnPercent) != 1 {
		t.Fatalf("lost snapshot/returns %+v", round)
	}

	snap := sess.Snapshot()
	if len(snap.Runs) != 1 {
		t.Fatal("snapshot")
	}
	h := snap.Runs[0]
	if h.RunID != "rPack" || h.Report.Closed != 1 || h.Report.NetRealizedPnl != 8 || h.Report.EndingEquity != 10008 {
		t.Fatalf("headline scalars %+v", h.Report)
	}
	if h.PeriodPreset != "3month" || h.MembersAfterPeriod != 1 {
		t.Fatalf("headline period %+v", h)
	}
	hb, _ := json.Marshal(h.Report)
	if bytes.Contains(hb, []byte(`"equity"`)) || bytes.Contains(hb, []byte(`"drawdown"`)) || bytes.Contains(hb, []byte(`"trades"`)) {
		t.Fatalf("headline must not carry series %s", hb)
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/research/backtests/{runId}", HandleRunGet(sess))
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, httptest.NewRequest(http.MethodGet, "/api/research/backtests/rPack", nil))
	if rr.Code != 200 {
		t.Fatalf("%d %s", rr.Code, rr.Body.Bytes())
	}
	var wire RunReply
	if err := json.Unmarshal(rr.Body.Bytes(), &wire); err != nil {
		t.Fatal(err)
	}
	wb, _ := json.Marshal(wire.Run)
	if string(wb) != string(want) {
		t.Fatalf("HTTP pack != POST pack\n%s\n%s", wb, want)
	}
}

func TestDeleteRunFreesCapacity(t *testing.T) {
	sess := &Session{}
	mustCommit(t, sess, sampleClosed("a", "T1"))
	mustCommit(t, sess, sampleClosed("b", "T1"))
	mustCommit(t, sess, sampleClosed("c", "T1"))
	if _, err := sess.Pin("b"); err != nil {
		t.Fatal(err)
	}
	rep, err := sess.Delete("b")
	if err != nil || !rep.Deleted || rep.RunID != "b" {
		t.Fatalf("%+v %v", rep, err)
	}
	if sess.Len() != 2 || rep.Session.RunCount != 2 {
		t.Fatalf("len %d snap %d", sess.Len(), rep.Session.RunCount)
	}
	if _, err := sess.Run("b"); !isCode(err, "missing_run") {
		t.Fatalf("deleted still present %v", err)
	}
	if _, err := sess.Ledger("b"); !isCode(err, "missing_run") {
		t.Fatal("ledger lingered")
	}
	ledA, err := sess.Ledger("a")
	if err != nil || ledA.RunID != "a" {
		t.Fatalf("a %v", err)
	}
	ledC, err := sess.Ledger("c")
	if err != nil || ledC.RunID != "c" {
		t.Fatalf("c %v", err)
	}
	if pinIndex(rep.Session.PinnedRunIDs, "b") >= 0 {
		t.Fatal("deleted pin lingered")
	}
	if _, err := sess.commit(sampleClosed("d", "T1"), Pack{RunID: "d"}); err != nil {
		t.Fatal(err)
	}
	if sess.Len() != 3 {
		t.Fatalf("freed slot unused %d", sess.Len())
	}
}

func TestDeleteMissingLeavesSession(t *testing.T) {
	sess := &Session{}
	mustCommit(t, sess, sampleClosed("a", "T1"))
	snap := sess.Snapshot()
	if _, err := sess.Delete("nope"); !isCode(err, "missing_run") {
		t.Fatalf("%v", err)
	}
	if Status(Error{Code: "missing_run"}) != 404 {
		t.Fatal("status")
	}
	if sess.Len() != 1 {
		t.Fatal("mutated")
	}
	after := sess.Snapshot()
	if after.RunCount != snap.RunCount || after.Runs[0].RunID != "a" {
		t.Fatalf("%+v", after)
	}
}

func TestDeleteDoesNotAffectOtherPacks(t *testing.T) {
	sess := &Session{}
	pa, err := sess.commit(sampleClosed("a", "T1"), Pack{RunID: "a", ParentID: "pa", Trades: []TradeRow{{TradeID: "TA"}}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := sess.commit(sampleClosed("b", "T1"), Pack{RunID: "b", ParentID: "pb"}); err != nil {
		t.Fatal(err)
	}
	if _, err := sess.Delete("b"); err != nil {
		t.Fatal(err)
	}
	got, err := sess.Run("a")
	if err != nil {
		t.Fatal(err)
	}
	wb, _ := json.Marshal(pa)
	gb, _ := json.Marshal(got.Run)
	if string(wb) != string(gb) {
		t.Fatalf("pack mutated\n%s\n%s", wb, gb)
	}
}

func TestHTTPDeleteRun(t *testing.T) {
	sess := &Session{}
	mustCommit(t, sess, sampleClosed("rA", "T1"))
	mustCommit(t, sess, sampleClosed("rB", "T1"))
	mux := http.NewServeMux()
	mux.HandleFunc("DELETE /api/research/backtests/{runId}", HandleRunDelete(sess))
	mux.HandleFunc("GET /api/research/backtests/{runId}", HandleRunGet(sess))

	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, httptest.NewRequest(http.MethodDelete, "/api/research/backtests/rA", nil))
	if rr.Code != 200 {
		t.Fatalf("%d %s", rr.Code, rr.Body.Bytes())
	}
	var del DeleteReply
	if err := json.Unmarshal(rr.Body.Bytes(), &del); err != nil || !del.Deleted || del.Session.RunCount != 1 {
		t.Fatalf("%s", rr.Body.Bytes())
	}

	rr = httptest.NewRecorder()
	mux.ServeHTTP(rr, httptest.NewRequest(http.MethodGet, "/api/research/backtests/rA", nil))
	if rr.Code != 404 {
		t.Fatalf("get deleted %d", rr.Code)
	}

	rr = httptest.NewRecorder()
	mux.ServeHTTP(rr, httptest.NewRequest(http.MethodDelete, "/api/research/backtests/nope", nil))
	if rr.Code != 404 {
		t.Fatalf("missing %d %s", rr.Code, rr.Body.Bytes())
	}
	if sess.Len() != 1 {
		t.Fatalf("missing delete mutated %d", sess.Len())
	}
}

func TestHTTPInspectAndPin(t *testing.T) {
	sess := &Session{}
	mustCommit(t, sess, sampleClosed("rA", "T1"))
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/research/backtests", HandleSessionGet(sess))
	mux.HandleFunc("GET /api/research/backtests/{runId}", HandleRunGet(sess))
	mux.HandleFunc("GET /api/research/backtests/{runId}/trades/{tradeId}", HandleInspectGet(sess))
	mux.HandleFunc("POST /api/research/backtests/{runId}/pin", HandlePinPost(sess))
	mux.HandleFunc("DELETE /api/research/backtests/{runId}/pin", HandlePinDelete(sess))

	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, httptest.NewRequest(http.MethodGet, "/api/research/backtests/rA/trades/T1", nil))
	if rr.Code != 200 {
		t.Fatalf("inspect %d %s", rr.Code, rr.Body.Bytes())
	}
	var ins InspectReply
	if err := json.Unmarshal(rr.Body.Bytes(), &ins); err != nil || ins.View.TradeID != "T1" {
		t.Fatalf("%s", rr.Body.Bytes())
	}

	rr = httptest.NewRecorder()
	mux.ServeHTTP(rr, httptest.NewRequest(http.MethodGet, "/api/research/backtests/nope/trades/T1", nil))
	if rr.Code != 404 {
		t.Fatalf("missing run %d", rr.Code)
	}

	rr = httptest.NewRecorder()
	mux.ServeHTTP(rr, httptest.NewRequest(http.MethodPost, "/api/research/backtests/rA/pin", nil))
	if rr.Code != 200 {
		t.Fatalf("pin %d", rr.Code)
	}

	rr = httptest.NewRecorder()
	mux.ServeHTTP(rr, httptest.NewRequest(http.MethodGet, "/api/research/backtests", nil))
	var snap Snapshot
	if err := json.Unmarshal(rr.Body.Bytes(), &snap); err != nil || snap.PinCount != 1 {
		t.Fatalf("list %s", rr.Body.Bytes())
	}
}

func mustCommit(t *testing.T, sess *Session, led starbacktest.Ledger) {
	t.Helper()
	_, err := sess.commit(led, Pack{RunID: led.RunID, Report: starbacktest.Report{RunID: led.RunID, Closed: 1}})
	if err != nil {
		t.Fatal(err)
	}
}

func sampleClosed(runID, tradeID string) starbacktest.Ledger {
	return starbacktest.Ledger{
		RunID: runID,
		Spec: starbacktest.Spec{
			Symbol: "BTCUSDT", ExecutionInterval: starbacktest.Interval15m, MembershipID: "m",
			TargetR: 1, TakerRate: 0.0004,
		},
		Signals: []starbacktest.Signal{{
			SignalID: "S1", RunID: runID, TradeID: tradeID,
			Trigger: starbacktest.Trigger{Type: starbacktest.TriggerStar, Ref: starlens.StarRef{Index: 0, DecisionAt: 10, Side: "up"}, KnownAt: 20, SignalPrice: 100},
		}},
		Trades: []starbacktest.Trade{{
			TradeID: tradeID, RunID: runID, SignalID: "S1", Side: starbacktest.SideLong, Qty: 1,
			Status: starbacktest.StatusClosed, GeometryEntry: 100, StopPrice: 90, TPPrice: 110, PlannedR: 10, TargetR: 1,
			EntryFillID: "Fe", ExitFillID: "Fx", ExitReason: starbacktest.ExitTarget,
			RealizedPnl: 8, RealizedR: 0.8, MAEPrice: 1, MFEPrice: 2, MAEAt: 30, MFEAt: 40,
		}},
		Fills: []starbacktest.Fill{
			{FillID: "Fe", TradeID: tradeID, Role: starbacktest.FillEntry, Time: 30, RefPrice: 100, Price: 100, Qty: 1, Notional: 100, TakerRate: 0.0004, FeeCash: 0.04},
			{FillID: "Fx", TradeID: tradeID, Role: starbacktest.FillExit, Time: 50, RefPrice: 110, Price: 110, Qty: 1, Notional: 110, TakerRate: 0.0004, FeeCash: 0.044},
		},
	}
}

func sampleIncomplete(runID, tradeID string) starbacktest.Ledger {
	led := sampleClosed(runID, tradeID)
	led.Trades[0].Status = starbacktest.StatusOpenIncomplete
	led.Trades[0].ExitFillID = ""
	led.Trades[0].ExitReason = ""
	led.Trades[0].IncompleteReason = starbacktest.IncompleteDataEnd
	led.Trades[0].RealizedPnl = 0
	led.Trades[0].RealizedR = 0
	led.Fills = led.Fills[:1]
	return led
}

func isCode(err error, code string) bool {
	e, ok := err.(Error)
	return ok && e.Code == code
}

func mustVal(t *testing.T, o starbacktest.Optional) float64 {
	t.Helper()
	if o.Value == nil {
		t.Fatal("unavailable")
	}
	return *o.Value
}
