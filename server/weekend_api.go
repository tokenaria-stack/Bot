package server

import (
	"net/http"
	"strconv"
	"time"

	"trading_bot/data"
	"trading_bot/indicators"
)

type weekendRangeJSON struct {
	LeftMs   int64   `json:"leftMs"`
	RightMs  int64   `json:"rightMs"`
	High     float64 `json:"high"`
	Low      float64 `json:"low"`
	Complete bool    `json:"complete"`
}

// handleWeekend serves GET /api/weekend for one chart's loaded candle window.
// Ranges stay oldest-first from ReplayWeekend. endTime is that window's last candle.
func (d *DashboardServer) handleWeekend(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeVAPError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	q := r.URL.Query()
	tf := q.Get("tf")
	if tf == "" {
		writeVAPError(w, http.StatusBadRequest, "tf required")
		return
	}
	specTF, err := ResolveTimeframe(tf)
	if err != nil {
		writeVAPError(w, http.StatusBadRequest, "bad tf")
		return
	}
	keep, err := weekendKeep(q.Get("keep"))
	if err != nil {
		writeVAPError(w, http.StatusBadRequest, err.Error())
		return
	}
	limit, err := maCandleLimit(q.Get("limit"))
	if err != nil {
		writeVAPError(w, http.StatusBadRequest, err.Error())
		return
	}
	endMs, err := maWindowEnd(q.Get("endTime"))
	if err != nil {
		writeVAPError(w, http.StatusBadRequest, err.Error())
		return
	}
	bars := d.loadKlines(r.Context(), specTF, limit, endMs)
	if endMs > 0 {
		bars = trimMABars(bars, endMs)
	}
	now := time.Now().UnixMilli()
	in := make([]indicators.WeekendBar, len(bars))
	lastForming := false
	for i, k := range bars {
		in[i] = indicators.WeekendBar{
			OpenTime: k.OpenTime, CloseTime: k.CloseTime, High: k.High, Low: k.Low,
		}
		if i == len(bars)-1 && data.IsFormingCloseTime(k.CloseTime, now) {
			lastForming = true
		}
	}
	boxes, err := indicators.ReplayWeekend(keep, in, lastForming)
	if err != nil {
		writeVAPError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, map[string]any{
		"ok": true, "symbol": d.symbol, "timeframe": specTF.ID,
		"ranges": weekendRangesJSON(boxes),
	})
}

func weekendKeep(raw string) (int, error) {
	if raw == "" {
		return indicators.WeekendRangeKeepDefault, nil
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < indicators.WeekendRangeKeepMin || n > indicators.WeekendRangeKeepMax {
		return 0, errMAHistory
	}
	return n, nil
}

func weekendRangesJSON(boxes []indicators.WeekendBox) []weekendRangeJSON {
	out := make([]weekendRangeJSON, 0, len(boxes))
	for _, box := range boxes {
		out = append(out, weekendRangeJSON{
			LeftMs:   box.StartTime,
			RightMs:  box.EndTime,
			High:     box.High,
			Low:      box.Low,
			Complete: box.Complete,
		})
	}
	return out
}
