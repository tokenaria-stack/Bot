package starlens

import "fmt"

// ClosedRSXSeries is one closed Jurik RSX column with bar open/close times.
type ClosedRSXSeries struct {
	Opens  []int64
	Closes []int64
	RSX    []float64
}

// ClosedRSXSource supplies certified closed RSX for one event interval.
type ClosedRSXSource interface {
	Series(interval string) (ClosedRSXSeries, error)
}

func ClausesNeedClosedRSX(clauses []Clause) bool {
	for i := range clauses {
		if clauses[i].isExtreme() || clauses[i].Kind == KindRSXCross50 {
			return true
		}
	}
	return false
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
