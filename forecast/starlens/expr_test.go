package starlens

import (
	"path/filepath"
	"testing"
	"time"
)

func TestCombineAllOfAndAnyOf(t *testing.T) {
	cases := []struct {
		op   string
		kids []string
		want string
	}{
		{OpAllOf, []string{VerdictPass, VerdictPass}, VerdictPass},
		{OpAllOf, []string{VerdictPass, VerdictFail}, VerdictFail},
		{OpAllOf, []string{VerdictPass, VerdictUnavailable}, VerdictUnavailable},
		{OpAnyOf, []string{VerdictPass, VerdictUnavailable}, VerdictPass},
		{OpAnyOf, []string{VerdictFail, VerdictUnavailable}, VerdictUnavailable},
		{OpAnyOf, []string{VerdictFail, VerdictFail}, VerdictFail},
		{OpAnyOf, []string{VerdictPass, VerdictPass}, VerdictPass},
	}
	for _, tc := range cases {
		got, err := CombineVerdict(tc.op, tc.kids)
		if err != nil {
			t.Fatal(err)
		}
		if got != tc.want {
			t.Fatalf("%s %v got %s want %s", tc.op, tc.kids, got, tc.want)
		}
	}
	if _, err := CombineVerdict(OpAllOf, nil); err == nil {
		t.Fatal("empty")
	}
}

func TestEmptyNestedGroupRejected(t *testing.T) {
	expr := AllOf(AnyOf())
	if err := expr.validate(true); err == nil {
		t.Fatal("empty nested")
	}
}

func sideRows() []Row {
	return []Row{
		{Index: 0, DecisionAt: 1, Side: "up"},
		{Index: 1, DecisionAt: 2, Side: "down"},
		{Index: 2, DecisionAt: 3, Side: "up"},
		{Index: 3, DecisionAt: 4, Side: ""},
	}
}

func TestExprMembershipAndPair(t *testing.T) {
	rows := sideRows()
	parent, err := OutcomeUniverse(rows)
	if err != nil {
		t.Fatal(err)
	}
	up := CondExpr(Side("up"))
	down := CondExpr(Side("down"))
	any := AnyOf(up, down)
	got, err := EvaluateExpr(parent, rows, any)
	if err != nil {
		t.Fatal(err)
	}
	if got.LensPass != 3 {
		t.Fatalf("union %d", got.LensPass)
	}
	var pair NodeReport
	for _, n := range got.Nodes {
		if n.Path == "r" {
			pair = n
		}
	}
	if !pair.HasPair || pair.Union != 3 || pair.Shared != 0 || pair.FirstOnly != 2 || pair.SecondOnly != 1 {
		t.Fatalf("pair %+v", pair)
	}
	all := AllOf(up, down)
	got, err = EvaluateExpr(parent, rows, all)
	if err != nil {
		t.Fatal(err)
	}
	if got.LensPass != 0 {
		t.Fatalf("and %d", got.LensPass)
	}
}

func TestExprUnavailableNotMembership(t *testing.T) {
	rows := sideRows()
	parent, err := OutcomeUniverse(rows)
	if err != nil {
		t.Fatal(err)
	}
	got, err := EvaluateExpr(parent, rows, CondExpr(Side("up")))
	if err != nil {
		t.Fatal(err)
	}
	for _, ref := range got.Pass {
		if ref.Side != "up" {
			t.Fatalf("member %+v", ref)
		}
	}
	if got.LensPass != 2 {
		t.Fatalf("pass %d", got.LensPass)
	}
}

func TestNestedExprExample(t *testing.T) {
	rows := []Row{
		{Index: 0, DecisionAt: 1, Side: "up", Status: "SURVIVED_WINDOW"},
		{Index: 1, DecisionAt: 2, Side: "down", Status: "SURVIVED_WINDOW"},
		{Index: 2, DecisionAt: 3, Side: "up", Status: "STOP_FIRST"},
	}
	parent, err := OutcomeUniverse(rows)
	if err != nil {
		t.Fatal(err)
	}
	expr := AllOf(
		AnyOf(CondExpr(Side("up")), CondExpr(Side("down"))),
		CondExpr(Status("survived")),
	)
	got, err := EvaluateExpr(parent, rows, expr)
	if err != nil {
		t.Fatal(err)
	}
	if got.LensPass != 2 {
		t.Fatalf("nested %d", got.LensPass)
	}
	root, views, err := ExplainExpr(rows[0], expr, nil)
	if err != nil {
		t.Fatal(err)
	}
	if root != VerdictPass {
		t.Fatalf("any-of member root %s", root)
	}
	if len(views) != 3 {
		t.Fatalf("views %d", len(views))
	}
	flat, _, err := ExplainExpr(rows[0], ExprFromClauses(expr.Flatten()), nil)
	if err != nil {
		t.Fatal(err)
	}
	if flat == VerdictPass {
		t.Fatal("flattened AND must not be used as the nested explanation")
	}
}

func TestFlatAllOfMatchesEvaluate(t *testing.T) {
	rows := sideRows()
	parent, err := OutcomeUniverse(rows)
	if err != nil {
		t.Fatal(err)
	}
	clauses := []Clause{Side("up")}
	legacy, err := Evaluate(parent, rows, clauses)
	if err != nil {
		t.Fatal(err)
	}
	got, err := EvaluateExpr(parent, rows, ExprFromClauses(clauses))
	if err != nil {
		t.Fatal(err)
	}
	if legacy.LensPass != got.LensPass {
		t.Fatalf("legacy %d expr %d", legacy.LensPass, got.LensPass)
	}
}

func TestExprIdentityAndLegacySave(t *testing.T) {
	rows := sideRows()
	parent, err := OutcomeUniverse(rows)
	if err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	clauses := []Clause{Side("up")}
	legacyID, err := ChildID(parent, clauses)
	if err != nil {
		t.Fatal(err)
	}
	flatID, err := ChildIDExpr(parent, ExprFromClauses(clauses))
	if err != nil {
		t.Fatal(err)
	}
	if legacyID != flatID {
		t.Fatal("flat ALL OF must keep legacy id")
	}
	anyID, err := ChildIDExpr(parent, AnyOf(CondExpr(Side("up")), CondExpr(Side("down"))))
	if err != nil {
		t.Fatal(err)
	}
	allID, err := ChildIDExpr(parent, AllOf(CondExpr(Side("up")), CondExpr(Side("down"))))
	if err != nil {
		t.Fatal(err)
	}
	if anyID == allID {
		t.Fatal("operators")
	}
	nestA, err := ChildIDExpr(parent, AllOf(AnyOf(CondExpr(Side("up")), CondExpr(Status("survived"))), CondExpr(Side("down"))))
	if err != nil {
		t.Fatal(err)
	}
	nestB, err := ChildIDExpr(parent, AllOf(CondExpr(Side("up")), AnyOf(CondExpr(Status("survived")), CondExpr(Side("down")))))
	if err != nil {
		t.Fatal(err)
	}
	if nestA == nestB {
		t.Fatal("nesting")
	}

	child, err := SaveChild(parent, rows, clauses, filepath.Join(dir, "flat.json"), time.Unix(3, 0).UTC(), "")
	if err != nil {
		t.Fatal(err)
	}
	if child.Expression != nil {
		t.Fatal("legacy save should omit expression")
	}
	if child.ID != legacyID {
		t.Fatal("legacy id")
	}
	if err := Certify(parent, rows, child); err != nil {
		t.Fatal(err)
	}

	nested, err := SaveChildExprSource(parent, rows, AnyOf(CondExpr(Side("up")), CondExpr(Side("down"))), filepath.Join(dir, "any.json"), time.Unix(4, 0).UTC(), "", nil)
	if err != nil {
		t.Fatal(err)
	}
	if nested.Expression == nil || nested.Expression.Op != OpAnyOf {
		t.Fatal("saved expression")
	}
	loaded, err := LoadPopulation(filepath.Join(dir, "any.json"))
	if err != nil {
		t.Fatal(err)
	}
	if loaded.Expression == nil || loaded.Expression.Op != OpAnyOf {
		t.Fatal("reload")
	}
	if err := Certify(parent, rows, loaded); err != nil {
		t.Fatal(err)
	}
	if len(loaded.Members) != 3 {
		t.Fatalf("members %d", len(loaded.Members))
	}
}

func withID(e Expr, id string) Expr {
	e.ID = id
	return e
}

func TestRepeatedInstancesAcceptedAndReportedSeparately(t *testing.T) {
	rows := sideRows()
	parent, err := OutcomeUniverse(rows)
	if err != nil {
		t.Fatal(err)
	}
	expr := withID(AllOf(
		withID(CondExpr(Side("up")), "c1"),
		withID(CondExpr(Side("up")), "c2"),
	), "g1")
	got, err := EvaluateExpr(parent, rows, expr)
	if err != nil {
		t.Fatal(err)
	}
	if got.LensPass != 2 {
		t.Fatalf("pass %d", got.LensPass)
	}
	ids := map[string]int{}
	for _, n := range got.Nodes {
		if n.ID == "" {
			t.Fatalf("missing id %+v", n)
		}
		ids[n.ID] = n.Count
	}
	if ids["c1"] != 2 || ids["c2"] != 2 || ids["g1"] != 2 {
		t.Fatalf("ids %+v", ids)
	}
	if err := expr.ValidateStrategyEntry(); err != nil {
		t.Fatal(err)
	}
}

func TestStrategyEntryRejectsIncompleteAndBadIDs(t *testing.T) {
	empty := withID(AllOf(), "g1")
	if err := empty.ValidateStrategyEntry(); err == nil {
		t.Fatal("empty root")
	}
	nested := withID(AllOf(withID(AnyOf(), "g2")), "g1")
	if err := nested.ValidateStrategyEntry(); err == nil {
		t.Fatal("empty nested")
	}
	missing := AllOf(CondExpr(Side("up")))
	if err := missing.ValidateStrategyEntry(); err == nil {
		t.Fatal("missing id")
	}
	dup := withID(AllOf(withID(CondExpr(Side("up")), "same"), withID(CondExpr(Side("down")), "same")), "g1")
	if err := dup.ValidateStrategyEntry(); err == nil {
		t.Fatal("duplicate id")
	}
	if _, err := EvaluateExprSourceContext(Population{}, nil, empty, nil, ContextStrategyEntry); err == nil {
		t.Fatal("strategy evaluate must fail closed")
	}
}

func TestLensEmptyRootStillPassesParent(t *testing.T) {
	rows := sideRows()
	parent, err := OutcomeUniverse(rows)
	if err != nil {
		t.Fatal(err)
	}
	got, err := EvaluateExpr(parent, rows, AllOf())
	if err != nil {
		t.Fatal(err)
	}
	if got.LensPass != len(parent.Members) {
		t.Fatalf("pass-through %d", got.LensPass)
	}
}

func TestLensHistoricalExpressionWithoutIDsStillEvaluates(t *testing.T) {
	rows := sideRows()
	parent, err := OutcomeUniverse(rows)
	if err != nil {
		t.Fatal(err)
	}
	got, err := EvaluateExpr(parent, rows, AnyOf(CondExpr(Side("up")), CondExpr(Side("down"))))
	if err != nil {
		t.Fatal(err)
	}
	if got.LensPass != 3 {
		t.Fatalf("legacy any %d", got.LensPass)
	}
}

func TestPopulationIDIgnoresNodeIDs(t *testing.T) {
	rows := sideRows()
	parent, err := OutcomeUniverse(rows)
	if err != nil {
		t.Fatal(err)
	}
	plain := AnyOf(CondExpr(Side("up")), CondExpr(Side("down")))
	named := withID(AnyOf(withID(CondExpr(Side("up")), "a"), withID(CondExpr(Side("down")), "b")), "g")
	id1, err := ChildIDExpr(parent, plain)
	if err != nil {
		t.Fatal(err)
	}
	id2, err := ChildIDExpr(parent, named)
	if err != nil {
		t.Fatal(err)
	}
	if id1 != id2 {
		t.Fatal("node ids must not change population identity")
	}
	if named.ID != "g" || named.Children[0].ID != "a" || named.Children[1].ID != "b" {
		t.Fatalf("hashing mutated node ids %+v", named)
	}
	dir := t.TempDir()
	saved, err := SaveChildExprSource(parent, rows, named, filepath.Join(dir, "ids.json"), time.Unix(5, 0).UTC(), "", nil)
	if err != nil {
		t.Fatal(err)
	}
	if saved.Expression == nil || saved.Expression.ID != "g" || saved.Expression.Children[0].ID != "a" {
		t.Fatalf("saved expression lost ids %+v", saved.Expression)
	}
}

func TestExplainNodesCarryInstanceIDs(t *testing.T) {
	rows := sideRows()
	expr := withID(AnyOf(
		withID(CondExpr(Side("up")), "c1"),
		withID(CondExpr(Side("down")), "c2"),
	), "g1")
	root, _, nodes, err := ExplainExprContext(rows[0], expr, nil, ContextLens)
	if err != nil {
		t.Fatal(err)
	}
	if root != VerdictPass {
		t.Fatalf("root %s", root)
	}
	seen := map[string]string{}
	for _, n := range nodes {
		seen[n.ID] = n.Result
	}
	if seen["g1"] != VerdictPass || seen["c1"] != VerdictPass || seen["c2"] != VerdictFail {
		t.Fatalf("%+v", seen)
	}
}

func TestLeafEvalOncePerStar(t *testing.T) {
	rows := sideRows()[:1]
	cache := map[string]string{}
	n := 0
	c := Side("up")
	if _, err := evalLeaf(c, rows[0], nil, cache, &n); err != nil {
		t.Fatal(err)
	}
	if _, err := evalLeaf(c, rows[0], nil, cache, &n); err != nil {
		t.Fatal(err)
	}
	if n != 1 {
		t.Fatalf("evals %d", n)
	}
}
