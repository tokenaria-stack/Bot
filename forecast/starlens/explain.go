package starlens

import (
	"fmt"
	"math"
)

// Clause verdicts for one Star. Membership still uses holds: only pass is a hold.
const (
	VerdictPass        = "pass"
	VerdictFail        = "fail"
	VerdictUnavailable = "unavailable"
)

// ClauseView is one clause and that Star's explanation of it.
type ClauseView struct {
	Clause Clause        `json:"clause"`
	Result string        `json:"result"`
	Event  *ExtremeEvent `json:"event,omitempty"`
}

// InParent is true when the row's StarRef is a parent member.
func InParent(parent Population, row Row) bool {
	ref := row.Ref()
	for _, m := range parent.Members {
		if m.Index == ref.Index && m.DecisionAt == ref.DecisionAt && m.Side == ref.Side {
			return true
		}
	}
	return false
}

// Explain reports pass, fail, or unavailable for each clause on one row.
// It does not change membership. holds still treats unavailable observations as fail.
func Explain(row Row, clauses []Clause) ([]ClauseView, error) {
	return ExplainSource(row, clauses, nil)
}

// ExplainSource is Explain with a closed RSX series for Fast/Steps.
func ExplainSource(row Row, clauses []Clause, src ClosedRSXSource) ([]ClauseView, error) {
	if err := requireClosedRSX(clauses, src); err != nil {
		return nil, err
	}
	out := make([]ClauseView, 0, len(clauses))
	for i := range clauses {
		if err := clauses[i].validate(); err != nil {
			return nil, err
		}
		result, rec, err := clauses[i].explainSource(row, src)
		if err != nil {
			return nil, err
		}
		out = append(out, ClauseView{Clause: clauses[i], Result: result, Event: rec})
	}
	return out, nil
}

func (c Clause) explain(row Row) (string, error) {
	result, _, err := c.explainSource(row, nil)
	return result, err
}

func (c Clause) explainSource(row Row, src ClosedRSXSource) (string, *ExtremeEvent, error) {
	if c.isExtreme() {
		return c.extremeVerdict(row, src)
	}
	if c.Kind == KindRSXCross50 {
		return c.cross50Verdict(row, src)
	}
	if c.isFractalDiv() {
		return c.fractalDivVerdict(row, src)
	}
	result, err := c.explainPlain(row)
	return result, nil, err
}

func (c Clause) explainPlain(row Row) (string, error) {
	switch c.Kind {
	case KindContinuous:
		n, ok := row.Number(c.Field)
		if !ok {
			return "", fmt.Errorf("starlens: continuous field %q", c.Field)
		}
		if !n.OK {
			return VerdictUnavailable, nil
		}
		holds, err := holdContinuous(n, c.Cmp, c.Bound)
		if err != nil {
			return "", err
		}
		if holds {
			return VerdictPass, nil
		}
		return VerdictFail, nil
	case KindR:
		state, err := row.level(c.Level)
		if err != nil {
			return "", err
		}
		if state == NoR {
			return VerdictUnavailable, nil
		}
		holds, err := c.holds(row)
		if err != nil {
			return "", err
		}
		if holds {
			return VerdictPass, nil
		}
		return VerdictFail, nil
	case KindStatus:
		holds, err := statusMatches(c.Status, row.Status)
		if err != nil {
			return "", err
		}
		if holds {
			return VerdictPass, nil
		}
		return VerdictFail, nil
	case KindSide:
		if row.Side != "up" && row.Side != "down" {
			return VerdictUnavailable, nil
		}
		if row.Side == c.Side {
			return VerdictPass, nil
		}
		return VerdictFail, nil
	case KindStop:
		if row.Stop == NoStop {
			return VerdictUnavailable, nil
		}
		holds, err := c.holds(row)
		if err != nil {
			return "", err
		}
		if holds {
			return VerdictPass, nil
		}
		return VerdictFail, nil
	case KindSameDirection:
		n, ok := row.Number(c.Field)
		if !ok {
			return "", fmt.Errorf("starlens: same_direction field %q", c.Field)
		}
		if !n.OK || math.IsNaN(n.Value) || math.IsInf(n.Value, 0) {
			return VerdictUnavailable, nil
		}
		if row.Side != "up" && row.Side != "down" {
			return VerdictUnavailable, nil
		}
		holds, err := holdSameDirection(row, c.Field)
		if err != nil {
			return "", err
		}
		if holds {
			return VerdictPass, nil
		}
		return VerdictFail, nil
	default:
		return "", fmt.Errorf("starlens: clause kind %q", c.Kind)
	}
}
