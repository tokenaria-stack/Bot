package market

import (
	"testing"
	"time"

	"trading_bot/exchange"
)

func sessionWindowMs(start, end int64) SessionWindow {
	return SessionWindow{
		Kind:  WindowPartition,
		Start: time.UnixMilli(start).UTC(),
		End:   time.UnixMilli(end).UTC(),
	}
}

func bar15(openMin int, vol, high, low float64) exchange.Kline {
	open := int64(openMin) * 60_000
	return exchange.Kline{
		OpenTime:  open,
		CloseTime: open + 15*60_000,
		Open:      100,
		High:      high,
		Low:       low,
		Close:     100,
		Volume:    vol,
	}
}

func TestSelectSessionBars_OpenTimeHalfOpen(t *testing.T) {
	// Session 09:30–10:15. 09:15 closes on the boundary and stays out.
	bars := []exchange.Kline{
		bar15(9*60+15, 11, 110, 90),
		bar15(9*60+30, 22, 120, 80),
		bar15(9*60+45, 33, 130, 70),
		bar15(10*60+15, 44, 140, 60),
		bar15(10*60+30, 55, 150, 50),
	}
	w := sessionWindowMs(bars[1].OpenTime, bars[3].OpenTime)
	got, err := SelectSessionBars(bars, w)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[0].OpenTime != bars[1].OpenTime || got[1].OpenTime != bars[2].OpenTime {
		t.Fatalf("selected %+v", got)
	}
	bars[1].Volume = -1
	if got[0].Volume != 22 {
		t.Fatal("selector mutated or aliased input")
	}
}

func TestProfileSessionBars_VAPParityAndFRVPDifference(t *testing.T) {
	bars := []exchange.Kline{
		bar15(9*60+15, 11, 110, 90),
		bar15(9*60+30, 22, 120, 80),
		bar15(9*60+45, 33, 105, 95),
		bar15(10*60+15, 44, 140, 60),
		bar15(10*60+30, 55, 150, 50),
	}
	// Unsorted and a duplicate 09:30. Last duplicate wins.
	dup := bars[1]
	dup.Volume = 99
	dup.High = 121
	input := []exchange.Kline{bars[4], bars[2], bars[0], bars[1], dup, bars[3]}
	w := sessionWindowMs((9*60+30)*60_000, (10*60+15)*60_000)

	prof, err := ProfileSessionBars(input, w, 8)
	if err != nil {
		t.Fatal(err)
	}
	if !prof.HasBars || len(prof.Bars) != 2 {
		t.Fatalf("bars %d", len(prof.Bars))
	}
	if prof.Bars[0].Volume != 99 || prof.Bars[1].Volume != 33 {
		t.Fatalf("volumes %g %g", prof.Bars[0].Volume, prof.Bars[1].Volume)
	}
	if prof.VAP.BarCount != 2 {
		t.Fatalf("BarCount %d", prof.VAP.BarCount)
	}
	if !exchange.VolumeFloatEqual(prof.VAP.TotalVolume, 99+33) {
		t.Fatalf("total %g", prof.VAP.TotalVolume)
	}
	if prof.Low != 80 || prof.High != 121 || prof.VAP.Low != prof.Low || prof.VAP.High != prof.High {
		t.Fatalf("range profile %g %g vap %g %g", prof.Low, prof.High, prof.VAP.Low, prof.VAP.High)
	}

	// FRVP overlap from 09:30 still takes the 09:15 bar because its close equals the range start.
	frvp, err := ComputeVAP(bars, VAPSpec{
		RangeStartMs: w.Start.UnixMilli(),
		RangeEndMs:   w.End.UnixMilli(),
		AsOfMs:       bars[len(bars)-1].CloseTime,
		Rows:         8,
	})
	if err != nil {
		t.Fatal(err)
	}
	if frvp.BarCount != 3 || !exchange.VolumeFloatEqual(frvp.TotalVolume, 11+22+33) {
		t.Fatalf("FRVP overlap count %d vol %g", frvp.BarCount, frvp.TotalVolume)
	}
}

func TestProfileSessionBars_EmptyAndInvalid(t *testing.T) {
	w := sessionWindowMs(0, 60_000)
	prof, err := ProfileSessionBars(nil, w, 4)
	if err != nil {
		t.Fatal(err)
	}
	if prof.HasBars || prof.VAP.BarCount != 0 || prof.VAP.POCIndex != -1 || prof.VAP.TotalVolume != 0 {
		t.Fatalf("%+v", prof)
	}
	w.End = w.Start
	if _, err := ProfileSessionBars(nil, w, 4); err == nil {
		t.Fatal("invalid window")
	}
}
