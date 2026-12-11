package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"trading_bot/indicators"
)

func TestHandleWeekend_RejectsBadMethodAndKeep(t *testing.T) {
	d := &DashboardServer{}
	rec := httptest.NewRecorder()
	d.handleWeekend(rec, httptest.NewRequest(http.MethodPost, "/api/weekend", nil))
	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("post %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	d.handleWeekend(rec, httptest.NewRequest(http.MethodGet, "/api/weekend?tf=1m&keep=0", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("keep 0 %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	d.handleWeekend(rec, httptest.NewRequest(http.MethodGet, "/api/weekend?tf=nope", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("tf %d", rec.Code)
	}
}

func TestWeekendRangesJSONOldestFirstCloseTimeRight(t *testing.T) {
	sat := time.Date(2024, 1, 6, 0, 0, 0, 0, time.UTC).UnixMilli()
	sun := time.Date(2024, 1, 7, 0, 0, 0, 0, time.UTC).UnixMilli()
	mon := time.Date(2024, 1, 8, 0, 0, 0, 0, time.UTC).UnixMilli()
	nextSat := time.Date(2024, 1, 13, 0, 0, 0, 0, time.UTC).UnixMilli()
	day := 24 * time.Hour.Milliseconds()
	boxes, err := indicators.ReplayWeekend(50, []indicators.WeekendBar{
		{OpenTime: sat, CloseTime: sat + day, High: 2, Low: 1},
		{OpenTime: sun, CloseTime: sun + day, High: 4, Low: 0},
		{OpenTime: mon, CloseTime: mon + day, High: 1, Low: 1},
		{OpenTime: nextSat, CloseTime: nextSat + day, High: 5, Low: 3},
	}, false)
	if err != nil {
		t.Fatal(err)
	}
	out := weekendRangesJSON(boxes)
	if len(out) != 2 {
		t.Fatalf("len %d", len(out))
	}
	if out[0].LeftMs != sat || out[1].LeftMs != nextSat {
		t.Fatalf("order %+v", out)
	}
	if out[0].RightMs != sun+day {
		t.Fatalf("right is last CloseTime, got %d", out[0].RightMs)
	}
	if out[0].Complete != true || out[1].Complete != false {
		t.Fatalf("complete flags %+v", out)
	}
}
