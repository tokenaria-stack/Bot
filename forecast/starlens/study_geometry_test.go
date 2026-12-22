package starlens

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"math"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"trading_bot/market"
)

func geometryDefJSON(t *testing.T) []byte {
	t.Helper()
	body, err := json.Marshal(map[string]any{
		"version":      StudyDefinitionGeometryV1,
		"name":         "discovery-orange-rsx-geometry",
		"aSnapshotId":  "snap-a",
		"bSnapshotId":  "snap-b",
		"split":        "discovery",
		"fields":       GeometryV1Fields,
		"transforms":   map[string]bool{"sideAlign": false},
		"measurements": map[string]bool{"pearson": true, "spearman": true, "directionalAgreement": true},
	})
	if err != nil {
		t.Fatal(err)
	}
	return body
}

func geomPops(aMem, bMem []StarRef) (Population, Population) {
	return recipePop("snap-a", expectedRecipeA(), aMem), recipePop("snap-b", expectedRecipeB(), bMem)
}

func geomRow(index int, at int64, side string, fill func(map[string]Observed)) Row {
	row := Row{Index: index, DecisionAt: at, Side: side, coords: map[string]Observed{}}
	for _, id := range GeometryV1Fields {
		row.coords[id] = Observed{Value: float64(index + 1), OK: true}
	}
	if fill != nil {
		fill(row.coords)
	}
	return row
}

func TestParseGeometryRejectsAliasAndSideAlign(t *testing.T) {
	if _, err := ParseGeometryDefinition([]byte(`{"version":"study-definition.geometry.v1","aSnapshotId":"a","bSnapshotId":"b","split":"discovery","fields":["RSX.Value"],"transforms":{"sideAlign":false},"measurements":{"pearson":true,"spearman":true,"directionalAgreement":true}}`)); err == nil {
		t.Fatal("alias")
	}
	body := geometryDefJSON(t)
	var m map[string]any
	if err := json.Unmarshal(body, &m); err != nil {
		t.Fatal(err)
	}
	m["transforms"] = map[string]bool{"sideAlign": true}
	bad, _ := json.Marshal(m)
	if _, err := ParseGeometryDefinition(bad); err == nil {
		t.Fatal("sideAlign")
	}
	m["transforms"] = map[string]bool{"sideAlign": false, "withinTfQuantile": true}
	bad, _ = json.Marshal(m)
	if _, err := ParseGeometryDefinition(bad); err == nil {
		t.Fatal("quantile")
	}
}

func TestParseStudyDefinitionRejectsGeometry(t *testing.T) {
	if _, err := ParseStudyDefinition(geometryDefJSON(t)); err == nil {
		t.Fatal("v0–v4 must reject geometry.v1")
	}
}

func TestGeometryPairCountAndOrder(t *testing.T) {
	if n := 16 * 15 / 2; n != 120 {
		t.Fatal(n)
	}
	wall := int64(market.DiscoveryHoldoutAt)
	table := studyTable([]Row{
		geomRow(0, 1, "up", nil),
		geomRow(1, 2, "down", nil),
	})
	a, b := geomPops([]StarRef{{0, 1, "up"}}, []StarRef{{1, 2, "down"}})
	def, err := ParseGeometryDefinition(geometryDefJSON(t))
	if err != nil {
		t.Fatal(err)
	}
	res, err := RunGeometryStudy(def, "abc", table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if len(res.Pairs) != 120 {
		t.Fatalf("pairs %d", len(res.Pairs))
	}
	k := 0
	for i := 0; i < 16; i++ {
		for j := i + 1; j < 16; j++ {
			if res.Pairs[k].X != GeometryV1Fields[i] || res.Pairs[k].Y != GeometryV1Fields[j] {
				t.Fatalf("order %d %s %s", k, res.Pairs[k].X, res.Pairs[k].Y)
			}
			k++
		}
	}
	_ = wall
}

func TestGeometryUniqueOverlapAndHoldout(t *testing.T) {
	wall := int64(market.DiscoveryHoldoutAt)
	table := studyTable([]Row{
		geomRow(0, 1, "up", nil),
		geomRow(1, 2, "down", nil),
		geomRow(2, wall, "up", nil),
	})
	shared := StarRef{0, 1, "up"}
	a, b := geomPops(
		[]StarRef{shared, {2, wall, "up"}},
		[]StarRef{shared, {1, 2, "down"}},
	)
	def, err := ParseGeometryDefinition(geometryDefJSON(t))
	if err != nil {
		t.Fatal(err)
	}
	res, err := RunGeometryStudy(def, "h", table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if res.NA != 1 || res.NB != 2 || res.NOverlap != 1 || res.NUnique != 2 {
		t.Fatalf("nA=%d nB=%d ov=%d u=%d", res.NA, res.NB, res.NOverlap, res.NUnique)
	}
	if res.NHoldoutDroppedA != 1 || res.NHoldoutDroppedB != 0 {
		t.Fatalf("drops %d %d", res.NHoldoutDroppedA, res.NHoldoutDroppedB)
	}
}

func TestGeometryPairwiseMissingAndZero(t *testing.T) {
	table := studyTable([]Row{
		geomRow(0, 1, "up", func(c map[string]Observed) {
			c["H1.ChanMid"] = Observed{}
			c["H4.ChanMid"] = Observed{Value: 0, OK: true}
		}),
		geomRow(1, 2, "down", func(c map[string]Observed) {
			c["H4.ChanMid"] = Observed{Value: 0, OK: true}
		}),
		geomRow(2, 3, "up", func(c map[string]Observed) {
			c["H4.ChanMid"] = Observed{Value: 1, OK: true}
		}),
	})
	a, b := geomPops([]StarRef{{0, 1, "up"}, {2, 3, "up"}}, []StarRef{{1, 2, "down"}})
	def, err := ParseGeometryDefinition(geometryDefJSON(t))
	if err != nil {
		t.Fatal(err)
	}
	res, err := RunGeometryStudy(def, "h", table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	var midH1, midH4 GeometryPairResult
	for _, p := range res.Pairs {
		if p.X == "M15.ChanMid" && p.Y == "H1.ChanMid" {
			midH1 = p
		}
		if p.X == "M15.ChanMid" && p.Y == "H4.ChanMid" {
			midH4 = p
		}
	}
	if midH1.N != 2 || midH1.NMissing != 1 {
		t.Fatalf("H1 pairwise %+v unique %d", midH1, res.NUnique)
	}
	if midH4.N != 3 {
		t.Fatalf("zero must count n=%d", midH4.N)
	}
}

func TestPearsonLinearAndOrthogonal(t *testing.T) {
	r, why := pearson([]float64{1, 2, 3, 4}, []float64{2, 4, 6, 8})
	if why != "" || math.Abs(r-1) > 1e-12 {
		t.Fatalf("r=%v %s", r, why)
	}
	r, why = pearson([]float64{1, 2, 3, 4}, []float64{-2, -4, -6, -8})
	if why != "" || math.Abs(r+1) > 1e-12 {
		t.Fatalf("neg r=%v", r)
	}
	r, why = pearson([]float64{1, 1, 1, 2}, []float64{1, 2, 3, 2.5})
	if why != "" {
		t.Fatal(why)
	}
	r, why = pearson([]float64{0, 1, 0, -1}, []float64{1, 0, -1, 0})
	if why != "" || math.Abs(r) > 1e-12 {
		t.Fatalf("orth %v", r)
	}
}

func TestSpearmanMonotoneAndTies(t *testing.T) {
	x := []float64{-2, -1, 0, 1, 2}
	y := make([]float64, len(x))
	for i, v := range x {
		y[i] = v * v * v
	}
	sp, why := spearman(x, y)
	if why != "" || math.Abs(sp-1) > 1e-12 {
		t.Fatalf("spearman %v %s", sp, why)
	}
	p, _ := pearson(x, y)
	if p >= 1-1e-9 {
		t.Fatalf("pearson should be <1 got %v", p)
	}
	ranks := midranks([]float64{1, 1, 2})
	if ranks[0] != 1.5 || ranks[1] != 1.5 || ranks[2] != 3 {
		t.Fatalf("midranks %v", ranks)
	}
}

func TestPearsonUndefined(t *testing.T) {
	if _, w := pearson([]float64{1, 1}, []float64{2, 3}); w != "n_lt_3" {
		t.Fatal(w)
	}
	if _, w := pearson([]float64{1, 1, 1}, []float64{1, 2, 3}); w != "zero_variance_x" {
		t.Fatal(w)
	}
	if _, w := pearson([]float64{1, 2, 3}, []float64{9, 9, 9}); w != "zero_variance_y" {
		t.Fatal(w)
	}
	if _, w := pearson([]float64{2, 2, 2}, []float64{2, 2, 2}); w != "zero_variance_both" {
		t.Fatal(w)
	}
}

func TestGeometrySignsZeroVsMissing(t *testing.T) {
	table := studyTable([]Row{
		geomRow(0, 1, "up", func(c map[string]Observed) {
			c["RSXSlope"] = Observed{Value: 1, OK: true}
			c["H1RSX.Slope"] = Observed{Value: 0, OK: true}
		}),
		geomRow(1, 2, "down", func(c map[string]Observed) {
			c["RSXSlope"] = Observed{Value: -1, OK: true}
			c["H1RSX.Slope"] = Observed{}
		}),
		geomRow(2, 3, "up", func(c map[string]Observed) {
			c["RSXSlope"] = Observed{Value: 1, OK: true}
			c["H1RSX.Slope"] = Observed{Value: 1, OK: true}
		}),
	})
	a, b := geomPops([]StarRef{{0, 1, "up"}, {2, 3, "up"}}, []StarRef{{1, 2, "down"}})
	def, err := ParseGeometryDefinition(geometryDefJSON(t))
	if err != nil {
		t.Fatal(err)
	}
	res, err := RunGeometryStudy(def, "h", table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	nb := res.Directional.Neighbor[0]
	if nb.X != "RSXSlope" || nb.Y != "H1RSX.Slope" {
		t.Fatalf("%s %s", nb.X, nb.Y)
	}
	if nb.NBothOk != 2 || nb.NMissing != 1 {
		t.Fatalf("both=%d miss=%d", nb.NBothOk, nb.NMissing)
	}
	if nb.Cells.P0 != 1 || nb.Cells.PP != 1 {
		t.Fatalf("cells %+v", nb.Cells)
	}
}

func TestGeometryFourTfLexAndZeros(t *testing.T) {
	table := studyTable([]Row{
		geomRow(0, 1, "up", func(c map[string]Observed) {
			c["M15.MidSlope"] = Observed{Value: 1, OK: true}
			c["H1.MidSlope"] = Observed{Value: -1, OK: true}
			c["H4.MidSlope"] = Observed{Value: 1, OK: true}
			c["D1.MidSlope"] = Observed{Value: -1, OK: true}
		}),
		geomRow(1, 2, "down", func(c map[string]Observed) {
			c["M15.MidSlope"] = Observed{Value: 0, OK: true}
			c["H1.MidSlope"] = Observed{Value: 0, OK: true}
			c["H4.MidSlope"] = Observed{Value: 0, OK: true}
			c["D1.MidSlope"] = Observed{Value: 0, OK: true}
		}),
		geomRow(2, 3, "up", func(c map[string]Observed) {
			c["D1.MidSlope"] = Observed{}
		}),
	})
	a, b := geomPops([]StarRef{{0, 1, "up"}, {2, 3, "up"}}, []StarRef{{1, 2, "down"}})
	def, err := ParseGeometryDefinition(geometryDefJSON(t))
	if err != nil {
		t.Fatal(err)
	}
	res, err := RunGeometryStudy(def, "h", table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	ft := res.Directional.FourTf[0]
	if ft.Family != "orange" || ft.NAvailable != 2 || ft.NUnavailable != 1 {
		t.Fatalf("%+v", ft)
	}
	if len(ft.Codes) != 2 || ft.Codes[0].Code != "+-+-" || ft.Codes[1].Code != "0000" {
		t.Fatalf("codes %+v", ft.Codes)
	}
}

func TestGeometryHashIsFileBytes(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "def.json")
	body := append(geometryDefJSON(t), ' ')
	if err := os.WriteFile(path, body, 0o644); err != nil {
		t.Fatal(err)
	}
	read, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256(read)
	got := GeometryDefinitionHash(read)
	if got != hex.EncodeToString(sum[:]) {
		t.Fatal(got)
	}
	def, err := ParseGeometryDefinition(read)
	if err != nil {
		t.Fatal(err)
	}
	marshaled, err := json.Marshal(def)
	if err != nil {
		t.Fatal(err)
	}
	if GeometryDefinitionHash(marshaled) == got {
		t.Fatal("marshaled struct must not be the hash input")
	}
	edited := append([]byte{}, read...)
	edited[len(edited)-1] = '!'
	if GeometryDefinitionHash(edited) == got {
		t.Fatal("one-byte edit")
	}
}

func TestGeometryProvenanceFailClosed(t *testing.T) {
	table := studyTable([]Row{geomRow(0, 1, "up", nil), geomRow(1, 2, "down", nil)})
	a, b := geomPops([]StarRef{{0, 1, "up"}}, []StarRef{{1, 2, "down"}})
	b.Provenance.MatrixDigest = "nope"
	def, err := ParseGeometryDefinition(geometryDefJSON(t))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := RunGeometryStudy(def, "h", table, a, b); err == nil {
		t.Fatal("provenance")
	}
}

func TestGeometrySerializationNoNaN(t *testing.T) {
	table := studyTable([]Row{
		geomRow(0, 1, "up", nil),
		geomRow(1, 2, "down", nil),
		geomRow(2, 3, "up", nil),
	})
	a, b := geomPops([]StarRef{{0, 1, "up"}, {2, 3, "up"}}, []StarRef{{1, 2, "down"}})
	def, err := ParseGeometryDefinition(geometryDefJSON(t))
	if err != nil {
		t.Fatal(err)
	}
	res, err := RunGeometryStudy(def, "deadbeef", table, a, b)
	if err != nil {
		t.Fatal(err)
	}
	raw, err := json.Marshal(res)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(raw), "NaN") || strings.Contains(string(raw), "Inf") {
		t.Fatal(string(raw))
	}
	raw2, err := json.Marshal(res)
	if err != nil {
		t.Fatal(err)
	}
	if string(raw) != string(raw2) {
		t.Fatal("nondeterministic")
	}
	if res.DefinitionHash != "deadbeef" || res.ObservationModel != geometryObservationModel {
		t.Fatal(res.DefinitionHash)
	}
	if len(res.Directional.Neighbor) != 6 || len(res.Directional.SameTfOrangeRsxSlope) != 4 || len(res.Directional.FourTf) != 2 {
		t.Fatal("directional shape")
	}
}
