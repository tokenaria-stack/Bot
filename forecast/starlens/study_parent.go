package starlens

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"sort"
)

type parentReplayResult struct {
	membersA   []StarRef
	membersB   []StarRef
	membership []StudyParentMember
	cellStats  []StudyParentCellStat
	cellOf     map[StarRef]StudyParentCell
}

func replayParentMembership(table []Row, aKept, bKept []StarRef, a, b Population, def StudyDefinition) (parentReplayResult, error) {
	spec := *def.Parent
	resBody, err := readRepoFile(spec.ResultPath)
	if err != nil {
		return parentReplayResult{}, err
	}
	if fileSHA256(resBody) != spec.ResultHash {
		return parentReplayResult{}, fmt.Errorf("starlens: parent result hash")
	}
	defBody, err := readRepoFile(spec.DefinitionPath)
	if err != nil {
		return parentReplayResult{}, err
	}
	if fileSHA256(defBody) != spec.DefinitionFileHash {
		return parentReplayResult{}, fmt.Errorf("starlens: parent definition file hash")
	}
	parentDef, err := ParseStudyDefinition(defBody)
	if err != nil {
		return parentReplayResult{}, err
	}
	gotHash, err := hashStudyDefinition(applyStudyDefaults(parentDef))
	if err != nil {
		return parentReplayResult{}, err
	}
	if gotHash != spec.DefinitionHash {
		return parentReplayResult{}, fmt.Errorf("starlens: parent definitionHash")
	}
	var parentRes StudyResult
	if err := json.Unmarshal(resBody, &parentRes); err != nil {
		return parentReplayResult{}, fmt.Errorf("starlens: parent result: %w", err)
	}
	if err := validateParentArtifact(parentRes, spec, def, gotHash); err != nil {
		return parentReplayResult{}, err
	}
	fx, ok := parentField(parentRes, spec.Pair.X)
	if !ok || fx.OmitBins || len(fx.Edges) < 1 {
		return parentReplayResult{}, fmt.Errorf("starlens: parent field %s", spec.Pair.X)
	}
	fy, ok := parentField(parentRes, spec.Pair.Y)
	if !ok || fy.OmitBins || len(fy.Edges) < 1 {
		return parentReplayResult{}, fmt.Errorf("starlens: parent field %s", spec.Pair.Y)
	}
	if fx.EffectiveBins != len(fx.Edges)+1 || fy.EffectiveBins != len(fy.Edges)+1 {
		return parentReplayResult{}, fmt.Errorf("starlens: parent effectiveBins")
	}
	want := map[string]StudyPairCell{}
	pr, ok := parentPair(parentRes, spec.Pair)
	if !ok || pr.Omit {
		return parentReplayResult{}, fmt.Errorf("starlens: parent pair omitted")
	}
	for _, c := range pr.Cells {
		want[fmt.Sprintf("%d,%d", c.IX, c.IY)] = c
	}
	wanted := map[string]StudyParentCell{}
	for _, c := range spec.Cells {
		if c.IX < 0 || c.IX >= fx.EffectiveBins || c.IY < 0 || c.IY >= fy.EffectiveBins {
			return parentReplayResult{}, fmt.Errorf("starlens: parent cell %d,%d range", c.IX, c.IY)
		}
		key := fmt.Sprintf("%d,%d", c.IX, c.IY)
		if _, ok := want[key]; !ok {
			return parentReplayResult{}, fmt.Errorf("starlens: parent cell %s missing", key)
		}
		wanted[key] = c
	}

	inA := refSet(aKept)
	inB := refSet(bKept)
	cellOf := map[StarRef]StudyParentCell{}
	var mem []StudyParentMember
	cellA := map[string]map[StarRef]struct{}{}
	cellB := map[string]map[StarRef]struct{}{}
	for key := range wanted {
		cellA[key] = map[StarRef]struct{}{}
		cellB[key] = map[StarRef]struct{}{}
	}
	assign := func(members []StarRef, cohort string, into map[string]map[StarRef]struct{}, other map[StarRef]struct{}) error {
		for _, m := range members {
			if _, also := other[m]; also {
				return fmt.Errorf("starlens: parent member overlap")
			}
			row, err := rowAt(table, m)
			if err != nil {
				return err
			}
			vx, xOK, err := alignedValue(row, spec.Pair.X, parentDef.Transforms.SideAlign)
			if err != nil {
				return err
			}
			vy, yOK, err := alignedValue(row, spec.Pair.Y, parentDef.Transforms.SideAlign)
			if err != nil {
				return err
			}
			if !xOK || !yOK {
				continue
			}
			ix := assignEffectiveBin(vx, fx.Edges)
			iy := assignEffectiveBin(vy, fy.Edges)
			key := fmt.Sprintf("%d,%d", ix, iy)
			if _, ok := wanted[key]; !ok {
				continue
			}
			if _, dup := cellOf[m]; dup {
				return fmt.Errorf("starlens: parent member two cells")
			}
			cellOf[m] = StudyParentCell{IX: ix, IY: iy}
			into[key][m] = struct{}{}
			mem = append(mem, StudyParentMember{
				Index: m.Index, DecisionAt: m.DecisionAt, Side: m.Side,
				Cohort: cohort, ParentIX: ix, ParentIY: iy,
			})
		}
		return nil
	}
	if err := assign(aKept, "A", cellA, inB); err != nil {
		return parentReplayResult{}, err
	}
	if err := assign(bKept, "B", cellB, inA); err != nil {
		return parentReplayResult{}, err
	}

	stats := make([]StudyParentCellStat, 0, len(spec.Cells))
	var membersA, membersB []StarRef
	for _, c := range spec.Cells {
		key := fmt.Sprintf("%d,%d", c.IX, c.IY)
		na, nb := len(cellA[key]), len(cellB[key])
		ov := setOverlap(cellA[key], cellB[key])
		n := uniqueDen(na, nb, ov)
		wantCell := want[key]
		if na != wantCell.NA || nb != wantCell.NB || n != wantCell.N {
			return parentReplayResult{}, fmt.Errorf("starlens: parent cell %s counts %d %d %d want %d %d %d", key, na, nb, n, wantCell.NA, wantCell.NB, wantCell.N)
		}
		stats = append(stats, StudyParentCellStat{IX: c.IX, IY: c.IY, NA: na, NB: nb, N: n})
		for r := range cellA[key] {
			membersA = append(membersA, r)
		}
		for r := range cellB[key] {
			membersB = append(membersB, r)
		}
	}
	sort.Slice(membersA, starRefLess(membersA))
	sort.Slice(membersB, starRefLess(membersB))
	sort.Slice(mem, func(i, j int) bool {
		if mem[i].Cohort != mem[j].Cohort {
			return mem[i].Cohort < mem[j].Cohort
		}
		if mem[i].Index != mem[j].Index {
			return mem[i].Index < mem[j].Index
		}
		if mem[i].DecisionAt != mem[j].DecisionAt {
			return mem[i].DecisionAt < mem[j].DecisionAt
		}
		return mem[i].Side < mem[j].Side
	})
	return parentReplayResult{
		membersA: membersA, membersB: membersB,
		membership: mem, cellStats: stats, cellOf: cellOf,
	}, nil
}

func validateParentArtifact(res StudyResult, spec StudyParentSpec, child StudyDefinition, defHash string) error {
	switch res.Version {
	case StudyResultVersionV1, StudyResultVersionV2, StudyResultVersionV3:
	default:
		return fmt.Errorf("starlens: parent result version %q", res.Version)
	}
	switch res.DefinitionVersion {
	case StudyDefinitionVersionV1, StudyDefinitionVersionV2, StudyDefinitionVersionV3:
	default:
		return fmt.Errorf("starlens: parent definition version %q", res.DefinitionVersion)
	}
	if res.DefinitionHash != spec.DefinitionHash || res.DefinitionHash != defHash {
		return fmt.Errorf("starlens: parent definitionHash")
	}
	if res.ASnapshotID != child.ASnapshotID || res.BSnapshotID != child.BSnapshotID {
		return fmt.Errorf("starlens: parent snapshot ids")
	}
	if res.Provenance != certifiedStudyProvenance() {
		return fmt.Errorf("starlens: parent provenance")
	}
	if res.Split != StudySplitDiscovery {
		return fmt.Errorf("starlens: parent split")
	}
	if res.QuantileMethod != StudyQuantileMethod || res.Assignment != StudyAssignment {
		return fmt.Errorf("starlens: parent assignment")
	}
	n := 0
	for _, p := range res.Pairs {
		if p.XField == spec.Pair.X && p.YField == spec.Pair.Y {
			n++
		}
	}
	if n != 1 {
		return fmt.Errorf("starlens: parent pair count %d", n)
	}
	return nil
}

func parentField(res StudyResult, id string) (StudyFieldResult, bool) {
	for _, f := range res.Fields {
		if f.FieldID == id {
			return f, true
		}
	}
	return StudyFieldResult{}, false
}

func parentPair(res StudyResult, p StudyPair) (StudyPairResult, bool) {
	for _, pr := range res.Pairs {
		if pr.XField == p.X && pr.YField == p.Y {
			return pr, true
		}
	}
	return StudyPairResult{}, false
}

func alignedValue(row Row, id string, sideAlign bool) (float64, bool, error) {
	n, known := row.Number(id)
	if !known {
		return 0, false, fmt.Errorf("starlens: study field %q", id)
	}
	if !n.OK || math.IsNaN(n.Value) || math.IsInf(n.Value, 0) {
		return 0, false, nil
	}
	v := n.Value
	kind := fieldKind(id)
	if sideAlign && (kind == "slope" || kind == "accel") {
		sign, ok := sideSign(row.Side)
		if !ok {
			return 0, false, nil
		}
		v *= sign
	}
	return v, true, nil
}

func refSet(ms []StarRef) map[StarRef]struct{} {
	s := make(map[StarRef]struct{}, len(ms))
	for _, m := range ms {
		s[m] = struct{}{}
	}
	return s
}

func starRefLess(ms []StarRef) func(i, j int) bool {
	return func(i, j int) bool {
		if ms[i].Index != ms[j].Index {
			return ms[i].Index < ms[j].Index
		}
		if ms[i].DecisionAt != ms[j].DecisionAt {
			return ms[i].DecisionAt < ms[j].DecisionAt
		}
		return ms[i].Side < ms[j].Side
	}
}

func fileSHA256(body []byte) string {
	sum := sha256.Sum256(body)
	return hex.EncodeToString(sum[:])
}

func readRepoFile(rel string) ([]byte, error) {
	if filepath.IsAbs(rel) {
		return os.ReadFile(rel)
	}
	root, err := repoRoot()
	if err != nil {
		return nil, err
	}
	return os.ReadFile(filepath.Join(root, rel))
}

func repoRoot() (string, error) {
	wd, err := os.Getwd()
	if err != nil {
		return "", err
	}
	dir := wd
	for {
		if _, err := os.Stat(filepath.Join(dir, "go.mod")); err == nil {
			return dir, nil
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return "", fmt.Errorf("starlens: go.mod not found from %s", wd)
		}
		dir = parent
	}
}
