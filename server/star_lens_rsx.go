package server

import (
	"fmt"
	"sync"

	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/forecast/starlens"
	"trading_bot/indicators"
	"trading_bot/market"
)

// lensRSXCache is one shared certified RSX replay for Fast/Steps/Div HTTP.
// Identity is market + certified span + interval + research RSX fingerprint.
// There is no kline content-version token; repaired bytes inside the same
// span bounds would reuse this entry until process restart.
type lensRSXCache struct {
	mu     sync.Mutex
	series map[string]starlens.ClosedRSXSeries
}

func newLensRSXCache() *lensRSXCache {
	return &lensRSXCache{series: map[string]starlens.ClosedRSXSeries{}}
}

var lensRSX = newLensRSXCache()

func lensSourceFor(clauses []starlens.Clause) starlens.ClosedRSXSource {
	if !starlens.ClausesNeedClosedRSX(clauses) {
		return nil
	}
	return lensRSX
}

func lensRSXCacheIdentity(interval string) (string, error) {
	return lensRSXCacheKey(interval, market.ResearchRSXSettings())
}

func lensRSXCacheKey(interval string, settings market.RSXSettings) (string, error) {
	span, ok := market.StarResearchKlineSpan(interval)
	if !ok {
		return "", fmt.Errorf("star lens: interval %s", interval)
	}
	mk := market.ResearchMarketKey()
	return fmt.Sprintf("%s|%s|%s|%s|%d|%d|%d|%s",
		mk.Venue, mk.Instrument, mk.Contract, interval,
		span.FirstOpen, span.LastOpen, span.AsOf,
		researchRSXSettingsFingerprint(settings)), nil
}

func researchRSXSettingsFingerprint(s market.RSXSettings) string {
	n := market.NormalizeRSXSettings(s)
	return fmt.Sprintf("L%d|Sig%d|Lb%d|src=%s|R%d|prd=%g|od=%g|pet=%g|oet=%g",
		n.Length, n.SignalLength, n.DivLookback, n.Source, n.PivotRadius,
		n.MinPriceDeltaRatio, n.MinOscDelta, n.PriceEqualTolerance, n.OscEqualTolerance)
}

func (c *lensRSXCache) Series(interval string) (starlens.ClosedRSXSeries, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	id, err := lensRSXCacheIdentity(interval)
	if err != nil {
		return starlens.ClosedRSXSeries{}, err
	}
	if s, ok := c.series[id]; ok {
		return s, nil
	}
	s, err := loadCertifiedClosedRSX(interval)
	if err != nil {
		return starlens.ClosedRSXSeries{}, err
	}
	starlens.AttachFractalDivIndex(&s, market.ResearchRSXSettings())
	c.series[id] = s
	return s, nil
}

func loadCertifiedClosedRSX(interval string) (starlens.ClosedRSXSeries, error) {
	span, ok := market.StarResearchKlineSpan(interval)
	if !ok {
		return starlens.ClosedRSXSeries{}, fmt.Errorf("star lens: interval %s", interval)
	}
	key := market.ResearchMarketKey()
	rows, err := data.LoadKlines(key.Instrument, interval, span.FirstOpen, span.LastOpen, 0)
	if err != nil {
		return starlens.ClosedRSXSeries{}, err
	}
	klines := exchange.KlinesFromDataCandles(rows)
	if len(klines) == 0 {
		return starlens.ClosedRSXSeries{}, fmt.Errorf("star lens: no %s klines", interval)
	}
	if data.IsFormingCloseTime(klines[len(klines)-1].CloseTime, span.AsOf) {
		klines = klines[:len(klines)-1]
	}
	if len(klines) == 0 {
		return starlens.ClosedRSXSeries{}, fmt.Errorf("star lens: empty %s klines", interval)
	}
	if klines[0].OpenTime != span.FirstOpen || klines[len(klines)-1].OpenTime != span.LastOpen {
		return starlens.ClosedRSXSeries{}, fmt.Errorf("star lens: %s span %d..%d", interval, klines[0].OpenTime, klines[len(klines)-1].OpenTime)
	}
	got, err := market.ReplayClosedRSX(klines, interval)
	if err != nil {
		return starlens.ClosedRSXSeries{}, err
	}
	settings := market.ResearchRSXSettings()
	prices := make([]float64, len(klines))
	for i, k := range klines {
		prices[i] = market.RSXSourcePrice(k.High, k.Low, k.Close, settings.Source)
	}
	facts := indicators.FractalFacts(prices, got.RSX, got.Opens, market.FractalScanConfigFromSettings(settings))
	if facts == nil {
		facts = []indicators.IndicatorFactEvent{}
	}
	return starlens.ClosedRSXSeries{
		Opens:        got.Opens,
		Closes:       got.Closes,
		RSX:          got.RSX,
		BarHigh:      got.BarHigh,
		BarLow:       got.BarLow,
		BarClose:     got.BarClose,
		Prices:       prices,
		FractalFacts: facts,
	}, nil
}
