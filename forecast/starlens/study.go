package starlens

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math"
	"sort"

	"trading_bot/market"
)

type extracted struct {
	ok      bool
	aligned float64
}

type memberObs struct {
	ref  StarRef
	side string
	vals map[string]extracted
}

// RunStudy computes study-result.v0. It does not Evaluate or rewrite Members.
func RunStudy(def StudyDefinition, table []Row, a, b Population) (StudyResult, error) {
	def = applyStudyDefaults(def)
	switch def.Version {
	case StudyDefinitionVersion:
		if err := validateStudyDefinition(def); err != nil {
			return StudyResult{}, err
		}
	case StudyDefinitionVersionV1:
		if err := validateStudyDefinitionV1(def); err != nil {
			return StudyResult{}, err
		}
	case StudyDefinitionVersionV2:
		if err := validateStudyDefinitionV2(def); err != nil {
			return StudyResult{}, err
		}
	case StudyDefinitionVersionV3:
		if err := validateStudyDefinitionV3(def); err != nil {
			return StudyResult{}, err
		}
	case StudyDefinitionVersionV4:
		if err := validateStudyDefinitionV4(def); err != nil {
			return StudyResult{}, err
		}
	default:
		return StudyResult{}, fmt.Errorf("starlens: study definition version %q", def.Version)
	}
	if err := validateStudySnapshots(a, b); err != nil {
		return StudyResult{}, err
	}
	need := make([]Clause, len(def.Fields))
	for i, id := range def.Fields {
		need[i] = Continuous(id, CmpGTE, 0)
	}
	if err := requireCoordinatesAttached(table, need); err != nil {
		return StudyResult{}, err
	}

	aKept, dropA, err := discoveryMembers(table, a.Members)
	if err != nil {
		return StudyResult{}, err
	}
	bKept, dropB, err := discoveryMembers(table, b.Members)
	if err != nil {
		return StudyResult{}, err
	}
	if len(aKept) == 0 || len(bKept) == 0 {
		return StudyResult{}, fmt.Errorf("starlens: empty discovery cohort")
	}

	sourceA, sourceB := len(aKept), len(bKept)
	var parentReplay *parentReplayResult
	if def.Version == StudyDefinitionVersionV4 {
		pr, err := replayParentMembership(table, aKept, bKept, a, b, def)
		if err != nil {
			return StudyResult{}, err
		}
		parentReplay = &pr
		aKept = pr.membersA
		bKept = pr.membersB
		if len(aKept) == 0 || len(bKept) == 0 {
			return StudyResult{}, fmt.Errorf("starlens: empty parent cohort")
		}
	}

	overlap := overlapCount(aKept, bKept)
	unionN := len(aKept) + len(bKept) - overlap
	p0Cohort := 0.0
	if unionN > 0 {
		p0Cohort = float64(len(aKept)) / float64(unionN)
	}

	obsA, err := extractMembers(table, aKept, def)
	if err != nil {
		return StudyResult{}, err
	}
	obsB, err := extractMembers(table, bKept, def)
	if err != nil {
		return StudyResult{}, err
	}

	warn := []string{}
	if overlap > 0 {
		warn = append(warn, "overlap")
	}
	if dropA > 0 || dropB > 0 {
		warn = append(warn, "holdoutDropped")
	}

	fieldIdx := map[string]int{}
	fields := make([]StudyFieldResult, 0, len(def.Fields))
	plans := make([]quantilePlan, len(def.Fields))
	for i, id := range def.Fields {
		fr, plan, w := analyzeField(id, obsA, obsB, def, p0Cohort, len(aKept), len(bKept))
		fields = append(fields, fr)
		plans[i] = plan
		fieldIdx[id] = i
		warn = append(warn, w...)
	}

	pairValid := def.Version == StudyDefinitionVersionV1 || def.Version == StudyDefinitionVersionV2 ||
		def.Version == StudyDefinitionVersionV3 || def.Version == StudyDefinitionVersionV4
	wantIndep := (def.Version == StudyDefinitionVersionV2 || def.Version == StudyDefinitionVersionV3 || def.Version == StudyDefinitionVersionV4) &&
		def.InteractionBaselineKind == InteractionMembershipIndependence
	pairs := make([]StudyPairResult, 0, len(def.Pairs))
	for _, pr := range def.Pairs {
		ix := fieldIdx[pr.X]
		iy := fieldIdx[pr.Y]
		pairs = append(pairs, analyzePair(pr, obsA, obsB, plans[ix], plans[iy], fields[ix], fields[iy], def, len(aKept), len(bKept), overlap, pairValid, wantIndep))
		if pairs[len(pairs)-1].Omit {
			warn = append(warn, "no_valid_pair_bins:"+pr.X+","+pr.Y)
		}
	}

	cands := rankCandidates(fields, pairs, def, len(aKept), len(bKept))
	var patternResults []StudyPatternResult
	if parentReplay != nil {
		for _, pat := range def.Patterns {
			pr, err := analyzeSignTuple(pat, table, parentReplay, def)
			if err != nil {
				return StudyResult{}, err
			}
			patternResults = append(patternResults, pr)
		}
		warn = append(warn, "conditionalOnParent", "notHigherOrderCertified")
		if def.InteractionBaselineKind != "" {
			warn = append(warn, "interactionIsNestedNotCertifiedKWay")
		}
	}
	hash, err := hashStudyDefinition(def)
	if err != nil {
		return StudyResult{}, err
	}
	resVer := StudyResultVersion
	switch def.Version {
	case StudyDefinitionVersionV1:
		resVer = StudyResultVersionV1
	case StudyDefinitionVersionV2:
		resVer = StudyResultVersionV2
	case StudyDefinitionVersionV3:
		resVer = StudyResultVersionV3
	case StudyDefinitionVersionV4:
		resVer = StudyResultVersionV4
	}
	out := StudyResult{
		Version:           resVer,
		QuantileMethod:    StudyQuantileMethod,
		Assignment:        StudyAssignment,
		DefinitionVersion: def.Version,
		DefinitionHash:    hash,
		ASnapshotID:       a.ID,
		BSnapshotID:       b.ID,
		Provenance:        a.Provenance,
		Split:             StudySplitDiscovery,
		HoldoutAt:         market.DiscoveryHoldoutAt,
		HoldoutDroppedA:   dropA,
		HoldoutDroppedB:   dropB,
		Overlap:           overlap,
		CohortA:           StudyCohort{N: len(aKept)},
		CohortB:           StudyCohort{N: len(bKept)},
		P0Cohort:          p0Cohort,
		Fields:            fields,
		Pairs:             pairs,
		Candidates:        cands,
		Warnings:          warn,
	}
	if parentReplay != nil {
		echo := *def.Parent
		out.Parent = &echo
		out.ParentMembership = parentReplay.membership
		out.ParentCells = parentReplay.cellStats
		out.ParentSourceCohortA = sourceA
		out.ParentSourceCohortB = sourceB
		out.Patterns = patternResults
	}
	return out, nil
}

func applyStudyDefaults(def StudyDefinition) StudyDefinition {
	if def.Split == "" {
		def.Split = StudySplitDiscovery
	}
	if def.Analysis.QuantileCount == 0 {
		def.Analysis.QuantileCount = defaultQuantileCount
	}
	if def.Analysis.MinBinN == 0 {
		def.Analysis.MinBinN = defaultMinBinN
	}
	if def.Analysis.MaxUnivariateCandidates == 0 {
		def.Analysis.MaxUnivariateCandidates = defaultMaxUniCand
	}
	if def.Analysis.MaxPairCandidates == 0 {
		def.Analysis.MaxPairCandidates = defaultMaxPairCand
	}
	if def.Analysis.Uncertainty == "" {
		def.Analysis.Uncertainty = StudyUncertaintyWilson
	}
	return def
}

func discoveryMembers(table []Row, members []StarRef) (kept []StarRef, dropped int, err error) {
	kept = make([]StarRef, 0, len(members))
	for _, m := range members {
		row, err := rowAt(table, m)
		if err != nil {
			return nil, 0, err
		}
		if row.DecisionAt < market.DiscoveryHoldoutAt {
			kept = append(kept, m)
			continue
		}
		dropped++
	}
	return kept, dropped, nil
}

func overlapCount(a, b []StarRef) int {
	inB := make(map[StarRef]struct{}, len(b))
	for _, m := range b {
		inB[m] = struct{}{}
	}
	n := 0
	for _, m := range a {
		if _, ok := inB[m]; ok {
			n++
		}
	}
	return n
}

func extractMembers(table []Row, members []StarRef, def StudyDefinition) ([]memberObs, error) {
	out := make([]memberObs, 0, len(members))
	for _, m := range members {
		row, err := rowAt(table, m)
		if err != nil {
			return nil, err
		}
		mo := memberObs{ref: m, side: row.Side, vals: make(map[string]extracted, len(def.Fields))}
		sign, signOK := sideSign(row.Side)
		for _, id := range def.Fields {
			n, known := row.Number(id)
			if !known {
				return nil, fmt.Errorf("starlens: study field %q", id)
			}
			if !n.OK || math.IsNaN(n.Value) || math.IsInf(n.Value, 0) {
				mo.vals[id] = extracted{}
				continue
			}
			v := n.Value
			kind := fieldKind(id)
			if def.Transforms.SideAlign && (kind == "slope" || kind == "accel") {
				if !signOK {
					mo.vals[id] = extracted{}
					continue
				}
				v = sign * v
			}
			mo.vals[id] = extracted{ok: true, aligned: v}
		}
		out = append(out, mo)
	}
	return out, nil
}

func sideSign(side string) (float64, bool) {
	switch side {
	case "up":
		return 1, true
	case "down":
		return -1, true
	default:
		return 0, false
	}
}

func analyzeField(id string, obsA, obsB []memberObs, def StudyDefinition, p0Cohort float64, nA, nB int) (StudyFieldResult, quantilePlan, []string) {
	kind := fieldKind(id)
	fr := StudyFieldResult{
		FieldID:       id,
		Timeframe:     fieldTimeframe(id),
		Kind:          kind,
		QuantileCount: def.Analysis.QuantileCount,
		BinMap:        make([]int, def.Analysis.QuantileCount),
	}
	var warn []string
	count := func(obs []memberObs, ok *int, miss *int) {
		for _, m := range obs {
			ex := m.vals[id]
			if !ex.ok {
				*miss++
				continue
			}
			*ok++
			if kind == "slope" || kind == "accel" {
				switch {
				case ex.aligned > 0:
					fr.WithN++
				case ex.aligned < 0:
					fr.AgainstN++
				default:
					fr.FlatN++
				}
			}
		}
	}
	count(obsA, &fr.NOkA, &fr.NMissingA)
	count(obsB, &fr.NOkB, &fr.NMissingB)
	if kind == "slope" || kind == "accel" {
		fr.SignDenominator = "membership nOkA+nOkB"
	}
	pooled := uniquePooled(obsA, obsB, id)
	fr.Summary = summarize(pooled)
	plan := buildQuantilePlan(pooled, def.Analysis.QuantileCount)
	fr.EffectiveBins = plan.EffectiveBins
	fr.BinMap = plan.BinMap
	fr.Edges = plan.Edges
	fr.CollapsedEdges = plan.CollapsedEdges
	fr.OmitBins = plan.Omit
	if plan.Omit {
		warn = append(warn, "no_valid_bins:"+id)
		return fr, plan, warn
	}
	if plan.CollapsedEdges > 0 {
		warn = append(warn, "collapsedEdges:"+id)
	}
	setsA := make([]map[StarRef]struct{}, plan.EffectiveBins)
	setsB := make([]map[StarRef]struct{}, plan.EffectiveBins)
	for i := 0; i < plan.EffectiveBins; i++ {
		setsA[i] = map[StarRef]struct{}{}
		setsB[i] = map[StarRef]struct{}{}
	}
	tally := func(obs []memberObs, into []map[StarRef]struct{}) {
		for _, m := range obs {
			ex := m.vals[id]
			if !ex.ok {
				continue
			}
			into[assignEffectiveBin(ex.aligned, plan.Edges)][m.ref] = struct{}{}
		}
	}
	tally(obsA, setsA)
	tally(obsB, setsB)
	fr.Bins = make([]StudyBin, plan.EffectiveBins)
	for i := 0; i < plan.EffectiveBins; i++ {
		lo, hi, ol, oh := binBounds(plan.Edges, i)
		na, nb := len(setsA[i]), len(setsB[i])
		ov := setOverlap(setsA[i], setsB[i])
		n := uniqueDen(na, nb, ov)
		bin := StudyBin{
			I: i, Lo: lo, Hi: hi, OpenLow: ol, OpenHigh: oh,
			NA: na, NB: nb, N: n,
			P0: p0Cohort,
			ShareDenA: "nOkA", ShareDenB: "nOkB", PDen: "unique A∪B in bin",
		}
		if fr.NOkA > 0 {
			bin.ShareA = float64(na) / float64(fr.NOkA)
		}
		if fr.NOkB > 0 {
			bin.ShareB = float64(nb) / float64(fr.NOkB)
		}
		p, loW, hiW, wok := wilson95(na, n)
		bin.P, bin.PLo, bin.PHi, bin.WilsonOK = p, loW, hiW, wok
		if p0Cohort > 0 && wok {
			bin.Lift = p / p0Cohort
		}
		fr.Bins[i] = bin
		_ = nA
		_ = nB
	}
	return fr, plan, warn
}

func uniquePooled(obsA, obsB []memberObs, id string) []float64 {
	seen := make(map[StarRef]float64)
	add := func(obs []memberObs) {
		for _, m := range obs {
			ex := m.vals[id]
			if !ex.ok {
				continue
			}
			seen[m.ref] = ex.aligned
		}
	}
	add(obsA)
	add(obsB)
	out := make([]float64, 0, len(seen))
	for _, v := range seen {
		out = append(out, v)
	}
	return out
}

func pairValidRefs(obs []memberObs, pr StudyPair) map[StarRef]struct{} {
	s := make(map[StarRef]struct{})
	for _, m := range obs {
		if m.vals[pr.X].ok && m.vals[pr.Y].ok {
			s[m.ref] = struct{}{}
		}
	}
	return s
}

func setOverlap(a, b map[StarRef]struct{}) int {
	n := 0
	for r := range a {
		if _, ok := b[r]; ok {
			n++
		}
	}
	return n
}

func uniqueDen(nA, nB, overlap int) int {
	n := nA + nB - overlap
	if n < 0 {
		return 0
	}
	return n
}

func summarize(xs []float64) StudySummary {
	var s StudySummary
	if len(xs) == 0 {
		return s
	}
	sorted := append([]float64(nil), xs...)
	sort.Float64s(sorted)
	s.N = len(sorted)
	s.Min = sorted[0]
	s.Max = sorted[len(sorted)-1]
	s.P25 = discoveryRank(sorted, 0.25)
	s.Median = discoveryRank(sorted, 0.50)
	s.P75 = discoveryRank(sorted, 0.75)
	return s
}

func analyzePair(pr StudyPair, obsA, obsB []memberObs, px, py quantilePlan, fx, fy StudyFieldResult, def StudyDefinition, nCohortA, nCohortB, cohortOverlap int, attachPairValid, attachIndependence bool) StudyPairResult {
	out := StudyPairResult{
		XField: pr.X, YField: pr.Y,
		XEffectiveBins: px.EffectiveBins, YEffectiveBins: py.EffectiveBins,
	}
	countPair := func(obs []memberObs, both *int, miss *int) {
		for _, m := range obs {
			ex := m.vals[pr.X]
			ey := m.vals[pr.Y]
			if ex.ok && ey.ok {
				*both++
				continue
			}
			*miss++
		}
	}
	countPair(obsA, &out.NBothOkA, &out.NPairMissingA)
	countPair(obsB, &out.NBothOkB, &out.NPairMissingB)
	pairA := pairValidRefs(obsA, pr)
	pairB := pairValidRefs(obsB, pr)
	ov := setOverlap(pairA, pairB)
	den := uniqueDen(out.NBothOkA, out.NBothOkB, ov)
	if den > 0 {
		out.P0Pair = float64(out.NBothOkA) / float64(den)
	}
	if px.Omit || py.Omit || den == 0 {
		out.Omit = true
		if attachPairValid {
			out.PairValid = pairValidDens(out, ov)
		}
		if attachIndependence {
			out.MembershipIndependence = buildMembershipIndependence(out.PairValid, nil)
		}
		attachOutcomeReferences(&out, def, cohortOverlap)
		return out
	}
	cellsA := make([][]map[StarRef]struct{}, px.EffectiveBins)
	cellsB := make([][]map[StarRef]struct{}, px.EffectiveBins)
	for i := 0; i < px.EffectiveBins; i++ {
		cellsA[i] = make([]map[StarRef]struct{}, py.EffectiveBins)
		cellsB[i] = make([]map[StarRef]struct{}, py.EffectiveBins)
		for j := 0; j < py.EffectiveBins; j++ {
			cellsA[i][j] = map[StarRef]struct{}{}
			cellsB[i][j] = map[StarRef]struct{}{}
		}
	}
	tally := func(obs []memberObs, into [][]map[StarRef]struct{}) {
		for _, m := range obs {
			ex := m.vals[pr.X]
			ey := m.vals[pr.Y]
			if !ex.ok || !ey.ok {
				continue
			}
			ix := assignEffectiveBin(ex.aligned, px.Edges)
			iy := assignEffectiveBin(ey.aligned, py.Edges)
			into[ix][iy][m.ref] = struct{}{}
		}
	}
	tally(obsA, cellsA)
	tally(obsB, cellsB)
	out.Cells = make([]StudyPairCell, 0, px.EffectiveBins*py.EffectiveBins)
	for ix := 0; ix < px.EffectiveBins; ix++ {
		for iy := 0; iy < py.EffectiveBins; iy++ {
			na, nb := len(cellsA[ix][iy]), len(cellsB[ix][iy])
			ovCell := setOverlap(cellsA[ix][iy], cellsB[ix][iy])
			n := uniqueDen(na, nb, ovCell)
			cell := StudyPairCell{
				IX: ix, IY: iy, NA: na, NB: nb, N: n,
				P0: out.P0Pair, PDen: "unique A∪B in cell",
			}
			p, lo, hi, wok := wilson95(na, n)
			cell.P, cell.PLo, cell.PHi, cell.WilsonOK = p, lo, hi, wok
			if out.P0Pair > 0 && wok {
				cell.Lift = p / out.P0Pair
			}
			out.Cells = append(out.Cells, cell)
		}
	}
	if attachPairValid {
		out.PairValid = buildPairValidPool(out, ov, cellsA, cellsB, px.EffectiveBins, py.EffectiveBins)
	}
	if attachIndependence {
		out.MembershipIndependence = buildMembershipIndependence(out.PairValid, out.Cells)
	}
	attachOutcomeReferences(&out, def, cohortOverlap)
	_ = fx
	_ = fy
	_ = def
	_ = nCohortA
	_ = nCohortB
	return out
}

const (
	pairValidNADen = "membership both X and Y OK in A"
	pairValidNBDen = "membership both X and Y OK in B"
	pairValidNDen  = "unique A∪B both X and Y OK"
	pairValidP0Den = "nA / unique pair-valid A∪B"
	pairValidBinP  = "unique A∪B pair-valid in bin"
	pairValidBinA  = "membership pair-valid A in bin"
	pairValidBinB  = "membership pair-valid B in bin"
	pairValidBinN  = "unique A∪B pair-valid in bin"
)

func pairValidDens(out StudyPairResult, overlap int) *StudyPairValidPool {
	return &StudyPairValidPool{
		NA: out.NBothOkA, NB: out.NBothOkB,
		N: uniqueDen(out.NBothOkA, out.NBothOkB, overlap), NOverlap: overlap,
		NADen: pairValidNADen, NBDen: pairValidNBDen, NDen: pairValidNDen,
		P0: out.P0Pair, P0Den: pairValidP0Den,
	}
}

func buildPairValidPool(out StudyPairResult, overlap int, cellsA, cellsB [][]map[StarRef]struct{}, nx, ny int) *StudyPairValidPool {
	pool := pairValidDens(out, overlap)
	pool.XBins = make([]StudyPairValidBin, nx)
	pool.YBins = make([]StudyPairValidBin, ny)
	for ix := 0; ix < nx; ix++ {
		a, b := map[StarRef]struct{}{}, map[StarRef]struct{}{}
		for iy := 0; iy < ny; iy++ {
			mergeRefs(a, cellsA[ix][iy])
			mergeRefs(b, cellsB[ix][iy])
		}
		pool.XBins[ix] = pairValidBin(ix, a, b, out.P0Pair)
	}
	for iy := 0; iy < ny; iy++ {
		a, b := map[StarRef]struct{}{}, map[StarRef]struct{}{}
		for ix := 0; ix < nx; ix++ {
			mergeRefs(a, cellsA[ix][iy])
			mergeRefs(b, cellsB[ix][iy])
		}
		pool.YBins[iy] = pairValidBin(iy, a, b, out.P0Pair)
	}
	return pool
}

func mergeRefs(dst, src map[StarRef]struct{}) {
	for r := range src {
		dst[r] = struct{}{}
	}
}

func pairValidBin(i int, a, b map[StarRef]struct{}, p0 float64) StudyPairValidBin {
	na, nb := len(a), len(b)
	ov := setOverlap(a, b)
	n := uniqueDen(na, nb, ov)
	bin := StudyPairValidBin{
		I: i, NA: na, NB: nb, N: n, P0: p0,
		PDen: pairValidBinP, NADen: pairValidBinA, NBDen: pairValidBinB, NDen: pairValidBinN,
	}
	p, lo, hi, wok := wilson95(na, n)
	bin.P, bin.PLo, bin.PHi, bin.WilsonOK = p, lo, hi, wok
	if p0 > 0 && wok {
		bin.Lift = p / p0
	}
	return bin
}

const (
	occupancyNXDen       = "unique pair-valid Stars in X bin"
	occupancyNYDen       = "unique pair-valid Stars in Y bin"
	occupancyObservedDen = "unique A∪B pair-valid in cell"
	occupancyExpectedDen = "nX unique × nY unique / N unique pair-valid"
)

func buildMembershipIndependence(pool *StudyPairValidPool, cells []StudyPairCell) *StudyMembershipIndependence {
	out := &StudyMembershipIndependence{
		Kind:        InteractionMembershipIndependence,
		NDen:        pairValidNDen,
		NXDen:       occupancyNXDen,
		NYDen:       occupancyNYDen,
		ObservedDen: occupancyObservedDen,
		ExpectedDen: occupancyExpectedDen,
	}
	if pool == nil {
		out.Unavailable = "pair-valid pool missing"
		return out
	}
	out.N = pool.N
	out.NX = make([]int, len(pool.XBins))
	out.NY = make([]int, len(pool.YBins))
	for i, b := range pool.XBins {
		out.NX[i] = b.N
	}
	for i, b := range pool.YBins {
		out.NY[i] = b.N
	}
	if pool.N == 0 {
		out.Unavailable = "pair-valid unique n is 0"
		return out
	}
	out.Cells = make([]StudyOccupancyCell, 0, len(cells))
	for _, c := range cells {
		nxi, nyj := 0, 0
		if c.IX >= 0 && c.IX < len(out.NX) {
			nxi = out.NX[c.IX]
		}
		if c.IY >= 0 && c.IY < len(out.NY) {
			nyj = out.NY[c.IY]
		}
		exp := float64(nxi) * float64(nyj) / float64(pool.N)
		cell := StudyOccupancyCell{
			IX: c.IX, IY: c.IY,
			NObserved:  c.N,
			NExpected:  exp,
			Difference: float64(c.N) - exp,
		}
		if exp == 0 {
			cell.RatioUnavailable = "expected occupancy is 0"
		} else {
			r := float64(c.N) / exp
			cell.Ratio = &r
		}
		out.Cells = append(out.Cells, cell)
	}
	return out
}

const (
	outcomeP0Den       = "nA / unique pair-valid A∪B"
	outcomePDen        = "unique A∪B pair-valid in bin"
	outcomeLiftDen     = "p / p0Pair on pair-valid unique pool"
	outcomeCellPDen    = "unique A∪B pair-valid in cell"
	outcomeLiftExpDen  = "p0 × liftX × liftY on pair-valid unique pool"
	outcomeOddsExpDen  = "O0 × LR_X × LR_Y / (1 + O0 × LR_X × LR_Y) on pair-valid unique pool"
	outcomeOverlapReason = "A/B overlap; outcome classes are not mutually exclusive"
)

func attachOutcomeReferences(out *StudyPairResult, def StudyDefinition, cohortOverlap int) {
	if def.Version != StudyDefinitionVersionV3 && def.Version != StudyDefinitionVersionV4 {
		return
	}
	switch def.InteractionBaselineKind {
	case InteractionOutcomeLiftProduct:
		out.OutcomeLiftProduct = buildOutcomeLiftProduct(out, cohortOverlap)
	case InteractionOutcomeOddsProduct:
		out.OutcomeOddsProduct = buildOutcomeOddsProduct(out, cohortOverlap)
	}
}

func outcomeRefBase(kind string, out *StudyPairResult, cohortOverlap int) *StudyOutcomeReference {
	ref := &StudyOutcomeReference{
		Kind:          kind,
		CohortOverlap: cohortOverlap,
		NDen:          pairValidNDen,
		P0Den:         outcomeP0Den,
	}
	if out.PairValid != nil {
		ref.N = out.PairValid.N
		ref.PairOverlap = out.PairValid.NOverlap
		ref.P0 = out.PairValid.P0
	} else {
		ref.PairOverlap = 0
		ref.P0 = out.P0Pair
	}
	return ref
}

func buildOutcomeLiftProduct(out *StudyPairResult, cohortOverlap int) *StudyOutcomeReference {
	ref := outcomeRefBase(InteractionOutcomeLiftProduct, out, cohortOverlap)
	if cohortOverlap > 0 || ref.PairOverlap > 0 {
		ref.Unavailable = outcomeOverlapReason
		return ref
	}
	if out.PairValid == nil || out.PairValid.N == 0 {
		ref.Unavailable = "pair-valid unique n is 0"
		return ref
	}
	if ref.P0 <= 0 {
		ref.Unavailable = "pair-valid p0 is 0"
		return ref
	}
	ref.X = outcomeMarginals(out.PairValid.XBins, ref.P0, false)
	ref.Y = outcomeMarginals(out.PairValid.YBins, ref.P0, false)
	ref.Cells = make([]StudyOutcomeRefCell, 0, len(out.Cells))
	for _, c := range out.Cells {
		cell := StudyOutcomeRefCell{
			IX: c.IX, IY: c.IY, NA: c.NA, N: c.N,
			PObserved: c.P, WilsonOK: c.WilsonOK, PObservedDen: outcomeCellPDen,
		}
		xm, ym := marginalAt(ref.X, c.IX), marginalAt(ref.Y, c.IY)
		if xm == nil || ym == nil {
			cell.Unavailable = "missing pair-valid marginal"
			ref.Cells = append(ref.Cells, cell)
			continue
		}
		if xm.Unavailable != "" || ym.Unavailable != "" {
			cell.Unavailable = "pair-valid marginal unavailable"
			ref.Cells = append(ref.Cells, cell)
			continue
		}
		exp := ref.P0 * xm.Lift * ym.Lift
		diff := c.P - exp
		cell.PExpected = &exp
		cell.Difference = &diff
		cell.PExpectedDen = outcomeLiftExpDen
		ref.Cells = append(ref.Cells, cell)
	}
	return ref
}

func buildOutcomeOddsProduct(out *StudyPairResult, cohortOverlap int) *StudyOutcomeReference {
	ref := outcomeRefBase(InteractionOutcomeOddsProduct, out, cohortOverlap)
	if cohortOverlap > 0 || ref.PairOverlap > 0 {
		ref.Unavailable = outcomeOverlapReason
		return ref
	}
	if out.PairValid == nil || out.PairValid.N == 0 {
		ref.Unavailable = "pair-valid unique n is 0"
		return ref
	}
	if ref.P0 <= 0 || ref.P0 >= 1 {
		ref.Unavailable = "pair-valid p0 is 0 or 1"
		return ref
	}
	o0 := ref.P0 / (1 - ref.P0)
	ref.O0 = &o0
	ref.X = outcomeMarginals(out.PairValid.XBins, ref.P0, true)
	ref.Y = outcomeMarginals(out.PairValid.YBins, ref.P0, true)
	ref.Cells = make([]StudyOutcomeRefCell, 0, len(out.Cells))
	for _, c := range out.Cells {
		cell := StudyOutcomeRefCell{
			IX: c.IX, IY: c.IY, NA: c.NA, N: c.N,
			PObserved: c.P, WilsonOK: c.WilsonOK, PObservedDen: outcomeCellPDen,
		}
		xm, ym := marginalAt(ref.X, c.IX), marginalAt(ref.Y, c.IY)
		if xm == nil || ym == nil {
			cell.Unavailable = "missing pair-valid marginal"
			ref.Cells = append(ref.Cells, cell)
			continue
		}
		if xm.Unavailable != "" || ym.Unavailable != "" || xm.LR == nil || ym.LR == nil {
			cell.Unavailable = "pair-valid odds ratio unavailable"
			ref.Cells = append(ref.Cells, cell)
			continue
		}
		oExp := o0 * (*xm.LR) * (*ym.LR)
		exp := oExp / (1 + oExp)
		diff := c.P - exp
		cell.PExpected = &exp
		cell.Difference = &diff
		cell.PExpectedDen = outcomeOddsExpDen
		ref.Cells = append(ref.Cells, cell)
	}
	return ref
}

func outcomeMarginals(bins []StudyPairValidBin, p0 float64, odds bool) []StudyOutcomeMarginal {
	out := make([]StudyOutcomeMarginal, len(bins))
	for i, b := range bins {
		m := StudyOutcomeMarginal{
			I: b.I, NA: b.NA, N: b.N, P: b.P, WilsonOK: b.WilsonOK, PDen: outcomePDen,
		}
		if b.N == 0 || !b.WilsonOK {
			m.Unavailable = "pair-valid bin unique n is 0"
			out[i] = m
			continue
		}
		if p0 > 0 {
			m.Lift = b.P / p0
			m.LiftDen = outcomeLiftDen
		}
		if odds {
			if b.P <= 0 || b.P >= 1 {
				m.Unavailable = "pair-valid rate is 0 or 1"
				out[i] = m
				continue
			}
			od := b.P / (1 - b.P)
			o0 := p0 / (1 - p0)
			lr := od / o0
			m.Odds = &od
			m.LR = &lr
		}
		out[i] = m
	}
	return out
}

func marginalAt(ms []StudyOutcomeMarginal, i int) *StudyOutcomeMarginal {
	if i < 0 || i >= len(ms) {
		return nil
	}
	return &ms[i]
}

func rankCandidates(fields []StudyFieldResult, pairs []StudyPairResult, def StudyDefinition, nCohortA, nCohortB int) []StudyCandidate {
	minN := def.Analysis.MinBinN
	var uni []StudyCandidate
	for _, f := range fields {
		if f.OmitBins {
			continue
		}
		for _, b := range f.Bins {
			n := b.N
			if n < minN || !b.WilsonOK {
				continue
			}
			uni = append(uni, StudyCandidate{
				Kind: "univariate", Field: f.FieldID, EffectiveBin: b.I,
				NA: b.NA, NB: b.NB, N: b.N,
				ARetained: retained(b.NA, nCohortA), BRetained: retained(b.NB, nCohortB),
				ARetainedDen: "cohortA.n", BRetainedDen: "cohortB.n",
				P: b.P, P0: b.P0, Lift: b.Lift, PLo: b.PLo, PHi: b.PHi, PDen: b.PDen,
			})
		}
	}
	sortCandidates(uni)
	if len(uni) > def.Analysis.MaxUnivariateCandidates {
		uni = uni[:def.Analysis.MaxUnivariateCandidates]
	}
	var pairC []StudyCandidate
	for _, p := range pairs {
		if p.Omit {
			continue
		}
		for _, c := range p.Cells {
			if c.N < minN || !c.WilsonOK {
				continue
			}
			pairC = append(pairC, StudyCandidate{
				Kind: "pair_cell", XField: p.XField, YField: p.YField,
				IX: c.IX, IY: c.IY, NA: c.NA, NB: c.NB, N: c.N,
				ARetained: retained(c.NA, nCohortA), BRetained: retained(c.NB, nCohortB),
				ARetainedDen: "cohortA.n", BRetainedDen: "cohortB.n",
				P: c.P, P0: c.P0, Lift: c.Lift, PLo: c.PLo, PHi: c.PHi, PDen: c.PDen,
			})
		}
	}
	sortCandidates(pairC)
	if len(pairC) > def.Analysis.MaxPairCandidates {
		pairC = pairC[:def.Analysis.MaxPairCandidates]
	}
	return append(uni, pairC...)
}

func retained(n, den int) float64 {
	if den <= 0 {
		return 0
	}
	return float64(n) / float64(den)
}

func sortCandidates(c []StudyCandidate) {
	sort.SliceStable(c, func(i, j int) bool {
		if c[i].Lift != c[j].Lift {
			return c[i].Lift > c[j].Lift
		}
		if c[i].NA != c[j].NA {
			return c[i].NA > c[j].NA
		}
		if c[i].Field != c[j].Field {
			return c[i].Field < c[j].Field
		}
		if c[i].XField != c[j].XField {
			return c[i].XField < c[j].XField
		}
		if c[i].YField != c[j].YField {
			return c[i].YField < c[j].YField
		}
		if c[i].EffectiveBin != c[j].EffectiveBin {
			return c[i].EffectiveBin < c[j].EffectiveBin
		}
		if c[i].IX != c[j].IX {
			return c[i].IX < c[j].IX
		}
		return c[i].IY < c[j].IY
	})
}

type studyHashDTO struct {
	Version     string      `json:"version"`
	ASnapshotID string      `json:"aSnapshotId"`
	BSnapshotID string      `json:"bSnapshotId"`
	Split       string      `json:"split"`
	Fields      []string    `json:"fields"`
	Pairs       []StudyPair `json:"pairs"`
	SideAlign   bool        `json:"sideAlign"`
	Quantile    int         `json:"quantileCount"`
	MinBinN     int         `json:"minBinN"`
	MaxUni      int         `json:"maxUnivariateCandidates"`
	MaxPair     int         `json:"maxPairCandidates"`
	Uncertainty             string `json:"uncertainty"`
	InteractionBaselineKind string `json:"interactionBaselineKind,omitempty"`
	ParentResultHash        string             `json:"parentResultHash,omitempty"`
	ParentPair              *StudyPair         `json:"parentPair,omitempty"`
	ParentCells             []StudyParentCell  `json:"parentCells,omitempty"`
	Patterns                []StudyPattern     `json:"patterns,omitempty"`
}

func hashStudyDefinition(def StudyDefinition) (string, error) {
	fields := append([]string(nil), def.Fields...)
	sort.Strings(fields)
	pairs := append([]StudyPair(nil), def.Pairs...)
	sort.Slice(pairs, func(i, j int) bool {
		if pairs[i].X != pairs[j].X {
			return pairs[i].X < pairs[j].X
		}
		return pairs[i].Y < pairs[j].Y
	})
	dto := studyHashDTO{
		Version: def.Version, ASnapshotID: def.ASnapshotID, BSnapshotID: def.BSnapshotID,
		Split: def.Split, Fields: fields, Pairs: pairs,
		SideAlign: def.Transforms.SideAlign,
		Quantile:  def.Analysis.QuantileCount,
		MinBinN:   def.Analysis.MinBinN,
		MaxUni:    def.Analysis.MaxUnivariateCandidates,
		MaxPair:   def.Analysis.MaxPairCandidates,
		Uncertainty:             def.Analysis.Uncertainty,
		InteractionBaselineKind: def.InteractionBaselineKind,
	}
	if def.Parent != nil {
		dto.ParentResultHash = def.Parent.ResultHash
		p := def.Parent.Pair
		dto.ParentPair = &p
		cells := append([]StudyParentCell(nil), def.Parent.Cells...)
		sort.Slice(cells, func(i, j int) bool {
			if cells[i].IX != cells[j].IX {
				return cells[i].IX < cells[j].IX
			}
			return cells[i].IY < cells[j].IY
		})
		dto.ParentCells = cells
	}
	if len(def.Patterns) > 0 {
		pats := append([]StudyPattern(nil), def.Patterns...)
		sort.Slice(pats, func(i, j int) bool { return pats[i].ID < pats[j].ID })
		dto.Patterns = pats
	}
	body, err := json.Marshal(dto)
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(body)
	return hex.EncodeToString(sum[:]), nil
}

