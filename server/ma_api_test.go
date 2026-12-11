package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"trading_bot/exchange"
)

func TestHandleMA_RejectsBadRequests(t *testing.T) {
	d := &DashboardServer{}
	rec := httptest.NewRecorder()
	d.handleMA(rec, httptest.NewRequest(http.MethodPost, "/api/ma", nil))
	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("post %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	d.handleMA(rec, httptest.NewRequest(http.MethodGet, "/api/ma?tf=1m&lines=not-json", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("json %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	d.handleMA(rec, httptest.NewRequest(http.MethodGet, "/api/ma?tf=nope&lines=[]", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("tf %d", rec.Code)
	}
}

func TestTrimMABars_DropsTheLiveTipAfterTheChartWindow(t *testing.T) {
	end := int64(1_700_000_000_000)
	bars := []exchange.Kline{
		{OpenTime: end - 120_000, Close: 1},
		{OpenTime: end, Close: 2},
		{OpenTime: end + 900_000, Close: 9},
	}
	got := trimMABars(bars, end)
	if len(got) != 2 || got[1].OpenTime != end {
		t.Fatalf("window %+v", got)
	}
	n, err := maWindowEnd("1700000000000")
	if err != nil || n != end {
		t.Fatalf("end %d %v", n, err)
	}
	if n, err = maWindowEnd(""); err != nil || n != 0 {
		t.Fatalf("empty %d %v", n, err)
	}
}

func TestMACandleLimit_UsesChartCountAboveTheDefault(t *testing.T) {
	n, err := maCandleLimit("8000")
	if err != nil || n != 8000 {
		t.Fatalf("limit %d %v", n, err)
	}
	n, err = maCandleLimit("")
	if err != nil || n != defaultStateCandleLimit {
		t.Fatalf("default %d %v", n, err)
	}
	n, err = maCandleLimit("999999")
	if err != nil || n != maxStateCandleLimit {
		t.Fatalf("cap %d %v", n, err)
	}
	if _, err := maCandleLimit("0"); err == nil {
		t.Fatal("zero")
	}
}

func TestParseMALines_CapAndIdentity(t *testing.T) {
	if _, err := parseMALines(`[{"id":"a","type":"ema","length":7},{"id":"a","type":"sma","length":9}]`); err == nil {
		t.Fatal("duplicate id")
	}
	var b strings.Builder
	b.WriteByte('[')
	for i := 0; i < 13; i++ {
		if i > 0 {
			b.WriteByte(',')
		}
		b.WriteString(`{"id":"ma-`)
		b.WriteString(string(rune('a' + i)))
		b.WriteString(`","type":"sma","length":2}`)
	}
	b.WriteByte(']')
	if _, err := parseMALines(b.String()); err == nil {
		t.Fatal("cap")
	}
	lines, err := parseMALines(`[{"id":"e","type":"ema","length":7,"enabled":false}]`)
	if err != nil || len(lines) != 1 || lines[0].Enabled {
		t.Fatalf("%+v %v", lines, err)
	}
}
