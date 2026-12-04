package server

import (
	"context"
	"testing"
	"time"

	"trading_bot/exchange"
	"trading_bot/market"
)

func TestN31_NavigatorGETDoesNotExtractDAG(t *testing.T) {
	market.ResetNavigatorCacheForTest()
	d := &DashboardServer{
		symbol:           "BTCUSDT",
		tradingTimeframe: "1m",
		liveNavigators:   market.DefaultLiveNavigatorPanes(),
	}
	extract0 := market.ExtractDAGNavigatorSeriesCalls.Load()
	replay0 := market.ReplayDAGKlinesCalls.Load()
	exec0 := market.NavigatorExecuteCalls.Load()
	upd0 := market.NavigatorUpdateCalls.Load()
	res0 := market.NavigatorResolveCalls.Load()
	spec := TimeframeSpec{ID: "1m", BinanceInterval: "1m", Kind: TFBinanceREST}
	st, err := d.buildNavigatorOnlyState(context.Background(), spec, 0, 0)
	if err != nil {
		t.Fatal(err)
	}
	if market.ExtractDAGNavigatorSeriesCalls.Load() != extract0 {
		t.Fatal("ExtractDAG on GET")
	}
	if market.ReplayDAGKlinesCalls.Load() != replay0 {
		t.Fatal("ReplayDAG on GET")
	}
	if market.NavigatorExecuteCalls.Load() != exec0 {
		t.Fatal("Execute on GET")
	}
	if market.NavigatorUpdateCalls.Load() != upd0 {
		t.Fatal("Update on GET")
	}
	if market.NavigatorResolveCalls.Load() != res0 {
		t.Fatal("resolve on GET")
	}
	if st.Navigators == nil {
		t.Fatal("nil navigators")
	}
}

func TestN31_ClipPreservesIntersectingLine(t *testing.T) {
	lines := []market.NavigatorLineDTO{
		{Time1: 100, Time2: 500, Y1: 1, Y2: 5},
		{Time1: 1, Time2: 50, Y1: 1, Y2: 2},
	}
	got := market.ClipNavigatorLinesToTimeRange(lines, 200, 400)
	if len(got) != 1 {
		t.Fatalf("len=%d", len(got))
	}
	if got[0].Time1 != 200 {
		t.Fatalf("Time1=%d", got[0].Time1)
	}
	_ = time.Now()
	_ = exchange.Kline{}
}
