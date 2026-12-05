package market

import (
	"trading_bot/data"
	"trading_bot/exchange"
)

// NavigatorUsesPriceIsland is native V1 catalog ∪ live 1s. 5s–45s and 2h+ stay out.
func NavigatorUsesPriceIsland(interval string) bool {
	return NavigatorUsesHistoricalBootstrap(interval) || exchange.IsLiveSecond(interval)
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
