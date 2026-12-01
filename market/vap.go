package market

import (
	"fmt"
	"math"
	"sort"

	"trading_bot/exchange"
)

// vap-contract:base-uniform-v1 — estimated Volume-at-Price from closed OHLCV bars.
// Uniform overlap allocation is an approximation, not trade-level VAP.

const (
	vapDefaultRows      = 24
	vapDefaultVAPercent = 70.0
	vapContractID       = "vap-contract:base-uniform-v1"
)

// VAPBinning selects price-bin construction.
type VAPBinning string

const (
	VAPBinningLinear VAPBinning = "linear"
	VAPBinningLog    VAPBinning = "log"
)

// VAPSpec is the calculation request. Zero Rows / VAPercent / Binning apply defaults.
type VAPSpec struct {
	Symbol       string
	CalcInterval string
	RangeStartMs int64 // inclusive wall-time bound
	RangeEndMs   int64 // exclusive wall-time bound
	AsOfMs       int64 // if > 0, require CloseTime <= AsOfMs; 0 disables
	Rows         int
	Binning      VAPBinning
	VAPercent    float64
}

// VAPResult is the deterministic profile for a future FRVP renderer.
// POCIndex == -1 means markers omitted (empty or zero total volume).
type VAPResult struct {
	Contract     string     `json:"contract"`
	Low          float64    `json:"low"`
	High         float64    `json:"high"`
	Rows         int        `json:"rows"`
	BinLow       []float64  `json:"binLow"`
	BinHigh      []float64  `json:"binHigh"`
	Volume       []float64  `json:"volume"`
	POCIndex     int        `json:"pocIndex"`
	POCPrice     float64    `json:"pocPrice"`
	VAH          float64    `json:"vah"`
	VAL          float64    `json:"val"`
	TotalVolume  float64    `json:"totalVolume"`
	VAPercent    float64    `json:"vaPercent"`
	CalcInterval string     `json:"calcInterval"`
	Symbol       string     `json:"symbol"`
	BarCount     int        `json:"barCount"`
	Binning      VAPBinning `json:"binning"`
}

// ComputeVAP builds a BaseVolume profile from closed canonical bars.
//
// Range predicate (frozen):
//
//	selected iff CloseTime <= AsOfMs (when AsOfMs > 0)
//	         and OpenTime < RangeEndMs
//	         and CloseTime >= RangeStartMs
//
// i.e. closed candle span [OpenTime, CloseTime] overlaps half-open
// wall range [RangeStartMs, RangeEndMs). Duplicate OpenTime: last wins.
// Bars are processed in OpenTime ascending order after dedupe.
func ComputeVAP(bars []exchange.Kline, spec VAPSpec) (VAPResult, error) {
	spec, err := normalizeVAPSpec(spec)
	if err != nil {
		return VAPResult{}, err
	}

	selected, err := selectVAPBars(bars, spec)
	if err != nil {
		return VAPResult{}, err
	}

	out := VAPResult{
		Contract:     vapContractID,
		POCIndex:     -1,
		VAPercent:    spec.VAPercent,
		CalcInterval: spec.CalcInterval,
		Symbol:       spec.Symbol,
		Binning:      spec.Binning,
		BarCount:     len(selected),
	}
	if len(selected) == 0 {
		return out, nil
	}

	globalLow, globalHigh := selected[0].Low, selected[0].High
	var inputVol float64
	for _, k := range selected {
		if !finitePrice(k.Open) || !finitePrice(k.High) || !finitePrice(k.Low) || !finitePrice(k.Close) {
			return VAPResult{}, fmt.Errorf("vap: non-finite OHLC at open_time=%d", k.OpenTime)
		}
		if k.High < k.Low {
			return VAPResult{}, fmt.Errorf("vap: High < Low at open_time=%d", k.OpenTime)
		}
		if !finitePrice(k.Volume) || k.Volume < 0 {
			return VAPResult{}, fmt.Errorf("vap: invalid Volume at open_time=%d", k.OpenTime)
		}
		if k.Low < globalLow {
			globalLow = k.Low
		}
		if k.High > globalHigh {
			globalHigh = k.High
		}
		inputVol += k.Volume
	}
	if globalHigh < globalLow {
		return out, nil
	}

	rows := spec.Rows
	if globalHigh == globalLow {
		rows = 1
	}

	if spec.Binning == VAPBinningLog {
		if globalLow <= 0 || globalHigh <= 0 {
			return VAPResult{}, fmt.Errorf("vap: log binning requires strictly positive prices (low=%g high=%g)", globalLow, globalHigh)
		}
	}

	binLow, binHigh, err := buildVAPBins(globalLow, globalHigh, rows, spec.Binning)
	if err != nil {
		return VAPResult{}, err
	}

	vol := make([]float64, rows)
	for _, k := range selected {
		allocateUniformOverlap(vol, binLow, binHigh, k.Low, k.High, k.Volume)
	}

	var sumBins float64
	for _, v := range vol {
		sumBins += v
	}
	if !exchange.VolumeFloatEqual(sumBins, inputVol) {
		return VAPResult{}, fmt.Errorf("vap: volume conservation failed: bins=%g input=%g", sumBins, inputVol)
	}

	out.Low = globalLow
	out.High = globalHigh
	out.Rows = rows
	out.BinLow = binLow
	out.BinHigh = binHigh
	out.Volume = vol
	out.TotalVolume = sumBins

	if sumBins == 0 {
		return out, nil
	}

	poc := pocIndex(vol)
	out.POCIndex = poc
	out.POCPrice = 0.5 * (binLow[poc] + binHigh[poc]) // arithmetic mid of price edges (linear and log)
	lo, hi := expandValueArea(vol, poc, spec.VAPercent/100*sumBins)
	out.VAL = binLow[lo]
	out.VAH = binHigh[hi]
	return out, nil
}

func normalizeVAPSpec(spec VAPSpec) (VAPSpec, error) {
	if spec.Rows == 0 {
		spec.Rows = vapDefaultRows
	}
	// Requested rows must be >= 2; degenerate Low==High collapses to 1 bin later.
	if spec.Rows < 2 {
		return VAPSpec{}, fmt.Errorf("vap: Rows must be >= 2 (got %d)", spec.Rows)
	}
	if spec.Binning == "" {
		spec.Binning = VAPBinningLinear
	}
	if spec.Binning != VAPBinningLinear && spec.Binning != VAPBinningLog {
		return VAPSpec{}, fmt.Errorf("vap: unsupported Binning %q", spec.Binning)
	}
	if spec.VAPercent == 0 {
		spec.VAPercent = vapDefaultVAPercent
	}
	if spec.VAPercent <= 0 || spec.VAPercent > 100 {
		return VAPSpec{}, fmt.Errorf("vap: VAPercent must be in (0,100] (got %g)", spec.VAPercent)
	}
	if spec.RangeEndMs <= spec.RangeStartMs {
		return VAPSpec{}, fmt.Errorf("vap: RangeEndMs must be > RangeStartMs")
	}
	return spec, nil
}

func selectVAPBars(bars []exchange.Kline, spec VAPSpec) ([]exchange.Kline, error) {
	byOpen := make(map[int64]exchange.Kline, len(bars))
	order := make([]int64, 0, len(bars))
	for _, k := range bars {
		if k.CloseTime < k.OpenTime {
			return nil, fmt.Errorf("vap: CloseTime < OpenTime at open_time=%d", k.OpenTime)
		}
		if spec.AsOfMs > 0 && k.CloseTime > spec.AsOfMs {
			continue
		}
		// Overlap of [OpenTime, CloseTime] with [RangeStartMs, RangeEndMs).
		if k.OpenTime >= spec.RangeEndMs || k.CloseTime < spec.RangeStartMs {
			continue
		}
		if _, seen := byOpen[k.OpenTime]; !seen {
			order = append(order, k.OpenTime)
		}
		byOpen[k.OpenTime] = k // last write wins
	}
	sort.Slice(order, func(i, j int) bool { return order[i] < order[j] })
	out := make([]exchange.Kline, 0, len(order))
	for _, ot := range order {
		out = append(out, byOpen[ot])
	}
	return out, nil
}

func buildVAPBins(low, high float64, rows int, binning VAPBinning) ([]float64, []float64, error) {
	binLow := make([]float64, rows)
	binHigh := make([]float64, rows)
	if rows == 1 || low == high {
		binLow[0] = low
		binHigh[0] = high
		return binLow, binHigh, nil
	}
	switch binning {
	case VAPBinningLinear:
		width := (high - low) / float64(rows)
		for i := 0; i < rows; i++ {
			binLow[i] = low + float64(i)*width
			if i == rows-1 {
				binHigh[i] = high
			} else {
				binHigh[i] = low + float64(i+1)*width
			}
		}
	case VAPBinningLog:
		lnL := math.Log(low)
		lnH := math.Log(high)
		width := (lnH - lnL) / float64(rows)
		for i := 0; i < rows; i++ {
			if i == 0 {
				binLow[i] = low
			} else {
				binLow[i] = math.Exp(lnL + float64(i)*width)
			}
			if i == rows-1 {
				binHigh[i] = high
			} else {
				binHigh[i] = math.Exp(lnL + float64(i+1)*width)
			}
		}
	default:
		return nil, nil, fmt.Errorf("vap: unsupported Binning %q", binning)
	}
	return binLow, binHigh, nil
}

func allocateUniformOverlap(vol, binLow, binHigh []float64, low, high, volume float64) {
	if volume == 0 {
		return
	}
	rows := len(vol)
	if high == low {
		idx := binIndexForPrice(low, binLow, binHigh)
		vol[idx] += volume
		return
	}
	r := high - low
	for i := 0; i < rows; i++ {
		// Length of [low,high] ∩ [binLow,binHigh]. Shared bin edges have
		// measure zero, so half-open vs closed interiors do not double-count.
		ov := intervalOverlapLen(low, high, binLow[i], binHigh[i])
		if ov > 0 {
			vol[i] += volume * (ov / r)
		}
	}
}

func intervalOverlapLen(a0, a1, b0, b1 float64) float64 {
	lo := math.Max(a0, b0)
	hi := math.Min(a1, b1)
	if hi <= lo {
		return 0
	}
	return hi - lo
}

func binIndexForPrice(price float64, binLow, binHigh []float64) int {
	n := len(binLow)
	if n == 0 {
		return 0
	}
	if price >= binHigh[n-1] {
		return n - 1
	}
	for i := 0; i < n-1; i++ {
		if price >= binLow[i] && price < binHigh[i] {
			return i
		}
	}
	return n - 1
}

func pocIndex(vol []float64) int {
	best := 0
	for i := 1; i < len(vol); i++ {
		if vol[i] > vol[best] {
			best = i
		}
	}
	return best
}

func expandValueArea(vol []float64, poc int, target float64) (lo, hi int) {
	lo, hi = poc, poc
	cum := vol[poc]
	for cum < target && (lo > 0 || hi < len(vol)-1) {
		var below, above float64
		hasBelow := lo > 0
		hasAbove := hi < len(vol)-1
		if hasBelow {
			below = vol[lo-1]
		}
		if hasAbove {
			above = vol[hi+1]
		}
		switch {
		case hasBelow && hasAbove:
			if below > above {
				lo--
				cum += below
			} else if above > below {
				hi++
				cum += above
			} else {
				// tie → lower-price side
				lo--
				cum += below
			}
		case hasBelow:
			lo--
			cum += below
		case hasAbove:
			hi++
			cum += above
		}
	}
	return lo, hi
}

func finitePrice(v float64) bool {
	return !math.IsNaN(v) && !math.IsInf(v, 0)
}
