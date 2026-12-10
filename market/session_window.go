package market

import (
	"fmt"
	"time"
)

// Session windows are civil clocks resolved to UTC. They do not read bars.

const (
	SegmentPremarket  = "premarket"
	SegmentRTH        = "rth"
	SegmentPostmarket = "postmarket"
	SegmentOvernight  = "overnight"

	WindowPartition = "partition"
	WindowNamed     = "named"
)

// CivilDate is a calendar date in a session timezone, not a UTC instant.
type CivilDate struct {
	Year  int
	Month time.Month
	Day   int
}

// Clock is a local time of day. Seconds are not part of the schedule.
type Clock struct {
	Hour   int
	Minute int
}

// WeekdayMask bit 0 is Sunday, matching time.Weekday.
type WeekdayMask uint8

// PartitionSegment is one non-overlapping piece of the custom day.
type PartitionSegment struct {
	ID       string
	Enabled  bool
	Name     string
	Start    Clock
	End      Clock
	Weekdays WeekdayMask
}

// PartitionSchedule is the pre-market / RTH / post-market / overnight partition.
// One IANA timezone covers every segment.
type PartitionSchedule struct {
	Timezone string
	Segments []PartitionSegment
}

// NamedWindowSpec is an independent clock. It may overlap other windows.
type NamedWindowSpec struct {
	ID       string
	Name     string
	Timezone string
	Start    Clock
	End      Clock
	Weekdays WeekdayMask
	Enabled  bool
}

// SessionWindow is one resolved half-open interval [Start, End).
type SessionWindow struct {
	Kind        string
	SegmentID   string
	Name        string
	OpeningDate CivilDate
	TradingDay  CivilDate
	Start       time.Time
	End         time.Time
}

// TradingDayGroup is the All-mode union for one anchor interval.
// Windows keep their own UTC bounds. Hours with no segment are absent.
type TradingDayGroup struct {
	TradingDay CivilDate
	Anchor     time.Time
	NextAnchor time.Time
	Windows    []SessionWindow
}

// SessionWindowResult is Each, All, and named instances for the requested trading days.
type SessionWindowResult struct {
	Each  []SessionWindow
	All   []TradingDayGroup
	Named []SessionWindow
}

// Weekdays builds a mask. Sunday is bit 0.
func Weekdays(days ...time.Weekday) WeekdayMask {
	var m WeekdayMask
	for _, d := range days {
		m |= 1 << uint(d)
	}
	return m
}

// AllWeekdays is Monday through Sunday.
func AllWeekdays() WeekdayMask {
	return Weekdays(time.Sunday, time.Monday, time.Tuesday, time.Wednesday, time.Thursday, time.Friday, time.Saturday)
}

func (m WeekdayMask) Allows(d time.Weekday) bool {
	return m&(1<<uint(d)) != 0
}

// BuildSessionWindows resolves partition and named clocks.
// from and to are inclusive trading-day anchor dates in the partition timezone.
// Named windows use each window's own timezone and the same inclusive opening-date range,
// expanded by one day on each side so a cross-midnight open is not dropped.
func BuildSessionWindows(sched PartitionSchedule, named []NamedWindowSpec, from, to CivilDate) (SessionWindowResult, error) {
	if from.After(to) {
		return SessionWindowResult{}, fmt.Errorf("svp session: from %s is after to %s", from, to)
	}
	loc, err := loadSessionLocation(sched.Timezone)
	if err != nil {
		return SessionWindowResult{}, err
	}
	if err := validatePartitionClocks(sched.Segments); err != nil {
		return SessionWindowResult{}, err
	}

	openFrom := from.AddDays(-1)
	openTo := to.AddDays(1)
	var instances []SessionWindow
	for _, date := range enumerateDates(openFrom, openTo) {
		for _, seg := range sched.Segments {
			if !seg.Enabled || !seg.Weekdays.Allows(date.Weekday()) {
				continue
			}
			w, err := materializePartition(seg, date, loc)
			if err != nil {
				return SessionWindowResult{}, err
			}
			instances = append(instances, w)
		}
	}
	if err := rejectPartitionOverlap(instances); err != nil {
		return SessionWindowResult{}, err
	}

	anchor := Clock{}
	for _, seg := range sched.Segments {
		if seg.Enabled && seg.ID == SegmentOvernight {
			anchor = seg.Start
		}
	}

	var each []SessionWindow
	groups := map[CivilDate]*TradingDayGroup{}
	var groupOrder []CivilDate
	for i := range instances {
		td, dayStart, dayEnd, err := tradingDayFor(instances[i], loc, anchor, from.AddDays(-1), to.AddDays(1))
		if err != nil {
			return SessionWindowResult{}, err
		}
		if td.Before(from) || td.After(to) {
			continue
		}
		instances[i].TradingDay = td
		each = append(each, instances[i])
		g, ok := groups[td]
		if !ok {
			g = &TradingDayGroup{TradingDay: td, Anchor: dayStart, NextAnchor: dayEnd}
			groups[td] = g
			groupOrder = append(groupOrder, td)
		}
		g.Windows = append(g.Windows, instances[i])
	}
	sortWindows(each)
	for _, id := range groupOrder {
		sortWindows(groups[id].Windows)
	}
	sortCivil(groupOrder)

	var all []TradingDayGroup
	for _, id := range groupOrder {
		all = append(all, *groups[id])
	}

	namedOut, err := buildNamed(named, from, to)
	if err != nil {
		return SessionWindowResult{}, err
	}

	return SessionWindowResult{Each: each, All: all, Named: namedOut}, nil
}

func tradingDayFor(w SessionWindow, loc *time.Location, anchor Clock, minDate, maxDate CivilDate) (CivilDate, time.Time, time.Time, error) {
	for _, date := range enumerateDates(minDate, maxDate) {
		start, err := ResolveSessionBoundary(loc, date, anchor)
		if err != nil {
			return CivilDate{}, time.Time{}, time.Time{}, err
		}
		end, err := ResolveSessionBoundary(loc, date.AddDays(1), anchor)
		if err != nil {
			return CivilDate{}, time.Time{}, time.Time{}, err
		}
		if !w.Start.Before(start) && !w.End.After(end) {
			return date, start, end, nil
		}
	}
	return CivilDate{}, time.Time{}, time.Time{}, fmt.Errorf("svp session: segment %s opening %s is not contained in one trading day", w.SegmentID, w.OpeningDate)
}

func buildNamed(named []NamedWindowSpec, from, to CivilDate) ([]SessionWindow, error) {
	var out []SessionWindow
	for _, spec := range named {
		if !spec.Enabled {
			continue
		}
		if err := validateClock(spec.ID, spec.Start); err != nil {
			return nil, err
		}
		if err := validateClock(spec.ID, spec.End); err != nil {
			return nil, err
		}
		if spec.Start == spec.End {
			return nil, fmt.Errorf("svp session: %s has zero length", spec.ID)
		}
		loc, err := loadSessionLocation(spec.Timezone)
		if err != nil {
			return nil, err
		}
		for _, date := range enumerateDates(from, to) {
			if !spec.Weekdays.Allows(date.Weekday()) {
				continue
			}
			w, err := materializeNamed(spec, date, loc)
			if err != nil {
				return nil, err
			}
			out = append(out, w)
		}
	}
	sortWindows(out)
	return out, nil
}

func materializePartition(seg PartitionSegment, opening CivilDate, loc *time.Location) (SessionWindow, error) {
	start, end, err := resolveSpan(loc, opening, seg.Start, seg.End, seg.ID)
	if err != nil {
		return SessionWindow{}, err
	}
	name := seg.Name
	if name == "" {
		name = seg.ID
	}
	return SessionWindow{
		Kind:        WindowPartition,
		SegmentID:   seg.ID,
		Name:        name,
		OpeningDate: opening,
		Start:       start,
		End:         end,
	}, nil
}

func materializeNamed(spec NamedWindowSpec, opening CivilDate, loc *time.Location) (SessionWindow, error) {
	start, end, err := resolveSpan(loc, opening, spec.Start, spec.End, spec.ID)
	if err != nil {
		return SessionWindow{}, err
	}
	return SessionWindow{
		Kind:        WindowNamed,
		SegmentID:   spec.ID,
		Name:        spec.Name,
		OpeningDate: opening,
		Start:       start,
		End:         end,
	}, nil
}

func resolveSpan(loc *time.Location, opening CivilDate, startClock, endClock Clock, id string) (time.Time, time.Time, error) {
	start, err := ResolveSessionBoundary(loc, opening, startClock)
	if err != nil {
		return time.Time{}, time.Time{}, err
	}
	endDate := opening
	if clockMinutes(endClock) <= clockMinutes(startClock) {
		endDate = opening.AddDays(1)
	}
	end, err := ResolveSessionBoundary(loc, endDate, endClock)
	if err != nil {
		return time.Time{}, time.Time{}, err
	}
	if !end.After(start) {
		return time.Time{}, time.Time{}, fmt.Errorf("svp session: %s on %s does not advance", id, opening)
	}
	return start, end, nil
}

func rejectPartitionOverlap(windows []SessionWindow) error {
	for i := 0; i < len(windows); i++ {
		for j := i + 1; j < len(windows); j++ {
			a, b := windows[i], windows[j]
			if a.Start.Before(b.End) && b.Start.Before(a.End) {
				return fmt.Errorf("svp session: partition overlap %s %s and %s %s", a.SegmentID, a.OpeningDate, b.SegmentID, b.OpeningDate)
			}
		}
	}
	return nil
}

func validatePartitionClocks(segs []PartitionSegment) error {
	seen := map[string]bool{}
	for _, seg := range segs {
		if !seg.Enabled {
			continue
		}
		if seen[seg.ID] {
			return fmt.Errorf("svp session: duplicate segment %s", seg.ID)
		}
		seen[seg.ID] = true
		if err := validateClock(seg.ID, seg.Start); err != nil {
			return err
		}
		if err := validateClock(seg.ID, seg.End); err != nil {
			return err
		}
		if seg.Start == seg.End {
			return fmt.Errorf("svp session: %s has zero length", seg.ID)
		}
	}
	return nil
}

func validateClock(id string, c Clock) error {
	if c.Hour < 0 || c.Hour > 23 || c.Minute < 0 || c.Minute > 59 {
		return fmt.Errorf("svp session: %s clock %02d:%02d is invalid", id, c.Hour, c.Minute)
	}
	return nil
}

func loadSessionLocation(name string) (*time.Location, error) {
	if name == "" {
		return nil, fmt.Errorf("svp session: timezone is empty")
	}
	loc, err := time.LoadLocation(name)
	if err != nil {
		return nil, fmt.Errorf("svp session: timezone %q: %w", name, err)
	}
	return loc, nil
}

// ResolveSessionBoundary maps a civil date and clock in loc to UTC.
// A clock that does not exist (spring gap) moves to the next valid local instant.
// A clock that occurs twice (autumn) uses the earlier UTC instant.
func ResolveSessionBoundary(loc *time.Location, date CivilDate, clock Clock) (time.Time, error) {
	if loc == nil {
		return time.Time{}, fmt.Errorf("svp session: location is nil")
	}
	if err := validateClock("boundary", clock); err != nil {
		return time.Time{}, err
	}
	want := clockMinutes(clock)
	scanFrom := time.Date(date.Year, date.Month, date.Day, 0, 0, 0, 0, time.UTC).Add(-14 * time.Hour)
	scanTo := scanFrom.Add(52 * time.Hour)

	var matches []time.Time
	var nextValid time.Time
	foundNext := false
	for t := scanFrom; t.Before(scanTo); t = t.Add(time.Minute) {
		local := t.In(loc)
		if local.Year() != date.Year || local.Month() != date.Month || local.Day() != date.Day {
			continue
		}
		got := local.Hour()*60 + local.Minute()
		if got == want && local.Second() == 0 {
			matches = append(matches, t.UTC())
		}
		if !foundNext && got >= want {
			nextValid = t.UTC()
			foundNext = true
		}
	}
	if len(matches) > 0 {
		return matches[0], nil
	}
	if !foundNext {
		return time.Time{}, fmt.Errorf("svp session: no valid instant for %s %02d:%02d", date, clock.Hour, clock.Minute)
	}
	return nextValid, nil
}

func clockMinutes(c Clock) int { return c.Hour*60 + c.Minute }

func (d CivilDate) AddDays(n int) CivilDate {
	t := time.Date(d.Year, d.Month, d.Day, 12, 0, 0, 0, time.UTC).AddDate(0, 0, n)
	return CivilDate{Year: t.Year(), Month: t.Month(), Day: t.Day()}
}

func (d CivilDate) Weekday() time.Weekday {
	return time.Date(d.Year, d.Month, d.Day, 12, 0, 0, 0, time.UTC).Weekday()
}

func (d CivilDate) Before(o CivilDate) bool {
	if d.Year != o.Year {
		return d.Year < o.Year
	}
	if d.Month != o.Month {
		return d.Month < o.Month
	}
	return d.Day < o.Day
}

func (d CivilDate) After(o CivilDate) bool { return o.Before(d) }

func (d CivilDate) String() string {
	return fmt.Sprintf("%04d-%02d-%02d", d.Year, int(d.Month), d.Day)
}

func enumerateDates(from, to CivilDate) []CivilDate {
	var out []CivilDate
	for d := from; !d.After(to); d = d.AddDays(1) {
		out = append(out, d)
	}
	return out
}

func sortWindows(w []SessionWindow) {
	for i := 1; i < len(w); i++ {
		j := i
		for j > 0 && windowLess(w[j], w[j-1]) {
			w[j], w[j-1] = w[j-1], w[j]
			j--
		}
	}
}

func windowLess(a, b SessionWindow) bool {
	if !a.Start.Equal(b.Start) {
		return a.Start.Before(b.Start)
	}
	if a.SegmentID != b.SegmentID {
		return a.SegmentID < b.SegmentID
	}
	return a.OpeningDate.Before(b.OpeningDate)
}

func sortCivil(ds []CivilDate) {
	for i := 1; i < len(ds); i++ {
		j := i
		for j > 0 && ds[j].Before(ds[j-1]) {
			ds[j], ds[j-1] = ds[j-1], ds[j]
			j--
		}
	}
}
