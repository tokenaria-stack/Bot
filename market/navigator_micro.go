package market

import (
	"trading_bot/data"
	"trading_bot/exchange"
)

// NavigatorUsesPriceIsland is native hist catalog (1m–1d except 1w/1M) ∪ live 1s ∪ sparse 5s–45s.
func NavigatorUsesPriceIsland(interval string) bool {
	return NavigatorUsesHistoricalBootstrap(interval) || exchange.IsLiveSecond(interval) || exchange.IsSparseSecondChild(interval)
}

var navigatorLoadMicroRange = func(symbol string, fromMs, toMs int64, n int) []exchange.Kline {
	return LoadMicroHistoryRange(symbol, fromMs, toMs, n)
}

// SetNavigatorLoadMicroRangeForTest replaces the 1s SQLite loader. Pass nil to restore.
func SetNavigatorLoadMicroRangeForTest(fn func(string, int64, int64, int) []exchange.Kline) {
	if fn == nil {
		navigatorLoadMicroRange = func(symbol string, fromMs, toMs int64, n int) []exchange.Kline {
			return LoadMicroHistoryRange(symbol, fromMs, toMs, n)
		}
		return
	}
	navigatorLoadMicroRange = fn
}

func loadNavigatorMicroRange(symbol string, fromMs, toMs int64, n int) []exchange.Kline {
	navCache.microLoads.Add(1)
	return navigatorLoadMicroRange(symbol, fromMs, toMs, n)
}

// NavigatorMicroLoadCount is how many 1s micro-range loads the island path made.
func NavigatorMicroLoadCount() int64 { return navCache.microLoads.Load() }

// LoadMicroHistoryRange reads closed 1s rows from micro_klines in [fromMs, toMs].
// No REST. No historical_klines. Sparse holes are kept. Frame overlay happens in buildIslandSeries.
func LoadMicroHistoryRange(symbol string, fromMs, toMs int64, maxBars int) []exchange.Kline {
	if maxBars <= 0 {
		maxBars = NavigatorMaxWindowBars
	}
	if toMs <= 0 {
		return nil
	}
	endMs := toMs
	rows, err := data.LoadMicroKlinesBeforeEnd(symbol, exchange.SecondTF, endMs, maxBars)
	if err != nil || len(rows) == 0 {
		return nil
	}
	ks := exchange.KlinesFromDataCandles(rows)
	ks = clipKlinesToOpenRange(ks, fromMs, toMs)
	if len(ks) > maxBars {
		ks = ks[len(ks)-maxBars:]
	}
	return ks
}

func navigatorSparseParentEndMs(childToMs int64, childTF string) int64 {
	ct, err := data.BarCloseTimeMs(childToMs, childTF)
	if err != nil || ct <= 0 {
		return childToMs
	}
	return ct
}

func sparseLookBehind1s(symbol string, firstParentOpen int64) *exchange.Kline {
	if firstParentOpen <= 0 {
		return nil
	}
	rows, err := data.LoadMicroKlinesBeforeEnd(symbol, exchange.SecondTF, firstParentOpen-1, 1)
	if err != nil || len(rows) == 0 {
		return nil
	}
	ks := exchange.KlinesFromDataCandles(rows)
	if len(ks) == 0 {
		return nil
	}
	k := ks[len(ks)-1]
	return &k
}

// LoadSparseSecondIslandSeries folds 1s micro history into event-confirmed child bars.
// Does not Cap-close. Forming children are omitted. Parent row count may exceed 9000.
func LoadSparseSecondIslandSeries(symbol, childTF string, fromMs, toMs int64, maxChild int) []exchange.Kline {
	if !exchange.IsSparseSecondChild(childTF) || toMs <= 0 {
		return nil
	}
	if maxChild <= 0 {
		maxChild = NavigatorMaxWindowBars
	}
	parentN, err := exchange.SparseSecondParentRows(maxChild, childTF)
	if err != nil || parentN < 1 {
		return nil
	}
	parentEnd := navigatorSparseParentEndMs(toMs, childTF)
	parents := loadNavigatorMicroRange(symbol, fromMs, parentEnd, parentN)
	if len(parents) == 0 {
		return nil
	}
	look := sparseLookBehind1s(symbol, parents[0].OpenTime)
	res, ferr := exchange.FoldSparseSecondParents(parents, childTF, look)
	if ferr != nil || len(res.Closed) == 0 {
		return nil
	}
	out := clipKlinesToOpenRange(res.Closed, fromMs, toMs)
	if len(out) > maxChild {
		out = out[len(out)-maxChild:]
	}
	return out
}
