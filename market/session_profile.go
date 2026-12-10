package market

import (
	"fmt"
	"slices"

	"trading_bot/exchange"
)

// SessionBarProfile is one SVP window calculated from bars chosen by open time.
// High and Low come from that same slice. Empty windows have no high/low.
type SessionBarProfile struct {
	Bars    []exchange.Kline
	Low     float64
	High    float64
	HasBars bool
	VAP     VAPResult
}

// SelectSessionBars keeps bars whose open is in [window.Start, window.End).
// It does not use candle-span overlap. The input slice is not modified.
// Duplicate OpenTime follows ComputeVAP: the last bar in input order wins.
// The result is ordered by OpenTime.
func SelectSessionBars(bars []exchange.Kline, w SessionWindow) ([]exchange.Kline, error) {
	if !w.End.After(w.Start) {
		return nil, fmt.Errorf("svp session: window %s does not advance", w.OpeningDate)
	}
	start := w.Start.UnixMilli()
	end := w.End.UnixMilli()
	byOpen := make(map[int64]exchange.Kline, len(bars))
	order := make([]int64, 0, len(bars))
	for _, k := range bars {
		if k.OpenTime < start || k.OpenTime >= end {
			continue
		}
		if _, seen := byOpen[k.OpenTime]; !seen {
			order = append(order, k.OpenTime)
		}
		byOpen[k.OpenTime] = k
	}
	slices.Sort(order)
	out := make([]exchange.Kline, 0, len(order))
	for _, ot := range order {
		out = append(out, byOpen[ot])
	}
	return out, nil
}

// ProfileSessionBars runs ComputeVAP on the open-time slice only.
// Range and AsOf are set so selectVAPBars cannot drop a bar this selector kept.
func ProfileSessionBars(bars []exchange.Kline, w SessionWindow, rows int) (SessionBarProfile, error) {
	selected, err := SelectSessionBars(bars, w)
	if err != nil {
		return SessionBarProfile{}, err
	}
	spec := VAPSpec{
		Rows:         rows,
		RangeStartMs: w.Start.UnixMilli(),
		RangeEndMs:   w.End.UnixMilli(),
	}
	if len(selected) == 0 {
		vap, err := ComputeVAP(nil, spec)
		if err != nil {
			return SessionBarProfile{}, err
		}
		return SessionBarProfile{VAP: vap}, nil
	}
	var asOf int64
	for _, k := range selected {
		if k.CloseTime > asOf {
			asOf = k.CloseTime
		}
	}
	spec.AsOfMs = asOf
	vap, err := ComputeVAP(selected, spec)
	if err != nil {
		return SessionBarProfile{}, err
	}
	low, high := selected[0].Low, selected[0].High
	for _, k := range selected[1:] {
		if k.Low < low {
			low = k.Low
		}
		if k.High > high {
			high = k.High
		}
	}
	return SessionBarProfile{
		Bars:    selected,
		Low:     low,
		High:    high,
		HasBars: true,
		VAP:     vap,
	}, nil
}
