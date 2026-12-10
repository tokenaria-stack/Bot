package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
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
