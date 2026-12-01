package server

import (
	"encoding/json"
	"net/http"
	"strconv"
	"time"

	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/market"
)

const vapAPIMaxRows = 200

// handleVAP serves GET /api/vap — Go-owned Volume-at-Price for FRVP.
// Browser must not rebin; this is the only live VAP calculation path.
//
// Query:
//
//	tf            chart timeframe (required; chart TF of the drawing)
//	rangeStartMs  inclusive (required)
//	rangeEndMs    exclusive (required)
//	asOfMs        optional; 0/omit → server now (causal closed bars)
//	rows          optional (default 24, max 200)
//	binning       linear|log (default linear)
//	vaPercent     optional (default 70)
func (d *DashboardServer) handleVAP(w http.ResponseWriter, r *http.Request) {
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
	rangeStart, err1 := strconv.ParseInt(q.Get("rangeStartMs"), 10, 64)
	rangeEnd, err2 := strconv.ParseInt(q.Get("rangeEndMs"), 10, 64)
	if err1 != nil || err2 != nil || rangeEnd <= rangeStart {
		writeVAPError(w, http.StatusBadRequest, "bad range")
		return
	}
	asOf := int64(0)
	if raw := q.Get("asOfMs"); raw != "" {
		asOf, err = strconv.ParseInt(raw, 10, 64)
		if err != nil || asOf < 0 {
			writeVAPError(w, http.StatusBadRequest, "bad asOfMs")
			return
		}
	}
	if asOf == 0 {
		asOf = time.Now().UnixMilli()
	}
	rows := 0
	if raw := q.Get("rows"); raw != "" {
		rows, err = strconv.Atoi(raw)
		if err != nil || rows < 0 {
			writeVAPError(w, http.StatusBadRequest, "bad rows")
			return
		}
	}
	if rows > vapAPIMaxRows {
		writeVAPError(w, http.StatusBadRequest, "rows too large")
		return
	}
	binning := market.VAPBinning(q.Get("binning"))
	if binning == "" {
		binning = market.VAPBinningLinear
	}
	va := 0.0
	if raw := q.Get("vaPercent"); raw != "" {
		va, err = strconv.ParseFloat(raw, 64)
		if err != nil {
			writeVAPError(w, http.StatusBadRequest, "bad vaPercent")
			return
		}
	}

	interval := specTF.BinanceInterval
	if interval == "" {
		interval = specTF.ID
	}
	bars := d.loadVAPBars(specTF, rangeStart, rangeEnd)
	vapSpec := market.VAPSpec{
		Symbol:       d.symbol,
		CalcInterval: interval,
		RangeStartMs: rangeStart,
		RangeEndMs:   rangeEnd,
		AsOfMs:       asOf,
		Rows:         rows,
		Binning:      binning,
		VAPercent:    va,
	}
	out, err := market.ComputeVAP(bars, vapSpec)
	if err != nil {
		writeVAPError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, out)
}

func writeVAPError(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"error": msg,
		"ok":    false,
	})
}

// loadVAPBars loads candidate closed/archived bars that may intersect the FRVP
// range. ComputeVAP applies the frozen overlap + as-of filter.
func (d *DashboardServer) loadVAPBars(spec TimeframeSpec, rangeStartMs, rangeEndMs int64) []exchange.Kline {
	interval := spec.BinanceInterval
	if interval == "" {
		interval = spec.ID
	}
	pad := int64(0)
	if ms, err := data.IntervalDurationMs(interval); err == nil && ms > 0 {
		pad = ms
	}
	start := rangeStartMs - pad
	if start < 0 {
		start = 0
	}
	endOpen := rangeEndMs // LoadKlines open_time <= end; pad end slightly for open-time query
	if pad > 0 {
		endOpen = rangeEndMs + pad
	}

	var out []exchange.Kline
	candles, loadErr := exchange.LoadContinuousContractFromDB(d.symbol, interval, start, endOpen, 0)
	if loadErr == nil && len(candles) > 0 {
		out = candlesToKlines(candles)
	}
	frame := d.frameKlines(spec)
	if len(frame) > 0 {
		out = exchange.MergeKlineSeries(out, frame, exchange.AuthoritySettled, exchange.AuthorityFinal)
	}
	return out
}
