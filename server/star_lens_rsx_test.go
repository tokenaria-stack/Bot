package server

import (
	"fmt"
	"strings"
	"testing"

	"trading_bot/forecast/starlens"
	"trading_bot/market"
)

func TestLensSourceFor(t *testing.T) {
	if lensSourceFor(nil) != nil {
		t.Fatal("empty")
	}
	if lensSourceFor([]starlens.Clause{starlens.Side("up")}) != nil {
		t.Fatal("side")
	}
	if lensSourceFor([]starlens.Clause{{Kind: starlens.KindRSXDivFractalA, Interval: "15m"}}) == nil {
		t.Fatal("fractal")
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

func TestLensRSXCacheIdentity(t *testing.T) {
	research := market.ResearchRSXSettings()
	k15, err := lensRSXCacheKey("15m", research)
	if err != nil {
		t.Fatal(err)
	}
	k1h, err := lensRSXCacheKey("1h", research)
	if err != nil {
		t.Fatal(err)
	}
	if k15 == k1h {
		t.Fatal("timeframe")
	}
	span, ok := market.StarResearchKlineSpan("15m")
	if !ok {
		t.Fatal("span")
	}
	for _, part := range []string{
		fmt.Sprintf("%d", span.FirstOpen),
		fmt.Sprintf("%d", span.LastOpen),
		fmt.Sprintf("%d", span.AsOf),
		market.ResearchMarketKey().Instrument,
	} {
		if !strings.Contains(k15, part) {
			t.Fatalf("missing %s in %s", part, k15)
		}
	}
	other := research
	other.Length = 21
	kLen, err := lensRSXCacheKey("15m", other)
	if err != nil {
		t.Fatal(err)
	}
	if kLen == k15 {
		t.Fatal("length")
	}
	other = research
	other.OscEqualTolerance = 0.5
	kTol, err := lensRSXCacheKey("15m", other)
	if err != nil {
		t.Fatal(err)
	}
	if kTol == k15 {
		t.Fatal("equal tolerance")
	}
	fields := []market.RSXSettings{
		{SignalLength: 5},
		{DivLookback: 40},
		{PivotRadius: 3},
		{MinPriceDeltaRatio: 0.02},
		{MinOscDelta: 0.5},
		{PriceEqualTolerance: 0.2},
		{Source: "close"},
	}
	for i, delta := range fields {
		k, err := lensRSXCacheKey("15m", market.NormalizeRSXSettings(delta))
		if err != nil {
			t.Fatal(err)
		}
		if k == k15 {
			t.Fatalf("settings field %d", i)
		}
	}
}

func TestLensRSXCacheIgnoresLiveSettings(t *testing.T) {
	id, err := lensRSXCacheIdentity("15m")
	if err != nil {
		t.Fatal(err)
	}
	research, err := lensRSXCacheKey("15m", market.ResearchRSXSettings())
	if err != nil {
		t.Fatal(err)
	}
	if id != research {
		t.Fatal("identity must be research settings")
	}
	live := market.GetRSXSettings()
	live.Length = 99
	live.OscEqualTolerance = 0.77
	liveKey, err := lensRSXCacheKey("15m", live)
	if err != nil {
		t.Fatal(err)
	}
	if liveKey == id {
		t.Fatal("a live-settings fingerprint must not equal the research cache identity")
	}
	if id != mustLensID(t, "15m") {
		t.Fatal("identity is not GetRSXSettings")
	}
}

func mustLensID(t *testing.T, interval string) string {
	t.Helper()
	id, err := lensRSXCacheIdentity(interval)
	if err != nil {
		t.Fatal(err)
	}
	return id
}

func TestLensRSXCacheReuseAndInvalidate(t *testing.T) {
	c := newLensRSXCache()
	id, err := lensRSXCacheIdentity("15m")
	if err != nil {
		t.Fatal(err)
	}
	dummy := starlens.ClosedRSXSeries{
		Opens:  []int64{1, 2},
		Closes: []int64{2, 3},
		RSX:    []float64{50, 50},
		Prices: []float64{1, 1},
	}
	c.series[id] = dummy
	s1, err := c.Series("15m")
	if err != nil {
		t.Fatal(err)
	}
	s2, err := c.Series("15m")
	if err != nil {
		t.Fatal(err)
	}
	if &s1.Opens[0] != &s2.Opens[0] {
		t.Fatal("identical identity must reuse")
	}
	other, err := lensRSXCacheKey("1h", market.ResearchRSXSettings())
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := c.series[other]; ok {
		t.Fatal("1h must not reuse 15m")
	}
	changed, err := lensRSXCacheKey("15m", market.NormalizeRSXSettings(market.RSXSettings{Length: 21}))
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := c.series[changed]; ok {
		t.Fatal("settings change must miss")
	}
	span, _ := market.StarResearchKlineSpan("15m")
	spanKey := fmt.Sprintf("%d", span.LastOpen)
	if !strings.Contains(id, spanKey) {
		t.Fatal("dataset span")
	}
}
