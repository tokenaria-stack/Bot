package market

import (
	"time"

	"trading_bot/data"
	"trading_bot/exchange"
)

// navigatorNowMs is the closed-bar clock. Tests may replace it.
var navigatorNowMs = func() int64 { return time.Now().UnixMilli() }

// SetNavigatorNowMsForTest replaces the Cap clock. Pass nil to restore.
func SetNavigatorNowMsForTest(fn func() int64) {
	if fn == nil {
		navigatorNowMs = func() int64 { return time.Now().UnixMilli() }
		return
	}
	navigatorNowMs = fn
}

// EligibleClosedNavigatorKlines drops a forming last bar (Cap: CloseTime > 0 && now <= CloseTime).
// CloseTime == 0 is closed (unknown boundary — do not invent forming).
func EligibleClosedNavigatorKlines(klines []exchange.Kline, nowMs int64) []exchange.Kline {
	n := len(klines)
	if n == 0 {
		return klines
	}
	if nowMs <= 0 {
		nowMs = navigatorNowMs()
	}
	last := klines[n-1]
	if data.IsFormingCloseTime(last.CloseTime, nowMs) {
		return klines[:n-1]
	}
	return klines
}

func alignOscToKlines(vals []float64, n int) []float64 {
	if n <= 0 {
		return nil
	}
	if len(vals) == n {
		return vals
	}
	if len(vals) > n {
		return vals[len(vals)-n:]
	}
	out := make([]float64, n)
	copy(out[n-len(vals):], vals)
	return out
}

func closedNavigatorInputs(klines []exchange.Kline, rsx, woz []float64, nowMs int64) ([]exchange.Kline, []float64, []float64) {
	closed := EligibleClosedNavigatorKlines(klines, nowMs)
	n := len(closed)
	if n == 0 {
		return closed, nil, nil
	}
	return closed, alignOscToKlines(rsx, n), alignOscToKlines(woz, n)
}
