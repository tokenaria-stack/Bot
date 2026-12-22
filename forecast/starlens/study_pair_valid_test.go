package starlens

import (
	"encoding/json"
	"strings"
	"testing"
)

func pairSlopeRow(index int, at int64, side string, m15, h1 Observed) Row {
	row := Row{Index: index, DecisionAt: at, Side: side, coords: map[string]Observed{}}
	row.coords["M15.MidSlope"] = m15
	row.coords["H1.MidSlope"] = h1
	return row
}

func okNum(v float64) Observed { return Observed{Value: v, OK: true} }

func missNum() Observed { return Observed{} }

func pairValidDef(a, b string) StudyDefinition {
	return StudyDefinition{
		Version:     StudyDefinitionVersionV1,
		ASnapshotID: a,
		BSnapshotID: b,
		Split:       StudySplitDiscovery,
		Fields:      []string{"M15.MidSlope", "H1.MidSlope"},
		Pairs:       []StudyPair{{X: "M15.MidSlope", Y: "H1.MidSlope"}},
		Transforms:  StudyTransforms{SideAlign: true, WithinTfQuantile: true},
		Analysis: StudyAnalysis{
			QuantileCount: 4, MinBinN: 1,
			MaxUnivariateCandidates: 12, MaxPairCandidates: 6,
			Uncertainty: StudyUncertaintyWilson,
		},
	}
}

// Asymmetric missingness: X-only, Y-only, and both-OK Stars.
// Pair-valid A = {0,4,8}; pair-valid B = {3,5,9}.
// Field-level M15 OK in A also includes 1 and 6 (Y missing).
func pairValidFixture() (table []Row, a, b Population) {
	table = studyTable([]Row{
		pairSlopeRow(0, 1, "up", okNum(1), okNum(10)),
		pairSlopeRow(1, 2, "up", okNum(2), missNum()),
		pairSlopeRow(2, 3, "up", missNum(), okNum(20)),
		pairSlopeRow(3, 4, "up", okNum(3), okNum(30)),
		pairSlopeRow(4, 5, "up", okNum(4), okNum(40)),
		pairSlopeRow(5, 6, "up", okNum(5), okNum(50)),
		pairSlopeRow(6, 7, "up", okNum(6), missNum()),
		pairSlopeRow(7, 8, "up", missNum(), okNum(60)),
		pairSlopeRow(8, 9, "up", okNum(7), okNum(70)),
		pairSlopeRow(9, 10, "up", okNum(8), okNum(80)),
	})
	ref := func(i int) StarRef {
		return StarRef{Index: i, DecisionAt: int64(i + 1), Side: "up"}
	}
	a = recipePop("a", expectedRecipeA(), []StarRef{ref(0), ref(1), ref(4), ref(6), ref(8)})
	b = recipePop("b", expectedRecipeB(), []StarRef{ref(2), ref(3), ref(5), ref(7), ref(9)})
	return table, a, b
}

func TestV0RunStudyOmitsPairValid(t *testing.T) {
	table, a, b := pairValidFixture()
	def := defaultStudyDef("a", "b")
	def.Fields = []string{"M15.MidSlope", "H1.MidSlope"}
	def.Pairs = []StudyPair{{X: "M15.MidSlope", Y: "H1.MidSlope"}}
	got, err := RunStudy(def, table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if got.Version != StudyResultVersion {
		t.Fatalf("result version %s", got.Version)
	}
	if got.DefinitionVersion != StudyDefinitionVersion {
		t.Fatalf("def version %s", got.DefinitionVersion)
	}
	if len(got.Pairs) != 1 || got.Pairs[0].PairValid != nil {
		t.Fatalf("v0 must not emit pairValid: %+v", got.Pairs)
	}
}

func TestV1PairValidPoolMissingness(t *testing.T) {
	table, a, b := pairValidFixture()
	got, err := RunStudy(pairValidDef("a", "b"), table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if got.Version != StudyResultVersionV1 {
		t.Fatalf("result version %s", got.Version)
	}
	if got.DefinitionVersion != StudyDefinitionVersionV1 {
		t.Fatalf("def version %s", got.DefinitionVersion)
	}
	var fx, fy StudyFieldResult
	for _, f := range got.Fields {
		switch f.FieldID {
		case "M15.MidSlope":
			fx = f
		case "H1.MidSlope":
			fy = f
		}
	}
	if fx.NOkA != 5 || fx.NMissingA != 0 {
		t.Fatalf("field X A %+v", fx)
	}
	if fy.NOkA != 3 || fy.NMissingA != 2 {
		t.Fatalf("field Y A %+v", fy)
	}
	if len(got.Pairs) != 1 {
		t.Fatalf("pairs %d", len(got.Pairs))
	}
	pr := got.Pairs[0]
	if pr.PairValid == nil {
		t.Fatal("pairValid")
	}
	pv := pr.PairValid
	if pr.NBothOkA != 3 || pr.NPairMissingA != 2 {
		t.Fatalf("pair A both/miss %d %d", pr.NBothOkA, pr.NPairMissingA)
	}
	if pr.NBothOkB != 3 || pr.NPairMissingB != 2 {
		t.Fatalf("pair B both/miss %d %d", pr.NBothOkB, pr.NPairMissingB)
	}
	if pv.NA != 3 || pv.NB != 3 || pv.N != 6 || pv.NOverlap != 0 {
		t.Fatalf("pool dens %+v", pv)
	}
	if pv.NA == fx.NOkA {
		t.Fatal("pair-valid A must not equal field-level X nOkA")
	}
	if pv.P0 != 0.5 || pr.P0Pair != 0.5 {
		t.Fatalf("p0 %v pair %v", pv.P0, pr.P0Pair)
	}

	sumXA, sumXB, sumXN := 0, 0, 0
	for _, bin := range pv.XBins {
		sumXA += bin.NA
		sumXB += bin.NB
		sumXN += bin.N
		if bin.N != uniqueDen(bin.NA, bin.NB, 0) {
			t.Fatalf("x unique %+v", bin)
		}
		if bin.N > 0 && bin.P != float64(bin.NA)/float64(bin.N) {
			t.Fatalf("x rate %+v", bin)
		}
		if bin.N == 0 && (bin.P != 0 || bin.WilsonOK) {
			t.Fatalf("empty x bin %+v", bin)
		}
		rowNA, rowNB, rowN := 0, 0, 0
		for _, c := range pr.Cells {
			if c.IX == bin.I {
				rowNA += c.NA
				rowNB += c.NB
				rowN += c.N
			}
		}
		if rowNA != bin.NA || rowNB != bin.NB || rowN != bin.N {
			t.Fatalf("X bin %d vs cells na %d/%d nb %d/%d n %d/%d", bin.I, bin.NA, rowNA, bin.NB, rowNB, bin.N, rowN)
		}
	}
	if sumXA != pv.NA || sumXB != pv.NB || sumXN != pv.N {
		t.Fatalf("X marginal sum %d %d %d pool %d %d %d", sumXA, sumXB, sumXN, pv.NA, pv.NB, pv.N)
	}

	sumYA, sumYB, sumYN := 0, 0, 0
	for _, bin := range pv.YBins {
		sumYA += bin.NA
		sumYB += bin.NB
		sumYN += bin.N
		if bin.N > 0 && bin.P != float64(bin.NA)/float64(bin.N) {
			t.Fatalf("y rate %+v", bin)
		}
		colNA, colNB, colN := 0, 0, 0
		for _, c := range pr.Cells {
			if c.IY == bin.I {
				colNA += c.NA
				colNB += c.NB
				colN += c.N
			}
		}
		if colNA != bin.NA || colNB != bin.NB || colN != bin.N {
			t.Fatalf("Y bin %d vs cells", bin.I)
		}
	}
	if sumYA != pv.NA || sumYB != pv.NB || sumYN != pv.N {
		t.Fatalf("Y marginal sum")
	}

	cellN := 0
	for _, c := range pr.Cells {
		cellN += c.N
		if c.N > 0 && c.P != float64(c.NA)/float64(c.N) {
			t.Fatalf("cell rate %+v", c)
		}
	}
	if cellN != pv.N {
		t.Fatalf("cells unique %d pool %d", cellN, pv.N)
	}

	body1, err := json.Marshal(got)
	if err != nil {
		t.Fatal(err)
	}
	body2, err := json.Marshal(got)
	if err != nil {
		t.Fatal(err)
	}
	if string(body1) != string(body2) {
		t.Fatal("result not deterministic")
	}
}

func TestParseStudyDefinitionVersionGate(t *testing.T) {
	v0 := []byte(`{
		"version":"study-definition.v0",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope"],
		"pairs":[],
		"interactionBaselineKind":"membership_independence"
	}`)
	got, err := ParseStudyDefinition(v0)
	if err != nil {
		t.Fatal(err)
	}
	if got.Version != StudyDefinitionVersion {
		t.Fatal(got.Version)
	}

	if _, err := ParseStudyDefinition([]byte(`{"version":"study-definition.v4","aSnapshotId":"a","bSnapshotId":"b","fields":["M15.MidSlope"],"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope"}]}`)); err == nil {
		t.Fatal("v4")
	}

	v1ok := []byte(`{
		"version":"study-definition.v1",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope"}]
	}`)
	if _, err := ParseStudyDefinition(v1ok); err != nil {
		t.Fatal(err)
	}

	if _, err := ParseStudyDefinition([]byte(`{
		"version":"study-definition.v1",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope"}],
		"interactionBaselineKind":"membership_independence"
	}`)); err == nil {
		t.Fatal("interaction")
	}

	if _, err := ParseStudyDefinition([]byte(`{
		"version":"study-definition.v1",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope"}],
		"kway":[{"fields":["M15.MidSlope","H1.MidSlope","H4.MidSlope"]}]
	}`)); err == nil {
		t.Fatal("kway")
	}

	if _, err := ParseStudyDefinition([]byte(`{
		"version":"study-definition.v1",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope","kind":"triple"}]
	}`)); err == nil {
		t.Fatal("pair kind")
	}

	if _, err := ParseStudyDefinition([]byte(`{
		"version":"study-definition.v1",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[]
	}`)); err == nil || !strings.Contains(err.Error(), "pairs are empty") {
		t.Fatalf("empty pairs %v", err)
	}

	if _, err := ParseStudyDefinition([]byte(`{
		"version":"study-definition.v1",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["not.a.field"],
		"pairs":[{"x":"not.a.field","y":"M15.MidSlope"}]
	}`)); err == nil {
		t.Fatal("unknown field")
	}
}

func TestV1RejectsHoldoutSplit(t *testing.T) {
	def := pairValidDef("a", "b")
	def.Split = "holdout"
	if err := validateStudyDefinitionV1(def); err == nil {
		t.Fatal("holdout")
	}
}
