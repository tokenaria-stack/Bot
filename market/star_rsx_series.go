package market

import (
	"fmt"

	"trading_bot/exchange"
)

// Certified Schema 3 kline span (closed bars). Not the live archive tip.
const (
	StarResearchAsOfMs       int64 = 1790342100000
	StarResearch15mFirstOpen int64 = 1567964700000
	StarResearch15mLastOpen  int64 = 1790341200000
	StarResearch1hFirstOpen  int64 = 1567962000000
	StarResearch1hLastOpen   int64 = 1790337600000
	StarResearch4hFirstOpen  int64 = 1567958400000
	StarResearch4hLastOpen   int64 = 1790323200000
	StarResearch1dFirstOpen  int64 = 1567900800000
	StarResearch1dLastOpen   int64 = 1790208000000
)

// StarResearchSpan is one certified closed-bar window for Lens RSX replay.
type StarResearchSpan struct {
	FirstOpen int64
	LastOpen  int64
	AsOf      int64
}

// StarResearchKlineSpan returns the Schema 3 A/B bounds for a Lens event interval.
func StarResearchKlineSpan(interval string) (StarResearchSpan, bool) {
	asOf := StarResearchAsOfMs
	switch interval {
	case "15m":
		return StarResearchSpan{StarResearch15mFirstOpen, StarResearch15mLastOpen, asOf}, true
	case "1h":
		return StarResearchSpan{StarResearch1hFirstOpen, StarResearch1hLastOpen, asOf}, true
	case "4h":
		return StarResearchSpan{StarResearch4hFirstOpen, StarResearch4hLastOpen, asOf}, true
	case "1d":
		return StarResearchSpan{StarResearch1dFirstOpen, StarResearch1dLastOpen, asOf}, true
	default:
		return StarResearchSpan{}, false
	}
}

// ClosedRSXSeries is oldest-first Jurik RSX aligned 1:1 with closed bar times.
type ClosedRSXSeries struct {
	Interval string
	Opens    []int64
	Closes   []int64
	RSX      []float64
}

// ReplayClosedRSX walks closed klines through the Schema 3 star replay
// (unexported replayStarSeries) with ResearchRSXSettings.
// The ring cap keeps bar 0. It does not apply IndicatorWarmupBars.
func ReplayClosedRSX(klines []exchange.Kline, interval string) (ClosedRSXSeries, error) {
	s, err := replayStarSeries(klines, interval, ResearchRSXSettings())
	if err != nil {
		return ClosedRSXSeries{}, err
	}
	if len(s.open) != len(klines) || len(s.rsx) != len(klines) || len(s.close) != len(klines) {
		return ClosedRSXSeries{}, fmt.Errorf("market: closed rsx %s length", interval)
	}
	return ClosedRSXSeries{
		Interval: interval,
		Opens:    s.open,
		Closes:   s.close,
		RSX:      s.rsx,
	}, nil
}

// LatestCloseIndex is the last series bar whose close is <= consumerClose.
// Missing / not-yet-closed HTF returns -1. It is not a SQLite gap.
func LatestCloseIndex(closes []int64, consumerClose int64) int {
	return latestCloseIndex(closes, consumerClose)
}
