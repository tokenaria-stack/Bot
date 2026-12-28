package starbacktest

import (
	"database/sql"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/forecast"
	"trading_bot/forecast/starlens"
)

func TestRun_OneRealStarStopRow(t *testing.T) {
	got, spec, row := runOneRealStar(t)
	if got.Signals[0].SkipCode != "" && len(got.Trades) != 0 {
		t.Fatalf("skip with trade %+v", got)
	}
	if len(got.Trades) == 0 {
		t.Logf("skipped %s decision=%d", got.Signals[0].SkipCode, row.DecisionAt)
		return
	}
	tr := got.Trades[0]
	if tr.GeometryEntry != row.EntryPrice || tr.StopPrice != row.StopPrice {
		t.Fatalf("geometry entry %v want %v stop %v want %v", tr.GeometryEntry, row.EntryPrice, tr.StopPrice, row.StopPrice)
	}
	if tr.EntryFillID == "" || got.Fills[0].Time != row.EntryAt || got.Fills[0].RefPrice != row.EntryPrice {
		t.Fatalf("entry fill %+v", got.Fills)
	}
	if tr.Status == StatusClosed {
		if len(got.Fills) != 2 || got.Fills[1].FeeCash != got.Fills[1].Notional*spec.TakerRate {
			t.Fatalf("closed fills %+v", got.Fills)
		}
		if tr.ExitReason != ExitStop && tr.ExitReason != ExitTarget && tr.ExitReason != ExitUnavailable && tr.ExitReason != ExitTime {
			t.Fatalf("reason %s", tr.ExitReason)
		}
		t.Logf("closed reason=%s pnl=%g R=%g qty=%g", tr.ExitReason, tr.RealizedPnl, tr.RealizedR, tr.Qty)
		return
	}
	if tr.Status != StatusOpenIncomplete {
		t.Fatalf("status %s", tr.Status)
	}
	t.Logf("open_incomplete %s decision=%d", tr.IncompleteReason, row.DecisionAt)
}

type realStarRow struct {
	DecisionAt int64
	Side       string
	EntryAt    int64
	EntryPrice float64
	StopPrice  float64
}

// runOneRealStar is the existing archive fixture. Behavior matches TestRun_OneRealStarStopRow.
func runOneRealStar(t *testing.T) (Ledger, Spec, realStarRow) {
	t.Helper()
	root, err := filepath.Abs("..")
	if err != nil {
		t.Fatal(err)
	}
	dbPath := filepath.Join(root, "history.db")
	if _, err := os.Stat(dbPath); err != nil {
		t.Skip("history.db not present")
	}
	stopsPath := filepath.Join(root, "research", "starstop", "star_stops.json")
	raw, err := os.ReadFile(stopsPath)
	if err != nil {
		t.Fatal(err)
	}
	var doc struct {
		Rows []struct {
			DecisionAt int64   `json:"decisionAt"`
			Side       string  `json:"side"`
			Status     string  `json:"status"`
			EntryAt    int64   `json:"entryAt"`
			EntryPrice float64 `json:"entryPrice"`
			StopPrice  float64 `json:"stopPrice"`
		} `json:"rows"`
	}
	if err := json.Unmarshal(raw, &doc); err != nil {
		t.Fatal(err)
	}
	var rowIdx int
	var row realStarRow
	found := false
	for i, r := range doc.Rows {
		if r.Status != forecast.StarStopStatusValid || r.EntryAt <= r.DecisionAt {
			continue
		}
		rowIdx, row.DecisionAt, row.Side = i, r.DecisionAt, r.Side
		row.EntryAt, row.EntryPrice, row.StopPrice = r.EntryAt, r.EntryPrice, r.StopPrice
		found = true
		break
	}
	if !found {
		t.Fatal("no valid star stop")
	}

	db, err := data.OpenReadOnlyHistory(dbPath)
	if err != nil {
		t.Skip(err.Error())
	}
	defer db.Close()
	from := row.DecisionAt - 400*15*60*1000
	to := row.DecisionAt + 2000*15*60*1000
	k15, err := loadRange(db, from, to)
	if err != nil {
		t.Fatal(err)
	}

	spec := baseSpec()
	spec.TakerRate = 0.0004
	spec.MembershipID = "star-stop-row"
	ref := starlens.StarRef{Index: rowIdx, DecisionAt: row.DecisionAt, Side: row.Side}
	got, err := Run(spec, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Signals) != 1 {
		t.Fatalf("signals %d", len(got.Signals))
	}
	return got, spec, row
}

func loadRange(db *sql.DB, from, to int64) ([]exchange.Kline, error) {
	rows, err := db.Query(`
SELECT open_time, open, high, low, close, volume, close_time
FROM historical_klines
WHERE symbol = ? AND interval = ? AND open_time >= ? AND open_time <= ?
ORDER BY open_time ASC`, "BTCUSDT", "15m", from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []exchange.Kline
	for rows.Next() {
		var k exchange.Kline
		if err := rows.Scan(&k.OpenTime, &k.Open, &k.High, &k.Low, &k.Close, &k.Volume, &k.CloseTime); err != nil {
			return nil, err
		}
		out = append(out, k)
	}
	return out, rows.Err()
}
