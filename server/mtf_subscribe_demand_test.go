package server

import (
	"testing"

	"trading_bot/core/nodes"
	"trading_bot/exchange"
	"trading_bot/market"
)

func TestNativeBootIncludesPrimaryAndHour(t *testing.T) {
	ids := exchange.NativeBinanceIDs()
	have := map[string]bool{}
	for _, id := range ids {
		have[id] = true
	}
	if !have["15m"] || !have["1h"] {
		t.Fatalf("NativeBinanceIDs must include 15m and 1h for M1 live demand, got %v", ids)
	}
}

func TestSubscribeExtraTFTouchesExistingFrameDemand(t *testing.T) {
	prev := market.GetEngineMode()
	t.Cleanup(func() { market.SetEngineMode(prev) })
	market.SetEngineMode(market.EngineModeChartOnly)

	f15 := demandFrame("15m")
	f1h := demandFrame("1h")
	d := NewDashboardServer(map[string]*market.Frame{
		"15m": f15,
		"1h":  f1h,
	}, nil, "BTCUSDT", nil, false, false, "15m")

	client := &WSClient{plotIDs: []string{"woz_vol_rsi_ema12"}}
	d.clients[client] = true
	d.setClientSubscribeTFs(client, "15m", []string{"15m", "1h"}, []string{"woz_vol_rsi_ema12"}, nil, nil)

	if !d.clientWantsTF(client, "15m") || !d.clientWantsTF(client, "1h") {
		t.Fatalf("client must want both subscribed TFs")
	}

	want := nodes.WozduhMaskForPlots([]string{"woz_vol_rsi_ema12"})
	m15, _, _ := f15.WozduhLiveStats()
	m1h, _, _ := f1h.WozduhLiveStats()
	if m15 != want {
		t.Fatalf("15m demand %#b want %#b", m15, want)
	}
	if m1h != want {
		t.Fatalf("1h extra subscribe must set Frame demand, got %#b want %#b", m1h, want)
	}

	d.setClientSubscribeTFs(client, "15m", nil, []string{"woz_vol_rsi_ema12"}, nil, nil)
	if d.clientWantsTF(client, "1h") {
		t.Fatalf("removing extra TF from subscribe must drop 1h from client union")
	}
	m1h, _, _ = f1h.WozduhLiveStats()
	if m1h != 0 {
		t.Fatalf("1h demand after unsubscribe %#b want 0", m1h)
	}
}

func TestSubscribeSlotsByTfIsolatesPlotDemand(t *testing.T) {
	prev := market.GetEngineMode()
	t.Cleanup(func() { market.SetEngineMode(prev) })
	market.SetEngineMode(market.EngineModeChartOnly)

	f15 := demandFrame("15m")
	f1h := demandFrame("1h")
	d := NewDashboardServer(map[string]*market.Frame{
		"15m": f15,
		"1h":  f1h,
	}, nil, "BTCUSDT", nil, false, false, "15m")

	client := &WSClient{}
	d.clients[client] = true
	d.setClientSubscribeTFs(client, "15m", []string{"15m", "1h"}, nil, nil, map[string][]string{
		"15m": {"woz_vol_rsi_ema12"},
		"1h":  {"woz_rsi_close_ema7"},
	})

	want15 := nodes.WozduhMaskForPlots([]string{"woz_vol_rsi_ema12"})
	want1h := nodes.WozduhMaskForPlots([]string{"woz_rsi_close_ema7"})
	m15, _, _ := f15.WozduhLiveStats()
	m1h, _, _ := f1h.WozduhLiveStats()
	if m15 != want15 {
		t.Fatalf("15m demand %#b want %#b", m15, want15)
	}
	if m1h != want1h {
		t.Fatalf("1h demand %#b want %#b", m1h, want1h)
	}

	ids15, keyed := client.plotIDsForTF("15m")
	if !keyed || len(ids15) != 1 || ids15[0] != "woz_vol_rsi_ema12" {
		t.Fatalf("15m plotIDs=%v keyed=%v", ids15, keyed)
	}
	ids1h, _ := client.plotIDsForTF("1h")
	if len(ids1h) != 1 || ids1h[0] != "woz_rsi_close_ema7" {
		t.Fatalf("1h plotIDs=%v", ids1h)
	}
}
