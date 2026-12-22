package starlens

import (
	"encoding/json"
	"math"
	"strings"
	"testing"
)

func v3Def(kind string) StudyDefinition {
	d := pairValidDef("a", "b")
	d.Version = StudyDefinitionVersionV3
	d.InteractionBaselineKind = kind
	d.Analysis.QuantileCount = 4
	d.Analysis.MinBinN = 1
	return d
}

func almost(t *testing.T, got, want float64) {
	t.Helper()
	if math.Abs(got-want) > 1e-12 {
		t.Fatalf("got %v want %v", got, want)
	}
}

// 8 exclusive Stars. p0=1/2. High bins p=3/4. Cell (high,high) n=3 p=1.
// lift p_ref = 0.5 × 1.5 × 1.5 = 1.125 (not clamped).
// odds p_ref = 0.9.
func outcomeHandFixture() (rows []Row, aMem, bMem []StarRef) {
	add := func(i int, x, y float64, into *[]StarRef) {
		row, ref := gridStar(i, x, y)
		rows = append(rows, row)
		*into = append(*into, ref)
	}
	add(0, 3, 3, &aMem)
	add(1, 3, 3, &aMem)
	add(2, 3, 3, &aMem)
	add(3, 0, 0, &aMem)
	add(4, 3, 0, &bMem)
	add(5, 0, 3, &bMem)
	add(6, 0, 0, &bMem)
	add(7, 0, 0, &bMem)
	return rows, aMem, bMem
}

func TestV3OutcomeLiftProductHandCalc(t *testing.T) {
	rows, aMem, bMem := outcomeHandFixture()
	got := runPair(t, v3Def(InteractionOutcomeLiftProduct), rows, aMem, bMem)
	if got.Version != StudyResultVersionV3 {
		t.Fatal(got.Version)
	}
	pr := got.Pairs[0]
	if pr.MembershipIndependence != nil || pr.OutcomeOddsProduct != nil {
		t.Fatal("wrong blocks")
	}
	ref := pr.OutcomeLiftProduct
	if ref == nil || ref.Unavailable != "" || ref.Kind != InteractionOutcomeLiftProduct {
		t.Fatalf("%+v", ref)
	}
	almost(t, ref.P0, 0.5)
	if ref.N != 8 || ref.N != pr.PairValid.N {
		t.Fatalf("N %d pool %d", ref.N, pr.PairValid.N)
	}
	xh, yh := ref.X[1], ref.Y[1]
	almost(t, xh.P, 0.75)
	almost(t, yh.P, 0.75)
	almost(t, xh.Lift, 1.5)
	almost(t, yh.Lift, 1.5)
	var cell *StudyOutcomeRefCell
	for i := range ref.Cells {
		if ref.Cells[i].IX == 1 && ref.Cells[i].IY == 1 {
			cell = &ref.Cells[i]
		}
	}
	if cell == nil || cell.Unavailable != "" || cell.PExpected == nil {
		t.Fatalf("%+v", cell)
	}
	almost(t, cell.PObserved, 1)
	almost(t, *cell.PExpected, 1.125)
	almost(t, *cell.Difference, 1-1.125)
	if *cell.PExpected <= 1 {
		t.Fatal("must not clamp pExpected to 1")
	}
}

func TestV3OutcomeOddsProductHandCalc(t *testing.T) {
	rows, aMem, bMem := outcomeHandFixture()
	got := runPair(t, v3Def(InteractionOutcomeOddsProduct), rows, aMem, bMem)
	ref := got.Pairs[0].OutcomeOddsProduct
	if ref == nil || ref.Unavailable != "" || ref.O0 == nil {
		t.Fatalf("%+v", ref)
	}
	almost(t, *ref.O0, 1)
	almost(t, *ref.X[1].Odds, 3)
	almost(t, *ref.X[1].LR, 3)
	almost(t, *ref.Y[1].LR, 3)
	var cell *StudyOutcomeRefCell
	for i := range ref.Cells {
		if ref.Cells[i].IX == 1 && ref.Cells[i].IY == 1 {
			cell = &ref.Cells[i]
		}
	}
	if cell == nil || cell.PExpected == nil {
		t.Fatal("cell")
	}
	almost(t, *cell.PExpected, 0.9)
	almost(t, cell.PObserved, 1)
	almost(t, *cell.Difference, 0.1)
}

func TestV3OutcomeUsesPairValidNotFieldLevel(t *testing.T) {
	table, a, b := pairValidFixture()
	got, err := RunStudy(v3Def(InteractionOutcomeLiftProduct), table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	pr := got.Pairs[0]
	fx := got.Fields[0]
	if fx.FieldID != "M15.MidSlope" {
		fx = got.Fields[1]
	}
	if pr.OutcomeLiftProduct.N == fx.NOkA+fx.NOkB {
		t.Fatal("must not use field-level nOk sum")
	}
	if pr.OutcomeLiftProduct.N != pr.PairValid.N {
		t.Fatal("outcome N != pair-valid unique N")
	}
	if pr.PairValid.NA == fx.NOkA {
		t.Fatal("pair-valid A leaked field-level X")
	}
}

func TestV3OverlapMakesOutcomeUnavailableKeepsOccupancy(t *testing.T) {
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
	lift := runPair(t, v3Def(InteractionOutcomeLiftProduct), rows, aMem, bMem)
	if lift.Overlap < 1 {
		t.Fatal("need overlap")
	}
	if lift.Pairs[0].OutcomeLiftProduct == nil || lift.Pairs[0].OutcomeLiftProduct.Unavailable != outcomeOverlapReason {
		t.Fatalf("%+v", lift.Pairs[0].OutcomeLiftProduct)
	}
	if lift.Pairs[0].MembershipIndependence != nil {
		t.Fatal("lift run must not emit occupancy")
	}
	occ := runPair(t, v3Def(InteractionMembershipIndependence), rows, aMem, bMem)
	if occ.Pairs[0].MembershipIndependence == nil || occ.Pairs[0].MembershipIndependence.Unavailable != "" {
		t.Fatalf("occupancy must remain available: %+v", occ.Pairs[0].MembershipIndependence)
	}
	if occ.Pairs[0].OutcomeLiftProduct != nil {
		t.Fatal("occupancy run must not emit lift product")
	}
}

func TestV3OddsDegenerateRateUnavailable(t *testing.T) {
	var rows []Row
	var aMem, bMem []StarRef
	for i := 0; i < 4; i++ {
		ar, aref := gridStar(2*i, 0, float64(i))
		br, bref := gridStar(2*i+1, 3, float64(i))
		rows = append(rows, ar, br)
		aMem = append(aMem, aref)
		bMem = append(bMem, bref)
	}
	got := runPair(t, v3Def(InteractionOutcomeOddsProduct), rows, aMem, bMem)
	ref := got.Pairs[0].OutcomeOddsProduct
	if ref == nil || ref.Unavailable != "" {
		t.Fatalf("block %+v", ref)
	}
	if ref.X[0].Unavailable != "pair-valid rate is 0 or 1" {
		t.Fatalf("x0 %+v", ref.X[0])
	}
	if ref.X[1].Unavailable != "pair-valid rate is 0 or 1" {
		t.Fatalf("x1 %+v", ref.X[1])
	}
	for _, c := range ref.Cells {
		if c.IX <= 1 && (c.Unavailable == "" || c.PExpected != nil) {
			t.Fatalf("must not invent odds pExpected %+v", c)
		}
	}
}

func TestV3ZeroPairValidUnavailable(t *testing.T) {
	rows := []Row{
		pairSlopeRow(0, 1, "up", okNum(1), missNum()),
		pairSlopeRow(1, 2, "up", missNum(), okNum(2)),
	}
	aMem := []StarRef{{Index: 0, DecisionAt: 1, Side: "up"}}
	bMem := []StarRef{{Index: 1, DecisionAt: 2, Side: "up"}}
	got := runPair(t, v3Def(InteractionOutcomeLiftProduct), rows, aMem, bMem)
	ref := got.Pairs[0].OutcomeLiftProduct
	if ref == nil || ref.Unavailable != "pair-valid unique n is 0" {
		t.Fatalf("%+v", ref)
	}
}

func TestV3WithoutOutcomeKeepsPairValid(t *testing.T) {
	table, a, b := pairValidFixture()
	got, err := RunStudy(v3Def(""), table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if got.Version != StudyResultVersionV3 {
		t.Fatal(got.Version)
	}
	if got.Pairs[0].PairValid == nil {
		t.Fatal("pairValid")
	}
	if got.Pairs[0].OutcomeLiftProduct != nil || got.Pairs[0].OutcomeOddsProduct != nil || got.Pairs[0].MembershipIndependence != nil {
		t.Fatal("unexpected interaction blocks")
	}
}

func TestV2RejectsOutcomeKinds(t *testing.T) {
	def := v2Def(InteractionOutcomeLiftProduct)
	if err := validateStudyDefinitionV2(def); err == nil {
		t.Fatal("v2 lift")
	}
	if _, err := ParseStudyDefinition([]byte(`{
		"version":"study-definition.v2",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope"}],
		"interactionBaselineKind":"outcome_odds_product"
	}`)); err == nil {
		t.Fatal("v2 odds")
	}
}

func TestParseV3FailClosed(t *testing.T) {
	ok := `{
		"version":"study-definition.v3",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope"}],
		"interactionBaselineKind":"outcome_lift_product"
	}`
	if _, err := ParseStudyDefinition([]byte(ok)); err != nil {
		t.Fatal(err)
	}
	if _, err := ParseStudyDefinition([]byte(`{
		"version":"study-definition.v3",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope"}],
		"interactionBaselineKind":"not_a_model"
	}`)); err == nil {
		t.Fatal("unknown kind")
	}
	if _, err := ParseStudyDefinition([]byte(`{
		"version":"study-definition.v3",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope"}],
		"findings":[]
	}`)); err == nil {
		t.Fatal("findings")
	}
}

func TestV3JSONDeterministic(t *testing.T) {
	rows, aMem, bMem := outcomeHandFixture()
	got := runPair(t, v3Def(InteractionOutcomeLiftProduct), rows, aMem, bMem)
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

func TestParseV3OddsKind(t *testing.T) {
	_, err := ParseStudyDefinition([]byte(`{
		"version":"study-definition.v3",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","H1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"H1.MidSlope"}],
		"interactionBaselineKind":"outcome_odds_product"
	}`))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(InteractionOutcomeOddsProduct, "odds") {
		t.Fatal("kind")
	}
}
