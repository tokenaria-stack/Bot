package server

import (
	"net/http"
	"strconv"
	"time"

	"trading_bot/data"
	"trading_bot/indicators"
)

// handleBB serves GET /api/bb for one chart's loaded candle window.
// The book is not kept on the server. endTime is that window's last candle.
func (d *DashboardServer) handleBB(w http.ResponseWriter, r *http.Request) {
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
	basis := q.Get("basis")
	if basis == "" {
		basis = "sma"
	}
	length := 20
	if raw := q.Get("length"); raw != "" {
		length, err = strconv.Atoi(raw)
		if err != nil {
			writeVAPError(w, http.StatusBadRequest, "bad band length")
			return
		}
	}
	mult := 2.0
	if raw := q.Get("mult"); raw != "" {
		mult, err = strconv.ParseFloat(raw, 64)
		if err != nil {
			writeVAPError(w, http.StatusBadRequest, "bad band multiplier")
			return
		}
	}
	source := q.Get("source")
	if source == "" {
		source = "close"
	}
	offset := 0
	if raw := q.Get("offset"); raw != "" {
		offset, err = strconv.Atoi(raw)
		if err != nil || offset > 500 || offset < -500 {
			writeVAPError(w, http.StatusBadRequest, "bad band offset")
			return
		}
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
	samples := make([]float64, len(bars))
	times := make([]int64, len(bars))
	lastForming := false
	for i, k := range bars {
		samples[i], err = indicators.BandSource(source, k.Open, k.High, k.Low, k.Close)
		if err != nil {
			writeVAPError(w, http.StatusBadRequest, err.Error())
			return
		}
		times[i] = k.OpenTime
		if i == len(bars)-1 && data.IsFormingCloseTime(k.CloseTime, now) {
			lastForming = true
		}
	}
	values, err := indicators.ReplayBand(basis, length, mult, samples, lastForming)
	if err != nil {
		writeVAPError(w, http.StatusBadRequest, err.Error())
		return
	}
	type point struct {
		Time  int64   `json:"time"`
		Value float64 `json:"value"`
	}
	basisPts := []point{}
	upperPts := []point{}
	lowerPts := []point{}
	for i, v := range values {
		if !v.Ready {
			continue
		}
		at, ok := indicators.BandPlotIndex(i, offset, len(times))
		if !ok {
			continue
		}
		sec := times[at] / 1000
		basisPts = append(basisPts, point{Time: sec, Value: v.Basis})
		upperPts = append(upperPts, point{Time: sec, Value: v.Upper})
		lowerPts = append(lowerPts, point{Time: sec, Value: v.Lower})
	}
	writeJSON(w, map[string]any{
		"ok":        true,
		"symbol":    d.symbol,
		"timeframe": specTF.ID,
		"basis":     basisPts,
		"upper":     upperPts,
		"lower":     lowerPts,
	})
}
