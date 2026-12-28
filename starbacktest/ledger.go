package starbacktest

import "trading_bot/forecast/starlens"

const (
	TriggerStar = "star"

	SideLong  = "long"
	SideShort = "short"

	FillEntry = "entry"
	FillExit  = "exit"

	StatusClosed         = "closed"
	StatusOpenIncomplete = "open_incomplete"

	SkipNoFill          = "no_fill"
	SkipNoQty           = "no_qty"
	SkipIgnoredOpen     = "ignored_open"
	SkipNoStructure     = "no_structure"
	SkipNoATR           = "no_atr"
	SkipNoEntry         = "no_entry"
	SkipInvalidGeometry = "invalid_geometry"

	ExitStop        = "stop"
	ExitTarget      = "target"
	ExitUnavailable = "unavailable"
	ExitTime        = "time"

	IncompleteDataEnd    = "data_end"
	IncompletePrimaryGap = "primary_gap"
)

type Trigger struct {
	Type        string           `json:"type"`
	Ref         starlens.StarRef `json:"ref"`
	KnownAt     int64            `json:"knownAt"`
	SignalPrice float64          `json:"signalPrice"`
}

type Signal struct {
	SignalID string  `json:"signalId"`
	RunID    string  `json:"runId"`
	Trigger  Trigger `json:"trigger"`
	SkipCode string  `json:"skipCode,omitempty"`
	TradeID  string  `json:"tradeId,omitempty"`
}

type Trade struct {
	TradeID          string  `json:"tradeId"`
	RunID            string  `json:"runId"`
	SignalID         string  `json:"signalId"`
	Side             string  `json:"side"`
	Qty              float64 `json:"qty"`
	Status           string  `json:"status"`
	GeometryEntry    float64 `json:"geometryEntry"`
	StopPrice        float64 `json:"stopPrice"`
	TPPrice          float64 `json:"tpPrice"`
	PlannedR         float64 `json:"plannedR"`
	TargetR          int     `json:"targetR"`
	EntryFillID      string  `json:"entryFillId"`
	ExitFillID       string  `json:"exitFillId,omitempty"`
	ExitReason       string  `json:"exitReason,omitempty"`
	IncompleteReason string  `json:"incompleteReason,omitempty"`
	RealizedPnl      float64 `json:"realizedPnl,omitempty"`
	RealizedR        float64 `json:"realizedR,omitempty"`
	MAEPrice         float64 `json:"maePrice"`
	MFEPrice         float64 `json:"mfePrice"`
	MAEAt            int64   `json:"maeAt,omitempty"`
	MFEAt            int64   `json:"mfeAt,omitempty"`
}

type Fill struct {
	FillID      string  `json:"fillId"`
	TradeID     string  `json:"tradeId"`
	Role        string  `json:"role"`
	Time        int64   `json:"time"`
	RefPrice    float64 `json:"refPrice"`
	SlippageBps float64 `json:"slippageBps"`
	Price       float64 `json:"price"`
	Qty         float64 `json:"qty"`
	Notional    float64 `json:"notional"`
	TakerRate   float64 `json:"takerRate"`
	FeeCash     float64 `json:"feeCash"`
}

type Ledger struct {
	RunID   string   `json:"runId"`
	Spec    Spec     `json:"spec"`
	Signals []Signal `json:"signals"`
	Trades  []Trade  `json:"trades"`
	Fills   []Fill   `json:"fills"`
}
