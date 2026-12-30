package starlens

import (
	"encoding/json"
	"testing"
	"time"

	"trading_bot/data"
	"trading_bot/indicators"
	"trading_bot/market"
)

func fractalClause(kind string, n int) Clause {
	return Clause{Kind: kind, Interval: "15m", N: n}
}

func twoPeakSeries(price1, price2, osc1, osc2 float64, lows bool) ClosedRSXSeries {
	n := 36
	rsx := make([]float64, n)
	prices := make([]float64, n)
	for i := 0; i < n; i++ {
		rsx[i] = 50
		prices[i] = 100
	}
	i1, i2 := 8, 22
	shoulder := 45.0
	if lows {
		shoulder = 55
	}
	for _, j := range []int{i1 - 2, i1 - 1, i1 + 1, i1 + 2, i2 - 2, i2 - 1, i2 + 1, i2 + 2} {
		rsx[j] = shoulder
	}
	rsx[i1], rsx[i2] = osc1, osc2
	prices[i1], prices[i2] = price1, price2
	s := packSeries("15m", testStart15, rsx)
	s.Prices = prices
	return s
}

func explainFractal(t *testing.T, s ClosedRSXSeries, i int, side, kind string, n int) ClauseView {
	t.Helper()
	src := memRSX{"15m": s}
	row := eventRow(s, i)
	row.Side = side
	c := fractalClause(kind, n)
	if err := c.validate(); err != nil {
		t.Fatal(err)
	}
	views, err := ExplainSource(row, []Clause{c}, src)
	if err != nil {
		t.Fatal(err)
	}
	return views[0]
}

func TestFractalDivIndependentKinds(t *testing.T) {
	a := twoPeakSeries(100, 110, 80, 70, false)
	b := twoPeakSeries(100, 100, 80, 70, false)
	c := twoPeakSeries(100, 110, 80, 80, false)
	confirm := 24
	if explainFractal(t, a, confirm, "down", KindRSXDivFractalA, 8).Result != VerdictPass {
		t.Fatal("A bear")
	}
	if explainFractal(t, a, confirm, "down", KindRSXDivFractalB, 8).Result != VerdictFail {
		t.Fatal("A series is not B")
	}
	if explainFractal(t, b, confirm, "down", KindRSXDivFractalB, 8).Result != VerdictPass {
		t.Fatal("B bear")
	}
	if explainFractal(t, c, confirm, "down", KindRSXDivFractalC, 8).Result != VerdictPass {
		t.Fatal("C bear")
	}
	bull := twoPeakSeries(90, 80, 20, 30, true)
	if explainFractal(t, bull, confirm, "up", KindRSXDivFractalA, 8).Result != VerdictPass {
		t.Fatal("A bull")
	}
	if explainFractal(t, bull, confirm, "down", KindRSXDivFractalA, 8).Result != VerdictFail {
		t.Fatal("star side")
	}
}

func TestFractalDivAgeContract(t *testing.T) {
	s := twoPeakSeries(100, 110, 80, 70, false)
	confirm := 24
	v0 := explainFractal(t, s, confirm, "down", KindRSXDivFractalA, 8)
	if v0.Result != VerdictPass || v0.Event == nil || v0.Event.Age != 0 {
		t.Fatalf("age 0 %+v", v0)
	}
	if v0.Event.ConfirmedAt != s.Opens[confirm] {
		t.Fatalf("E is ConfirmedAt %d", v0.Event.ConfirmedAt)
	}
	if v0.Event.AnchorAt == v0.Event.ConfirmedAt {
		t.Fatal("anchor must not equal confirm")
	}
	if explainFractal(t, s, confirm+8, "down", KindRSXDivFractalA, 8).Result != VerdictPass {
		t.Fatal("age N")
	}
	if explainFractal(t, s, confirm+9, "down", KindRSXDivFractalA, 8).Result != VerdictFail {
		t.Fatal("age N+1")
	}
}

func TestFractalDivAnchorDoesNotGrantEligibility(t *testing.T) {
	s := twoPeakSeries(100, 110, 80, 70, false)
	anchor := 22
	v := explainFractal(t, s, anchor, "down", KindRSXDivFractalA, 8)
	if v.Result != VerdictFail && v.Result != VerdictUnavailable {
		t.Fatalf("anchor bar is not E, got %s", v.Result)
	}
}

func TestFractalDivNoLookahead(t *testing.T) {
	s := twoPeakSeries(100, 110, 80, 70, false)
	if explainFractal(t, s, 23, "down", KindRSXDivFractalA, 8).Result != VerdictFail {
		t.Fatal("before confirm")
	}
}

func TestFractalDivNewerIneligibleNotReplaced(t *testing.T) {
	s := twoPeakSeries(100, 110, 80, 70, false)
	v := explainFractal(t, s, 33, "down", KindRSXDivFractalA, 8)
	if v.Result != VerdictFail {
		t.Fatalf("age 9 must fail on the newer event, got %s", v.Result)
	}
	if v.Event == nil || v.Event.Age != 9 {
		t.Fatalf("must report the newer event %+v", v.Event)
	}
}

func TestFractalDivUnavailableIncomplete(t *testing.T) {
	s := packSeries("15m", testStart15, []float64{50, 50, 50})
	s.BarHigh, s.BarLow, s.BarClose, s.Prices = nil, nil, nil, nil
	src := memRSX{"15m": s}
	row := eventRow(s, 2)
	row.Side = "down"
	views, err := ExplainSource(row, []Clause{fractalClause(KindRSXDivFractalA, 8)}, src)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictUnavailable {
		t.Fatalf("%s", views[0].Result)
	}
}

func TestFractalDivJSONOmitsDirection(t *testing.T) {
	c := fractalClause(KindRSXDivFractalB, 8)
	body, err := json.Marshal(c)
	if err != nil {
		t.Fatal(err)
	}
	if containsJSON(string(body), "direction") {
		t.Fatalf("%s", body)
	}
}

func TestFractalDivExplainPivots(t *testing.T) {
	s := twoPeakSeries(100, 110, 80, 70, false)
	v := explainFractal(t, s, 24, "down", KindRSXDivFractalA, 8)
	if v.Event == nil || v.Event.Pattern != indicators.FactPatternClassA {
		t.Fatalf("%+v", v.Event)
	}
	if v.Event.PriceP2 != 110 || v.Event.OscP2 != 70 {
		t.Fatalf("p2 %+v", v.Event)
	}
	if v.Event.PriceP1 != 100 || v.Event.OscP1 != 80 {
		t.Fatalf("p1 %+v", v.Event)
	}
}

func TestFractalDivCausalHTF(t *testing.T) {
	h1 := twoPeakSeries(100, 110, 80, 70, false)
	h1.Opens, h1.Closes = packSeries("1h", testStart15, h1.RSX).Opens, packSeries("1h", testStart15, h1.RSX).Closes
	m15 := packSeries("15m", testStart15, make([]float64, 220))
	src := memRSX{"15m": m15, "1h": h1}
	c := Clause{Kind: KindRSXDivFractalA, Interval: "1h", N: 8}
	hit := false
	for i := range m15.Opens {
		closeMs, err := data.BarCloseTimeMs(m15.Opens[i], "15m")
		if err != nil {
			t.Fatal(err)
		}
		t1h := -1
		for j, cl := range h1.Closes {
			if cl <= closeMs {
				t1h = j
			}
		}
		if t1h != 24 {
			continue
		}
		row := eventRow(m15, i)
		row.Side = "down"
		views, err := ExplainSource(row, []Clause{c}, src)
		if err != nil {
			t.Fatal(err)
		}
		if views[0].Result != VerdictPass {
			t.Fatalf("1h confirm age 0 got %s", views[0].Result)
		}
		hit = true
		break
	}
	if !hit {
		t.Fatal("no 1h confirm aligned to 15m consumer")
	}
}

func injectedFractalSeries(facts []indicators.IndicatorFactEvent) ClosedRSXSeries {
	rsx := make([]float64, 48)
	prices := make([]float64, 48)
	for i := range rsx {
		rsx[i] = 50
		prices[i] = 100
	}
	s := packSeries("15m", testStart15, rsx)
	s.Prices = prices
	s.FractalFacts = facts
	return s
}

func classABearFact(s ClosedRSXSeries, confirm, anchor int, osc, price float64) indicators.IndicatorFactEvent {
	return indicators.IndicatorFactEvent{
		Source:      indicators.FactSourceRSXFractalDiv,
		Pattern:     indicators.FactPatternClassA,
		Direction:   indicators.FactDirBearish,
		ConfirmedAt: s.Opens[confirm],
		AnchorAt:    s.Opens[anchor],
		AnchorValue: osc,
		AnchorPrice: price,
	}
}

func TestFractalDivNewestWinsNoFallback(t *testing.T) {
	s := injectedFractalSeries(nil)
	old := classABearFact(s, 16, 14, 71, 101)
	newer := classABearFact(s, 24, 22, 70, 110)
	s.FractalFacts = []indicators.IndicatorFactEvent{old, newer}
	v := explainFractal(t, s, 24+8, "down", KindRSXDivFractalA, 8)
	if v.Result != VerdictPass || v.Event == nil || v.Event.Age != 8 || v.Event.OscP2 != 70 {
		t.Fatalf("newest age N %+v", v)
	}
	fail := explainFractal(t, s, 24+9, "down", KindRSXDivFractalA, 8)
	if fail.Result != VerdictFail {
		t.Fatalf("no fallback got %s", fail.Result)
	}
	if fail.Event == nil || fail.Event.Age != 9 || fail.Event.OscP2 != 70 {
		t.Fatalf("must keep newer event %+v", fail.Event)
	}
}

func TestFractalDivAfterTUnavailableMatch(t *testing.T) {
	s := injectedFractalSeries(nil)
	s.FractalFacts = []indicators.IndicatorFactEvent{classABearFact(s, 24, 22, 70, 110)}
	if explainFractal(t, s, 23, "down", KindRSXDivFractalA, 8).Result != VerdictFail {
		t.Fatal("confirm after T")
	}
}

func TestFractalDivSameConfirmTimeOrder(t *testing.T) {
	s := injectedFractalSeries(nil)
	first := classABearFact(s, 24, 20, 1, 1)
	second := classABearFact(s, 24, 22, 2, 2)
	s.FractalFacts = []indicators.IndicatorFactEvent{first, second}
	v := explainFractal(t, s, 24, "down", KindRSXDivFractalA, 8)
	if v.Event == nil || v.Event.OscP2 != 2 || v.Event.PriceP2 != 2 {
		t.Fatalf("later equal-time fact must win %+v", v.Event)
	}
}

func TestFractalDivListsIndependent(t *testing.T) {
	s := injectedFractalSeries(nil)
	s.FractalFacts = []indicators.IndicatorFactEvent{
		{
			Source: indicators.FactSourceRSXFractalDiv, Pattern: indicators.FactPatternClassA,
			Direction: indicators.FactDirBearish, ConfirmedAt: s.Opens[24], AnchorAt: s.Opens[22],
			AnchorValue: 70, AnchorPrice: 110,
		},
		{
			Source: indicators.FactSourceRSXFractalDiv, Pattern: indicators.FactPatternClassB,
			Direction: indicators.FactDirBullish, ConfirmedAt: s.Opens[24], AnchorAt: s.Opens[22],
			AnchorValue: 30, AnchorPrice: 90,
		},
		{
			Source: indicators.FactSourceRSXFractalDiv, Pattern: indicators.FactPatternClassC,
			Direction: indicators.FactDirBearish, ConfirmedAt: s.Opens[20], AnchorAt: s.Opens[18],
			AnchorValue: 80, AnchorPrice: 105,
		},
	}
	if explainFractal(t, s, 24, "down", KindRSXDivFractalA, 8).Result != VerdictPass {
		t.Fatal("A bear")
	}
	if explainFractal(t, s, 24, "down", KindRSXDivFractalB, 8).Result != VerdictFail {
		t.Fatal("B bear must ignore A")
	}
	if explainFractal(t, s, 24, "up", KindRSXDivFractalB, 8).Result != VerdictPass {
		t.Fatal("B bull")
	}
	if explainFractal(t, s, 24, "down", KindRSXDivFractalC, 8).Result != VerdictPass {
		t.Fatal("C bear older list")
	}
	if explainFractal(t, s, 24, "up", KindRSXDivFractalA, 8).Result != VerdictFail {
		t.Fatal("A bull must ignore A bear")
	}
}

func TestFractalDivSharedIndexOneDetector(t *testing.T) {
	s := twoPeakSeries(100, 110, 80, 70, false)
	src := memRSX{"15m": s}
	row := eventRow(s, 24)
	row.Side = "down"
	for _, kind := range []string{KindRSXDivFractalA, KindRSXDivFractalB, KindRSXDivFractalC} {
		if _, err := ExplainSource(row, []Clause{fractalClause(kind, 8)}, src); err != nil {
			t.Fatal(err)
		}
	}
	got := src["15m"]
	if got.fractalPrep == nil || got.fractalPrep.idx == nil {
		t.Fatal("index")
	}
	if len(got.fractalPrep.idx.lists[fractalListABear]) == 0 {
		t.Fatal("A facts missing")
	}
}

func synthDivCPopulation(stars int) (ClosedRSXSeries, []Row, Population) {
	n := 400
	rsx := make([]float64, n)
	prices := make([]float64, n)
	for i := 0; i < n; i++ {
		rsx[i] = 50
		prices[i] = 100
	}
	s := packSeries("15m", testStart15, rsx)
	s.Prices = prices
	facts := make([]indicators.IndicatorFactEvent, 0, 80)
	for i := 20; i < n-4; i += 5 {
		facts = append(facts, indicators.IndicatorFactEvent{
			Source:      indicators.FactSourceRSXFractalDiv,
			Pattern:     indicators.FactPatternClassC,
			Direction:   indicators.FactDirBearish,
			ConfirmedAt: s.Opens[i],
			AnchorAt:    s.Opens[i-2],
			AnchorValue: 70,
			AnchorPrice: 110,
		})
	}
	s.FractalFacts = facts
	table := make([]Row, stars)
	members := make([]StarRef, stars)
	for i := 0; i < stars; i++ {
		bar := 30 + (i % 300)
		table[i] = Row{Index: i, DecisionAt: s.Opens[bar], Side: "down"}
		members[i] = table[i].Ref()
	}
	return s, table, Population{Members: members}
}

func TestFractalDivLookupPopulation(t *testing.T) {
	s, table, parent := synthDivCPopulation(8000)
	src := memRSX{"15m": s}
	AttachFractalDivIndex(&s, market.ResearchRSXSettings())
	src["15m"] = s
	start := time.Now()
	res, err := EvaluateSource(parent, table, []Clause{fractalClause(KindRSXDivFractalC, 8)}, src)
	if err != nil {
		t.Fatal(err)
	}
	elapsed := time.Since(start)
	if res.Population != 8000 {
		t.Fatalf("pop %d", res.Population)
	}
	t.Logf("facts=%d stars=%d duration=%s lensPass=%d", len(s.FractalFacts), 8000, elapsed, res.LensPass)
}

func BenchmarkFractalDivCLookup(b *testing.B) {
	s, table, parent := synthDivCPopulation(8000)
	src := memRSX{"15m": s}
	AttachFractalDivIndex(&s, market.ResearchRSXSettings())
	src["15m"] = s
	c := []Clause{fractalClause(KindRSXDivFractalC, 8)}
	if _, err := EvaluateSource(parent, table, c, src); err != nil {
		b.Fatal(err)
	}
	b.ReportMetric(float64(len(s.FractalFacts)), "facts")
	b.ReportMetric(8000, "stars")
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := EvaluateSource(parent, table, c, src); err != nil {
			b.Fatal(err)
		}
	}
}
