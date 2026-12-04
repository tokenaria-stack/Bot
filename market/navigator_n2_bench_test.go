package market_test

import (
	"fmt"
	"testing"

	"trading_bot/market"
)

func BenchmarkNavigatorN2_CachePaths(b *testing.B) {
	for _, n := range []int{5000, 10000} {
		kl := n2Klines(n, 60_000, false)
		ui := n2UI("Price")
		b.Run(fmt.Sprintf("miss_%d", n), func(b *testing.B) {
			b.ReportAllocs()
			for i := 0; i < b.N; i++ {
				market.ResetNavigatorCacheForTest()
				_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
			}
		})
		market.ResetNavigatorCacheForTest()
		_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
		b.Run(fmt.Sprintf("hit_%d", n), func(b *testing.B) {
			b.ReportAllocs()
			for i := 0; i < b.N; i++ {
				_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
			}
		})
		b.Run(fmt.Sprintf("window_pack_%d", n), func(b *testing.B) {
			b.ReportAllocs()
			win := kl[n/4:]
			for i := 0; i < b.N; i++ {
				dto := market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
				_ = market.ClipNavigatorLinesToChartWindow(dto.Lines, win)
			}
		})
		b.Run(fmt.Sprintf("new_tip_replay_%d", n), func(b *testing.B) {
			b.ReportAllocs()
			next := n2ClosedAppend(kl)
			for i := 0; i < b.N; i++ {
				market.ResetNavigatorCacheForTest()
				_ = market.BuildNavigatorResult(ui, next, nil, nil, "15m", nil, nil)
			}
		})
		b.Run(fmt.Sprintf("one_bar_update_%d", n), func(b *testing.B) {
			next := n2ClosedAppend(kl)
			b.ReportAllocs()
			for i := 0; i < b.N; i++ {
				b.StopTimer()
				market.ResetNavigatorCacheForTest()
				_ = market.BuildNavigatorResult(ui, kl, nil, nil, "15m", nil, nil)
				b.StartTimer()
				_ = market.BuildNavigatorResult(ui, next, nil, nil, "15m", nil, nil)
			}
		})
	}
}
