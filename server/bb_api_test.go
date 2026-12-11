package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestHandleBB_RejectsBadRequests(t *testing.T) {
	d := &DashboardServer{}
	rec := httptest.NewRecorder()
	d.handleBB(rec, httptest.NewRequest(http.MethodPost, "/api/bb", nil))
	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("post %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	d.handleBB(rec, httptest.NewRequest(http.MethodGet, "/api/bb?tf=nope", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("tf %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	d.handleBB(rec, httptest.NewRequest(http.MethodGet, "/api/bb?tf=1m&basis=wma", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("basis %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	d.handleBB(rec, httptest.NewRequest(http.MethodGet, "/api/bb?tf=1m&offset=501", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("offset %d", rec.Code)
	}
}
