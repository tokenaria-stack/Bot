package starlens

import (
	"fmt"

	"trading_bot/data"
	"trading_bot/market"
)

const (
	rsxCross50Version = "rsx-cross50-v1"
	rsxCross50Midline = 50.0
)

// Same closed-bar predicates as forecast.Midline50CrossUp / Down (FeatureSpec2).
// Copied so Lens stays on ClosedRSXSource and does not import the tape pipeline.
func midline50CrossUp(prev, now float64) bool {
	return prev <= rsxCross50Midline && now > rsxCross50Midline
}

func midline50CrossDown(prev, now float64) bool {
	return prev >= rsxCross50Midline && now < rsxCross50Midline
}

func (c Clause) validateCross50() error {
	if !validEventInterval(c.Interval) {
		return fmt.Errorf("starlens: interval %q", c.Interval)
	}
	if c.N < 1 {
		return fmt.Errorf("starlens: n %d", c.N)
	}
	return nil
}

func crossMatches(dir string, prev, now float64) bool {
	if dir == "bull" {
		return midline50CrossUp(prev, now)
	}
	return midline50CrossDown(prev, now)
}

// cross50Verdict finds the latest polarity-matching 50-line crossing at or before T.
// Eligibility is 1 <= T-E <= N. The crossing bar is not eligible. An older
// crossing is ignored when a newer one exists, including when the newer one
// is still on the crossing bar (age 0) or already past N.
func (c Clause) cross50Verdict(row Row, src ClosedRSXSource) (string, *ExtremeEvent, error) {
	if src == nil {
		return "", nil, fmt.Errorf("starlens: closed rsx source is required")
	}
	series, err := src.Series(c.Interval)
	if err != nil {
		return "", nil, err
	}
	if len(series.Opens) == 0 || len(series.Opens) != len(series.Closes) || len(series.Opens) != len(series.RSX) {
		return "", nil, fmt.Errorf("starlens: closed rsx series %s", c.Interval)
	}
	dir, ok := polarityFromSide(row.Side)
	if !ok {
		return VerdictUnavailable, nil, nil
	}
	closeMs, err := consumerCloseMs(row)
	if err != nil {
		return "", nil, err
	}
	t := market.LatestCloseIndex(series.Closes, closeMs)
	if t < 0 {
		return VerdictUnavailable, nil, nil
	}
	if t < 1 {
		return VerdictUnavailable, nil, nil
	}
	if !rsxOK(series.RSX[t]) {
		return VerdictUnavailable, nil, nil
	}
	e, found := latestCross50(series, c.Interval, dir, t)
	if !found {
		return VerdictFail, nil, nil
	}
	age := t - e
	rec := packCross50(series, dir, e, t, c)
	if age < 1 || age > c.N {
		return VerdictFail, rec, nil
	}
	return VerdictPass, rec, nil
}

func latestCross50(series ClosedRSXSeries, interval, dir string, t int) (int, bool) {
	for i := t; i >= 1; i-- {
		if !rsxOK(series.RSX[i]) || !rsxOK(series.RSX[i-1]) {
			continue
		}
		want, err := data.NextBarOpen(series.Opens[i-1], interval)
		if err != nil || series.Opens[i] != want {
			continue
		}
		if crossMatches(dir, series.RSX[i-1], series.RSX[i]) {
			return i, true
		}
	}
	return 0, false
}

func packCross50(series ClosedRSXSeries, dir string, e, t int, c Clause) *ExtremeEvent {
	rec := &ExtremeEvent{
		Version:   rsxCross50Version,
		Interval:  c.Interval,
		Direction: dir,
		N:         c.N,
		ExtremeAt: series.Opens[e],
		Age:       t - e,
		Settings:  ExtremeSettings{N: c.N},
	}
	if e+1 < len(series.Opens) {
		rec.ValidFromAt = series.Opens[e+1]
	}
	if e+c.N < len(series.Opens) {
		rec.ValidToAt = series.Opens[e+c.N]
	}
	return rec
}
