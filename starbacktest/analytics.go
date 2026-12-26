package starbacktest

import "sort"

const (
	ReasonMissingStartingEquity = "missing_starting_equity"
	ReasonInvalidClosedTrade    = "invalid_closed_trade"
	ReasonInvalidIncomplete     = "invalid_incomplete_trade"
	ReasonUnknownTradeStatus    = "unknown_trade_status"
	ReasonInconsistentFills     = "inconsistent_fills"

	UnavailableEmptyClosed   = "empty_closed"
	UnavailableZeroGrossLoss = "zero_gross_loss"
	UnavailableEmptyWins     = "empty_wins"
	UnavailableEmptyLosses   = "empty_losses"
	UnavailableNonposPeak    = "nonpositive_peak"
)

// Reject is a fail-closed analytics refusal. There is no Report body.
type Reject struct {
	Code string
}

func (r Reject) Error() string {
	return "starbacktest analytics: " + r.Code
}

// Optional is a defined finite value or an unavailable metric (never Inf/NaN/fake 0).
// Value is a pointer so a defined 0 does not collapse to "missing" under omitempty.
type Optional struct {
	Value       *float64 `json:"value,omitempty"`
	Unavailable string   `json:"unavailable,omitempty"`
}

func defined(v float64) Optional {
	x := v
	return Optional{Value: &x}
}

func unavailable(reason string) Optional { return Optional{Unavailable: reason} }

type EquityPoint struct {
	Time       int64   `json:"time"`
	TradeID    string  `json:"tradeId,omitempty"`
	ExitFillID string  `json:"exitFillId,omitempty"`
	PnL        float64 `json:"pnl"`
	Equity     float64 `json:"equity"`
}

type DrawdownPoint struct {
	Time             int64    `json:"time"`
	Peak             float64  `json:"peak"`
	Equity           float64  `json:"equity"`
	DrawdownCash     float64  `json:"drawdownCash"`
	DrawdownFraction Optional `json:"drawdownFraction"`
}

type Report struct {
	RunID               string          `json:"runId"`
	StartingEquity      float64         `json:"startingEquity"`
	EndingEquity        float64         `json:"endingEquity"`
	TotalReturnPercent  float64         `json:"totalReturnPercent"`
	Closed              int             `json:"closed"`
	Incomplete          int             `json:"incomplete"`
	Wins                int             `json:"wins"`
	Losses              int             `json:"losses"`
	Breakeven           int             `json:"breakeven"`
	IncompleteTradeIDs  []string        `json:"incompleteTradeIds,omitempty"`
	NetRealizedPnl      float64         `json:"netRealizedPnl"`
	GrossProfit         float64         `json:"grossProfit"`
	GrossLoss           float64         `json:"grossLoss"`
	WinRate             Optional        `json:"winRate"`
	ProfitFactor        Optional        `json:"profitFactor"`
	AverageWin          Optional        `json:"averageWin"`
	AverageLoss         Optional        `json:"averageLoss"`
	AverageTrade        Optional        `json:"averageTrade"`
	Expectancy          Optional        `json:"expectancy"`
	AverageRealizedR    Optional        `json:"averageRealizedR"`
	Equity              []EquityPoint   `json:"equity"`
	Drawdown            []DrawdownPoint `json:"drawdown"`
	MaxDrawdownCash     float64         `json:"maxDrawdownCash"`
	MaxDrawdownFraction Optional        `json:"maxDrawdownFraction"`
	PeakTime            int64           `json:"peakTime"`
	PeakTradeID         string          `json:"peakTradeId,omitempty"`
	PeakExitFillID      string          `json:"peakExitFillId,omitempty"`
	TroughTime          int64           `json:"troughTime"`
	TroughTradeID       string          `json:"troughTradeId,omitempty"`
	TroughExitFillID    string          `json:"troughExitFillId,omitempty"`
}

// Project is the V1 analytics projection (BACKTESTER-V1-ANALYTICS-CONTRACT).
// It does not mutate the ledger and does not run the execution engine.
func Project(led Ledger) (Report, error) {
	start := led.Spec.StartingEquity
	if !finitePositive(start) {
		return Report{}, Reject{Code: ReasonMissingStartingEquity}
	}
	byID := map[string]Fill{}
	perTrade := map[string][]Fill{}
	for _, f := range led.Fills {
		if f.FillID == "" {
			return Report{}, Reject{Code: ReasonInconsistentFills}
		}
		if _, dup := byID[f.FillID]; dup {
			return Report{}, Reject{Code: ReasonInconsistentFills}
		}
		byID[f.FillID] = f
		perTrade[f.TradeID] = append(perTrade[f.TradeID], f)
	}

	var closed, incomplete []Trade
	for _, t := range led.Trades {
		switch t.Status {
		case StatusClosed:
			if err := validateClosed(t, byID, perTrade[t.TradeID]); err != nil {
				return Report{}, err
			}
			closed = append(closed, t)
		case StatusOpenIncomplete:
			if err := validateIncomplete(t, byID, perTrade[t.TradeID]); err != nil {
				return Report{}, err
			}
			incomplete = append(incomplete, t)
		default:
			return Report{}, Reject{Code: ReasonUnknownTradeStatus}
		}
	}

	sort.SliceStable(closed, func(i, j int) bool {
		ti := byID[closed[i].ExitFillID].Time
		tj := byID[closed[j].ExitFillID].Time
		if ti != tj {
			return ti < tj
		}
		return closed[i].TradeID < closed[j].TradeID
	})
	sort.SliceStable(incomplete, func(i, j int) bool {
		return incomplete[i].TradeID < incomplete[j].TradeID
	})

	n := len(closed)
	var wins, losses, be int
	var net, gp, gl, sumR, sumWin, sumLoss float64
	for _, t := range closed {
		net += t.RealizedPnl
		sumR += t.RealizedR
		switch {
		case t.RealizedPnl > 0:
			wins++
			gp += t.RealizedPnl
			sumWin += t.RealizedPnl
		case t.RealizedPnl < 0:
			losses++
			gl += -t.RealizedPnl
			sumLoss += t.RealizedPnl
		default:
			be++
		}
	}

	t0 := int64(0)
	if led.Spec.DataFromMs > 0 {
		t0 = led.Spec.DataFromMs
	}
	eq := make([]EquityPoint, 0, n+1)
	eq = append(eq, EquityPoint{Time: t0, Equity: start})
	cur := start
	for _, t := range closed {
		cur += t.RealizedPnl
		eq = append(eq, EquityPoint{
			Time: byID[t.ExitFillID].Time, TradeID: t.TradeID, ExitFillID: t.ExitFillID,
			PnL: t.RealizedPnl, Equity: cur,
		})
	}

	dd := make([]DrawdownPoint, len(eq))
	peak := eq[0].Equity
	maxCash := 0.0
	maxI := 0
	for i, p := range eq {
		if p.Equity > peak {
			peak = p.Equity
		}
		cash := peak - p.Equity
		d := DrawdownPoint{Time: p.Time, Peak: peak, Equity: p.Equity, DrawdownCash: cash}
		if peak > 0 {
			d.DrawdownFraction = defined(cash / peak)
		} else {
			d.DrawdownFraction = unavailable(UnavailableNonposPeak)
		}
		dd[i] = d
		if cash > maxCash {
			maxCash = cash
			maxI = i
		}
	}
	peakJ := 0
	for j := 0; j <= maxI; j++ {
		if eq[j].Equity == dd[maxI].Peak {
			peakJ = j
		}
	}

	ids := make([]string, len(incomplete))
	for i, t := range incomplete {
		ids[i] = t.TradeID
	}

	rep := Report{
		RunID:               led.RunID,
		StartingEquity:      start,
		EndingEquity:        cur,
		TotalReturnPercent:  (cur - start) / start * 100,
		Closed:              n,
		Incomplete:          len(incomplete),
		Wins:                wins,
		Losses:              losses,
		Breakeven:           be,
		IncompleteTradeIDs:  ids,
		NetRealizedPnl:      net,
		GrossProfit:         gp,
		GrossLoss:           gl,
		Equity:              eq,
		Drawdown:            dd,
		MaxDrawdownCash:     maxCash,
		MaxDrawdownFraction: dd[maxI].DrawdownFraction,
		PeakTime:            eq[peakJ].Time,
		PeakTradeID:         eq[peakJ].TradeID,
		PeakExitFillID:      eq[peakJ].ExitFillID,
		TroughTime:          eq[maxI].Time,
		TroughTradeID:       eq[maxI].TradeID,
		TroughExitFillID:    eq[maxI].ExitFillID,
	}
	if n == 0 {
		rep.WinRate = unavailable(UnavailableEmptyClosed)
		rep.AverageTrade = unavailable(UnavailableEmptyClosed)
		rep.Expectancy = unavailable(UnavailableEmptyClosed)
		rep.AverageRealizedR = unavailable(UnavailableEmptyClosed)
	} else {
		rep.WinRate = defined(float64(wins) / float64(n))
		avg := net / float64(n)
		rep.AverageTrade = defined(avg)
		rep.Expectancy = defined(avg)
		rep.AverageRealizedR = defined(sumR / float64(n))
	}
	if gl == 0 {
		rep.ProfitFactor = unavailable(UnavailableZeroGrossLoss)
	} else {
		rep.ProfitFactor = defined(gp / gl)
	}
	if wins == 0 {
		rep.AverageWin = unavailable(UnavailableEmptyWins)
	} else {
		rep.AverageWin = defined(sumWin / float64(wins))
	}
	if losses == 0 {
		rep.AverageLoss = unavailable(UnavailableEmptyLosses)
	} else {
		rep.AverageLoss = defined(sumLoss / float64(losses))
	}
	return rep, nil
}

func validateClosed(t Trade, byID map[string]Fill, fills []Fill) error {
	if t.TradeID == "" || t.EntryFillID == "" || t.ExitFillID == "" {
		return Reject{Code: ReasonInvalidClosedTrade}
	}
	if !finite(t.RealizedPnl) || !finite(t.RealizedR) || !finitePositive(t.Qty) || !finitePositive(t.PlannedR) {
		return Reject{Code: ReasonInvalidClosedTrade}
	}
	en, okE := byID[t.EntryFillID]
	ex, okX := byID[t.ExitFillID]
	if !okE || !okX {
		return Reject{Code: ReasonInvalidClosedTrade}
	}
	if en.TradeID != t.TradeID || ex.TradeID != t.TradeID {
		return Reject{Code: ReasonInconsistentFills}
	}
	if en.Role != FillEntry || ex.Role != FillExit {
		return Reject{Code: ReasonInconsistentFills}
	}
	if t.EntryFillID == t.ExitFillID {
		return Reject{Code: ReasonInvalidClosedTrade}
	}
	if len(fills) != 2 {
		return Reject{Code: ReasonInvalidClosedTrade}
	}
	return nil
}

func validateIncomplete(t Trade, byID map[string]Fill, fills []Fill) error {
	if t.TradeID == "" || t.EntryFillID == "" || t.ExitFillID != "" {
		return Reject{Code: ReasonInvalidIncomplete}
	}
	if t.RealizedPnl != 0 || t.RealizedR != 0 {
		return Reject{Code: ReasonInvalidIncomplete}
	}
	if len(fills) != 1 {
		return Reject{Code: ReasonInvalidIncomplete}
	}
	en, ok := byID[t.EntryFillID]
	if !ok {
		return Reject{Code: ReasonInvalidIncomplete}
	}
	if en.TradeID != t.TradeID {
		return Reject{Code: ReasonInconsistentFills}
	}
	if en.Role != FillEntry {
		return Reject{Code: ReasonInconsistentFills}
	}
	return nil
}
