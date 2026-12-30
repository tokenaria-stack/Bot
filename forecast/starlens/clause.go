package starlens

import (
	"fmt"
	"math"
)

// Clause kinds. They are not one equality test.
const (
	KindContinuous      = "continuous"
	KindR               = "r"
	KindStatus          = "status"
	KindSide            = "side"
	KindStop            = "stop"
	KindSameDirection   = "same_direction"
	KindRSXExtremeFast  = "rsx_extreme_fast"
	KindRSXExtremeMed   = "rsx_extreme_med"
	KindRSXExtremeSteps = "rsx_extreme_steps"
	KindRSXCross50      = "rsx_cross50"
	KindRSXDivFractalA  = "rsx_div_fractal_a"
	KindRSXDivFractalB  = "rsx_div_fractal_b"
	KindRSXDivFractalC  = "rsx_div_fractal_c"
)

// Comparisons for a continuous threshold.
const (
	CmpGT  = ">"
	CmpGTE = ">="
	CmpLT  = "<"
	CmpLTE = "<="
)

// Clause is one typed restriction.
// A continuous bound of zero is a real bound, so the field is always stored.
type Clause struct {
	Kind   string  `json:"kind"`
	Field  string  `json:"field,omitempty"`
	Cmp    string  `json:"cmp,omitempty"`
	Bound  float64 `json:"bound"`
	Level  int     `json:"level,omitempty"`
	State  string  `json:"state,omitempty"`
	Status string  `json:"status,omitempty"`
	Side   string  `json:"side,omitempty"`

	Interval         string   `json:"interval,omitempty"`
	Direction        string   `json:"direction,omitempty"`
	Dwell            int      `json:"dwell,omitempty"`
	N                int      `json:"n,omitempty"`
	SearchBars       int      `json:"searchBars,omitempty"`
	MinStepDelta     *float64 `json:"minStepDelta,omitempty"`
	PauseSlope       *float64 `json:"pauseSlope,omitempty"`
	MinRetraceDelta  *float64 `json:"minRetraceDelta,omitempty"`
	PostExitBars     int      `json:"postExitBars,omitempty"`
	BreakStrength    *float64 `json:"breakStrength,omitempty"`
	MinBarsToExit    int      `json:"minBarsToExit,omitempty"`
	RequireExitAccel bool     `json:"requireExitAccel,omitempty"`
}

// Continuous is a threshold on one outcome field.
// Rows that are not observable under that field's rule fail it.
func Continuous(field, cmp string, bound float64) Clause {
	return Clause{Kind: KindContinuous, Field: field, Cmp: cmp, Bound: bound}
}

// REvent is 1R / 0.15, 2R / 0.15, or 3R / 0.15.
// state is "reached" or "not_reached".
// NoR satisfies neither.
func REvent(level int, state string) Clause {
	return Clause{Kind: KindR, Level: level, State: state}
}

// Status is one stored status or one discovery word.
func Status(status string) Clause {
	return Clause{Kind: KindStatus, Status: status}
}

// Side is "up" or "down".
func Side(side string) Clause {
	return Clause{Kind: KindSide, Side: side}
}

// SameDirection passes when the Star side and one continuous field have the same sign.
// Up is +1. Down is -1. The test is sideSign * value > 0.
// Missing, zero, non-finite, and an unknown side fail. They are not errors.
func SameDirection(field string) Clause {
	return Clause{Kind: KindSameDirection, Field: field}
}

// StopEvent is "touched" or "not_touched" for the 0.15 stop.
// NoStop satisfies neither.
func StopEvent(state string) Clause {
	return Clause{Kind: KindStop, State: state}
}

func (c Clause) validate() error {
	switch c.Kind {
	case KindContinuous:
		if _, ok := knownField(c.Field); !ok {
			return fmt.Errorf("starlens: continuous field %q", c.Field)
		}
		switch c.Cmp {
		case CmpGT, CmpGTE, CmpLT, CmpLTE:
		default:
			return fmt.Errorf("starlens: comparison %q", c.Cmp)
		}
	case KindR:
		if c.Level < 1 || c.Level > 3 {
			return fmt.Errorf("starlens: R level %d", c.Level)
		}
		if c.State != "reached" && c.State != "not_reached" {
			return fmt.Errorf("starlens: R state %q", c.State)
		}
	case KindStatus:
		if _, err := statusMatches(c.Status, "SURVIVED_WINDOW"); err != nil {
			return err
		}
	case KindSide:
		if c.Side != "up" && c.Side != "down" {
			return fmt.Errorf("starlens: side %q", c.Side)
		}
	case KindStop:
		if c.State != "touched" && c.State != "not_touched" {
			return fmt.Errorf("starlens: stop state %q", c.State)
		}
	case KindSameDirection:
		if _, ok := knownField(c.Field); !ok {
			return fmt.Errorf("starlens: same_direction field %q", c.Field)
		}
	case KindRSXExtremeFast, KindRSXExtremeMed, KindRSXExtremeSteps:
		return c.validateExtreme()
	case KindRSXCross50:
		return c.validateCross50()
	case KindRSXDivFractalA, KindRSXDivFractalB, KindRSXDivFractalC:
		return c.validateFractalDiv()
	default:
		return fmt.Errorf("starlens: clause kind %q", c.Kind)
	}
	return nil
}

func knownField(field string) (struct{}, bool) {
	if _, ok := continuousIDs[field]; ok {
		return struct{}{}, true
	}
	return struct{}{}, false
}

func holdContinuous(n Observed, cmp string, bound float64) (bool, error) {
	if !n.OK {
		return false, nil
	}
	switch cmp {
	case CmpGT:
		return n.Value > bound, nil
	case CmpGTE:
		return n.Value >= bound, nil
	case CmpLT:
		return n.Value < bound, nil
	case CmpLTE:
		return n.Value <= bound, nil
	default:
		return false, fmt.Errorf("starlens: comparison %q", cmp)
	}
}

// key groups clauses that are the same picture.
// Every clause on field X is X's own clause.
func (c Clause) key() string {
	switch c.Kind {
	case KindContinuous:
		return "n:" + c.Field
	case KindR:
		return fmt.Sprintf("r:%d", c.Level)
	case KindStatus:
		return "status"
	case KindSide:
		return "side"
	case KindStop:
		return "stop"
	case KindSameDirection:
		return "d:" + c.Field
	case KindRSXExtremeFast:
		return fmt.Sprintf("fast:%s:%d:%d:%d", c.Interval, c.Dwell, c.N, c.SearchBars)
	case KindRSXExtremeMed:
		return fmt.Sprintf("med:%s:%d:%d:%d", c.Interval, c.Dwell, c.N, c.SearchBars)
	case KindRSXCross50:
		return fmt.Sprintf("cross50:%s:%d", c.Interval, c.N)
	case KindRSXDivFractalA:
		return fmt.Sprintf("fractA:%s:%d", c.Interval, c.N)
	case KindRSXDivFractalB:
		return fmt.Sprintf("fractB:%s:%d", c.Interval, c.N)
	case KindRSXDivFractalC:
		return fmt.Sprintf("fractC:%s:%d", c.Interval, c.N)
	case KindRSXExtremeSteps:
		ms, ps, mr := 0.0, 0.0, 0.0
		if c.MinStepDelta != nil {
			ms = *c.MinStepDelta
		}
		if c.PauseSlope != nil {
			ps = *c.PauseSlope
		}
		if c.MinRetraceDelta != nil {
			mr = *c.MinRetraceDelta
		}
		bs := 0.0
		if c.BreakStrength != nil {
			bs = *c.BreakStrength
		}
		return fmt.Sprintf("steps:%s:%d:%d:%g:%g:%g:%g:%d:%t", c.Interval, c.N, c.SearchBars, ms, ps, mr, bs, c.MinBarsToExit, c.RequireExitAccel)
	default:
		return "unknown"
	}
}

func holdSameDirection(row Row, field string) (bool, error) {
	n, ok := row.Number(field)
	if !ok {
		return false, fmt.Errorf("starlens: same_direction field %q", field)
	}
	if !n.OK || math.IsNaN(n.Value) || math.IsInf(n.Value, 0) {
		return false, nil
	}
	var sign float64
	switch row.Side {
	case "up":
		sign = 1
	case "down":
		sign = -1
	default:
		return false, nil
	}
	return sign*n.Value > 0, nil
}

func statusMatches(want, stored string) (bool, error) {
	switch want {
	case "survived":
		return stored == "SURVIVED_WINDOW", nil
	case "stop first":
		return stored == "STOP_FIRST", nil
	case "unordered":
		return stored == "UNORDERED_BAR", nil
	case "no reading":
		switch stored {
		case "SURVIVED_WINDOW", "STOP_FIRST", "UNORDERED_BAR":
			return false, nil
		default:
			return true, nil
		}
	case "SURVIVED_WINDOW", "STOP_FIRST", "UNORDERED_BAR", "INCOMPLETE_WINDOW",
		"PATH_GAP", "NO_STRUCTURE", "NO_ATR", "NO_ENTRY", "INVALID_GEOMETRY":
		return stored == want, nil
	default:
		return false, fmt.Errorf("starlens: status %q", want)
	}
}

func (c Clause) holds(row Row) (bool, error) {
	return c.holdsSource(row, nil)
}

func (c Clause) holdsSource(row Row, src ClosedRSXSource) (bool, error) {
	switch c.Kind {
	case KindContinuous:
		n, ok := row.Number(c.Field)
		if !ok {
			return false, fmt.Errorf("starlens: continuous field %q", c.Field)
		}
		return holdContinuous(n, c.Cmp, c.Bound)
	case KindR:
		state, err := row.level(c.Level)
		if err != nil {
			return false, err
		}
		switch c.State {
		case "reached":
			return state == Reached, nil
		case "not_reached":
			return state == NotReachedValidR, nil
		default:
			return false, fmt.Errorf("starlens: R state %q", c.State)
		}
	case KindStatus:
		return statusMatches(c.Status, row.Status)
	case KindSide:
		return row.Side == c.Side, nil
	case KindStop:
		switch c.State {
		case "touched":
			return row.Stop == StopTouched, nil
		case "not_touched":
			return row.Stop == StopNotTouched, nil
		default:
			return false, fmt.Errorf("starlens: stop state %q", c.State)
		}
	case KindSameDirection:
		return holdSameDirection(row, c.Field)
	case KindRSXExtremeFast, KindRSXExtremeMed, KindRSXExtremeSteps:
		verdict, _, err := c.extremeVerdict(row, src)
		if err != nil {
			return false, err
		}
		return verdict == VerdictPass, nil
	case KindRSXCross50:
		verdict, _, err := c.cross50Verdict(row, src)
		if err != nil {
			return false, err
		}
		return verdict == VerdictPass, nil
	case KindRSXDivFractalA, KindRSXDivFractalB, KindRSXDivFractalC:
		verdict, _, err := c.fractalDivVerdict(row, src)
		if err != nil {
			return false, err
		}
		return verdict == VerdictPass, nil
	default:
		return false, fmt.Errorf("starlens: clause kind %q", c.Kind)
	}
}
