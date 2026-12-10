package market

import (
	"testing"
	"time"
)

func date(y int, m time.Month, d int) CivilDate {
	return CivilDate{Year: y, Month: m, Day: d}
}

func clk(h, min int) Clock { return Clock{Hour: h, Minute: min} }

func nyEquityWeekdays() WeekdayMask {
	return Weekdays(time.Monday, time.Tuesday, time.Wednesday, time.Thursday, time.Friday)
}

func daytimePartition(tz string) PartitionSchedule {
	wd := nyEquityWeekdays()
	return PartitionSchedule{
		Timezone: tz,
		Segments: []PartitionSegment{
			{ID: SegmentPremarket, Enabled: true, Name: "Pre", Start: clk(4, 0), End: clk(9, 30), Weekdays: wd},
			{ID: SegmentRTH, Enabled: true, Name: "RTH", Start: clk(9, 30), End: clk(16, 0), Weekdays: wd},
			{ID: SegmentPostmarket, Enabled: true, Name: "Post", Start: clk(16, 0), End: clk(20, 0), Weekdays: wd},
		},
	}
}

func TestSession_DaytimeAllAndEach(t *testing.T) {
	mon := date(2026, time.June, 1) // Monday
	got, err := BuildSessionWindows(daytimePartition("America/New_York"), nil, mon, mon)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.All) != 1 || got.All[0].TradingDay != mon {
		t.Fatalf("All = %+v", got.All)
	}
	if len(got.All[0].Windows) != 3 || len(got.Each) != 3 {
		t.Fatalf("each %d all windows %d", len(got.Each), len(got.All[0].Windows))
	}
	if !got.All[0].Anchor.Equal(time.Date(2026, time.June, 1, 4, 0, 0, 0, time.UTC)) {
		t.Fatalf("midnight anchor UTC = %s", got.All[0].Anchor)
	}
	for _, w := range got.Each {
		if w.OpeningDate != mon || w.TradingDay != mon {
			t.Fatalf("identity %+v", w)
		}
	}
}

func TestSession_OvernightTradingDayNotOpeningDate(t *testing.T) {
	sun := date(2026, time.June, 7)
	mon := date(2026, time.June, 8)
	sched := PartitionSchedule{
		Timezone: "America/New_York",
		Segments: []PartitionSegment{
			{ID: SegmentOvernight, Enabled: true, Name: "Overnight", Start: clk(18, 0), End: clk(4, 0), Weekdays: Weekdays(time.Sunday)},
			{ID: SegmentPremarket, Enabled: true, Name: "Pre", Start: clk(4, 0), End: clk(9, 30), Weekdays: Weekdays(time.Monday)},
			{ID: SegmentRTH, Enabled: true, Name: "RTH", Start: clk(9, 30), End: clk(16, 0), Weekdays: Weekdays(time.Monday)},
			{ID: SegmentPostmarket, Enabled: true, Name: "Post", Start: clk(16, 0), End: clk(18, 0), Weekdays: Weekdays(time.Monday)},
		},
	}
	got, err := BuildSessionWindows(sched, nil, sun, mon)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.All) != 1 {
		t.Fatalf("groups %d, want 1 Sunday trading day (Monday 18:00 has no enabled open)", len(got.All))
	}
	g := got.All[0]
	if g.TradingDay != sun {
		t.Fatalf("trading day %s", g.TradingDay)
	}
	var sawOvernight, sawRTH bool
	for _, w := range g.Windows {
		if w.SegmentID == SegmentOvernight {
			sawOvernight = true
			if w.OpeningDate != sun {
				t.Fatalf("overnight opening %s", w.OpeningDate)
			}
		}
		if w.SegmentID == SegmentRTH {
			sawRTH = true
			if w.OpeningDate != mon {
				t.Fatalf("rth opening %s", w.OpeningDate)
			}
			if w.TradingDay != sun {
				t.Fatalf("rth trading day %s", w.TradingDay)
			}
		}
	}
	if !sawOvernight || !sawRTH {
		t.Fatal("Sunday All missing overnight or Monday RTH")
	}
	for _, w := range got.Each {
		if w.SegmentID == SegmentOvernight && w.OpeningDate == mon {
			t.Fatal("Monday inherited Sunday overnight")
		}
	}
	next := g.NextAnchor
	if !next.Equal(time.Date(2026, time.June, 8, 22, 0, 0, 0, time.UTC)) {
		t.Fatalf("next 18:00 EDT anchor = %s", next)
	}
}

func TestSession_DisabledSundayOvernightAbsentFromMonday(t *testing.T) {
	sun := date(2026, time.June, 7)
	mon := date(2026, time.June, 8)
	sched := PartitionSchedule{
		Timezone: "America/New_York",
		Segments: []PartitionSegment{
			{ID: SegmentOvernight, Enabled: true, Name: "Overnight", Start: clk(18, 0), End: clk(9, 30), Weekdays: Weekdays(time.Monday)},
			{ID: SegmentRTH, Enabled: true, Name: "RTH", Start: clk(9, 30), End: clk(16, 0), Weekdays: Weekdays(time.Monday)},
		},
	}
	got, err := BuildSessionWindows(sched, nil, sun, mon)
	if err != nil {
		t.Fatal(err)
	}
	for _, g := range got.All {
		for _, w := range g.Windows {
			if w.SegmentID == SegmentOvernight && w.OpeningDate == sun {
				t.Fatal("disabled Sunday overnight appeared")
			}
		}
	}
	if len(got.All) != 2 {
		t.Fatalf("groups %d", len(got.All))
	}
	if got.All[0].TradingDay != sun || got.All[1].TradingDay != mon {
		t.Fatalf("ids %s %s", got.All[0].TradingDay, got.All[1].TradingDay)
	}
	if len(got.All[0].Windows) != 1 || got.All[0].Windows[0].SegmentID != SegmentRTH || got.All[0].Windows[0].OpeningDate != mon {
		t.Fatalf("Sunday All = %+v", got.All[0].Windows)
	}
	if len(got.All[1].Windows) != 1 || got.All[1].Windows[0].SegmentID != SegmentOvernight || got.All[1].Windows[0].OpeningDate != mon {
		t.Fatalf("Monday All = %+v", got.All[1].Windows)
	}
}

func TestSession_MidnightEndAndAdjacent(t *testing.T) {
	fri := date(2026, time.June, 5)
	sched := PartitionSchedule{
		Timezone: "UTC",
		Segments: []PartitionSegment{
			{ID: SegmentRTH, Enabled: true, Name: "RTH", Start: clk(9, 30), End: clk(0, 0), Weekdays: Weekdays(time.Friday)},
			{ID: SegmentPostmarket, Enabled: false, Name: "Post", Start: clk(0, 0), End: clk(1, 0), Weekdays: Weekdays(time.Saturday)},
		},
	}
	got, err := BuildSessionWindows(sched, nil, fri, fri)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Each) != 1 {
		t.Fatal(len(got.Each))
	}
	w := got.Each[0]
	if !w.End.Equal(time.Date(2026, time.June, 6, 0, 0, 0, 0, time.UTC)) {
		t.Fatalf("end %s", w.End)
	}
	if !w.Start.Equal(time.Date(2026, time.June, 5, 9, 30, 0, 0, time.UTC)) {
		t.Fatalf("start %s", w.Start)
	}
	// Adjacent enabled pair shares the boundary and must not error.
	sched.Segments[1].Enabled = true
	got, err = BuildSessionWindows(sched, nil, fri, fri.AddDays(1))
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Each) != 2 {
		t.Fatalf("adjacent each %d", len(got.Each))
	}
}

func TestSession_FridaySaturdayAndSundayMonday(t *testing.T) {
	fri := date(2026, time.June, 5)
	sun := date(2026, time.June, 7)
	sched := PartitionSchedule{
		Timezone: "UTC",
		Segments: []PartitionSegment{
			{ID: SegmentOvernight, Enabled: true, Name: "ON", Start: clk(18, 0), End: clk(17, 0), Weekdays: Weekdays(time.Friday, time.Sunday)},
		},
	}
	got, err := BuildSessionWindows(sched, nil, fri, sun)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Each) != 2 {
		t.Fatalf("each %d", len(got.Each))
	}
	if got.Each[0].OpeningDate != fri || got.Each[0].OpeningDate.Weekday() != time.Friday {
		t.Fatalf("friday %+v", got.Each[0])
	}
	if !got.Each[0].End.Equal(time.Date(2026, time.June, 6, 17, 0, 0, 0, time.UTC)) {
		t.Fatalf("saturday end %s", got.Each[0].End)
	}
	if got.Each[1].OpeningDate != sun || got.Each[1].TradingDay != sun {
		t.Fatalf("sunday %+v", got.Each[1])
	}
	if got.Each[1].OpeningDate.Weekday() != time.Sunday {
		t.Fatal(got.Each[1].OpeningDate.Weekday())
	}
}

func TestSession_OverlapRejectedGapsKept(t *testing.T) {
	mon := date(2026, time.June, 1)
	overlap := PartitionSchedule{
		Timezone: "UTC",
		Segments: []PartitionSegment{
			{ID: SegmentPremarket, Enabled: true, Name: "Pre", Start: clk(8, 0), End: clk(10, 0), Weekdays: Weekdays(time.Monday)},
			{ID: SegmentRTH, Enabled: true, Name: "RTH", Start: clk(9, 30), End: clk(16, 0), Weekdays: Weekdays(time.Monday)},
		},
	}
	if _, err := BuildSessionWindows(overlap, nil, mon, mon); err == nil {
		t.Fatal("same-day overlap must fail")
	}
	cross := PartitionSchedule{
		Timezone: "UTC",
		Segments: []PartitionSegment{
			{ID: SegmentOvernight, Enabled: true, Name: "ON", Start: clk(18, 0), End: clk(10, 0), Weekdays: Weekdays(time.Sunday)},
			{ID: SegmentRTH, Enabled: true, Name: "RTH", Start: clk(9, 30), End: clk(16, 0), Weekdays: Weekdays(time.Monday)},
		},
	}
	if _, err := BuildSessionWindows(cross, nil, date(2026, time.June, 7), date(2026, time.June, 8)); err == nil {
		t.Fatal("cross-midnight overlap must fail")
	}
	disabled := overlap
	disabled.Segments[0].Enabled = false
	got, err := BuildSessionWindows(disabled, nil, mon, mon)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Each) != 1 || got.Each[0].SegmentID != SegmentRTH {
		t.Fatalf("%+v", got.Each)
	}
	gap := PartitionSchedule{
		Timezone: "UTC",
		Segments: []PartitionSegment{
			{ID: SegmentPremarket, Enabled: true, Name: "Pre", Start: clk(4, 0), End: clk(8, 0), Weekdays: Weekdays(time.Monday)},
			{ID: SegmentRTH, Enabled: true, Name: "RTH", Start: clk(9, 30), End: clk(16, 0), Weekdays: Weekdays(time.Monday)},
		},
	}
	got, err = BuildSessionWindows(gap, nil, mon, mon)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.All) != 1 || len(got.All[0].Windows) != 2 {
		t.Fatal("gap must stay uncovered")
	}
	if !got.All[0].Windows[0].End.Equal(time.Date(2026, time.June, 1, 8, 0, 0, 0, time.UTC)) {
		t.Fatal(got.All[0].Windows[0].End)
	}
	if !got.All[0].Windows[1].Start.Equal(time.Date(2026, time.June, 1, 9, 30, 0, 0, time.UTC)) {
		t.Fatal(got.All[0].Windows[1].Start)
	}
}

func TestSession_ZeroLengthAndBadZone(t *testing.T) {
	mon := date(2026, time.June, 1)
	sched := PartitionSchedule{
		Timezone: "UTC",
		Segments: []PartitionSegment{
			{ID: SegmentRTH, Enabled: true, Name: "RTH", Start: clk(9, 30), End: clk(9, 30), Weekdays: Weekdays(time.Monday)},
		},
	}
	if _, err := BuildSessionWindows(sched, nil, mon, mon); err == nil {
		t.Fatal("zero length must fail")
	}
	sched.Segments[0].End = clk(16, 0)
	sched.Timezone = "Not/AZone"
	if _, err := BuildSessionWindows(sched, nil, mon, mon); err == nil {
		t.Fatal("bad zone must fail")
	}
}

func TestSession_DST(t *testing.T) {
	loc, err := time.LoadLocation("America/New_York")
	if err != nil {
		t.Fatal(err)
	}
	springGap := date(2026, time.March, 8)
	got, err := ResolveSessionBoundary(loc, springGap, clk(2, 30))
	if err != nil {
		t.Fatal(err)
	}
	if !got.Equal(time.Date(2026, time.March, 8, 7, 0, 0, 0, time.UTC)) {
		t.Fatalf("spring 02:30 -> %s", got)
	}
	autumn := date(2026, time.November, 1)
	got, err = ResolveSessionBoundary(loc, autumn, clk(1, 30))
	if err != nil {
		t.Fatal(err)
	}
	if !got.Equal(time.Date(2026, time.November, 1, 5, 30, 0, 0, time.UTC)) {
		t.Fatalf("autumn 01:30 -> %s", got)
	}
	// End boundary in the spring gap, start before it.
	sched := PartitionSchedule{
		Timezone: "America/New_York",
		Segments: []PartitionSegment{
			{ID: SegmentRTH, Enabled: true, Name: "RTH", Start: clk(1, 0), End: clk(2, 30), Weekdays: Weekdays(time.Sunday)},
		},
	}
	built, err := BuildSessionWindows(sched, nil, springGap, springGap)
	if err != nil {
		t.Fatal(err)
	}
	w := built.Each[0]
	if !w.Start.Equal(time.Date(2026, time.March, 8, 6, 0, 0, 0, time.UTC)) {
		t.Fatalf("spring start %s", w.Start)
	}
	if !w.End.Equal(time.Date(2026, time.March, 8, 7, 0, 0, 0, time.UTC)) {
		t.Fatalf("spring end %s", w.End)
	}
	normal := date(2026, time.March, 9)
	got, err = ResolveSessionBoundary(loc, normal, clk(9, 30))
	if err != nil {
		t.Fatal(err)
	}
	if !got.Equal(time.Date(2026, time.March, 9, 13, 30, 0, 0, time.UTC)) {
		t.Fatalf("normal %s", got)
	}
}

func TestSession_NamedWindowsIndependent(t *testing.T) {
	sun := date(2026, time.June, 7)
	mon := date(2026, time.June, 8)
	part := PartitionSchedule{
		Timezone: "America/New_York",
		Segments: []PartitionSegment{
			{ID: SegmentRTH, Enabled: true, Name: "RTH", Start: clk(9, 30), End: clk(16, 0), Weekdays: Weekdays(time.Monday)},
		},
	}
	named := []NamedWindowSpec{
		{ID: "tokyo", Name: "Tokyo", Timezone: "Asia/Tokyo", Start: clk(9, 0), End: clk(15, 0), Weekdays: Weekdays(time.Monday), Enabled: true},
		{ID: "london", Name: "London", Timezone: "Europe/London", Start: clk(8, 0), End: clk(16, 30), Weekdays: Weekdays(time.Monday), Enabled: true},
		{ID: "ny", Name: "New York", Timezone: "America/New_York", Start: clk(9, 30), End: clk(16, 0), Weekdays: Weekdays(time.Monday), Enabled: true},
	}
	got, err := BuildSessionWindows(part, named, sun, mon)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Named) != 3 {
		t.Fatalf("named %d", len(got.Named))
	}
	if got.Named[0].SegmentID != "tokyo" || got.Named[1].SegmentID != "london" || got.Named[2].SegmentID != "ny" {
		t.Fatalf("order %s %s %s", got.Named[0].SegmentID, got.Named[1].SegmentID, got.Named[2].SegmentID)
	}
	if got.Named[0].TradingDay != (CivilDate{}) || got.Named[0].Kind != WindowNamed {
		t.Fatal("named entered partition identity")
	}
	for _, g := range got.All {
		for _, w := range g.Windows {
			if w.Kind != WindowPartition {
				t.Fatal("named window inside All")
			}
		}
	}
	london, ny := got.Named[1], got.Named[2]
	if !(london.Start.Before(ny.End) && ny.Start.Before(london.End)) {
		t.Fatalf("london %s-%s ny %s-%s", london.Start, london.End, ny.Start, ny.End)
	}
	if got.Named[0].Start.Location() != time.UTC || !got.Named[0].Start.Equal(time.Date(2026, time.June, 8, 0, 0, 0, 0, time.UTC)) {
		t.Fatalf("tokyo start %s", got.Named[0].Start)
	}
}

func TestSession_Deterministic(t *testing.T) {
	mon := date(2026, time.June, 1)
	a, err := BuildSessionWindows(daytimePartition("America/New_York"), nil, mon, mon)
	if err != nil {
		t.Fatal(err)
	}
	b, err := BuildSessionWindows(daytimePartition("America/New_York"), nil, mon, mon)
	if err != nil {
		t.Fatal(err)
	}
	if len(a.Each) != len(b.Each) || len(a.All) != len(b.All) {
		t.Fatal("len")
	}
	for i := range a.Each {
		if a.Each[i].SegmentID != b.Each[i].SegmentID || !a.Each[i].Start.Equal(b.Each[i].Start) || !a.Each[i].End.Equal(b.Each[i].End) || a.Each[i].OpeningDate != b.Each[i].OpeningDate {
			t.Fatalf("mismatch %+v %+v", a.Each[i], b.Each[i])
		}
	}
}
