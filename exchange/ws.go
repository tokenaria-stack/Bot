package exchange

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/adshao/go-binance/v2/futures"
	"github.com/gorilla/websocket"
)

// WsTick contains a parsed candle, its timeframe, and closed status.
type WsTick struct {
	Timeframe string
	Kline     Kline
	IsClosed  bool
}

type wsStreamEnvelope struct {
	Stream string          `json:"stream"`
	Data   json.RawMessage `json:"data"`
}

type wsAggTradeEvent struct {
	Price        string `json:"p"`
	Quantity     string `json:"q"`
	TradeTime    int64  `json:"T"`
	IsBuyerMaker bool   `json:"m"`
}

type wsForceOrderEvent struct {
	Order struct {
		Side          string `json:"S"`
		AveragePrice  string `json:"ap"`
		Price         string `json:"p"`
		LastFilledQty string `json:"l"`
		TradeTime     int64  `json:"T"`
	} `json:"o"`
}

// WsClient manages a Binance WebSocket connection.
//
// Lifecycle signals (Timeline Reconcile / Phase A):
//   - OnReconnect — after a successful Dial (including the first connect).
//     Transport recovered ≠ timeline publishable; Runtime owns reconcile.
//   - OnDisconnect — when an established session ends (read error / shutdown),
//     before the reconnect backoff sleep. Not fired on dial failure (no session).
//
// Set hooks via SetOnDisconnect / SetOnReconnect before Start (or under the
// same mutex contract: setters are safe; callbacks must not re-enter setters).
const (
	wsReadWait  = 8 * time.Second
	wsPingEvery = 4 * time.Second
	wsWriteWait = 2 * time.Second
)

type WsClient struct {
	symbol    string
	OutCh     chan WsTick
	AggCh     chan AggTrade
	orderFlow OrderFlowSink

	aggTradeCount atomic.Uint64
	inSession     atomic.Bool
	wakeCh        chan struct{}
	writeMu       sync.Mutex

	// test hooks (zero = production defaults)
	testDialURL string
	readWait    time.Duration
	pingEvery   time.Duration

	hookMu       sync.Mutex
	onDisconnect func()
	onReconnect  func()
	onTransport  func(phase string) // "connecting" | "offline" | "up"
}

// NewWsClient creates a WebSocket client for the given symbol.
func NewWsClient(symbol string, orderFlow OrderFlowSink) *WsClient {
	return &WsClient{
		symbol:    strings.ToLower(NormalizeFuturesSymbol(symbol)),
		OutCh:     make(chan WsTick, 1000),
		AggCh:     make(chan AggTrade, 8192),
		orderFlow: orderFlow,
		wakeCh:    make(chan struct{}, 1),
	}
}

// SetOnDisconnect registers a hook for established-session loss.
func (c *WsClient) SetOnDisconnect(fn func()) {
	c.hookMu.Lock()
	c.onDisconnect = fn
	c.hookMu.Unlock()
}

// SetOnReconnect registers a hook for successful Dial (first connect or re-dial).
func (c *WsClient) SetOnReconnect(fn func()) {
	c.hookMu.Lock()
	c.onReconnect = fn
	c.hookMu.Unlock()
}

func (c *WsClient) fireDisconnect() {
	c.hookMu.Lock()
	fn := c.onDisconnect
	c.hookMu.Unlock()
	if fn != nil {
		fn()
	}
}

func (c *WsClient) fireReconnect() {
	c.hookMu.Lock()
	fn := c.onReconnect
	c.hookMu.Unlock()
	if fn != nil {
		fn()
	}
}

// SetOnTransport registers connecting / offline / up (WS Connected ≠ timeline publishable).
func (c *WsClient) SetOnTransport(fn func(phase string)) {
	c.hookMu.Lock()
	c.onTransport = fn
	c.hookMu.Unlock()
}

func (c *WsClient) fireTransport(phase string) {
	c.hookMu.Lock()
	fn := c.onTransport
	c.hookMu.Unlock()
	if fn != nil {
		fn(phase)
	}
}

// Wake interrupts reconnect sleep for a manual retry. No-op while Dial/listen is in progress
// so a second connection is never opened.
func (c *WsClient) Wake() {
	if c == nil {
		return
	}
	log.Printf("[WS] Manual retry requested")
	if c.inSession.Load() {
		log.Printf("[WS] Manual retry ignored (connection attempt already in progress)")
		return
	}
	select {
	case c.wakeCh <- struct{}{}:
	default:
	}
}

func (c *WsClient) effectiveReadWait() time.Duration {
	if c.readWait > 0 {
		return c.readWait
	}
	return wsReadWait
}

func (c *WsClient) effectivePingEvery() time.Duration {
	if c.pingEvery > 0 {
		return c.pingEvery
	}
	return wsPingEvery
}

func (c *WsClient) streamURL() string {
	if c.testDialURL != "" {
		return c.testDialURL
	}
	streams := CombinedLiveStreamNames(c.symbol)
	return FuturesWSCombinedURL() + strings.Join(streams, "/")
}

func (c *WsClient) waitReconnect(ctx context.Context, backoff time.Duration) (woke bool) {
	timer := time.NewTimer(backoff)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-c.wakeCh:
		log.Printf("[WS] Immediate reconnect started")
		return true
	case <-timer.C:
		return false
	}
}

// AggTradeCount returns the number of aggTrade events ingested since start.
func (c *WsClient) AggTradeCount() uint64 {
	return c.aggTradeCount.Load()
}

// Start connects to Binance and begins listening with automatic reconnect.
func (c *WsClient) Start(ctx context.Context) error {
	go c.run(ctx)
	return nil
}

func (c *WsClient) run(ctx context.Context) {
	backoff := time.Second
	for {
		if ctx.Err() != nil {
			return
		}
		log.Printf("[WS] Attempt started")
		dialed, err := c.connectAndListen(ctx)
		if ctx.Err() != nil {
			return
		}
		if err != nil {
			log.Printf("[WS] Attempt failed: %v", err)
		}
		if dialed {
			backoff = time.Second
		}
		log.Printf("[WS] Retry scheduled in %s", backoff)
		c.waitReconnect(ctx, backoff)
		if ctx.Err() != nil {
			return
		}
		if !dialed && backoff < 30*time.Second {
			backoff *= 2
		}
	}
}

func (c *WsClient) connectAndListen(ctx context.Context) (dialed bool, err error) {
	c.inSession.Store(true)
	defer c.inSession.Store(false)

	url := c.streamURL()
	log.Printf("[WS] Connecting to %s (mainnet=%v)", url, !futures.UseTestnet)
	c.fireTransport("connecting")

	dialer := *websocket.DefaultDialer
	dialer.HandshakeTimeout = c.effectiveReadWait()
	conn, _, err := dialer.Dial(url, nil)
	if err != nil {
		c.fireTransport("offline")
		return false, fmt.Errorf("websocket dial: %w", err)
	}
	dialed = true
	defer conn.Close()

	readWait := c.effectiveReadWait()
	if err := conn.SetReadDeadline(time.Now().Add(readWait)); err != nil {
		c.fireTransport("offline")
		return dialed, err
	}
	conn.SetPongHandler(func(string) error {
		return conn.SetReadDeadline(time.Now().Add(readWait))
	})
	defaultPing := conn.PingHandler()
	conn.SetPingHandler(func(appData string) error {
		_ = conn.SetReadDeadline(time.Now().Add(readWait))
		if defaultPing != nil {
			return defaultPing(appData)
		}
		c.writeMu.Lock()
		defer c.writeMu.Unlock()
		return conn.WriteControl(websocket.PongMessage, []byte(appData), time.Now().Add(wsWriteWait))
	})

	pingStop := make(chan struct{})
	go c.pingLoop(conn, pingStop, c.effectivePingEvery())
	defer close(pingStop)

	// Transport recovered (or first connect). Runtime may still need Timeline Reconcile
	// before ticks are publishable — WS Connected ≠ Timeline Publishable.
	log.Printf("[WS] Connection established")
	c.fireReconnect()
	c.fireTransport("up")
	defer func() {
		c.fireDisconnect()
		c.fireTransport("offline")
	}()

	var msgCount int
	for {
		select {
		case <-ctx.Done():
			log.Println("[WS] Shutting down connection...")
			return dialed, ctx.Err()
		default:
		}

		_, message, err := conn.ReadMessage()
		if err != nil {
			if isTimeoutErr(err) {
				log.Printf("[WS] Connection lost (heartbeat timeout)")
				return dialed, fmt.Errorf("heartbeat timeout: %w", err)
			}
			log.Printf("[WS] Connection lost: %v", err)
			return dialed, fmt.Errorf("read: %w", err)
		}
		if err := conn.SetReadDeadline(time.Now().Add(readWait)); err != nil {
			return dialed, err
		}

		msgCount++
		if msgCount == 1 {
			log.Printf("[WS] First combined stream message received (%d bytes)", len(message))
		}

		var envelope wsStreamEnvelope
		if err := json.Unmarshal(message, &envelope); err != nil {
			log.Printf("[WS ERROR] JSON parse failed: %v", err)
			continue
		}

		switch {
		case strings.Contains(envelope.Stream, "@kline_"):
			c.handleKline(ctx, envelope.Data)
		case strings.Contains(envelope.Stream, "@aggTrade"):
			c.handleAggTrade(envelope.Data)
		case strings.Contains(envelope.Stream, "@forceOrder"):
			continue
		}
	}
}

func (c *WsClient) pingLoop(conn *websocket.Conn, stop <-chan struct{}, every time.Duration) {
	if every <= 0 {
		return
	}
	t := time.NewTicker(every)
	defer t.Stop()
	for {
		select {
		case <-stop:
			return
		case <-t.C:
			c.writeMu.Lock()
			err := conn.WriteControl(websocket.PingMessage, nil, time.Now().Add(wsWriteWait))
			c.writeMu.Unlock()
			if err != nil {
				return
			}
		}
	}
}

func isTimeoutErr(err error) bool {
	if err == nil {
		return false
	}
	ne, ok := err.(net.Error)
	return ok && ne.Timeout()
}

func (c *WsClient) handleKline(ctx context.Context, raw json.RawMessage) {
	tick, err := ParseFuturesWsKlineJSON(raw)
	if err != nil {
		log.Printf("[WS ERROR] kline parse: %v", err)
		return
	}

	select {
	case <-ctx.Done():
	case c.OutCh <- tick:
	}
}

func (c *WsClient) handleAggTrade(raw json.RawMessage) {
	ev, err := ParseAggTradeJSON(raw)
	if err != nil {
		log.Printf("[WS ERROR] aggTrade parse: %v", err)
		return
	}
	if c.AggCh != nil {
		select {
		case c.AggCh <- ev:
		default:
		}
	}
	n := c.aggTradeCount.Add(1)
	if n == 1 || n%20000 == 0 {
		log.Printf("[WS] aggTrade ingested: %d total", n)
	}
}

func (c *WsClient) handleForceOrder(raw json.RawMessage) {
	if c.orderFlow == nil {
		return
	}

	var event wsForceOrderEvent
	if err := json.Unmarshal(raw, &event); err != nil {
		log.Printf("[WS ERROR] forceOrder parse: %v", err)
		return
	}

	priceStr := event.Order.AveragePrice
	if priceStr == "" || priceStr == "0" {
		priceStr = event.Order.Price
	}
	price, err := strconv.ParseFloat(priceStr, 64)
	if err != nil || price <= 0 {
		return
	}
	qty, err := strconv.ParseFloat(event.Order.LastFilledQty, 64)
	if err != nil || qty <= 0 {
		return
	}
	if event.Order.TradeTime <= 0 {
		return
	}

	c.orderFlow.PushLiquidation(price, qty, event.Order.Side, event.Order.TradeTime)
}
