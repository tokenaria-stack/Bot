package exchange

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

func TestReadDeadlineDetectsSilentPeer(t *testing.T) {
	up := websocket.Upgrader{CheckOrigin: func(r *http.Request) bool { return true }}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := up.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		time.Sleep(2 * time.Second)
	}))
	defer srv.Close()

	c := NewWsClient("BTCUSDT", nil)
	c.testDialURL = "ws" + strings.TrimPrefix(srv.URL, "http")
	c.readWait = 200 * time.Millisecond
	c.pingEvery = time.Hour

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	start := time.Now()
	_, err := c.connectAndListen(ctx)
	if err == nil {
		t.Fatal("expected heartbeat/read timeout")
	}
	elapsed := time.Since(start)
	if elapsed < 150*time.Millisecond || elapsed > 2*time.Second {
		t.Fatalf("detection %s want ~200ms: %v", elapsed, err)
	}
	if !strings.Contains(err.Error(), "heartbeat") && !isTimeoutErr(err) {
		t.Fatalf("err=%v", err)
	}
}
