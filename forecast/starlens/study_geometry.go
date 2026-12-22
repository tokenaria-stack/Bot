package starlens

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"sort"
)

const (
	StudyDefinitionGeometryV1 = "study-definition.geometry.v1"
	StudyResultGeometryV1     = "study-result.geometry.v1"
	geometryObservationModel  = "across_stars_at_decision"
)

// GeometryV1Fields is the frozen 16-ID order (pair index identity).
var GeometryV1Fields = []string{
	"M15.ChanMid", "H1.ChanMid", "H4.ChanMid", "D1.ChanMid",
	"M15.MidSlope", "H1.MidSlope", "H4.MidSlope", "D1.MidSlope",
	"RSX", "H1RSX.Value", "H4RSX.Value", "D1RSX.Value",
	"RSXSlope", "H1RSX.Slope", "H4RSX.Slope", "D1RSX.Slope",
}

var geometryNeighborPairs = [][2]string{
	{"RSXSlope", "H1RSX.Slope"},
	{"H1RSX.Slope", "H4RSX.Slope"},
	{"H4RSX.Slope", "D1RSX.Slope"},
	{"M15.MidSlope", "H1.MidSlope"},
	{"H1.MidSlope", "H4.MidSlope"},
	{"H4.MidSlope", "D1.MidSlope"},
}

var geometrySameTfSlopePairs = [][2]string{
	{"M15.MidSlope", "RSXSlope"},
	{"H1.MidSlope", "H1RSX.Slope"},
	{"H4.MidSlope", "H4RSX.Slope"},
	{"D1.MidSlope", "D1RSX.Slope"},
}

var geometryFourTfOrange = []string{"M15.MidSlope", "H1.MidSlope", "H4.MidSlope", "D1.MidSlope"}
var geometryFourTfRSX = []string{"RSXSlope", "H1RSX.Slope", "H4RSX.Slope", "D1RSX.Slope"}

type geometryMeasurements struct {
	Pearson               bool `json:"pearson"`
	Spearman              bool `json:"spearman"`
	DirectionalAgreement  bool `json:"directionalAgreement"`
}

// GeometryDefinition is study-definition.geometry.v1.
type GeometryDefinition struct {
	Version     string               `json:"version"`
	ID          string               `json:"id,omitempty"`
	Name        string               `json:"name,omitempty"`
	Description string               `json:"description,omitempty"`
	ASnapshotID string               `json:"aSnapshotId"`
	BSnapshotID string               `json:"bSnapshotId"`
	Provenance  Provenance           `json:"provenance"`
	Split       string               `json:"split"`
	Fields      []string             `json:"fields"`
	Transforms  StudyTransforms      `json:"transforms"`
	Measurements geometryMeasurements `json:"measurements"`
}

type GeometryFieldCoverage struct {
	ID        string `json:"id"`
	Timeframe string `json:"timeframe"`
	Family    string `json:"family"`
	Kind      string `json:"kind"`
	NOk       int    `json:"nOk"`
	NMissing  int    `json:"nMissing"`
}

type GeometryPairResult struct {
	X                    string   `json:"x"`
	Y                    string   `json:"y"`
	FamilyPair           string   `json:"familyPair"`
	N                    int      `json:"n"`
	NMissing             int      `json:"nMissing"`
	Pearson              *float64 `json:"pearson"`
	Spearman             *float64 `json:"spearman"`
	UnavailablePearson   string   `json:"unavailablePearson,omitempty"`
	UnavailableSpearman  string   `json:"unavailableSpearman,omitempty"`
}

type GeometrySignCells struct {
	PP int `json:"++"`
	PM int `json:"+-"`
	P0 int `json:"+0"`
	MP int `json:"-+"`
	MM int `json:"--"`
	M0 int `json:"-0"`
	ZP int `json:"0+"`
	ZM int `json:"0-"`
	ZZ int `json:"00"`
}

type GeometrySignTable struct {
	X            string            `json:"x"`
	Y            string            `json:"y"`
	NBothOk      int               `json:"nBothOk"`
	NMissing     int               `json:"nMissing"`
	Cells        GeometrySignCells `json:"cells"`
	NAgree       int               `json:"nAgree"`
	NDisagree    int               `json:"nDisagree"`
	NEitherZero  int               `json:"nEitherZero"`
	AgreeShare   *float64          `json:"agreeShare"`
}

type GeometrySignCode struct {
	Code string `json:"code"`
	N    int    `json:"n"`
}

type GeometryFourTf struct {
	Family       string             `json:"family"`
	NAvailable   int                `json:"nAvailable"`
	NUnavailable int                `json:"nUnavailable"`
	Codes        []GeometrySignCode `json:"codes"`
}

type GeometryDirectional struct {
	Neighbor             []GeometrySignTable `json:"neighbor"`
	SameTfOrangeRsxSlope []GeometrySignTable `json:"sameTfOrangeRsxSlope"`
	FourTf               []GeometryFourTf    `json:"fourTf"`
}

type GeometryResult struct {
	Version              string                  `json:"version"`
	Name                 string                  `json:"name,omitempty"`
	DefinitionHash       string                  `json:"definitionHash"`
	Provenance           Provenance              `json:"provenance"`
	ASnapshotID          string                  `json:"aSnapshotId"`
	BSnapshotID          string                  `json:"bSnapshotId"`
	Split                string                  `json:"split"`
	NA                   int                     `json:"nA"`
	NB                   int                     `json:"nB"`
	NOverlap             int                     `json:"nOverlap"`
	NUnique              int                     `json:"nUnique"`
	NHoldoutDroppedA     int                     `json:"nHoldoutDroppedA"`
	NHoldoutDroppedB     int                     `json:"nHoldoutDroppedB"`
	Transforms           StudyTransforms         `json:"transforms"`
	ObservationModel     string                  `json:"observationModel"`
	Fields               []GeometryFieldCoverage `json:"fields"`
	Pairs                []GeometryPairResult    `json:"pairs"`
	Directional          GeometryDirectional     `json:"directional"`
	Warnings             []string                `json:"warnings"`
}

func IsGeometryDefinition(body []byte) bool {
	var head struct {
		Version string `json:"version"`
	}
	if err := json.Unmarshal(body, &head); err != nil {
		return false
	}
	return head.Version == StudyDefinitionGeometryV1
}

func GeometryDefinitionHash(body []byte) string {
	sum := sha256.Sum256(body)
	return hex.EncodeToString(sum[:])
}

func ParseGeometryDefinition(body []byte) (GeometryDefinition, error) {
	var head struct {
		Version string `json:"version"`
	}
	if err := json.Unmarshal(body, &head); err != nil {
		return GeometryDefinition{}, fmt.Errorf("definition: %w", err)
	}
	if head.Version != StudyDefinitionGeometryV1 {
		return GeometryDefinition{}, fmt.Errorf("starlens: study definition version %q", head.Version)
	}
	dec := json.NewDecoder(bytes.NewReader(body))
	dec.DisallowUnknownFields()
	var def GeometryDefinition
	if err := dec.Decode(&def); err != nil {
		return GeometryDefinition{}, fmt.Errorf("starlens: study definition: %w", err)
	}
	var extra json.RawMessage
	if err := dec.Decode(&extra); err != io.EOF {
		if err == nil {
			return GeometryDefinition{}, fmt.Errorf("starlens: study definition trailing content")
		}
		return GeometryDefinition{}, fmt.Errorf("starlens: study definition: %w", err)
	}
	if err := validateGeometryDefinition(def); err != nil {
		return GeometryDefinition{}, err
	}
	return def, nil
}

func validateGeometryDefinition(def GeometryDefinition) error {
	if def.Version != StudyDefinitionGeometryV1 {
		return fmt.Errorf("starlens: study definition version %q", def.Version)
	}
	if def.ASnapshotID == "" || def.BSnapshotID == "" || def.ASnapshotID == def.BSnapshotID {
		return fmt.Errorf("starlens: geometry snapshot ids")
	}
	if def.Split != StudySplitDiscovery {
		return fmt.Errorf("starlens: geometry split %q", def.Split)
	}
	if def.Transforms.SideAlign {
		return fmt.Errorf("starlens: geometry sideAlign")
	}
	if def.Transforms.WithinTfQuantile {
		return fmt.Errorf("starlens: geometry withinTfQuantile")
	}
	if !def.Measurements.Pearson || !def.Measurements.Spearman || !def.Measurements.DirectionalAgreement {
		return fmt.Errorf("starlens: geometry measurements")
	}
	if len(def.Fields) != len(GeometryV1Fields) {
		return fmt.Errorf("starlens: geometry fields")
	}
	for i, id := range GeometryV1Fields {
		if def.Fields[i] != id {
			return fmt.Errorf("starlens: geometry field %d %q", i, def.Fields[i])
		}
		if _, known := continuousIDs[id]; !known {
			return fmt.Errorf("starlens: study field %q", id)
		}
	}
	zero := Provenance{}
	if def.Provenance != zero && def.Provenance != certifiedStudyProvenance() {
		return fmt.Errorf("starlens: geometry provenance")
	}
	return nil
}

func geometryFamily(i int) string {
	if i < 8 {
		return "orange"
	}
	return "rsx"
}

func geometryFamilyPair(i, j int) string {
	a, b := geometryFamily(i), geometryFamily(j)
	if a == b {
		return a + "_" + b
	}
	return "orange_rsx"
}

func geometryTimeframe(id string) string {
	if tf := fieldTimeframe(id); tf != "" {
		return tf
	}
	return "15m"
}

func round8(v float64) float64 {
	if v == 0 || math.IsNaN(v) || math.IsInf(v, 0) {
		return v
	}
	abs := math.Abs(v)
	return math.Copysign(math.Floor(abs*1e8+0.5)/1e8, v)
}

func ptrRound8(v float64) *float64 {
	r := round8(v)
	return &r
}

// RunGeometryStudy computes study-result.geometry.v1. definitionHash is SHA-256 of the definition file bytes.
func RunGeometryStudy(def GeometryDefinition, definitionHash string, table []Row, a, b Population) (GeometryResult, error) {
	if err := validateGeometryDefinition(def); err != nil {
		return GeometryResult{}, err
	}
	if err := validateStudySnapshots(a, b); err != nil {
		return GeometryResult{}, err
	}
	need := make([]Clause, len(def.Fields))
	for i, id := range def.Fields {
		need[i] = Continuous(id, CmpGTE, 0)
	}
	if err := requireCoordinatesAttached(table, need); err != nil {
		return GeometryResult{}, err
	}
	aKept, dropA, err := discoveryMembers(table, a.Members)
	if err != nil {
		return GeometryResult{}, err
	}
	bKept, dropB, err := discoveryMembers(table, b.Members)
	if err != nil {
		return GeometryResult{}, err
	}
	if len(aKept) == 0 || len(bKept) == 0 {
		return GeometryResult{}, fmt.Errorf("starlens: empty discovery cohort")
	}
	ov := overlapCount(aKept, bKept)
	nUnique := uniqueDen(len(aKept), len(bKept), ov)

		byRef := make(map[StarRef]geometryStar, nUnique)
	add := func(members []StarRef) error {
		for _, m := range members {
			if _, seen := byRef[m]; seen {
				continue
			}
			row, err := rowAt(table, m)
			if err != nil {
				return err
			}
			sv := geometryStar{ok: make([]bool, 16), val: make([]float64, 16)}
			for i, id := range def.Fields {
				n, known := row.Number(id)
				if !known {
					return fmt.Errorf("starlens: study field %q", id)
				}
				if !n.OK || math.IsNaN(n.Value) || math.IsInf(n.Value, 0) {
					continue
				}
				sv.ok[i] = true
				sv.val[i] = n.Value
			}
			byRef[m] = sv
		}
		return nil
	}
	if err := add(aKept); err != nil {
		return GeometryResult{}, err
	}
	if err := add(bKept); err != nil {
		return GeometryResult{}, err
	}
	if len(byRef) != nUnique {
		return GeometryResult{}, fmt.Errorf("starlens: geometry unique n")
	}
	stars := make([]geometryStar, 0, nUnique)
	for _, sv := range byRef {
		stars = append(stars, sv)
	}

	cover := make([]GeometryFieldCoverage, 16)
	for i, id := range def.Fields {
		nOk := 0
		for _, s := range stars {
			if s.ok[i] {
				nOk++
			}
		}
		cover[i] = GeometryFieldCoverage{
			ID: id, Timeframe: geometryTimeframe(id), Family: geometryFamily(i),
			Kind: fieldKind(id), NOk: nOk, NMissing: nUnique - nOk,
		}
	}

	pairs := make([]GeometryPairResult, 0, 120)
	for i := 0; i < 16; i++ {
		for j := i + 1; j < 16; j++ {
			xs, ys := make([]float64, 0, nUnique), make([]float64, 0, nUnique)
			for _, s := range stars {
				if s.ok[i] && s.ok[j] {
					xs = append(xs, s.val[i])
					ys = append(ys, s.val[j])
				}
			}
			n := len(xs)
			pr := GeometryPairResult{
				X: def.Fields[i], Y: def.Fields[j], FamilyPair: geometryFamilyPair(i, j),
				N: n, NMissing: nUnique - n,
			}
			p, pWhy := pearson(xs, ys)
			if pWhy != "" {
				pr.UnavailablePearson = pWhy
			} else {
				pr.Pearson = ptrRound8(p)
			}
			sp, sWhy := spearman(xs, ys)
			if sWhy != "" {
				pr.UnavailableSpearman = sWhy
			} else {
				pr.Spearman = ptrRound8(sp)
			}
			pairs = append(pairs, pr)
		}
	}

	idx := make(map[string]int, 16)
	for i, id := range def.Fields {
		idx[id] = i
	}
	dir := GeometryDirectional{
		Neighbor:             make([]GeometrySignTable, 0, 6),
		SameTfOrangeRsxSlope: make([]GeometrySignTable, 0, 4),
	}
	for _, p := range geometryNeighborPairs {
		dir.Neighbor = append(dir.Neighbor, geometrySignTable(stars, idx, p[0], p[1], nUnique))
	}
	for _, p := range geometrySameTfSlopePairs {
		dir.SameTfOrangeRsxSlope = append(dir.SameTfOrangeRsxSlope, geometrySignTable(stars, idx, p[0], p[1], nUnique))
	}
	dir.FourTf = []GeometryFourTf{
		geometryFourTfTable(stars, idx, "orange", geometryFourTfOrange, nUnique),
		geometryFourTfTable(stars, idx, "rsx", geometryFourTfRSX, nUnique),
	}

	warn := []string{}
	if dropA > 0 || dropB > 0 {
		warn = append(warn, "holdoutDropped")
	}
	if ov > 0 {
		warn = append(warn, "overlap")
	}

	return GeometryResult{
		Version:          StudyResultGeometryV1,
		Name:             def.Name,
		DefinitionHash:   definitionHash,
		Provenance:       a.Provenance,
		ASnapshotID:      a.ID,
		BSnapshotID:      b.ID,
		Split:            StudySplitDiscovery,
		NA:               len(aKept),
		NB:               len(bKept),
		NOverlap:         ov,
		NUnique:          nUnique,
		NHoldoutDroppedA: dropA,
		NHoldoutDroppedB: dropB,
		Transforms:       StudyTransforms{SideAlign: false},
		ObservationModel: geometryObservationModel,
		Fields:           cover,
		Pairs:            pairs,
		Directional:      dir,
		Warnings:         warn,
	}, nil
}

type geometryStar struct {
	ok  []bool
	val []float64
}

func slopeSign(ok bool, v float64) (byte, bool) {
	if !ok {
		return 0, false
	}
	switch {
	case v > 0:
		return '+', true
	case v < 0:
		return '-', true
	default:
		return '0', true
	}
}

func geometrySignTable(stars []geometryStar, idx map[string]int, xID, yID string, nUnique int) GeometrySignTable {
	xi, yi := idx[xID], idx[yID]
	var cells GeometrySignCells
	nBoth := 0
	for _, s := range stars {
		sx, xOK := slopeSign(s.ok[xi], s.val[xi])
		sy, yOK := slopeSign(s.ok[yi], s.val[yi])
		if !xOK || !yOK {
			continue
		}
		nBoth++
		switch sx {
		case '+':
			switch sy {
			case '+':
				cells.PP++
			case '-':
				cells.PM++
			default:
				cells.P0++
			}
		case '-':
			switch sy {
			case '+':
				cells.MP++
			case '-':
				cells.MM++
			default:
				cells.M0++
			}
		default:
			switch sy {
			case '+':
				cells.ZP++
			case '-':
				cells.ZM++
			default:
				cells.ZZ++
			}
		}
	}
	agree := cells.PP + cells.MM
	disagree := cells.PM + cells.MP
	eitherZero := cells.P0 + cells.M0 + cells.ZP + cells.ZM + cells.ZZ
	out := GeometrySignTable{
		X: xID, Y: yID, NBothOk: nBoth, NMissing: nUnique - nBoth,
		Cells: cells, NAgree: agree, NDisagree: disagree, NEitherZero: eitherZero,
	}
	den := agree + disagree
	if den == 0 {
		out.AgreeShare = nil
	} else {
		out.AgreeShare = ptrRound8(float64(agree) / float64(den))
	}
	return out
}

func geometryFourTfTable(stars []geometryStar, idx map[string]int, family string, ids []string, nUnique int) GeometryFourTf {
	ii := make([]int, 4)
	for k, id := range ids {
		ii[k] = idx[id]
	}
	counts := map[string]int{}
	nAvail := 0
	for _, s := range stars {
		var code [4]byte
		ok := true
		for k := 0; k < 4; k++ {
			ch, good := slopeSign(s.ok[ii[k]], s.val[ii[k]])
			if !good {
				ok = false
				break
			}
			code[k] = ch
		}
		if !ok {
			continue
		}
		nAvail++
		counts[string(code[:])]++
	}
	keys := make([]string, 0, len(counts))
	for c, n := range counts {
		if n > 0 {
			keys = append(keys, c)
		}
	}
	sort.Strings(keys)
	codes := make([]GeometrySignCode, 0, len(keys))
	for _, c := range keys {
		codes = append(codes, GeometrySignCode{Code: c, N: counts[c]})
	}
	return GeometryFourTf{Family: family, NAvailable: nAvail, NUnavailable: nUnique - nAvail, Codes: codes}
}

func pearson(x, y []float64) (float64, string) {
	n := len(x)
	if n < 3 {
		return 0, "n_lt_3"
	}
	meanX, meanY := 0.0, 0.0
	for i := 0; i < n; i++ {
		meanX += x[i]
		meanY += y[i]
	}
	meanX /= float64(n)
	meanY /= float64(n)
	var ssx, ssy, scp float64
	for i := 0; i < n; i++ {
		dx := x[i] - meanX
		dy := y[i] - meanY
		ssx += dx * dx
		ssy += dy * dy
		scp += dx * dy
	}
	if ssx == 0 && ssy == 0 {
		return 0, "zero_variance_both"
	}
	if ssx == 0 {
		return 0, "zero_variance_x"
	}
	if ssy == 0 {
		return 0, "zero_variance_y"
	}
	return scp / math.Sqrt(ssx*ssy), ""
}

func midranks(v []float64) []float64 {
	n := len(v)
	idx := make([]int, n)
	for i := range idx {
		idx[i] = i
	}
	sort.Slice(idx, func(i, j int) bool {
		if v[idx[i]] == v[idx[j]] {
			return idx[i] < idx[j]
		}
		return v[idx[i]] < v[idx[j]]
	})
	ranks := make([]float64, n)
	for i := 0; i < n; {
		j := i + 1
		for j < n && v[idx[j]] == v[idx[i]] {
			j++
		}
		// ranks 1..n, midrank of positions i..j-1 (0-based) is average of (i+1)..j
		mid := 0.5 * float64((i+1)+j)
		for k := i; k < j; k++ {
			ranks[idx[k]] = mid
		}
		i = j
	}
	return ranks
}

func spearman(x, y []float64) (float64, string) {
	if len(x) < 3 {
		return 0, "n_lt_3"
	}
	return pearson(midranks(x), midranks(y))
}
