package backtest

import (
	"trading_bot/exchange"
	"trading_bot/starbacktest"
)

const holdNote = "price-only futures benchmark; funding excluded"

// HoldBenchmark is a long-only 1× buy-and-hold of StartingEquity over the
// selected test period. It is packing-only; it does not use Lens membership
// and does not change Run or Project.
type HoldBenchmark struct {
	EntryOpenMs      int64   `json:"entryOpenMs,omitempty"`
	ExitOpenMs       int64   `json:"exitOpenMs,omitempty"`
	EntryRef         float64 `json:"entryRef,omitempty"`
	ExitRef          float64 `json:"exitRef,omitempty"`
	EntryPrice       float64 `json:"entryPrice,omitempty"`
	ExitPrice        float64 `json:"exitPrice,omitempty"`
	Qty              float64 `json:"qty,omitempty"`
	NetPnl           float64 `json:"netPnl,omitempty"`
	NetReturnPercent float64 `json:"netReturnPercent,omitempty"`
	Unavailable      string  `json:"unavailable,omitempty"`
	Note             string  `json:"note,omitempty"`
}

func packHold(k15 []exchange.Kline, periodFrom, periodTo int64, req Request) HoldBenchmark {
	start := req.StartingEquity
	if !finitePos(start) {
		return HoldBenchmark{Unavailable: "missing_starting_equity", Note: holdNote}
	}
	interval := req.ExecutionInterval
	if interval == "" {
		interval = starbacktest.Interval15m
	}
	firstOpen, err := firstEligibleOpen(periodFrom, interval)
	if err != nil {
		return HoldBenchmark{Unavailable: "period_bounds", Note: holdNote}
	}
	lastOpen, err := lastEligibleOpen(periodTo, interval)
	if err != nil {
		return HoldBenchmark{Unavailable: "period_bounds", Note: holdNote}
	}
	if lastOpen < firstOpen {
		return HoldBenchmark{Unavailable: "empty_period", Note: holdNote}
	}
	var first, last *exchange.Kline
	for i := range k15 {
		k := &k15[i]
		if k.OpenTime == firstOpen {
			first = k
		}
		if k.OpenTime == lastOpen {
			last = k
		}
	}
	if first == nil || last == nil {
		return HoldBenchmark{Unavailable: "missing_period_bar", Note: holdNote}
	}
	if first.OpenTime < periodFrom {
		return HoldBenchmark{Unavailable: "warmup_bar", Note: holdNote}
	}
	if !finitePos(first.Open) || !finitePos(last.Close) {
		return HoldBenchmark{Unavailable: "invalid_price", Note: holdNote}
	}
	entryRef := first.Open
	exitRef := last.Close
	entryPx := holdSlip(true, entryRef, req.EntrySlippageBps)
	exitPx := holdSlip(false, exitRef, req.ExitSlippageBps)
	if !finitePos(entryPx) || !finitePos(exitPx) {
		return HoldBenchmark{Unavailable: "invalid_price", Note: holdNote}
	}
	qty := start / entryPx
	entryNotional := qty * entryPx
	exitNotional := qty * exitPx
	rate := req.TakerRate
	net := (exitPx-entryPx)*qty - entryNotional*rate - exitNotional*rate
	return HoldBenchmark{
		EntryOpenMs:      first.OpenTime,
		ExitOpenMs:       last.OpenTime,
		EntryRef:         entryRef,
		ExitRef:          exitRef,
		EntryPrice:       entryPx,
		ExitPrice:        exitPx,
		Qty:              qty,
		NetPnl:           net,
		NetReturnPercent: net / start * 100,
		Note:             holdNote,
	}
}

// Long-only fill slip, same formula as starbacktest.slip (unexported on the frozen engine).
func holdSlip(entry bool, ref, bps float64) float64 {
	f := bps / 10000
	if entry {
		return ref * (1 + f)
	}
	return ref * (1 - f)
}
