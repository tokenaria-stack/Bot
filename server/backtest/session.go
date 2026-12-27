package backtest

import (
	"sync"

	"trading_bot/starbacktest"
)

// SessionCap is stored ledgers (every successful POST). PinCap is comparison overlays.
// Fail closed; no LRU; unpin does not free a ledger slot.
const (
	SessionCap = 8
	PinCap     = 4
)

type stored struct {
	ledger starbacktest.Ledger
	pack   Pack
}

type Session struct {
	mu      sync.Mutex
	byID    map[string]stored
	order   []string
	pins    []string
	ordinal int
}

type Headline struct {
	RunID               string            `json:"runId"`
	Ordinal             int               `json:"ordinal"`
	Pinned              bool              `json:"pinned"`
	PeriodFromMs        int64             `json:"periodFromMs"`
	PeriodToMs          int64             `json:"periodToMs"`
	PeriodPreset        string            `json:"periodPreset,omitempty"`
	WarmupFromMs        int64             `json:"warmupFromMs"`
	WarmupBars          int               `json:"warmupBars"`
	ExecutionFromMs     int64             `json:"executionFromMs"`
	ExecutionToMs       int64             `json:"executionToMs"`
	MembersBeforePeriod int               `json:"membersBeforePeriod"`
	MembersAfterPeriod  int               `json:"membersAfterPeriod"`
	ParentID            string            `json:"parentId,omitempty"`
	Spec                starbacktest.Spec `json:"spec"`
	Report              HeadlineReport    `json:"report"`
}

type HeadlineReport struct {
	RunID               string                `json:"runId"`
	StartingEquity      float64               `json:"startingEquity"`
	EndingEquity        float64               `json:"endingEquity"`
	TotalReturnPercent  float64               `json:"totalReturnPercent"`
	Closed              int                   `json:"closed"`
	Incomplete          int                   `json:"incomplete"`
	Wins                int                   `json:"wins"`
	Losses              int                   `json:"losses"`
	Breakeven           int                   `json:"breakeven"`
	NetRealizedPnl      float64               `json:"netRealizedPnl"`
	WinRate             starbacktest.Optional `json:"winRate"`
	ProfitFactor        starbacktest.Optional `json:"profitFactor"`
	Expectancy          starbacktest.Optional `json:"expectancy"`
	AverageRealizedR    starbacktest.Optional `json:"averageRealizedR"`
	MaxDrawdownCash     float64               `json:"maxDrawdownCash"`
	MaxDrawdownFraction starbacktest.Optional `json:"maxDrawdownFraction"`
}

type Snapshot struct {
	SessionOnly  bool       `json:"sessionOnly"`
	RunCount     int        `json:"runCount"`
	RunCapacity  int        `json:"runCapacity"`
	PinCount     int        `json:"pinCount"`
	PinCapacity  int        `json:"pinCapacity"`
	PinnedRunIDs []string   `json:"pinnedRunIds"`
	Runs         []Headline `json:"runs"`
}

type PinReply struct {
	RunID   string   `json:"runId"`
	Pinned  bool     `json:"pinned"`
	Session Snapshot `json:"session"`
}

type RunReply struct {
	Run    Pack `json:"run"`
	Pinned bool `json:"pinned"`
}

type InspectReply struct {
	RunID   string            `json:"runId"`
	TradeID string            `json:"tradeId"`
	View    starbacktest.View `json:"view"`
}

func (s *Session) commit(led starbacktest.Ledger, pack Pack) (Pack, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.byID == nil {
		s.byID = map[string]stored{}
	}
	if _, exists := s.byID[led.RunID]; exists {
		return Pack{}, Error{Code: "session_full", Message: "duplicate runId"}
	}
	if len(s.byID) >= SessionCap {
		return Pack{}, Error{Code: "session_full", Message: "session run limit"}
	}
	s.ordinal++
	pack.Ordinal = s.ordinal
	s.byID[led.RunID] = stored{ledger: led, pack: pack}
	s.order = append(s.order, led.RunID)
	return pack, nil
}

func (s *Session) Len() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.byID)
}

func (s *Session) PinCount() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.pins)
}

func (s *Session) Ledger(runID string) (starbacktest.Ledger, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	st, ok := s.byID[runID]
	if !ok {
		return starbacktest.Ledger{}, Error{Code: "missing_run", Message: "run not in session"}
	}
	return cloneLedger(st.ledger), nil
}

func (s *Session) Run(runID string) (RunReply, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	st, ok := s.byID[runID]
	if !ok {
		return RunReply{}, Error{Code: "missing_run", Message: "run not in session"}
	}
	return RunReply{Run: st.pack, Pinned: pinIndex(s.pins, runID) >= 0}, nil
}

func (s *Session) Snapshot() Snapshot {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.snapshotLocked()
}

func (s *Session) Pin(runID string) (PinReply, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.byID[runID]; !ok {
		return PinReply{}, Error{Code: "missing_run", Message: "run not in session"}
	}
	if pinIndex(s.pins, runID) >= 0 {
		return PinReply{RunID: runID, Pinned: true, Session: s.snapshotLocked()}, nil
	}
	if len(s.pins) >= PinCap {
		return PinReply{}, Error{Code: "pin_full", Message: "pin limit"}
	}
	s.pins = append(s.pins, runID)
	return PinReply{RunID: runID, Pinned: true, Session: s.snapshotLocked()}, nil
}

type DeleteReply struct {
	RunID   string   `json:"runId"`
	Deleted bool     `json:"deleted"`
	Session Snapshot `json:"session"`
}

func (s *Session) Delete(runID string) (DeleteReply, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.byID[runID]; !ok {
		return DeleteReply{}, Error{Code: "missing_run", Message: "run not in session"}
	}
	delete(s.byID, runID)
	s.order = removeID(s.order, runID)
	if i := pinIndex(s.pins, runID); i >= 0 {
		s.pins = append(s.pins[:i], s.pins[i+1:]...)
	}
	return DeleteReply{RunID: runID, Deleted: true, Session: s.snapshotLocked()}, nil
}

func removeID(ids []string, id string) []string {
	out := make([]string, 0, len(ids))
	for _, x := range ids {
		if x != id {
			out = append(out, x)
		}
	}
	return out
}

func (s *Session) Unpin(runID string) (PinReply, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.byID[runID]; !ok {
		return PinReply{}, Error{Code: "missing_run", Message: "run not in session"}
	}
	if i := pinIndex(s.pins, runID); i >= 0 {
		s.pins = append(s.pins[:i], s.pins[i+1:]...)
	}
	return PinReply{RunID: runID, Pinned: false, Session: s.snapshotLocked()}, nil
}

func (s *Session) snapshotLocked() Snapshot {
	pins := append([]string(nil), s.pins...)
	runs := make([]Headline, 0, len(s.order))
	for _, id := range s.order {
		st := s.byID[id]
		runs = append(runs, headline(st.pack, pinIndex(s.pins, id) >= 0))
	}
	return Snapshot{
		SessionOnly:  true,
		RunCount:     len(s.byID),
		RunCapacity:  SessionCap,
		PinCount:     len(s.pins),
		PinCapacity:  PinCap,
		PinnedRunIDs: pins,
		Runs:         runs,
	}
}

func headline(p Pack, pinned bool) Headline {
	r := p.Report
	return Headline{
		RunID: p.RunID, Ordinal: p.Ordinal, Pinned: pinned,
		PeriodFromMs: p.PeriodFromMs, PeriodToMs: p.PeriodToMs, PeriodPreset: p.PeriodPreset,
		WarmupFromMs: p.WarmupFromMs, WarmupBars: p.WarmupBars,
		ExecutionFromMs: p.ExecutionFromMs, ExecutionToMs: p.ExecutionToMs,
		MembersBeforePeriod: p.MembersBeforePeriod, MembersAfterPeriod: p.MembersAfterPeriod,
		ParentID: p.ParentID, Spec: p.Spec,
		Report: HeadlineReport{
			RunID: r.RunID, StartingEquity: r.StartingEquity, EndingEquity: r.EndingEquity,
			TotalReturnPercent: r.TotalReturnPercent, Closed: r.Closed, Incomplete: r.Incomplete,
			Wins: r.Wins, Losses: r.Losses, Breakeven: r.Breakeven, NetRealizedPnl: r.NetRealizedPnl,
			WinRate: r.WinRate, ProfitFactor: r.ProfitFactor, Expectancy: r.Expectancy,
			AverageRealizedR: r.AverageRealizedR, MaxDrawdownCash: r.MaxDrawdownCash,
			MaxDrawdownFraction: r.MaxDrawdownFraction,
		},
	}
}

func pinIndex(pins []string, id string) int {
	for i, p := range pins {
		if p == id {
			return i
		}
	}
	return -1
}

func InspectRun(sess *Session, runID, tradeID string) (InspectReply, error) {
	led, err := sess.Ledger(runID)
	if err != nil {
		return InspectReply{}, err
	}
	view, err := starbacktest.Inspect(led, tradeID)
	if err != nil {
		if ir, ok := err.(starbacktest.InspectReject); ok {
			return InspectReply{}, Error{Code: ir.Code, Message: err.Error()}
		}
		return InspectReply{}, Error{Code: "inspect", Message: err.Error()}
	}
	return InspectReply{RunID: runID, TradeID: tradeID, View: view}, nil
}

func Status(err error) int {
	be, ok := err.(Error)
	if !ok {
		return 400
	}
	switch be.Code {
	case "missing_run", starbacktest.InspectMissingTrade:
		return 404
	case "session_full", "pin_full":
		return 409
	case starbacktest.InspectDuplicateTrade, starbacktest.InspectInconsistentTrade,
		starbacktest.InspectMissingSignal, starbacktest.InspectInconsistentSignal,
		starbacktest.ReasonInconsistentFills, starbacktest.ReasonInvalidClosedTrade,
		starbacktest.ReasonInvalidIncomplete, starbacktest.ReasonUnknownTradeStatus:
		return 409
	default:
		return 400
	}
}
