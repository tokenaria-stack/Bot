package market

import (
	"log"
	"time"

	"trading_bot/data"
	"trading_bot/exchange"
)

func (m *Runtime) navigatorPanesCopy() map[string]NavigatorUISettings {
	if m == nil {
		return nil
	}
	m.navMu.RLock()
	defer m.navMu.RUnlock()
	if len(m.navigatorPanes) == 0 {
		return nil
	}
	out := make(map[string]NavigatorUISettings, len(m.navigatorPanes))
	for k, v := range m.navigatorPanes {
		out[k] = v
	}
	return out
}

func (m *Runtime) navigatorHolder(interval string) string {
	return "tf:" + interval
}

// SyncNavigatorWorkspace admits Price streams for one timeframe holder and bootstraps missing engines.
func (m *Runtime) SyncNavigatorWorkspace(interval string) error {
	return m.SyncNavigatorWorkspaceIsland(interval, 0, 0, nil)
}

// SyncNavigatorWorkspaceIsland is demand+bootstrap, optionally replacing the calculation window
// with the loaded chart island [fromMs, toMs] (inclusive open times, unix ms).
// paneSets are pack identities to admit. Nil/empty uses primary live panes (unchanged).
func (m *Runtime) SyncNavigatorWorkspaceIsland(interval string, fromMs, toMs int64, paneSets []map[string]NavigatorUISettings) error {
	if m == nil || interval == "" {
		return nil
	}
	if len(paneSets) == 0 {
		paneSets = []map[string]NavigatorUISettings{m.navigatorPanesCopy()}
	}
	specs := UnionNavigatorPriceSpecs(m.symbol, interval, paneSets)
	keys := make([]string, len(specs))
	for i, s := range specs {
		keys[i] = s.Key
	}
	if err := NavigatorSyncHolder(m.navigatorHolder(interval), keys); err != nil {
		return err
	}
	if len(specs) == 0 {
		CancelNavigatorCapTimersForStream(m.symbol, interval)
		return nil
	}
	var missing []NavigatorStreamSpec
	for _, s := range specs {
		if !NavigatorStreamUsable(s.Key) {
			missing = append(missing, s)
		}
	}
	m.mu.RLock()
	frame := m.frames[interval]
	m.mu.RUnlock()
	if frame == nil {
		return nil
	}
	if NavigatorUsesPriceIsland(interval) {
		snapFn := func() []exchange.Kline { return m.snapshotNavigatorClosed(interval) }
		if fromMs > 0 && toMs > 0 {
			if NavigatorNativePriceIsland(specs, m.exchangeClient, m.symbol, interval, fromMs, toMs, snapFn) {
				return nil
			}
			// Bounded retry: old TF demand may have just released an expansion slot.
			if NavigatorNativePriceIsland(specs, m.exchangeClient, m.symbol, interval, fromMs, toMs, snapFn) {
				return nil
			}
		}
		if NavigatorUsesHistoricalBootstrap(interval) && len(missing) > 0 {
			if NavigatorNativePriceBootstrap(missing, m.exchangeClient, m.symbol, interval, snapFn, false) {
				return nil
			}
		}
	}
	if len(missing) > 0 {
		NavigatorBootstrapPrice(missing, frame.ClosedNavigatorKlines())
	}
	return nil
}

func (m *Runtime) snapshotNavigatorClosed(interval string) []exchange.Kline {
	if m == nil {
		return nil
	}
	m.mu.RLock()
	frame := m.frames[interval]
	m.mu.RUnlock()
	if frame == nil {
		return nil
	}
	if exchange.IsSparseSecondChild(interval) {
		return frame.EventClosedNavigatorKlines()
	}
	return frame.ClosedNavigatorKlines()
}

// ProcessNavigatorAfterTickForTest exposes closed-bar Navigator scheduling.
func (m *Runtime) ProcessNavigatorAfterTickForTest(tf string, frame *Frame) {
	m.processNavigatorAfterTick(tf, frame)
}

// ShutdownNavigatorForTest cancels Cap timers owned by this process.
func (m *Runtime) ShutdownNavigatorForTest() {
	CancelAllNavigatorCapTimers()
}

func (m *Runtime) processNavigatorAfterTick(tf string, frame *Frame) {
	if m == nil || frame == nil || tf == "" {
		return
	}
	panes := m.navigatorPanesCopy()
	specs := NavigatorPriceSpecs(m.symbol, tf, panes)
	if len(specs) == 0 {
		return
	}
	demanded := false
	for _, s := range specs {
		if NavigatorDemandCount(s.Key) > 0 {
			demanded = true
			break
		}
	}
	if !demanded {
		return
	}
	batch := frame.LiveCommittedKlines()
	if len(batch) == 0 {
		if k, ok := frame.LastCommittedKline(); ok {
			batch = []exchange.Kline{k}
		}
	}
	for _, k := range batch {
		m.deliverOrDeferNavigator(tf, frame, k)
	}
}

func (m *Runtime) deliverOrDeferNavigator(tf string, frame *Frame, k exchange.Kline) {
	now := navigatorNowMs()
	ct := k.CloseTime
	if ct <= 0 {
		if v, err := data.BarCloseTimeMs(k.OpenTime, tf); err == nil {
			ct = v
			k.CloseTime = v
		}
	}
	if data.IsFormingCloseTime(ct, now) {
		epochs := m.snapshotNavigatorEpochs(tf)
		ScheduleNavigatorCapTimer(m.symbol, tf, k, epochs, func() {
			m.fireNavigatorCapTimer(tf, k.OpenTime)
		})
		return
	}
	CancelNavigatorCapTimer(m.symbol, tf, k.OpenTime)
	m.notifyNavigatorPrice(tf, frame, k, nil)
}

func (m *Runtime) snapshotNavigatorEpochs(tf string) map[string]uint64 {
	panes := m.navigatorPanesCopy()
	specs := NavigatorPriceSpecs(m.symbol, tf, panes)
	out := make(map[string]uint64, len(specs))
	for _, s := range specs {
		if ep := NavigatorStreamEpoch(s.Key); ep != 0 {
			out[s.Key] = ep
		}
	}
	return out
}

func (m *Runtime) notifyNavigatorPrice(tf string, frame *Frame, k exchange.Kline, epochOverride map[string]uint64) {
	panes := m.navigatorPanesCopy()
	epochs := epochOverride
	if epochs == nil {
		epochs = m.snapshotNavigatorEpochs(tf)
	}
	rebuild := frame.ClosedNavigatorKlines()
	if NavigatorUsesPriceIsland(tf) {
		snapFn := func() []exchange.Kline { return m.snapshotNavigatorClosed(tf) }
		NavigatorLivePriceNative(m.symbol, tf, panes, k, epochs, rebuild, m.exchangeClient, snapFn)
		return
	}
	NavigatorLivePrice(m.symbol, tf, panes, k, epochs, rebuild)
}

func (m *Runtime) fireNavigatorCapTimer(tf string, openTime int64) {
	k, epochs, ok := NavigatorTakeCapTimerEpochs(m.symbol, tf, openTime)
	if !ok {
		return
	}
	for key, ep := range epochs {
		if NavigatorStreamEpoch(key) != ep {
			return
		}
	}
	m.mu.RLock()
	frame := m.frames[tf]
	m.mu.RUnlock()
	if frame == nil {
		return
	}
	if frame.LastCommittedOpenTime() < openTime {
		return
	}
	now := navigatorNowMs()
	ct := k.CloseTime
	if ct <= 0 {
		if v, err := data.BarCloseTimeMs(k.OpenTime, tf); err == nil {
			ct = v
			k.CloseTime = v
		} else {
			log.Printf("[Navigator] cap timer: no CloseTime for %s %d", tf, openTime)
			return
		}
	}
	if data.IsFormingCloseTime(ct, now) {
		ScheduleNavigatorCapTimer(m.symbol, tf, k, epochs, func() {
			m.fireNavigatorCapTimer(tf, openTime)
		})
		return
	}
	// Refresh kline OHLC from Frame if present.
	for _, row := range frame.GetKlines() {
		if row.OpenTime == openTime {
			k = row
			break
		}
	}
	m.notifyNavigatorPrice(tf, frame, k, epochs)
}

// NavigatorArmTimerForTest replaces AfterFunc. Tests must restore.
func NavigatorArmTimerForTest(fn func(time.Duration, func()) func()) {
	if fn == nil {
		navigatorArmTimer = func(delay time.Duration, fire func()) func() {
			t := time.AfterFunc(delay, fire)
			return func() { t.Stop() }
		}
		return
	}
	navigatorArmTimer = fn
}
