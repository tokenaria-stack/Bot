package indicators

import (
	"testing"
	"time"
)

func utc(y int, m time.Month, d, h int) int64 {
	return time.Date(y, m, d, h, 0, 0, 0, time.UTC).UnixMilli()
}

func barAt(openMs int64, dur time.Duration, high, low float64) WeekendBar {
	return WeekendBar{OpenTime: openMs, CloseTime: openMs + dur.Milliseconds(), High: high, Low: low}
}

func TestWeekendMemberOpenTimeNotClose(t *testing.T) {
	fri20 := utc(2024, 1, 5, 20) // Friday 20:00 4h body reaches Saturday
	sat0 := utc(2024, 1, 6, 0)
	sun20 := utc(2024, 1, 7, 20) // Sunday 20:00 4h body reaches Monday
	mon0 := utc(2024, 1, 8, 0)
	if WeekendMember(fri20) {
		t.Fatal("Friday 20:00 UTC 4h open is not a weekend member")
	}
	if !WeekendMember(sat0) {
		t.Fatal("Saturday 00:00 UTC is a weekend member")
	}
	if !WeekendMember(sun20) {
		t.Fatal("Sunday 20:00 UTC 4h open is a weekend member")
	}
	if WeekendMember(mon0) {
		t.Fatal("Monday 00:00 UTC is not a weekend member")
	}
}

func TestWeekendSaturdayStartsSundayContinuesMondayFinalizes(t *testing.T) {
	h := 4 * time.Hour
	bars := []WeekendBar{
		barAt(utc(2024, 1, 5, 20), h, 100, 90), // Friday
		barAt(utc(2024, 1, 6, 0), h, 110, 95),  // Saturday start
		barAt(utc(2024, 1, 6, 4), h, 108, 80),  // Saturday
		barAt(utc(2024, 1, 7, 20), h, 120, 85), // Sunday
		barAt(utc(2024, 1, 8, 0), h, 130, 70),  // Monday
	}
	got, err := ReplayWeekend(50, bars, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 {
		t.Fatalf("ranges=%d want 1", len(got))
	}
	r := got[0]
	if r.StartTime != utc(2024, 1, 6, 0) {
		t.Fatalf("start %d", r.StartTime)
	}
	if r.EndTime != utc(2024, 1, 7, 20)+h.Milliseconds() {
		t.Fatalf("end %d want last Sunday close", r.EndTime)
	}
	if r.High != 120 || r.Low != 80 {
		t.Fatalf("high/low %v %v", r.High, r.Low)
	}
	if !r.Complete {
		t.Fatal("Monday finalizes the weekend")
	}
}

func TestWeekendYearAndMonthBoundaryOneRange(t *testing.T) {
	h := 24 * time.Hour
	bars := []WeekendBar{
		barAt(utc(2022, 12, 31, 0), h, 10, 1), // Saturday
		barAt(utc(2023, 1, 1, 0), h, 12, 0),   // Sunday
	}
	got, err := ReplayWeekend(50, bars, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 {
		t.Fatalf("year wrap split into %d", len(got))
	}
	if got[0].High != 12 || got[0].Low != 0 {
		t.Fatalf("hl %v %v", got[0].High, got[0].Low)
	}
	month, err := ReplayWeekend(50, []WeekendBar{
		barAt(utc(2024, 8, 31, 0), h, 5, 4),
		barAt(utc(2024, 9, 1, 0), h, 6, 3),
	}, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(month) != 1 {
		t.Fatalf("month wrap split into %d", len(month))
	}
}

func TestWeekendHistoryStartsSundayPartial(t *testing.T) {
	h := 4 * time.Hour
	got, err := ReplayWeekend(50, []WeekendBar{
		barAt(utc(2024, 1, 7, 0), h, 20, 10),
		barAt(utc(2024, 1, 7, 20), h, 22, 9),
		barAt(utc(2024, 1, 8, 0), h, 30, 1),
	}, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 {
		t.Fatalf("got %d", len(got))
	}
	if got[0].StartTime != utc(2024, 1, 7, 0) {
		t.Fatal("partial Sunday starts at first loaded bar")
	}
	if got[0].High != 22 || got[0].Low != 9 {
		t.Fatalf("hl %v %v", got[0].High, got[0].Low)
	}
}

func TestWeekendMissingBarsDoNotSplit(t *testing.T) {
	h := 4 * time.Hour
	got, err := ReplayWeekend(50, []WeekendBar{
		barAt(utc(2024, 1, 6, 0), h, 10, 8),
		barAt(utc(2024, 1, 7, 20), h, 11, 7),
	}, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 {
		t.Fatalf("gap created %d ranges", len(got))
	}
	if got[0].StartTime != utc(2024, 1, 6, 0) || got[0].EndTime != utc(2024, 1, 7, 20)+h.Milliseconds() {
		t.Fatal("one run from Saturday through Sunday")
	}
}

func TestWeekendRetentionNewestN(t *testing.T) {
	h := 24 * time.Hour
	var bars []WeekendBar
	for _, sat := range []int64{
		utc(2024, 1, 6, 0),
		utc(2024, 1, 13, 0),
		utc(2024, 1, 20, 0),
	} {
		bars = append(bars, barAt(sat, h, 2, 1), barAt(sat+h.Milliseconds(), h, 3, 0))
		bars = append(bars, barAt(sat+2*h.Milliseconds(), h, 1, 1)) // Monday
	}
	got, err := ReplayWeekend(2, bars, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 {
		t.Fatalf("keep 2 got %d", len(got))
	}
	if got[0].StartTime != utc(2024, 1, 13, 0) || got[1].StartTime != utc(2024, 1, 20, 0) {
		t.Fatalf("kept %+v", got)
	}
}

func TestWeekendFlatRangeKept(t *testing.T) {
	h := 24 * time.Hour
	got, err := ReplayWeekend(50, []WeekendBar{
		barAt(utc(2024, 1, 6, 0), h, 42, 42),
	}, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0].High != 42 || got[0].Low != 42 {
		t.Fatalf("dropped flat %+v", got)
	}
}

func TestWeekendFormingRestoreDoesNotAccumulate(t *testing.T) {
	h := 4 * time.Hour
	closed := barAt(utc(2024, 1, 6, 0), h, 10, 8)
	calc, err := NewWeekendRange(50)
	if err != nil {
		t.Fatal(err)
	}
	calc.Update(closed)
	calc.SaveState()
	calc.RestoreState()
	calc.Update(barAt(utc(2024, 1, 6, 4), h, 20, 7))
	calc.RestoreState()
	calc.Update(barAt(utc(2024, 1, 6, 4), h, 12, 9))
	got := calc.Ranges()
	if len(got) != 1 {
		t.Fatalf("got %d", len(got))
	}
	if got[0].High != 12 || got[0].Low != 8 {
		t.Fatalf("accumulated forming hl %v %v", got[0].High, got[0].Low)
	}
}

func TestWeekendWeeklyMondayOpenEmpty(t *testing.T) {
	week := 7 * 24 * time.Hour
	got, err := ReplayWeekend(50, []WeekendBar{
		barAt(utc(2024, 1, 8, 0), week, 100, 50),
	}, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 0 {
		t.Fatalf("weekly Monday opened a range %+v", got)
	}
}

func TestWeekendSnapshotRestoreCopy(t *testing.T) {
	h := 24 * time.Hour
	calc, err := NewWeekendRange(50)
	if err != nil {
		t.Fatal(err)
	}
	calc.Update(barAt(utc(2024, 1, 6, 0), h, 5, 1))
	calc.SaveState()
	before := calc.Ranges()
	calc.Update(barAt(utc(2024, 1, 8, 0), h, 9, 0))
	calc.RestoreState()
	after := calc.Ranges()
	if len(after) != 1 || after[0] != before[0] {
		t.Fatalf("restore %+v want %+v", after, before)
	}
	if after[0].Complete {
		t.Fatal("closed Monday must not remain after restore")
	}
}

func TestNewWeekendRangeRejectsKeep(t *testing.T) {
	if _, err := NewWeekendRange(0); err == nil {
		t.Fatal("keep 0")
	}
	if _, err := NewWeekendRange(201); err == nil {
		t.Fatal("keep 201")
	}
}
