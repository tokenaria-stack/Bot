package market

import (
	"math"
	"testing"

	"trading_bot/exchange"
)

// Chapter 3A hand fixture (linear, rows=4, va=70).
func chapter3AFixtureBars() []exchange.Kline {
	// Abstract 1m bars: OpenTime 0,60,120,180; CloseTime = Open+59999.
	return []exchange.Kline{
		{OpenTime: 0, CloseTime: 59_999, Open: 100, High: 102, Low: 100, Close: 101, Volume: 40},
		{OpenTime: 60_000, CloseTime: 119_999, Open: 101, High: 103, Low: 100.5, Close: 102.5, Volume: 60},
		{OpenTime: 120_000, CloseTime: 179_999, Open: 102.5, High: 104, Low: 102, Close: 103, Volume: 80},
		{OpenTime: 180_000, CloseTime: 239_999, Open: 103, High: 103.5, Low: 101, Close: 101.5, Volume: 20},
	}
}

func fixtureSpec() VAPSpec {
	return VAPSpec{
		Symbol:       "BTCUSDT",
		CalcInterval: "1m",
		RangeStartMs: 0,
		RangeEndMs:   240_000,
		AsOfMs:       239_999,
		Rows:         4,
		Binning:      VAPBinningLinear,
		VAPercent:    70,
	}
}

func TestComputeVAP_LinearFixture(t *testing.T) {
	got, err := ComputeVAP(chapter3AFixtureBars(), fixtureSpec())
	if err != nil {
		t.Fatal(err)
	}
	if got.BarCount != 4 {
		t.Fatalf("BarCount=%d", got.BarCount)
	}
	if got.Rows != 4 || got.Low != 100 || got.High != 104 {
		t.Fatalf("domain rows=%d low=%g high=%g", got.Rows, got.Low, got.High)
	}
	wantVol := []float64{32, 52, 72, 44}
	for i := range wantVol {
		if !exchange.VolumeFloatEqual(got.Volume[i], wantVol[i]) {
			t.Fatalf("bin[%d]=%g want %g (all=%v)", i, got.Volume[i], wantVol[i], got.Volume)
		}
	}
	if got.POCIndex != 2 {
		t.Fatalf("POCIndex=%d", got.POCIndex)
	}
	if !exchange.VolumeFloatEqual(got.POCPrice, 102.5) {
		t.Fatalf("POCPrice=%g", got.POCPrice)
	}
	if !exchange.VolumeFloatEqual(got.VAL, 101) || !exchange.VolumeFloatEqual(got.VAH, 104) {
		t.Fatalf("VA VAL=%g VAH=%g", got.VAL, got.VAH)
	}
	if !exchange.VolumeFloatEqual(got.TotalVolume, 200) {
		t.Fatalf("TotalVolume=%g", got.TotalVolume)
	}
	if got.Contract != vapContractID {
		t.Fatalf("Contract=%q", got.Contract)
	}
}

func TestComputeVAP_VolumeConservation(t *testing.T) {
	got, err := ComputeVAP(chapter3AFixtureBars(), fixtureSpec())
	if err != nil {
		t.Fatal(err)
	}
	var sum float64
	for _, v := range got.Volume {
		sum += v
	}
	if !exchange.VolumeFloatEqual(sum, 200) || !exchange.VolumeFloatEqual(got.TotalVolume, 200) {
		t.Fatalf("conservation sum=%g total=%g", sum, got.TotalVolume)
	}
}

func TestComputeVAP_LogBinConstruction(t *testing.T) {
	bars := []exchange.Kline{
		{OpenTime: 0, CloseTime: 999, Open: 100, High: 1000, Low: 100, Close: 500, Volume: 10},
	}
	spec := VAPSpec{
		RangeStartMs: 0, RangeEndMs: 1000, AsOfMs: 999,
		Rows: 4, Binning: VAPBinningLog, VAPercent: 70,
	}
	got, err := ComputeVAP(bars, spec)
	if err != nil {
		t.Fatal(err)
	}
	if got.Rows != 4 || got.BinLow[0] != 100 || got.BinHigh[3] != 1000 {
		t.Fatalf("edges low0=%g high3=%g", got.BinLow[0], got.BinHigh[3])
	}
	// Equal width in ln space.
	w0 := math.Log(got.BinHigh[0]) - math.Log(got.BinLow[0])
	for i := 1; i < 3; i++ {
		w := math.Log(got.BinHigh[i]) - math.Log(got.BinLow[i])
		if math.Abs(w-w0) > 1e-12 {
			t.Fatalf("log width[%d]=%g want %g", i, w, w0)
		}
	}
	// POC display uses arithmetic midpoint of price edges, not exp(mid ln).
	poc := got.POCIndex
	wantMid := 0.5 * (got.BinLow[poc] + got.BinHigh[poc])
	if got.POCPrice != wantMid {
		t.Fatalf("POCPrice=%g want arithmetic mid %g", got.POCPrice, wantMid)
	}
	if !exchange.VolumeFloatEqual(got.TotalVolume, 10) {
		t.Fatalf("TotalVolume=%g", got.TotalVolume)
	}
}

func TestComputeVAP_LogRejectsNonPositive(t *testing.T) {
	bars := []exchange.Kline{
		{OpenTime: 0, CloseTime: 999, Open: 1, High: 2, Low: 0, Close: 1, Volume: 1},
	}
	_, err := ComputeVAP(bars, VAPSpec{
		RangeStartMs: 0, RangeEndMs: 1000, Rows: 4, Binning: VAPBinningLog,
	})
	if err == nil {
		t.Fatal("expected error for non-positive log domain")
	}
}

func TestComputeVAP_POCAndVATieBreak(t *testing.T) {
	// Equal bin volumes → POC lowest index 0.
	bars := []exchange.Kline{
		{OpenTime: 0, CloseTime: 999, Open: 10, High: 12, Low: 10, Close: 11, Volume: 50},
		{OpenTime: 1000, CloseTime: 1999, Open: 12, High: 14, Low: 12, Close: 13, Volume: 50},
	}
	got, err := ComputeVAP(bars, VAPSpec{
		RangeStartMs: 0, RangeEndMs: 2000, AsOfMs: 1999,
		Rows: 4, VAPercent: 50,
	})
	if err != nil {
		t.Fatal(err)
	}
	// Domain [10,14], width 1 → four bins of 25. POC=0.
	if got.POCIndex != 0 {
		t.Fatalf("POCIndex=%d want 0 (lowest on tie)", got.POCIndex)
	}
	if !exchange.VolumeFloatEqual(got.VAL, 10) || !exchange.VolumeFloatEqual(got.VAH, 12) {
		t.Fatalf("VA VAL=%g VAH=%g", got.VAL, got.VAH)
	}

	// Mid POC with equal neighbors → expand lower-price side first.
	mid := []exchange.Kline{
		{OpenTime: 0, CloseTime: 999, Open: 10, High: 11, Low: 10, Close: 10.5, Volume: 10},
		{OpenTime: 1000, CloseTime: 1999, Open: 11, High: 12, Low: 11, Close: 11.5, Volume: 10},
		{OpenTime: 2000, CloseTime: 2999, Open: 12, High: 13, Low: 12, Close: 12.5, Volume: 100},
		{OpenTime: 3000, CloseTime: 3999, Open: 13, High: 14, Low: 13, Close: 13.5, Volume: 10},
		{OpenTime: 4000, CloseTime: 4999, Open: 14, High: 15, Low: 14, Close: 14.5, Volume: 10},
	}
	got, err = ComputeVAP(mid, VAPSpec{
		RangeStartMs: 0, RangeEndMs: 5000, Rows: 5, VAPercent: 75,
	})
	if err != nil {
		t.Fatal(err)
	}
	// Bins 10/10/100/10/10; POC=2; target=105. Expand: below==above → lower first → {1,2}.
	if got.POCIndex != 2 {
		t.Fatalf("mid POCIndex=%d", got.POCIndex)
	}
	if !exchange.VolumeFloatEqual(got.VAL, 11) || !exchange.VolumeFloatEqual(got.VAH, 13) {
		t.Fatalf("mid VA tie VAL=%g VAH=%g want 11/13", got.VAL, got.VAH)
	}
}

func TestComputeVAP_RangeBoundarySelection(t *testing.T) {
	bars := chapter3AFixtureBars()
	// Half-open end excludes bar opening at RangeEndMs.
	spec := fixtureSpec()
	spec.RangeStartMs = 60_000
	spec.RangeEndMs = 180_000 // excludes bar4 (open 180000); includes bar2,3
	got, err := ComputeVAP(bars, spec)
	if err != nil {
		t.Fatal(err)
	}
	if got.BarCount != 2 {
		t.Fatalf("BarCount=%d want 2", got.BarCount)
	}
	if !exchange.VolumeFloatEqual(got.TotalVolume, 140) {
		t.Fatalf("TotalVolume=%g want 140", got.TotalVolume)
	}

	// CloseTime < RangeStart excludes bar1 when range starts after its close.
	spec.RangeStartMs = 120_000
	spec.RangeEndMs = 240_000
	got, err = ComputeVAP(bars, spec)
	if err != nil {
		t.Fatal(err)
	}
	if got.BarCount != 2 { // bars 3 and 4
		t.Fatalf("BarCount=%d want 2", got.BarCount)
	}

	// AsOf cuts forming/future closes.
	spec = fixtureSpec()
	spec.AsOfMs = 119_999 // only first two bars closed
	got, err = ComputeVAP(bars, spec)
	if err != nil {
		t.Fatal(err)
	}
	if got.BarCount != 2 || !exchange.VolumeFloatEqual(got.TotalVolume, 100) {
		t.Fatalf("asOf BarCount=%d vol=%g", got.BarCount, got.TotalVolume)
	}
}

func TestComputeVAP_DuplicateOpenTimeLastWins(t *testing.T) {
	bars := []exchange.Kline{
		{OpenTime: 0, CloseTime: 999, Open: 100, High: 101, Low: 100, Close: 100.5, Volume: 10},
		{OpenTime: 0, CloseTime: 999, Open: 100, High: 101, Low: 100, Close: 100.5, Volume: 99},
	}
	got, err := ComputeVAP(bars, VAPSpec{RangeStartMs: 0, RangeEndMs: 1000, Rows: 4})
	if err != nil {
		t.Fatal(err)
	}
	if got.BarCount != 1 || !exchange.VolumeFloatEqual(got.TotalVolume, 99) {
		t.Fatalf("BarCount=%d vol=%g", got.BarCount, got.TotalVolume)
	}
}

func TestComputeVAP_HighEqualsLow(t *testing.T) {
	bars := []exchange.Kline{
		{OpenTime: 0, CloseTime: 999, Open: 100, High: 100, Low: 100, Close: 100, Volume: 7},
		{OpenTime: 1000, CloseTime: 1999, Open: 102, High: 104, Low: 102, Close: 103, Volume: 3},
	}
	got, err := ComputeVAP(bars, VAPSpec{RangeStartMs: 0, RangeEndMs: 2000, Rows: 4})
	if err != nil {
		t.Fatal(err)
	}
	// Domain [100,104]; zero-range bar dumps 7 into B0 [100,101).
	if !exchange.VolumeFloatEqual(got.Volume[0], 7) {
		t.Fatalf("B0=%g want 7 (zero-range allocation)", got.Volume[0])
	}
	if !exchange.VolumeFloatEqual(got.TotalVolume, 10) {
		t.Fatalf("TotalVolume=%g", got.TotalVolume)
	}
}

func TestComputeVAP_DegenerateSinglePrice(t *testing.T) {
	bars := []exchange.Kline{
		{OpenTime: 0, CloseTime: 999, Open: 50, High: 50, Low: 50, Close: 50, Volume: 5},
	}
	got, err := ComputeVAP(bars, VAPSpec{RangeStartMs: 0, RangeEndMs: 1000, Rows: 8})
	if err != nil {
		t.Fatal(err)
	}
	if got.Rows != 1 || got.POCIndex != 0 || !exchange.VolumeFloatEqual(got.TotalVolume, 5) {
		t.Fatalf("rows=%d poc=%d vol=%g", got.Rows, got.POCIndex, got.TotalVolume)
	}
	if got.POCPrice != 50 || got.VAL != 50 || got.VAH != 50 {
		t.Fatalf("markers poc=%g val=%g vah=%g", got.POCPrice, got.VAL, got.VAH)
	}
}

func TestComputeVAP_EmptyAndZeroVolume(t *testing.T) {
	empty, err := ComputeVAP(nil, VAPSpec{RangeStartMs: 0, RangeEndMs: 1000, Rows: 4})
	if err != nil {
		t.Fatal(err)
	}
	if empty.BarCount != 0 || empty.POCIndex != -1 || empty.TotalVolume != 0 {
		t.Fatalf("empty=%+v", empty)
	}

	bars := []exchange.Kline{
		{OpenTime: 0, CloseTime: 999, Open: 1, High: 2, Low: 1, Close: 1.5, Volume: 0},
	}
	z, err := ComputeVAP(bars, VAPSpec{RangeStartMs: 0, RangeEndMs: 1000, Rows: 4})
	if err != nil {
		t.Fatal(err)
	}
	if z.BarCount != 1 || z.POCIndex != -1 || z.TotalVolume != 0 {
		t.Fatalf("zero-vol markers should be omitted: %+v", z)
	}
}

func TestComputeVAP_InvalidSpec(t *testing.T) {
	_, err := ComputeVAP(nil, VAPSpec{RangeStartMs: 10, RangeEndMs: 10, Rows: 4})
	if err == nil {
		t.Fatal("expected range error")
	}
	_, err = ComputeVAP(nil, VAPSpec{RangeStartMs: 0, RangeEndMs: 10, Rows: 1})
	if err == nil {
		t.Fatal("expected rows error")
	}
}
