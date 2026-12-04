package market_test

import (
	"sync"
	"testing"
	"time"

	"trading_bot/exchange"
	"trading_bot/market"
)

func n2_1UI() market.NavigatorUISettings {
	ui := n2UI("Price")
	ui.UseMedium, ui.UseShort = false, false
	return ui
}

func n2_1EqDTO(a, b market.NavigatorResultDTO) bool {
	if len(a.Lines) != len(b.Lines) || len(a.Markers) != len(b.Markers) {
		return false
	}
	ha := market.NavigatorTrendHistoryForTest(a)
	hb := market.NavigatorTrendHistoryForTest(b)
	if len(ha) != len(hb) {
		return false
	}
	for i := range ha {
		if ha[i] != hb[i] {
			return false
		}
	}
	for i := range a.Lines {
		if a.Lines[i] != b.Lines[i] {
			return false
		}
	}
	for i := range a.Markers {
		if a.Markers[i] != b.Markers[i] {
			return false
		}
	}
	return true
}

func TestN21_SameSeriesNeitherExecuteNorUpdate(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n2Klines(80, 60_000, false)
	ui := n2_1UI()
	_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
	_, ex0, up0 := market.NavigatorCacheN21Stats()
	_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
	hits, ex1, up1 := market.NavigatorCacheN21Stats()
	if ex1 != ex0 {
		t.Fatalf("same series must not Execute again: %d → %d", ex0, ex1)
	}
	if up1 != up0 {
		t.Fatalf("same series must not Update: %d → %d", up0, up1)
	}
	if hits == 0 {
		t.Fatalf("expected cache hit")
	}
}

func TestN21_OneClosedAppendUpdatesOnce(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n2Klines(80, 60_000, false)
	ui := n2_1UI()
	_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
	_, ex0, up0 := market.NavigatorCacheN21Stats()
	next := n2ClosedAppend(kl)
	b := market.BuildNavigatorResult(ui, next, nil, nil, "15m", nil, nil)
	_, ex1, up1 := market.NavigatorCacheN21Stats()
	if ex1 != ex0 {
		t.Fatalf("one-bar append must not Execute: %d → %d", ex0, ex1)
	}
	if up1 != up0+1 {
		t.Fatalf("one-bar append must Update once: updates %d → %d", up0, up1)
	}

	market.ResetNavigatorCacheForTest()
	fresh := market.BuildNavigatorResult(ui, next, nil, nil, "15m", nil, nil)
	if !n2_1EqDTO(b, fresh) {
		t.Fatalf("incremental result != full Execute")
	}
}

func TestN21_FormingDoesNotUpdate(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n2Klines(80, 60_000, false)
	ui := n2_1UI()
	_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
	_, ex0, up0 := market.NavigatorCacheN21Stats()
	forming := append(append([]exchange.Kline(nil), kl...), exchange.Kline{
		OpenTime:  kl[len(kl)-1].OpenTime + 60_000,
		CloseTime: time.Now().UnixMilli() + 120_000,
		Open: 1, High: 2, Low: 1, Close: 1.5,
	})
	_ = market.BuildNavigatorResult(ui, forming, nil, nil, "15m", nil, nil)
	_, ex1, up1 := market.NavigatorCacheN21Stats()
	if ex1 != ex0 || up1 != up0 {
		t.Fatalf("forming tip must reuse closed cache, not Update/Execute (ex %d→%d up %d→%d)", ex0, ex1, up0, up1)
	}
}

func TestN21_MiddleOHLCAndOpenTimeReplay(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n2Klines(80, 60_000, false)
	ui := n2_1UI()
	_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
	_, ex0, up0 := market.NavigatorCacheN21Stats()

	ohlc := append([]exchange.Kline(nil), kl...)
	ohlc[40].High += 5
	_ = market.BuildNavigatorResult(ui, ohlc, nil, nil, "15m", nil, nil)
	_, ex1, up1 := market.NavigatorCacheN21Stats()
	if up1 != up0 {
		t.Fatalf("OHLC correction must not Update")
	}
	if ex1 != ex0+1 {
		t.Fatalf("OHLC correction must Execute, got executes %d→%d", ex0, ex1)
	}

	ot := append([]exchange.Kline(nil), kl...)
	ot[40].OpenTime++
	_ = market.BuildNavigatorResult(ui, ot, nil, nil, "15m", nil, nil)
	_, ex2, up2 := market.NavigatorCacheN21Stats()
	if up2 != up1 {
		t.Fatalf("OpenTime correction must not Update")
	}
	if ex2 != ex1+1 {
		t.Fatalf("OpenTime correction must Execute, got %d→%d", ex1, ex2)
	}
}

func TestN21_NonContiguousCannotUpdate(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n2Klines(80, 60_000, false)
	ui := n2_1UI()
	_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
	_, _, up0 := market.NavigatorCacheN21Stats()

	prepend := append([]exchange.Kline{{
		OpenTime: kl[0].OpenTime - 60_000, CloseTime: kl[0].OpenTime - 1,
		Open: 1, High: 2, Low: 1, Close: 1,
	}}, kl...)
	_ = market.BuildNavigatorResult(ui, prepend, nil, nil, "15m", nil, nil)

	gap := append(append([]exchange.Kline(nil), kl...), n2Klines(3, 60_000, false)...)
	gap[len(kl)].OpenTime = kl[len(kl)-1].OpenTime + 180_000
	_ = market.BuildNavigatorResult(ui, gap, nil, nil, "15m", nil, nil)

	removed := append([]exchange.Kline(nil), kl[:70]...)
	_ = market.BuildNavigatorResult(ui, removed, nil, nil, "15m", nil, nil)

	reordered := append([]exchange.Kline(nil), kl...)
	reordered[10], reordered[11] = reordered[11], reordered[10]
	_ = market.BuildNavigatorResult(ui, reordered, nil, nil, "15m", nil, nil)

	_, _, up1 := market.NavigatorCacheN21Stats()
	if up1 != up0 {
		t.Fatalf("prepend/gap/remove/reorder/multi-append must not use Update, updates %d→%d", up0, up1)
	}
}

func TestN21_MediumChangeKeepsLongStream(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n2Klines(90, 60_000, false)
	ui := n2UI("Price")
	_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
	hits0, ex0, up0 := market.NavigatorCacheN21Stats()
	ui.MediumLen = 12
	_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
	hits1, ex1, up1 := market.NavigatorCacheN21Stats()
	if up1 != up0 {
		t.Fatalf("Medium reconfig must not Update Long/Short")
	}
	if hits1 <= hits0 {
		t.Fatalf("Long/Short should hit after Medium change")
	}
	if ex1 <= ex0 {
		t.Fatalf("Medium itself should Execute")
	}
}

func TestN21_SourcesIndependent(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n2Klines(70, 60_000, false)
	rsx := make([]float64, len(kl))
	woz := make([]float64, len(kl))
	for i := range kl {
		rsx[i] = 30 + float64(i%11)
		woz[i] = 20 + float64(i%7)
	}
	panes := map[string]market.NavigatorUISettings{
		"price":  n2_1UI(),
		"rsx":    func() market.NavigatorUISettings { u := n2_1UI(); u.Source = "RSX"; return u }(),
		"wozduh": func() market.NavigatorUISettings { u := n2_1UI(); u.Source = "Wozduh"; return u }(),
	}
	_ = market.BuildAllNavigators(panes, "BTCUSDT", kl, rsx, woz, "15m", nil)
	_, ex0, _ := market.NavigatorCacheN21Stats()
	if ex0 < 3 {
		t.Fatalf("expected independent Execute per source, got %d", ex0)
	}
	next := n2ClosedAppend(kl)
	rsx2 := append(rsx, 40)
	woz2 := append(woz, 22)
	_ = market.BuildAllNavigators(panes, "BTCUSDT", next, rsx2, woz2, "15m", nil)
	_, ex1, up1 := market.NavigatorCacheN21Stats()
	if ex1 != ex0 {
		t.Fatalf("source appends should Update not Execute: %d→%d", ex0, ex1)
	}
	if up1 < 3 {
		t.Fatalf("expected Update per source, got %d", up1)
	}
}

func TestN21_HTFStrictBeforeAppendAndReplay(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	step := int64(4 * 60 * 60 * 1000)
	base := int64(1_700_000_000_000)
	htfK := make([]exchange.Kline, 12)
	for i := range htfK {
		open := base + int64(i)*step
		htfK[i] = exchange.Kline{OpenTime: open, CloseTime: open + step - 1, Open: 10, High: 12 + float64(i%4), Low: 8, Close: 11}
	}
	mkChart := func(lastClose int64) []exchange.Kline {
		out := make([]exchange.Kline, 6)
		for i := range out {
			open := base + int64(i)*60_000
			out[i] = exchange.Kline{OpenTime: open, CloseTime: open + 59_999, Open: 1, High: 2, Low: 1, Close: 1}
		}
		out[0].OpenTime = base
		out[len(out)-1].CloseTime = lastClose
		out[len(out)-1].OpenTime = lastClose - 59_999
		return out
	}
	p := exchange.NewHTFProvider()
	p.SeedCacheForTest("BTCUSDT", "4h", base, htfK)
	ui := n2_1UI()
	ui.Periods = []string{"4h"}
	panes := map[string]market.NavigatorUISettings{"price": ui}

	chartA := mkChart(htfK[9].CloseTime)
	_ = market.BuildAllNavigators(panes, "BTCUSDT", chartA, nil, nil, "15m", p)
	_, _, up0 := market.NavigatorCacheN21Stats()

	chartB := mkChart(htfK[10].CloseTime)
	_ = market.BuildAllNavigators(panes, "BTCUSDT", chartB, nil, nil, "15m", p)
	_, _, up1 := market.NavigatorCacheN21Stats()
	if up1 <= up0 {
		t.Fatalf("HTF one-bar strict-before append should Update, updates %d→%d", up0, up1)
	}

	chartShrink := mkChart(htfK[6].CloseTime)
	_ = market.BuildAllNavigators(panes, "BTCUSDT", chartShrink, nil, nil, "15m", p)
	_, ex2, up2 := market.NavigatorCacheN21Stats()
	if up2 != up1 {
		t.Fatalf("HTF shrink must not Update, updates %d→%d executes=%d", up1, up2, ex2)
	}
}

func TestN21_EvictedStateReplays(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	ui := n2_1UI()
	base := n2Klines(40, 60_000, false)
	_ = market.BuildNavigatorResult(ui, base, nil, nil, "15m", nil, nil)
	_, ex0, _ := market.NavigatorCacheN21Stats()
	for i := 0; i < 50; i++ {
		other := n2Klines(20, 60_000, false)
		symUI := ui
		_ = market.BuildNavigatorResult(symUI, other, nil, nil, "15m"+string(rune('a'+i%10)), nil, nil)
		_ = market.BuildAllNavigators(map[string]market.NavigatorUISettings{"price": ui}, "SYM"+string(rune('A'+i%26))+string(rune('0'+i/26)), other, nil, nil, "15m", nil)
	}
	_, ex1, _ := market.NavigatorCacheN21Stats()
	_ = market.BuildNavigatorResult(ui, base, nil, nil, "15m", nil, nil)
	_, ex2, up2 := market.NavigatorCacheN21Stats()
	if ex2 <= ex1 {
		t.Fatalf("evicted stream must Execute, executes %d after fill %d (warm %d)", ex2, ex1, ex0)
	}
	if up2 != 0 && ex0 == 1 {
		t.Logf("updates=%d after eviction replay", up2)
	}
}

func TestN21_ConcurrentDifferentAppendsSerialized(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n2Klines(50, 60_000, false)
	ui := n2_1UI()
	warm := market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
	plus1 := n2ClosedAppend(kl)
	plus2 := n2ClosedAppend(plus1)

	var wg sync.WaitGroup
	var d1, d2 market.NavigatorResultDTO
	wg.Add(2)
	go func() {
		defer wg.Done()
		d1 = market.BuildNavigatorResult(ui, plus1, nil, nil, "15m", nil, nil)
	}()
	go func() {
		defer wg.Done()
		d2 = market.BuildNavigatorResult(ui, plus2, nil, nil, "15m", nil, nil)
	}()
	wg.Wait()

	market.ResetNavigatorCacheForTest()
	f1 := market.BuildNavigatorResult(ui, plus1, nil, nil, "15m", nil, nil)
	f2 := market.BuildNavigatorResult(ui, plus2, nil, nil, "15m", nil, nil)
	if !n2_1EqDTO(d1, f1) {
		t.Fatalf("N+1 concurrent with N+2 diverged from serial Execute")
	}
	if !n2_1EqDTO(d2, f2) {
		t.Fatalf("N+2 concurrent with N+1 diverged from serial Execute")
	}
	_ = warm
}

func TestN21_ConcurrentAppendSingleUpdate(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n2Klines(60, 60_000, false)
	ui := n2_1UI()
	_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
	next := n2ClosedAppend(kl)
	var wg sync.WaitGroup
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_ = market.BuildNavigatorResult(ui, next, nil, nil, "15m", nil, nil)
		}()
	}
	wg.Wait()
	_, ex, up := market.NavigatorCacheN21Stats()
	if up != 1 {
		t.Fatalf("concurrent same append must Update once, updates=%d executes=%d", up, ex)
	}
}
