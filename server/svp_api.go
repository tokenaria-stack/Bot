package server

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/market"
)

// handleSVP serves GET /api/svp for the configured named sessions.
// With no sessions query, the three Trading Sessions defaults are used.
// GET /api/vap is unchanged and remains the FRVP path.
//
// History is the primary chart's loaded candle window: limit and endTime from
// the client, then the same loadKlines + trimMABars path as MA / Weekend.
// endTime is that window's last candle open, not wall-clock now. Seconds and
// derived frames stay on their current RAM-only source. No extra archive page.
func (d *DashboardServer) handleSVP(w http.ResponseWriter, r *http.Request) {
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
	named, err := parseSVPSessions(q.Get("sessions"))
	if err != nil {
		writeVAPError(w, http.StatusBadRequest, err.Error())
		return
	}
	rows := 24
	if raw := q.Get("rows"); raw != "" {
		rows, err = strconv.Atoi(raw)
		if err != nil || rows < 1 || rows > vapAPIMaxRows {
			writeVAPError(w, http.StatusBadRequest, "bad rows")
			return
		}
	}
	va := 70.0
	if raw := q.Get("vaPercent"); raw != "" {
		va, err = strconv.ParseFloat(raw, 64)
		if err != nil || va <= 0 || va > 100 {
			writeVAPError(w, http.StatusBadRequest, "bad vaPercent")
			return
		}
	}
	interval := specTF.BinanceInterval
	if interval == "" {
		interval = specTF.ID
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
	closed := make([]exchange.Kline, 0, len(bars))
	for _, k := range bars {
		if data.IsFormingCloseTime(k.CloseTime, now) {
			continue
		}
		closed = append(closed, k)
	}
	var out []market.SVPOccurrence
	for _, spec := range named {
		part, err := market.BuildNamedSessionProfiles(closed, spec, rows, va, now, interval)
		if err != nil {
			writeVAPError(w, http.StatusBadRequest, err.Error())
			return
		}
		out = append(out, part...)
	}
	if out == nil {
		out = []market.SVPOccurrence{}
	}
	writeJSON(w, map[string]any{
		"ok":         true,
		"symbol":     d.symbol,
		"timeframe":  specTF.ID,
		"sessions":   out,
		"barSource":  "chart-timeframe-loaded-history",
		"closedOnly": true,
	})
}

type svpSessionQuery struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Timezone string `json:"timezone"`
	Start    string `json:"start"`
	End      string `json:"end"`
	Weekdays string `json:"weekdays"`
	Enabled  *bool  `json:"enabled"`
}

func defaultSVPSessions() []market.NamedWindowSpec {
	all := market.AllWeekdays()
	return []market.NamedWindowSpec{
		{ID: "tokyo", Name: "Tokyo", Timezone: "Asia/Tokyo", Start: market.Clock{9, 0}, End: market.Clock{15, 0}, Weekdays: all, Enabled: true},
		{ID: "london", Name: "London", Timezone: "Europe/London", Start: market.Clock{8, 30}, End: market.Clock{16, 30}, Weekdays: all, Enabled: true},
		{ID: "newyork", Name: "New York", Timezone: "America/New_York", Start: market.Clock{9, 30}, End: market.Clock{16, 0}, Weekdays: all, Enabled: true},
	}
}

func parseSVPSessions(raw string) ([]market.NamedWindowSpec, error) {
	if strings.TrimSpace(raw) == "" {
		return defaultSVPSessions(), nil
	}
	var rows []svpSessionQuery
	if err := json.Unmarshal([]byte(raw), &rows); err != nil || len(rows) == 0 {
		return nil, errString("bad sessions")
	}
	out := make([]market.NamedWindowSpec, 0, len(rows))
	for _, row := range rows {
		if row.Enabled != nil && !*row.Enabled {
			continue
		}
		start, err := parseSVPClock(row.Start)
		if err != nil {
			return nil, errString("bad start")
		}
		end, err := parseSVPClock(row.End)
		if err != nil {
			return nil, errString("bad end")
		}
		mask, err := parseSVPWeekdays(row.Weekdays)
		if err != nil {
			return nil, errString("bad weekdays")
		}
		id := strings.TrimSpace(row.ID)
		if id == "" {
			id = strings.TrimSpace(row.Name)
		}
		name := strings.TrimSpace(row.Name)
		if name == "" {
			name = id
		}
		tz := strings.TrimSpace(row.Timezone)
		if tz == "" {
			tz = "UTC"
		}
		out = append(out, market.NamedWindowSpec{
			ID: id, Name: name, Timezone: tz, Start: start, End: end, Weekdays: mask, Enabled: true,
		})
	}
	return out, nil
}

func parseSVPClock(raw string) (market.Clock, error) {
	if raw == "" {
		return market.Clock{}, errSVPClock
	}
	parts := strings.Split(raw, ":")
	if len(parts) != 2 {
		return market.Clock{}, errSVPClock
	}
	h, err1 := strconv.Atoi(parts[0])
	m, err2 := strconv.Atoi(parts[1])
	if err1 != nil || err2 != nil {
		return market.Clock{}, errSVPClock
	}
	c := market.Clock{Hour: h, Minute: m}
	if h < 0 || h > 23 || m < 0 || m > 59 {
		return market.Clock{}, errSVPClock
	}
	return c, nil
}

func parseSVPWeekdays(raw string) (market.WeekdayMask, error) {
	if raw == "" {
		return market.AllWeekdays(), nil
	}
	var days []time.Weekday
	for _, part := range strings.Split(raw, ",") {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		n, err := strconv.Atoi(part)
		if err != nil || n < 0 || n > 6 {
			return 0, errSVPClock
		}
		days = append(days, time.Weekday(n))
	}
	if len(days) == 0 {
		return 0, errSVPClock
	}
	return market.Weekdays(days...), nil
}

var errSVPClock = errString("bad clock")

type errString string

func (e errString) Error() string { return string(e) }
