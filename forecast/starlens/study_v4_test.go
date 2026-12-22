package starlens

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestParseV3RejectsParentKey(t *testing.T) {
	body := []byte(`{
		"version":"study-definition.v3",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","D1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"D1.MidSlope"}],
		"parent":{"resultPath":"x","resultHash":"y"}
	}`)
	if _, err := ParseStudyDefinition(body); err == nil {
		t.Fatal("v3 parent")
	}
}

func TestParseV4RequiresParent(t *testing.T) {
	if _, err := ParseStudyDefinition([]byte(`{
		"version":"study-definition.v4",
		"aSnapshotId":"a","bSnapshotId":"b",
		"fields":["M15.MidSlope","D1.MidSlope"],
		"pairs":[{"x":"M15.MidSlope","y":"D1.MidSlope"}]
	}`)); err == nil {
		t.Fatal("missing parent")
	}
}

func TestV4SyntheticParentReplayAndPattern(t *testing.T) {
	table, aPop, bPop := v4Fixture()
	parentDef := StudyDefinition{
		Version:     StudyDefinitionVersionV3,
		ASnapshotID: "a",
		BSnapshotID: "b",
		Split:       StudySplitDiscovery,
		Fields:      []string{"M15.MidSlope", "D1.MidSlope"},
		Pairs:       []StudyPair{{X: "M15.MidSlope", Y: "D1.MidSlope"}},
		Transforms:  StudyTransforms{SideAlign: true},
		Analysis: StudyAnalysis{
			QuantileCount: 4, MinBinN: 1,
			MaxUnivariateCandidates: 12, MaxPairCandidates: 6,
			Uncertainty: StudyUncertaintyWilson,
		},
		InteractionBaselineKind: InteractionOutcomeLiftProduct,
	}
	parentRes, err := RunStudy(parentDef, table, aPop, bPop)
	if err != nil {
		t.Fatal(err)
	}
	var cells []StudyParentCell
	nA, nB := 0, 0
	for _, p := range parentRes.Pairs {
		if p.XField != "M15.MidSlope" || p.YField != "D1.MidSlope" {
			continue
		}
		for _, c := range p.Cells {
			if c.N == 0 {
				continue
			}
			cells = append(cells, StudyParentCell{IX: c.IX, IY: c.IY})
			nA += c.NA
			nB += c.NB
		}
	}
	if nA == 0 || nB == 0 {
		t.Fatalf("parent empty A=%d B=%d", nA, nB)
	}
	dir := t.TempDir()
	defPath := filepath.Join(dir, "parent-def.json")
	resPath := filepath.Join(dir, "parent-res.json")
	defBody, _ := json.Marshal(parentDef)
	resBody, _ := json.Marshal(parentRes)
	if err := os.WriteFile(defPath, defBody, 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(resPath, resBody, 0o644); err != nil {
		t.Fatal(err)
	}
	v4 := StudyDefinition{
		Version:     StudyDefinitionVersionV4,
		ASnapshotID: "a",
		BSnapshotID: "b",
		Split:       StudySplitDiscovery,
		Fields:      []string{"M15.MidSlope", "H1.MidSlope", "RSXSlope"},
		Pairs:       []StudyPair{{X: "M15.MidSlope", Y: "H1.MidSlope"}},
		Transforms:  StudyTransforms{SideAlign: false},
		Analysis: StudyAnalysis{
			QuantileCount: 4, MinBinN: 1,
			MaxUnivariateCandidates: 12, MaxPairCandidates: 6,
			Uncertainty: StudyUncertaintyWilson,
		},
		Parent: &StudyParentSpec{
			ResultPath: resPath, ResultHash: fileSHA256(resBody),
			DefinitionPath: defPath, DefinitionFileHash: fileSHA256(defBody),
			DefinitionHash: parentRes.DefinitionHash,
			Pair:           StudyPair{X: "M15.MidSlope", Y: "D1.MidSlope"},
			Cells:          cells,
			Pool:           StudyParentPoolPairValidUnique,
			QuantilePool:   StudyQuantilePoolParentMembers,
		},
		Patterns: []StudyPattern{{
			ID: "rsxSlopeSign2", Kind: StudyPatternKindSignTuple, Transform: StudyPatternTransformRaw,
			Fields: []string{"M15.MidSlope", "H1.MidSlope"},
		}},
	}
	got, err := RunStudy(v4, table, aPop, bPop)
	if err != nil {
		t.Fatal(err)
	}
	if got.Version != StudyResultVersionV4 || got.CohortA.N != nA || got.CohortB.N != nB {
		t.Fatalf("cohort %+v want %d+%d", got.CohortA, nA, nB)
	}
	if got.ParentSourceCohortA != 10 || got.ParentSourceCohortB != 10 {
		t.Fatalf("source %d %d", got.ParentSourceCohortA, got.ParentSourceCohortB)
	}
	if len(got.ParentMembership) != nA+nB {
		t.Fatalf("membership %d", len(got.ParentMembership))
	}
	warnJoin := strings.Join(got.Warnings, ",")
	if !strings.Contains(warnJoin, "conditionalOnParent") || !strings.Contains(warnJoin, "notHigherOrderCertified") {
		t.Fatal(got.Warnings)
	}
	if len(got.Patterns) != 1 {
		t.Fatal(got.Patterns)
	}
	body1, _ := json.Marshal(got)
	got2, err := RunStudy(v4, table, aPop, bPop)
	if err != nil {
		t.Fatal(err)
	}
	body2, _ := json.Marshal(got2)
	if string(body1) != string(body2) {
		t.Fatal("not deterministic")
	}

	bad := v4
	p := *v4.Parent
	p.ResultHash = strings.Repeat("0", 64)
	bad.Parent = &p
	if _, err := RunStudy(bad, table, aPop, bPop); err == nil {
		t.Fatal("hash")
	}
	bad = v4
	p = *v4.Parent
	p.Cells = append(append([]StudyParentCell{}, cells...), StudyParentCell{IX: 99, IY: 0})
	bad.Parent = &p
	if _, err := RunStudy(bad, table, aPop, bPop); err == nil {
		t.Fatal("cell range")
	}
}

func TestV4PatternZeroDistinctFromMissing(t *testing.T) {
	table := studyTable([]Row{
		v4Row(0, 1, "up", 0, 1, 0, true),
		v4Row(1, 2, "down", 2, 2, 0, true),
		v4Row(2, 3, "up", 3, -1, 0, false),
		v4Row(3, 4, "down", 4, -2, 0, true),
	})
	a := recipePop("a", expectedRecipeA(), []StarRef{v4Ref(0), v4Ref(2)})
	b := recipePop("b", expectedRecipeB(), []StarRef{v4Ref(1), v4Ref(3)})
	parentDef := StudyDefinition{
		Version: StudyDefinitionVersionV3, ASnapshotID: "a", BSnapshotID: "b",
		Split: StudySplitDiscovery,
		Fields: []string{"M15.MidSlope", "D1.MidSlope"},
		Pairs:  []StudyPair{{X: "M15.MidSlope", Y: "D1.MidSlope"}},
		Transforms: StudyTransforms{SideAlign: true},
		Analysis: StudyAnalysis{QuantileCount: 4, MinBinN: 1, MaxUnivariateCandidates: 4, MaxPairCandidates: 4, Uncertainty: StudyUncertaintyWilson},
		InteractionBaselineKind: InteractionOutcomeLiftProduct,
	}
	parentRes, err := RunStudy(parentDef, table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	defBody, _ := json.Marshal(parentDef)
	resBody, _ := json.Marshal(parentRes)
	defPath := filepath.Join(dir, "d.json")
	resPath := filepath.Join(dir, "r.json")
	os.WriteFile(defPath, defBody, 0o644)
	os.WriteFile(resPath, resBody, 0o644)
	cells := []StudyParentCell{}
	for _, p := range parentRes.Pairs {
		for _, c := range p.Cells {
			if c.N > 0 {
				cells = append(cells, StudyParentCell{IX: c.IX, IY: c.IY})
			}
		}
	}
	v4 := StudyDefinition{
		Version: StudyDefinitionVersionV4, ASnapshotID: "a", BSnapshotID: "b",
		Split: StudySplitDiscovery,
		Fields: []string{"M15.MidSlope", "H1.MidSlope"},
		Pairs:  []StudyPair{{X: "M15.MidSlope", Y: "H1.MidSlope"}},
		Analysis: StudyAnalysis{QuantileCount: 4, MinBinN: 1, MaxUnivariateCandidates: 4, MaxPairCandidates: 4, Uncertainty: StudyUncertaintyWilson},
		Parent: &StudyParentSpec{
			ResultPath: resPath, ResultHash: fileSHA256(resBody),
			DefinitionPath: defPath, DefinitionFileHash: fileSHA256(defBody),
			DefinitionHash: parentRes.DefinitionHash,
			Pair: StudyPair{X: "M15.MidSlope", Y: "D1.MidSlope"},
			Cells: cells, Pool: StudyParentPoolPairValidUnique, QuantilePool: StudyQuantilePoolParentMembers,
		},
		Patterns: []StudyPattern{{
			ID: "s", Kind: StudyPatternKindSignTuple, Transform: StudyPatternTransformRaw,
			Fields: []string{"M15.MidSlope", "H1.MidSlope"},
		}},
	}
	got, err := RunStudy(v4, table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	pat := got.Patterns[0]
	sawZero := false
	for _, c := range pat.Codes {
		if strings.Contains(c.Code, "0") {
			sawZero = true
		}
		if c.Code == "" {
			t.Fatal("empty code")
		}
	}
	if !sawZero {
		t.Fatal("expected exact-zero glyph")
	}
	if pat.NMissingA+pat.NMissingB == 0 {
		t.Fatal("expected missing slope")
	}
	if pat.Unavailable.N == 0 {
		t.Fatal("unavailable")
	}
}

func TestV4FrozenOrangeResidual429(t *testing.T) {
	aPath := filepath.Join("..", "..", "research", "starstop", "populations", "065186c7ebdcd72e1c256613d8cc06cf9b79fe28fb474b80dde7a5d501d9a803.json")
	if _, err := os.Stat(aPath); err != nil {
		t.Skip("populations not in tree")
	}
	outPath, err := FindOutcomeFile()
	if err != nil {
		t.Fatal(err)
	}
	digest, rows, err := ReadOutcomeFile(outPath)
	if err != nil {
		t.Fatal(err)
	}
	if digest != OutcomeDigest {
		t.Fatal(digest)
	}
	if err := AttachFrozenCoordinates(rows); err != nil {
		t.Fatal(err)
	}
	a, err := LoadPopulation(aPath)
	if err != nil {
		t.Fatal(err)
	}
	b, err := LoadPopulation(filepath.Join("..", "..", "research", "starstop", "populations", "408b8888eeeed11a6c5d08fa1e203b4d4f0fbc06a7234ec0ca6841e108c2249a.json"))
	if err != nil {
		t.Fatal(err)
	}
	resRel := "research/starstop/studies/orange-midline-v3-outcome-lift-product-result.json"
	defRel := "research/starstop/studies/orange-midline-v3-outcome-lift-product-def.json"
	resBody, err := readRepoFile(resRel)
	if err != nil {
		t.Fatal(err)
	}
	defBody, err := readRepoFile(defRel)
	if err != nil {
		t.Fatal(err)
	}
	var parentRes StudyResult
	if err := json.Unmarshal(resBody, &parentRes); err != nil {
		t.Fatal(err)
	}
	v4 := StudyDefinition{
		Version:     StudyDefinitionVersionV4,
		ASnapshotID: a.ID,
		BSnapshotID: b.ID,
		Provenance:  a.Provenance,
		Split:       StudySplitDiscovery,
		Fields:      []string{"RSX", "RSXSlope", "H1RSX.Value", "H1RSX.Slope", "H4RSX.Value", "H4RSX.Slope", "D1RSX.Value", "D1RSX.Slope"},
		Pairs:       []StudyPair{{X: "H1RSX.Value", Y: "H4RSX.Value"}},
		Analysis: StudyAnalysis{
			QuantileCount: 5, MinBinN: 50,
			MaxUnivariateCandidates: 12, MaxPairCandidates: 6,
			Uncertainty: StudyUncertaintyWilson,
		},
		Parent: &StudyParentSpec{
			ResultPath: resRel, ResultHash: fileSHA256(resBody),
			DefinitionPath: defRel, DefinitionFileHash: fileSHA256(defBody),
			DefinitionHash: parentRes.DefinitionHash,
			Pair:           StudyPair{X: "M15.MidSlope", Y: "D1.MidSlope"},
			Cells:          []StudyParentCell{{IX: 3, IY: 1}, {IX: 4, IY: 1}},
			Pool:           StudyParentPoolPairValidUnique,
			QuantilePool:   StudyQuantilePoolParentMembers,
		},
		Patterns: []StudyPattern{{
			ID: "rsxSlopeSign4", Kind: StudyPatternKindSignTuple, Transform: StudyPatternTransformRaw,
			Fields: []string{"RSXSlope", "H1RSX.Slope", "H4RSX.Slope", "D1RSX.Slope"},
		}},
	}
	got, err := RunStudy(v4, rows, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if got.CohortA.N != 209 || got.CohortB.N != 220 {
		t.Fatalf("cohort %d %d", got.CohortA.N, got.CohortB.N)
	}
	if len(got.ParentMembership) != 429 {
		t.Fatalf("membership %d", len(got.ParentMembership))
	}
	if got.ParentCells[0].N != 209 || got.ParentCells[1].N != 220 {
		t.Fatalf("cells %+v", got.ParentCells)
	}
	if got.ParentSourceCohortA != 2719 || got.ParentSourceCohortB != 2616 {
		t.Fatalf("source %d %d", got.ParentSourceCohortA, got.ParentSourceCohortB)
	}
	for _, f := range got.Fields {
		if f.CollapsedEdges < 0 {
			t.Fatal(f.FieldID)
		}
	}
}

func v4Fixture() ([]Row, Population, Population) {
	var rows []Row
	var aMem, bMem []StarRef
	for i := 0; i < 20; i++ {
		side := "up"
		if i%2 == 1 {
			side = "down"
		}
		at := int64(i + 1)
		rsx := float64(i - 10)
		rows = append(rows, v4Row(i, at, side, float64(i), float64(i%5), rsx, true))
		if i < 10 {
			aMem = append(aMem, StarRef{Index: i, DecisionAt: at, Side: side})
		} else {
			bMem = append(bMem, StarRef{Index: i, DecisionAt: at, Side: side})
		}
	}
	return studyTable(rows), recipePop("a", expectedRecipeA(), aMem), recipePop("b", expectedRecipeB(), bMem)
}

func v4Row(index int, at int64, side string, m15, d1, rsx float64, h1OK bool) Row {
	row := Row{Index: index, DecisionAt: at, Side: side, coords: map[string]Observed{}}
	row.coords["M15.MidSlope"] = okNum(m15)
	row.coords["D1.MidSlope"] = okNum(d1)
	row.coords["H1.MidSlope"] = okNum(m15 + 1)
	if !h1OK {
		row.coords["H1.MidSlope"] = missNum()
	}
	row.coords["RSXSlope"] = okNum(rsx)
	row.coords["H1RSX.Slope"] = okNum(rsx)
	row.coords["H4RSX.Slope"] = okNum(rsx)
	row.coords["D1RSX.Slope"] = okNum(rsx)
	return row
}

func v4Ref(i int) StarRef {
	side := "down"
	if i%2 == 0 {
		side = "up"
	}
	return StarRef{Index: i, DecisionAt: int64(i + 1), Side: side}
}
