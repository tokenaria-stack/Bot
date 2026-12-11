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

// handleMA serves GET /api/ma. The query carries one chart's line list.
// The handler builds a fresh book and replays loaded bars. It does not keep
// that book on the server, so two charts do not share calculation state.
func (d *DashboardServer) handleMA(w http.ResponseWriter, r *http.Request) {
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
	lines, err := parseMALines(q.Get("lines"))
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
	prices := make([]market.MAPrice, len(bars))
	times := make([]int64, len(bars))
	lastForming := false
	for i, k := range bars {
		prices[i] = market.MAPrice{Open: k.Open, High: k.High, Low: k.Low, Close: k.Close}
		times[i] = k.OpenTime
		if i == len(bars)-1 && data.IsFormingCloseTime(k.CloseTime, now) {
			lastForming = true
		}
	}
	replayed, err := market.ReplayMAPrices(lines, prices, lastForming)
	if err != nil {
		writeVAPError(w, http.StatusBadRequest, err.Error())
		return
	}
	type point struct {
		Time  int64   `json:"time"`
		Value float64 `json:"value"`
	}
	type series struct {
		ID     string  `json:"id"`
		Type   string  `json:"type"`
		Length int     `json:"length"`
		Color  string  `json:"color"`
		Width  int     `json:"width"`
		Style  string  `json:"style"`
		Points []point `json:"points"`
	}
	out := make([]series, 0, len(lines))
	for _, line := range lines {
		if !line.Enabled {
			continue
		}
		item := series{
			ID: line.ID, Type: string(line.Type), Length: line.Length,
			Color: line.Color, Width: line.Width, Style: line.Style,
			Points: []point{},
		}
		for i, bar := range replayed {
			if i >= len(times) {
				break
			}
			for _, p := range bar.Points {
				if p.ID != line.ID {
					continue
				}
				at, ok := market.MAPlotIndex(i, line.Offset, len(times))
				if !ok {
					continue
				}
				item.Points = append(item.Points, point{Time: times[at] / 1000, Value: p.Value})
			}
		}
		out = append(out, item)
	}
	writeJSON(w, map[string]any{
		"ok":        true,
		"symbol":    d.symbol,
		"timeframe": specTF.ID,
		"lines":     out,
	})
}

type maLineQuery struct {
	ID      string `json:"id"`
	Type    string `json:"type"`
	Length  int    `json:"length"`
	Source  string `json:"source"`
	Offset  int    `json:"offset"`
	Color   string `json:"color"`
	Width   int    `json:"width"`
	Style   string `json:"style"`
	Enabled *bool  `json:"enabled"`
}

// maCandleLimit is how many chart bars to replay. An empty query keeps the
// chart-state default. A chart that has scrolled further passes its loaded count.
// The cap is the existing state maximum, not a second history window.
// maWindowEnd is the last loaded chart candle, in milliseconds.
// Zero means the caller did not name a window, so the load keeps its own end.
func maWindowEnd(raw string) (int64, error) {
	if raw == "" {
		return 0, nil
	}
	n, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || n <= 0 {
		return 0, errMAHistory
	}
	return n, nil
}

// trimMABars drops candles the chart has not loaded. The store merge can
// append the live tip after a historical end. Those bars are not part of
// this chart's window.
func trimMABars(bars []exchange.Kline, endMs int64) []exchange.Kline {
	out := bars[:0:0]
	for _, bar := range bars {
		if bar.OpenTime <= endMs {
			out = append(out, bar)
		}
	}
	return out
}

func maCandleLimit(raw string) (int, error) {
	if raw == "" {
		return defaultStateCandleLimit, nil
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < 1 {
		return 0, errMAHistory
	}
	if n > maxStateCandleLimit {
		n = maxStateCandleLimit
	}
	return n, nil
}

func parseMALines(raw string) ([]market.MALine, error) {
	if raw == "" {
		return nil, nil
	}
	var rows []maLineQuery
	if err := json.Unmarshal([]byte(raw), &rows); err != nil {
		return nil, err
	}
	if len(rows) > market.MAMaxLines {
		return nil, errMALimit
	}
	lines := make([]market.MALine, 0, len(rows))
	seen := map[string]bool{}
	for _, row := range rows {
		if row.ID == "" || seen[row.ID] {
			return nil, errMAIdentity
		}
		seen[row.ID] = true
		kind := market.MAType(row.Type)
		if kind != market.MATypeSMA && kind != market.MATypeEMA {
			return nil, errMAType
		}
		if row.Length < 1 {
			return nil, errMALength
		}
		if _, err := market.MASourceValue(row.Source, market.MAPrice{}); err != nil {
			return nil, err
		}
		if row.Offset > 500 || row.Offset < -500 {
			return nil, errMAHistory
		}
		on := true
		if row.Enabled != nil {
			on = *row.Enabled
		}
		lines = append(lines, market.MALine{
			ID: row.ID, Type: kind, Length: row.Length, Source: row.Source,
			Offset: row.Offset, Color: row.Color, Width: row.Width, Style: row.Style,
			Enabled: on,
		})
	}
	return lines, nil
}

type maAPIError string

func (e maAPIError) Error() string { return string(e) }

const (
	errMALimit    maAPIError = "ma line limit"
	errMAHistory  maAPIError = "bad ma history"
	errMAIdentity maAPIError = "ma id required"
	errMAType     maAPIError = "bad ma type"
	errMALength   maAPIError = "bad ma length"
)
