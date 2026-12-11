package server

import (
	"net/http"
	"time"

	"trading_bot/data"
	"trading_bot/indicators"
)

// handleMoon serves GET /api/moon for one chart's loaded candle window.
// The calculator is not kept on the server. endTime is that window's last candle.
func (d *DashboardServer) handleMoon(w http.ResponseWriter, r *http.Request) {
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
	if !indicators.MoonTimeframeSupported(specTF.ID) {
		writeJSON(w, map[string]any{
			"ok": true, "symbol": d.symbol, "timeframe": specTF.ID,
			"unsupported": true, "bars": []any{}, "events": []any{},
		})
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
	closes := make([]int64, len(bars))
	lastForming := false
	for i, k := range bars {
		closes[i] = k.CloseTime
		if i == len(bars)-1 && data.IsFormingCloseTime(k.CloseTime, now) {
			lastForming = true
		}
	}
	samples, err := indicators.ReplayMoon(specTF.ID, closes, lastForming)
	if err != nil {
		writeVAPError(w, http.StatusBadRequest, err.Error())
		return
	}
	type barOut struct {
		Time  int64 `json:"time"`
		Phase int   `json:"phase"`
	}
	type eventOut struct {
		Time  int64   `json:"time"`
		Event int     `json:"event"`
		High  float64 `json:"high"`
		Low   float64 `json:"low"`
	}
	outBars := make([]barOut, 0, len(samples))
	outEvents := make([]eventOut, 0)
	for i, sample := range samples {
		if i >= len(bars) {
			break
		}
		sec := bars[i].OpenTime / 1000
		outBars = append(outBars, barOut{Time: sec, Phase: sample.Phase})
		if sample.Event != 0 {
			outEvents = append(outEvents, eventOut{
				Time: sec, Event: sample.Event, High: bars[i].High, Low: bars[i].Low,
			})
		}
	}
	writeJSON(w, map[string]any{
		"ok": true, "symbol": d.symbol, "timeframe": specTF.ID,
		"unsupported": false, "bars": outBars, "events": outEvents,
	})
}
