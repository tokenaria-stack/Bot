package indicators_test

import (
	"math"
	"testing"

	"trading_bot/indicators"
)

func popStdev(xs []float64) float64 {
	n := float64(len(xs))
	sum := 0.0
	for _, v := range xs {
		sum += v
	}
	mean := sum / n
	var acc float64
	for _, v := range xs {
		d := v - mean
		acc += d * d
	}
	return math.Sqrt(acc / n)
}

func smaLast(xs []float64) float64 {
	sum := 0.0
	for _, v := range xs {
		sum += v
	}
	return sum / float64(len(xs))
}

func emaSeries(xs []float64, length int) []float64 {
	alpha := 2.0 / float64(length+1)
	out := make([]float64, len(xs))
	out[0] = xs[0]
	for i := 1; i < len(xs); i++ {
		out[i] = alpha*xs[i] + (1-alpha)*out[i-1]
	}
	return out
}

func TestBandCalc_SMAReadyAtLength20(t *testing.T) {
	src := make([]float64, 25)
	for i := range src {
		src[i] = float64(i + 1)
	}
	c, err := indicators.NewBandCalc("sma", 20, 2)
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 19; i++ {
		_, _, _, ready := c.Update(src[i])
		if ready {
			t.Fatalf("ready at sample %d", i+1)
		}
	}
	basis, upper, lower, ready := c.Update(src[19])
	if !ready {
		t.Fatal("sample 20 must be ready")
	}
	window := src[:20]
	wantBasis := smaLast(window)
	wantDev := popStdev(window)
	if math.Abs(basis-wantBasis) > 1e-9 {
		t.Fatalf("basis %v want %v", basis, wantBasis)
	}
	if math.Abs((upper-basis)/2-wantDev) > 1e-9 {
		t.Fatalf("dev %v want %v", (upper-basis)/2, wantDev)
	}
	if math.Abs(upper-(wantBasis+2*wantDev)) > 1e-9 || math.Abs(lower-(wantBasis-2*wantDev)) > 1e-9 {
		t.Fatalf("bands %v %v", upper, lower)
	}
}

func TestBandCalc_EMADiffersFromSMAAndWaitsForWindow(t *testing.T) {
	src := []float64{1, 2, 10, 4, 7}
	sma, err := indicators.NewBandCalc("sma", 3, 2)
	if err != nil {
		t.Fatal(err)
	}
	ema, err := indicators.NewBandCalc("ema", 3, 2)
	if err != nil {
		t.Fatal(err)
	}
	emaRef := emaSeries(src, 3)
	for i, v := range src {
		sb, _, _, sReady := sma.Update(v)
		eb, _, _, eReady := ema.Update(v)
		if i < 2 {
			if sReady || eReady {
				t.Fatalf("ready before window at %d", i)
			}
			continue
		}
		if !sReady || !eReady {
			t.Fatalf("not ready at %d", i)
		}
		wantSMA := smaLast(src[i-2 : i+1])
		wantDev := popStdev(src[i-2 : i+1])
		if math.Abs(sb-wantSMA) > 1e-9 {
			t.Fatalf("sma %v want %v", sb, wantSMA)
		}
		if math.Abs(eb-emaRef[i]) > 1e-9 {
			t.Fatalf("ema %v want %v", eb, emaRef[i])
		}
		if math.Abs(sb-eb) < 1e-9 {
			t.Fatal("sma and ema matched")
		}
		if math.Abs(wantDev-popStdev([]float64{emaRef[i-2], emaRef[i-1], emaRef[i]})) < 1e-9 && i == 2 {
			t.Fatal("source deviation matched a deviation of the basis")
		}
	}
}

func TestBandCalc_DeviationUsesSourceNotBasis(t *testing.T) {
	src := []float64{1, 100, 1}
	c, err := indicators.NewBandCalc("ema", 3, 1)
	if err != nil {
		t.Fatal(err)
	}
	var basis, upper float64
	for _, v := range src {
		basis, upper, _, _ = c.Update(v)
	}
	sourceDev := popStdev(src)
	basisDev := popStdev(emaSeries(src, 3))
	got := upper - basis
	if math.Abs(got-sourceDev) > 1e-9 {
		t.Fatalf("dev %v want source %v", got, sourceDev)
	}
	if math.Abs(got-basisDev) < 1e-6 {
		t.Fatal("deviation matched the basis series")
	}
}

func TestBandCalc_FlatSeries(t *testing.T) {
	c, err := indicators.NewBandCalc("sma", 4, 2)
	if err != nil {
		t.Fatal(err)
	}
	var basis, upper, lower float64
	var ready bool
	for i := 0; i < 4; i++ {
		basis, upper, lower, ready = c.Update(7)
	}
	if !ready || basis != 7 || upper != 7 || lower != 7 {
		t.Fatalf("flat bands %v %v %v ready %v", basis, upper, lower, ready)
	}
}

func TestBandSource(t *testing.T) {
	o, h, l, c := 1.0, 4.0, 0.5, 2.0
	if v, _ := indicators.BandSource("open", o, h, l, c); v != 1 {
		t.Fatal(v)
	}
	if v, _ := indicators.BandSource("high", o, h, l, c); v != 4 {
		t.Fatal(v)
	}
	if v, _ := indicators.BandSource("low", o, h, l, c); v != 0.5 {
		t.Fatal(v)
	}
	if v, _ := indicators.BandSource("close", o, h, l, c); v != 2 {
		t.Fatal(v)
	}
	if _, err := indicators.BandSource("hl2", o, h, l, c); err == nil {
		t.Fatal("hl2")
	}
}

func TestBandCalc_Multiplier(t *testing.T) {
	src := []float64{1, 2, 3, 6}
	one, _ := indicators.NewBandCalc("sma", 4, 1)
	two, _ := indicators.NewBandCalc("sma", 4, 3)
	var b1, u1, l1, b2, u2, l2 float64
	for _, v := range src {
		b1, u1, l1, _ = one.Update(v)
		b2, u2, l2, _ = two.Update(v)
	}
	if math.Abs(b1-b2) > 1e-12 {
		t.Fatal("multiplier changed the basis")
	}
	if math.Abs((u2-b2)/(u1-b1)-3) > 1e-9 || math.Abs((b2-l2)/(b1-l1)-3) > 1e-9 {
		t.Fatalf("scale %v %v / %v %v", u2, l2, u1, l1)
	}
}

func TestBandPlotIndex_DoesNotChangeValues(t *testing.T) {
	c, _ := indicators.NewBandCalc("sma", 2, 2)
	_, _, _, ready := c.Update(1)
	if ready {
		t.Fatal("early ready")
	}
	basis, upper, lower, ready := c.Update(3)
	if !ready || math.Abs(basis-2) > 1e-12 {
		t.Fatalf("calc %v %v", basis, ready)
	}
	if _, ok := indicators.BandPlotIndex(1, 1, 2); ok {
		t.Fatal("past the window")
	}
	j, ok := indicators.BandPlotIndex(1, -1, 2)
	if !ok || j != 0 {
		t.Fatalf("shift %d %v", j, ok)
	}
	again, up2, lo2, _ := c.Update(5)
	if again == basis && up2 == upper && lo2 == lower {
		t.Fatal("a new sample left the bands unchanged")
	}
	if _, ok := indicators.BandPlotIndex(0, 501, 3); ok {
		t.Fatal("offset 501")
	}
}

func TestNewBandCalc_RejectsBadConfig(t *testing.T) {
	if _, err := indicators.NewBandCalc("wma", 20, 2); err == nil {
		t.Fatal("wma")
	}
	if _, err := indicators.NewBandCalc("sma", 0, 2); err == nil {
		t.Fatal("length")
	}
	if _, err := indicators.NewBandCalc("sma", 20, 0); err == nil {
		t.Fatal("mult 0")
	}
	if _, err := indicators.NewBandCalc("ema", 20, 50.1); err == nil {
		t.Fatal("mult high")
	}
	if _, err := indicators.NewBandCalc("sma", 20, 2); err != nil {
		t.Fatal(err)
	}
}

func TestReplayBand_FormingReplacesAndOffsetKeepsValues(t *testing.T) {
	closed, err := indicators.ReplayBand("sma", 2, 2, []float64{1, 3, 5}, false)
	if err != nil {
		t.Fatal(err)
	}
	forming, err := indicators.ReplayBand("sma", 2, 2, []float64{1, 3, 9}, true)
	if err != nil {
		t.Fatal(err)
	}
	if !forming[2].Ready || forming[2].Basis == closed[2].Basis {
		t.Fatalf("forming basis %v closed %v", forming[2].Basis, closed[2].Basis)
	}
	if math.Abs(forming[2].Basis-(3+9)/2.0) > 1e-9 {
		t.Fatalf("forming kept both updates: %v", forming[2].Basis)
	}
	if math.Abs(forming[1].Basis-closed[1].Basis) > 1e-12 {
		t.Fatal("closed sample changed")
	}
	j, ok := indicators.BandPlotIndex(2, 1, 3)
	if ok {
		t.Fatalf("positive offset past the window at %d", j)
	}
	j, ok = indicators.BandPlotIndex(2, -1, 3)
	if !ok || j != 1 || forming[2].Basis == forming[1].Basis {
		t.Fatalf("left shift %d %v values %v %v", j, ok, forming[2].Basis, forming[1].Basis)
	}
}

func TestBandCalc_FormingUpdateDoesNotAccumulate(t *testing.T) {
	c, err := indicators.NewBandCalc("sma", 3, 2)
	if err != nil {
		t.Fatal(err)
	}
	c.Update(1)
	c.Update(2)
	c.Update(3)
	c.SaveState()
	c.Update(100)
	poisonB, _, _, poisonReady := c.Update(200)
	c.RestoreState()
	oneB, _, _, oneReady := c.Update(200)
	if !poisonReady || !oneReady || poisonB == oneB {
		t.Fatalf("poison %v one %v", poisonB, oneB)
	}
	if math.Abs(oneB-(2+3+200)/3.0) > 1e-9 {
		t.Fatalf("single forming basis %v", oneB)
	}
}
