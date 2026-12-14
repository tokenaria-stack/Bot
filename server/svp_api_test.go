package server

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"trading_bot/exchange"
)

func TestHandleSVP_Validation(t *testing.T) {
	d := &DashboardServer{symbol: "BTCUSDT"}
	rec := httptest.NewRecorder()
	d.handleSVP(rec, httptest.NewRequest(http.MethodPost, "/api/svp", nil))
	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("POST %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	d.handleSVP(rec, httptest.NewRequest(http.MethodGet, "/api/svp?tf=1m&sessions=not-json", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("bad sessions code=%d body=%s", rec.Code, rec.Body.String())
	}
	named, err := parseSVPSessions("")
	if err != nil || len(named) != 3 || named[0].ID != "tokyo" || named[1].Name != "London" || named[2].Timezone != "America/New_York" {
		t.Fatalf("%v %+v", err, named)
	}
	rec = httptest.NewRecorder()
	d.handleSVP(rec, httptest.NewRequest(http.MethodGet, "/api/svp?tf=nope&start=09:30&end=16:00", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("bad tf %d", rec.Code)
	}
}

func TestHandleSVP_WindowQuery(t *testing.T) {
	d := &DashboardServer{symbol: "BTCUSDT"}
	rec := httptest.NewRecorder()
	d.handleSVP(rec, httptest.NewRequest(http.MethodGet, "/api/svp?tf=1m&limit=0", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("bad limit %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	d.handleSVP(rec, httptest.NewRequest(http.MethodGet, "/api/svp?tf=1m&endTime=-1", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("bad endTime %d", rec.Code)
	}
	end := int64(1_700_000_000_000)
	bars := []exchange.Kline{
		{OpenTime: end - 60_000},
		{OpenTime: end},
		{OpenTime: end + 60_000},
	}
	got := trimMABars(bars, end)
	if len(got) != 2 || got[1].OpenTime != end {
		t.Fatalf("historical end kept live tip: %+v", got)
	}
	n, err := maWindowEnd("1700000000000")
	if err != nil || n != 1_700_000_000_000 {
		t.Fatalf("endTime %d %v", n, err)
	}
	if n, err = maWindowEnd(""); err != nil || n != 0 {
		t.Fatalf("empty endTime %d %v", n, err)
	}
	limit, err := maCandleLimit("8000")
	if err != nil || limit != 8000 {
		t.Fatalf("limit %d %v", limit, err)
	}
}
