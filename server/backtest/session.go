package backtest

import (
	"sync"

	"trading_bot/starbacktest"
)

// SessionCap is current plus at most four later pins. No silent eviction.
const SessionCap = 8

type stored struct {
	ledger starbacktest.Ledger
	pack   Pack
}

type Session struct {
	mu      sync.Mutex
	byID    map[string]stored
	order   []string
	ordinal int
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
