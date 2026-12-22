package starlens

import (
	"encoding/json"
	"math"
	"strings"
	"testing"
)

func v2Def(kind string) StudyDefinition {
	d := pairValidDef("a", "b")
	d.Version = StudyDefinitionVersionV2
	d.InteractionBaselineKind = kind
	d.Analysis.QuantileCount = 4
	d.Analysis.MinBinN = 1
	return d
}

func gridStar(index int, x, y float64) (Row, StarRef) {
	row := pairSlopeRow(index, int64(index+1), "up", okNum(x), okNum(y))
	ref := StarRef{Index: index, DecisionAt: int64(index + 1), Side: "up"}
	return row, ref
}

func runPair(t *testing.T, def StudyDefinition, rows []Row, aMem, bMem []StarRef) StudyResult {
	t.Helper()
	table := studyTable(rows)
	a := recipePop("a", expectedRecipeA(), aMem)
	b := recipePop("b", expectedRecipeB(), bMem)
	got, err := RunStudy(def, table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	return got
}

func TestV2IndependentOccupancy(t *testing.T) {
	var rows []Row
	var aMem, bMem []StarRef
	idx := 0
	for y := 0; y < 4; y++ {
		for x := 0; x < 4; x++ {
			row, ref := gridStar(idx, float64(x), float64(y))
			rows = append(rows, row)
			if idx%2 == 0 {
				aMem = append(aMem, ref)
			} else {
				bMem = append(bMem, ref)
			}
			idx++
		}
	}
	got := runPair(t, v2Def(InteractionMembershipIndependence), rows, aMem, bMem)
	if got.Version != StudyResultVersionV2 {
		t.Fatalf("result %s", got.Version)
	}
	pr := got.Pairs[0]
	if pr.MembershipIndependence == nil {
		t.Fatal("missing membershipIndependence")
	}
	mi := pr.MembershipIndependence
	if mi.Kind != InteractionMembershipIndependence || mi.N != 16 || mi.Unavailable != "" {
		t.Fatalf("%+v", mi)
	}
	if pr.PairValid == nil || pr.PairValid.N != 16 {
		t.Fatalf("pool %+v", pr.PairValid)
	}
	if len(mi.NX) != 4 || len(mi.NY) != 4 {
		t.Fatalf("marginals %v %v", mi.NX, mi.NY)
	}
	for i := 0; i < 4; i++ {
		if mi.NX[i] != 4 || mi.NY[i] != 4 {
			t.Fatalf("nX %v nY %v", mi.NX, mi.NY)
		}
		if mi.NX[i] != pr.PairValid.XBins[i].N || mi.NY[i] != pr.PairValid.YBins[i].N {
			t.Fatal("independence dens != pair-valid unique bins")
		}
	}
	if len(mi.Cells) != 16 {
		t.Fatalf("cells %d", len(mi.Cells))
	}
	for _, c := range mi.Cells {
		if c.NObserved != 1 {
			t.Fatalf("obs %+v", c)
		}
		if math.Abs(c.NExpected-1) > 1e-12 || math.Abs(c.Difference) > 1e-12 {
			t.Fatalf("E %+v", c)
		}
		if c.Ratio == nil || math.Abs(*c.Ratio-1) > 1e-12 {
			t.Fatalf("ratio %+v", c)
		}
		if c.NObserved != pr.Cells[c.IX*4+c.IY].N {
			t.Fatalf("obs vs joint cell")
		}
	}
}

func TestV2AssociatedOccupancy(t *testing.T) {
	var rows []Row
	var aMem, bMem []StarRef
	for i := 0; i < 4; i++ {
		ar, aref := gridStar(2*i, float64(i), float64(i))
		br, bref := gridStar(2*i+1, float64(i), float64(i))
		rows = append(rows, ar, br)
		aMem = append(aMem, aref)
		bMem = append(bMem, bref)
	}
	got := runPair(t, v2Def(InteractionMembershipIndependence), rows, aMem, bMem)
	mi := got.Pairs[0].MembershipIndependence
	if mi == nil || mi.N != 8 {
		t.Fatalf("%+v", mi)
	}
	diag := 0
	off := 0
	for _, c := range mi.Cells {
		wantE := 0.5
		if math.Abs(c.NExpected-wantE) > 1e-12 {
			t.Fatalf("E %+v", c)
		}
		if c.IX == c.IY {
			if c.NObserved != 2 || math.Abs(c.Difference-1.5) > 1e-12 {
				t.Fatalf("diag %+v", c)
			}
			diag++
		} else {
			if c.NObserved != 0 || math.Abs(c.Difference+0.5) > 1e-12 {
				t.Fatalf("off %+v", c)
			}
			off++
		}
	}
	if diag != 4 || off != 12 {
		t.Fatalf("diag %d off %d", diag, off)
	}
}

func TestV2OccupancyReconcilesMarginals(t *testing.T) {
	table, a, b := pairValidFixture()
	def := v2Def(InteractionMembershipIndependence)
	got, err := RunStudy(def, table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	mi := got.Pairs[0].MembershipIndependence
	pv := got.Pairs[0].PairValid
	if mi == nil || pv == nil {
		t.Fatal("blocks")
	}
	if mi.N != pv.N {
		t.Fatalf("N %d %d", mi.N, pv.N)
	}
	for i, nxi := range mi.NX {
		sumE, sumObs := 0.0, 0
		for _, c := range mi.Cells {
			if c.IX == i {
				sumE += c.NExpected
				sumObs += c.NObserved
			}
		}
		if math.Abs(sumE-float64(nxi)) > 1e-9 {
			t.Fatalf("row E %d %v want %d", i, sumE, nxi)
		}
		if sumObs != nxi {
			t.Fatalf("row obs %d %d", sumObs, nxi)
		}
	}
	for j, nyj := range mi.NY {
		sumE := 0.0
		for _, c := range mi.Cells {
			if c.IY == j {
				sumE += c.NExpected
			}
		}
		if math.Abs(sumE-float64(nyj)) > 1e-9 {
			t.Fatalf("col E %d %v want %d", j, sumE, nyj)
		}
	}
}

func TestV2OverlapDedupDoesNotInvalidate(t *testing.T) {
	var rows []Row
	var aMem, bMem []StarRef
	idx := 0
	for y := 0; y < 4; y++ {
		for x := 0; x < 4; x++ {
			row, ref := gridStar(idx, float64(x), float64(y))
			rows = append(rows, row)
			aMem = append(aMem, ref)
			if idx == 0 {
				bMem = append(bMem, ref)
			} else if idx%2 == 1 {
				bMem = append(bMem, ref)
			}
			idx++
		}
	}
	got := runPair(t, v2Def(InteractionMembershipIndependence), rows, aMem, bMem)
	if got.Overlap < 1 {
		t.Fatalf("need overlap %d", got.Overlap)
	}
	mi := got.Pairs[0].MembershipIndependence
	if mi.N != 16 {
		t.Fatalf("unique N %d (must not use membership sum)", mi.N)
	}
	if mi.Unavailable != "" {
		t.Fatalf("overlap must not invalidate occupancy: %s", mi.Unavailable)
	}
	memb := got.Pairs[0].NBothOkA + got.Pairs[0].NBothOkB
	if mi.N == memb {
		t.Fatal("unique N accidentally equals membership sum")
	}
}

func TestV2ZeroPairValidUnavailable(t *testing.T) {
	rows := []Row{
		pairSlopeRow(0, 1, "up", okNum(1), missNum()),
		pairSlopeRow(1, 2, "up", missNum(), okNum(2)),
	}
	aMem := []StarRef{{Index: 0, DecisionAt: 1, Side: "up"}}
	bMem := []StarRef{{Index: 1, DecisionAt: 2, Side: "up"}}
	got := runPair(t, v2Def(InteractionMembershipIndependence), rows, aMem, bMem)
	mi := got.Pairs[0].MembershipIndependence
	if mi == nil || mi.Unavailable != "pair-valid unique n is 0" {
		t.Fatalf("%+v", mi)
	}
	if len(mi.Cells) != 0 {
		t.Fatalf("cells %+v", mi.Cells)
	}
}

func TestMembershipIndependenceExpectedZeroRatio(t *testing.T) {
	pool := &StudyPairValidPool{
		N:     2,
		XBins: []StudyPairValidBin{{I: 0, N: 2}, {I: 1, N: 0}},
		YBins: []StudyPairValidBin{{I: 0, N: 2}, {I: 1, N: 0}},
	}
	cells := []StudyPairCell{
		{IX: 0, IY: 0, N: 2},
		{IX: 0, IY: 1, N: 0},
		{IX: 1, IY: 0, N: 0},
		{IX: 1, IY: 1, N: 0},
	}
	mi := buildMembershipIndependence(pool, cells)
	if mi.Cells[0].Ratio == nil || math.Abs(*mi.Cells[0].Ratio-1) > 1e-12 {
		t.Fatalf("%+v", mi.Cells[0])
	}
	if mi.Cells[1].Ratio != nil || mi.Cells[1].RatioUnavailable != "expected occupancy is 0" {
		t.Fatalf("%+v", mi.Cells[1])
	}
}

func TestV2WithoutIndependenceKeepsPairValid(t *testing.T) {
	table, a, b := pairValidFixture()
	got, err := RunStudy(v2Def(""), table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if got.Version != StudyResultVersionV2 {
		t.Fatal(got.Version)
	}
	if got.Pairs[0].PairValid == nil {
		t.Fatal("pairValid")
	}
	if got.Pairs[0].MembershipIndependence != nil {
		t.Fatal("independence must be omitted")
	}
}

func TestV1UnchangedOmitsIndependence(t *testing.T) {
	table, a, b := pairValidFixture()
	got, err := RunStudy(pairValidDef("a", "b"), table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if got.Version != StudyResultVersionV1 {
		t.Fatal(got.Version)
	}
	if got.Pairs[0].PairValid == nil || got.Pairs[0].MembershipIndependence != nil {
		t.Fatalf("%+v", got.Pairs[0])
	}
}

func TestParseV2FailClosed(t *testing.T) {
	base := `{
		"version":"study-definition.v2",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope"}]
	}`
	if _, err := ParseStudyDefinition([]byte(base)); err != nil {
		t.Fatal(err)
	}
	ok := `{
		"version":"study-definition.v2",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope"}],
		"interactionBaselineKind":"membership_independence"
	}`
	if _, err := ParseStudyDefinition([]byte(ok)); err != nil {
		t.Fatal(err)
	}
	if _, err := ParseStudyDefinition([]byte(`{
		"version":"study-definition.v2",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope"}],
		"interactionBaselineKind":"outcome_lift_product"
	}`)); err == nil || !strings.Contains(err.Error(), "interactionBaselineKind") {
		t.Fatalf("lift product %v", err)
	}
	if _, err := ParseStudyDefinition([]byte(`{
		"version":"study-definition.v2",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope"}],
		"interactionBaselineKind":"outcome_odds_product"
	}`)); err == nil {
		t.Fatal("odds")
	}
	if _, err := ParseStudyDefinition([]byte(`{
		"version":"study-definition.v2",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope"}],
		"kway":[]
	}`)); err == nil {
		t.Fatal("kway")
	}
	if _, err := ParseStudyDefinition([]byte(`{
		"version":"study-definition.v1",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope"}],
		"interactionBaselineKind":"membership_independence"
	}`)); err == nil || !strings.Contains(err.Error(), "v1") {
		t.Fatalf("v1 interaction %v", err)
	}
}

func TestV2IndependenceJSONDeterministic(t *testing.T) {
	table, a, b := pairValidFixture()
	got, err := RunStudy(v2Def(InteractionMembershipIndependence), table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	b1, err := json.Marshal(got)
	if err != nil {
		t.Fatal(err)
	}
	b2, err := json.Marshal(got)
	if err != nil {
		t.Fatal(err)
	}
	if string(b1) != string(b2) {
		t.Fatal("not deterministic")
	}
}
