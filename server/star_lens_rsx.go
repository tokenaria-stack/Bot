package server

import (
	"fmt"
	"sync"

	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/forecast/starlens"
	"trading_bot/market"
)

// lensRSXCache is one shared certified RSX replay for Fast/Steps HTTP.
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

func (c *lensRSXCache) Series(interval string) (starlens.ClosedRSXSeries, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if s, ok := c.series[interval]; ok {
		return s, nil
	}
	s, err := loadCertifiedClosedRSX(interval)
	if err != nil {
		return starlens.ClosedRSXSeries{}, err
	}
	c.series[interval] = s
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
	return starlens.ClosedRSXSeries{Opens: got.Opens, Closes: got.Closes, RSX: got.RSX}, nil
}
