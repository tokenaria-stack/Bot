package indicators_test

import (
	"math"
	"testing"

	"trading_bot/indicators"
)

// Pine v6 reference used by these expectations (not executed here):
//
//	len = input.int(9, minval=1)
//	src = close
//	sma = ta.sma(src, len)          // na until the window is full
//	ema = ta.ema(src, len)          // alpha = 2/(len+1)
//	                                // first bar: ema = src
//	                                // then: ema = alpha*src + (1-alpha)*ema[1]
//
// Expected numbers below are computed in the test, not by copying Update.

func TestSMA_Length1_EqualsSource(t *testing.T) {
	t.Parallel()
	s := indicators.NewSMA(1)
	for _, v := range []float64{4, 9, 1} {
		got := s.Update(v)
		if !s.Ready() || got != v {
			t.Fatalf("length 1 SMA got ready=%v value=%v want %v", s.Ready(), got, v)
		}
	}
}

func TestSMA_WarmupBoundary(t *testing.T) {
	t.Parallel()
	// Independent mean of the latest 3 samples.
	src := []float64{2, 4, 6, 8}
	s := indicators.NewSMA(3)
	if s.Update(src[0]) != 2 || s.Ready() {
		t.Fatal("first sample must not be a complete SMA")
	}
	if s.Update(src[1]) != 3 || s.Ready() {
		t.Fatal("second sample must not be a complete SMA")
	}
	if got := s.Update(src[2]); !s.Ready() || got != 4 {
		t.Fatalf("bar 3 got ready=%v value=%v want 4", s.Ready(), got)
	}
	if got := s.Update(src[3]); !s.Ready() || got != 6 {
		t.Fatalf("bar 4 got ready=%v value=%v want 6", s.Ready(), got)
	}
}

func TestEMA_Length1_EqualsSource(t *testing.T) {
	t.Parallel()
	e := indicators.NewEMA(1)
	for _, v := range []float64{4, 9, 1} {
		got := e.Update(v)
		if !e.Ready() || got != v {
			t.Fatalf("length 1 EMA got ready=%v value=%v want %v", e.Ready(), got, v)
		}
	}
}

func TestEMA_FirstSourceSeed_NotSMASeed(t *testing.T) {
	t.Parallel()
	// Non-flat series. alpha = 2/(3+1) = 0.5.
	// first-source: 1, then 0.5*2+0.5*1 = 1.5, then 0.5*10+0.5*1.5 = 5.75.
	// SMA of the three samples is 13/3, which must not be the third EMA.
	src := []float64{1, 2, 10}
	want := []float64{1, 1.5, 5.75}
	e := indicators.NewEMA(3)
	for i, v := range src {
		got := e.Update(v)
		if !e.Ready() || math.Abs(got-want[i]) > 1e-12 {
			t.Fatalf("bar %d got ready=%v value=%v want %v", i, e.Ready(), got, want[i])
		}
	}
	smaOfWindow := (src[0] + src[1] + src[2]) / 3
	if math.Abs(e.Value()-smaOfWindow) < 1e-9 {
		t.Fatal("EMA matched an SMA seed")
	}
}

func TestSMA_EMA_SaveRestore_FormingBarDoesNotAccumulate(t *testing.T) {
	t.Parallel()
	s := indicators.NewSMA(3)
	for _, v := range []float64{1, 2, 3} {
		s.Update(v)
	}
	s.SaveState()
	closed := s.Value()
	s.Update(100)
	poisoned := s.Update(200)
	s.RestoreState()
	if s.Value() != closed || !s.Ready() {
		t.Fatalf("SMA restore got %v ready=%v want %v", s.Value(), s.Ready(), closed)
	}
	single := s.Update(200)
	// poisoned window is [3,100,200]; single forming update replaces [1,2,3] with [2,3,200].
	if poisoned == single {
		t.Fatalf("two forming updates accumulated: poisoned=%v single=%v", poisoned, single)
	}
	if math.Abs(single-(2+3+200)/3.0) > 1e-12 {
		t.Fatalf("single forming SMA = %v", single)
	}

	e := indicators.NewEMA(3)
	for _, v := range []float64{1, 2, 10} {
		e.Update(v)
	}
	e.SaveState()
	emaClosed := e.Value()
	e.Update(100)
	emaPoisoned := e.Update(200)
	e.RestoreState()
	if math.Abs(e.Value()-emaClosed) > 1e-12 || !e.Ready() {
		t.Fatalf("EMA restore got %v", e.Value())
	}
	emaSingle := e.Update(200)
	alpha := 0.5
	wantSingle := alpha*200 + (1-alpha)*emaClosed
	if math.Abs(emaSingle-wantSingle) > 1e-12 {
		t.Fatalf("single forming EMA = %v want %v", emaSingle, wantSingle)
	}
	if math.Abs(emaPoisoned-emaSingle) < 1e-9 {
		t.Fatal("two forming EMA updates did not accumulate")
	}
}

func TestSMAValues_WarmupIsNotAValue(t *testing.T) {
	t.Parallel()
	out := indicators.SMAValues([]float64{2, 4, 6, 8}, 3)
	if len(out) != 4 || !math.IsNaN(out[0]) || !math.IsNaN(out[1]) || out[2] != 4 || out[3] != 6 {
		t.Fatalf("SMAValues = %v", out)
	}
}

func TestEMAValues_ShortSeriesStillEmits(t *testing.T) {
	t.Parallel()
	out := indicators.EMAValues([]float64{1, 2}, 9)
	if len(out) != 2 || out[0] != 1 {
		t.Fatalf("EMAValues = %v", out)
	}
	alpha := 2.0 / 10.0
	want1 := alpha*2 + (1-alpha)*1
	if math.Abs(out[1]-want1) > 1e-12 {
		t.Fatalf("EMAValues[1] = %v want %v", out[1], want1)
	}
}
