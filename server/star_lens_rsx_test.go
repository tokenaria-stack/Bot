package server

import (
	"testing"

	"trading_bot/forecast/starlens"
)

func TestLensSourceFor(t *testing.T) {
	if lensSourceFor(nil) != nil {
		t.Fatal("empty")
	}
	if lensSourceFor([]starlens.Clause{starlens.Side("up")}) != nil {
		t.Fatal("side")
	}
	src := lensSourceFor([]starlens.Clause{{Kind: starlens.KindRSXExtremeFast, Interval: "15m"}})
	if src == nil {
		t.Fatal("fast")
	}
	src2 := lensSourceFor([]starlens.Clause{{Kind: starlens.KindRSXExtremeSteps, Interval: "1h"}})
	if src2 != src {
		t.Fatal("shared cache")
	}
}
