package server

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"math"
	"net/http"
	"net/url"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"

	"trading_bot/core"
	"trading_bot/core/nodes"
	"trading_bot/data"
	"trading_bot/domain"
	"trading_bot/exchange"
	"trading_bot/market"
	"trading_bot/server/backtest"
	"trading_bot/server/wire"
	"trading_bot/ui_config"
)

const (
	defaultTimeframe        = "1m"
	maxCandlesInState       = 500 // legacy default; overridden by limit query param
	defaultStateCandleLimit = 3000
	maxStateCandleLimit     = 10000
	stateTailPollLimit      = 20 // skip navigators/hasMore for lightweight tail polls
	historyFetchLimit       = 1000
	binanceMaxKlinesLimit   = 1000
	defaultStaticDir        = "web"
)

var errWarmingUp = errors.New("warming_up")

// WSClient wraps a WebSocket connection with a per-connection write mutex.
// gorilla/websocket permits only one concurrent writer per connection.
type WSClient struct {
	Conn        *websocket.Conn
	mu          sync.Mutex
	plotIDs     []string            // nil = unfiltered live plots; snapshot under clientsMu
	plotIDsByTF map[string][]string // per-timeframe demand; nil = use plotIDs for every TF
	facts       *[]string           // nil = omitted facts (all families); &[]string{} = none
	extraTFs    []string            // additional live TFs on the same socket (MTF workspace)
}

func (c *WSClient) plotIDsForTF(tf string) (ids []string, keyed bool) {
	if c == nil {
		return nil, false
	}
	if c.plotIDsByTF != nil {
		cp := append([]string(nil), c.plotIDsByTF[tf]...)
		return cp, true
	}
	return append([]string(nil), c.plotIDs...), false
}

func (c *WSClient) WriteMessage(messageType int, data []byte) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.Conn.WriteMessage(messageType, data)
}

func (c *WSClient) WriteJSON(v any) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.Conn.WriteJSON(v)
}

func (c *WSClient) Close() error {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.Conn.Close()
}

// DashboardServer serves the trading dashboard UI and market state API.
type DashboardServer struct {
	frames           map[string]*market.Frame
	rest             *exchange.BinanceExchange
	symbol           string
	staticDir        string
	upgrader         websocket.Upgrader
	clients          map[*WSClient]bool
	clientTF         map[*WSClient]string
	clientsMu        sync.Mutex
	tradesMu         sync.RWMutex
	trades           []ChartTrade
	tradeHistory     *domain.TradeHistoryStore
	paperTrading     bool
	sandboxMode      bool
	tradingTimeframe string
	htfProvider      *exchange.HTFProvider
	liveNavMu        sync.RWMutex
	liveNavigators   map[string]market.NavigatorUISettings
	master           *market.Runtime
	exchangeWake     func()
	persistQ         *data.PersistenceQueue
	ensureFetch      closedRangeFetchFunc
	ensureMu         sync.Mutex
	ensureInFlight   map[string]*historyEnsureCall
	uiRegistry       *core.UIRegistry
	projector        *wire.Projector
	backtests        backtest.Session
}

// MarketState is the JSON payload for GET /api/state.
type MarketState struct {
	Status           string                               `json:"status,omitempty"`
	Symbol           string                               `json:"symbol"`
	Timeframe        string                               `json:"timeframe"`
	TradingTimeframe string                               `json:"tradingTimeframe"`
	UpdatedAt        int64                                `json:"updatedAt"`
	VolatilityRegime string                               `json:"volatilityRegime"`
	Jurik            float64                              `json:"jurik"`
	BrainStatus      string                               `json:"brainStatus"`
	AIStatus         string                               `json:"aiStatus"`
	Candles          []ChartCandle                        `json:"candles"`
	Oscillators      []ChartOscillator                    `json:"oscillators"`
	FibZones         []ChartFibZone                       `json:"fibZones"`
	Trades           []ChartTrade                         `json:"trades,omitempty"`
	RuntimeState     string                               `json:"masterState,omitempty"`
	PaperTrading     bool                                 `json:"paperTrading,omitempty"`
	SandboxMode      bool                                 `json:"sandboxMode,omitempty"`
	HasMore          bool                                 `json:"hasMore,omitempty"`
	Navigators       map[string]market.NavigatorResultDTO `json:"navigators,omitempty"`
	Annotations      []market.ChartAnnotation             `json:"annotations,omitempty"`
	// Tip slot→wire map (component ids). Header/toolbar reads plots — never Falcon line fields.
	Plots map[string]float64 `json:"plots,omitempty"`
}

// ChartTrade is a virtual or live trade marker for the price chart (time in Unix seconds).
type ChartTrade struct {
	Time            int64    `json:"time"`
	Side            string   `json:"side"`
	Price           float64  `json:"price"`
	Reason          string   `json:"reason,omitempty"`
	Kind            string   `json:"kind,omitempty"` // "entry" or "exit"
	EntryReason     string   `json:"entryReason,omitempty"`
	FactorsSnapshot []string `json:"factorsSnapshot,omitempty"`
}

// ChartFibZone is a horizontal Fibonacci level for the price chart overlay.
type ChartFibZone struct {
	Ratio    float64 `json:"ratio"`
	Price    float64 `json:"price"`
	IsActive bool    `json:"isActive"`
}

// ChartCandle is a bar formatted for Lightweight Charts (time in Unix seconds).
type ChartCandle struct {
	Time   int64   `json:"time"`
	Open   float64 `json:"open"`
	High   float64 `json:"high"`
	Low    float64 `json:"low"`
	Close  float64 `json:"close"`
	Volume float64 `json:"volume,omitempty"`
}

// ChartOscillator is an oscillator point for the sub-panel (time in Unix seconds).
type ChartOscillator struct {
	Time            int64   `json:"time"`
	Jurik           float64 `json:"jurik"`
	RSX             float64 `json:"rsx"`
	RSXSignal       float64 `json:"rsx_signal"`
	Red             float64 `json:"red"`
	Green           float64 `json:"green"`
	RedLine         float64 `json:"redLine"`
	GreenLine       float64 `json:"greenLine"`
	Blue            float64 `json:"blue"`
	RsiPrice        float64 `json:"rsiPrice"`
	EmaRsi          float64 `json:"emaRsi"`
	RsiRsi          float64 `json:"rsiRsi"`
	RsiHl2          float64 `json:"rsiHl2"`
	RsiVolFast      float64 `json:"rsiVolFast"`
	RsiVolSlow      float64 `json:"rsiVolSlow"`
	MacdRsi         float64 `json:"macdRsi"`
	RsiAd           float64 `json:"rsiAd"`
	RsiHl2Vol       float64 `json:"rsiHl2Vol"`
	VolChanMid      float64 `json:"volChanMid"`
	VolChanUp       float64 `json:"volChanUp"`
	VolChanDn       float64 `json:"volChanDn"`
	PriceChanMid    float64 `json:"priceChanMid"`
	PriceChanUp     float64 `json:"priceChanUp"`
	PriceChanDn     float64 `json:"priceChanDn"`
	Marker          string  `json:"marker,omitempty"`
	VolumeSpikeUp   bool    `json:"volumeSpikeUp,omitempty"`
	VolumeSpikeDown bool    `json:"volumeSpikeDown,omitempty"`
}

type warmingUpResponse struct {
	Status string `json:"status"`
}

type wsEnvelope struct {
	Type string `json:"type"`
	Data any    `json:"data,omitempty"`
}

type tickPayload struct {
	Timeframe        string             `json:"timeframe,omitempty"`
	Time             int64              `json:"time"`
	Open             float64            `json:"open"`
	High             float64            `json:"high"`
	Low              float64            `json:"low"`
	Close            float64            `json:"close"`
	Volume           float64            `json:"volume,omitempty"`
	Jurik            float64            `json:"jurik,omitempty"`
	RSX              float64            `json:"rsx,omitempty"`
	RSXSignal        float64            `json:"rsx_signal,omitempty"`
	BrainStatus      string             `json:"brainStatus,omitempty"`
	AIStatus         string             `json:"aiStatus,omitempty"`
	IsClosed         bool               `json:"isClosed,omitempty"`
	VolatilityRegime string             `json:"volatilityRegime,omitempty"`
	Plots            map[string]float64 `json:"plots,omitempty"`
	// Markers come from IndicatorFactEvent projection.
	Marker           string                       `json:"marker,omitempty"`
	Annotations      []wire.Annotation            `json:"annotations,omitempty"`
	WozduhCrossovers []nodes.WozduhCrossoverEvent `json:"wozduhCrossovers,omitempty"`
}

type markerPayload struct {
	Time   int64   `json:"time"`
	Side   string  `json:"side"`
	Price  float64 `json:"price"`
	Reason string  `json:"reason,omitempty"`
	Kind   string  `json:"kind,omitempty"`
}

type historyResponse struct {
	Status      string                               `json:"status"`
	Code        string                               `json:"code,omitempty"`
	Timeframe   string                               `json:"timeframe"`
	Candles     []ChartCandle                        `json:"candles"`
	Oscillators []ChartOscillator                    `json:"oscillators"`
	Trades      []ChartTrade                         `json:"trades,omitempty"`
	HasMore     bool                                 `json:"hasMore"`
	Navigators  map[string]market.NavigatorResultDTO `json:"navigators,omitempty"`
	Annotations []market.ChartAnnotation             `json:"annotations,omitempty"`
}

// NewDashboardServer creates a dashboard server bound to Frame instances.
func NewDashboardServer(
	frames map[string]*market.Frame,
	rest *exchange.BinanceExchange,
	symbol string,
	htfProvider *exchange.HTFProvider,
	paperTrading bool,
	sandboxMode bool,
	tradingTimeframe string,
) *DashboardServer {
	if tradingTimeframe == "" {
		tradingTimeframe = defaultTimeframe
	}
	uiReg, err := ui_config.BuildUIRegistry()
	if err != nil {
		log.Printf("[Dashboard] UI registry build failed: %v", err)
		uiReg = core.NewUIRegistry()
	}
	return &DashboardServer{
		frames:           frames,
		rest:             rest,
		symbol:           exchange.NormalizeFuturesSymbol(symbol),
		staticDir:        defaultStaticDir,
		clients:          make(map[*WSClient]bool),
		clientTF:         make(map[*WSClient]string),
		tradeHistory:     domain.NewTradeHistoryStore(),
		paperTrading:     paperTrading,
		sandboxMode:      sandboxMode,
		tradingTimeframe: tradingTimeframe,
		htfProvider:      htfProvider,
		liveNavigators:   defaultLiveNavigatorPanes(),
		uiRegistry:       uiReg,
		projector:        wire.NewProjector(uiReg),
		upgrader: websocket.Upgrader{
			CheckOrigin: func(r *http.Request) bool { return true },
		},
	}
}

// Start listens on port and serves static assets, /api/state, and /ws.
func (d *DashboardServer) Start(port string) error {
	mux := http.NewServeMux()

	mux.HandleFunc("/api/state", withGzip(d.handleState))
	mux.HandleFunc("/api/history", withGzip(d.handleHistory))
	mux.HandleFunc("/api/vap", withGzip(d.handleVAP))
	mux.HandleFunc("/api/svp", withGzip(d.handleSVP))
	mux.HandleFunc("/api/ma", withGzip(d.handleMA))
	mux.HandleFunc("/api/bb", withGzip(d.handleBB))
	mux.HandleFunc("/api/moon", withGzip(d.handleMoon))
	mux.HandleFunc("/api/weekend", withGzip(d.handleWeekend))
	mux.HandleFunc("/api/settings/indicators", withGzip(d.handleIndicatorSettings))
	mux.HandleFunc("/api/settings/navigators", withGzip(d.handleNavigatorSettings))
	mux.HandleFunc("/api/navigator/demand", withGzip(d.handleNavigatorDemand))
	mux.HandleFunc("/api/ui/manifest", withGzip(d.handleUIManifest))
	mux.HandleFunc("/api/stats", withGzip(d.handleStats))
	mux.HandleFunc("/api/cache/clear", withGzip(d.handleCacheClear))
	mux.HandleFunc("/api/debug/tip-ssot", withGzip(d.handleDebugTipSSOT))
	mux.HandleFunc("/api/research/structural-stop-1", withGzip(d.handleStructuralStop1))
	mux.HandleFunc("/api/research/star-stop", withGzip(d.handleStarStop))
	mux.HandleFunc("/api/research/star-inspection", withGzip(d.handleStarInspection))
	mux.HandleFunc("/api/research/star-lens/sources", withGzip(d.handleStarLensSources))
	mux.HandleFunc("/api/research/star-lens/catalog", withGzip(d.handleStarLensCatalog))
	mux.HandleFunc("/api/research/star-lens/evaluate", withGzip(d.handleStarLensEvaluate))
	mux.HandleFunc("/api/research/star-lens/steps-preview", withGzip(d.handleStarLensStepsPreview))
	mux.HandleFunc("/api/research/star-lens/explain", withGzip(d.handleStarLensExplain))
	mux.HandleFunc("/api/research/star-lens/save", withGzip(d.handleStarLensSave))
	mux.HandleFunc("/api/research/star-lens/rename", withGzip(d.handleStarLensRename))
	mux.HandleFunc("/api/research/star-lens/entries/update", withGzip(d.handleStarLensEntryUpdate))
	mux.HandleFunc("/api/research/star-lens/entries/organize", withGzip(d.handleStarLensEntriesOrganize))
	mux.HandleFunc("/api/research/star-lens/entries/copy", withGzip(d.handleStarLensEntriesCopy))
	mux.HandleFunc("/api/research/star-lens/entries/delete", withGzip(d.handleStarLensEntriesDelete))
	mux.HandleFunc("/api/research/star-lens/entries", withGzip(d.handleStarLensEntries))
	mux.HandleFunc("/api/research/star-lens/compare", withGzip(d.handleStarLensCompare))
	mux.HandleFunc("POST /api/research/backtests", withGzip(d.handleResearchBacktests))
	mux.HandleFunc("GET /api/research/backtests", withGzip(d.handleResearchBacktestsSession))
	mux.HandleFunc("GET /api/research/backtests/{runId}", withGzip(d.handleResearchBacktestRun))
	mux.HandleFunc("DELETE /api/research/backtests/{runId}", withGzip(d.handleResearchBacktestDelete))
	mux.HandleFunc("GET /api/research/backtests/{runId}/trades/{tradeId}", withGzip(d.handleResearchBacktestInspect))
	mux.HandleFunc("POST /api/research/backtests/{runId}/pin", withGzip(d.handleResearchBacktestPin))
	mux.HandleFunc("DELETE /api/research/backtests/{runId}/pin", withGzip(d.handleResearchBacktestUnpin))
	mux.HandleFunc("/ws", d.handleWS)

	webRoot, err := filepath.Abs(d.staticDir)
	if err != nil {
		return err
	}
	mux.Handle("/", http.FileServer(http.Dir(webRoot)))

	log.Printf("[Dashboard] listening on http://localhost%s", port)
	return http.ListenAndServe(port, mux)
}

// ChartCandleFromDomain converts a domain candle; OpenTime is normalized to ms internally.
// Returns false when OHLC is zero, missing, or non-finite.
func ChartCandleFromDomain(c domain.Candle) (ChartCandle, bool) {
	if !validOHLC(c.Open, c.High, c.Low, c.Close) {
		return ChartCandle{}, false
	}
	return ChartCandle{
		Time:   exchange.ChartTimeSec(c.OpenTime),
		Open:   c.Open,
		High:   c.High,
		Low:    c.Low,
		Close:  c.Close,
		Volume: c.Volume,
	}, true
}

// ChartCandleFromKline converts an exchange kline; OpenTime must be milliseconds.
func ChartCandleFromKline(k exchange.Kline) (ChartCandle, bool) {
	return ChartCandleFromDomain(domain.CandleFromKline(k))
}

func validOHLC(open, high, low, closePrice float64) bool {
	vals := []float64{open, high, low, closePrice}
	for _, v := range vals {
		if v <= 0 || math.IsNaN(v) || math.IsInf(v, 0) {
			return false
		}
	}
	return true
}

// RouteChartTick delivers an atomic chart frame (OHLCV + DAG plots + header tip) to
// clients subscribed to this timeframe only (Core 4.2 Timeframe-pure Transport).
// Contract: every live tick carries plots when the Frame DAG frame is available — never price-only.
// Header Jurik/Wozduh come from DAG slots only.
func (d *DashboardServer) RouteChartTick(timeframe string, candle domain.Candle, isClosed bool, dagFrame *core.TickFrame) {
	chart, ok := ChartCandleFromDomain(candle)
	if !ok {
		return
	}
	if timeframe == "" {
		timeframe = d.tradingTimeframe
	}
	if dagFrame == nil {
		if a := d.frameForTimeframe(timeframe); a != nil {
			dagFrame = a.DAGTickFrame()
		}
	}
	var plots map[string]float64
	if dagFrame != nil && d.projector != nil {
		plots = d.projector.BuildTickJSON(dagFrame)
	}
	marker, anns := d.closedRSTVAnnotations(timeframe, candle.OpenTime, isClosed)
	hdr := dagHeaderFromFrame(dagFrame)
	payload := tickPayload{
		Timeframe:        timeframe,
		Time:             chart.Time,
		Open:             chart.Open,
		High:             chart.High,
		Low:              chart.Low,
		Close:            chart.Close,
		Volume:           chart.Volume,
		IsClosed:         isClosed,
		Plots:            plots,
		Marker:           marker,
		Annotations:      anns,
		WozduhCrossovers: closedWozduhCrossovers(d, timeframe, chart.Time, isClosed),
	}
	applyDAGHeaderToTick(&payload, hdr)
	d.routeTick(timeframe, wsEnvelope{Type: "tick", Data: payload})
}

func closedWozduhCrossovers(d *DashboardServer, timeframe string, timeSec int64, isClosed bool) []nodes.WozduhCrossoverEvent {
	if !isClosed || d == nil {
		return nil
	}
	frame := d.frameForTimeframe(timeframe)
	if frame == nil {
		return nil
	}
	return nodes.StampWozduhCrossoverHits(frame.LastWozduhCrossovers(), timeSec)
}

// BroadcastChartTick is deprecated — use RouteChartTick (Core 4.2).
func (d *DashboardServer) BroadcastChartTick(timeframe string, candle domain.Candle, isClosed bool, dagFrame *core.TickFrame) {
	d.RouteChartTick(timeframe, candle, isClosed, dagFrame)
}

// BroadcastTick is deprecated (Shot 9J) — forwards to RouteChartTick (DAG header only).
func (d *DashboardServer) BroadcastTick(timeframe string, candle domain.Candle, isClosed bool, dagFrame *core.TickFrame) {
	d.RouteChartTick(timeframe, candle, isClosed, dagFrame)
}

// BroadcastPriceBar is deprecated (Shot 9B) — forwards to RouteChartTick so legacy callers stay atomic.
func (d *DashboardServer) BroadcastPriceBar(timeframe string, candle domain.Candle) {
	d.RouteChartTick(timeframe, candle, false, nil)
}

// closedRSTVAnnotations emits RSX TV divergence markers when this closed bar confirmed a fact.
func (d *DashboardServer) closedRSTVAnnotations(timeframe string, openTimeMs int64, isClosed bool) (string, []wire.Annotation) {
	if !isClosed || d == nil || d.projector == nil || openTimeMs <= 0 {
		return "", nil
	}
	frame := d.frameForTimeframe(timeframe)
	if frame == nil {
		return "", nil
	}
	events := frame.RSTVFactsConfirmedAt(openTimeMs)
	events = append(events, frame.RSTZZFactsConfirmedAt(openTimeMs)...)
	events = append(events, frame.RSTFractalFactsConfirmedAt(openTimeMs)...)
	if len(events) == 0 {
		return "", nil
	}
	out := make([]wire.Annotation, 0, len(events))
	for _, ev := range events {
		ann, ok := wire.AnnotationFromFact(ev, "rsx")
		if ok {
			out = append(out, ann)
		}
	}
	return "", out
}

func jsonSafeDivState(v float64) bool {
	return !math.IsNaN(v) && !math.IsInf(v, 0)
}

// BroadcastMarker records a trade and pushes a marker to all dashboard clients.
func (d *DashboardServer) BroadcastMarker(side string, price float64, barTime int64, reason, kind string) {
	trade := ChartTrade{
		Time:   barTime,
		Side:   side,
		Price:  price,
		Reason: reason,
		Kind:   kind,
	}
	d.tradesMu.Lock()
	d.trades = append(d.trades, trade)
	d.tradesMu.Unlock()

	d.broadcast(wsEnvelope{
		Type: "marker",
		Data: markerPayload{
			Time:   barTime,
			Side:   side,
			Price:  price,
			Reason: reason,
			Kind:   kind,
		},
	})
}

func (d *DashboardServer) sessionTrades() []ChartTrade {
	d.tradesMu.RLock()
	defer d.tradesMu.RUnlock()
	if len(d.trades) == 0 {
		return nil
	}
	out := make([]ChartTrade, len(d.trades))
	copy(out, d.trades)
	return out
}

// sessionTradesForChart returns executed trade markers for the price chart.
// Orphan entry markers at the tail are dropped when the master state machine
// is IDLE (e.g. failed live order).
func (d *DashboardServer) sessionTradesForChart() []ChartTrade {
	trades := d.sessionTrades()
	if len(trades) == 0 {
		return nil
	}
	if d.master == nil || d.master.State() == market.StateInPosition {
		return trades
	}
	out := trades
	for len(out) > 0 {
		last := out[len(out)-1]
		kind := strings.ToLower(strings.TrimSpace(last.Kind))
		if kind == "" {
			kind = "entry"
		}
		if kind != "entry" {
			break
		}
		out = out[:len(out)-1]
	}
	if len(out) == 0 {
		return nil
	}
	return out
}

// RecordClosedTrade appends a completed round-trip to live or paper history.
func (d *DashboardServer) RecordClosedTrade(trade domain.ClosedTrade, isVirtual bool) {
	if d == nil || d.tradeHistory == nil {
		return
	}
	if isVirtual {
		d.tradeHistory.AppendVirtual(trade)
		return
	}
	d.tradeHistory.AppendReal(trade)
}

func (d *DashboardServer) handleStats(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	mode := r.URL.Query().Get("mode")
	switch mode {
	case "live", "paper":
	default:
		http.Error(w, "query param mode must be live or paper", http.StatusBadRequest)
		return
	}

	if d.tradeHistory == nil {
		writeJSON(w, domain.SessionStats{Mode: mode})
		return
	}
	writeJSON(w, d.tradeHistory.StatsForMode(mode))
}

func (d *DashboardServer) broadcast(msg wsEnvelope) {
	payload, err := json.Marshal(msg)
	if err != nil {
		log.Printf("[Dashboard] broadcast marshal: %v", err)
		return
	}
	d.writeToClients(payload, nil)
}

// BroadcastTimelineHealing notifies all browsers that the canonical timeline is
// unpublishable (Binance disconnect / ingest gap). FE shows buffering and waits.
func (d *DashboardServer) BroadcastTimelineHealing() {
	if d == nil {
		return
	}
	d.broadcast(wsEnvelope{
		Type: "timeline_healing",
		Data: map[string]string{"status": "healing"},
	})
}

// BroadcastTimelinePublishable notifies all browsers that ReconcileTimeline finished
// and a contiguous Frame is ready — FE should atomic-reload the chart once.
func (d *DashboardServer) BroadcastTimelinePublishable() {
	if d == nil {
		return
	}
	d.broadcast(wsEnvelope{
		Type: "timeline_publishable",
		Data: map[string]string{"status": "ready"},
	})
}

// BroadcastExchangeStatus is WS transport only (offline|connecting|up). Not timeline publishable.
func (d *DashboardServer) BroadcastExchangeStatus(phase string) {
	if d == nil {
		return
	}
	p := strings.TrimSpace(phase)
	if p == "" {
		return
	}
	d.broadcast(wsEnvelope{
		Type: "exchange_status",
		Data: map[string]string{"phase": p},
	})
}

// routeTick delivers a chart tick only to clients whose subscribed TF matches (Transport purity).
// Case-sensitive: Binance "1m" (minute) ≠ "1M" (month) — never fold case.
func (d *DashboardServer) routeTick(timeframe string, msg wsEnvelope) {
	want := strings.TrimSpace(timeframe)
	if want == "" {
		return
	}
	tick, isTick := msg.Data.(tickPayload)
	if !isTick {
		payload, err := json.Marshal(msg)
		if err != nil {
			log.Printf("[Dashboard] routeTick marshal: %v", err)
			return
		}
		d.writeToClients(payload, func(client *WSClient) bool {
			return d.clientWantsTF(client, want)
		})
		return
	}
	fullPlots := tick.Plots
	d.clientsMu.Lock()
	type dest struct {
		client  *WSClient
		plotIDs []string
		keyed   bool
	}
	snapshot := make([]dest, 0, len(d.clients))
	for client := range d.clients {
		if !d.clientWantsTF(client, want) {
			continue
		}
		ids, keyed := client.plotIDsForTF(want)
		snapshot = append(snapshot, dest{
			client:  client,
			plotIDs: ids,
			keyed:   keyed,
		})
	}
	d.clientsMu.Unlock()

	var dead []*WSClient
	for _, item := range snapshot {
		if item.keyed {
			tick.Plots = wire.FilterPlotMapExact(fullPlots, item.plotIDs)
		} else {
			tick.Plots = wire.FilterPlotMap(fullPlots, item.plotIDs)
		}
		payload, err := json.Marshal(wsEnvelope{Type: msg.Type, Data: tick})
		if err != nil {
			log.Printf("[Dashboard] routeTick marshal: %v", err)
			continue
		}
		if err := item.client.WriteMessage(websocket.TextMessage, payload); err != nil {
			_ = item.client.Close()
			dead = append(dead, item.client)
		}
	}
	tick.Plots = fullPlots
	if len(dead) == 0 {
		return
	}
	for _, client := range dead {
		d.dropWSClient(client)
	}
}

// writeToClients sends raw WS payload to all clients, or only those matching accept (when non-nil).
func (d *DashboardServer) writeToClients(payload []byte, accept func(*WSClient) bool) {
	d.clientsMu.Lock()
	type dest struct {
		client *WSClient
	}
	snapshot := make([]dest, 0, len(d.clients))
	for client := range d.clients {
		if accept != nil && !accept(client) {
			continue
		}
		snapshot = append(snapshot, dest{client: client})
	}
	d.clientsMu.Unlock()

	var dead []*WSClient
	for _, item := range snapshot {
		if err := item.client.WriteMessage(websocket.TextMessage, payload); err != nil {
			_ = item.client.Close()
			dead = append(dead, item.client)
		}
	}

	if len(dead) == 0 {
		return
	}

	for _, client := range dead {
		d.dropWSClient(client)
	}
}

func parseRSXLookback(r *http.Request) int {
	if r != nil {
		if v := r.URL.Query().Get("rsx_div_lookback"); v != "" {
			if n, err := strconv.Atoi(v); err == nil && n > 0 {
				return n
			}
		}
	}
	return market.GetRSXSettings().DivLookback
}

func hasRSXQueryOverrides(q url.Values) bool {
	keys := []string{
		"rsx_length", "rsx_signal_length", "rsx_source", "rsx_pivot_radius",
		"min_price_delta_ratio", "min_osc_delta", "rsx_div_lookback",
		"price_equal_tolerance", "osc_equal_tolerance",
	}
	for _, k := range keys {
		if v := q.Get(k); v != "" {
			return true
		}
	}
	return false
}

func parseRSXSettingsFromRequest(r *http.Request) market.RSXSettings {
	base := market.GetRSXSettings()
	if r == nil || !hasRSXQueryOverrides(r.URL.Query()) {
		return base
	}
	q := r.URL.Query()
	patch := market.RSXSettings{}
	if v := q.Get("rsx_length"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			patch.Length = n
		}
	}
	if v := q.Get("rsx_signal_length"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			patch.SignalLength = n
		}
	}
	if v := q.Get("rsx_div_lookback"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			patch.DivLookback = n
		}
	}
	if v := q.Get("rsx_source"); v != "" {
		patch.Source = v
	}
	if v := q.Get("rsx_pivot_radius"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			patch.PivotRadius = n
		}
	}
	out := market.NormalizeRSXSettings(mergeRSXSettingsFromPatch(base, patch))
	if v := q.Get("min_price_delta_ratio"); v != "" {
		if f, err := strconv.ParseFloat(v, 64); err == nil {
			out.MinPriceDeltaRatio = f
		}
	}
	if v := q.Get("min_osc_delta"); v != "" {
		if f, err := strconv.ParseFloat(v, 64); err == nil {
			out.MinOscDelta = f
		}
	}
	if v := q.Get("price_equal_tolerance"); v != "" {
		if f, err := strconv.ParseFloat(v, 64); err == nil {
			out.PriceEqualTolerance = f
		}
	}
	if v := q.Get("osc_equal_tolerance"); v != "" {
		if f, err := strconv.ParseFloat(v, 64); err == nil {
			if f < 0 {
				f = 0
			}
			out.OscEqualTolerance = f
		}
	}
	return out
}

func mergeRSXSettingsFromPatch(base, patch market.RSXSettings) market.RSXSettings {
	out := base
	if patch.Length > 0 {
		out.Length = patch.Length
	}
	if patch.DivLookback > 0 {
		out.DivLookback = patch.DivLookback
	}
	if patch.SignalLength > 0 {
		out.SignalLength = patch.SignalLength
	}
	if patch.Source != "" {
		out.Source = patch.Source
	}
	if patch.PivotRadius > 0 {
		out.PivotRadius = patch.PivotRadius
	}
	return out
}

func parseCandleLimit(r *http.Request, defaultLimit, maxLimit int) int {
	if r == nil {
		return defaultLimit
	}
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if limit <= 0 {
		return defaultLimit
	}
	if limit > maxLimit {
		return maxLimit
	}
	return limit
}

func isTailPollRequest(r *http.Request, candleLimit int) bool {
	if r == nil {
		return false
	}
	switch r.URL.Query().Get("poll") {
	case "1", "true", "tail":
		return true
	default:
		return candleLimit > 0 && candleLimit <= stateTailPollLimit
	}
}

func (d *DashboardServer) handleState(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	tf := r.URL.Query().Get("tf")
	if tf == "" {
		tf = d.tradingTimeframe
	}
	reqStart := time.Now()
	defer func() {
		if elapsed := time.Since(reqStart); elapsed >= 50*time.Millisecond {
			log.Printf("[Dashboard] GET /api/state tf=%s completed in %v", tf, elapsed)
		}
	}()

	spec, err := ResolveTimeframe(tf)
	if err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(map[string]string{
			"status":    "unavailable",
			"timeframe": tf,
		})
		return
	}

	endTimeMs := parseStateEndTime(r)
	candleLimit := parseCandleLimit(r, defaultStateCandleLimit, maxStateCandleLimit)
	tailPoll := isTailPollRequest(r, candleLimit)
	if tailPoll && (candleLimit <= 0 || candleLimit > stateTailPollLimit) {
		candleLimit = 5
	}
	navigatorsOnly := r.URL.Query().Get("navigators") == "1"
	if navigatorsOnly {
		candleLimit = 0
		tailPoll = false
	}
	fromMs, _ := strconv.ParseInt(r.URL.Query().Get("fromMs"), 10, 64)
	toMs, _ := strconv.ParseInt(r.URL.Query().Get("toMs"), 10, 64)
	if err := requestCtxErr(r.Context()); err != nil {
		return
	}
	state, err := d.buildMarketState(r.Context(), spec, parseRSXLookback(r), candleLimit, endTimeMs, tailPoll, navigatorsOnly, fromMs, toMs, navigatorPanesFromQuery(r))
	if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
		return
	}
	if errors.Is(err, errWarmingUp) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusServiceUnavailable)
		_ = json.NewEncoder(w).Encode(warmingUpResponse{Status: "warming_up"})
		return
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}

	if err := requestCtxErr(r.Context()); err != nil {
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if err := json.NewEncoder(w).Encode(state); err != nil {
		log.Printf("[Dashboard] encode state: %v", err)
	}
}

func (d *DashboardServer) handleIndicatorSettings(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"settings":   market.GetRSXSettings(),
			"generation": market.RSXSettingsGeneration(),
		})
		return
	case http.MethodPost:
		var req market.RSXSettings
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, "invalid json", http.StatusBadRequest)
			return
		}
		prev := market.GetRSXSettings()
		result := market.ApplyRSXSettings(req)
		replayed := 0
		if result.Changed {
			replayed = d.applyRSXSettingsToFrames(prev, result.Settings)
		}
		impact := market.RSXImpactOfChange(prev, result.Settings)
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"settings":       result.Settings,
			"generation":     result.Generation,
			"changed":        result.Changed,
			"impact":         impact.String(),
			"replayedFrames": replayed,
		})
		return
	default:
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
	}
}

type navigatorSettingsRequest struct {
	Navigators map[string]market.NavigatorUISettings `json:"navigators"`
}

func defaultLiveNavigatorPanes() map[string]market.NavigatorUISettings {
	return market.DefaultLiveNavigatorPanes()
}

// BindMaster wires the live Runtime. Navigator Price engines are admitted
// only by browser demand (handleNavigatorDemand), not by TRADING_TIMEFRAME.
func (d *DashboardServer) BindMaster(m *market.Runtime) {
	d.master = m
	d.syncMasterNavigatorPanes()
}

func (d *DashboardServer) SetExchangeWake(fn func()) {
	if d == nil {
		return
	}
	d.exchangeWake = fn
}

// requestTimelineRetry wakes WS reconnect sleep (if idle) then starts/joins ReconcileTimeline.
func (d *DashboardServer) requestTimelineRetry() {
	if d == nil {
		return
	}
	if d.exchangeWake != nil {
		d.exchangeWake()
	}
	if d.master != nil {
		d.master.OnBinanceReconnect(nil)
	}
}

func (d *DashboardServer) syncNavigatorDemand(tf string) {
	if d.master == nil || tf == "" {
		return
	}
	if err := d.master.SyncNavigatorWorkspace(tf); err != nil {
		log.Printf("[Dashboard] navigator demand %s: %v", tf, err)
	}
}

func (d *DashboardServer) handleNavigatorDemand(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var req struct {
		TF             string          `json:"tf"`
		Hold           bool            `json:"hold"`
		CoverageFromMs int64           `json:"coverageFromMs"`
		CoverageToMs   int64           `json:"coverageToMs"`
		NavSettings    json.RawMessage `json:"navSettings"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	tf := strings.TrimSpace(req.TF)
	if tf == "" {
		http.Error(w, "tf required", http.StatusBadRequest)
		return
	}
	if d.master == nil {
		http.Error(w, "runtime unavailable", http.StatusServiceUnavailable)
		return
	}
	if !req.Hold {
		if err := market.NavigatorSyncHolder("tf:"+tf, nil); err != nil {
			http.Error(w, err.Error(), http.StatusConflict)
			return
		}
		if d.master != nil {
			market.NavigatorDropIsland(d.master.TradingSymbol(), tf)
		}
		writeJSON(w, map[string]any{"ok": true, "tf": tf, "hold": false})
		return
	}
	paneSets := decodeDemandNavigatorPanes(req.NavSettings)
	if len(paneSets) == 0 {
		paneSets = []map[string]market.NavigatorUISettings{d.getLiveNavigatorPanes()}
	}
	if err := d.master.SyncNavigatorWorkspaceIsland(tf, req.CoverageFromMs, req.CoverageToMs, paneSets); err != nil {
		if errors.Is(err, market.ErrNavigatorAdmission) {
			http.Error(w, err.Error(), http.StatusConflict)
			return
		}
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	fromMs, toMs, seriesFirst, seriesLast, metaOK := market.NavigatorIslandPublished(d.master.TradingSymbol(), tf)
	specs := market.UnionNavigatorPriceSpecs(d.symbol, tf, paneSets)
	islandOK := metaOK && market.NavigatorStreamsCoverPublishedIsland(specs, d.symbol, tf)
	writeJSON(w, map[string]any{
		"ok":          true,
		"tf":          tf,
		"hold":        true,
		"island":      islandOK,
		"fromMs":      fromMs,
		"toMs":        toMs,
		"seriesFirst": seriesFirst,
		"seriesLast":  seriesLast,
	})
}

func decodeDemandNavigatorPanes(raw json.RawMessage) []map[string]market.NavigatorUISettings {
	if len(raw) == 0 {
		return nil
	}
	var many []map[string]market.NavigatorUISettings
	if err := json.Unmarshal(raw, &many); err == nil && len(many) > 0 {
		out := make([]map[string]market.NavigatorUISettings, 0, len(many))
		for _, panes := range many {
			resolved := market.ResolveNavigatorPanes(panes, market.NavigatorUISettings{})
			if len(resolved) > 0 {
				out = append(out, resolved)
			}
		}
		if len(out) > 0 {
			return out
		}
	}
	var one map[string]market.NavigatorUISettings
	if err := json.Unmarshal(raw, &one); err != nil || len(one) == 0 {
		return nil
	}
	resolved := market.ResolveNavigatorPanes(one, market.NavigatorUISettings{})
	if len(resolved) == 0 {
		return nil
	}
	return []map[string]market.NavigatorUISettings{resolved}
}

func (d *DashboardServer) syncMasterNavigatorPanes() {
	if d.master == nil {
		return
	}
	d.master.SetNavigatorPanes(d.getLiveNavigatorPanes())
}

func (d *DashboardServer) getLiveNavigatorPanes() map[string]market.NavigatorUISettings {
	d.liveNavMu.RLock()
	defer d.liveNavMu.RUnlock()
	if len(d.liveNavigators) == 0 {
		return defaultLiveNavigatorPanes()
	}
	out := make(map[string]market.NavigatorUISettings, len(d.liveNavigators))
	for k, v := range d.liveNavigators {
		out[k] = v
	}
	return out
}

func (d *DashboardServer) setLiveNavigatorPanes(panes map[string]market.NavigatorUISettings) {
	d.liveNavMu.Lock()
	defer d.liveNavMu.Unlock()
	if len(panes) == 0 {
		d.liveNavigators = defaultLiveNavigatorPanes()
		return
	}
	d.liveNavigators = make(map[string]market.NavigatorUISettings, len(panes))
	for k, v := range panes {
		d.liveNavigators[k] = v
	}
}

func (d *DashboardServer) handleNavigatorSettings(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, map[string]any{"navigators": d.getLiveNavigatorPanes()})
		return
	case http.MethodPost:
		var req navigatorSettingsRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, "invalid json", http.StatusBadRequest)
			return
		}
		panes := market.ResolveNavigatorPanes(req.Navigators, market.NavigatorUISettings{})
		d.setLiveNavigatorPanes(panes)
		d.syncMasterNavigatorPanes()
		writeJSON(w, map[string]any{"navigators": d.getLiveNavigatorPanes()})
		return
	default:
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
	}
}

func (d *DashboardServer) handleUIManifest(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if d.uiRegistry == nil {
		http.Error(w, "ui manifest unavailable", http.StatusServiceUnavailable)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(d.uiRegistry.Manifest())
}

func (d *DashboardServer) applyRSXSettingsToFrames(prev, next market.RSXSettings) int {
	n := 0
	for _, frame := range d.frames {
		if frame == nil {
			continue
		}
		frame.UpdateRSXScanConfig(prev, next)
		n++
	}
	return n
}

func (d *DashboardServer) handleCacheClear(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	removed := 0
	if d.htfProvider != nil {
		removed = d.htfProvider.ClearCache(true)
	}

	log.Printf("[Dashboard] cache cleared: htf entries=%d", removed)
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte("Cache cleared"))
}

func (d *DashboardServer) handleHistory(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if err := requestCtxErr(r.Context()); err != nil {
		return
	}

	tf := r.URL.Query().Get("tf")
	endTimeMs, _ := strconv.ParseInt(r.URL.Query().Get("endTimeMs"), 10, 64)
	endTimeSec, _ := strconv.ParseInt(r.URL.Query().Get("endTime"), 10, 64)
	startTimeMs, _ := strconv.ParseInt(r.URL.Query().Get("startTimeMs"), 10, 64)
	startTimeSec, _ := strconv.ParseInt(r.URL.Query().Get("startTime"), 10, 64)
	hasEnd := endTimeMs > 0 || endTimeSec > 0
	hasStart := startTimeMs > 0 || startTimeSec > 0
	if tf == "" || (hasEnd == hasStart) {
		http.Error(w, "tf and exactly one of endTime/endTimeMs or startTime/startTimeMs required", http.StatusBadRequest)
		return
	}

	spec, err := ResolveTimeframe(tf)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if hasStart && !exchange.IsLiveSecond(spec.ID) && !exchange.IsSparseSecondChild(spec.ID) {
		http.Error(w, "startTime is only valid for 1s and sparse-second children", http.StatusBadRequest)
		return
	}

	resp := historyResponse{
		Status:    "ready",
		Timeframe: spec.ID,
		Trades:    d.sessionTradesForChart(),
	}

	rsxSettings := parseRSXSettingsFromRequest(r)
	_ = parseRSXLookback(r) // legacy query param; replay uses RSX settings only
	candleLimit := parseCandleLimit(r, historyFetchLimit, maxStateCandleLimit)
	columnar := r.URL.Query().Get("format") == "columnar"
	slotIDs := parseSlotsParam(r.URL.Query().Get("slots"))

	if columnar {
		d.writeColumnarHistory(w, r, spec, endTimeMs, endTimeSec, startTimeMs, startTimeSec, rsxSettings, candleLimit, slotIDs)
		return
	}

	if spec.Kind == TFRAMOnly {
		if err := requestCtxErr(r.Context()); err != nil {
			return
		}
		resolvedEndMs := endTimeMs
		if resolvedEndMs <= 0 {
			resolvedEndMs = historyEndTimeToMs(endTimeSec)
		}
		win, okWin := d.GetWindow(r.Context(), HistoryWindowQuery{
			Spec:        spec,
			EndTimeMs:   resolvedEndMs,
			CandleLimit: candleLimit,
		})
		if !okWin || len(win.Klines) == 0 {
			writeHistoryNoData(w, spec.ID, false, HistoryCodeNoData)
			return
		}
		klines := win.Klines
		trimBars := historyWarmupTrim(len(klines), candleLimit, market.IndicatorWarmupBars)
		resp.Candles, resp.Oscillators, resp.Annotations = d.buildHistoryChartSeriesTrimmed(
			r.Context(), klines, trimBars, spec.ID, rsxSettings,
		)
		resp.HasMore = false
		if err := requestCtxErr(r.Context()); err != nil {
			return
		}
		writeJSON(w, resp)
		return
	}

	resolvedStartMs := startTimeMs
	if resolvedStartMs <= 0 {
		resolvedStartMs = historyEndTimeToMs(startTimeSec)
	}
	resolvedEndMs := endTimeMs
	if resolvedEndMs <= 0 {
		resolvedEndMs = historyEndTimeToMs(endTimeSec)
	}
	q := HistoryWindowQuery{Spec: spec, CandleLimit: candleLimit}
	if resolvedStartMs > 0 {
		q.StartTimeMs = resolvedStartMs
	} else {
		q.EndTimeMs = resolvedEndMs
	}
	delivered := d.deliverHistoryWindow(r.Context(), q)
	if err := requestCtxErr(r.Context()); err != nil {
		return
	}
	switch delivered.Kind {
	case historyDeliverExchange:
		writeHistoryFault(w, http.StatusBadGateway, HistoryCodeExchangeFailed, delivered.Err)
		return
	case historyDeliverSQLite:
		writeHistoryFault(w, http.StatusInternalServerError, HistoryCodeSQLiteError, delivered.Err)
		return
	case historyDeliverNoData:
		writeHistoryNoData(w, spec.ID, false, delivered.Code)
		return
	}
	win := delivered.Win
	if len(win.Klines) == 0 {
		writeHistoryNoData(w, spec.ID, false, HistoryCodeNoData)
		return
	}
	klines := win.Klines

	trimBars := historyWarmupTrim(len(klines), candleLimit, market.IndicatorWarmupBars)
	if err := requestCtxErr(r.Context()); err != nil {
		return
	}
	resp.Candles, resp.Oscillators, resp.Annotations = d.buildHistoryChartSeriesTrimmed(
		r.Context(),
		klines,
		trimBars,
		spec.BinanceInterval,
		rsxSettings,
	)
	if candleLimit > 0 && len(resp.Candles) > candleLimit {
		drop := len(resp.Candles) - candleLimit
		resp.Candles = resp.Candles[drop:]
		resp.Oscillators = resp.Oscillators[drop:]
		resp.Annotations = trimAnnotations(resp.Annotations, drop, klines)
	}
	if len(resp.Candles) == 0 {
		log.Printf("[Dashboard] history replay empty for %s %s (%d klines)", d.symbol, spec.BinanceInterval, len(klines))
		writeHistoryNoData(w, spec.ID, false, HistoryCodeNoData)
		return
	}
	if len(resp.Candles) > 0 {
		resp.HasMore = win.HasMore
	}
	if err := requestCtxErr(r.Context()); err != nil {
		return
	}
	writeJSON(w, resp)
}

func navigatorPanesFromQuery(r *http.Request) map[string]market.NavigatorUISettings {
	raw := r.URL.Query().Get("navSettings")
	if raw == "" {
		return nil
	}
	var panes map[string]market.NavigatorUISettings
	if err := json.Unmarshal([]byte(raw), &panes); err != nil || len(panes) == 0 {
		return nil
	}
	return market.ResolveNavigatorPanes(panes, market.NavigatorUISettings{})
}

func (d *DashboardServer) buildMarketState(ctx context.Context, spec TimeframeSpec, rsxLookback int, candleLimit int, endTimeMs int64, tailPoll bool, navigatorsOnly bool, fromMs, toMs int64, requestPanes map[string]market.NavigatorUISettings) (*MarketState, error) {
	if err := requestCtxErr(ctx); err != nil {
		return nil, err
	}
	_ = rsxLookback
	_ = endTimeMs
	if navigatorsOnly {
		return d.buildNavigatorOnlyState(ctx, spec, fromMs, toMs, requestPanes)
	}

	// Shot 9H: /api/state is a lightweight metadata container.
	// Charts come from columnar REST + RouteChartTick — never Falcon export / Candles+Oscillators.
	state := &MarketState{
		Status:           "ready",
		Symbol:           d.symbol,
		Timeframe:        spec.ID,
		TradingTimeframe: d.tradingTimeframe,
		UpdatedAt:        time.Now().Unix(),
		Trades:           d.sessionTradesForChart(),
		PaperTrading:     d.paperTrading,
		SandboxMode:      d.sandboxMode,
		Candles:          []ChartCandle{},
		Oscillators:      []ChartOscillator{},
	}
	if !tailPoll && candleLimit > stateTailPollLimit {
		if err := requestCtxErr(ctx); err != nil {
			return nil, err
		}
		interval := spec.BinanceInterval
		if spec.Kind == TFRAMOnly {
			interval = spec.ID
		}
		state.Navigators = market.PackLiveNavigators(d.symbol, interval, d.getLiveNavigatorPanes(), fromMs, toMs)
	}

	if frame, ok := d.frames[spec.ID]; ok {
		d.enrichFromDAG(state, frame)
	} else if frame, ok := d.frames[spec.BinanceInterval]; ok && spec.Kind == TFBinanceREST {
		d.enrichFromDAG(state, frame)
	}
	return state, nil
}

func (d *DashboardServer) buildNavigatorOnlyState(ctx context.Context, spec TimeframeSpec, fromMs, toMs int64, requestPanes map[string]market.NavigatorUISettings) (*MarketState, error) {
	if err := requestCtxErr(ctx); err != nil {
		return nil, err
	}
	interval := spec.BinanceInterval
	if spec.Kind == TFRAMOnly {
		interval = spec.ID
	}
	if err := requestCtxErr(ctx); err != nil {
		return nil, err
	}
	return &MarketState{
		Status:           "ready",
		Symbol:           d.symbol,
		Timeframe:        spec.ID,
		TradingTimeframe: d.tradingTimeframe,
		UpdatedAt:        time.Now().Unix(),
		Candles:          []ChartCandle{},
		Oscillators:      []ChartOscillator{},
		Navigators: market.PackLiveNavigators(d.symbol, interval, func() map[string]market.NavigatorUISettings {
			if len(requestPanes) > 0 {
				return requestPanes
			}
			return d.getLiveNavigatorPanes()
		}(), fromMs, toMs),
	}, nil
}

func (d *DashboardServer) loadLiveKlinesFromRAM(spec TimeframeSpec, limit int) []exchange.Kline {
	if limit <= 0 {
		limit = defaultStateCandleLimit
	}
	want := limit + market.IndicatorWarmupBars
	if want > market.LiveKlineRAMCap {
		want = market.LiveKlineRAMCap
	}
	if frame, ok := d.frames[spec.ID]; ok {
		return frame.GetKlinesTail(want)
	}
	if frame, ok := d.frames[spec.BinanceInterval]; ok && spec.Kind == TFBinanceREST {
		return frame.GetKlinesTail(want)
	}
	return nil
}

func (d *DashboardServer) loadKlines(ctx context.Context, spec TimeframeSpec, limit int, endTimeMs int64) []exchange.Kline {
	if err := requestCtxErr(ctx); err != nil {
		return nil
	}
	if limit <= 0 {
		limit = defaultStateCandleLimit
	}
	if spec.Kind == TFRAMOnly {
		want := limit + market.IndicatorWarmupBars
		return d.ramKlines(spec.ID, want)
	}
	if spec.Kind == TFBinanceREST && spec.BinanceInterval != "" {
		klines := d.loadRESTKlinesFromStore(ctx, spec, endTimeMs, limit, d.isHistoricalKlineEnd(endTimeMs, spec.BinanceInterval))
		klines = exchange.MergeKlineSeries(klines, d.frameKlines(spec), exchange.AuthoritySettled, exchange.AuthorityFinal)
		if len(klines) > 0 {
			return klines
		}
	}
	return d.frameKlines(spec)
}

func (d *DashboardServer) frameKlines(spec TimeframeSpec) []exchange.Kline {
	if a := d.frameForTimeframe(spec.ID); a != nil {
		return a.GetKlines()
	}
	if spec.BinanceInterval != "" {
		if a := d.frameForTimeframe(spec.BinanceInterval); a != nil {
			return a.GetKlines()
		}
	}
	return nil
}

// frameForTimeframe returns the live Frame for a chart/trading timeframe id (thread-safe reads via Frame APIs).
func (d *DashboardServer) frameForTimeframe(tf string) *market.Frame {
	if d == nil || tf == "" {
		return nil
	}
	if a, ok := d.frames[tf]; ok {
		return a
	}
	return nil
}

func (d *DashboardServer) loadRESTKlinesFromStore(ctx context.Context, spec TimeframeSpec, endTimeMs int64, limit int, historical bool) []exchange.Kline {
	if err := requestCtxErr(ctx); err != nil {
		return nil
	}
	if spec.BinanceInterval == "" {
		return nil
	}
	if endTimeMs <= 0 {
		endTimeMs = time.Now().UnixMilli()
	}

	wantBars := limit + market.IndicatorWarmupBars
	if wantBars <= 0 {
		return nil
	}
	_ = historical // retained for call-site clarity (live vs deep-history); retrieval is count-based either way.

	if err := data.InitDB(); err == nil {
		if err := requestCtxErr(ctx); err != nil {
			return nil
		}
		// Count-based: previous N actual bars at/before end — not end-(N×interval) time span.
		// Time-span lookback collapses to the boundary candle across archive gaps while
		// sqliteHasBarsBefore still correctly reports older rows exist (hasMore=true).
		candles, loadErr := exchange.LoadContinuousContractBeforeEnd(d.symbol, spec.BinanceInterval, endTimeMs, wantBars)
		if loadErr == nil && len(candles) > 0 {
			if err := requestCtxErr(ctx); err != nil {
				return nil
			}
			klines := candlesToKlines(candles)
			if wantBars > 0 && len(klines) > wantBars {
				klines = klines[len(klines)-wantBars:]
			}
			return klines
		}
		if loadErr != nil {
			log.Printf("[Dashboard] LoadContinuousContractBeforeEnd %s %s: %v", d.symbol, spec.BinanceInterval, loadErr)
		}
	} else {
		log.Printf("[Dashboard] SQLite init: %v", err)
	}

	return nil
}

// isHistoricalKlineEnd reports whether endTimeMs targets deep history (scroll-left via /api/history).
func (d *DashboardServer) isHistoricalKlineEnd(endTimeMs int64, interval string) bool {
	if endTimeMs <= 0 {
		return false
	}
	intervalMs, err := data.IntervalDurationMs(interval)
	if err != nil || intervalMs <= 0 {
		return endTimeMs < time.Now().UnixMilli()
	}
	return !d.isLiveKlineEnd(endTimeMs, intervalMs)
}

func (d *DashboardServer) isLiveKlineEnd(endTimeMs, intervalMs int64) bool {
	if endTimeMs <= 0 {
		return true
	}
	nowMs := time.Now().UnixMilli()
	return endTimeMs >= nowMs-intervalMs*3
}

// sqliteHasBarsBefore reports whether SQLite holds klines older than beforeOpenTimeMs.
func (d *DashboardServer) sqliteHasBarsBefore(interval string, beforeOpenTimeMs int64) bool {
	if interval == "" || beforeOpenTimeMs <= 0 {
		return false
	}
	if err := data.InitDB(); err != nil {
		return false
	}
	symbol := d.symbol
	if symbol == "" {
		symbol = "BTCUSDT"
	}
	for _, sym := range []string{symbol, exchange.SpotStorageSymbol(symbol)} {
		bounds, err := data.QueryKlineCacheBounds(sym, interval)
		if err == nil && bounds.HasData && bounds.MinTime < beforeOpenTimeMs {
			return true
		}
	}
	return false
}

// liveHistoryHasMore is true when SQLite (or the requested window) indicates older bars exist.
func (d *DashboardServer) liveHistoryHasMore(symbol, interval string, klines []exchange.Kline, candleLimit int, endTimeMs int64) bool {
	if len(klines) == 0 || interval == "" {
		return false
	}
	oldestMs := klines[0].OpenTime

	if err := data.InitDB(); err == nil {
		bounds, berr := data.QueryKlineCacheBounds(symbol, interval)
		spotBounds, spotErr := data.QueryKlineCacheBounds(exchange.SpotStorageSymbol(symbol), interval)
		if (berr == nil && bounds.HasData && bounds.MinTime < oldestMs) ||
			(spotErr == nil && spotBounds.HasData && spotBounds.MinTime < oldestMs) {
			return true
		}
	}
	if nativeArchiveContinuesLeft(interval, oldestMs) {
		return true
	}

	intervalMs, err := data.IntervalDurationMs(interval)
	if err != nil {
		return false
	}
	wantBars := candleLimit + market.IndicatorWarmupBars
	if len(klines) >= wantBars {
		startTimeMs := endTimeMs - intervalMs*int64(wantBars)
		if startTimeMs > 0 {
			return true
		}
	}
	return false
}

func dataCandlesToKlines(rows []data.Candle) []exchange.Kline {
	out := make([]exchange.Kline, len(rows))
	for i, c := range rows {
		// SQLite open_time is Unix ms. Debt #83 C2: assign-only, no unit inference.
		out[i] = exchange.Kline{
			OpenTime:  c.OpenTime,
			CloseTime: c.CloseTime,
			Open:      c.Open,
			High:      c.High,
			Low:       c.Low,
			Close:     c.Close,
			Volume:    c.Volume,
		}
	}
	return out
}

func (d *DashboardServer) ramKlines(tfID string, maxBars int) []exchange.Kline {
	if frame, ok := d.frames[tfID]; ok {
		if maxBars <= 0 {
			maxBars = defaultStateCandleLimit
		}
		return frame.GetKlinesTail(maxBars)
	}
	return nil
}

// setClientTimeframe records the resolved timeframe a WS client is subscribed to.
func (d *DashboardServer) setClientTimeframe(client *WSClient, tf string) {
	d.setClientSubscribe(client, tf, nil, nil)
}

func (d *DashboardServer) clientWantsTF(client *WSClient, want string) bool {
	if client == nil {
		return false
	}
	if strings.TrimSpace(d.clientTF[client]) == want {
		return true
	}
	for _, tf := range client.extraTFs {
		if strings.TrimSpace(tf) == want {
			return true
		}
	}
	return false
}

func (d *DashboardServer) setClientSubscribe(client *WSClient, tf string, plotIDs []string, facts *[]string) {
	d.setClientSubscribeTFs(client, tf, nil, plotIDs, facts, nil)
}

func (d *DashboardServer) setClientSubscribeTFs(client *WSClient, tf string, extra []string, plotIDs []string, facts *[]string, slotsByTf map[string][]string) {
	spec, err := ResolveTimeframe(tf)
	if err != nil {
		return
	}
	extras := make([]string, 0, len(extra))
	seen := map[string]bool{spec.ID: true}
	oldExtras := []string{}
	d.clientsMu.Lock()
	if client != nil {
		oldExtras = append([]string(nil), client.extraTFs...)
	}
	for _, raw := range extra {
		es, eerr := ResolveTimeframe(raw)
		if eerr != nil {
			continue
		}
		if seen[es.ID] {
			continue
		}
		seen[es.ID] = true
		extras = append(extras, es.ID)
	}
	oldTF := strings.TrimSpace(d.clientTF[client])
	d.clientTF[client] = spec.ID
	if client != nil {
		client.extraTFs = extras
	}
	if slotsByTf != nil {
		cp := make(map[string][]string, len(slotsByTf))
		for k, v := range slotsByTf {
			key := strings.TrimSpace(k)
			if key == "" {
				continue
			}
			cp[key] = append([]string(nil), v...)
		}
		client.plotIDsByTF = cp
		if ids, ok := cp[spec.ID]; ok {
			client.plotIDs = append([]string(nil), ids...)
		}
	} else if plotIDs != nil {
		client.plotIDs = append([]string(nil), plotIDs...)
		client.plotIDsByTF = nil
	}
	if facts != nil {
		cp := append([]string(nil), (*facts)...)
		client.facts = &cp
	}
	d.clientsMu.Unlock()
	touched := map[string]bool{}
	if oldTF != "" {
		touched[oldTF] = true
	}
	touched[spec.ID] = true
	for _, t := range oldExtras {
		touched[t] = true
	}
	for _, t := range extras {
		touched[t] = true
	}
	for t := range touched {
		d.recomputeAnalyticalDemand(t)
	}
}

func (d *DashboardServer) snapshotClientDemand(tfID string) (nodes.WozduhMask, nodes.RSXWorkMask) {
	d.clientsMu.Lock()
	lists := make([][]string, 0)
	rsx := make([]nodes.RSXClientDemand, 0)
	var keyedWoz nodes.WozduhMask
	legacy := false
	keyed := false
	for client := range d.clients {
		if !d.clientWantsTF(client, tfID) {
			continue
		}
		plots, isKeyed := client.plotIDsForTF(tfID)
		var facts *[]string
		if client.facts != nil {
			cp := append([]string(nil), (*client.facts)...)
			facts = &cp
		}
		rsx = append(rsx, nodes.RSXClientDemand{Plots: plots, Facts: facts})
		if isKeyed {
			keyed = true
			keyedWoz |= nodes.WozduhMaskForPlots(plots)
			continue
		}
		legacy = true
		lists = append(lists, plots)
	}
	d.clientsMu.Unlock()
	woz := keyedWoz
	if legacy {
		woz |= nodes.WozduhMaskFromClientSubscriptions(lists)
	}
	if !legacy && !keyed {
		return 0, nodes.RSXWorkFromClientSubscriptions(rsx)
	}
	return woz, nodes.RSXWorkFromClientSubscriptions(rsx)
}

func (d *DashboardServer) snapshotWozduhUnion(tfID string) nodes.WozduhMask {
	woz, _ := d.snapshotClientDemand(tfID)
	return woz
}

func (d *DashboardServer) recomputeAnalyticalDemand(tfID string) {
	tfID = strings.TrimSpace(tfID)
	if d == nil || tfID == "" {
		return
	}
	woz, rsx := d.snapshotClientDemand(tfID)
	frame := d.frames[tfID]
	if frame == nil {
		// Extra TFs must already exist from NativeBinance boot (main.go).
		// M1 does not spawn a second Frame pipeline on subscribe.
		return
	}
	frame.SetWozduhDemand(woz)
	frame.SetRSXDemand(rsx)
}

func (d *DashboardServer) recomputeWozduhDemand(tfID string) {
	d.recomputeAnalyticalDemand(tfID)
}

func (d *DashboardServer) dropWSClient(client *WSClient) {
	d.clientsMu.Lock()
	tf := strings.TrimSpace(d.clientTF[client])
	extras := []string{}
	if client != nil {
		extras = append([]string(nil), client.extraTFs...)
	}
	delete(d.clients, client)
	delete(d.clientTF, client)
	d.clientsMu.Unlock()
	if tf != "" {
		d.recomputeAnalyticalDemand(tf)
	}
	for _, t := range extras {
		d.recomputeAnalyticalDemand(t)
	}
}

func chartCandlesToKlines(candles []ChartCandle) []exchange.Kline {
	klines := make([]exchange.Kline, 0, len(candles))
	for _, c := range candles {
		if c.Close <= 0 {
			continue
		}
		klines = append(klines, exchange.Kline{
			OpenTime: c.Time * 1000,
			Open:     c.Open,
			High:     c.High,
			Low:      c.Low,
			Close:    c.Close,
			Volume:   0,
		})
	}
	return klines
}

func (d *DashboardServer) enrichFromDAG(state *MarketState, tf *market.Frame) {
	if state == nil || tf == nil {
		return
	}
	dagFrame := tf.DAGTickFrame()
	hdr := dagHeaderFromFrame(dagFrame)
	applyDAGHeaderToMarketState(state, hdr)
	if dagFrame != nil && d.projector != nil {
		state.Plots = d.projector.BuildTickJSON(dagFrame)
	}

	// Phase F: ScoreEngine / Veto / Fib / streaming regime purged — leftover
	// header sockets stay zeroed (BrainStatus/AIStatus/FibZones/VolatilityRegime).
	state.BrainStatus = ""
	state.AIStatus = ""
	state.FibZones = nil
	state.VolatilityRegime = ""
}

// dagHeader holds Jurik tip aliases from DAG (Wozduh lines live only in plots).
type dagHeader struct {
	Jurik     float64
	RSX       float64
	RSXSignal float64
}

func dagHeaderFromFrame(frame *core.TickFrame) dagHeader {
	if frame == nil {
		return dagHeader{}
	}
	h := dagHeader{}
	if v := frame.Get(core.SlotJurikRSX); jsonSafeDivState(v) {
		h.Jurik = v
		h.RSX = v
	}
	if v := frame.Get(core.SlotJurikSignal); jsonSafeDivState(v) {
		h.RSXSignal = v
	}
	return h
}

func applyDAGHeaderToMarketState(state *MarketState, h dagHeader) {
	if state == nil {
		return
	}
	state.Jurik = h.Jurik
}

func applyDAGHeaderToTick(p *tickPayload, h dagHeader) {
	if p == nil {
		return
	}
	p.Jurik = h.Jurik
	p.RSX = h.RSX
	p.RSXSignal = h.RSXSignal
	// Wire purge Stage 5: no Falcon Red/Green/Blue on tick.
	p.BrainStatus = ""
	p.AIStatus = ""
	p.VolatilityRegime = ""
}

func trimAnnotations(annotations []market.ChartAnnotation, trim int, klines []exchange.Kline) []market.ChartAnnotation {
	if trim <= 0 || len(annotations) == 0 {
		return annotations
	}
	if trim >= len(klines) {
		return nil
	}
	sorted := make([]exchange.Kline, len(klines))
	copy(sorted, klines)
	sort.Slice(sorted, func(i, j int) bool {
		return sorted[i].OpenTime < sorted[j].OpenTime
	})
	minTime := exchange.ChartTimeSec(sorted[trim].OpenTime)
	out := make([]market.ChartAnnotation, 0, len(annotations))
	for _, ann := range annotations {
		if ann.Time >= minTime {
			out = append(out, ann)
		}
	}
	return out
}

// parseStateEndTime reads optional endTime from GET /api/state (Unix seconds).
func parseStateEndTime(r *http.Request) int64 {
	endTimeStr := r.URL.Query().Get("endTime")
	if endTimeStr == "" {
		return 0
	}
	val, err := strconv.ParseInt(endTimeStr, 10, 64)
	if err != nil {
		return 0
	}
	return historyEndTimeToMs(val)
}

// historyEndTimeToMs converts chart endTime (Unix seconds) to Binance milliseconds.
func historyEndTimeToMs(endTimeSec int64) int64 {
	if endTimeSec <= 0 {
		return 0
	}
	return endTimeSec * 1000
}

// historyWarmupTrim returns 0 when SQLite/Binance returned fewer bars than requested,
// meaning we hit the absolute start of history and must not drop leading price candles.
func historyWarmupTrim(gotBars, requestedBars, warmupTrim int) int {
	if warmupTrim <= 0 {
		return 0
	}
	if gotBars < requestedBars+warmupTrim {
		return 0
	}
	return warmupTrim
}

func buildNavigatorsFromSeries(
	ctx context.Context,
	symbol string,
	klines []exchange.Kline,
	rsxVals, wozVals []float64,
	trimBars int,
	interval string,
	panes map[string]market.NavigatorUISettings,
	htf *exchange.HTFProvider,
) map[string]market.NavigatorResultDTO {
	if err := requestCtxErr(ctx); err != nil {
		return nil
	}
	if len(klines) == 0 || len(rsxVals) == 0 || len(panes) == 0 {
		return nil
	}

	navKlines := klines
	navRSX := rsxVals
	navWoz := wozVals
	if trimBars > 0 && len(navKlines) > trimBars {
		navKlines = navKlines[trimBars:]
		if len(navRSX) > trimBars {
			navRSX = navRSX[trimBars:]
		}
		if len(navWoz) > trimBars {
			navWoz = navWoz[trimBars:]
		}
	}
	n := len(navKlines)
	if len(navRSX) < n {
		n = len(navRSX)
	}
	if len(navWoz) < n {
		n = len(navWoz)
	}
	if n <= 0 {
		return nil
	}
	navKlines = navKlines[len(navKlines)-n:]
	navRSX = navRSX[len(navRSX)-n:]
	navWoz = navWoz[len(navWoz)-n:]

	return market.BuildAllNavigators(panes, symbol, navKlines, navRSX, navWoz, interval, htf)
}

func candlesToKlines(candles []exchange.Candle) []exchange.Kline {
	klines := make([]exchange.Kline, len(candles))
	for i, c := range candles {
		// REST/SQLite candles are Unix ms. Debt #83 C2: assign-only, no unit inference.
		klines[i] = exchange.Kline{
			OpenTime:  c.OpenTime,
			CloseTime: c.CloseTime,
			Open:      c.Open,
			High:      c.High,
			Low:       c.Low,
			Close:     c.Close,
			Volume:    c.Volume,
		}
	}
	return klines
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	_ = json.NewEncoder(w).Encode(v)
}

func (d *DashboardServer) handleWS(w http.ResponseWriter, r *http.Request) {
	conn, err := d.upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("[Dashboard] ws upgrade: %v", err)
		return
	}

	client := &WSClient{Conn: conn}

	d.clientsMu.Lock()
	d.clients[client] = true
	d.clientTF[client] = d.tradingTimeframe
	d.clientsMu.Unlock()
	d.recomputeAnalyticalDemand(d.tradingTimeframe)

	defer func() {
		d.dropWSClient(client)
		_ = client.Close()
	}()

	if err := client.WriteJSON(map[string]string{
		"type":    "welcome",
		"message": "dashboard websocket ready",
	}); err != nil {
		log.Printf("[Dashboard] ws welcome: %v", err)
		return
	}
	if err := d.writeTimelineState(client); err != nil {
		log.Printf("[Dashboard] ws timeline_state: %v", err)
		return
	}

	for {
		_, message, err := conn.ReadMessage()
		if err != nil {
			break
		}
		var msg struct {
			Type      string              `json:"type"`
			TF        string              `json:"tf"`
			TFs       []string            `json:"tfs"`
			Slots     []string            `json:"slots"`
			SlotsByTf map[string][]string `json:"slotsByTf"`
			Facts     *[]string           `json:"facts"`
		}
		if err := json.Unmarshal(message, &msg); err != nil {
			continue
		}
		if msg.Type == "subscribe" && msg.TF != "" {
			d.setClientSubscribeTFs(client, msg.TF, msg.TFs, msg.Slots, msg.Facts, msg.SlotsByTf)
			continue
		}
		if msg.Type == "timeline_state_request" {
			if err := d.writeTimelineState(client); err != nil {
				log.Printf("[Dashboard] ws timeline_state reply: %v", err)
				return
			}
			continue
		}
		if msg.Type == "timeline_retry_request" {
			d.requestTimelineRetry()
			if err := d.writeTimelineState(client); err != nil {
				log.Printf("[Dashboard] ws timeline_retry reply: %v", err)
				return
			}
		}
	}
}

// timelinePublishableNow reads Master.IsTimelinePublishable().
// Nil Master (no heal gate) is treated as publishable.
func (d *DashboardServer) timelinePublishableNow() bool {
	if d == nil || d.master == nil {
		return true
	}
	return d.master.IsTimelinePublishable()
}

func timelineStatePayload(publishable bool) map[string]any {
	return map[string]any{
		"type":        "timeline_state",
		"publishable": publishable,
	}
}

func (d *DashboardServer) writeTimelineState(client *WSClient) error {
	if client == nil {
		return nil
	}
	return client.WriteJSON(timelineStatePayload(d.timelinePublishableNow()))
}
