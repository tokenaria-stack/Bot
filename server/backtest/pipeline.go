package backtest

import (
	"encoding/json"
	"fmt"
	"math"
	"time"

	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/forecast"
	"trading_bot/forecast/starlens"
	"trading_bot/indicators"
	"trading_bot/starbacktest"
)

type Error struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

func (e Error) Error() string {
	if e.Message == "" {
		return e.Code
	}
	return e.Code + ": " + e.Message
}

type Request struct {
	Source             string            `json:"source"`
	Clauses            []starlens.Clause `json:"clauses"`
	Expression         *starlens.Expr    `json:"expression,omitempty"`
	ValidationContext  string            `json:"validationContext,omitempty"`
	Symbol             string            `json:"symbol"`
	Market             string            `json:"market"`
	ExecutionInterval  string            `json:"executionInterval"`
	TargetR            int               `json:"targetR"`
	SizingMode         string            `json:"sizingMode"`
	Qty                float64           `json:"qty"`
	RiskFraction       float64           `json:"riskFraction"`
	AllocationFraction float64           `json:"allocationFraction"`
	StartingEquity     float64           `json:"startingEquity"`
	HoldBars           int               `json:"holdBars"`
	ConcurrentMode     string            `json:"concurrentMode"`
	TakerRate          float64           `json:"takerRate"`
	EntrySlippageBps   float64           `json:"entrySlippageBps"`
	ExitSlippageBps    float64           `json:"exitSlippageBps"`
	PeriodFromMs       int64             `json:"periodFromMs"`
	PeriodToMs         int64             `json:"periodToMs"`
	PeriodPreset       string            `json:"periodPreset,omitempty"`
}

const (
	ResultWin        = "Win"
	ResultLoss       = "Loss"
	ResultBreakeven  = "Breakeven"
	ResultIncomplete = "Incomplete"
)

type TradeRow struct {
	TradeID          string                `json:"tradeId"`
	SignalID         string                `json:"signalId"`
	StarRef          starlens.StarRef      `json:"starRef"`
	Side             string                `json:"side"`
	Status           string                `json:"status"`
	KnownAt          int64                 `json:"knownAt"`
	EntryTime        int64                 `json:"entryTime"`
	EntryPrice       float64               `json:"entryPrice"`
	EntryNotional    float64               `json:"entryNotional"`
	Qty              float64               `json:"qty"`
	StopPrice        float64               `json:"stopPrice"`
	TPPrice          float64               `json:"tpPrice"`
	ExitTime         *int64                `json:"exitTime,omitempty"`
	ExitPrice        *float64              `json:"exitPrice,omitempty"`
	RealizedPnl      starbacktest.Optional `json:"realizedPnl"`
	RealizedR        starbacktest.Optional `json:"realizedR"`
	Result           string                `json:"result"`
	ExitReason       string                `json:"exitReason,omitempty"`
	IncompleteReason string                `json:"incompleteReason,omitempty"`
}

type ReturnPoint struct {
	Time       int64   `json:"time"`
	TradeID    string  `json:"tradeId,omitempty"`
	ExitFillID string  `json:"exitFillId,omitempty"`
	Percent    float64 `json:"percent"`
}

type LensSnapshot struct {
	Source            string            `json:"source"`
	Clauses           []starlens.Clause `json:"clauses"`
	Expression        *starlens.Expr    `json:"expression,omitempty"`
	ValidationContext string            `json:"validationContext,omitempty"`
}

type Pack struct {
	RunID               string              `json:"runId"`
	Ordinal             int                 `json:"ordinal"`
	Spec                starbacktest.Spec   `json:"spec"`
	PeriodFromMs        int64               `json:"periodFromMs"`
	PeriodToMs          int64               `json:"periodToMs"`
	PeriodPreset        string              `json:"periodPreset,omitempty"`
	WarmupFromMs        int64               `json:"warmupFromMs"`
	WarmupBars          int                 `json:"warmupBars"`
	ExecutionFromMs     int64               `json:"executionFromMs"`
	ExecutionToMs       int64               `json:"executionToMs"`
	MembersBeforePeriod int                 `json:"membersBeforePeriod"`
	MembersAfterPeriod  int                 `json:"membersAfterPeriod"`
	ParentID            string              `json:"parentId,omitempty"`
	Lens                LensSnapshot        `json:"lens"`
	Report              starbacktest.Report `json:"report"`
	EquityReturnPercent []ReturnPoint       `json:"equityReturnPercent"`
	Trades              []TradeRow          `json:"trades"`
	Hold                HoldBenchmark       `json:"hold"`
}

type Deps struct {
	Evaluate   func(req Request) ([]starlens.StarRef, starlens.Population, error)
	ArchiveTip func(symbol, interval string) (int64, error)
	Load       func(symbol, interval string, fromMs, toMs int64) ([]exchange.Kline, error)
	Run        func(spec starbacktest.Spec, members []starlens.StarRef, k15 []exchange.Kline, minutes starbacktest.Minutes) (starbacktest.Ledger, error)
}

func ArchiveTip(symbol, interval string) (int64, error) {
	rows, err := data.LoadKlinesBeforeEnd(symbol, interval, time.Now().UTC().UnixMilli()+365*24*time.Hour.Milliseconds(), 1)
	if err != nil {
		return 0, err
	}
	if len(rows) == 0 {
		return 0, fmt.Errorf("no %s %s bars", symbol, interval)
	}
	return rows[len(rows)-1].OpenTime, nil
}

func LoadKlines(symbol, interval string, fromMs, toMs int64) ([]exchange.Kline, error) {
	rows, err := data.LoadKlines(symbol, interval, fromMs, toMs, 0)
	if err != nil {
		return nil, err
	}
	out := make([]exchange.Kline, len(rows))
	for i, c := range rows {
		out[i] = exchange.Kline{
			OpenTime: c.OpenTime, CloseTime: c.CloseTime,
			Open: c.Open, High: c.High, Low: c.Low, Close: c.Close, Volume: c.Volume,
		}
	}
	return out, nil
}

func validateStrategyEntryRequest(req Request) error {
	ctx, err := starlens.NormalizeValidationContext(req.ValidationContext)
	if err != nil {
		return Error{Code: "invalid_request", Message: err.Error()}
	}
	if ctx != starlens.ContextStrategyEntry {
		return nil
	}
	if req.Expression == nil {
		return Error{Code: "evaluate", Message: "starlens: empty group"}
	}
	if err := req.Expression.ValidateStrategyEntry(); err != nil {
		return Error{Code: "evaluate", Message: err.Error()}
	}
	return nil
}

func Execute(req Request, sess *Session, deps Deps) (Pack, error) {
	if err := validateBacktestRequest(req); err != nil {
		return Pack{}, err
	}
	if err := validateStrategyEntryRequest(req); err != nil {
		return Pack{}, err
	}
	periodFrom, periodTo, preset, err := resolvePeriod(req, deps)
	if err != nil {
		return Pack{}, err
	}
	pass, parent, err := deps.Evaluate(req)
	if err != nil {
		return Pack{}, err
	}
	before := len(pass)
	members := FilterPeriod(pass, periodFrom, periodTo)
	after := len(members)

	warmupN := backtestWarmupBars()
	warmupFrom, err := data.RetreatBarOpen(periodFrom, warmupN, req.ExecutionInterval)
	if err != nil {
		return Pack{}, Error{Code: "coverage", Message: err.Error()}
	}
	tip, err := deps.ArchiveTip(req.Symbol, req.ExecutionInterval)
	if err != nil {
		return Pack{}, Error{Code: "coverage", Message: err.Error()}
	}
	if err := assertPeriodCovered(periodFrom, periodTo, tip, req.ExecutionInterval); err != nil {
		return Pack{}, err
	}
	k15, err := deps.Load(req.Symbol, req.ExecutionInterval, warmupFrom, tip)
	if err != nil {
		return Pack{}, Error{Code: "coverage", Message: err.Error()}
	}
	if err := assertWarmupAndWindow(k15, warmupFrom, warmupN, periodFrom, periodTo, req.ExecutionInterval); err != nil {
		return Pack{}, err
	}

	engineSpec := executionSpec(req, parent, periodFrom, tip)
	minutes := func(parentOpen int64) ([]exchange.Kline, error) {
		next, err := data.NextBarOpen(parentOpen, req.ExecutionInterval)
		if err != nil {
			return nil, err
		}
		return deps.Load(req.Symbol, "1m", parentOpen, next-1)
	}
	led, err := deps.Run(engineSpec, members, k15, minutes)
	if err != nil {
		return Pack{}, Error{Code: "run", Message: err.Error()}
	}
	execLed := cloneLedger(led)
	analyticsLed := cloneLedger(led)
	analyticsLed.Spec.StartingEquity = req.StartingEquity
	analyticsLed.Spec.DataFromMs = periodFrom
	rep, err := starbacktest.Project(analyticsLed)
	if err != nil {
		return Pack{}, Error{Code: "analytics", Message: err.Error()}
	}
	returns, err := packReturnSeries(rep.StartingEquity, rep.Equity)
	if err != nil {
		return Pack{}, err
	}
	lens, err := snapshotLens(req)
	if err != nil {
		return Pack{}, err
	}

	execFrom, execTo := int64(0), int64(0)
	if len(k15) > 0 {
		execFrom, execTo = k15[0].OpenTime, k15[len(k15)-1].OpenTime
	}
	pack := Pack{
		RunID:               execLed.RunID,
		Spec:                execLed.Spec,
		PeriodFromMs:        periodFrom,
		PeriodToMs:          periodTo,
		PeriodPreset:        preset,
		WarmupFromMs:        warmupFrom,
		WarmupBars:          warmupN,
		ExecutionFromMs:     execFrom,
		ExecutionToMs:       execTo,
		MembersBeforePeriod: before,
		MembersAfterPeriod:  after,
		ParentID:            parent.ID,
		Lens:                lens,
		Report:              rep,
		EquityReturnPercent: returns,
		Trades:              projectTradeRows(execLed),
		Hold:                packHold(k15, periodFrom, periodTo, req),
	}
	return sess.commit(execLed, pack)
}

func validateBacktestRequest(req Request) error {
	if req.Symbol == "" {
		return Error{Code: "invalid_request", Message: "symbol"}
	}
	if req.Market != "" && req.Market != starbacktest.MarketUSDMfutures {
		return Error{Code: "invalid_request", Message: "market"}
	}
	if req.ExecutionInterval != starbacktest.Interval15m {
		return Error{Code: "invalid_request", Message: "executionInterval"}
	}
	if req.TargetR != 1 && req.TargetR != 2 && req.TargetR != 3 {
		return Error{Code: "invalid_request", Message: "targetR"}
	}
	switch req.SizingMode {
	case starbacktest.SizingFixedQty:
		if !finitePos(req.Qty) {
			return Error{Code: "invalid_request", Message: "qty"}
		}
	case starbacktest.SizingRiskFraction:
		if !finitePos(req.RiskFraction) {
			return Error{Code: "invalid_request", Message: "riskFraction"}
		}
	case starbacktest.SizingCapitalAllocation:
		if !unitFrac(req.AllocationFraction) {
			return Error{Code: "invalid_request", Message: "allocationFraction"}
		}
	case starbacktest.SizingRiskPercent:
		if !unitFrac(req.RiskFraction) {
			return Error{Code: "invalid_request", Message: "riskFraction"}
		}
	default:
		return Error{Code: "invalid_request", Message: "sizingMode"}
	}
	if req.HoldBars < 0 {
		return Error{Code: "invalid_request", Message: "holdBars"}
	}
	if !finitePos(req.StartingEquity) {
		return Error{Code: "missing_starting_equity", Message: "startingEquity"}
	}
	if !finiteNonNeg(req.TakerRate) || !finiteNonNeg(req.EntrySlippageBps) || !finiteNonNeg(req.ExitSlippageBps) {
		return Error{Code: "invalid_request", Message: "cost"}
	}
	switch req.ConcurrentMode {
	case starbacktest.ConcurrentIgnore, starbacktest.ConcurrentIndependent:
	default:
		return Error{Code: "invalid_request", Message: "concurrentMode"}
	}
	if req.PeriodPreset == "" && (req.PeriodFromMs <= 0 || req.PeriodToMs <= req.PeriodFromMs) {
		return Error{Code: "invalid_request", Message: "period"}
	}
	return nil
}

func resolvePeriod(req Request, deps Deps) (from, to int64, preset string, err error) {
	if req.PeriodPreset == "" {
		return req.PeriodFromMs, req.PeriodToMs, "", nil
	}
	tip, err := deps.ArchiveTip(req.Symbol, req.ExecutionInterval)
	if err != nil {
		return 0, 0, "", Error{Code: "coverage", Message: err.Error()}
	}
	to, err = data.NextBarOpen(tip, req.ExecutionInterval)
	if err != nil {
		return 0, 0, "", Error{Code: "coverage", Message: err.Error()}
	}
	months, years := 0, 0
	switch req.PeriodPreset {
	case "1month":
		months = 1
	case "3month":
		months = 3
	case "6month":
		months = 6
	case "1year":
		years = 1
	case "2year":
		years = 2
	case "5year":
		years = 5
	default:
		return 0, 0, "", Error{Code: "invalid_request", Message: "periodPreset"}
	}
	from = time.UnixMilli(tip).UTC().AddDate(-years, -months, 0).UnixMilli()
	return from, to, req.PeriodPreset, nil
}

func FilterPeriod(pass []starlens.StarRef, from, to int64) []starlens.StarRef {
	out := make([]starlens.StarRef, 0, len(pass))
	for _, m := range pass {
		if m.DecisionAt >= from && m.DecisionAt < to {
			out = append(out, m)
		}
	}
	return out
}

func backtestWarmupBars() int {
	return indicators.CanonicalATRSpec().Period + 1 + 2*forecast.StarStopK
}

func assertPeriodCovered(from, to, tip int64, interval string) error {
	first, err := firstEligibleOpen(from, interval)
	if err != nil {
		return Error{Code: "coverage", Message: err.Error()}
	}
	last, err := lastEligibleOpen(to, interval)
	if err != nil {
		return Error{Code: "coverage", Message: err.Error()}
	}
	if last < first {
		return nil
	}
	if tip < last {
		return Error{Code: "coverage", Message: "archive ends before periodTo"}
	}
	return nil
}

func firstEligibleOpen(from int64, interval string) (int64, error) {
	cur, err := data.CurrentBarOpen(from, interval)
	if err != nil {
		return 0, err
	}
	if cur < from {
		return data.NextBarOpen(cur, interval)
	}
	return cur, nil
}

func lastEligibleOpen(to int64, interval string) (int64, error) {
	cur, err := data.CurrentBarOpen(to, interval)
	if err != nil {
		return 0, err
	}
	if cur == to {
		return data.PreviousBarOpen(to, interval)
	}
	if cur < to {
		return cur, nil
	}
	return data.PreviousBarOpen(cur, interval)
}

func assertWarmupAndWindow(k15 []exchange.Kline, warmupFrom int64, warmupN int, periodFrom, periodTo int64, interval string) error {
	if len(k15) == 0 {
		return Error{Code: "coverage", Message: "no 15m bars"}
	}
	nWarm := 0
	hasFirst := false
	first, err := firstEligibleOpen(periodFrom, interval)
	if err != nil {
		return Error{Code: "coverage", Message: err.Error()}
	}
	last, err := lastEligibleOpen(periodTo, interval)
	if err != nil {
		return Error{Code: "coverage", Message: err.Error()}
	}
	byOpen := map[int64]struct{}{}
	for _, k := range k15 {
		byOpen[k.OpenTime] = struct{}{}
		if k.OpenTime < periodFrom {
			nWarm++
		}
	}
	if k15[0].OpenTime > warmupFrom {
		return Error{Code: "coverage", Message: "warmup start missing"}
	}
	if nWarm < warmupN {
		return Error{Code: "coverage", Message: "warmup short"}
	}
	if last >= first {
		if _, ok := byOpen[first]; !ok {
			return Error{Code: "coverage", Message: "period start missing"}
		}
		if _, ok := byOpen[last]; !ok {
			return Error{Code: "coverage", Message: "period end missing"}
		}
		hasFirst = true
	}
	_ = hasFirst
	return nil
}

func executionSpec(req Request, parent starlens.Population, periodFrom, tip int64) starbacktest.Spec {
	s := starbacktest.Spec{
		Symbol:             req.Symbol,
		Market:             starbacktest.MarketUSDMfutures,
		ExecutionInterval:  req.ExecutionInterval,
		MembershipID:       parent.ID,
		ParentID:           parent.ParentID,
		TargetR:            req.TargetR,
		SizingMode:         req.SizingMode,
		Qty:                req.Qty,
		RiskFraction:       req.RiskFraction,
		AllocationFraction: req.AllocationFraction,
		HoldBars:           req.HoldBars,
		ConcurrentMode:     req.ConcurrentMode,
		TakerRate:          req.TakerRate,
		EntrySlippageBps:   req.EntrySlippageBps,
		ExitSlippageBps:    req.ExitSlippageBps,
		DataFromMs:         periodFrom,
		DataToMs:           tip,
	}
	if req.Market != "" {
		s.Market = req.Market
	}
	switch req.SizingMode {
	case starbacktest.SizingRiskFraction, starbacktest.SizingCapitalAllocation, starbacktest.SizingRiskPercent:
		s.StartingEquity = req.StartingEquity
	}
	return s
}

func cloneLedger(led starbacktest.Ledger) starbacktest.Ledger {
	out := led
	out.Signals = append([]starbacktest.Signal(nil), led.Signals...)
	out.Trades = append([]starbacktest.Trade(nil), led.Trades...)
	out.Fills = append([]starbacktest.Fill(nil), led.Fills...)
	return out
}

func projectTradeRows(led starbacktest.Ledger) []TradeRow {
	sigBy := map[string]starbacktest.Signal{}
	for _, s := range led.Signals {
		sigBy[s.SignalID] = s
	}
	fillBy := map[string]starbacktest.Fill{}
	for _, f := range led.Fills {
		fillBy[f.FillID] = f
	}
	rows := make([]TradeRow, 0, len(led.Trades))
	for _, tr := range led.Trades {
		row := TradeRow{
			TradeID: tr.TradeID, SignalID: tr.SignalID, Side: tr.Side, Status: tr.Status,
			StopPrice: tr.StopPrice, TPPrice: tr.TPPrice, Result: tradeResult(tr),
			IncompleteReason: tr.IncompleteReason, ExitReason: tr.ExitReason,
		}
		if sig, ok := sigBy[tr.SignalID]; ok {
			row.KnownAt = sig.Trigger.KnownAt
			row.StarRef = sig.Trigger.Ref
		}
		row.Qty = tr.Qty
		if en, ok := fillBy[tr.EntryFillID]; ok {
			row.EntryTime = en.Time
			row.EntryPrice = en.Price
			row.EntryNotional = en.Notional
			if row.EntryNotional <= 0 && en.Qty > 0 && en.Price > 0 {
				row.EntryNotional = en.Qty * en.Price
			}
		}
		if tr.Status == starbacktest.StatusClosed {
			pnl := tr.RealizedPnl
			r := tr.RealizedR
			row.RealizedPnl = starbacktest.Optional{Value: &pnl}
			row.RealizedR = starbacktest.Optional{Value: &r}
			if ex, ok := fillBy[tr.ExitFillID]; ok {
				tm, px := ex.Time, ex.Price
				row.ExitTime = &tm
				row.ExitPrice = &px
			}
		} else {
			row.RealizedPnl = starbacktest.Optional{Unavailable: starbacktest.InspectNotClosed}
			row.RealizedR = starbacktest.Optional{Unavailable: starbacktest.InspectNotClosed}
		}
		rows = append(rows, row)
	}
	return rows
}

func tradeResult(tr starbacktest.Trade) string {
	if tr.Status == starbacktest.StatusOpenIncomplete {
		return ResultIncomplete
	}
	switch {
	case tr.RealizedPnl > 0:
		return ResultWin
	case tr.RealizedPnl < 0:
		return ResultLoss
	default:
		return ResultBreakeven
	}
}

func packReturnSeries(start float64, eq []starbacktest.EquityPoint) ([]ReturnPoint, error) {
	if !finitePos(start) {
		return nil, Error{Code: "missing_starting_equity", Message: "startingEquity"}
	}
	out := make([]ReturnPoint, len(eq))
	for i, p := range eq {
		out[i] = ReturnPoint{
			Time: p.Time, TradeID: p.TradeID, ExitFillID: p.ExitFillID,
			Percent: (p.Equity - start) / start * 100,
		}
	}
	return out, nil
}

func snapshotLens(req Request) (LensSnapshot, error) {
	raw, err := json.Marshal(LensSnapshot{Source: req.Source, Clauses: req.Clauses, Expression: req.Expression, ValidationContext: req.ValidationContext})
	if err != nil {
		return LensSnapshot{}, Error{Code: "invalid_request", Message: "lens snapshot"}
	}
	var snap LensSnapshot
	if err := json.Unmarshal(raw, &snap); err != nil {
		return LensSnapshot{}, Error{Code: "invalid_request", Message: "lens snapshot"}
	}
	if snap.Clauses == nil {
		snap.Clauses = []starlens.Clause{}
	}
	return snap, nil
}

func finitePos(v float64) bool {
	return !math.IsNaN(v) && !math.IsInf(v, 0) && v > 0
}

func unitFrac(v float64) bool {
	return finitePos(v) && v <= 1
}

func finiteNonNeg(v float64) bool {
	return !math.IsNaN(v) && !math.IsInf(v, 0) && v >= 0
}
