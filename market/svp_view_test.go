package market

import (
	"testing"
	"time"

	"trading_bot/exchange"
)

func TestBuildNamedSessionProfiles_ObservedEdgesAndClosedOnly(t *testing.T) {
	day := time.Date(2026, 6, 1, 0, 0, 0, 0, time.UTC)
	ms := func(h, m int) int64 {
		return day.Add(time.Duration(h)*time.Hour + time.Duration(m)*time.Minute).UnixMilli()
	}
	bar := func(h, m int, vol, high, low, open, close float64) exchange.Kline {
		openMs := ms(h, m)
		return exchange.Kline{
			OpenTime: openMs, CloseTime: openMs + 15*60_000,
			Open: open, High: high, Low: low, Close: close, Volume: vol,
		}
	}
	forming := bar(10, 0, 77, 200, 1, 9, 8)
	forming.CloseTime = time.Now().UnixMilli() + 60_000
	bars := []exchange.Kline{
		bar(9, 15, 11, 110, 90, 100, 101),
		bar(9, 37, 22, 120, 80, 105, 106),
		bar(9, 52, 33, 130, 70, 107, 108),
		bar(16, 0, 44, 140, 60, 109, 110),
		forming,
	}
	spec := NamedWindowSpec{
		ID: "custom", Name: "RTH", Timezone: "UTC",
		Start: Clock{9, 30}, End: Clock{16, 0},
		Weekdays: AllWeekdays(), Enabled: true,
	}
	got, err := BuildNamedSessionProfiles(bars, spec, 4, 70, time.Now().UnixMilli(), "15m")
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 {
		t.Fatalf("occurrences %d", len(got))
	}
	o := got[0]
	if o.LeftMs != ms(9, 37) || o.RightMs != ms(9, 52)+15*60_000 {
		t.Fatalf("edges %d %d", o.LeftMs, o.RightMs)
	}
	if o.High != 130 || o.Low != 70 || o.OpenPrice != 105 || o.ClosePrice != 108 {
		t.Fatalf("prices %+v", o)
	}
	if o.AverageClose != (106+108)/2 || o.BarCount != 2 || o.VAP.BarCount != 2 {
		t.Fatalf("avg %g count %d vap %d", o.AverageClose, o.BarCount, o.VAP.BarCount)
	}
	if o.VAP.TotalVolume != 55 {
		t.Fatalf("volume %g", o.VAP.TotalVolume)
	}
	if o.LeftMs == ms(9, 30) || o.RightMs == ms(16, 0) {
		t.Fatal("rectangle used the clock")
	}
}

func TestBuildNamedSessionProfiles_OverlapKeepsBothNames(t *testing.T) {
	day := time.Date(2026, 6, 1, 11, 0, 0, 0, time.UTC)
	bar := exchange.Kline{
		OpenTime: day.UnixMilli(), CloseTime: day.Add(15 * time.Minute).UnixMilli(),
		Open: 10, High: 12, Low: 9, Close: 11, Volume: 5,
	}
	all := AllWeekdays()
	a, err := BuildNamedSessionProfiles([]exchange.Kline{bar}, NamedWindowSpec{
		ID: "tokyo", Name: "Tokyo", Timezone: "UTC", Start: Clock{9, 0}, End: Clock{12, 0}, Weekdays: all, Enabled: true,
	}, 4, 70, bar.CloseTime+1, "15m")
	if err != nil {
		t.Fatal(err)
	}
	b, err := BuildNamedSessionProfiles([]exchange.Kline{bar}, NamedWindowSpec{
		ID: "london", Name: "London", Timezone: "UTC", Start: Clock{11, 0}, End: Clock{13, 0}, Weekdays: all, Enabled: true,
	}, 4, 70, bar.CloseTime+1, "15m")
	if err != nil {
		t.Fatal(err)
	}
	if len(a) != 1 || len(b) != 1 || a[0].ID != "tokyo" || b[0].ID != "london" {
		t.Fatalf("%+v %+v", a, b)
	}
	if a[0].VAP.TotalVolume != 5 || b[0].VAP.TotalVolume != 5 {
		t.Fatal("overlap dropped a session")
	}
	if a[0].LeftMs != bar.OpenTime || a[0].RightMs != bar.CloseTime {
		t.Fatal("geometry left the bar")
	}
}
