package starlens

import (
	"fmt"
	"strings"
)

func expectedRecipeA() []Clause {
	return []Clause{
		REvent(1, "reached"),
		Continuous(FieldR1DistancePercent, CmpGTE, 0.005),
	}
}

func expectedRecipeB() []Clause {
	return []Clause{
		Status("stop first"),
		REvent(1, "not_reached"),
		Continuous(FieldR1DistancePercent, CmpGTE, 0.005),
	}
}

func certifiedStudyProvenance() Provenance {
	return Provenance{
		Schema3Digest: Schema3Digest,
		Schema3Commit: Schema3Commit,
		OutcomeDigest: OutcomeDigest,
		MatrixDigest:  MatrixDigest,
		MatrixCommit:  MatrixCommit,
	}
}

func validateStudyDefinition(def StudyDefinition) error {
	if def.Version != StudyDefinitionVersion {
		return fmt.Errorf("starlens: study definition version %q", def.Version)
	}
	return validateStudyDefinitionBody(def)
}

func validateStudyDefinitionV1(def StudyDefinition) error {
	if def.Version != StudyDefinitionVersionV1 {
		return fmt.Errorf("starlens: study definition version %q", def.Version)
	}
	if def.InteractionBaselineKind != "" {
		return fmt.Errorf("starlens: study definition v1 does not support interactionBaselineKind")
	}
	if def.Parent != nil || len(def.Patterns) > 0 {
		return fmt.Errorf("starlens: study definition v1 does not support parent")
	}
	return validateStudyPairsV1(def)
}

func validateStudyDefinitionV2(def StudyDefinition) error {
	if def.Version != StudyDefinitionVersionV2 {
		return fmt.Errorf("starlens: study definition version %q", def.Version)
	}
	switch def.InteractionBaselineKind {
	case "", InteractionMembershipIndependence:
	default:
		return fmt.Errorf("starlens: interactionBaselineKind %q", def.InteractionBaselineKind)
	}
	if def.Parent != nil || len(def.Patterns) > 0 {
		return fmt.Errorf("starlens: study definition v2 does not support parent")
	}
	return validateStudyPairsV1(def)
}

func validateStudyDefinitionV3(def StudyDefinition) error {
	if def.Version != StudyDefinitionVersionV3 {
		return fmt.Errorf("starlens: study definition version %q", def.Version)
	}
	switch def.InteractionBaselineKind {
	case "", InteractionMembershipIndependence, InteractionOutcomeLiftProduct, InteractionOutcomeOddsProduct:
	default:
		return fmt.Errorf("starlens: interactionBaselineKind %q", def.InteractionBaselineKind)
	}
	if def.Parent != nil || len(def.Patterns) > 0 {
		return fmt.Errorf("starlens: study definition v3 does not support parent")
	}
	return validateStudyPairsV1(def)
}

func validateStudyDefinitionV4(def StudyDefinition) error {
	if def.Version != StudyDefinitionVersionV4 {
		return fmt.Errorf("starlens: study definition version %q", def.Version)
	}
	switch def.InteractionBaselineKind {
	case "", InteractionMembershipIndependence, InteractionOutcomeLiftProduct, InteractionOutcomeOddsProduct:
	default:
		return fmt.Errorf("starlens: interactionBaselineKind %q", def.InteractionBaselineKind)
	}
	if def.Parent == nil {
		return fmt.Errorf("starlens: study parent is required")
	}
	if err := validateStudyParentSpec(*def.Parent); err != nil {
		return err
	}
	if len(def.Pairs) == 0 && len(def.Patterns) == 0 {
		return fmt.Errorf("starlens: study pairs and patterns are empty")
	}
	if err := validateStudyDefinitionBody(def); err != nil {
		return err
	}
	seenPair := map[string]struct{}{}
	for _, p := range def.Pairs {
		key := p.X + "\x00" + p.Y
		if _, dup := seenPair[key]; dup {
			return fmt.Errorf("starlens: duplicate study pair %s,%s", p.X, p.Y)
		}
		seenPair[key] = struct{}{}
	}
	seenPat := map[string]struct{}{}
	fieldSet := map[string]struct{}{}
	for _, id := range def.Fields {
		fieldSet[id] = struct{}{}
	}
	for _, p := range def.Patterns {
		if p.ID == "" {
			return fmt.Errorf("starlens: pattern id is empty")
		}
		if _, dup := seenPat[p.ID]; dup {
			return fmt.Errorf("starlens: duplicate pattern %s", p.ID)
		}
		seenPat[p.ID] = struct{}{}
		if p.Kind != StudyPatternKindSignTuple {
			return fmt.Errorf("starlens: pattern kind %q", p.Kind)
		}
		if p.Transform != StudyPatternTransformRaw {
			return fmt.Errorf("starlens: pattern transform %q", p.Transform)
		}
		if len(p.Fields) < 2 {
			return fmt.Errorf("starlens: pattern %s fields", p.ID)
		}
		for _, id := range p.Fields {
			if _, ok := fieldSet[id]; !ok {
				return fmt.Errorf("starlens: pattern field %q is not in fields", id)
			}
		}
	}
	return nil
}

func validateStudyParentSpec(p StudyParentSpec) error {
	if p.ResultPath == "" || p.ResultHash == "" || p.DefinitionPath == "" || p.DefinitionFileHash == "" || p.DefinitionHash == "" {
		return fmt.Errorf("starlens: study parent hashes")
	}
	if p.Pair.X == "" || p.Pair.Y == "" || p.Pair.X == p.Pair.Y {
		return fmt.Errorf("starlens: study parent pair")
	}
	if p.Pool != StudyParentPoolPairValidUnique {
		return fmt.Errorf("starlens: study parent pool %q", p.Pool)
	}
	if p.QuantilePool != StudyQuantilePoolParentMembers {
		return fmt.Errorf("starlens: study quantile pool %q", p.QuantilePool)
	}
	if len(p.Cells) == 0 {
		return fmt.Errorf("starlens: study parent cells are empty")
	}
	seen := map[string]struct{}{}
	for _, c := range p.Cells {
		key := fmt.Sprintf("%d,%d", c.IX, c.IY)
		if _, dup := seen[key]; dup {
			return fmt.Errorf("starlens: duplicate parent cell %s", key)
		}
		seen[key] = struct{}{}
	}
	return nil
}

func validateStudyPairsV1(def StudyDefinition) error {
	if len(def.Pairs) == 0 {
		return fmt.Errorf("starlens: study pairs are empty")
	}
	if err := validateStudyDefinitionBody(def); err != nil {
		return err
	}
	seenPair := map[string]struct{}{}
	for _, p := range def.Pairs {
		key := p.X + "\x00" + p.Y
		if _, dup := seenPair[key]; dup {
			return fmt.Errorf("starlens: duplicate study pair %s,%s", p.X, p.Y)
		}
		seenPair[key] = struct{}{}
	}
	return nil
}

func validateStudyDefinitionBody(def StudyDefinition) error {
	if def.ASnapshotID == "" || def.BSnapshotID == "" {
		return fmt.Errorf("starlens: study needs two snapshot ids")
	}
	if def.ASnapshotID == def.BSnapshotID {
		return fmt.Errorf("starlens: identical snapshot ids")
	}
	split := def.Split
	if split == "" {
		split = StudySplitDiscovery
	}
	if split != StudySplitDiscovery {
		return fmt.Errorf("starlens: study split %q", def.Split)
	}
	unc := def.Analysis.Uncertainty
	if unc == "" {
		unc = StudyUncertaintyWilson
	}
	if unc != StudyUncertaintyWilson {
		return fmt.Errorf("starlens: study uncertainty %q", def.Analysis.Uncertainty)
	}
	k := def.Analysis.QuantileCount
	if k == 0 {
		k = defaultQuantileCount
	}
	if k < 4 || k > 10 {
		return fmt.Errorf("starlens: quantileCount %d", def.Analysis.QuantileCount)
	}
	if len(def.Fields) == 0 {
		return fmt.Errorf("starlens: study fields are empty")
	}
	seen := map[string]struct{}{}
	for _, id := range def.Fields {
		if _, ok := continuousIDs[id]; !ok {
			return fmt.Errorf("starlens: study field %q", id)
		}
		if _, dup := seen[id]; dup {
			return fmt.Errorf("starlens: duplicate study field %q", id)
		}
		seen[id] = struct{}{}
	}
	for _, p := range def.Pairs {
		if _, ok := seen[p.X]; !ok {
			return fmt.Errorf("starlens: pair x %q is not in fields", p.X)
		}
		if _, ok := seen[p.Y]; !ok {
			return fmt.Errorf("starlens: pair y %q is not in fields", p.Y)
		}
		if p.X == p.Y {
			return fmt.Errorf("starlens: pair %s is not two fields", p.X)
		}
	}
	return nil
}

func validateStudySnapshots(a, b Population) error {
	if a.ID == b.ID {
		return fmt.Errorf("starlens: identical snapshot ids")
	}
	cert := certifiedStudyProvenance()
	if a.Provenance != cert {
		return fmt.Errorf("starlens: snapshot A provenance")
	}
	if b.Provenance != cert {
		return fmt.Errorf("starlens: snapshot B provenance")
	}
	if a.Provenance != b.Provenance {
		return fmt.Errorf("starlens: provenance differs")
	}
	if err := recipeEquivalent(a.Clauses, expectedRecipeA(), "A"); err != nil {
		return err
	}
	if err := recipeEquivalent(b.Clauses, expectedRecipeB(), "B"); err != nil {
		return err
	}
	return nil
}

func recipeEquivalent(got, want []Clause, side string) error {
	if len(got) != len(want) {
		return fmt.Errorf("starlens: cohort %s clause count %d want %d", side, len(got), len(want))
	}
	used := make([]bool, len(got))
	for _, w := range want {
		found := false
		for i, g := range got {
			if used[i] {
				continue
			}
			if clausesSemanticallyEqual(g, w) {
				used[i] = true
				found = true
				break
			}
		}
		if !found {
			return fmt.Errorf("starlens: cohort %s missing clause %s", side, clauseDescribe(w))
		}
	}
	return nil
}

func clausesSemanticallyEqual(a, b Clause) bool {
	if a.Kind != b.Kind {
		return false
	}
	switch a.Kind {
	case KindContinuous:
		return a.Field == b.Field && a.Cmp == b.Cmp && a.Bound == b.Bound &&
			a.Level == 0 && b.Level == 0 && a.State == "" && b.State == "" &&
			a.Status == "" && b.Status == "" && a.Side == "" && b.Side == ""
	case KindR:
		return a.Level == b.Level && a.State == b.State && a.Field == "" && b.Field == "" &&
			a.Cmp == "" && b.Cmp == "" && a.Bound == 0 && b.Bound == 0 &&
			a.Status == "" && b.Status == "" && a.Side == "" && b.Side == ""
	case KindStatus:
		return statusClausesEquivalent(a.Status, b.Status) &&
			a.Field == "" && b.Field == "" && a.State == "" && b.State == "" &&
			a.Cmp == "" && b.Cmp == "" && a.Bound == 0 && b.Bound == 0 &&
			a.Level == 0 && b.Level == 0 && a.Side == "" && b.Side == ""
	default:
		return a == b
	}
}

func statusClausesEquivalent(a, b string) bool {
	if a == b {
		return true
	}
	stored := []string{
		"SURVIVED_WINDOW", "STOP_FIRST", "UNORDERED_BAR", "INCOMPLETE_WINDOW",
		"PATH_GAP", "NO_STRUCTURE", "NO_ATR", "NO_ENTRY", "INVALID_GEOMETRY",
	}
	for _, st := range stored {
		ma, ea := statusMatches(a, st)
		mb, eb := statusMatches(b, st)
		if ea == nil && eb == nil && ma && mb {
			return true
		}
	}
	return false
}

func clauseDescribe(c Clause) string {
	switch c.Kind {
	case KindContinuous:
		return c.Kind + " " + c.Field + " " + c.Cmp
	case KindR:
		return fmt.Sprintf("r %d %s", c.Level, c.State)
	case KindStatus:
		return "status " + c.Status
	default:
		return c.Kind
	}
}

func fieldKind(id string) string {
	leaf := id
	if i := strings.LastIndex(id, "."); i >= 0 {
		leaf = id[i+1:]
	}
	switch {
	case leaf == "Accel" || strings.HasSuffix(leaf, "Accel"):
		return "accel"
	case leaf == "Slope" || strings.HasSuffix(leaf, "Slope"):
		return "slope"
	default:
		return "value"
	}
}

func fieldTimeframe(id string) string {
	switch {
	case strings.HasPrefix(id, "M15."):
		return "15m"
	case strings.HasPrefix(id, "H1RSX."), strings.HasPrefix(id, "H1."):
		return "1h"
	case strings.HasPrefix(id, "H4RSX."), strings.HasPrefix(id, "H4."):
		return "4h"
	case strings.HasPrefix(id, "D1RSX."), strings.HasPrefix(id, "D1."):
		return "1D"
	default:
		return ""
	}
}
