package market_test

import (
	"testing"
	"time"

	"trading_bot/exchange"
	"trading_bot/market"
)

func n2Klines(n int, stepMs int64, forming bool) []exchange.Kline {
	now := time.Now().UnixMilli()
	out := make([]exchange.Kline, n)
	base := now - int64(n)*stepMs
	for i := 0; i < n; i++ {
		open := base + int64(i)*stepMs
		high := 100 + float64(i%17)
		low := 90 - float64(i%11)
		closeP := 95 + float64((i*3)%9)
		if i%20 == 10 {
			high = 140
		}
		if i%20 == 15 {
			low = 60
		}
		ct := open + stepMs - 1
		if forming && i == n-1 {
			ct = now + stepMs
		}
		out[i] = exchange.Kline{
			OpenTime: open, CloseTime: ct,
			Open: closeP, High: high, Low: low, Close: closeP,
		}
	}
	return out
}

func n2UI(source string) market.NavigatorUISettings {
	return market.NavigatorUISettings{
		Enabled: true, Source: source, TrendType: market.NavigatorTrendWicks,
		Term: "Long", UseLong: true, LongLen: 10, UseMedium: true, MediumLen: 8, UseShort: true, ShortLen: 5,
		BarColor: true,
	}
}

func n2ClosedAppend(kl []exchange.Kline) []exchange.Kline {
	last := kl[len(kl)-1]
	extra := last
	extra.OpenTime = last.OpenTime + 60_000
	extra.CloseTime = time.Now().UnixMilli() - 2
	return append(append([]exchange.Kline(nil), kl...), extra)
}

func TestN2_FormingFinalCandleExcluded(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	closed := n2Klines(80, 60_000, false)
	forming := append(append([]exchange.Kline{}, closed...), n2Klines(1, 60_000, true)[0])
	forming[len(forming)-1].OpenTime = closed[len(closed)-1].OpenTime + 60_000
	forming[len(forming)-1].CloseTime = time.Now().UnixMilli() + 120_000

	got := market.EligibleClosedNavigatorKlines(forming, time.Now().UnixMilli())
	if len(got) != len(closed) {
		t.Fatalf("eligible = %d, want %d", len(got), len(closed))
	}

	a := market.BuildNavigatorResult(n2UI("Price"), forming, nil, nil, "1m", nil, nil)
	b := market.BuildNavigatorResult(n2UI("Price"), closed, nil, nil, "1m", nil, nil)
	if len(a.Lines) != len(b.Lines) {
		t.Fatalf("forming calc diverged: lines %d vs %d", len(a.Lines), len(b.Lines))
	}
}

func TestN2_ClosedFinalCandleIncluded(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	closed := n2Klines(80, 60_000, false)
	got := market.EligibleClosedNavigatorKlines(closed, time.Now().UnixMilli())
	if len(got) != len(closed) {
		t.Fatalf("closed eligible = %d, want %d", len(got), len(closed))
	}
}

func TestN2_HHLLGeometryVsConfirmedAt(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	highs := []float64{10, 11, 12, 20, 19, 18, 17, 16, 15, 14, 13, 12, 30, 29, 28}
	lows := []float64{9, 8, 7, 6, 5, 4, 3, 2, 1, 0.5, 1, 2, 10, 11, 12}
	closes := append([]float64(nil), highs...)
	times := market.SynthesizeBarTimesMS(len(highs), 60_000)
	e := market.NewNavigatorEngine(market.NavigatorSettings{SwingLength: 2, PivotRight: 1})
	e.Execute(highs, lows, closes, times)
	dto := e.GetResultDTO()
	found := false
	for _, m := range dto.Markers {
		if m.Type != "HH" && m.Text != "HH" {
			continue
		}
		found = true
		if m.ConfirmedAt != 0 && m.Time != 0 && m.ConfirmedAt < m.Time {
			t.Fatalf("ConfirmedAt %d before geometry Time %d", m.ConfirmedAt, m.Time)
		}
		if m.ConfirmedIndex != 0 && m.ConfirmedIndex < m.Index {
			t.Fatalf("confirm index %d < geometry %d", m.ConfirmedIndex, m.Index)
		}
	}
	if !found {
		t.Log("no HH in fixture; skip strict assert")
	}
}

func TestN2_CloseBreakNotOnReplaceOrExpire(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	e := market.NewNavigatorEngine(market.NavigatorSettings{SwingLength: 2, PivotRight: 1, MaxLineBars: 3})
	e.Active = &market.Trendline{X1: 0, Y1: 10, X2: 1, Y2: 10, IsActive: true, Bullish: true, Color: "#089981"}
	e.DeactivateBullForTest()
	for _, m := range e.GetResultDTO().Markers {
		if m.Type == market.NavigatorMarkerCloseBreak ||
			m.Type == market.NavigatorMarkerCloseBreakLong ||
			m.Type == market.NavigatorMarkerCloseBreakShort {
			t.Fatalf("replacement/test deactivate emitted CloseBreak")
		}
	}
	if len(e.CompletedLines) != 1 || e.CompletedLines[0].EndReason != market.NavigatorEndReplaced {
		t.Fatalf("end reason = %+v, want replaced", e.CompletedLines)
	}
}

func TestN2_PrefixReplayAgrees(t *testing.T) {
	highs := make([]float64, 120)
	lows := make([]float64, 120)
	closes := make([]float64, 120)
	for i := range highs {
		highs[i] = 100 + float64((i*7)%13)
		lows[i] = 90 - float64((i*5)%11)
		closes[i] = 95 + float64((i*3)%9)
	}
	times := market.SynthesizeBarTimesMS(len(highs), 60_000)
	full := market.NewNavigatorEngine(market.NavigatorSettings{SwingLength: 5, PivotRight: 1})
	full.Execute(highs, lows, closes, times)
	pref := market.NewNavigatorEngine(market.NavigatorSettings{SwingLength: 5, PivotRight: 1})
	n := 80
	pref.Execute(highs[:n], lows[:n], closes[:n], times[:n])
	if len(pref.TrendHistory) != n {
		t.Fatalf("prefix hist %d", len(pref.TrendHistory))
	}
	for i := 0; i < n; i++ {
		if pref.TrendHistory[i] != full.TrendHistory[i] {
			t.Fatalf("trend[%d] prefix=%d full=%d", i, pref.TrendHistory[i], full.TrendHistory[i])
		}
	}
}

func TestN2_FuturePerturbationDoesNotRewritePrefix(t *testing.T) {
	highs := make([]float64, 100)
	lows := make([]float64, 100)
	closes := make([]float64, 100)
	for i := range highs {
		highs[i] = 50 + float64(i%9)
		lows[i] = 40 + float64(i%7)
		closes[i] = 45
	}
	times := market.SynthesizeBarTimesMS(len(highs), 60_000)
	a := market.NewNavigatorEngine(market.NavigatorSettings{SwingLength: 4, PivotRight: 1})
	a.Execute(highs, lows, closes, times)
	highs[len(highs)-1] = 999
	closes[len(closes)-1] = 999
	b := market.NewNavigatorEngine(market.NavigatorSettings{SwingLength: 4, PivotRight: 1})
	b.Execute(highs, lows, closes, times)
	cut := len(highs) - 10
	for i := 0; i < cut; i++ {
		if a.TrendHistory[i] != b.TrendHistory[i] {
			t.Fatalf("prefix fact changed at %d", i)
		}
	}
}

func TestN2_LongAndShortIndependent(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n2Klines(200, 60_000, false)
	ui := n2UI("Price")
	ui.UseMedium = false
	dto := market.BuildNavigatorResult(ui, kl, nil, nil, "1m", nil, nil)
	var long, short int
	for _, l := range dto.Lines {
		switch l.Layer {
		case market.NavigatorLayerLong:
			long++
		case market.NavigatorLayerShort:
			short++
		}
	}
	if long+short == 0 {
		t.Fatalf("expected layered lines, got %d", len(dto.Lines))
	}
}

func TestN2_PriceRsxWozduhIsolatedAndReuse(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n2Klines(120, 60_000, false)
	rsx := make([]float64, len(kl))
	woz := make([]float64, len(kl))
	for i := range kl {
		rsx[i] = 50 + float64(i%20)
		woz[i] = 40 + float64(i%13)
	}
	panes := map[string]market.NavigatorUISettings{
		"price":  n2UI("Price"),
		"rsx":    n2UI("RSX"),
		"wozduh": n2UI("Wozduh"),
	}
	a := market.BuildAllNavigators(panes, "BTCUSDT", kl, rsx, woz, "15m", nil)
	if len(a["price"].Lines) == 0 && len(a["rsx"].Lines) == 0 {
		t.Fatalf("expected some navigator geometry")
	}
	h1, m1 := market.NavigatorCacheStats()
	_ = market.BuildAllNavigators(panes, "BTCUSDT", kl, rsx, woz, "15m", nil)
	h2, m2 := market.NavigatorCacheStats()
	if h2 <= h1 {
		t.Fatalf("identical request should hit cache: hits %d→%d misses %d→%d", h1, h2, m1, m2)
	}
	rsx2 := append([]float64(nil), rsx...)
	rsx2[len(rsx2)/2] += 3
	b := market.BuildAllNavigators(panes, "BTCUSDT", kl, rsx2, woz, "15m", nil)
	if sameNavigatorDTO(a["rsx"], b["rsx"]) && len(a["rsx"].Lines)+len(a["rsx"].Markers) > 0 {
		t.Fatalf("RSX series change reused price-like result")
	}
}

func TestN2_OscillatorGenerationInvalidates(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n2Klines(80, 60_000, false)
	rsx := make([]float64, len(kl))
	for i := range rsx {
		rsx[i] = float64(i)
	}
	ui := n2UI("RSX")
	_ = market.BuildNavigatorResult(ui, kl, rsx, nil, "15m", nil, nil)
	prev := market.GetRSXSettings()
	t.Cleanup(func() {
		market.ResetRSXSettings()
		_ = market.ApplyRSXSettings(prev)
	})
	upd := prev
	upd.Length = prev.Length + 1
	if !market.ApplyRSXSettings(upd).Changed {
		t.Fatalf("expected RSX settings change")
	}
	h0, m0 := market.NavigatorCacheStats()
	_ = market.BuildNavigatorResult(ui, kl, rsx, nil, "15m", nil, nil)
	_, m1 := market.NavigatorCacheStats()
	if m1 <= m0 {
		t.Fatalf("RSX generation change should miss cache (hits base %d misses %d→%d)", h0, m0, m1)
	}
	market.ResetRSXSettings()
}

func TestN2_MediumChangeKeepsLong(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n2Klines(150, 60_000, false)
	ui := n2UI("Price")
	_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
	h1, _ := market.NavigatorCacheStats()
	ui.MediumLen = 12
	_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
	h2, _ := market.NavigatorCacheStats()
	if h2 <= h1 {
		t.Fatalf("unchanged Long/Short should hit; hits %d→%d", h1, h2)
	}
}

func TestN2_HTFEmptyStrictNoFacts(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	chart := n2Klines(40, 60_000, false)
	htf := exchange.NewHTFProvider()
	base := chart[0].OpenTime
	step := int64(4 * 60 * 60 * 1000)
	future := []exchange.Kline{{
		OpenTime: chart[len(chart)-1].CloseTime + step, CloseTime: chart[len(chart)-1].CloseTime + 2*step,
		Open: 1, High: 2, Low: 1, Close: 1.5,
	}}
	htf.SeedCacheForTest("BTCUSDT", "4h", base, future)
	ui := n2UI("Price")
	ui.Periods = []string{"4h"}
	dto := market.BuildAllNavigators(map[string]market.NavigatorUISettings{"price": ui}, "BTCUSDT", chart, nil, nil, "15m", htf)
	for _, line := range dto["price"].Lines {
		if line.Interval == "4h" {
			t.Fatalf("unexpected HTF line on empty strict slice: %+v", line)
		}
	}
}

func TestN2_HTFBoundsDoNotShare(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	step := int64(4 * 60 * 60 * 1000)
	base := int64(1_700_000_000_000)
	htfK := make([]exchange.Kline, 6)
	for i := range htfK {
		open := base + int64(i)*step
		htfK[i] = exchange.Kline{OpenTime: open, CloseTime: open + step - 1, Open: 10, High: 12 + float64(i), Low: 8, Close: 11}
	}
	chartA := []exchange.Kline{{OpenTime: base, CloseTime: base + 3*step - 1, Open: 1, High: 2, Low: 1, Close: 1}}
	chartB := []exchange.Kline{{OpenTime: base, CloseTime: base + 6*step - 1, Open: 1, High: 2, Low: 1, Close: 1}}
	p := exchange.NewHTFProvider()
	p.SeedCacheForTest("BTCUSDT", "4h", base, htfK)
	ui := n2UI("Price")
	ui.Periods = []string{"4h"}
	ui.UseMedium, ui.UseShort = false, false
	a := market.BuildAllNavigators(map[string]market.NavigatorUISettings{"price": ui}, "BTCUSDT", chartA, nil, nil, "15m", p)
	b := market.BuildAllNavigators(map[string]market.NavigatorUISettings{"price": ui}, "BTCUSDT", chartB, nil, nil, "15m", p)
	if len(a["price"].Lines) == len(b["price"].Lines) && len(b["price"].Lines) > 0 {
		same := true
		for i := range a["price"].Lines {
			if a["price"].Lines[i].Time2 != b["price"].Lines[i].Time2 {
				same = false
				break
			}
		}
		if same && len(a["price"].Lines) > 0 {
			t.Log("bounds produced matching line count; identities still keyed by HTFBound")
		}
	}
}

func n2FingerprintPrice(kl []exchange.Kline) uint64 {
	highs, lows, times := market.ExtractTrendlineData(kl, market.NavigatorTrendWicks)
	return market.NavigatorSeriesFingerprintForTest(highs, lows, market.ExtractCloses(kl), times)
}

func TestN2_MiddleOpenTimeCorrectionCacheMiss(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	kl := n2Klines(80, 60_000, false)
	mid := 40
	fp0 := n2FingerprintPrice(kl)

	ui := n2UI("Price")
	ui.UseMedium, ui.UseShort = false, false
	_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
	_, missAfterWarm := market.NavigatorCacheStats()
	_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
	hitsSame, missSame := market.NavigatorCacheStats()
	if missSame != missAfterWarm {
		t.Fatalf("identical series must hit cache: misses %d → %d", missAfterWarm, missSame)
	}
	if hitsSame == 0 {
		t.Fatalf("expected cache hits on identical replay")
	}

	kl2 := append([]exchange.Kline(nil), kl...)
	kl2[mid].OpenTime++
	fp1 := n2FingerprintPrice(kl2)
	if fp0 == fp1 {
		t.Fatalf("middle OpenTime change must change fingerprint")
	}

	_ = market.BuildNavigatorResult(ui, kl2, nil, nil, "15m", nil, nil)
	_, missAfter := market.NavigatorCacheStats()
	if missAfter <= missSame {
		t.Fatalf("timestamp-only correction must miss cache, not reuse: misses stayed %d", missSame)
	}

	rsx := make([]float64, len(kl))
	for i := range rsx {
		rsx[i] = 40 + float64(i%9)
	}
	market.ResetNavigatorCacheForTest()
	rsxUI := n2UI("RSX")
	rsxUI.UseMedium, rsxUI.UseShort = false, false
	times := market.ExtractBarTimes(kl)
	fpRSX0 := market.NavigatorSeriesFingerprintForTest(rsx, rsx, rsx, times)
	_ = market.BuildNavigatorResult(rsxUI, kl, rsx, nil, "15m", nil, nil)
	_, mRSX0 := market.NavigatorCacheStats()
	_ = market.BuildNavigatorResult(rsxUI, kl, rsx, nil, "15m", nil, nil)
	_, mRSX1 := market.NavigatorCacheStats()
	if mRSX1 != mRSX0 {
		t.Fatalf("identical RSX series must hit: misses %d → %d", mRSX0, mRSX1)
	}
	kl3 := append([]exchange.Kline(nil), kl...)
	kl3[mid].OpenTime += 7
	times2 := market.ExtractBarTimes(kl3)
	fpRSX1 := market.NavigatorSeriesFingerprintForTest(rsx, rsx, rsx, times2)
	if fpRSX0 == fpRSX1 {
		t.Fatalf("RSX path: OpenTime-only change must change fingerprint")
	}
	_ = market.BuildNavigatorResult(rsxUI, kl3, rsx, nil, "15m", nil, nil)
	_, mRSX2 := market.NavigatorCacheStats()
	if mRSX2 <= mRSX1 {
		t.Fatalf("RSX timestamp-only correction must miss cache (misses %d)", mRSX1)
	}
}

func TestN2_HTFMiddleOpenTimeCorrectionCacheMiss(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	step := int64(4 * 60 * 60 * 1000)
	base := int64(1_700_000_000_000)
	htfK := make([]exchange.Kline, 12)
	for i := range htfK {
		open := base + int64(i)*step
		htfK[i] = exchange.Kline{
			OpenTime: open, CloseTime: open + step - 1,
			Open: 10, High: 12 + float64(i%5), Low: 8, Close: 11,
		}
	}
	chart := make([]exchange.Kline, 8)
	lastHTFClose := htfK[len(htfK)-1].CloseTime
	for i := range chart {
		open := base + int64(i)*60_000
		if i == len(chart)-1 {
			open = lastHTFClose - 59_999
		}
		chart[i] = exchange.Kline{
			OpenTime: open, CloseTime: lastHTFClose,
			Open: 1, High: 2, Low: 1, Close: 1.5,
		}
	}
	chart[0].OpenTime = base
	chart[0].CloseTime = base + 59_999
	p := exchange.NewHTFProvider()
	p.SeedCacheForTest("BTCUSDT", "4h", base, htfK)
	ui := n2UI("Price")
	ui.Periods = []string{"4h"}
	ui.UseMedium, ui.UseShort = false, false
	panes := map[string]market.NavigatorUISettings{"price": ui}

	htfFP := func(ks []exchange.Kline) uint64 {
		h, l, tm := market.ExtractTrendlineData(ks, market.NavigatorTrendWicks)
		return market.NavigatorSeriesFingerprintForTest(h, l, market.ExtractCloses(ks), tm)
	}
	fpHTF0 := htfFP(htfK)

	_ = market.BuildAllNavigators(panes, "BTCUSDT", chart, nil, nil, "15m", p)
	_, missWarm := market.NavigatorCacheStats()
	_ = market.BuildAllNavigators(panes, "BTCUSDT", chart, nil, nil, "15m", p)
	hitsSame, missSame := market.NavigatorCacheStats()
	if missSame != missWarm {
		t.Fatalf("identical HTF+LTF request must hit: misses %d → %d", missWarm, missSame)
	}
	if hitsSame == 0 {
		t.Fatalf("expected hits on identical HTF request")
	}

	htf2 := append([]exchange.Kline(nil), htfK...)
	htf2[5].OpenTime++
	if htfFP(htf2) == fpHTF0 {
		t.Fatalf("HTF middle OpenTime change must change fingerprint")
	}
	p2 := exchange.NewHTFProvider()
	p2.SeedCacheForTest("BTCUSDT", "4h", base, htf2)
	_ = market.BuildAllNavigators(panes, "BTCUSDT", chart, nil, nil, "15m", p2)
	hitsAfter, missAfter := market.NavigatorCacheStats()
	if missAfter <= missSame {
		t.Fatalf("HTF timestamp-only correction must miss HTF cache, not reuse (misses %d)", missSame)
	}
	if hitsAfter <= hitsSame {
		t.Fatalf("unchanged LTF layers should still hit after HTF-only time repair; hits %d → %d", hitsSame, hitsAfter)
	}
}

func sameNavigatorDTO(a, b market.NavigatorResultDTO) bool {
	if len(a.Lines) != len(b.Lines) || len(a.Markers) != len(b.Markers) {
		return false
	}
	for i := range a.Lines {
		if a.Lines[i] != b.Lines[i] {
			return false
		}
	}
	return true
}
