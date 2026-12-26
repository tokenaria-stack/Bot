package starbacktest

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math"

	"trading_bot/forecast/starlens"
)

const (
	Interval15m = "15m"

	SizingFixedQty     = "fixedQty"
	SizingRiskFraction = "riskFraction"

	ConcurrentIgnore      = "ignore"
	ConcurrentIndependent = "independent"

	MarketUSDMfutures = "usd-m"
)

// Spec is the immutable run snapshot (BACKTESTER-V1-CONTRACT §3).
type Spec struct {
	Symbol            string
	Market            string
	ExecutionInterval string
	MembershipID      string
	ParentID          string
	TargetR           int
	SizingMode        string
	Qty               float64
	RiskFraction      float64
	StartingEquity    float64
	ConcurrentMode    string
	TakerRate         float64
	EntrySlippageBps  float64
	ExitSlippageBps   float64
	DataFromMs        int64
	DataToMs          int64
}

func (s Spec) validate() error {
	if s.Symbol == "" {
		return fmt.Errorf("starbacktest: symbol")
	}
	if s.ExecutionInterval != Interval15m {
		return fmt.Errorf("starbacktest: execution interval %q", s.ExecutionInterval)
	}
	if s.TargetR != 1 && s.TargetR != 2 && s.TargetR != 3 {
		return fmt.Errorf("starbacktest: targetR %d", s.TargetR)
	}
	switch s.SizingMode {
	case SizingFixedQty:
		if !finitePositive(s.Qty) {
			return fmt.Errorf("starbacktest: qty")
		}
	case SizingRiskFraction:
		if !finitePositive(s.RiskFraction) || !finitePositive(s.StartingEquity) {
			return fmt.Errorf("starbacktest: riskFraction/startingEquity")
		}
	default:
		return fmt.Errorf("starbacktest: sizing %q", s.SizingMode)
	}
	switch s.ConcurrentMode {
	case ConcurrentIgnore, ConcurrentIndependent:
	default:
		return fmt.Errorf("starbacktest: concurrent %q", s.ConcurrentMode)
	}
	if !finiteNonNeg(s.TakerRate) || !finiteNonNeg(s.EntrySlippageBps) || !finiteNonNeg(s.ExitSlippageBps) {
		return fmt.Errorf("starbacktest: cost")
	}
	return nil
}

func snapshotID(s Spec, members []starlens.StarRef) (string, error) {
	body, err := json.Marshal(struct {
		Spec    Spec
		Members []starlens.StarRef
	}{s, members})
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(body)
	return hex.EncodeToString(sum[:]), nil
}

func finitePositive(v float64) bool {
	return finite(v) && v > 0
}

func finiteNonNeg(v float64) bool {
	return finite(v) && v >= 0
}

func finite(v float64) bool {
	return !math.IsNaN(v) && !math.IsInf(v, 0)
}
