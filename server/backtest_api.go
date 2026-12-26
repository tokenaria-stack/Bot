package server

import (
	"encoding/json"
	"net/http"

	"trading_bot/forecast/starlens"
	"trading_bot/server/backtest"
	"trading_bot/starbacktest"
)

func (d *DashboardServer) handleResearchBacktests(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var req backtest.Request
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeBacktestErr(w, http.StatusBadRequest, backtest.Error{Code: "invalid_request", Message: "bad json"})
		return
	}
	pack, err := backtest.Execute(req, &d.backtests, backtest.Deps{
		Evaluate:   liveEvaluatePass,
		ArchiveTip: backtest.ArchiveTip,
		Load:       backtest.LoadKlines,
		Run:        starbacktest.Run,
	})
	if err != nil {
		code := http.StatusBadRequest
		if be, ok := err.(backtest.Error); ok && be.Code == "session_full" {
			code = http.StatusConflict
		}
		writeBacktestErr(w, code, err)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(pack)
}

func writeBacktestErr(w http.ResponseWriter, status int, err error) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	be, ok := err.(backtest.Error)
	if !ok {
		be = backtest.Error{Code: "invalid_request", Message: err.Error()}
	}
	_ = json.NewEncoder(w).Encode(be)
}

func liveEvaluatePass(req backtest.Request) ([]starlens.StarRef, starlens.Population, error) {
	store, err := loadLens()
	if err != nil {
		return nil, starlens.Population{}, backtest.Error{Code: "evaluate", Message: err.Error()}
	}
	if req.Source == "" {
		req.Source = lensSourceAll
	}
	parent, err := store.parent(req.Source)
	if err != nil {
		return nil, starlens.Population{}, backtest.Error{Code: "evaluate", Message: err.Error()}
	}
	expr, clauses, err := requestExpr(req.Expression, req.Clauses)
	if err != nil {
		return nil, starlens.Population{}, backtest.Error{Code: "evaluate", Message: err.Error()}
	}
	src := lensSourceFor(clauses)
	got, err := starlens.EvaluateExprSource(parent, store.rows, expr, src)
	if err != nil {
		return nil, starlens.Population{}, backtest.Error{Code: "evaluate", Message: err.Error()}
	}
	return append([]starlens.StarRef(nil), got.Pass...), parent, nil
}
