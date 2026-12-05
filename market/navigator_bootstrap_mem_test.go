package market

import (
	"fmt"
	"runtime"
	"testing"
	"time"

	"trading_bot/exchange"
)

func synthClosed(n int) []exchange.Kline {
	now := time.Now().UnixMilli()
	step := int64(60_000)
	out := make([]exchange.Kline, n)
	base := now - int64(n)*step
	for i := 0; i < n; i++ {
		open := base + int64(i)*step
		out[i] = exchange.Kline{
			OpenTime: open, CloseTime: open + step - 1,
			Open: 100, High: 101, Low: 99, Close: 100.5, Volume: 1,
		}
	}
	return out
}

func retainedHistoryBytes(e *NavigatorEngine) int {
	if e == nil {
		return 0
	}
	return len(e.histHigh)*8 + len(e.histLow)*8 + len(e.histClose)*8 + len(e.histTimes)*8 + len(e.TrendHistory)*8
}

func retainedGeometryBytes(e *NavigatorEngine) int {
	if e == nil {
		return 0
	}
	n := len(e.CompletedLines)*64 + len(e.Markers)*48
	n += len(e.HighBuf)*8 + len(e.LowBuf)*8 + len(e.CloseBuf)*8
	return n
}

func TestV1_NavigatorEngineMemoryReport(t *testing.T) {
	settings := NavigatorSettings{SwingLength: 5, PivotRight: 1, MaxLineBars: 5000}
	sizes := []int{3000, 10000, 50000}
	fmt.Printf("\n[NavigatorBootstrapV1 memory]\n")
	fmt.Printf("method: Execute on synthetic 1m-like closed bars; MemStats heap delta after GC; slice-len accounting for hist* and geometry.\n")
	fmt.Printf("limits: delta includes allocator noise; MaxLineBars=5000 does not trim histTimes.\n")
	for _, n := range sizes {
		kl := synthClosed(n)
		highs, lows, _ := ExtractTrendlineData(kl, NavigatorTrendWicks)
		closes := ExtractCloses(kl)
		times := ExtractBarTimes(kl)
		runtime.GC()
		var before runtime.MemStats
		runtime.ReadMemStats(&before)
		start := time.Now()
		eng := NewNavigatorEngine(settings)
		eng.Execute(highs, lows, closes, times)
		elapsed := time.Since(start)
		runtime.GC()
		var after runtime.MemStats
		runtime.ReadMemStats(&after)
		hist := retainedHistoryBytes(eng)
		geo := retainedGeometryBytes(eng)
		fmt.Printf("n=%d elapsed=%s heapDelta=%d histArrays=%d geo~=%d histN=%d lines=%d markers=%d\n",
			n, elapsed, int64(after.HeapAlloc)-int64(before.HeapAlloc), hist, geo, len(eng.histTimes), len(eng.CompletedLines), len(eng.Markers))
		if len(eng.histTimes) != n {
			t.Fatalf("histTimes trimmed to %d want %d", len(eng.histTimes), n)
		}
	}
	// Three independent layers, one shared series.
	kl := synthClosed(3000)
	highs, lows, _ := ExtractTrendlineData(kl, NavigatorTrendWicks)
	closes := ExtractCloses(kl)
	times := ExtractBarTimes(kl)
	runtime.GC()
	var before runtime.MemStats
	runtime.ReadMemStats(&before)
	start := time.Now()
	var engines [3]*NavigatorEngine
	for i, swing := range []int{20, 10, 5} {
		st := settings
		st.SwingLength = swing
		engines[i] = NewNavigatorEngine(st)
		engines[i].Execute(highs, lows, closes, times)
	}
	elapsed := time.Since(start)
	runtime.GC()
	var after runtime.MemStats
	runtime.ReadMemStats(&after)
	sumHist := 0
	for _, e := range engines {
		sumHist += retainedHistoryBytes(e)
	}
	fmt.Printf("three-layers n=3000 elapsed=%s heapDelta=%d sumHistArrays=%d (shared input, independent engines)\n",
		elapsed, int64(after.HeapAlloc)-int64(before.HeapAlloc), sumHist)
}
