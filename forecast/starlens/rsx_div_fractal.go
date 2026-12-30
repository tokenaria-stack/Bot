package starlens

import (
	"fmt"
	"sort"

	"trading_bot/indicators"
	"trading_bot/market"
)

const rsxDivFractalVersion = "rsx-div-fractal-v1"

const (
	fractalListABull = 0
	fractalListABear = 1
	fractalListBBull = 2
	fractalListBBear = 3
	fractalListCBull = 4
	fractalListCBear = 5
	fractalListCount = 6
)

type fractalDivHit struct {
	ConfirmIdx int
	Event      indicators.IndicatorFactEvent
	PriceP1    float64
	OscP1      float64
}

type fractalDivIndex struct {
	lists [fractalListCount][]fractalDivHit
}

func (c Clause) isFractalDiv() bool {
	return c.Kind == KindRSXDivFractalA || c.Kind == KindRSXDivFractalB || c.Kind == KindRSXDivFractalC
}

func (c Clause) validateFractalDiv() error {
	if !validEventInterval(c.Interval) {
		return fmt.Errorf("starlens: interval %q", c.Interval)
	}
	if c.N < 1 {
		return fmt.Errorf("starlens: n %d", c.N)
	}
	return nil
}

func fractalPatternForKind(kind string) string {
	switch kind {
	case KindRSXDivFractalA:
		return indicators.FactPatternClassA
	case KindRSXDivFractalB:
		return indicators.FactPatternClassB
	case KindRSXDivFractalC:
		return indicators.FactPatternClassC
	default:
		return ""
	}
}

func fractalDirForPolarity(dir string) string {
	if dir == "bull" {
		return indicators.FactDirBullish
	}
	return indicators.FactDirBearish
}

func fractalListSlot(pattern, dir string) int {
	base := -1
	switch pattern {
	case indicators.FactPatternClassA:
		base = fractalListABull
	case indicators.FactPatternClassB:
		base = fractalListBBull
	case indicators.FactPatternClassC:
		base = fractalListCBull
	}
	if base < 0 {
		return -1
	}
	switch dir {
	case indicators.FactDirBullish:
		return base
	case indicators.FactDirBearish:
		return base + 1
	default:
		return -1
	}
}

// fractalDivVerdict uses production FractalFacts prepared once on the certified
// series. The newest matching event with confirmation index E <= T wins. Age
// uses ConfirmedAt. An ineligible newer event is not replaced by an older match.
func (c Clause) fractalDivVerdict(row Row, src ClosedRSXSource) (string, *ExtremeEvent, error) {
	if src == nil {
		return "", nil, fmt.Errorf("starlens: closed rsx source is required")
	}
	series, err := src.Series(c.Interval)
	if err != nil {
		return "", nil, err
	}
	if !fractalSeriesOK(series) {
		return VerdictUnavailable, nil, nil
	}
	dir, ok := polarityFromSide(row.Side)
	if !ok {
		return VerdictUnavailable, nil, nil
	}
	closeMs, err := consumerCloseMs(row)
	if err != nil {
		return "", nil, err
	}
	t := market.LatestCloseIndex(series.Closes, closeMs)
	if t < 0 {
		return VerdictUnavailable, nil, nil
	}
	if !rsxOK(series.RSX[t]) {
		return VerdictUnavailable, nil, nil
	}
	settings := market.ResearchRSXSettings()
	cfg := market.FractalScanConfigFromSettings(settings)
	if t < cfg.PivotRadius*2 {
		return VerdictUnavailable, nil, nil
	}
	idx := series.fractalIndex(settings)
	slot := fractalListSlot(fractalPatternForKind(c.Kind), fractalDirForPolarity(dir))
	if slot < 0 {
		return VerdictUnavailable, nil, nil
	}
	hit, found := newestFractalAtOrBefore(idx.lists[slot], t)
	if !found {
		return VerdictFail, nil, nil
	}
	age := t - hit.ConfirmIdx
	rec := packFractalDivHit(series, hit, dir, t, c)
	if !eventAgeEligible(age, c.N) {
		return VerdictFail, rec, nil
	}
	return VerdictPass, rec, nil
}

func fractalSeriesOK(s ClosedRSXSeries) bool {
	n := len(s.Opens)
	if n == 0 || len(s.Closes) != n || len(s.RSX) != n {
		return false
	}
	if len(s.Prices) == n {
		return true
	}
	return len(s.BarHigh) == n && len(s.BarLow) == n && len(s.BarClose) == n
}

// AttachFractalDivIndex prepares class/direction confirmation lists once on s.
func AttachFractalDivIndex(s *ClosedRSXSeries, settings market.RSXSettings) {
	if s == nil {
		return
	}
	_ = s.fractalIndex(settings)
}

func (s *ClosedRSXSeries) fractalIndex(settings market.RSXSettings) *fractalDivIndex {
	if s.fractalPrep == nil {
		s.fractalPrep = &fractalDivPrep{}
	}
	s.fractalPrep.once.Do(func() {
		s.fractalPrep.idx = buildFractalDivIndex(*s, settings)
	})
	return s.fractalPrep.idx
}

func buildFractalDivIndex(s ClosedRSXSeries, settings market.RSXSettings) *fractalDivIndex {
	facts := s.FractalFacts
	if facts == nil {
		prices := fractalPrices(s, settings.Source)
		facts = indicators.FractalFacts(prices, s.RSX, s.Opens, market.FractalScanConfigFromSettings(settings))
	}
	cfg := market.FractalScanConfigFromSettings(settings)
	prices := fractalPrices(s, settings.Source)
	out := &fractalDivIndex{}
	for _, ev := range facts {
		if ev.Source != indicators.FactSourceRSXFractalDiv {
			continue
		}
		slot := fractalListSlot(ev.Pattern, ev.Direction)
		if slot < 0 {
			continue
		}
		ci := confirmIndex(s.Opens, ev.ConfirmedAt)
		if ci < 0 {
			continue
		}
		hit := fractalDivHit{ConfirmIdx: ci, Event: ev}
		p2 := confirmIndex(s.Opens, ev.AnchorAt)
		if p2 >= 0 {
			high := ev.Direction == indicators.FactDirBearish
			p1 := indicators.PreviousRSXFractalPivot(s.RSX, p2, cfg.PivotRadius, cfg.Lookback, high)
			if p1 >= 0 && p1 < len(prices) {
				hit.PriceP1 = prices[p1]
				hit.OscP1 = s.RSX[p1]
			}
		}
		out.lists[slot] = append(out.lists[slot], hit)
	}
	for i := range out.lists {
		sort.SliceStable(out.lists[i], func(a, b int) bool {
			return out.lists[i][a].ConfirmIdx < out.lists[i][b].ConfirmIdx
		})
	}
	return out
}

func confirmIndex(opens []int64, ms int64) int {
	i := sort.Search(len(opens), func(i int) bool { return opens[i] >= ms })
	if i < len(opens) && opens[i] == ms {
		return i
	}
	return -1
}

func newestFractalAtOrBefore(list []fractalDivHit, t int) (fractalDivHit, bool) {
	i := sort.Search(len(list), func(i int) bool { return list[i].ConfirmIdx > t })
	if i == 0 {
		return fractalDivHit{}, false
	}
	return list[i-1], true
}

func fractalPrices(s ClosedRSXSeries, source string) []float64 {
	if len(s.Prices) == len(s.Opens) {
		return s.Prices
	}
	out := make([]float64, len(s.Opens))
	for i := range s.Opens {
		out[i] = market.RSXSourcePrice(s.BarHigh[i], s.BarLow[i], s.BarClose[i], source)
	}
	return out
}

func packFractalDivHit(series ClosedRSXSeries, hit fractalDivHit, dir string, t int, c Clause) *ExtremeEvent {
	ev := hit.Event
	e := hit.ConfirmIdx
	rec := &ExtremeEvent{
		Version:     rsxDivFractalVersion,
		Interval:    c.Interval,
		Direction:   dir,
		N:           c.N,
		ExtremeAt:   ev.ConfirmedAt,
		AnchorAt:    ev.AnchorAt,
		ConfirmedAt: ev.ConfirmedAt,
		Pattern:     ev.Pattern,
		Age:         t - e,
		Settings:    ExtremeSettings{N: c.N},
		OscP2:       ev.AnchorValue,
		PriceP2:     ev.AnchorPrice,
		PriceP1:     hit.PriceP1,
		OscP1:       hit.OscP1,
	}
	if e < len(series.Opens) {
		rec.ValidFromAt = series.Opens[e]
	}
	if e+c.N < len(series.Opens) {
		rec.ValidToAt = series.Opens[e+c.N]
	}
	return rec
}
