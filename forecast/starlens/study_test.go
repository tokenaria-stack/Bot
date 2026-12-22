package starlens

import (
	"encoding/json"
	"strings"
	"testing"

	"trading_bot/market"
)

func certProv() Provenance { return certifiedStudyProvenance() }

func recipePop(id string, clauses []Clause, members []StarRef) Population {
	return Population{
		ID: id, Operation: "lens", ParentID: "parent",
		Provenance: certProv(), Clauses: clauses, Members: members,
	}
}

func studyTable(rows []Row) []Row {
	for i := range rows {
		rows[i].Index = i
		if rows[i].coords == nil {
			rows[i].coords = map[string]Observed{}
		}
	}
	return rows
}

func midRow(index int, at int64, side string, mid, slope, accel float64, ok bool) Row {
	row := Row{Index: index, DecisionAt: at, Side: side, coords: map[string]Observed{}}
	put := func(id string, v float64) {
		if ok {
			row.coords[id] = Observed{Value: v, OK: true}
			return
		}
		row.coords[id] = Observed{}
	}
	put("M15.ChanMid", mid)
	put("M15.MidSlope", slope)
	put("M15.MidAccel", accel)
	put("H1.ChanMid", mid)
	put("H1.MidSlope", slope)
	put("H1.MidAccel", accel)
	return row
}

func defaultStudyDef(a, b string) StudyDefinition {
	return StudyDefinition{
		Version:     StudyDefinitionVersion,
		ASnapshotID: a,
		BSnapshotID: b,
		Split:       StudySplitDiscovery,
		Fields:      []string{"M15.ChanMid", "M15.MidSlope", "H1.MidSlope"},
		Pairs:       []StudyPair{{X: "M15.MidSlope", Y: "H1.MidSlope"}},
		Transforms:  StudyTransforms{SideAlign: true, WithinTfQuantile: true},
		Analysis: StudyAnalysis{
			QuantileCount: 5, MinBinN: 1,
			MaxUnivariateCandidates: 12, MaxPairCandidates: 6,
			Uncertainty: StudyUncertaintyWilson,
		},
	}
}

func TestStudyRecipeRejectsExtraAndMissing(t *testing.T) {
	goodA := expectedRecipeA()
	goodB := expectedRecipeB()
	a := recipePop("a", goodA, nil)
	b := recipePop("b", append(append([]Clause{}, goodB...), Side("up")), nil)
	if err := validateStudySnapshots(a, b); err == nil {
		t.Fatal("extra B clause")
	}
	b = recipePop("b", goodB[:2], nil)
	if err := validateStudySnapshots(a, b); err == nil {
		t.Fatal("missing B clause")
	}
	badA := []Clause{REvent(1, "not_reached"), Continuous(FieldR1DistancePercent, CmpGTE, 0.005)}
	if err := validateStudySnapshots(recipePop("a", badA, nil), recipePop("b", goodB, nil)); err == nil {
		t.Fatal("wrong R state")
	}
	badBound := []Clause{REvent(1, "reached"), Continuous(FieldR1DistancePercent, CmpGTE, 0.01)}
	if err := validateStudySnapshots(recipePop("a", badBound, nil), recipePop("b", goodB, nil)); err == nil {
		t.Fatal("wrong bound")
	}
}

func TestStudyStatusAlias(t *testing.T) {
	a := recipePop("a", expectedRecipeA(), nil)
	b := recipePop("b", []Clause{
		Status("STOP_FIRST"),
		REvent(1, "not_reached"),
		Continuous(FieldR1DistancePercent, CmpGTE, 0.005),
	}, nil)
	if err := validateStudySnapshots(a, b); err != nil {
		t.Fatal(err)
	}
}

func TestStudyIdenticalIDs(t *testing.T) {
	def := defaultStudyDef("same", "same")
	if err := validateStudyDefinition(def); err == nil {
		t.Fatal("identical ids")
	}
}

func TestStudyProvenanceMismatch(t *testing.T) {
	a := recipePop("a", expectedRecipeA(), nil)
	b := recipePop("b", expectedRecipeB(), nil)
	b.Provenance.MatrixDigest = "nope"
	if err := validateStudySnapshots(a, b); err == nil {
		t.Fatal("provenance")
	}
}

func TestRunStudyDiscoveryAndMissingAndAlign(t *testing.T) {
	wall := int64(market.DiscoveryHoldoutAt)
	table := studyTable([]Row{
		midRow(0, 1, "up", 10, 2, 0.5, true),
		midRow(1, 2, "down", 20, 2, 0.5, true),
		midRow(2, 3, "up", 30, -1, 0, true),
		midRow(3, 4, "up", 0, 0, 0, false),
		midRow(4, wall, "up", 99, 9, 9, true),
		midRow(5, wall+1, "down", 99, 9, 9, true),
	})
	aMem := []StarRef{
		{Index: 0, DecisionAt: 1, Side: "up"},
		{Index: 2, DecisionAt: 3, Side: "up"},
		{Index: 4, DecisionAt: wall, Side: "up"},
	}
	bMem := []StarRef{
		{Index: 1, DecisionAt: 2, Side: "down"},
		{Index: 3, DecisionAt: 4, Side: "up"},
		{Index: 5, DecisionAt: wall + 1, Side: "down"},
	}
	a := recipePop("snap-a", expectedRecipeA(), aMem)
	b := recipePop("snap-b", expectedRecipeB(), bMem)
	got, err := RunStudy(defaultStudyDef("snap-a", "snap-b"), table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if got.HoldoutDroppedA != 1 || got.HoldoutDroppedB != 1 {
		t.Fatalf("dropped %+v", got)
	}
	if got.CohortA.N != 2 || got.CohortB.N != 2 {
		t.Fatalf("cohort %+v", got)
	}
	if len(a.Members) != 3 || a.Members[2].DecisionAt != wall {
		t.Fatal("members mutated")
	}
	var slope StudyFieldResult
	for _, f := range got.Fields {
		if f.FieldID == "M15.MidSlope" {
			slope = f
		}
		if f.FieldID == "M15.ChanMid" && f.NMissingB != 1 {
			t.Fatalf("chan missing B %d", f.NMissingB)
		}
	}
	if slope.NOkA != 2 || slope.NOkB != 1 {
		t.Fatalf("slope ok A %d B %d", slope.NOkA, slope.NOkB)
	}
	if slope.WithN != 1 || slope.AgainstN != 2 {
		t.Fatalf("align with %d against %d", slope.WithN, slope.AgainstN)
	}
	if slope.SignDenominator != "membership nOkA+nOkB" {
		t.Fatal(slope.SignDenominator)
	}
	var pair StudyPairResult
	for _, p := range got.Pairs {
		if p.XField == "M15.MidSlope" {
			pair = p
		}
	}
	if pair.NBothOkA != 2 || pair.NBothOkB != 1 {
		t.Fatalf("pair both %+v", pair)
	}
	if pair.NPairMissingB != 1 {
		t.Fatalf("pair miss B %d", pair.NPairMissingB)
	}
	p0 := float64(pair.NBothOkA) / float64(pair.NBothOkA+pair.NBothOkB)
	if pair.P0Pair != p0 {
		t.Fatalf("p0 pair %v want %v", pair.P0Pair, p0)
	}
	body, err := json.Marshal(got)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(body), `"members"`) || strings.Contains(string(body), "DecisionAt") && strings.Contains(string(body), `"index"`) {
		if strings.Contains(string(body), `"Members"`) {
			t.Fatal("per-star members in result")
		}
	}
	for _, c := range got.Candidates {
		if c.Kind == "univariate" && c.Field == "" {
			t.Fatal("uni field")
		}
	}
	if len(got.Candidates) > 12+6 {
		t.Fatalf("caps %d", len(got.Candidates))
	}
}

func TestRunStudyRowMismatch(t *testing.T) {
	table := studyTable([]Row{midRow(0, 1, "up", 1, 1, 1, true)})
	a := recipePop("a", expectedRecipeA(), []StarRef{{Index: 0, DecisionAt: 99, Side: "up"}})
	b := recipePop("b", expectedRecipeB(), []StarRef{{Index: 0, DecisionAt: 1, Side: "up"}})
	if _, err := RunStudy(defaultStudyDef("a", "b"), table, a, b); err == nil {
		t.Fatal("identity")
	}
}

func TestRunStudyMissingNotZero(t *testing.T) {
	table := studyTable([]Row{
		midRow(0, 1, "up", 5, 1, 1, true),
		func() Row {
			r := midRow(1, 2, "down", 0, 0, 0, false)
			r.coords["M15.ChanMid"] = Observed{Value: 0, OK: false}
			return r
		}(),
	})
	a := recipePop("a", expectedRecipeA(), []StarRef{{Index: 0, DecisionAt: 1, Side: "up"}})
	b := recipePop("b", expectedRecipeB(), []StarRef{{Index: 1, DecisionAt: 2, Side: "down"}})
	got, err := RunStudy(defaultStudyDef("a", "b"), table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	for _, f := range got.Fields {
		if f.FieldID == "M15.ChanMid" {
			if f.NMissingB != 1 || f.NOkB != 0 {
				t.Fatalf("%+v", f)
			}
			if f.Summary.Min == 0 && f.NOkB == 0 && f.Summary.N == 1 && f.Summary.Min != 5 {
				t.Fatalf("zero treated as value %+v", f.Summary)
			}
			if f.Summary.Min != 5 {
				t.Fatalf("pooled should be A's 5 got %v", f.Summary.Min)
			}
		}
	}
}

func TestRunStudyEmptyAfterDiscovery(t *testing.T) {
	wall := int64(market.DiscoveryHoldoutAt)
	table := studyTable([]Row{midRow(0, wall, "up", 1, 1, 1, true)})
	a := recipePop("a", expectedRecipeA(), []StarRef{{Index: 0, DecisionAt: wall, Side: "up"}})
	b := recipePop("b", expectedRecipeB(), []StarRef{{Index: 0, DecisionAt: wall, Side: "up"}})
	if _, err := RunStudy(defaultStudyDef("a", "b"), table, a, b); err == nil {
		t.Fatal("empty")
	}
}

func TestChanMidNotSideAligned(t *testing.T) {
	table := studyTable([]Row{
		midRow(0, 1, "down", 40, 3, 1, true),
		midRow(1, 2, "up", 10, -3, -1, true),
	})
	a := recipePop("a", expectedRecipeA(), []StarRef{{Index: 0, DecisionAt: 1, Side: "down"}})
	b := recipePop("b", expectedRecipeB(), []StarRef{{Index: 1, DecisionAt: 2, Side: "up"}})
	got, err := RunStudy(defaultStudyDef("a", "b"), table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	for _, f := range got.Fields {
		if f.FieldID == "M15.ChanMid" && f.Summary.Max != 40 {
			t.Fatalf("chan mid aligned? %+v", f.Summary)
		}
		if f.FieldID == "M15.MidSlope" {
			if f.AgainstN != 2 {
				t.Fatalf("both slopes against star: %+v", f)
			}
		}
	}
}

func TestPairOverlapUniqueDenominator(t *testing.T) {
	table := studyTable([]Row{
		midRow(0, 1, "up", 10, 1, 1, true),
		midRow(1, 2, "down", 20, 2, 2, true),
	})
	ref0 := StarRef{Index: 0, DecisionAt: 1, Side: "up"}
	ref1 := StarRef{Index: 1, DecisionAt: 2, Side: "down"}
	a := recipePop("a", expectedRecipeA(), []StarRef{ref0, ref1})
	b := recipePop("b", expectedRecipeB(), []StarRef{ref0})
	got, err := RunStudy(defaultStudyDef("a", "b"), table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if got.Overlap != 1 {
		t.Fatalf("overlap %d", got.Overlap)
	}
	if got.P0Cohort != 1 {
		t.Fatalf("p0 cohort |A|/|A∪B| = 2/2 got %v", got.P0Cohort)
	}
	var pair StudyPairResult
	for _, p := range got.Pairs {
		if p.XField == "M15.MidSlope" {
			pair = p
		}
	}
	if pair.NBothOkA != 2 || pair.NBothOkB != 1 {
		t.Fatalf("both %+v", pair)
	}
	if pair.P0Pair != 1 {
		t.Fatalf("p0 pair unique want 2/2 got %v", pair.P0Pair)
	}
	for _, c := range pair.Cells {
		if c.N != c.NA+c.NB && c.N > c.NA+c.NB {
			t.Fatalf("cell n > na+nb %+v", c)
		}
		if c.NA > 0 && c.NB > 0 && c.N != c.NA+c.NB-1 && c.N > c.NA {
			if c.N != uniqueDen(c.NA, c.NB, 1) && c.N == c.NA+c.NB {
				t.Fatalf("cell double-count %+v", c)
			}
		}
	}
}

func TestCandidateCaps(t *testing.T) {
	n := 80
	rows := make([]Row, n)
	aMem := make([]StarRef, 0, n/2)
	bMem := make([]StarRef, 0, n/2)
	for i := 0; i < n; i++ {
		side := "up"
		if i%2 == 1 {
			side = "down"
		}
		rows[i] = midRow(i, int64(i+1), side, float64(i), float64(i%11), float64(i%7), true)
		ref := StarRef{Index: i, DecisionAt: int64(i + 1), Side: side}
		if i%2 == 0 {
			aMem = append(aMem, ref)
		} else {
			bMem = append(bMem, ref)
		}
	}
	table := studyTable(rows)
	a := recipePop("a", expectedRecipeA(), aMem)
	b := recipePop("b", expectedRecipeB(), bMem)
	def := defaultStudyDef("a", "b")
	def.Analysis.MaxUnivariateCandidates = 3
	def.Analysis.MaxPairCandidates = 2
	got, err := RunStudy(def, table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	var nu, np int
	for _, c := range got.Candidates {
		if c.Kind == "univariate" {
			nu++
		} else {
			np++
		}
	}
	if nu > 3 || np > 2 {
		t.Fatalf("caps uni %d pair %d", nu, np)
	}
}

func TestCandidateJSONKeepsZeroBins(t *testing.T) {
	c := StudyCandidate{
		Kind: "pair_cell", XField: "M15.MidSlope", YField: "H1.MidSlope",
		EffectiveBin: 0, IX: 0, IY: 0, NA: 40, NB: 26, N: 66,
		ARetainedDen: "cohortA.n", BRetainedDen: "cohortB.n",
		PDen: "unique A∪B in cell",
	}
	body, err := json.Marshal(c)
	if err != nil {
		t.Fatal(err)
	}
	var m map[string]any
	if err := json.Unmarshal(body, &m); err != nil {
		t.Fatal(err)
	}
	for _, k := range []string{"effectiveBin", "ix", "iy", "n", "pDen", "aRetainedDen", "bRetainedDen"} {
		if _, ok := m[k]; !ok {
			t.Fatalf("missing %s in %s", k, body)
		}
	}
	if m["ix"] != float64(0) || m["iy"] != float64(0) || m["n"] != float64(66) {
		t.Fatalf("zeros dropped: %s", body)
	}
}
