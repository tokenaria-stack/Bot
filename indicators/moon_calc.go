package indicators

import (
	"fmt"
	"math"
	"time"
)

// Moon event signs follow the Pine script.
// Phase +1 is the waxing half (after a new moon). Phase -1 is the waning half.
// An event is reported only on the candle whose close first passes that instant.
const (
	MoonWaxing = 1
	MoonWaning = -1
)

// MoonTimeframeSupported reports whether the Pine script can run on this chart.
// timeframe.ismonthly is true for 1M through 12M. Minutes use a lowercase m.
func MoonTimeframeSupported(tf string) bool {
	if tf == "" {
		return false
	}
	if tf[len(tf)-1] != 'M' {
		return true
	}
	for i := 0; i < len(tf)-1; i++ {
		if tf[i] < '0' || tf[i] > '9' {
			return true
		}
	}
	return false
}

// MoonCalc remembers the last completed phase. Update does not know bar identity.
// The caller restores, applies the forming close once, and saves on close.
type MoonCalc struct {
	prevTime  int64
	prevPhase int
	seeded    bool

	snapTime   int64
	snapPhase  int
	snapSeeded bool
}

// MoonSample is one candle result. Event is 0, MoonWaxing (new moon), or MoonWaning (full moon).
type MoonSample struct {
	Phase int
	Event int
}

// Update applies one candle close, in Unix milliseconds, UTC.
func (m *MoonCalc) Update(closeMs int64) MoonSample {
	if m == nil {
		return MoonSample{}
	}
	if !m.seeded {
		t, p := lastCompletedMoon(closeMs)
		m.prevTime = t
		m.prevPhase = p
		m.seeded = true
	}
	evTime, evPhase := estimateMoon(closeMs)
	if evTime >= closeMs {
		evTime = m.prevTime
		evPhase = m.prevPhase
	}
	sample := MoonSample{Phase: m.prevPhase}
	if evTime != m.prevTime {
		sample.Phase = evPhase
		sample.Event = evPhase
	}
	m.prevTime = evTime
	m.prevPhase = sample.Phase
	return sample
}

// SaveState stores the last closed candle.
func (m *MoonCalc) SaveState() {
	if m == nil {
		return
	}
	m.snapTime = m.prevTime
	m.snapPhase = m.prevPhase
	m.snapSeeded = m.seeded
}

// RestoreState rolls back to the last SaveState.
func (m *MoonCalc) RestoreState() {
	if m == nil {
		return
	}
	m.prevTime = m.snapTime
	m.prevPhase = m.snapPhase
	m.seeded = m.snapSeeded
}

// ReplayMoon walks closes once. A forming last close restores the closed save
// and is applied once. Monthly timeframes return an error and no samples.
func ReplayMoon(tf string, closesMs []int64, lastForming bool) ([]MoonSample, error) {
	if !MoonTimeframeSupported(tf) {
		return nil, fmt.Errorf("unsupported timeframe")
	}
	calc := &MoonCalc{}
	if len(closesMs) == 0 {
		return nil, nil
	}
	closed := closesMs
	if lastForming {
		if len(closesMs) == 1 {
			return []MoonSample{calc.Update(closesMs[0])}, nil
		}
		closed = closesMs[:len(closesMs)-1]
	}
	out := make([]MoonSample, 0, len(closesMs))
	for _, ms := range closed {
		out = append(out, calc.Update(ms))
		calc.SaveState()
	}
	if lastForming {
		calc.RestoreState()
		out = append(out, calc.Update(closesMs[len(closesMs)-1]))
	}
	return out, nil
}

func lastCompletedMoon(closeMs int64) (int64, int) {
	evTime, evPhase := estimateMoon(closeMs)
	// The raw estimate can be the next event. Step back about half a lunation
	// until the instant is already before this close. A one-millisecond step
	// stays on the same calendar day and returns the same event.
	for i := 0; i < 4 && evTime >= closeMs; i++ {
		evTime, evPhase = estimateMoon(evTime - 16*24*int64(time.Hour/time.Millisecond))
	}
	return evTime, evPhase
}

func estimateMoon(closeMs int64) (int64, int) {
	utc := time.UnixMilli(closeMs).UTC()
	year := utc.Year()
	doy := dayOfYearUTC(utc)
	k := (float64(doy)/364.25 + float64(year) - 1900) * 12.3685
	var phase int
	if math.Mod(k, 1) < 0.5 {
		k = math.Floor(k)
		phase = MoonWaxing
	} else {
		k = math.Floor(k) + 0.5
		phase = MoonWaning
	}
	return moonTimeMs(k), phase
}

func moonTimeMs(k float64) int64 {
	t := k / 1236.85
	anomalySun := deg2rad(359.2242 + 29.10535608*k - 0.0000333*math.Pow(t, 2) - 0.00000347*math.Pow(t, 3))
	anomalyMoon := deg2rad(306.0253 + 385.81691806*k + 0.0107306*math.Pow(t, 2) + 0.00001236*math.Pow(t, 3))
	f := deg2rad(21.2964 + 390.67050646*k - 0.0016528*math.Pow(t, 2) - 0.00000239*math.Pow(t, 3))
	dev := (0.1734-0.000393*t)*math.Sin(anomalySun) +
		0.0021*math.Sin(2*anomalySun) -
		0.4068*math.Sin(anomalyMoon) +
		0.0161*math.Sin(2*anomalyMoon) -
		0.0004*math.Sin(3*anomalyMoon) +
		0.0104*math.Sin(2*f) -
		0.0051*math.Sin(anomalySun+anomalyMoon) -
		0.0074*math.Sin(anomalySun-anomalyMoon) +
		0.0004*math.Sin(2*f+anomalySun) -
		0.0004*math.Sin(2*f-anomalySun) -
		0.0006*math.Sin(2*f+anomalyMoon) +
		0.0010*math.Sin(2*f-anomalyMoon) +
		0.0005*math.Sin(anomalySun+2*anomalyMoon)
	arg := deg2rad(166.56) + deg2rad(132.87)*t - deg2rad(0.009173)*math.Pow(t, 2)
	jd := 2415020.75933 + 29.53058868*k + 0.0001178*math.Pow(t, 2) - 0.000000155*math.Pow(t, 3) +
		0.00033*math.Sin(arg) + dev
	return UnixMsFromJulian(jd)
}

func dayOfYearUTC(t time.Time) int {
	t = t.UTC()
	year := t.Year()
	leap := year%400 == 0 || (year%4 == 0 && year%100 != 0)
	days := [12]int{31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31}
	if leap {
		days[1] = 29
	}
	n := 0
	for i := 0; i < int(t.Month())-1; i++ {
		n += days[i]
	}
	return n + t.Day()
}

// unixMsFromJulian converts a Julian day the way Pine timestamp() does, in UTC.
// The clock fields are truncated toward zero after Pine's float division.
// UnixMsFromJulian converts a Julian day with Pine's clock truncation, in UTC.
func UnixMsFromJulian(julianDay float64) int64 {
	z := math.Floor(julianDay + 0.5)
	f := math.Mod(julianDay+0.5, 1)
	alpha := math.Floor((z - 1867216.25) / 36524.25)
	a := z
	if z >= 2299161 {
		a = z + 1 + alpha - math.Floor(alpha/4.0)
	}
	b := a + 1524
	c := math.Floor((b - 122.1) / 365.25)
	d := math.Floor(365.25 * c)
	e := math.Floor((b - d) / 30.6001)
	dayFloat := b - d - math.Floor(30.6001*e) + f
	day := int(dayFloat)
	month := int(e - 1)
	if e >= 13.5 {
		month = int(e - 13)
	}
	year := int(c - 4716)
	if float64(month) <= 2.5 {
		year = int(c - 4715)
	}
	frac := math.Mod(dayFloat, 1)
	if frac < 0 {
		frac += 1
	}
	secondTotal := int(frac * 86400)
	hour := secondTotal / 3600
	minute := int((float64(secondTotal) - float64(hour)*3600) / 60)
	second := secondTotal % 60
	return time.Date(year, time.Month(month), day, hour, minute, second, 0, time.UTC).UnixMilli()
}

func deg2rad(v float64) float64 {
	return v * math.Pi / 180
}
