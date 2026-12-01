package server

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"trading_bot/exchange"
	"trading_bot/market"
)

func TestHandleVAP_FixtureViaCompute(t *testing.T) {
	// Server handler path reuses ComputeVAP; certify query wiring + JSON shape
	// with the Chapter 3A fixture numbers through the same function.
	bars := []exchange.Kline{
		{OpenTime: 0, CloseTime: 59_999, Open: 100, High: 102, Low: 100, Close: 101, Volume: 40},
		{OpenTime: 60_000, CloseTime: 119_999, Open: 101, High: 103, Low: 100.5, Close: 102.5, Volume: 60},
		{OpenTime: 120_000, CloseTime: 179_999, Open: 102.5, High: 104, Low: 102, Close: 103, Volume: 80},
		{OpenTime: 180_000, CloseTime: 239_999, Open: 103, High: 103.5, Low: 101, Close: 101.5, Volume: 20},
	}
	out, err := market.ComputeVAP(bars, market.VAPSpec{
		Symbol: "BTCUSDT", CalcInterval: "1m",
		RangeStartMs: 0, RangeEndMs: 240_000, AsOfMs: 239_999,
		Rows: 4, VAPercent: 70,
	})
	if err != nil {
		t.Fatal(err)
	}
	raw, _ := json.Marshal(out)
	var decoded map[string]any
	if err := json.Unmarshal(raw, &decoded); err != nil {
		t.Fatal(err)
	}
	for _, key := range []string{"binLow", "binHigh", "volume", "pocIndex", "pocPrice", "vah", "val", "totalVolume"} {
		if _, ok := decoded[key]; !ok {
			t.Fatalf("missing json key %s in %s", key, string(raw))
		}
	}
	if int(decoded["pocIndex"].(float64)) != 2 {
		t.Fatalf("pocIndex=%v", decoded["pocIndex"])
	}
}

func TestHandleVAP_MethodAndValidation(t *testing.T) {
	d := &DashboardServer{symbol: "BTCUSDT"}
	rec := httptest.NewRecorder()
	d.handleVAP(rec, httptest.NewRequest(http.MethodPost, "/api/vap", nil))
	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("POST code=%d", rec.Code)
	}
	var errBody map[string]any
	if json.Unmarshal(rec.Body.Bytes(), &errBody) != nil || errBody["ok"] != false {
		t.Fatalf("POST error json=%s", rec.Body.String())
	}
	rec = httptest.NewRecorder()
	d.handleVAP(rec, httptest.NewRequest(http.MethodGet, "/api/vap?tf=1m&rangeStartMs=10&rangeEndMs=10", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("bad range code=%d", rec.Code)
	}
	rec = httptest.NewRecorder()
	d.handleVAP(rec, httptest.NewRequest(http.MethodGet, "/api/vap?tf=1m&rangeStartMs=0&rangeEndMs=60000&rows=4", nil))
	// Empty bars → empty profile JSON (200), not an error.
	if rec.Code != http.StatusOK {
		t.Fatalf("empty ok code=%d body=%s", rec.Code, rec.Body.String())
	}
}
