package indicators_test

import (
	"testing"

	"trading_bot/indicators"
)

func TestCheckClassicDivergence_bearishClassA(t *testing.T) {
	t.Parallel()

	pricePeaks := []indicators.Peak{
		{Index: 10, Value: 100, Type: indicators.PeakHigh},
		{Index: 30, Value: 110, Type: indicators.PeakHigh},
	}
	oscPeaks := []indicators.Peak{
		{Index: 10, Value: 5, Type: indicators.PeakHigh},
		{Index: 30, Value: 3, Type: indicators.PeakHigh},
	}

	result := indicators.CheckClassicDivergence(pricePeaks, oscPeaks, 2, 0, 0)
	if result.Direction != indicators.Bearish {
		t.Fatalf("Direction = %q, want %q", result.Direction, indicators.Bearish)
	}
	if result.Class != indicators.ClassA {
		t.Fatalf("Class = %q, want %q", result.Class, indicators.ClassA)
	}
}

func TestCheckClassicDivergence_bullishClassA(t *testing.T) {
	t.Parallel()

	pricePeaks := []indicators.Peak{
		{Index: 10, Value: 90, Type: indicators.PeakLow},
		{Index: 30, Value: 80, Type: indicators.PeakLow},
	}
	oscPeaks := []indicators.Peak{
		{Index: 10, Value: -5, Type: indicators.PeakLow},
		{Index: 30, Value: -2, Type: indicators.PeakLow},
	}

	result := indicators.CheckClassicDivergence(pricePeaks, oscPeaks, 2, 0, 0)
	if result.Direction != indicators.Bullish {
		t.Fatalf("Direction = %q, want %q", result.Direction, indicators.Bullish)
	}
	if result.Class != indicators.ClassA {
		t.Fatalf("Class = %q, want %q", result.Class, indicators.ClassA)
	}
}

func TestCheckClassicDivergence_bearishClassB(t *testing.T) {
	t.Parallel()
	result := indicators.CheckClassicDivergence(
		[]indicators.Peak{
			{Index: 10, Value: 100, Type: indicators.PeakHigh},
			{Index: 30, Value: 100, Type: indicators.PeakHigh},
		},
		[]indicators.Peak{
			{Index: 10, Value: 5, Type: indicators.PeakHigh},
			{Index: 30, Value: 3, Type: indicators.PeakHigh},
		},
		2, 0, 0,
	)
	if result.Direction != indicators.Bearish || result.Class != indicators.ClassB {
		t.Fatalf("got %+v, want bearish Class B", result)
	}
}

func TestCheckClassicDivergence_bullishClassB(t *testing.T) {
	t.Parallel()
	result := indicators.CheckClassicDivergence(
		[]indicators.Peak{
			{Index: 10, Value: 90, Type: indicators.PeakLow},
			{Index: 30, Value: 90, Type: indicators.PeakLow},
		},
		[]indicators.Peak{
			{Index: 10, Value: -5, Type: indicators.PeakLow},
			{Index: 30, Value: -2, Type: indicators.PeakLow},
		},
		2, 0, 0,
	)
	if result.Direction != indicators.Bullish || result.Class != indicators.ClassB {
		t.Fatalf("got %+v, want bullish Class B", result)
	}
}

func TestCheckClassicDivergence_bearishClassC(t *testing.T) {
	t.Parallel()
	result := indicators.CheckClassicDivergence(
		[]indicators.Peak{
			{Index: 10, Value: 100, Type: indicators.PeakHigh},
			{Index: 30, Value: 110, Type: indicators.PeakHigh},
		},
		[]indicators.Peak{
			{Index: 10, Value: 5, Type: indicators.PeakHigh},
			{Index: 30, Value: 5.002, Type: indicators.PeakHigh},
		},
		2, 0, 0,
	)
	if result.Direction != indicators.Bearish || result.Class != indicators.ClassC {
		t.Fatalf("got %+v, want bearish Class C", result)
	}
}

func TestCheckClassicDivergence_bullishClassC(t *testing.T) {
	t.Parallel()
	result := indicators.CheckClassicDivergence(
		[]indicators.Peak{
			{Index: 10, Value: 90, Type: indicators.PeakLow},
			{Index: 30, Value: 80, Type: indicators.PeakLow},
		},
		[]indicators.Peak{
			{Index: 10, Value: -5, Type: indicators.PeakLow},
			{Index: 30, Value: -5.002, Type: indicators.PeakLow},
		},
		2, 0, 0,
	)
	if result.Direction != indicators.Bullish || result.Class != indicators.ClassC {
		t.Fatalf("got %+v, want bullish Class C", result)
	}
}

func TestCheckClassicDivergence_noMatch(t *testing.T) {
	t.Parallel()

	result := indicators.CheckClassicDivergence(
		[]indicators.Peak{{Index: 1, Value: 1, Type: indicators.PeakHigh}},
		[]indicators.Peak{{Index: 2, Value: 1, Type: indicators.PeakHigh}},
		1,
		0, 0,
	)
	if result.Direction != indicators.NoDiv || result.Class != indicators.None {
		t.Fatalf("expected empty result, got %+v", result)
	}
}

func TestCheckClassicDivergence_ABeforeBOnStrictHigher(t *testing.T) {
	t.Parallel()
	result := indicators.CheckClassicDivergence(
		[]indicators.Peak{
			{Index: 10, Value: 100, Type: indicators.PeakHigh},
			{Index: 30, Value: 100.05, Type: indicators.PeakHigh},
		},
		[]indicators.Peak{
			{Index: 10, Value: 5, Type: indicators.PeakHigh},
			{Index: 30, Value: 3, Type: indicators.PeakHigh},
		},
		2, 0, 0,
	)
	if result.Class != indicators.ClassA {
		t.Fatalf("strict higher high inside 0.1%% must stay A, got %+v", result)
	}
}

func TestCheckClassicDivergence_PeakIndexTolerance(t *testing.T) {
	t.Parallel()
	price := []indicators.Peak{
		{Index: 10, Value: 100, Type: indicators.PeakHigh},
		{Index: 30, Value: 110, Type: indicators.PeakHigh},
	}
	osc := []indicators.Peak{
		{Index: 13, Value: 5, Type: indicators.PeakHigh},
		{Index: 33, Value: 3, Type: indicators.PeakHigh},
	}
	miss := indicators.CheckClassicDivergence(price, osc, 2, 0, 0)
	if miss.Class != indicators.None {
		t.Fatalf("tolerance 2 must miss offset 3, got %+v", miss)
	}
	hit := indicators.CheckClassicDivergence(price, osc, 3, 0, 0)
	if hit.Class != indicators.ClassA {
		t.Fatalf("tolerance 3 must match offset 3, got %+v", hit)
	}
}

func TestCheckTripleDivergence_bearish(t *testing.T) {
	t.Parallel()

	pricePeaks := []indicators.Peak{
		{Index: 10, Value: 100, Type: indicators.PeakHigh},
		{Index: 20, Value: 105, Type: indicators.PeakHigh},
		{Index: 30, Value: 110, Type: indicators.PeakHigh},
	}
	oscPeaks := []indicators.Peak{
		{Index: 10, Value: 6, Type: indicators.PeakHigh},
		{Index: 20, Value: 4, Type: indicators.PeakHigh},
		{Index: 30, Value: 2, Type: indicators.PeakHigh},
	}

	result := indicators.CheckTripleDivergence(pricePeaks, oscPeaks, 2)
	if result.Direction != indicators.Bearish || result.Class != indicators.ClassA {
		t.Fatalf("got %+v, want bearish ClassA", result)
	}
	if result.PriceP1.Index != 10 || result.PriceP2.Index != 30 {
		t.Fatalf("expected extreme price peaks P1=10 P3=30, got %+v", result)
	}
}

func TestCheckTripleDivergence_bullish(t *testing.T) {
	t.Parallel()

	pricePeaks := []indicators.Peak{
		{Index: 10, Value: 90, Type: indicators.PeakLow},
		{Index: 20, Value: 85, Type: indicators.PeakLow},
		{Index: 30, Value: 80, Type: indicators.PeakLow},
	}
	oscPeaks := []indicators.Peak{
		{Index: 10, Value: -6, Type: indicators.PeakLow},
		{Index: 20, Value: -4, Type: indicators.PeakLow},
		{Index: 30, Value: -2, Type: indicators.PeakLow},
	}

	result := indicators.CheckTripleDivergence(pricePeaks, oscPeaks, 2)
	if result.Direction != indicators.Bullish || result.Class != indicators.ClassA {
		t.Fatalf("got %+v, want bullish ClassA", result)
	}
}
