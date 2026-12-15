package exchange

import (
	"context"
	"testing"
	"time"
)

func TestWaitReconnectWakeInterruptsBackoff(t *testing.T) {
	c := NewWsClient("BTCUSDT", nil)
	ctx := context.Background()
	start := time.Now()
	done := make(chan bool, 1)
	go func() {
		done <- c.waitReconnect(ctx, 30*time.Second)
	}()
	time.Sleep(20 * time.Millisecond)
	c.Wake()
	select {
	case woke := <-done:
		if !woke {
			t.Fatal("expected wake")
		}
		if time.Since(start) > 2*time.Second {
			t.Fatalf("wake too slow: %s", time.Since(start))
		}
	case <-time.After(2 * time.Second):
		t.Fatal("waitReconnect did not return")
	}
}

func TestWakeIgnoredWhileInSession(t *testing.T) {
	c := NewWsClient("BTCUSDT", nil)
	c.inSession.Store(true)
	c.Wake()
	select {
	case <-c.wakeCh:
		t.Fatal("wake must not enqueue while Dial/listen is in progress")
	default:
	}
}
