package market

import (
	"fmt"
	"time"

	"trading_bot/exchange"
)

// SVPOccurrence is one custom session that contained closed bars.
// Rectangle edges are those bars, not the configured clock.
type SVPOccurrence struct {
	ID            string    `json:"id"`
	Name          string    `json:"name"`
	OpeningDate   string    `json:"openingDate"`
	WindowStartMs int64     `json:"windowStartMs"`
	WindowEndMs   int64     `json:"windowEndMs"`
	LeftMs        int64     `json:"leftMs"`
	RightMs       int64     `json:"rightMs"`
	High          float64   `json:"high"`
	Low           float64   `json:"low"`
	OpenPrice     float64   `json:"openPrice"`
	ClosePrice    float64   `json:"closePrice"`
	AverageClose  float64   `json:"averageClose"`
	BarCount      int       `json:"barCount"`
	Timeframe     string    `json:"timeframe"`
	VAP           VAPResult `json:"vap"`
}

// BuildNamedSessionProfiles resolves one named clock across the supplied bars.
// Forming bars (CloseTime > 0 and nowMs <= CloseTime) are removed first.
// Empty windows are omitted. ProfileSessionBars cannot carry a caller VA
// percent, so this repeats its range and as-of wiring and sets VAPercent.
func BuildNamedSessionProfiles(bars []exchange.Kline, spec NamedWindowSpec, rows int, vaPercent float64, nowMs int64, tf string) ([]SVPOccurrence, error) {
	closed := dropFormingSVPBars(bars, nowMs)
	if len(closed) == 0 {
		return nil, nil
	}
	spec.Enabled = true
	if spec.ID == "" {
		spec.ID = "custom"
	}
	if spec.Name == "" {
		spec.Name = spec.ID
	}
	from, to, err := barCivilSpan(closed, spec.Timezone)
	if err != nil {
		return nil, err
	}
	built, err := BuildSessionWindows(PartitionSchedule{Timezone: spec.Timezone}, []NamedWindowSpec{spec}, from.AddDays(-1), to.AddDays(1))
	if err != nil {
		return nil, err
	}
	var out []SVPOccurrence
	for _, w := range built.Named {
		selected, err := SelectSessionBars(closed, w)
		if err != nil {
			return nil, err
		}
		if len(selected) == 0 {
			continue
		}
		vap, err := computeSessionVAP(selected, w, rows, vaPercent, tf)
		if err != nil {
			return nil, err
		}
		if vap.BarCount != len(selected) {
			return nil, fmt.Errorf("svp: second filter changed membership %d -> %d", len(selected), vap.BarCount)
		}
		out = append(out, occurrenceFromBars(w, selected, vap, tf))
	}
	return out, nil
}

func dropFormingSVPBars(bars []exchange.Kline, nowMs int64) []exchange.Kline {
	out := make([]exchange.Kline, 0, len(bars))
	for _, k := range bars {
		if k.CloseTime > 0 && nowMs <= k.CloseTime {
			continue
		}
		out = append(out, k)
	}
	return out
}

func barCivilSpan(bars []exchange.Kline, timezone string) (CivilDate, CivilDate, error) {
	loc, err := time.LoadLocation(timezone)
	if err != nil || loc == nil {
		return CivilDate{}, CivilDate{}, fmt.Errorf("svp session: bad timezone %q", timezone)
	}
	minT, maxT := bars[0].OpenTime, bars[0].OpenTime
	for _, k := range bars[1:] {
		if k.OpenTime < minT {
			minT = k.OpenTime
		}
		if k.OpenTime > maxT {
			maxT = k.OpenTime
		}
	}
	a := time.UnixMilli(minT).In(loc)
	b := time.UnixMilli(maxT).In(loc)
	from := CivilDate{Year: a.Year(), Month: a.Month(), Day: a.Day()}
	to := CivilDate{Year: b.Year(), Month: b.Month(), Day: b.Day()}
	if to.Before(from) {
		from, to = to, from
	}
	return from, to, nil
}

func computeSessionVAP(selected []exchange.Kline, w SessionWindow, rows int, va float64, tf string) (VAPResult, error) {
	var asOf int64
	for _, k := range selected {
		if k.CloseTime > asOf {
			asOf = k.CloseTime
		}
	}
	return ComputeVAP(selected, VAPSpec{
		Rows:         rows,
		VAPercent:    va,
		RangeStartMs: w.Start.UnixMilli(),
		RangeEndMs:   w.End.UnixMilli(),
		AsOfMs:       asOf,
		CalcInterval: tf,
		Binning:      VAPBinningLinear,
	})
}

func occurrenceFromBars(w SessionWindow, selected []exchange.Kline, vap VAPResult, tf string) SVPOccurrence {
	first, last := selected[0], selected[len(selected)-1]
	low, high := first.Low, first.High
	var sum float64
	for _, k := range selected {
		if k.Low < low {
			low = k.Low
		}
		if k.High > high {
			high = k.High
		}
		sum += k.Close
	}
	return SVPOccurrence{
		ID:            w.SegmentID,
		Name:          w.Name,
		OpeningDate:   fmt.Sprintf("%04d-%02d-%02d", w.OpeningDate.Year, int(w.OpeningDate.Month), w.OpeningDate.Day),
		WindowStartMs: w.Start.UnixMilli(),
		WindowEndMs:   w.End.UnixMilli(),
		LeftMs:        first.OpenTime,
		RightMs:       last.CloseTime,
		High:          high,
		Low:           low,
		OpenPrice:     first.Open,
		ClosePrice:    last.Close,
		AverageClose:  sum / float64(len(selected)),
		BarCount:      len(selected),
		Timeframe:     tf,
		VAP:           vap,
	}
}
