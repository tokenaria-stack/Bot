package starlens

import "testing"

func TestDiscoveryRankFixtures(t *testing.T) {
	sorted := []float64{1, 2, 3, 4, 5}
	if discoveryRank(sorted, 0.2) != 1 {
		t.Fatalf("p20 %v", discoveryRank(sorted, 0.2))
	}
	if discoveryRank(sorted, 0.5) != 3 {
		t.Fatalf("p50 %v", discoveryRank(sorted, 0.5))
	}
	if discoveryRank(sorted, 1) != 5 {
		t.Fatalf("p100 %v", discoveryRank(sorted, 1))
	}
}

func TestQuantileCollapseBinMap(t *testing.T) {
	values := []float64{1, 1, 1, 2, 3}
	plan := buildQuantilePlan(values, 5)
	if plan.Omit {
		t.Fatal("omit")
	}
	if len(plan.BinMap) != 5 {
		t.Fatalf("binMap %d", len(plan.BinMap))
	}
	if plan.EffectiveBins != len(plan.Edges)+1 {
		t.Fatalf("effective %d edges %d", plan.EffectiveBins, len(plan.Edges))
	}
	for _, m := range plan.BinMap {
		if m < 0 || m >= plan.EffectiveBins {
			t.Fatalf("map %v bins %d", plan.BinMap, plan.EffectiveBins)
		}
	}
	if assignEffectiveBin(plan.Edges[0], plan.Edges) != 0 {
		t.Fatal("right-closed first edge")
	}
}

func TestAssignRightClosed(t *testing.T) {
	edges := []float64{10, 20}
	if assignEffectiveBin(10, edges) != 0 {
		t.Fatal("v==e0")
	}
	if assignEffectiveBin(10.001, edges) != 1 {
		t.Fatal("just above e0")
	}
	if assignEffectiveBin(20, edges) != 1 {
		t.Fatal("v==e1")
	}
	if assignEffectiveBin(20.1, edges) != 2 {
		t.Fatal("last bin")
	}
}

func TestQuantileBinMapEqualInteriorEdge(t *testing.T) {
	// n=10 values yield orig edges 1,2,2,3 at p=0.2,0.4,0.6,0.8 (discovery rank).
	values := []float64{1, 1, 1, 2, 2, 2, 2, 3, 3, 3}
	plan := buildQuantilePlan(values, 5)
	if plan.Omit {
		t.Fatal("omit")
	}
	if len(plan.Edges) != 3 || plan.Edges[0] != 1 || plan.Edges[1] != 2 || plan.Edges[2] != 3 {
		t.Fatalf("edges %v", plan.Edges)
	}
	if plan.CollapsedEdges != 1 || plan.EffectiveBins != 4 {
		t.Fatalf("collapse %+v", plan)
	}
	want := []int{0, 1, 1, 2, 3}
	if len(plan.BinMap) != 5 {
		t.Fatalf("map len %v", plan.BinMap)
	}
	for i, w := range want {
		if plan.BinMap[i] != w {
			t.Fatalf("binMap %v want %v", plan.BinMap, want)
		}
	}
	if assignEffectiveBin(1, plan.Edges) != 0 {
		t.Fatal("first edge closed")
	}
	if assignEffectiveBin(2, plan.Edges) != 1 {
		t.Fatal("middle edge")
	}
	if assignEffectiveBin(3, plan.Edges) != 2 {
		t.Fatal("last interior edge")
	}
	if assignEffectiveBin(3.1, plan.Edges) != 3 {
		t.Fatal("last bin")
	}
	lo, hi, ol, oh := binBounds(plan.Edges, 0)
	if lo != nil || hi == nil || *hi != 1 || !ol || oh {
		t.Fatalf("first bounds %v %v %v %v", lo, hi, ol, oh)
	}
	lo, hi, ol, oh = binBounds(plan.Edges, 1)
	if lo == nil || hi == nil || *lo != 1 || *hi != 2 || !ol || oh {
		t.Fatalf("mid bounds")
	}
	lo, hi, ol, oh = binBounds(plan.Edges, 3)
	if lo == nil || *lo != 3 || hi != nil || !ol || !oh {
		t.Fatalf("last bounds %v %v %v %v", lo, hi, ol, oh)
	}
}

func TestAllEqualCollapse(t *testing.T) {
	plan := buildQuantilePlan([]float64{7, 7, 7, 7}, 5)
	if plan.Omit || len(plan.Edges) != 1 {
		t.Fatalf("%+v", plan)
	}
	if plan.CollapsedEdges != 3 {
		t.Fatalf("collapsed %d", plan.CollapsedEdges)
	}
	if plan.BinMap[0] != 0 || plan.BinMap[4] != 1 {
		t.Fatalf("map %v", plan.BinMap)
	}
}
