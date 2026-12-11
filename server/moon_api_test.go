package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestHandleMoon_RejectsBadMethodAndMonthly(t *testing.T) {
	d := &DashboardServer{}
	rec := httptest.NewRecorder()
	d.handleMoon(rec, httptest.NewRequest(http.MethodPost, "/api/moon", nil))
	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("post %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	d.handleMoon(rec, httptest.NewRequest(http.MethodGet, "/api/moon?tf=1M", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("monthly %d", rec.Code)
	}
	if body := rec.Body.String(); !strings.Contains(body, `"unsupported":true`) {
		t.Fatalf("monthly body %s", body)
	}
}
