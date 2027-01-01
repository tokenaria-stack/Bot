package starlens

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
)

const (
	OpAllOf = "all_of"
	OpAnyOf = "any_of"

	// ContextLens is the default research validation context.
	// Empty Lens roots remain pass-through. Node IDs are optional.
	ContextLens = "lens"
	// ContextStrategyEntry is Strategy Builder Entry validation.
	// Empty groups, missing IDs, and duplicate IDs fail closed.
	ContextStrategyEntry = "strategy_entry"
)

// Expr is one population expression node.
// A condition leaf has Clause set and no Op.
// A group has Op all_of or any_of and Children.
// ID is instance identity. It is not derived from clause, path, or position.
type Expr struct {
	ID       string  `json:"id,omitempty"`
	Op       string  `json:"op,omitempty"`
	Clause   *Clause `json:"clause,omitempty"`
	Children []Expr  `json:"children,omitempty"`
}

// NormalizeValidationContext maps an omitted context to Lens research.
func NormalizeValidationContext(ctx string) (string, error) {
	switch ctx {
	case "", ContextLens:
		return ContextLens, nil
	case ContextStrategyEntry:
		return ContextStrategyEntry, nil
	default:
		return "", fmt.Errorf("starlens: validation context %q", ctx)
	}
}

func CondExpr(c Clause) Expr {
	cp := c
	return Expr{Clause: &cp}
}

func AllOf(children ...Expr) Expr {
	return Expr{Op: OpAllOf, Children: append([]Expr(nil), children...)}
}

func AnyOf(children ...Expr) Expr {
	return Expr{Op: OpAnyOf, Children: append([]Expr(nil), children...)}
}

// ExprFromClauses is the legacy ALL OF reading of a flat clause list.
func ExprFromClauses(clauses []Clause) Expr {
	kids := make([]Expr, 0, len(clauses))
	for i := range clauses {
		kids = append(kids, CondExpr(clauses[i]))
	}
	return AllOf(kids...)
}

func (e Expr) isGroup() bool {
	return e.Op == OpAllOf || e.Op == OpAnyOf
}

func (e Expr) isLeaf() bool {
	return e.Clause != nil && e.Op == "" && len(e.Children) == 0
}

func (e Expr) Flatten() []Clause {
	if e.isLeaf() {
		return []Clause{*e.Clause}
	}
	var out []Clause
	for i := range e.Children {
		out = append(out, e.Children[i].Flatten()...)
	}
	return out
}

func (e Expr) validate(root bool) error {
	return e.validateContext(root, ContextLens)
}

// ValidateStrategyEntry is the Strategy Builder Entry contract.
// An incomplete or unidentified tree is rejected. Repeated definitions are legal.
func (e Expr) ValidateStrategyEntry() error {
	return e.validateContext(true, ContextStrategyEntry)
}

func (e Expr) validateContext(root bool, ctx string) error {
	ctx, err := NormalizeValidationContext(ctx)
	if err != nil {
		return err
	}
	if err := e.validateNode(root, ctx); err != nil {
		return err
	}
	if root {
		return e.validateNodeIDs(ctx)
	}
	return nil
}

func (e Expr) validateNode(root bool, ctx string) error {
	if e.isLeaf() {
		return e.Clause.validate()
	}
	if !e.isGroup() {
		return fmt.Errorf("starlens: expression node")
	}
	if e.Clause != nil {
		return fmt.Errorf("starlens: group has a clause")
	}
	if len(e.Children) == 0 {
		if ctx == ContextStrategyEntry || !root {
			return fmt.Errorf("starlens: empty group")
		}
		return nil
	}
	for i := range e.Children {
		if err := e.Children[i].validateNode(false, ctx); err != nil {
			return err
		}
	}
	return nil
}

func (e Expr) validateNodeIDs(ctx string) error {
	seen := map[string]struct{}{}
	require := ctx == ContextStrategyEntry
	var walk func(Expr) error
	walk = func(n Expr) error {
		if n.ID == "" {
			if require {
				return fmt.Errorf("starlens: missing node id")
			}
		} else {
			if _, ok := seen[n.ID]; ok {
				return fmt.Errorf("starlens: duplicate node id")
			}
			seen[n.ID] = struct{}{}
		}
		for i := range n.Children {
			if err := walk(n.Children[i]); err != nil {
				return err
			}
		}
		return nil
	}
	return walk(e)
}

func stripExprIDs(e Expr) Expr {
	out := e
	out.ID = ""
	if len(e.Children) == 0 {
		return out
	}
	out.Children = make([]Expr, len(e.Children))
	for i := range e.Children {
		out.Children[i] = stripExprIDs(e.Children[i])
	}
	return out
}

func leafID(c Clause) string {
	body, err := json.Marshal(c)
	if err != nil {
		return c.key()
	}
	return string(body)
}

func (e Expr) isFlatAllOf(clauses []Clause) bool {
	if e.Op != OpAllOf {
		return false
	}
	got := e.Flatten()
	if len(got) != len(clauses) {
		return false
	}
	for i := range got {
		if leafID(got[i]) != leafID(clauses[i]) {
			return false
		}
		if !e.Children[i].isLeaf() {
			return false
		}
	}
	return true
}

type idBodyExpr struct {
	Parent     string     `json:"parent"`
	Operation  string     `json:"operation"`
	Provenance Provenance `json:"provenance"`
	Expression Expr       `json:"expression"`
}

func populationExprID(parent, operation string, prov Provenance, expr Expr, clauses []Clause) (string, error) {
	if expr.Op == "" && expr.Clause == nil && len(expr.Children) == 0 {
		expr = ExprFromClauses(clauses)
	}
	if expr.isFlatAllOf(clauses) || (len(clauses) == 0 && expr.Op == OpAllOf && len(expr.Children) == 0) {
		return populationID(parent, operation, prov, clauses)
	}
	body, err := json.Marshal(idBodyExpr{
		Parent: parent, Operation: operation, Provenance: prov, Expression: stripExprIDs(expr),
	})
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(body)
	return hex.EncodeToString(sum[:]), nil
}

func resolveExpr(expr *Expr, clauses []Clause) (Expr, error) {
	if expr == nil {
		return ExprFromClauses(clauses), nil
	}
	if err := expr.validate(true); err != nil {
		return Expr{}, err
	}
	return *expr, nil
}

func resolveExprContext(expr *Expr, clauses []Clause, ctx string) (Expr, error) {
	if expr == nil {
		got := ExprFromClauses(clauses)
		if err := got.validateContext(true, ctx); err != nil {
			return Expr{}, err
		}
		return got, nil
	}
	if err := expr.validateContext(true, ctx); err != nil {
		return Expr{}, err
	}
	return *expr, nil
}

func exprNeedsRSX(expr Expr) bool {
	return ClausesNeedClosedRSX(expr.Flatten())
}
