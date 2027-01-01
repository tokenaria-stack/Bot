package server

import (
	"encoding/json"
	"net/http"

	"trading_bot/forecast/starlens"
	"trading_bot/server/backtest"
	"trading_bot/starbacktest"
)

func (d *DashboardServer) handleResearchBacktests(w http.ResponseWriter, r *http.Request) {
	var req backtest.Request
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		backtest.WriteErr(w, backtest.Error{Code: "invalid_request", Message: "bad json"})
		return
	}
	pack, err := backtest.Execute(req, &d.backtests, backtest.Deps{
		Evaluate:   liveEvaluatePass,
		ArchiveTip: backtest.ArchiveTip,
		Load:       backtest.LoadKlines,
		Run:        starbacktest.Run,
	})
	if err != nil {
		backtest.WriteErr(w, err)
		return
	}
	backtest.WriteJSON(w, pack)
}

func (d *DashboardServer) handleResearchBacktestsSession(w http.ResponseWriter, r *http.Request) {
	backtest.HandleSessionGet(&d.backtests)(w, r)
}

func (d *DashboardServer) handleResearchBacktestRun(w http.ResponseWriter, r *http.Request) {
	backtest.HandleRunGet(&d.backtests)(w, r)
}

func (d *DashboardServer) handleResearchBacktestInspect(w http.ResponseWriter, r *http.Request) {
	backtest.HandleInspectGet(&d.backtests)(w, r)
}

func (d *DashboardServer) handleResearchBacktestDelete(w http.ResponseWriter, r *http.Request) {
	backtest.HandleRunDelete(&d.backtests)(w, r)
}

func (d *DashboardServer) handleResearchBacktestPin(w http.ResponseWriter, r *http.Request) {
	backtest.HandlePinPost(&d.backtests)(w, r)
}

func (d *DashboardServer) handleResearchBacktestUnpin(w http.ResponseWriter, r *http.Request) {
	backtest.HandlePinDelete(&d.backtests)(w, r)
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
	ctx, err := starlens.NormalizeValidationContext(req.ValidationContext)
	if err != nil {
		return nil, starlens.Population{}, backtest.Error{Code: "evaluate", Message: err.Error()}
	}
	expr, clauses, err := requestExprContext(req.Expression, req.Clauses, ctx)
	if err != nil {
		return nil, starlens.Population{}, backtest.Error{Code: "evaluate", Message: err.Error()}
	}
	src := lensSourceFor(clauses)
	got, err := starlens.EvaluateExprSourceContext(parent, store.rows, expr, src, ctx)
	if err != nil {
		return nil, starlens.Population{}, backtest.Error{Code: "evaluate", Message: err.Error()}
	}
	return append([]starlens.StarRef(nil), got.Pass...), parent, nil
}
