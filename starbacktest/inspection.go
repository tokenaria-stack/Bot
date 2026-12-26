package starbacktest

import "trading_bot/forecast/starlens"

const (
	InspectMissingTrade       = "missing_trade"
	InspectDuplicateTrade     = "duplicate_trade"
	InspectMissingSignal      = "missing_signal"
	InspectInconsistentSignal = "inconsistent_signal"
	InspectInconsistentTrade  = "inconsistent_trade"
	InspectNotClosed          = "not_closed"
	InspectMAEAtUnset         = "mae_at_unset"
	InspectMFEAtUnset         = "mfe_at_unset"
)

// InspectReject is a fail-closed inspection refusal. There is no View body.
type InspectReject struct {
	Code string
}

func (r InspectReject) Error() string {
	return "starbacktest inspect: " + r.Code
}

// OptionalTime is a defined 15m open time or an unset clock (never inferred).
type OptionalTime struct {
	Value       *int64 `json:"value,omitempty"`
	Unavailable string `json:"unavailable,omitempty"`
}

// View is a read-only projection of one ledger trade (BACKTESTER-V1-INSPECTION-CONTRACT).
type View struct {
	TradeID           string           `json:"tradeId"`
	SignalID          string           `json:"signalId"`
	RunID             string           `json:"runId"`
	StarRef           starlens.StarRef `json:"starRef"`
	TriggerType       string           `json:"triggerType"`
	KnownAt           int64            `json:"knownAt"`
	SignalPrice       float64          `json:"signalPrice"`
	Symbol            string           `json:"symbol"`
	ExecutionInterval string           `json:"executionInterval"`
	MembershipID      string           `json:"membershipId,omitempty"`
	ParentID          string           `json:"parentId,omitempty"`
	TakerRate         float64          `json:"takerRate"`
	EntrySlippageBps  float64          `json:"entrySlippageBps"`
	ExitSlippageBps   float64          `json:"exitSlippageBps"`
	Side              string           `json:"side"`
	GeometryEntry     float64          `json:"geometryEntry"`
	Entry             Fill             `json:"entry"`
	StopPrice         float64          `json:"stopPrice"`
	TargetR           int              `json:"targetR"`
	PlannedR          float64          `json:"plannedR"`
	TPPrice           float64          `json:"tpPrice"`
	Exit              *Fill            `json:"exit,omitempty"`
	ExitReason        string           `json:"exitReason,omitempty"`
	ExitUnavailable   string           `json:"exitUnavailable,omitempty"`
	IncompleteReason  string           `json:"incompleteReason,omitempty"`
	Status            string           `json:"status"`
	RealizedPnl       Optional         `json:"realizedPnl"`
	RealizedR         Optional         `json:"realizedR"`
	MAEPrice          float64          `json:"maePrice"`
	MFEPrice          float64          `json:"mfePrice"`
	MAEAt             OptionalTime     `json:"maeAt"`
	MFEAt             OptionalTime     `json:"mfeAt"`
}

// Inspect explains one existing ledger trade by lookup and copy.
// It does not replay execution, call Project, or evaluate Lens.
//
// Error precedence (first match wins; scans are full-slice, not first-hit):
//  1. missing_trade / duplicate_trade
//  2. inconsistent_trade (RunID, TargetR)
//  3. unknown_trade_status
//  4. inconsistent_fills (duplicate FillID anywhere on the ledger)
//  5. missing_signal
//  6. inconsistent_signal (duplicate SignalID, skip, TradeID/RunID)
//  7. status rules: invalid_closed_trade / invalid_incomplete_trade
//     before fill identity; then inconsistent_fills for TradeID/Role mismatch
func Inspect(led Ledger, tradeID string) (View, error) {
	if tradeID == "" {
		return View{}, InspectReject{Code: InspectMissingTrade}
	}
	var matches []Trade
	for _, t := range led.Trades {
		if t.TradeID == tradeID {
			matches = append(matches, t)
		}
	}
	if len(matches) == 0 {
		return View{}, InspectReject{Code: InspectMissingTrade}
	}
	if len(matches) > 1 {
		return View{}, InspectReject{Code: InspectDuplicateTrade}
	}
	tr := matches[0]

	if tr.RunID != led.RunID {
		return View{}, InspectReject{Code: InspectInconsistentTrade}
	}
	if tr.TargetR != led.Spec.TargetR {
		return View{}, InspectReject{Code: InspectInconsistentTrade}
	}

	switch tr.Status {
	case StatusClosed, StatusOpenIncomplete:
	default:
		return View{}, InspectReject{Code: ReasonUnknownTradeStatus}
	}

	fillByID, perTrade, err := inspectFillIndex(led.Fills)
	if err != nil {
		return View{}, err
	}

	sig, err := inspectSignal(led, tr)
	if err != nil {
		return View{}, err
	}

	switch tr.Status {
	case StatusClosed:
		if err := inspectValidateClosed(tr, fillByID, perTrade[tr.TradeID]); err != nil {
			return View{}, err
		}
	case StatusOpenIncomplete:
		if err := inspectValidateIncomplete(tr, fillByID, perTrade[tr.TradeID]); err != nil {
			return View{}, err
		}
	}

	return assembleView(led, tr, sig, fillByID), nil
}

func inspectFillIndex(fills []Fill) (map[string]Fill, map[string][]Fill, error) {
	byID := map[string]Fill{}
	perTrade := map[string][]Fill{}
	seen := map[string]int{}
	for _, f := range fills {
		if f.FillID == "" {
			return nil, nil, InspectReject{Code: ReasonInconsistentFills}
		}
		seen[f.FillID]++
		perTrade[f.TradeID] = append(perTrade[f.TradeID], f)
	}
	for id, n := range seen {
		if n > 1 {
			return nil, nil, InspectReject{Code: ReasonInconsistentFills}
		}
		for _, f := range fills {
			if f.FillID == id {
				byID[id] = f
				break
			}
		}
	}
	return byID, perTrade, nil
}

func inspectSignal(led Ledger, tr Trade) (Signal, error) {
	if tr.SignalID == "" {
		return Signal{}, InspectReject{Code: InspectMissingSignal}
	}
	var found []Signal
	for _, s := range led.Signals {
		if s.SignalID == tr.SignalID {
			found = append(found, s)
		}
	}
	if len(found) == 0 {
		return Signal{}, InspectReject{Code: InspectMissingSignal}
	}
	if len(found) > 1 {
		return Signal{}, InspectReject{Code: InspectInconsistentSignal}
	}
	sig := found[0]
	if sig.SkipCode != "" || sig.TradeID != tr.TradeID || sig.RunID != led.RunID || sig.RunID != tr.RunID {
		return Signal{}, InspectReject{Code: InspectInconsistentSignal}
	}
	return sig, nil
}

func inspectValidateClosed(t Trade, byID map[string]Fill, fills []Fill) error {
	if t.EntryFillID == "" || t.ExitFillID == "" || t.EntryFillID == t.ExitFillID {
		return InspectReject{Code: ReasonInvalidClosedTrade}
	}
	if t.IncompleteReason != "" {
		return InspectReject{Code: ReasonInvalidClosedTrade}
	}
	if !finite(t.RealizedPnl) || !finite(t.RealizedR) || !finitePositive(t.Qty) || !finitePositive(t.PlannedR) {
		return InspectReject{Code: ReasonInvalidClosedTrade}
	}
	en, okE := byID[t.EntryFillID]
	ex, okX := byID[t.ExitFillID]
	if !okE || !okX {
		return InspectReject{Code: ReasonInvalidClosedTrade}
	}
	if en.TradeID != t.TradeID || ex.TradeID != t.TradeID {
		return InspectReject{Code: ReasonInconsistentFills}
	}
	if en.Role != FillEntry || ex.Role != FillExit {
		return InspectReject{Code: ReasonInconsistentFills}
	}
	if len(fills) != 2 {
		return InspectReject{Code: ReasonInvalidClosedTrade}
	}
	if en.Qty != t.Qty || ex.Qty != t.Qty {
		return InspectReject{Code: ReasonInvalidClosedTrade}
	}
	return nil
}

func inspectValidateIncomplete(t Trade, byID map[string]Fill, fills []Fill) error {
	if t.EntryFillID == "" || t.ExitFillID != "" {
		return InspectReject{Code: ReasonInvalidIncomplete}
	}
	if t.ExitReason != "" {
		return InspectReject{Code: ReasonInvalidIncomplete}
	}
	if t.IncompleteReason != IncompleteDataEnd && t.IncompleteReason != IncompletePrimaryGap {
		return InspectReject{Code: ReasonInvalidIncomplete}
	}
	if t.RealizedPnl != 0 || t.RealizedR != 0 {
		return InspectReject{Code: ReasonInvalidIncomplete}
	}
	if !finitePositive(t.Qty) || !finitePositive(t.PlannedR) {
		return InspectReject{Code: ReasonInvalidIncomplete}
	}
	if len(fills) != 1 {
		return InspectReject{Code: ReasonInvalidIncomplete}
	}
	en, ok := byID[t.EntryFillID]
	if !ok {
		return InspectReject{Code: ReasonInvalidIncomplete}
	}
	if en.TradeID != t.TradeID {
		return InspectReject{Code: ReasonInconsistentFills}
	}
	if en.Role != FillEntry {
		return InspectReject{Code: ReasonInconsistentFills}
	}
	if en.Qty != t.Qty {
		return InspectReject{Code: ReasonInvalidIncomplete}
	}
	return nil
}

func assembleView(led Ledger, tr Trade, sig Signal, byID map[string]Fill) View {
	entry := byID[tr.EntryFillID]
	v := View{
		TradeID:           tr.TradeID,
		SignalID:          tr.SignalID,
		RunID:             led.RunID,
		StarRef:           sig.Trigger.Ref,
		TriggerType:       sig.Trigger.Type,
		KnownAt:           sig.Trigger.KnownAt,
		SignalPrice:       sig.Trigger.SignalPrice,
		Symbol:            led.Spec.Symbol,
		ExecutionInterval: led.Spec.ExecutionInterval,
		MembershipID:      led.Spec.MembershipID,
		ParentID:          led.Spec.ParentID,
		TakerRate:         led.Spec.TakerRate,
		EntrySlippageBps:  led.Spec.EntrySlippageBps,
		ExitSlippageBps:   led.Spec.ExitSlippageBps,
		Side:              tr.Side,
		GeometryEntry:     tr.GeometryEntry,
		Entry:             entry,
		StopPrice:         tr.StopPrice,
		TargetR:           tr.TargetR,
		PlannedR:          tr.PlannedR,
		TPPrice:           tr.TPPrice,
		Status:            tr.Status,
		MAEPrice:          tr.MAEPrice,
		MFEPrice:          tr.MFEPrice,
		MAEAt:             inspectTime(tr.MAEAt, InspectMAEAtUnset),
		MFEAt:             inspectTime(tr.MFEAt, InspectMFEAtUnset),
	}
	if tr.Status == StatusClosed {
		ex := byID[tr.ExitFillID]
		v.Exit = &ex
		v.ExitReason = tr.ExitReason
		v.RealizedPnl = defined(tr.RealizedPnl)
		v.RealizedR = defined(tr.RealizedR)
	} else {
		v.ExitUnavailable = InspectNotClosed
		v.IncompleteReason = tr.IncompleteReason
		v.RealizedPnl = unavailable(InspectNotClosed)
		v.RealizedR = unavailable(InspectNotClosed)
	}
	return v
}

func inspectTime(at int64, unset string) OptionalTime {
	if at == 0 {
		return OptionalTime{Unavailable: unset}
	}
	x := at
	return OptionalTime{Value: &x}
}
