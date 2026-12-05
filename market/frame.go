package market

import (
	"fmt"
	"sync"

	"trading_bot/core"
	"trading_bot/core/nodes"
	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/indicators"
)

const (
	patternWindowSize      = 20
	billWilliamsFractalWin = 2
	fractalATRFilterWindow = 5
	fractalATRMultiplier   = 1.0
)

// ChaosConfig holds configurable Trading Chaos indicator parameters.
type ChaosConfig struct {
	AOFastPeriod int
	AOSlowPeriod int
}

// Frame holds the full market state for one timeframe (klines, indicator
// engines, snapshot/restore). One map entry per TF: map[string]*Frame.
type Frame struct {
	mu                    sync.RWMutex
	klines                []exchange.Kline
	timeframe             string
	config                ChaosConfig
	volEngine             *VolatilityEngine
	zigzag                *indicators.ZigZag
	geometry              *geometryTracker
	ad                    *indicators.AD
	stoch                 *indicators.Stochastic
	ao                    *indicators.AO
	latestAO              float64
	fibEngine             *indicators.FibonacciEngine
	fibZones              []indicators.FibZone
	fibWaveStart          float64
	fibWaveEnd            float64
	fibWaveReady          bool
	redLineCrossGreenUp   bool
	redLineCrossGreenDown bool
	jurikValue            float64
	jurikIsRising         bool
	prevJurik             float64
	jurikPrevBar          float64
	prevAO                float64
	prevAOReady           bool
	adHistory             []float64
	wozduxVolumeSpikeUp   bool
	wozduxVolumeSpikeDown bool
	geometryBounceUp      bool
	geometryBounceDown    bool
	geometryTriangle      bool
	accumulationRising    bool
	distributionFalling   bool
	aoCrossZeroUp         bool
	aoCrossZeroDown       bool
	volatilityState       VolatilityState
	zigZagState           ZigZagState
	geometryState         GeometryState
	prevZigNode           indicators.ZigZagNode
	prevZigHas            bool
	rsxSettings           *RSXSettings
	// DataBus — единый реестр синхронизированных серий (владелец — только Frame).
	JurikLines        []float64
	WozduhRed         []float64
	WozduhGreen       []float64
	Annotations       []ChartAnnotation
	rsxTVFacts        []indicators.IndicatorFactEvent
	rstv              *indicators.RSTVState
	rsxZZFacts        []indicators.IndicatorFactEvent
	zzCollector       ZZDivFactCollector
	rsxFractalFacts   []indicators.IndicatorFactEvent
	rsxFractalPrices  []float64
	rsxFractalOsc     []float64
	rsxFractalOpens   []int64
	streamingSnap     streamingSnapshot
	mtfStates         map[string]*HTFState
	closeLines        []float64
	rsxPriceLines     []float64
	bulkReplayMode    bool
	dag               *core.DAGRunner
	wozduhDemand      nodes.WozduhMask
	rsxClientDemand   nodes.RSXWorkMask
	rsxForecastDemand nodes.RSXWorkMask
	rsxDemand         nodes.RSXWorkMask
	rsxApplied        nodes.RSXWorkMask
	tvEvals           int
	fractalEvals      int
	zzEvals           int
	rsxFactRevision   int
	rsxCoreRebuilds   int
	// lastCommittedOpenTime is the OpenTime of the most recently Save-committed bar
	// (streaming engines + DAG). Guards UpdateKlineTick's cross-bar handoff against
	// double-committing a bar already closed via isClosed==true (Jeweler Protocol: no double IIR pass).
	lastCommittedOpenTime int64
	// liveCommitted is the closed bars newly Save-committed during the last UpdateKlineTick
	// (explicit isClosed and/or implicit previous-bar commit), oldest-first.
	liveCommitted []exchange.Kline
}

// NewFrame loads the initial candle history into a protected store.
func NewFrame(history []exchange.Kline, timeframe string, config ChaosConfig) *Frame {
	copied := make([]exchange.Kline, len(history))
	copy(copied, history)

	a := &Frame{
		klines:    copied,
		timeframe: timeframe,
		config:    config,
	}
	a.warmupStreaming(copied)
	return a
}

// SetRSXSettings pins per-marker RSX config (backtest isolation). Call ReapplyRSXSettings after.
func (a *Frame) SetRSXSettings(settings RSXSettings) {
	a.mu.Lock()
	defer a.mu.Unlock()
	normalized := NormalizeRSXSettings(settings)
	a.rsxSettings = &normalized
}

func (a *Frame) effectiveRSXSettings() RSXSettings {
	if a.rsxSettings != nil {
		return *a.rsxSettings
	}
	return GetRSXSettings()
}

// ReapplyRSXSettings rebuilds RSX marker state and replays streaming engines after setting changes.
func (a *Frame) ReapplyRSXSettings() {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.replayStreamingLocked()
}

// ApplyBacktestRSXConfig pins RSX settings on this Frame for isolated replay (research/tests).
func (a *Frame) ApplyBacktestRSXConfig(settings RSXSettings) {
	a.mu.Lock()
	defer a.mu.Unlock()
	normalized := NormalizeRSXSettings(settings)
	a.rsxSettings = &normalized
	a.replayStreamingLocked()
}

// UpdateRSXScanConfig applies live engine settings via ChangeImpact (ADR-013).
// prev must be the settings snapshot from BEFORE ApplyRSXSettings committed.
//
// Invariant: DAG RSX is never mutated unless IndicatorReplay runs
// OnConfigChange and replayStreamingLocked in the same transaction.
func (a *Frame) UpdateRSXScanConfig(prev, next RSXSettings) {
	a.mu.Lock()
	defer a.mu.Unlock()

	normalized := NormalizeRSXSettings(next)
	// Live Frames follow engine SSOT (unpinned). Clear any stale pin.
	a.rsxSettings = nil

	switch RSXImpactOfChange(prev, normalized) {
	case ChangeImpactIndicatorReplay:
		if a.dag != nil {
			_ = a.dag.OnConfigChange("rsx", nodes.RSXNodeConfig{
				Length:       normalized.Length,
				SignalLength: normalized.SignalLength,
				Source:       normalized.Source,
			})
		}
		a.replayStreamingLocked()
	case ChangeImpactAnnotationOnly:
		a.rebuildRSXAnnotationsLocked()
	case ChangeImpactGraphReplay:
		// Reserved — B1 does not implement graph membership rebuild.
		fallthrough
	case ChangeImpactProjectionOnly:
		// No engine mutation.
	}
}

// LoadHistoricalKlines merges real exchange bars with the live RAM buffer (overlay wins on
// duplicate OpenTime), then replays streaming engines once.
// Callers must pass exchange-sourced bars only (FetchClosedRange / WS) — never synthetic fills.
//
// Mutex contract: frame.mu is a plain sync.Mutex (blocking wait, no timeout).
// UpdateKlineTick and LoadHistoricalKlines are the only writers; both call Lock once.
// replayStreamingLocked / evaluateTickLocked must never acquire mu — no re-entrant deadlock.
// While this runs, the WS data-feed goroutine blocks on Lock; OutCh (cap 1000) applies
// backpressure to the socket reader until hydrate completes.
func (a *Frame) LoadHistoricalKlines(klines []exchange.Kline) {
	a.mu.Lock()
	defer a.mu.Unlock()
	// Ingress SSOT: RAM live bars are WS-confirmed (Final) — REST backfill (Settled)
	// can add missing bars but never overwrite what the live feed already finalized.
	merged := exchange.MergeKlineSeries(klines, a.klines, exchange.AuthoritySettled, exchange.AuthorityFinal)
	if len(merged) > LiveKlineRAMCap {
		merged = merged[len(merged)-LiveKlineRAMCap:]
	}
	a.klines = merged
	a.replayStreamingLocked()
	a.alignAllDataBusToKlinesLocked()
}

// ReplaceWorkingKlines replaces the working set (derived view rebuild). Native
// REST backfill must keep using LoadHistoricalKlines (merge, WS-final wins).
func (a *Frame) ReplaceWorkingKlines(klines []exchange.Kline) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if capN := a.ramBarCap(); len(klines) > capN {
		klines = klines[len(klines)-capN:]
	}
	copied := make([]exchange.Kline, len(klines))
	copy(copied, klines)
	a.klines = copied
	a.replayStreamingLocked()
	a.alignAllDataBusToKlinesLocked()
}

// UpdateKline appends a new candle or overwrites the latest one for the same open time.
func (a *Frame) UpdateKline(k exchange.Kline) {
	a.UpdateKlineTick(k, false)
}

// UpdateKlineTick ingests a live or historical bar; isClosed is Binance k.x (bar finalized).
// OpenTime/CloseTime must already be Unix milliseconds (WS/REST C1 or SQLite ms).
// Debt #83 C2: no magnitude-based unit re-guess at Frame ingest.
func (a *Frame) UpdateKlineTick(k exchange.Kline, isClosed bool) {
	if k.CloseTime <= 0 && k.OpenTime > 0 && a.timeframe != "" {
		if ct, err := data.BarCloseTimeMs(k.OpenTime, a.timeframe); err == nil {
			k.CloseTime = ct
		}
	}

	a.mu.Lock()
	defer a.mu.Unlock()
	a.liveCommitted = a.liveCommitted[:0]

	if len(a.klines) == 0 {
		a.klines = append(a.klines, k)
		a.evalTick(k, 0, isClosed)
		if isClosed {
			a.lastCommittedOpenTime = k.OpenTime
			a.liveCommitted = append(a.liveCommitted, k)
		}
		return
	}

	lastIdx := len(a.klines) - 1
	last := a.klines[lastIdx]

	if k.OpenTime == last.OpenTime {
		a.klines[lastIdx] = k
		a.evalTick(k, lastIdx, isClosed)
		if isClosed && a.lastCommittedOpenTime != k.OpenTime {
			a.lastCommittedOpenTime = k.OpenTime
			a.liveCommitted = append(a.liveCommitted, k)
		} else if isClosed {
			a.lastCommittedOpenTime = k.OpenTime
		}
		return
	}

	if k.OpenTime > last.OpenTime {
		// Commit the previous bar into streaming snapshots before opening a new one —
		// unless it was already committed via isClosed==true (avoid double IIR pass).
		if last.OpenTime != a.lastCommittedOpenTime {
			a.evalTick(last, lastIdx, true)
			a.lastCommittedOpenTime = last.OpenTime
			a.liveCommitted = append(a.liveCommitted, last)
		}
		a.klines = append(a.klines, k)
		a.evalTick(k, len(a.klines)-1, isClosed)
		if isClosed {
			a.lastCommittedOpenTime = k.OpenTime
			a.liveCommitted = append(a.liveCommitted, k)
		}
		a.alignAllDataBusToKlinesLocked()
		a.trimKlinesToCapLocked()
		a.clampDataBusToKlinesLocked()
		return
	}

	// Out-of-order tick for an earlier period — drop.
	_ = isClosed
}

func (a *Frame) evalTick(k exchange.Kline, barIndex int, isClosed bool) {
	if a.bulkReplayMode {
		a.evaluateTickBulkChartLocked(k, barIndex, isClosed)
		return
	}
	a.evaluateTickLocked(k, barIndex, isClosed)
}

// evaluateTickBulkChartLocked is the chart cold replay path (DAG + facts only).
func (a *Frame) evaluateTickBulkChartLocked(k exchange.Kline, barIndex int, isClosed bool) {
	a.evaluateTickLocked(k, barIndex, isClosed)
}

// SetCurrentMTFState stores walk-forward HTF navigator state for scoring (keyed by interval).
// states is adopted by pointer-swap; callers must treat published HTFState values as read-only.
func (a *Frame) SetCurrentMTFState(states map[string]*HTFState) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.mtfStates = states
}

// MTFState returns walk-forward HTF state for one interval (nil when unavailable).
// Returned state is read-only; valid until the next SetCurrentMTFState.
func (a *Frame) MTFState(tf string) *HTFState {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.mtfStates[tf]
}

// MTFStates returns walk-forward HTF states keyed by interval (read-only view).
// Valid until the next SetCurrentMTFState on this marker.
func (a *Frame) MTFStates() map[string]*HTFState {
	a.mu.RLock()
	defer a.mu.RUnlock()
	if len(a.mtfStates) == 0 {
		return nil
	}
	return a.mtfStates
}

func (a *Frame) EffectiveRSXSettings() RSXSettings {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.effectiveRSXSettings()
}

// SetBulkReplayMode enables linear replay without per-bar snapshot restore/save (chart cold path).
func (a *Frame) SetBulkReplayMode(enabled bool) {
	a.mu.Lock()
	a.bulkReplayMode = enabled
	a.mu.Unlock()
}

// BarCount returns the number of klines held by the marker.
func (a *Frame) BarCount() int {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return len(a.klines)
}

// GetKlines returns a defensive copy of the stored candles.
func (a *Frame) GetKlines() []exchange.Kline {
	a.mu.RLock()
	defer a.mu.RUnlock()

	copied := make([]exchange.Kline, len(a.klines))
	copy(copied, a.klines)
	return copied
}

// LastCommittedOpenTime returns the OpenTime (ms) of the last Save-committed bar.
func (a *Frame) LastCommittedOpenTime() int64 {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.lastCommittedOpenTime
}

// LastCommittedKline copies the last Save-committed bar, if any.
func (a *Frame) LastCommittedKline() (exchange.Kline, bool) {
	a.mu.RLock()
	defer a.mu.RUnlock()
	if a.lastCommittedOpenTime == 0 {
		return exchange.Kline{}, false
	}
	for i := len(a.klines) - 1; i >= 0; i-- {
		if a.klines[i].OpenTime == a.lastCommittedOpenTime {
			return a.klines[i], true
		}
	}
	return exchange.Kline{}, false
}

// LiveCommittedKlines copies bars newly committed during the last UpdateKlineTick.
func (a *Frame) LiveCommittedKlines() []exchange.Kline {
	a.mu.RLock()
	defer a.mu.RUnlock()
	if len(a.liveCommitted) == 0 {
		return nil
	}
	out := make([]exchange.Kline, len(a.liveCommitted))
	copy(out, a.liveCommitted)
	return out
}

// ClosedNavigatorKlines returns lastCommitted closed bars that pass Navigator Cap.
func (a *Frame) ClosedNavigatorKlines() []exchange.Kline {
	a.mu.RLock()
	ks := a.closedKlinesTailLocked(0)
	a.mu.RUnlock()
	return EligibleClosedNavigatorKlines(ks, navigatorNowMs())
}

// EventClosedNavigatorKlines is lastCommitted bars without wall-clock Cap (sparse 5s–45s).
func (a *Frame) EventClosedNavigatorKlines() []exchange.Kline {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.closedKlinesTailLocked(0)
}

// UpdateIndicators is retained for pipeline compatibility; AO is updated in the streaming path.
func (a *Frame) UpdateIndicators() {}

// GetLatestAO returns the streaming Awesome Oscillator value from the latest tick.
func (a *Frame) GetLatestAO() float64 {
	a.mu.RLock()
	defer a.mu.Unlock()
	return a.latestAO
}

func filteredFractalPeaks(klines []exchange.Kline) ([]indicators.Peak, error) {
	if len(klines) < billWilliamsFractalWin*2+1 {
		return nil, nil
	}

	highs, lows, closes := indicators.OHLCFromKlines(klines)

	highPeaks, err := indicators.FindExtremes(highs, billWilliamsFractalWin)
	if err != nil {
		return nil, err
	}

	lowPeaks, err := indicators.FindExtremes(lows, billWilliamsFractalWin)
	if err != nil {
		return nil, err
	}

	atr := indicators.ATRValues(highs, lows, closes, indicators.DefaultATRPeriod)
	if len(atr) == 0 {
		return nil, fmt.Errorf("not enough data for ATR")
	}

	filtered := append(
		indicators.FilterPeaksByATR(highs, highPeaks, atr, fractalATRFilterWindow, fractalATRMultiplier),
		indicators.FilterPeaksByATR(lows, lowPeaks, atr, fractalATRFilterWindow, fractalATRMultiplier)...,
	)

	return filtered, nil
}

// LastClose returns the latest candle close price (0 when no bars).
func (a *Frame) LastClose() float64 {
	a.mu.RLock()
	defer a.mu.RUnlock()
	if len(a.klines) == 0 {
		return 0
	}
	return a.klines[len(a.klines)-1].Close
}

// LastATR returns the streaming volatility ATR from the latest tick.
func (a *Frame) LastATR() float64 {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.volatilityState.ATR
}

// VolatilityStateSnapshot returns a copy of the current volatility regime state.
func (a *Frame) VolatilityStateSnapshot() VolatilityState {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.volatilityState
}

// ClosedVolatilityRegime returns the regime fixed at the last closed bar (streaming snapshot).
func (a *Frame) ClosedVolatilityRegime() string {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return string(a.streamingSnap.volatilityState.Regime)
}

// Timeframe returns the marker's candle interval.
func (a *Frame) Timeframe() string {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.timeframe
}

// FibZonesSnapshot returns a defensive copy of active Fibonacci zones.
func (a *Frame) FibZonesSnapshot() []indicators.FibZone {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return append([]indicators.FibZone(nil), a.fibZones...)
}

// HasMinBars reports whether the marker has enough bars for scoring.
func (a *Frame) HasMinBars(min int) bool {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return len(a.klines) >= min
}

// lastConfirmedFractals returns the most recent filtered Bill Williams fractals,
// or the last candle High/Low when peaks cannot be computed.
func lastConfirmedFractals(klines []exchange.Kline) (up, down float64) {
	last := klines[len(klines)-1]

	peaks, err := filteredFractalPeaks(klines)
	if err != nil || len(peaks) == 0 {
		return last.High, last.Low
	}

	for i := len(peaks) - 1; i >= 0; i-- {
		switch peaks[i].Type {
		case indicators.PeakHigh:
			if up == 0 {
				up = peaks[i].Value
			}
		case indicators.PeakLow:
			if down == 0 {
				down = peaks[i].Value
			}
		}
		if up > 0 && down > 0 {
			break
		}
	}
	if up == 0 {
		up = last.High
	}
	if down == 0 {
		down = last.Low
	}
	return up, down
}
