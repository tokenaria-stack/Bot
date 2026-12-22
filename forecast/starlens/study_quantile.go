package starlens

import (
	"math"
	"sort"
)

type quantilePlan struct {
	QuantileCount  int
	EffectiveBins  int
	BinMap         []int
	Edges          []float64
	CollapsedEdges int
	Omit           bool
}

func discoveryRank(sorted []float64, p float64) float64 {
	n := len(sorted)
	if n == 0 {
		return 0
	}
	i := int(math.Floor(float64(n-1) * p))
	if i < 0 {
		i = 0
	}
	if i >= n {
		i = n - 1
	}
	return sorted[i]
}

func buildQuantilePlan(values []float64, k int) quantilePlan {
	plan := quantilePlan{
		QuantileCount: k,
		BinMap:        make([]int, k),
	}
	if k < 2 || len(values) == 0 {
		plan.Omit = true
		return plan
	}
	sorted := append([]float64(nil), values...)
	sort.Float64s(sorted)
	orig := make([]float64, k-1)
	for i := 0; i < k-1; i++ {
		orig[i] = discoveryRank(sorted, float64(i+1)/float64(k))
	}
	edges := make([]float64, 0, len(orig))
	for _, e := range orig {
		if len(edges) == 0 || e > edges[len(edges)-1] {
			edges = append(edges, e)
		}
	}
	if len(edges) == 0 {
		plan.Omit = true
		return plan
	}
	// Original bin 0 is (-inf, orig[0]]. Original bin b (1..k-2) is
	// (orig[b-1], orig[b]]; its right edge orig[b] maps to that unique edge.
	// Original last bin is (orig[k-2], +inf].
	plan.BinMap[0] = 0
	for b := 1; b < k-1; b++ {
		plan.BinMap[b] = firstUniqueEdgeIndex(edges, orig[b])
	}
	plan.BinMap[k-1] = len(edges)
	plan.Edges = edges
	plan.EffectiveBins = len(edges) + 1
	plan.CollapsedEdges = (k - 1) - len(edges)
	return plan
}

func firstUniqueEdgeIndex(edges []float64, v float64) int {
	for i, e := range edges {
		if v <= e {
			return i
		}
	}
	if len(edges) == 0 {
		return 0
	}
	return len(edges) - 1
}

// assignEffectiveBin uses right-closed interiors: v <= edge[i] → bin i.
// Last bin is v > last edge.
func assignEffectiveBin(v float64, edges []float64) int {
	for i, e := range edges {
		if v <= e {
			return i
		}
	}
	return len(edges)
}

func binBounds(edges []float64, i int) (lo, hi *float64, openLow, openHigh bool) {
	n := len(edges)
	if n == 0 {
		return nil, nil, true, true
	}
	if i <= 0 {
		h := edges[0]
		return nil, &h, true, false
	}
	if i >= n {
		l := edges[n-1]
		return &l, nil, true, true
	}
	l := edges[i-1]
	h := edges[i]
	return &l, &h, true, false
}
