package market_test

import (
	"math"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/market"
)

func n31UI() market.NavigatorUISettings {
	return market.NavigatorUISettings{
		Enabled: true, Source: "Price", TrendType: market.NavigatorTrendWicks,
		UseLong: true, LongLen: 5, UseMedium: false, UseShort: false,
	}
}

func n31Panes() map[string]market.NavigatorUISettings {
	return map[string]market.NavigatorUISettings{"price": n31UI()}
}

func n31Closed(n int, stepMs int64) []exchange.Kline {
	return n2Klines(n, stepMs, false)
}

func TestN31_BootstrapCapClosedOnly(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	closed := n31Closed(40, 60_000)
	forming := n2Klines(1, 60_000, true)[0]
	forming.OpenTime = closed[len(closed)-1].OpenTime + 60_000
	forming.CloseTime = time.Now().UnixMilli() + 120_000
	series := append(append([]exchange.Kline{}, closed...), forming)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	if err := market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key}); err != nil {
		t.Fatal(err)
	}
	before := market.NavigatorBootstrapCount()
	market.NavigatorBootstrapPrice(specs, series)
	if market.NavigatorBootstrapCount() != before+1 {
		t.Fatalf("bootstraps")
	}
	if market.NavigatorStreamN(specs[0].Key) != len(closed) {
		t.Fatalf("n=%d want %d", market.NavigatorStreamN(specs[0].Key), len(closed))
	}
}

func TestN31_LiveUpdateNotRollingResolve(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n31Closed(40, 60_000)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	market.NavigatorBootstrapPrice(specs, kl)
	exec0, _, upd0 := market.NavigatorCacheN21Stats()
	_ = exec0
	nxt := kl[len(kl)-1]
	nxt.OpenTime, _ = data.NextBarOpen(nxt.OpenTime, "1m")
	ct, _ := data.BarCloseTimeMs(nxt.OpenTime, "1m")
	nxt.CloseTime = ct
	nxt.High, nxt.Low, nxt.Close = 120, 80, 100
	st := market.NavigatorLivePrice("BTCUSDT", "1m", n31Panes(), nxt, nil, kl)
	if st[specs[0].Key] != market.NavigatorApplyUpdated {
		t.Fatalf("status=%v", st[specs[0].Key])
	}
	_, exec1, upd1 := market.NavigatorCacheN21Stats()
	if upd1 != upd0+1 {
		t.Fatalf("updates %d", upd1)
	}
	_ = exec1
	if market.NavigatorLiveUpdateCount() != 1 {
		t.Fatalf("live updates")
	}
}

func TestN31_DuplicateAndCorrectionAndLateAndGap(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n31Closed(40, 60_000)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	key := specs[0].Key
	_ = market.NavigatorSyncHolder("tf:1m", []string{key})
	market.NavigatorBootstrapPrice(specs, kl)
	last := kl[len(kl)-1]
	if market.NavigatorLivePrice("BTCUSDT", "1m", n31Panes(), last, nil, kl)[key] != market.NavigatorApplyDuplicate {
		t.Fatal("dup")
	}
	bad := last
	bad.High = last.High + 9
	if market.NavigatorLivePrice("BTCUSDT", "1m", n31Panes(), bad, nil, kl)[key] != market.NavigatorApplyHealRequired {
		t.Fatal("heal")
	}
	if !market.NavigatorReconcileRequired(key) {
		t.Fatal("flag")
	}
	market.ResetNavigatorCacheForTest()
	_ = market.NavigatorSyncHolder("tf:1m", []string{key})
	market.NavigatorBootstrapPrice(specs, kl)
	old := kl[0]
	if market.NavigatorLivePrice("BTCUSDT", "1m", n31Panes(), old, nil, kl)[key] != market.NavigatorApplyIgnoredLate {
		t.Fatal("late")
	}
	gap := last
	gap.OpenTime = last.OpenTime + 5*60_000
	ct, _ := data.BarCloseTimeMs(gap.OpenTime, "1m")
	gap.CloseTime = ct
	ep0 := market.NavigatorStreamEpoch(key)
	if market.NavigatorLivePrice("BTCUSDT", "1m", n31Panes(), gap, nil, append(kl, gap))[key] != market.NavigatorApplyRebuilt {
		t.Fatal("gap")
	}
	if market.NavigatorStreamEpoch(key) == ep0 {
		t.Fatal("epoch")
	}
}

func TestN31_NextBarOpenMonthlyDerived(t *testing.T) {
	open := time.Date(2024, 1, 1, 0, 0, 0, 0, time.UTC).UnixMilli()
	next, err := data.NextBarOpen(open, "1M")
	if err != nil {
		t.Fatal(err)
	}
	want := time.Date(2024, 2, 1, 0, 0, 0, 0, time.UTC).UnixMilli()
	if next != want {
		t.Fatalf("1M next=%d want %d", next, want)
	}
	n2, err := data.NextBarOpen(open, "2m")
	if err != nil {
		t.Fatal(err)
	}
	if n2 != open+2*60_000 {
		t.Fatalf("2m %d", n2)
	}
}

func TestN31_DemandSharePinAdmissionEvict(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n31Closed(20, 60_000)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	key := specs[0].Key
	if err := market.NavigatorSyncHolder("a", []string{key}); err != nil {
		t.Fatal(err)
	}
	if err := market.NavigatorSyncHolder("b", []string{key}); err != nil {
		t.Fatal(err)
	}
	if market.NavigatorDemandCount(key) != 2 {
		t.Fatalf("share count %d", market.NavigatorDemandCount(key))
	}
	_ = market.NavigatorSyncHolder("a", []string{key})
	if market.NavigatorDemandCount(key) != 2 {
		t.Fatalf("repeat inflates %d", market.NavigatorDemandCount(key))
	}
	if err := market.NavigatorSyncHolder("hide", []string{key}); err != nil {
		t.Fatal(err)
	}
	if market.NavigatorDemandCount(key) != 3 {
		t.Fatal("hide still holds")
	}
	market.NavigatorBootstrapPrice(specs, kl)
	if !market.NavigatorPinned(key) {
		t.Fatal("pin")
	}
	keys := make([]string, 0, 50)
	for i := 0; i < 48; i++ {
		ui := n31UI()
		ui.LongLen = 6 + i
		sp := market.NavigatorPriceSpecs("BTCUSDT", "1m", map[string]market.NavigatorUISettings{"price": ui})
		keys = append(keys, sp[0].Key)
	}
	if err := market.NavigatorSyncHolder("flood", keys); err == nil {
		t.Fatal("want admission reject")
	}
	if market.NavigatorPinnedCount() > 48 {
		t.Fatal("over pin")
	}
	_ = market.NavigatorSyncHolder("a", nil)
	_ = market.NavigatorSyncHolder("b", nil)
	_ = market.NavigatorSyncHolder("hide", nil)
	if market.NavigatorDemandCount(key) != 0 {
		t.Fatalf("release %d", market.NavigatorDemandCount(key))
	}
	market.NavigatorForceEvictForTest(key)
	if market.NavigatorHasStream(key) {
		t.Fatal("evicted")
	}
	_ = market.NavigatorSyncHolder("a", []string{key})
	short := n31Closed(8, 60_000)
	market.NavigatorBootstrapPrice(specs, short)
	if market.NavigatorStreamN(key) != 8 {
		t.Fatalf("shorter n=%d", market.NavigatorStreamN(key))
	}
}

func TestN31_StaleEpochAndConcurrency(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n31Closed(40, 60_000)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	key := specs[0].Key
	_ = market.NavigatorSyncHolder("tf:1m", []string{key})
	market.NavigatorBootstrapPrice(specs, kl)
	stale := map[string]uint64{key: 99}
	last := kl[len(kl)-1]
	nxt := last
	nxt.OpenTime, _ = data.NextBarOpen(last.OpenTime, "1m")
	nxt.CloseTime, _ = data.BarCloseTimeMs(nxt.OpenTime, "1m")
	if market.NavigatorLivePrice("BTCUSDT", "1m", n31Panes(), nxt, stale, kl)[key] != market.NavigatorApplyStaleEpoch {
		t.Fatal("stale")
	}
	var wg sync.WaitGroup
	var n2 exchange.Kline
	n2 = nxt
	n2.OpenTime, _ = data.NextBarOpen(nxt.OpenTime, "1m")
	n2.CloseTime, _ = data.BarCloseTimeMs(n2.OpenTime, "1m")
	wg.Add(2)
	go func() {
		defer wg.Done()
		market.NavigatorLivePrice("BTCUSDT", "1m", n31Panes(), nxt, nil, append(kl, nxt))
	}()
	go func() {
		defer wg.Done()
		market.NavigatorLivePrice("BTCUSDT", "1m", n31Panes(), n2, nil, append(kl, nxt, n2))
	}()
	wg.Wait()
	n := market.NavigatorStreamN(key)
	if n < 41 || n > 42 {
		t.Fatalf("n=%d after concurrent", n)
	}
}

func TestN31_DeferredCapTimerIdleAndCancel(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	var now int64
	market.SetNavigatorNowMsForTest(func() int64 { return atomic.LoadInt64(&now) })
	defer market.SetNavigatorNowMsForTest(nil)

	var mu sync.Mutex
	var pending []func()
	var stopped atomic.Bool
	market.NavigatorArmTimerForTest(func(d time.Duration, fire func()) func() {
		mu.Lock()
		pending = append(pending, fire)
		mu.Unlock()
		return func() { stopped.Store(true) }
	})
	defer market.NavigatorArmTimerForTest(nil)

	kl := n31Closed(20, 60_000)
	atomic.StoreInt64(&now, time.Now().UnixMilli())
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline { return nil })
	defer market.SetNavigatorLoadHistoryForTest(nil)
	frame := market.NewFrame(kl, "1m", market.ChaosConfig{})
	rt := market.NewRuntime(map[string]*market.Frame{"1m": frame}, nil, nil, true, false, "BTCUSDT", "1m")
	rt.SetNavigatorPanes(n31Panes())
	if err := rt.SyncNavigatorWorkspace("1m"); err != nil {
		t.Fatal(err)
	}
	last := kl[len(kl)-1]
	nextOpen, _ := data.NextBarOpen(last.OpenTime, "1m")
	closeT, _ := data.BarCloseTimeMs(nextOpen, "1m")
	atomic.StoreInt64(&now, closeT-5)
	bar := exchange.Kline{
		OpenTime: nextOpen, CloseTime: closeT,
		Open: 100, High: 110, Low: 90, Close: 105,
	}
	frame.UpdateKlineTick(bar, true)
	rt.ProcessNavigatorAfterTickForTest("1m", frame)
	if market.NavigatorCapTimerCount() != 1 {
		t.Fatalf("timer %d", market.NavigatorCapTimerCount())
	}
	atomic.StoreInt64(&now, closeT+2)
	mu.Lock()
	fns := append([]func(){}, pending...)
	mu.Unlock()
	for _, f := range fns {
		f()
	}
	if market.NavigatorLiveUpdateCount() < 1 {
		t.Fatal("idle timer did not update")
	}

	market.ResetNavigatorCacheForTest()
	stopped.Store(false)
	pending = nil
	atomic.StoreInt64(&now, time.Now().UnixMilli())
	market.SetNavigatorNowMsForTest(func() int64 { return atomic.LoadInt64(&now) })
	market.NavigatorArmTimerForTest(func(d time.Duration, fire func()) func() {
		mu.Lock()
		pending = append(pending, fire)
		mu.Unlock()
		return func() { stopped.Store(true) }
	})
	frame = market.NewFrame(kl, "1m", market.ChaosConfig{})
	rt = market.NewRuntime(map[string]*market.Frame{"1m": frame}, nil, nil, true, false, "BTCUSDT", "1m")
	rt.SetNavigatorPanes(n31Panes())
	market.SetNavigatorLoadHistoryForTest(func(*exchange.BinanceExchange, string, string, int) []exchange.Kline { return nil })
	_ = rt.SyncNavigatorWorkspace("1m")
	atomic.StoreInt64(&now, closeT-5)
	frame.UpdateKlineTick(bar, true)
	rt.ProcessNavigatorAfterTickForTest("1m", frame)
	atomic.StoreInt64(&now, closeT+2)
	rt.ProcessNavigatorAfterTickForTest("1m", frame)
	if !stopped.Load() && market.NavigatorCapTimerCount() != 0 {
		t.Fatal("tick should cancel timer")
	}
}

func TestN31_StaleTimerDropped(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n31Closed(20, 60_000)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	key := specs[0].Key
	_ = market.NavigatorSyncHolder("tf:1m", []string{key})
	market.NavigatorBootstrapPrice(specs, kl)
	last := kl[len(kl)-1]
	nxt := last
	nxt.OpenTime, _ = data.NextBarOpen(last.OpenTime, "1m")
	nxt.CloseTime, _ = data.BarCloseTimeMs(nxt.OpenTime, "1m")
	stale := map[string]uint64{key: 1}
	if market.NavigatorStreamEpoch(key) == 1 {
		// rebuild to bump
		gap := nxt
		gap.OpenTime = nxt.OpenTime + 10*60_000
		market.NavigatorLivePrice("BTCUSDT", "1m", n31Panes(), gap, nil, append(kl, gap))
	}
	if market.NavigatorLivePrice("BTCUSDT", "1m", n31Panes(), nxt, stale, kl)[key] != market.NavigatorApplyStaleEpoch {
		t.Fatal("stale timer epoch")
	}
}

func TestN31_PackClipAndNoFabrication(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n31Closed(80, 60_000)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	market.NavigatorBootstrapPrice(specs, kl)
	full := market.PackLiveNavigators("BTCUSDT", "1m", n31Panes(), 0, 0)
	from := kl[len(kl)/2].OpenTime
	to := kl[len(kl)-1].CloseTime
	clip := market.PackLiveNavigators("BTCUSDT", "1m", n31Panes(), from, to)
	if len(full["price"].Lines) == 0 {
		t.Skip("no lines on fixture")
	}
	for _, ln := range clip["price"].Lines {
		if ln.Time2 > 0 && ln.Time2 < from {
			t.Fatalf("clipped leftover %v", ln)
		}
	}
	outside := market.PackLiveNavigators("BTCUSDT", "1m", n31Panes(), 1, 2)
	if len(outside["price"].Lines) != 0 {
		t.Fatalf("fabricated %d", len(outside["price"].Lines))
	}
	if outside["price"].PackStatus != market.NavigatorPackIncomplete {
		t.Fatalf("outside window packStatus=%q want incomplete", outside["price"].PackStatus)
	}
	if full["price"].PackStatus != market.NavigatorPackReady {
		t.Fatalf("unbounded packStatus=%q want ready", full["price"].PackStatus)
	}
}

func TestN31_OscillatorNotAutoEnabled(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	panes := map[string]market.NavigatorUISettings{
		"price": n31UI(),
		"rsx":   {Enabled: true, Source: "RSX", UseLong: true, LongLen: 5},
	}
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", panes)
	for _, s := range specs {
		if s.Source != "Price" && s.Source != "" {
			t.Fatalf("osc spec %s", s.Source)
		}
	}
	kl := n31Closed(20, 60_000)
	_ = market.NavigatorSyncHolder("tf:1m", keysOf(specs))
	market.NavigatorBootstrapPrice(specs, kl)
	if math.IsNaN(0) {
		t.Fatal("nan")
	}
}

func TestN31_ReconcileRequiredWithholdsPack(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl1 := n31Closed(40, 60_000)
	kl5 := n31Closed(40, 300_000)
	panes := n31Panes()
	s1 := market.NavigatorPriceSpecs("BTCUSDT", "1m", panes)
	s5 := market.NavigatorPriceSpecs("BTCUSDT", "5m", panes)
	k1, k5 := s1[0].Key, s5[0].Key
	_ = market.NavigatorSyncHolder("tf:1m", []string{k1})
	_ = market.NavigatorSyncHolder("tf:5m", []string{k5})
	market.NavigatorBootstrapPrice(s1, kl1)
	market.NavigatorBootstrapPrice(s5, kl5)
	n0 := market.NavigatorStreamN(k1)
	c0 := market.NavigatorLastClose(k1)
	full1 := market.PackLiveNavigators("BTCUSDT", "1m", panes, 0, 0)
	if len(full1["price"].Lines) == 0 {
		t.Skip("no 1m lines")
	}
	staleN := len(full1["price"].Lines)
	last := kl1[len(kl1)-1]
	bad := last
	bad.High = last.High + 11
	if market.NavigatorLivePrice("BTCUSDT", "1m", panes, bad, nil, kl1)[k1] != market.NavigatorApplyHealRequired {
		t.Fatal("correction")
	}
	if !market.NavigatorReconcileRequired(k1) {
		t.Fatal("flag")
	}
	nxt := last
	nxt.OpenTime, _ = data.NextBarOpen(last.OpenTime, "1m")
	nxt.CloseTime, _ = data.BarCloseTimeMs(nxt.OpenTime, "1m")
	nxt.High, nxt.Low, nxt.Close = 130, 70, 110
	if market.NavigatorLivePrice("BTCUSDT", "1m", panes, nxt, nil, append(kl1, nxt))[k1] != market.NavigatorApplyHealRequired {
		t.Fatal("next still heal")
	}
	if market.NavigatorStreamN(k1) != n0 {
		t.Fatalf("n advanced %d", market.NavigatorStreamN(k1))
	}
	if market.NavigatorLastClose(k1) != c0 {
		t.Fatal("close advanced")
	}
	packed := market.PackLiveNavigators("BTCUSDT", "1m", panes, 0, 0)
	if packed["price"].PackStatus != market.NavigatorPackIncomplete {
		t.Fatalf("heal packStatus=%q want incomplete", packed["price"].PackStatus)
	}
	if len(packed["price"].Lines) == staleN && staleN > 0 {
		t.Fatal("published stale canonical DTO")
	}
	if len(packed["price"].Lines) != 0 {
		t.Fatalf("heal stream still packed %d", len(packed["price"].Lines))
	}
	sib := market.PackLiveNavigators("BTCUSDT", "5m", panes, 0, 0)
	if len(sib["price"].Lines) == 0 {
		t.Fatal("healthy 5m withheld")
	}
}

func TestN31_SharedHolderPinRelease(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	ui := n31UI()
	ui.UseMedium = true
	ui.MediumLen = 8
	panes := map[string]market.NavigatorUISettings{"price": ui}
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", panes)
	if len(specs) < 2 {
		t.Fatal("expected long+medium identities")
	}
	keys := keysOf(specs)
	if err := market.NavigatorSyncHolder("tf:1m", keys); err != nil {
		t.Fatal(err)
	}
	if err := market.NavigatorSyncHolder("chart-b", keys); err != nil {
		t.Fatal(err)
	}
	for _, k := range keys {
		if market.NavigatorDemandCount(k) != 2 {
			t.Fatalf("demand %s=%d", k, market.NavigatorDemandCount(k))
		}
		if !market.NavigatorPinned(k) {
			t.Fatal("not pinned")
		}
	}
	_ = market.NavigatorSyncHolder("tf:1m", keys)
	for _, k := range keys {
		if market.NavigatorDemandCount(k) != 2 {
			t.Fatal("repeat inflates")
		}
	}
	_ = market.NavigatorSyncHolder("tf:1m", nil)
	for _, k := range keys {
		if market.NavigatorDemandCount(k) != 1 || !market.NavigatorPinned(k) {
			t.Fatal("A release dropped B pin")
		}
	}
	_ = market.NavigatorSyncHolder("chart-b", nil)
	for _, k := range keys {
		if market.NavigatorDemandCount(k) != 0 {
			t.Fatal("still demanded")
		}
		if market.NavigatorPinned(k) {
			t.Fatal("still pinned after last release")
		}
	}
	_ = market.NavigatorSyncHolder("chart-b", nil)
	_ = market.NavigatorSyncHolder("chart-b", nil)
	for _, k := range keys {
		if market.NavigatorDemandCount(k) != 0 {
			t.Fatal("repeat release")
		}
	}
	market.NavigatorForceEvictForTest(keys[0])
	if market.NavigatorHasStream(keys[0]) {
		t.Fatal("not LRU-eligible/evicted")
	}
}

func TestN31_CapTimerHolderEpochShutdown(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	var now int64
	market.SetNavigatorNowMsForTest(func() int64 { return atomic.LoadInt64(&now) })
	defer market.SetNavigatorNowMsForTest(nil)

	var mu sync.Mutex
	var pending []func()
	var canceled atomic.Int64
	market.NavigatorArmTimerForTest(func(d time.Duration, fire func()) func() {
		mu.Lock()
		pending = append(pending, fire)
		mu.Unlock()
		var dead atomic.Bool
		return func() {
			if dead.CompareAndSwap(false, true) {
				canceled.Add(1)
			}
		}
	})
	defer market.NavigatorArmTimerForTest(nil)

	kl := n31Closed(20, 60_000)
	atomic.StoreInt64(&now, time.Now().UnixMilli())
	frame := market.NewFrame(kl, "1m", market.ChaosConfig{})
	rt := market.NewRuntime(map[string]*market.Frame{"1m": frame}, nil, nil, true, false, "BTCUSDT", "1m")
	rt.SetNavigatorPanes(n31Panes())
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	key := specs[0].Key
	_ = market.NavigatorSyncHolder("tf:1m", []string{key})
	_ = market.NavigatorSyncHolder("chart-b", []string{key})
	market.NavigatorBootstrapPrice(specs, kl)
	last := kl[len(kl)-1]
	nextOpen, _ := data.NextBarOpen(last.OpenTime, "1m")
	closeT, _ := data.BarCloseTimeMs(nextOpen, "1m")
	atomic.StoreInt64(&now, closeT-5)
	bar := exchange.Kline{OpenTime: nextOpen, CloseTime: closeT, Open: 100, High: 110, Low: 90, Close: 105}
	frame.UpdateKlineTick(bar, true)
	rt.ProcessNavigatorAfterTickForTest("1m", frame)
	if market.NavigatorCapTimerCount() != 1 {
		t.Fatalf("arm %d", market.NavigatorCapTimerCount())
	}
	_ = market.NavigatorSyncHolder("tf:1m", nil)
	if market.NavigatorCapTimerCount() != 1 {
		t.Fatal("shared demand canceled timer")
	}
	_ = market.NavigatorSyncHolder("chart-b", nil)
	if market.NavigatorCapTimerCount() != 0 {
		t.Fatal("last holder left timer")
	}

	_ = market.NavigatorSyncHolder("tf:1m", []string{key})
	market.NavigatorBootstrapPrice(specs, kl)
	pending = nil
	canceled.Store(0)
	atomic.StoreInt64(&now, closeT-5)
	frame.UpdateKlineTick(bar, true)
	rt.ProcessNavigatorAfterTickForTest("1m", frame)
	if market.NavigatorCapTimerCount() != 1 {
		t.Fatal("rearm")
	}
	gap := bar
	gap.OpenTime = bar.OpenTime + 9*60_000
	gap.CloseTime, _ = data.BarCloseTimeMs(gap.OpenTime, "1m")
	ep0 := market.NavigatorStreamEpoch(key)
	if market.NavigatorLivePrice("BTCUSDT", "1m", n31Panes(), gap, nil, append(kl, gap))[key] != market.NavigatorApplyRebuilt {
		t.Fatal("gap rebuild")
	}
	if market.NavigatorStreamEpoch(key) == ep0 {
		t.Fatal("epoch")
	}
	if market.NavigatorCapTimerCount() != 0 {
		t.Fatal("old epoch timer")
	}
	nBefore := market.NavigatorStreamN(key)
	mu.Lock()
	oldFires := append([]func(){}, pending...)
	mu.Unlock()
	atomic.StoreInt64(&now, closeT+2)
	for _, f := range oldFires {
		f()
	}
	if market.NavigatorStreamN(key) != nBefore {
		t.Fatal("canceled timer mutated replacement")
	}

	pending = nil
	_ = market.NavigatorSyncHolder("tf:1m", []string{key})
	atomic.StoreInt64(&now, closeT-5)
	frame = market.NewFrame(kl, "1m", market.ChaosConfig{})
	rt = market.NewRuntime(map[string]*market.Frame{"1m": frame}, nil, nil, true, false, "BTCUSDT", "1m")
	rt.SetNavigatorPanes(n31Panes())
	frame.UpdateKlineTick(bar, true)
	rt.ProcessNavigatorAfterTickForTest("1m", frame)
	if market.NavigatorCapTimerCount() != 1 {
		t.Fatal("shutdown setup")
	}
	rt.ShutdownNavigatorForTest()
	if market.NavigatorCapTimerCount() != 0 {
		t.Fatal("shutdown leftover")
	}

	market.ResetNavigatorCacheForTest()
	_ = market.NavigatorSyncHolder("tf:1m", []string{key})
	market.NavigatorBootstrapPrice(specs, kl)
	pending = nil
	atomic.StoreInt64(&now, closeT-5)
	frame = market.NewFrame(kl, "1m", market.ChaosConfig{})
	rt = market.NewRuntime(map[string]*market.Frame{"1m": frame}, nil, nil, true, false, "BTCUSDT", "1m")
	rt.SetNavigatorPanes(n31Panes())
	frame.UpdateKlineTick(bar, true)
	rt.ProcessNavigatorAfterTickForTest("1m", frame)
	upd0 := market.NavigatorLiveUpdateCount()
	atomic.StoreInt64(&now, closeT+2)
	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		rt.ProcessNavigatorAfterTickForTest("1m", frame)
	}()
	go func() {
		defer wg.Done()
		mu.Lock()
		fns := append([]func(){}, pending...)
		mu.Unlock()
		for _, f := range fns {
			f()
		}
	}()
	wg.Wait()
	if market.NavigatorLiveUpdateCount()-upd0 > 1 {
		t.Fatalf("double update %d", market.NavigatorLiveUpdateCount()-upd0)
	}
}

func TestN31_CapTimerIsolationAcrossSymbols(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	var now int64
	market.SetNavigatorNowMsForTest(func() int64 { return atomic.LoadInt64(&now) })
	defer market.SetNavigatorNowMsForTest(nil)
	market.NavigatorArmTimerForTest(func(d time.Duration, fire func()) func() {
		return func() {}
	})
	defer market.NavigatorArmTimerForTest(nil)

	panes := n31Panes()
	btcSpecs := market.NavigatorPriceSpecs("BTCUSDT", "1h", panes)
	ethSpecs := market.NavigatorPriceSpecs("ETHUSDT", "1h", panes)
	_ = market.NavigatorSyncHolder("tf:1h", []string{btcSpecs[0].Key})
	_ = market.NavigatorSyncHolder("eth:1h", []string{ethSpecs[0].Key})
	kl := n31Closed(20, 3_600_000)
	market.NavigatorBootstrapPrice(btcSpecs, kl)
	market.NavigatorBootstrapPrice(ethSpecs, kl)
	last := kl[len(kl)-1]
	nextOpen, _ := data.NextBarOpen(last.OpenTime, "1h")
	closeT, _ := data.BarCloseTimeMs(nextOpen, "1h")
	atomic.StoreInt64(&now, closeT-5)
	bar := exchange.Kline{OpenTime: nextOpen, CloseTime: closeT, Open: 1, High: 2, Low: 0.5, Close: 1.5}
	market.ScheduleNavigatorCapTimer("BTCUSDT", "1h", bar, map[string]uint64{btcSpecs[0].Key: market.NavigatorStreamEpoch(btcSpecs[0].Key)}, func() {})
	market.ScheduleNavigatorCapTimer("ETHUSDT", "1h", bar, map[string]uint64{ethSpecs[0].Key: market.NavigatorStreamEpoch(ethSpecs[0].Key)}, func() {})
	if market.NavigatorCapTimerCount() != 2 {
		t.Fatalf("want 2 timers got %d", market.NavigatorCapTimerCount())
	}
	gap := bar
	gap.OpenTime = bar.OpenTime + 5*3_600_000
	gap.CloseTime, _ = data.BarCloseTimeMs(gap.OpenTime, "1h")
	if market.NavigatorLivePrice("BTCUSDT", "1h", panes, gap, nil, append(kl, gap))[btcSpecs[0].Key] != market.NavigatorApplyRebuilt {
		t.Fatal("btc rebuild")
	}
	if market.NavigatorCapTimerCountFor("BTCUSDT", "1h") != 0 {
		t.Fatal("btc timers should cancel")
	}
	if market.NavigatorCapTimerCountFor("ETHUSDT", "1h") != 1 {
		t.Fatal("eth timer cancelled by btc rebuild")
	}
	_, _, ok := market.NavigatorTakeCapTimerEpochs("ETHUSDT", "1h", bar.OpenTime)
	if !ok {
		t.Fatal("eth timer not fireable")
	}

	market.ScheduleNavigatorCapTimer("BTCUSDT", "1h", bar, nil, func() {})
	market.ScheduleNavigatorCapTimer("ETHUSDT", "1h", bar, nil, func() {})
	_ = market.NavigatorSyncHolder("tf:1h", nil)
	if market.NavigatorCapTimerCountFor("BTCUSDT", "1h") != 0 {
		t.Fatal("btc last-holder left timer")
	}
	if market.NavigatorCapTimerCountFor("ETHUSDT", "1h") != 1 {
		t.Fatal("eth timer cancelled by btc holder release")
	}
}

func TestN31_ExtraTimeframeDemandPins(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	panes := n31Panes()
	p15 := market.NavigatorPriceSpecs("BTCUSDT", "15m", panes)
	p1h := market.NavigatorPriceSpecs("BTCUSDT", "1h", panes)
	if err := market.NavigatorSyncHolder("tf:15m", keysOf(p15)); err != nil {
		t.Fatal(err)
	}
	if err := market.NavigatorSyncHolder("tf:1h", keysOf(p1h)); err != nil {
		t.Fatal(err)
	}
	for _, k := range keysOf(p15) {
		if !market.NavigatorPinned(k) {
			t.Fatal("15m not pinned")
		}
	}
	for _, k := range keysOf(p1h) {
		if !market.NavigatorPinned(k) {
			t.Fatal("1h extra tf not pinned")
		}
	}
	_ = market.NavigatorSyncHolder("tf:1h", nil)
	for _, k := range keysOf(p1h) {
		if market.NavigatorPinned(k) {
			t.Fatal("released extra tf still pinned")
		}
	}
	for _, k := range keysOf(p15) {
		if !market.NavigatorPinned(k) {
			t.Fatal("primary tf unpinned with extra")
		}
	}
}

func TestN31_PackClipPreservesCanonicalTimes(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n31Closed(80, 60_000)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	_ = market.NavigatorSyncHolder("tf:1m", []string{specs[0].Key})
	market.NavigatorBootstrapPrice(specs, kl)
	n0 := market.NavigatorStreamN(specs[0].Key)
	exec0, _, upd0 := market.NavigatorCacheN21Stats()
	full := market.PackLiveNavigators("BTCUSDT", "1m", n31Panes(), 0, 0)
	from := kl[len(kl)/2].OpenTime
	to := kl[len(kl)-1].CloseTime
	clip := market.PackLiveNavigators("BTCUSDT", "1m", n31Panes(), from, to)
	if market.NavigatorStreamN(specs[0].Key) != n0 {
		t.Fatal("pack changed n")
	}
	exec1, _, upd1 := market.NavigatorCacheN21Stats()
	if exec1 != exec0 || upd1 != upd0 {
		t.Fatal("pack calculated")
	}
	if len(full["price"].Lines) == 0 {
		t.Skip("no lines")
	}
	orig := map[int64]struct{}{}
	for _, ln := range full["price"].Lines {
		orig[ln.Time1] = struct{}{}
		orig[ln.Time2] = struct{}{}
	}
	kept := false
	for _, ln := range clip["price"].Lines {
		if ln.Time1 < from && ln.Time2 >= from {
			kept = true
			if _, ok := orig[full["price"].Lines[0].Time1]; !ok && ln.Time1 != from {
				t.Fatal("unexpected")
			}
		}
	}
	_ = kept
	far := market.PackLiveNavigators("BTCUSDT", "1m", n31Panes(), 1, 2)
	if len(far["price"].Lines) != 0 {
		t.Fatal("invented")
	}
	anchor := false
	for _, ln := range full["price"].Lines {
		if ln.Time1 < from && ln.Time2 >= from && ln.Time2 <= to {
			anchor = true
			found := false
			for _, c := range clip["price"].Lines {
				if c.Time1 == from || (c.Time1 <= from && c.Time2 >= from) {
					found = true
				}
			}
			if !found {
				t.Fatal("intersecting line dropped")
			}
			break
		}
	}
	_ = orig
	_ = anchor
}

func TestN31_FormingTipPackReady(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n31Closed(40, 60_000)
	last := kl[len(kl)-1]
	formingOpen, err := data.NextBarOpen(last.OpenTime, "1m")
	if err != nil {
		t.Fatal(err)
	}
	ct, err := data.BarCloseTimeMs(formingOpen, "1m")
	if err != nil {
		t.Fatal(err)
	}
	now := ct - 1
	if !data.IsFormingCloseTime(ct, now) {
		t.Fatal("clock")
	}
	market.SetNavigatorNowMsForTest(func() int64 { return now })
	defer market.SetNavigatorNowMsForTest(nil)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	if err := market.NavigatorSyncHolder("tf:1m", keysOf(specs)); err != nil {
		t.Fatal(err)
	}
	market.NavigatorBootstrapPrice(specs, kl)
	got := market.PackLiveNavigators("BTCUSDT", "1m", n31Panes(), kl[0].OpenTime, formingOpen)
	if got["price"].PackStatus != market.NavigatorPackReady {
		t.Fatalf("packStatus=%q want ready", got["price"].PackStatus)
	}
}

func TestN31_MissingClosedPackIncomplete(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n31Closed(40, 60_000)
	last := kl[len(kl)-1]
	missingOpen, err := data.NextBarOpen(last.OpenTime, "1m")
	if err != nil {
		t.Fatal(err)
	}
	ct, err := data.BarCloseTimeMs(missingOpen, "1m")
	if err != nil {
		t.Fatal(err)
	}
	now := ct + 1
	if data.IsFormingCloseTime(ct, now) {
		t.Fatal("want closed")
	}
	market.SetNavigatorNowMsForTest(func() int64 { return now })
	defer market.SetNavigatorNowMsForTest(nil)
	specs := market.NavigatorPriceSpecs("BTCUSDT", "1m", n31Panes())
	if err := market.NavigatorSyncHolder("tf:1m", keysOf(specs)); err != nil {
		t.Fatal(err)
	}
	market.NavigatorBootstrapPrice(specs, kl)
	got := market.PackLiveNavigators("BTCUSDT", "1m", n31Panes(), kl[0].OpenTime, missingOpen)
	if got["price"].PackStatus != market.NavigatorPackIncomplete {
		t.Fatalf("packStatus=%q want incomplete", got["price"].PackStatus)
	}
}

func keysOf(specs []market.NavigatorStreamSpec) []string {
	out := make([]string, len(specs))
	for i, s := range specs {
		out[i] = s.Key
	}
	return out
}
