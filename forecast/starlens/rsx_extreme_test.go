package starlens

import (
	"encoding/json"
	"fmt"
	"testing"

	"trading_bot/data"
)

type memRSX map[string]ClosedRSXSeries

func (m memRSX) Series(interval string) (ClosedRSXSeries, error) {
	s, ok := m[interval]
	if !ok {
		return ClosedRSXSeries{}, fmt.Errorf("missing %s", interval)
	}
	return s, nil
}

func f64(v float64) *float64 { return &v }

func packSeries(interval string, start int64, rsx []float64) ClosedRSXSeries {
	opens := make([]int64, len(rsx))
	closes := make([]int64, len(rsx))
	o := start
	for i := range rsx {
		opens[i] = o
		c, err := data.BarCloseTimeMs(o, interval)
		if err != nil {
			panic(err)
		}
		closes[i] = c
		next, err := data.NextBarOpen(o, interval)
		if err != nil {
			panic(err)
		}
		o = next
	}
	hi := make([]float64, len(rsx))
	lo := make([]float64, len(rsx))
	cl := make([]float64, len(rsx))
	for i := range rsx {
		hi[i], lo[i], cl[i] = 100, 100, 100
	}
	return ClosedRSXSeries{
		Opens: opens, Closes: closes, RSX: rsx,
		BarHigh: hi, BarLow: lo, BarClose: cl,
		fractalPrep: &fractalDivPrep{},
	}
}

const testStart15 = int64(1567964700000)

func eventRow(series ClosedRSXSeries, i int) Row {
	return Row{Index: 0, DecisionAt: series.Opens[i], Side: "up"}
}

func fastClause(dwell, n, search int) Clause {
	return Clause{
		Kind: KindRSXExtremeFast, Interval: "15m", Direction: "bull",
		Dwell: dwell, N: n, SearchBars: search,
	}
}

func medClause(dwell, n, search int) Clause {
	return Clause{
		Kind: KindRSXExtremeMed, Interval: "15m", Direction: "bull",
		Dwell: dwell, N: n, SearchBars: search,
	}
}

func stepsClause(n, search int) Clause {
	return Clause{
		Kind: KindRSXExtremeSteps, Interval: "15m", Direction: "bull",
		N: n, SearchBars: search,
		MinStepDelta: f64(1), PauseSlope: f64(0.15), MinRetraceDelta: f64(1),
	}
}

func src15(rsx []float64) memRSX {
	return memRSX{"15m": packSeries("15m", testStart15, rsx)}
}

func pad50(head []float64, extra int) []float64 {
	out := make([]float64, len(head)+extra)
	copy(out, head)
	for i := len(head); i < len(out); i++ {
		out[i] = 50
	}
	return out
}

func TestFastDwellMax(t *testing.T) {
	poke := func(inside int) []float64 {
		rsx := make([]float64, 40)
		for i := range rsx {
			rsx[i] = 50
		}
		for k := 0; k < inside; k++ {
			rsx[16+k] = 20
		}
		return rsx
	}
	check := func(inside, dwell int, want string) {
		t.Helper()
		rsx := poke(inside)
		s := src15(rsx)
		exit := 16 + inside
		row := eventRow(s["15m"], exit+4)
		c := fastClause(dwell, 8, 16)
		if err := c.validate(); err != nil {
			t.Fatal(err)
		}
		views, err := ExplainSource(row, []Clause{c}, s)
		if err != nil {
			t.Fatal(err)
		}
		if views[0].Result != want {
			t.Fatalf("inside %d dwell %d got %s want %s", inside, dwell, views[0].Result, want)
		}
	}
	check(1, 1, VerdictPass)
	check(1, 2, VerdictPass)
	check(1, 3, VerdictPass)
	check(2, 1, VerdictFail)
	check(2, 2, VerdictPass)
	check(2, 3, VerdictPass)
	check(3, 3, VerdictPass)
	check(4, 3, VerdictFail)
}

func TestFastInvalidDwell(t *testing.T) {
	c := fastClause(4, 8, 16)
	if err := c.validate(); err == nil {
		t.Fatal("dwell 4")
	}
}

func TestStepsAllowsLongDwell(t *testing.T) {
	rsx := pad50([]float64{50, 20, 20, 20, 20, 50}, 16)
	s := src15(rsx)
	series := s["15m"]
	row := eventRow(series, 12)
	parent, err := OutcomeUniverse([]Row{row})
	if err != nil {
		t.Fatal(err)
	}
	parent.Members[0].DecisionAt = row.DecisionAt
	got, err := EvaluateSource(parent, []Row{row}, []Clause{stepsClause(8, 12)}, s)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Pass) != 1 {
		t.Fatalf("steps pass %d", len(got.Pass))
	}
	fast := fastClause(1, 8, 12)
	got, err = EvaluateSource(parent, []Row{row}, []Clause{fast}, s)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Pass) != 0 {
		t.Fatal("fast dwell 1 should miss 4-bar poke")
	}
}

func TestOneEpisodeCanPassBoth(t *testing.T) {
	rsx := pad50([]float64{50, 20, 50}, 16)
	s := src15(rsx)
	series := s["15m"]
	row := eventRow(series, 10)
	parent, err := OutcomeUniverse([]Row{row})
	if err != nil {
		t.Fatal(err)
	}
	parent.Members[0].DecisionAt = row.DecisionAt
	clauses := []Clause{fastClause(1, 8, 11), stepsClause(8, 11)}
	got, err := EvaluateSource(parent, []Row{row}, clauses, s)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Pass) != 1 {
		t.Fatalf("and %d", len(got.Pass))
	}
	views, err := ExplainSource(row, clauses, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictPass || views[1].Result != VerdictPass {
		t.Fatalf("%s %s", views[0].Result, views[1].Result)
	}
	if views[0].Event == nil || views[1].Event == nil {
		t.Fatal("records")
	}
	if views[0].Event.EpisodeID != views[1].Event.EpisodeID {
		t.Fatalf("ids %s %s", views[0].Event.EpisodeID, views[1].Event.EpisodeID)
	}
}

func TestCoveringSelectsAgeZeroLatest(t *testing.T) {
	// Exit near bar 4, later exit on bar 12. Consumer on bar 12: latest age 0.
	rsx := pad50([]float64{50, 50, 50, 20, 50, 50, 50, 50, 50, 50, 50, 20, 50}, 8)
	s := src15(rsx)
	series := s["15m"]
	row := eventRow(series, 12)
	c := fastClause(1, 8, 11)
	views, err := ExplainSource(row, []Clause{c}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictPass {
		t.Fatalf("got %s", views[0].Result)
	}
	if views[0].Event.ExitAt != series.Opens[12] {
		t.Fatalf("selected %d want %d", views[0].Event.ExitAt, series.Opens[12])
	}
	if views[0].Event.Age != 0 {
		t.Fatalf("age %d", views[0].Event.Age)
	}
}

func TestNBoundaries(t *testing.T) {
	rsx := make([]float64, 24)
	for i := range rsx {
		rsx[i] = 50
	}
	rsx[9] = 20
	s := src15(rsx)
	series := s["15m"]
	clauses := []Clause{fastClause(1, 3, 8), medClause(1, 3, 8), stepsClause(3, 8)}
	for _, c := range clauses {
		for _, tc := range []struct {
			i      int
			result string
		}{
			{10, VerdictPass},
			{11, VerdictPass},
			{13, VerdictPass},
			{14, VerdictFail},
		} {
			row := eventRow(series, tc.i)
			views, err := ExplainSource(row, []Clause{c}, s)
			if err != nil {
				t.Fatal(err)
			}
			if views[0].Result != tc.result {
				t.Fatalf("%s i=%d got %s want %s", c.Kind, tc.i, views[0].Result, tc.result)
			}
			if tc.i == 10 {
				if views[0].Event == nil || views[0].Event.Age != 0 {
					t.Fatalf("%s age 0 record %+v", c.Kind, views[0].Event)
				}
			}
		}
	}
}

func TestLeftEdgeInsideUnavailable(t *testing.T) {
	rsx := make([]float64, 28)
	for i := range rsx {
		rsx[i] = 20
	}
	rsx[22] = 50
	s := src15(rsx)
	series := s["15m"]
	row := eventRow(series, 26)
	c := fastClause(1, 8, 16)
	views, err := ExplainSource(row, []Clause{c}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictUnavailable {
		t.Fatalf("got %s", views[0].Result)
	}
	parent, err := OutcomeUniverse([]Row{row})
	if err != nil {
		t.Fatal(err)
	}
	parent.Members[0].DecisionAt = row.DecisionAt
	got, err := EvaluateSource(parent, []Row{row}, []Clause{c}, s)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Pass) != 0 {
		t.Fatal("holds")
	}
}

func TestCompleteEmptyCoveringFails(t *testing.T) {
	rsx := pad50(nil, 20)
	s := src15(rsx)
	series := s["15m"]
	row := eventRow(series, 16)
	views, err := ExplainSource(row, []Clause{fastClause(1, 8, 16)}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictFail {
		t.Fatalf("got %s", views[0].Result)
	}
}

func TestMissingSourceError(t *testing.T) {
	row := Row{Index: 0, DecisionAt: testStart15, Side: "up"}
	parent, err := OutcomeUniverse([]Row{row})
	if err != nil {
		t.Fatal(err)
	}
	_, err = Evaluate(parent, []Row{row}, []Clause{fastClause(1, 8, 16)})
	if err == nil {
		t.Fatal("expected source error")
	}
	_, err = Explain(row, []Clause{fastClause(1, 8, 16)})
	if err == nil {
		t.Fatal("explain source")
	}
}

func TestDuplicateExitError(t *testing.T) {
	eps := []extremeEpisode{{exit: 4, dwell: 1}, {exit: 4, dwell: 1}}
	_, dup := pickCovering(eps, 6, fastClause(1, 8, 16))
	if !dup {
		t.Fatal("dup")
	}
}

func TestCausalCrossTimeframe(t *testing.T) {
	h1 := packSeries("1h", 1567962000000, pad50([]float64{50, 20, 50}, 16))
	src := memRSX{"1h": h1}
	// 15m consumer whose close equals 1h bar 10 close (latest-close, not a 1h index).
	decisionAt := h1.Opens[11] - 15*60*1000
	closeMs, err := data.BarCloseTimeMs(decisionAt, "15m")
	if err != nil {
		t.Fatal(err)
	}
	if closeMs != h1.Closes[10] {
		t.Fatalf("consumer close %d want 1h close %d", closeMs, h1.Closes[10])
	}
	row := Row{Index: 0, DecisionAt: decisionAt, Side: "up"}
	c := Clause{
		Kind: KindRSXExtremeFast, Interval: "1h", Direction: "bull",
		Dwell: 1, N: 8, SearchBars: 11,
	}
	views, err := ExplainSource(row, []Clause{c}, src)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictPass {
		t.Fatalf("got %s", views[0].Result)
	}
	if views[0].Event.ExitAt != h1.Opens[2] {
		t.Fatalf("exit %d", views[0].Event.ExitAt)
	}
}

func TestOldClauseJSONOmitsNewFields(t *testing.T) {
	c := Continuous(FieldMFEATR, CmpGTE, 1)
	body, err := json.Marshal(c)
	if err != nil {
		t.Fatal(err)
	}
	s := string(body)
	for _, part := range []string{"searchBars", "interval", "dwell", "minStepDelta", "\"n\""} {
		if containsJSON(s, part) {
			t.Fatalf("old clause contains %s: %s", part, s)
		}
	}
}

func containsJSON(s, part string) bool {
	return len(s) >= len(part) && (s == part || (len(s) > 0 && jsonHas(s, part)))
}

func jsonHas(s, part string) bool {
	for i := 0; i+len(part) <= len(s); i++ {
		if s[i:i+len(part)] == part {
			return true
		}
	}
	return false
}

func TestIndependentSelection(t *testing.T) {
	rsx := pad50([]float64{50, 20, 50, 50, 20, 20, 20, 50}, 16)
	s := src15(rsx)
	series := s["15m"]
	row := eventRow(series, 10)
	fast := fastClause(1, 8, 11)
	steps := stepsClause(8, 11)
	views, err := ExplainSource(row, []Clause{fast, steps}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictPass || views[1].Result != VerdictPass {
		t.Fatalf("%s %s", views[0].Result, views[1].Result)
	}
	if views[0].Event.DwellBars != 1 {
		t.Fatalf("fast dwell %d", views[0].Event.DwellBars)
	}
	if views[1].Event.DwellBars != 3 {
		t.Fatalf("steps dwell %d", views[1].Event.DwellBars)
	}
}

func TestPolarityFollowsStarSide(t *testing.T) {
	bull := pad50([]float64{50, 20, 50}, 16)
	bear := pad50([]float64{50, 80, 50}, 16)
	s := src15(bull)
	c := fastClause(1, 8, 11)
	c.Direction = "bear" // stored JSON must not override Star side
	series := s["15m"]
	up := eventRow(series, 10)
	parent, err := OutcomeUniverse([]Row{up})
	if err != nil {
		t.Fatal(err)
	}
	got, err := EvaluateSource(parent, []Row{up}, []Clause{c}, s)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Pass) != 1 {
		t.Fatal("up star must use bull")
	}
	views, err := ExplainSource(up, []Clause{c}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Event == nil || views[0].Event.Direction != "bull" {
		t.Fatalf("record %+v", views[0].Event)
	}

	down := up
	down.Side = "down"
	sBear := src15(bear)
	parent, err = OutcomeUniverse([]Row{down})
	if err != nil {
		t.Fatal(err)
	}
	got, err = EvaluateSource(parent, []Row{down}, []Clause{c}, sBear)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Pass) != 1 {
		t.Fatal("down star must use bear")
	}
	got, err = EvaluateSource(parent, []Row{down}, []Clause{c}, s)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Pass) != 0 {
		t.Fatal("bull poke must not pass a down star")
	}
	parent, err = OutcomeUniverse([]Row{up})
	if err != nil {
		t.Fatal(err)
	}
	got, err = EvaluateSource(parent, []Row{up}, []Clause{c}, sBear)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Pass) != 0 {
		t.Fatal("bear poke must not pass an up star")
	}

	steps := stepsClause(8, 11)
	parent, err = OutcomeUniverse([]Row{down})
	if err != nil {
		t.Fatal(err)
	}
	got, err = EvaluateSource(parent, []Row{down}, []Clause{steps}, sBear)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Pass) != 1 {
		t.Fatal("steps down")
	}
}

func TestUnknownSideUnavailable(t *testing.T) {
	s := src15(pad50([]float64{50, 20, 50}, 16))
	row := eventRow(s["15m"], 10)
	row.Side = ""
	views, err := ExplainSource(row, []Clause{fastClause(1, 8, 11)}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictUnavailable {
		t.Fatalf("got %s", views[0].Result)
	}
	parent, err := OutcomeUniverse([]Row{eventRow(s["15m"], 10)})
	if err != nil {
		t.Fatal(err)
	}
	parent.Members[0].Side = ""
	row.Side = ""
	got, err := EvaluateSource(parent, []Row{row}, []Clause{fastClause(1, 8, 11)}, s)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Pass) != 0 {
		t.Fatal("unknown side must not hold")
	}
}

func TestANDAcrossTimeframes(t *testing.T) {
	rsx15 := make([]float64, 60)
	rsx1h := make([]float64, 24)
	for i := range rsx15 {
		rsx15[i] = 50
	}
	for i := range rsx1h {
		rsx1h[i] = 50
	}
	rsx1h[1] = 20
	m15 := packSeries("15m", testStart15, rsx15)
	h1 := packSeries("1h", 1567962000000, rsx1h)
	src := memRSX{"15m": m15, "1h": h1}
	consumer := -1
	for i := 10; i < len(m15.Opens); i++ {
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
		if t1h != 10 {
			continue
		}
		rsx15[i-9] = 20
		m15 = packSeries("15m", testStart15, rsx15)
		src["15m"] = m15
		consumer = i
		break
	}
	if consumer < 0 {
		t.Fatal("no 15m consumer at 1h t=10")
	}
	row := eventRow(m15, consumer)
	clauses := []Clause{
		fastClause(1, 8, 11),
		{Kind: KindRSXExtremeFast, Interval: "1h", Dwell: 1, N: 8, SearchBars: 11},
	}
	parent, err := OutcomeUniverse([]Row{row})
	if err != nil {
		t.Fatal(err)
	}
	got, err := EvaluateSource(parent, []Row{row}, clauses, src)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Pass) != 1 {
		t.Fatalf("and %d", len(got.Pass))
	}
}

func TestOldDirectionJSONIgnored(t *testing.T) {
	raw := []byte(`{"kind":"rsx_extreme_fast","interval":"15m","direction":"bear","dwell":1,"n":8,"searchBars":11}`)
	var c Clause
	if err := json.Unmarshal(raw, &c); err != nil {
		t.Fatal(err)
	}
	if err := c.validate(); err != nil {
		t.Fatal(err)
	}
	s := src15(pad50([]float64{50, 20, 50}, 16))
	row := eventRow(s["15m"], 10)
	views, err := ExplainSource(row, []Clause{c}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictPass || views[0].Event.Direction != "bull" {
		t.Fatalf("%+v", views[0])
	}
}

func TestNewExtremeJSONOmitsDirection(t *testing.T) {
	c := Clause{Kind: KindRSXExtremeFast, Interval: "15m", Dwell: 2, N: 8, SearchBars: 16}
	body, err := json.Marshal(c)
	if err != nil {
		t.Fatal(err)
	}
	if containsJSON(string(body), "direction") {
		t.Fatalf("%s", body)
	}
	if c.key() != fastClause(2, 8, 16).key() {
		t.Fatal("direction must not change identity")
	}
}

func TestBreakV2SmoothFailsPositiveThreshold(t *testing.T) {
	rsx := pad50([]float64{50, 20, 24, 28, 33}, 16)
	s := src15(rsx)
	series := s["15m"]
	row := eventRow(series, 12)
	c := stepsClause(8, 12)
	c.BreakStrength = f64(0.3)
	views, err := ExplainSource(row, []Clause{c}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictFail {
		t.Fatalf("smooth got %s B=%v", views[0].Result, views[0].Event)
	}
}

func TestBreakV2ShoulderAndReversal(t *testing.T) {
	// Speeds after 20: +3, +1, -0.5, +3, +8 → v_before=3, vmin=-0.5, B=1.167
	rsx := pad50([]float64{50, 20, 23, 24, 23.5, 26.5, 34.5}, 16)
	s := src15(rsx)
	series := s["15m"]
	row := eventRow(series, 14)
	low := stepsClause(8, 14)
	low.BreakStrength = f64(0.3)
	high := stepsClause(8, 14)
	high.BreakStrength = f64(2)
	rev := stepsClause(8, 14)
	rev.BreakStrength = f64(1)
	views, err := ExplainSource(row, []Clause{low}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictPass || views[0].Event == nil || views[0].Event.BreakCount < 1 {
		t.Fatalf("shoulder %+v", views[0])
	}
	if views[0].Event.BreakStrength <= 1 {
		t.Fatalf("reversal should exceed 100%% got %f", views[0].Event.BreakStrength)
	}
	views, err = ExplainSource(row, []Clause{high}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictFail {
		t.Fatalf("high threshold %s", views[0].Result)
	}
	views, err = ExplainSource(row, []Clause{rev}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictPass {
		t.Fatalf("100%% reversal %s", views[0].Result)
	}
}

func TestBreakV2ThresholdMonotone(t *testing.T) {
	rsx := pad50([]float64{50, 20, 23, 24, 23.5, 26.5, 34.5}, 16)
	s := src15(rsx)
	series := s["15m"]
	row := eventRow(series, 14)
	parent, err := OutcomeUniverse([]Row{row})
	if err != nil {
		t.Fatal(err)
	}
	var prev int
	for i, th := range []float64{0, 0.2, 0.5, 1, 3} {
		c := stepsClause(8, 14)
		c.BreakStrength = f64(th)
		got, err := EvaluateSource(parent, []Row{row}, []Clause{c}, s)
		if err != nil {
			t.Fatal(err)
		}
		n := len(got.Pass)
		if i > 0 && n > prev {
			t.Fatalf("threshold %g pass %d > prev %d", th, n, prev)
		}
		prev = n
	}
}

func TestBreakV2MinBarsToExit(t *testing.T) {
	rsx := pad50([]float64{50, 20, 23, 24, 23.5, 26.5, 34.5}, 16)
	s := src15(rsx)
	series := s["15m"]
	row := eventRow(series, 14)
	ok := stepsClause(8, 14)
	ok.MinBarsToExit = 5
	fail := stepsClause(8, 14)
	fail.MinBarsToExit = 8
	views, err := ExplainSource(row, []Clause{ok, fail}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictPass || views[1].Result != VerdictFail {
		t.Fatalf("%s %s dur=%d", views[0].Result, views[1].Result, views[0].Event.DurationBars)
	}
}

func TestBreakV2ExitAccel(t *testing.T) {
	slow := pad50([]float64{50, 18, 22, 20, 26, 30, 32}, 16) // last speeds +4 then +2
	fast := pad50([]float64{50, 18, 22, 20, 24, 26, 34}, 16) // last speeds +2 then +8
	eq := pad50([]float64{50, 18, 22, 20, 24, 28, 32}, 16)   // last speeds +4 then +4
	c := stepsClause(8, 14)
	c.RequireExitAccel = true
	for _, tc := range []struct {
		rsx    []float64
		result string
	}{
		{slow, VerdictFail},
		{fast, VerdictPass},
		{eq, VerdictPass},
	} {
		s := src15(tc.rsx)
		row := eventRow(s["15m"], 14)
		views, err := ExplainSource(row, []Clause{c}, s)
		if err != nil {
			t.Fatal(err)
		}
		if views[0].Result != tc.result {
			t.Fatalf("want %s got %s", tc.result, views[0].Result)
		}
	}
	off := stepsClause(8, 14)
	s := src15(slow)
	row := eventRow(s["15m"], 14)
	views, err := ExplainSource(row, []Clause{off}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictPass {
		t.Fatalf("checkbox off %s", views[0].Result)
	}
}

func TestBreakV2LegacyOmitsFilter(t *testing.T) {
	rsx := pad50([]float64{50, 20, 24, 28, 33}, 16)
	s := src15(rsx)
	series := s["15m"]
	row := eventRow(series, 12)
	c := stepsClause(8, 12)
	views, err := ExplainSource(row, []Clause{c}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictPass {
		t.Fatalf("v1 smooth %s", views[0].Result)
	}
	if views[0].Event != nil && views[0].Event.Version != rsxExtremeStepsVersion {
		t.Fatalf("version %s", views[0].Event.Version)
	}
}

func TestClassifyStepsPreview(t *testing.T) {
	c := stepsClause(8, 16)
	c.BreakStrength = f64(0.3)
	c.MinBarsToExit = 7
	samples := ClassifyStepsPreview(c)
	if len(samples) != 1 {
		t.Fatalf("n %d", len(samples))
	}
	if samples[0].DurationBars != 7 || !samples[0].Pass {
		t.Fatalf("%+v", samples[0])
	}
	c.MinBarsToExit = 3
	short := ClassifyStepsPreview(c)
	if short[0].DurationBars != 3 {
		t.Fatalf("bars %d", short[0].DurationBars)
	}
	c.MinBarsToExit = 7
	c.BreakStrength = f64(1.2)
	rev := ClassifyStepsPreview(c)
	if rev[0].BreakStrength < 1 {
		t.Fatalf("reversal shape %f", rev[0].BreakStrength)
	}
}

func TestScanSpeedBreaks(t *testing.T) {
	b, n, _, _ := scanSpeedBreaks([]float64{1, 2, 3, 4})
	if n != 0 || b != 0 {
		t.Fatalf("smooth %f %d", b, n)
	}
	b, n, _, _ = scanSpeedBreaks([]float64{3, 1, 2})
	if n != 1 || b < 0.6 {
		t.Fatalf("dip %f %d", b, n)
	}
	b, n, _, _ = scanSpeedBreaks([]float64{2, -1, 3})
	if n != 1 || b <= 1 {
		t.Fatalf("rev %f %d", b, n)
	}
}

func TestShortSearchUnavailable(t *testing.T) {
	rsx := []float64{50, 20, 50, 50}
	s := src15(rsx)
	series := s["15m"]
	row := eventRow(series, 3)
	c := fastClause(1, 8, 16)
	views, err := ExplainSource(row, []Clause{c}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictUnavailable {
		t.Fatalf("got %s", views[0].Result)
	}
}

func TestMedDwellExactAndRejects(t *testing.T) {
	if err := medClause(0, 8, 16).validate(); err == nil {
		t.Fatal("dwell 0")
	}
	if err := medClause(-1, 8, 16).validate(); err == nil {
		t.Fatal("dwell -1")
	}
	if err := medClause(4, 8, 13).validate(); err == nil {
		t.Fatal("searchBars")
	}
	if err := medClause(4, 8, 14).validate(); err != nil {
		t.Fatal(err)
	}
	if err := medClause(8, 8, 18).validate(); err != nil {
		t.Fatal(err)
	}
	if err := fastClause(4, 8, 16).validate(); err == nil {
		t.Fatal("fast dwell 4")
	}

	rsx := make([]float64, 40)
	for i := range rsx {
		rsx[i] = 50
	}
	for i := 10; i <= 13; i++ {
		rsx[i] = 20
	}
	for i := 20; i <= 27; i++ {
		rsx[i] = 20
	}
	s := src15(rsx)
	series := s["15m"]
	row4 := eventRow(series, 20)
	parent, err := OutcomeUniverse([]Row{row4})
	if err != nil {
		t.Fatal(err)
	}
	got, err := EvaluateSource(parent, []Row{row4}, []Clause{medClause(4, 8, 16)}, s)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Pass) != 1 {
		t.Fatalf("dwell 4 pass %d", len(got.Pass))
	}
	wrong, err := EvaluateSource(parent, []Row{row4}, []Clause{medClause(3, 8, 16)}, s)
	if err != nil {
		t.Fatal(err)
	}
	if len(wrong.Pass) != 0 {
		t.Fatal("dwell 3 should miss 4-bar poke")
	}
	row8 := eventRow(series, 32)
	parent8, err := OutcomeUniverse([]Row{row8})
	if err != nil {
		t.Fatal(err)
	}
	got8, err := EvaluateSource(parent8, []Row{row8}, []Clause{medClause(8, 8, 18)}, s)
	if err != nil {
		t.Fatal(err)
	}
	if len(got8.Pass) != 1 {
		t.Fatalf("dwell 8 pass %d", len(got8.Pass))
	}
	views, err := ExplainSource(row4, []Clause{medClause(4, 8, 16)}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictPass || views[0].Event == nil || views[0].Event.Version != rsxExtremeMedVersion {
		t.Fatalf("%+v", views[0])
	}
	if views[0].Event.DwellBars != 4 {
		t.Fatalf("dwellBars %d", views[0].Event.DwellBars)
	}
	one := make([]float64, 28)
	for i := range one {
		one[i] = 50
	}
	one[10] = 20
	s1 := src15(one)
	row1 := eventRow(s1["15m"], 16)
	parent1, err := OutcomeUniverse([]Row{row1})
	if err != nil {
		t.Fatal(err)
	}
	got1, err := EvaluateSource(parent1, []Row{row1}, []Clause{medClause(4, 8, 16)}, s1)
	if err != nil {
		t.Fatal(err)
	}
	if len(got1.Pass) != 1 {
		t.Fatalf("dwell 4 should accept 1-bar poke")
	}
	five := make([]float64, 32)
	for i := range five {
		five[i] = 50
	}
	for i := 10; i <= 14; i++ {
		five[i] = 20
	}
	s5 := src15(five)
	row5 := eventRow(s5["15m"], 22)
	views5, err := ExplainSource(row5, []Clause{medClause(4, 8, 16)}, s5)
	if err != nil {
		t.Fatal(err)
	}
	if views5[0].Result != VerdictFail {
		t.Fatalf("dwell 4 should reject 5-bar poke %s", views5[0].Result)
	}
}

func TestMedNBoundaries(t *testing.T) {
	rsx := make([]float64, 28)
	for i := range rsx {
		rsx[i] = 50
	}
	rsx[9] = 20
	rsx[10] = 20
	rsx[11] = 20
	rsx[12] = 20
	s := src15(rsx)
	series := s["15m"]
	c := medClause(4, 3, 12)
	for _, tc := range []struct {
		i      int
		result string
	}{
		{13, VerdictPass},
		{14, VerdictPass},
		{16, VerdictPass},
		{17, VerdictFail},
	} {
		row := eventRow(series, tc.i)
		views, err := ExplainSource(row, []Clause{c}, s)
		if err != nil {
			t.Fatal(err)
		}
		if views[0].Result != tc.result {
			t.Fatalf("i=%d got %s want %s", tc.i, views[0].Result, tc.result)
		}
	}
}

func TestMedFastOverlapDwell2(t *testing.T) {
	rsx := pad50([]float64{50, 20, 20, 50}, 16)
	s := src15(rsx)
	series := s["15m"]
	row := eventRow(series, 11)
	parent, err := OutcomeUniverse([]Row{row})
	if err != nil {
		t.Fatal(err)
	}
	clauses := []Clause{fastClause(2, 8, 12), medClause(2, 8, 12)}
	got, err := EvaluateSource(parent, []Row{row}, clauses, s)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Pass) != 1 {
		t.Fatalf("and %d", len(got.Pass))
	}
	views, err := ExplainSource(row, clauses, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictPass || views[1].Result != VerdictPass {
		t.Fatalf("%s %s", views[0].Result, views[1].Result)
	}
	if views[0].Event.Version != rsxExtremeFastVersion || views[1].Event.Version != rsxExtremeMedVersion {
		t.Fatalf("versions %s %s", views[0].Event.Version, views[1].Event.Version)
	}
}

func TestMedShortSearchUnavailable(t *testing.T) {
	rsx := []float64{50, 20, 20, 20, 20, 50, 50}
	s := src15(rsx)
	series := s["15m"]
	row := eventRow(series, 6)
	c := medClause(4, 8, 16)
	views, err := ExplainSource(row, []Clause{c}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictUnavailable {
		t.Fatalf("got %s", views[0].Result)
	}
}
