package starlens

import "fmt"

// NodeReport is one expression node's membership against the parent.
type NodeReport struct {
	ID         string    `json:"id,omitempty"`
	Path       string    `json:"path"`
	Op         string    `json:"op,omitempty"`
	Clause     *Clause   `json:"clause,omitempty"`
	Count      int       `json:"count"`
	Pass       []StarRef `json:"pass,omitempty"`
	Shared     int       `json:"shared,omitempty"`
	FirstOnly  int       `json:"firstOnly,omitempty"`
	SecondOnly int       `json:"secondOnly,omitempty"`
	Union      int       `json:"union,omitempty"`
	HasPair    bool      `json:"hasPair,omitempty"`
}

// ExprResult is EvaluateExpr plus per-node membership.
type ExprResult struct {
	Result
	Nodes []NodeReport
}

// EvaluateExpr applies a nested ALL OF / ANY OF expression.
func EvaluateExpr(parent Population, table []Row, expr Expr) (ExprResult, error) {
	return EvaluateExprSource(parent, table, expr, nil)
}

// EvaluateExprSource is EvaluateExpr with a closed RSX series.
func EvaluateExprSource(parent Population, table []Row, expr Expr, src ClosedRSXSource) (ExprResult, error) {
	return EvaluateExprSourceContext(parent, table, expr, src, ContextLens)
}

// EvaluateExprSourceContext evaluates with an explicit validation context.
func EvaluateExprSourceContext(parent Population, table []Row, expr Expr, src ClosedRSXSource, ctx string) (ExprResult, error) {
	if err := expr.validateContext(true, ctx); err != nil {
		return ExprResult{}, err
	}
	clauses := expr.Flatten()
	if err := requireClosedRSX(clauses, src); err != nil {
		return ExprResult{}, err
	}
	if err := requireCoordinatesAttached(table, clauses); err != nil {
		return ExprResult{}, err
	}
	parentIdx := make([]int, 0, len(parent.Members))
	for _, member := range parent.Members {
		row, err := rowAt(table, member)
		if err != nil {
			return ExprResult{}, err
		}
		parentIdx = append(parentIdx, row.Index)
	}

	nodePass := map[string][]int{}
	evalCount := 0
	for _, idx := range parentIdx {
		cache := map[string]string{}
		if _, err := evalNode(expr, "r", table[idx], src, cache, &evalCount); err != nil {
			return ExprResult{}, err
		}
		collectPass(expr, "r", table[idx], src, cache, nodePass)
	}

	passIdx := nodePass["r"]
	pass := refsOf(table, passIdx)
	nodes := reportNodes(expr, "r", table, nodePass)
	base, err := pictureBase(table, parentIdx, clauses, src)
	if err != nil {
		return ExprResult{}, err
	}
	return ExprResult{
		Result: Result{
			Pass: pass, Population: len(parent.Members), LensPass: len(pass),
			base: base, rows: table, parent: parentIdx,
		},
		Nodes: nodes,
	}, nil
}

func pictureBase(table []Row, parent []int, clauses []Clause, src ClosedRSXSource) (map[string][]int, error) {
	keys := map[string]struct{}{}
	for _, clause := range clauses {
		keys[clause.key()] = struct{}{}
	}
	base := map[string][]int{}
	for key := range keys {
		idx, err := filter(table, parent, clauses, key, src)
		if err != nil {
			return nil, err
		}
		base[key] = idx
	}
	return base, nil
}

func refsOf(table []Row, idx []int) []StarRef {
	out := make([]StarRef, len(idx))
	for i, n := range idx {
		out[i] = table[n].Ref()
	}
	return out
}

func leafCacheKey(c Clause) string {
	return leafID(c)
}

func evalLeaf(c Clause, row Row, src ClosedRSXSource, cache map[string]string, evalCount *int) (string, error) {
	key := leafCacheKey(c)
	if v, ok := cache[key]; ok {
		return v, nil
	}
	*evalCount++
	verdict, _, err := c.explainSource(row, src)
	if err != nil {
		return "", err
	}
	cache[key] = verdict
	return verdict, nil
}

func evalNode(n Expr, path string, row Row, src ClosedRSXSource, cache map[string]string, evalCount *int) (string, error) {
	if n.isLeaf() {
		return evalLeaf(*n.Clause, row, src, cache, evalCount)
	}
	if len(n.Children) == 0 {
		return VerdictPass, nil
	}
	anyPass, anyFail, anyUnavail := false, false, false
	for i := range n.Children {
		v, err := evalNode(n.Children[i], path+"."+itoa(i), row, src, cache, evalCount)
		if err != nil {
			return "", err
		}
		switch v {
		case VerdictPass:
			anyPass = true
		case VerdictFail:
			anyFail = true
		default:
			anyUnavail = true
		}
	}
	if n.Op == OpAllOf {
		if anyFail {
			return VerdictFail, nil
		}
		if anyUnavail {
			return VerdictUnavailable, nil
		}
		return VerdictPass, nil
	}
	if anyPass {
		return VerdictPass, nil
	}
	if anyUnavail {
		return VerdictUnavailable, nil
	}
	return VerdictFail, nil
}

func collectPass(n Expr, path string, row Row, src ClosedRSXSource, cache map[string]string, out map[string][]int) {
	dummy := 0
	v, err := evalNode(n, path, row, src, cache, &dummy)
	if err == nil && v == VerdictPass {
		out[path] = append(out[path], row.Index)
	}
	if n.isGroup() {
		for i := range n.Children {
			collectPass(n.Children[i], path+"."+itoa(i), row, src, cache, out)
		}
	}
}

func reportNodes(n Expr, path string, table []Row, nodePass map[string][]int) []NodeReport {
	rep := NodeReport{ID: n.ID, Path: path, Count: len(nodePass[path]), Pass: refsOf(table, nodePass[path])}
	if n.isLeaf() {
		c := *n.Clause
		rep.Clause = &c
	} else {
		rep.Op = n.Op
		if n.Op == OpAnyOf && len(n.Children) == 2 {
			a := starSet(nodePass[path+".0"])
			b := starSet(nodePass[path+".1"])
			shared, first, second := 0, 0, 0
			for idx := range a {
				if b[idx] {
					shared++
				} else {
					first++
				}
			}
			for idx := range b {
				if !a[idx] {
					second++
				}
			}
			rep.HasPair = true
			rep.Shared = shared
			rep.FirstOnly = first
			rep.SecondOnly = second
			rep.Union = shared + first + second
		}
	}
	out := []NodeReport{rep}
	if n.isGroup() {
		for i := range n.Children {
			out = append(out, reportNodes(n.Children[i], path+"."+itoa(i), table, nodePass)...)
		}
	}
	return out
}

func starSet(idx []int) map[int]bool {
	out := map[int]bool{}
	for _, i := range idx {
		out[i] = true
	}
	return out
}

func itoa(n int) string {
	return fmt.Sprintf("%d", n)
}

// NodeExplain is one expression node's verdict for one candidate.
type NodeExplain struct {
	ID     string  `json:"id,omitempty"`
	Path   string  `json:"path"`
	Op     string  `json:"op,omitempty"`
	Clause *Clause `json:"clause,omitempty"`
	Result string  `json:"result"`
}

// ExplainExpr reports the root verdict and each leaf clause view.
func ExplainExpr(row Row, expr Expr, src ClosedRSXSource) (string, []ClauseView, error) {
	root, views, _, err := ExplainExprContext(row, expr, src, ContextLens)
	return root, views, err
}

// ExplainExprContext explains one candidate under an explicit validation context.
func ExplainExprContext(row Row, expr Expr, src ClosedRSXSource, ctx string) (string, []ClauseView, []NodeExplain, error) {
	if err := expr.validateContext(true, ctx); err != nil {
		return "", nil, nil, err
	}
	clauses := expr.Flatten()
	if err := requireClosedRSX(clauses, src); err != nil {
		return "", nil, nil, err
	}
	cache := map[string]string{}
	n := 0
	root, err := evalNode(expr, "r", row, src, cache, &n)
	if err != nil {
		return "", nil, nil, err
	}
	views, err := ExplainSource(row, clauses, src)
	if err != nil {
		return "", nil, nil, err
	}
	nodes, err := explainNodes(expr, "r", row, src, cache)
	if err != nil {
		return "", nil, nil, err
	}
	return root, views, nodes, nil
}

func explainNodes(n Expr, path string, row Row, src ClosedRSXSource, cache map[string]string) ([]NodeExplain, error) {
	dummy := 0
	result, err := evalNode(n, path, row, src, cache, &dummy)
	if err != nil {
		return nil, err
	}
	rep := NodeExplain{ID: n.ID, Path: path, Result: result}
	if n.isLeaf() {
		c := *n.Clause
		rep.Clause = &c
	} else {
		rep.Op = n.Op
	}
	out := []NodeExplain{rep}
	if n.isGroup() {
		for i := range n.Children {
			kids, err := explainNodes(n.Children[i], path+"."+itoa(i), row, src, cache)
			if err != nil {
				return nil, err
			}
			out = append(out, kids...)
		}
	}
	return out, nil
}

// CombineVerdict is the three-valued group rule.
func CombineVerdict(op string, kids []string) (string, error) {
	if op != OpAllOf && op != OpAnyOf {
		return "", fmt.Errorf("starlens: group op %q", op)
	}
	if len(kids) == 0 {
		return "", fmt.Errorf("starlens: empty group")
	}
	anyPass, anyFail, anyUnavail := false, false, false
	for _, v := range kids {
		switch v {
		case VerdictPass:
			anyPass = true
		case VerdictFail:
			anyFail = true
		case VerdictUnavailable:
			anyUnavail = true
		default:
			return "", fmt.Errorf("starlens: verdict %q", v)
		}
	}
	if op == OpAllOf {
		if anyFail {
			return VerdictFail, nil
		}
		if anyUnavail {
			return VerdictUnavailable, nil
		}
		return VerdictPass, nil
	}
	if anyPass {
		return VerdictPass, nil
	}
	if anyUnavail {
		return VerdictUnavailable, nil
	}
	return VerdictFail, nil
}
