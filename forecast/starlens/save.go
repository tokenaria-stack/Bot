package starlens

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"time"
)

// ChildID is the immutable snapshot id for a lens on this parent.
// It does not write a file or evaluate membership.
func ChildID(parent Population, clauses []Clause) (string, error) {
	if parent.ID == "" {
		return "", fmt.Errorf("starlens: parent has no id")
	}
	if parent.Provenance.OutcomeDigest == "" {
		return "", fmt.Errorf("starlens: outcome digest is required")
	}
	if err := requireMatrixProvenance(parent.Provenance, clauses); err != nil {
		return "", err
	}
	for i := range clauses {
		if err := clauses[i].validate(); err != nil {
			return "", err
		}
	}
	return populationID(parent.ID, "lens", parent.Provenance, clauses)
}

// ChildIDExpr is the snapshot id for a nested expression.
// A flat ALL OF of the same clauses keeps the legacy clause hash.
func ChildIDExpr(parent Population, expr Expr) (string, error) {
	if parent.ID == "" {
		return "", fmt.Errorf("starlens: parent has no id")
	}
	if parent.Provenance.OutcomeDigest == "" {
		return "", fmt.Errorf("starlens: outcome digest is required")
	}
	if err := expr.validate(true); err != nil {
		return "", err
	}
	clauses := expr.Flatten()
	if err := requireMatrixProvenance(parent.Provenance, clauses); err != nil {
		return "", err
	}
	return populationExprID(parent.ID, "lens", parent.Provenance, expr, clauses)
}

// EnsureChild loads an existing certified snapshot or writes a new one.
// It does not rewrite an existing file.
func EnsureChild(parent Population, table []Row, clauses []Clause, path string, savedAt time.Time, name string) (Population, bool, error) {
	if _, err := os.Stat(path); err == nil {
		pop, err := LoadPopulation(path)
		if err != nil {
			return Population{}, false, err
		}
		return pop, false, nil
	} else if !os.IsNotExist(err) {
		return Population{}, false, err
	}
	pop, err := SaveChild(parent, table, clauses, path, savedAt, name)
	if err != nil {
		return Population{}, false, err
	}
	return pop, true, nil
}

// EnsureChildExpr loads an existing snapshot or writes a nested expression child.
func EnsureChildExpr(parent Population, table []Row, expr Expr, path string, savedAt time.Time, name string, src ClosedRSXSource) (Population, bool, error) {
	if _, err := os.Stat(path); err == nil {
		pop, err := LoadPopulation(path)
		if err != nil {
			return Population{}, false, err
		}
		return pop, false, nil
	} else if !os.IsNotExist(err) {
		return Population{}, false, err
	}
	pop, err := SaveChildExprSource(parent, table, expr, path, savedAt, name, src)
	if err != nil {
		return Population{}, false, err
	}
	return pop, true, nil
}

// SaveChild evaluates the lens and writes a new population file.
// The parent value is not modified. The outcome file is not modified.
// savedAt and name are recorded and are not part of the child id.
// An empty name is omitted. A non-empty name is validated.
func SaveChild(parent Population, table []Row, clauses []Clause, path string, savedAt time.Time, name string) (Population, error) {
	return SaveChildSource(parent, table, clauses, path, savedAt, name, nil)
}

// SaveChildSource is SaveChild with a closed RSX series for Fast/Steps.
func SaveChildSource(parent Population, table []Row, clauses []Clause, path string, savedAt time.Time, name string, src ClosedRSXSource) (Population, error) {
	return SaveChildExprSource(parent, table, ExprFromClauses(clauses), path, savedAt, name, src)
}

// SaveChildExprSource evaluates a nested expression and writes a new population file.
func SaveChildExprSource(parent Population, table []Row, expr Expr, path string, savedAt time.Time, name string, src ClosedRSXSource) (Population, error) {
	if parent.ID == "" {
		return Population{}, fmt.Errorf("starlens: parent has no id")
	}
	if parent.Provenance.OutcomeDigest == "" {
		return Population{}, fmt.Errorf("starlens: outcome digest is required")
	}
	if err := expr.validate(true); err != nil {
		return Population{}, err
	}
	clauses := expr.Flatten()
	if err := requireMatrixProvenance(parent.Provenance, clauses); err != nil {
		return Population{}, err
	}
	result, err := EvaluateExprSource(parent, table, expr, src)
	if err != nil {
		return Population{}, err
	}
	id, err := populationExprID(parent.ID, "lens", parent.Provenance, expr, clauses)
	if err != nil {
		return Population{}, err
	}
	child := Population{
		ID: id, ParentID: parent.ID, Operation: "lens",
		SavedAt:    SavedAtTime(savedAt),
		Provenance: parent.Provenance,
		Clauses:    append([]Clause(nil), clauses...),
		Members:    result.Pass,
	}
	if !expr.isFlatAllOf(clauses) {
		cp := expr
		child.Expression = &cp
	}
	if name != "" {
		cleaned, err := NormalizeName(name)
		if err != nil {
			return Population{}, err
		}
		child.Name = cleaned
	}
	if err := writePopulation(path, child); err != nil {
		return Population{}, err
	}
	return child, nil
}

// RenamePopulation changes only the display name on an existing file.
// It does not evaluate, recertify, or change the population id.
func RenamePopulation(path, name string) (Population, error) {
	cleaned, err := NormalizeName(name)
	if err != nil {
		return Population{}, err
	}
	pop, err := LoadPopulation(path)
	if err != nil {
		return Population{}, err
	}
	if pop.Operation != "lens" {
		return Population{}, fmt.Errorf("starlens: rename operation %q", pop.Operation)
	}
	pop.Name = cleaned
	if err := writePopulation(path, pop); err != nil {
		return Population{}, err
	}
	return pop, nil
}

func writePopulation(path string, pop Population) error {
	body, err := json.MarshalIndent(pop, "", "  ")
	if err != nil {
		return err
	}
	body = append(body, '\n')
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	return os.WriteFile(path, body, 0o644)
}

// LoadPopulation reads a child or a universe file.
// It does not compare the members with a fresh evaluation.
func LoadPopulation(path string) (Population, error) {
	body, err := os.ReadFile(path)
	if err != nil {
		return Population{}, err
	}
	var pop Population
	if err := json.Unmarshal(body, &pop); err != nil {
		return Population{}, err
	}
	if pop.ID == "" || pop.Operation == "" {
		return Population{}, fmt.Errorf("starlens: population file %s has no id", path)
	}
	return pop, nil
}

// Certify replays the child clauses against the parent.
// A mismatch is returned. The child file is not rewritten.
func Certify(parent Population, table []Row, child Population) error {
	return CertifySource(parent, table, child, nil)
}

// CertifySource is Certify with a closed RSX series for Fast/Steps.
func CertifySource(parent Population, table []Row, child Population, src ClosedRSXSource) error {
	if child.Operation != "lens" {
		return fmt.Errorf("starlens: certify operation %q", child.Operation)
	}
	if child.ParentID != parent.ID {
		return fmt.Errorf("starlens: child parent %s", child.ParentID)
	}
	if child.Provenance != parent.Provenance {
		return fmt.Errorf("starlens: child provenance differs from the parent")
	}
	expr, err := resolveExpr(child.Expression, child.Clauses)
	if err != nil {
		return err
	}
	wantID, err := populationExprID(parent.ID, "lens", parent.Provenance, expr, child.Clauses)
	if err != nil {
		return err
	}
	if child.ID != wantID {
		return fmt.Errorf("starlens: child id does not match the clauses")
	}
	result, err := EvaluateExprSource(parent, table, expr, src)
	if err != nil {
		return err
	}
	if !sameRefs(result.Pass, child.Members) {
		return fmt.Errorf("starlens: replayed members differ from the stored child")
	}
	return nil
}

func sameRefs(a, b []StarRef) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}
