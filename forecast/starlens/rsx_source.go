package starlens

import (
	"fmt"
	"sync"

	"trading_bot/indicators"
)

// ClosedRSXSeries is one closed Jurik RSX column with bar open/close times.
type ClosedRSXSeries struct {
	Opens        []int64
	Closes       []int64
	RSX          []float64
	BarHigh      []float64
	BarLow       []float64
	BarClose     []float64
	Prices       []float64
	FractalFacts []indicators.IndicatorFactEvent
	// fractalPrep is shared across Series() value copies so the confirmation
	// index is built once per certified series, not once per Star.
	fractalPrep *fractalDivPrep
}

type fractalDivPrep struct {
	once sync.Once
	idx  *fractalDivIndex
}

// ClosedRSXSource supplies certified closed RSX for one event interval.
type ClosedRSXSource interface {
	Series(interval string) (ClosedRSXSeries, error)
}

func ClausesNeedClosedRSX(clauses []Clause) bool {
	for i := range clauses {
		if clauses[i].needsClosedRSX() {
			return true
		}
	}
	return false
}

func (c Clause) needsClosedRSX() bool {
	return c.isExtreme() || c.Kind == KindRSXCross50 || c.isFractalDiv()
}

func requireClosedRSX(clauses []Clause, src ClosedRSXSource) error {
	if !ClausesNeedClosedRSX(clauses) {
		return nil
	}
	if src == nil {
		return fmt.Errorf("starlens: closed rsx source is required")
	}
	return nil
}

// eventAgeEligible is the Lens event-age contract: 0 <= T-E <= N.
// E is ConfirmedAt. Age 0 is the confirmation bar. N counts subsequent bars.
// The eligible window is N+1 bars (E through E+N). Age is never a stand-in
// for missing data.
func eventAgeEligible(age, n int) bool {
	return age >= 0 && age <= n
}
