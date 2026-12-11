package indicators

import (
	"fmt"
	"time"
)

// WeekendRangeKeepDefault is the Pine "Number of weekends to keep" default.
const (
	WeekendRangeKeepDefault = 50
	WeekendRangeKeepMin     = 1
	WeekendRangeKeepMax     = 200
)

// WeekendBar is one candle for weekend aggregation. Membership uses OpenTime.
type WeekendBar struct {
	OpenTime  int64
	CloseTime int64
	High      float64
	Low       float64
}

// WeekendBox is one contiguous Saturday–Sunday run.
// EndTime is the CloseTime of the last member candle, not its OpenTime.
type WeekendBox struct {
	StartTime int64
	EndTime   int64
	High      float64
	Low       float64
	Complete  bool
}

// WeekendRange aggregates weekend high/low ranges from chronological candles.
// Update does not know bar identity. The caller restores, applies a forming
// bar once, and saves on close.
type WeekendRange struct {
	keep      int
	inSession bool
	ranges    []WeekendBox

	snapInSession bool
	snapRanges    []WeekendBox
}

// NewWeekendRange rejects a keep count outside 1–200.
func NewWeekendRange(keep int) (*WeekendRange, error) {
	if keep < WeekendRangeKeepMin || keep > WeekendRangeKeepMax {
		return nil, fmt.Errorf("bad weekend keep")
	}
	return &WeekendRange{keep: keep}, nil
}

// WeekendMember reports Pine membership from OpenTime in UTC.
// Saturday 00:00 through Sunday 23:00 hour-inclusive. CloseTime is unused.
func WeekendMember(openMs int64) bool {
	t := time.UnixMilli(openMs).UTC()
	d := t.Weekday()
	h := t.Hour()
	start := d == time.Saturday && h >= 0
	end := d == time.Sunday && h <= 23
	return start || end
}

// Update applies one candle. High and Low are used as published.
func (w *WeekendRange) Update(bar WeekendBar) {
	if w == nil {
		return
	}
	in := WeekendMember(bar.OpenTime)
	if in && !w.inSession {
		w.ranges = append(w.ranges, WeekendBox{
			StartTime: bar.OpenTime,
			EndTime:   bar.CloseTime,
			High:      bar.High,
			Low:       bar.Low,
			Complete:  false,
		})
		w.trim()
		w.inSession = true
		return
	}
	if in {
		i := len(w.ranges) - 1
		if i < 0 {
			return
		}
		if bar.High > w.ranges[i].High {
			w.ranges[i].High = bar.High
		}
		if bar.Low < w.ranges[i].Low {
			w.ranges[i].Low = bar.Low
		}
		w.ranges[i].EndTime = bar.CloseTime
		return
	}
	if w.inSession && len(w.ranges) > 0 {
		w.ranges[len(w.ranges)-1].Complete = true
		w.inSession = false
	}
}

// Ranges returns oldest-first copies, including an incomplete current weekend.
func (w *WeekendRange) Ranges() []WeekendBox {
	if w == nil || len(w.ranges) == 0 {
		return nil
	}
	out := make([]WeekendBox, len(w.ranges))
	copy(out, w.ranges)
	return out
}

// SaveState stores the last closed candle.
func (w *WeekendRange) SaveState() {
	if w == nil {
		return
	}
	w.snapInSession = w.inSession
	w.snapRanges = cloneWeekendBoxes(w.ranges)
}

// RestoreState rolls back to the last SaveState.
func (w *WeekendRange) RestoreState() {
	if w == nil {
		return
	}
	w.inSession = w.snapInSession
	w.ranges = cloneWeekendBoxes(w.snapRanges)
}

func (w *WeekendRange) trim() {
	for len(w.ranges) > w.keep {
		w.ranges = w.ranges[1:]
	}
}

func cloneWeekendBoxes(in []WeekendBox) []WeekendBox {
	if len(in) == 0 {
		return nil
	}
	out := make([]WeekendBox, len(in))
	copy(out, in)
	return out
}

// ReplayWeekend walks bars once. A forming last bar restores the closed save
// and is applied once. Keep must be 1–200.
func ReplayWeekend(keep int, bars []WeekendBar, lastForming bool) ([]WeekendBox, error) {
	calc, err := NewWeekendRange(keep)
	if err != nil {
		return nil, err
	}
	if len(bars) == 0 {
		return nil, nil
	}
	closed := bars
	if lastForming {
		if len(bars) == 1 {
			calc.Update(bars[0])
			return calc.Ranges(), nil
		}
		closed = bars[:len(bars)-1]
	}
	for _, bar := range closed {
		calc.Update(bar)
		calc.SaveState()
	}
	if lastForming {
		calc.RestoreState()
		calc.Update(bars[len(bars)-1])
	}
	return calc.Ranges(), nil
}
