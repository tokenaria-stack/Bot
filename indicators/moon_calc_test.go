package indicators_test

import (
	"testing"
	"time"

	"trading_bot/indicators"
)

func utcMs(y int, m time.Month, d, hh, mm int) int64 {
	return time.Date(y, m, d, hh, mm, 0, 0, time.UTC).UnixMilli()
}

func TestMoonTimeframeSupported(t *testing.T) {
	for _, tf := range []string{"1m", "15m", "1h", "1d", "1w"} {
		if !indicators.MoonTimeframeSupported(tf) {
			t.Fatalf("%s should be supported", tf)
		}
	}
	for _, tf := range []string{"1M", "3M", "12M"} {
		if indicators.MoonTimeframeSupported(tf) {
			t.Fatalf("%s is monthly", tf)
		}
	}
	if _, err := indicators.ReplayMoon("1M", []int64{utcMs(2024, 1, 11, 12, 0)}, false); err == nil {
		t.Fatal("monthly must not invent a phase")
	}
}

func TestDayOfYearLeapBoundary(t *testing.T) {
	// 2024-03-01 is day 61. 1900 is not a leap year; 2000 is.
	mar := time.Date(2024, 3, 1, 0, 0, 0, 0, time.UTC)
	feb := time.Date(1900, 3, 1, 0, 0, 0, 0, time.UTC)
	y2k := time.Date(2000, 3, 1, 0, 0, 0, 0, time.UTC)
	if mar.YearDay() != 61 || feb.YearDay() != 60 || y2k.YearDay() != 61 {
		t.Fatalf("doy %d %d %d", mar.YearDay(), feb.YearDay(), y2k.YearDay())
	}
}

func TestJulianKnownEpoch(t *testing.T) {
	// Meeus: JD 2451545.0 is 2000-01-01 12:00 TT. The Pine conversion is UTC clock
	// arithmetic, so the result is that civil time, not a leap-second correction.
	got := time.UnixMilli(indicators.UnixMsFromJulian(2451545.0)).UTC()
	want := time.Date(2000, 1, 1, 12, 0, 0, 0, time.UTC)
	if got.Sub(want).Abs() > time.Second {
		t.Fatalf("JD 2451545.0 -> %s want %s", got, want)
	}
}

func TestPublishedMoonInstants(t *testing.T) {
	// NASA approximate UTC instants. This is the Pine estimate, not JPL.
	// Tolerance is 6 hours. These are not a TradingView runtime comparison.
	checks := []struct {
		name  string
		when  time.Time
		phase int
	}{
		{"new 2024-01-11", time.Date(2024, 1, 11, 11, 57, 0, 0, time.UTC), indicators.MoonWaxing},
		{"full 2024-01-25", time.Date(2024, 1, 25, 17, 54, 0, 0, time.UTC), indicators.MoonWaning},
		{"new 2023-12-12", time.Date(2023, 12, 12, 23, 32, 0, 0, time.UTC), indicators.MoonWaxing},
	}
	for _, c := range checks {
		start := c.when.Add(-48 * time.Hour)
		var closes []int64
		for i := 0; i < 96; i++ {
			closes = append(closes, start.Add(time.Duration(i)*time.Hour).UnixMilli())
		}
		samples, err := indicators.ReplayMoon("1h", closes, false)
		if err != nil {
			t.Fatal(err)
		}
		found := -1
		for i, s := range samples {
			if s.Event == c.phase {
				found = i
				break
			}
		}
		if found < 0 {
			t.Fatalf("%s: no event", c.name)
		}
		delta := time.UnixMilli(closes[found]).Sub(c.when)
		if delta < 0 {
			delta = -delta
		}
		if delta > 6*time.Hour {
			t.Fatalf("%s marked %s, delta %s", c.name, time.UnixMilli(closes[found]).UTC(), delta)
		}
		if found+1 < len(samples) && samples[found+1].Event != 0 {
			t.Fatalf("%s duplicated on the next bar", c.name)
		}
	}
}

func TestReplayMoon_WindowStartDoesNotChangeOverlap(t *testing.T) {
	// Hourly closes across a new moon. Two windows overlap.
	start := time.Date(2024, 1, 10, 0, 0, 0, 0, time.UTC)
	var all []int64
	for i := 0; i < 80; i++ {
		all = append(all, start.Add(time.Duration(i)*time.Hour).UnixMilli())
	}
	full, err := indicators.ReplayMoon("1h", all, false)
	if err != nil {
		t.Fatal(err)
	}
	late, err := indicators.ReplayMoon("1h", all[30:], false)
	if err != nil {
		t.Fatal(err)
	}
	events := 0
	for i := range late {
		if full[i+30] != late[i] {
			t.Fatalf("overlap bar %d full %+v late %+v", i, full[i+30], late[i])
		}
		if late[i].Event != 0 {
			events++
		}
	}
	if events != 1 {
		t.Fatalf("events in the late window %d", events)
	}
	if late[0].Event != 0 {
		t.Fatal("first bar of a mid-phase window must not be an event")
	}
}

func TestReplayMoon_FormingDoesNotRepeatEvent(t *testing.T) {
	start := time.Date(2024, 1, 11, 0, 0, 0, 0, time.UTC)
	var closes []int64
	for i := 0; i < 20; i++ {
		closes = append(closes, start.Add(time.Duration(i)*time.Hour).UnixMilli())
	}
	closed, err := indicators.ReplayMoon("1h", closes, false)
	if err != nil {
		t.Fatal(err)
	}
	formingCloses := append(append([]int64{}, closes[:len(closes)-1]...), closes[len(closes)-1]+30*60*1000)
	forming, err := indicators.ReplayMoon("1h", formingCloses, true)
	if err != nil {
		t.Fatal(err)
	}
	if forming[len(forming)-2] != closed[len(closed)-2] {
		t.Fatal("closed prefix changed")
	}
	again := append(formingCloses[:len(formingCloses)-1], formingCloses[len(formingCloses)-1]+10*60*1000)
	second, err := indicators.ReplayMoon("1h", again, true)
	if err != nil {
		t.Fatal(err)
	}
	if second[len(second)-2] != forming[len(forming)-2] {
		t.Fatal("second forming update moved the closed state")
	}
}
