package starbacktest

import (
	"fmt"
	"math"
	"sort"
	"strconv"

	"trading_bot/core/nodes"
	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/forecast"
	"trading_bot/forecast/starlens"
	"trading_bot/market"
)

// Minutes loads closed 1m bars covering [parentOpen, next 15m open).
// Nil or empty on dual-touch is finer_missing → stop unavailable.
type Minutes func(parentOpen int64) ([]exchange.Kline, error)

type candidate struct {
	ref          starlens.StarRef
	knownAt      int64
	signal       float64
	skip         string
	long         bool
	geometry     float64
	stop         float64
	tp           float64
	plannedR     float64
	entryTime    int64
	exitTime     int64
	exitReason   string
	incomplete   string
	entryRef     float64
	exitRef      float64
	entrySlipBps float64
	exitSlipBps  float64
	entryPx      float64
	exitPx       float64
	mae, mfe     float64
	maeAt, mfeAt int64
	closed       bool
}

// Run simulates frozen membership against a 15m series. It does not Evaluate Lens.
func Run(spec Spec, members []starlens.StarRef, k15 []exchange.Kline, minutes Minutes) (Ledger, error) {
	if err := spec.validate(); err != nil {
		return Ledger{}, err
	}
	runID, err := snapshotID(spec, members)
	if err != nil {
		return Ledger{}, err
	}
	ordered := append([]starlens.StarRef(nil), members...)
	sort.SliceStable(ordered, func(i, j int) bool {
		if ordered[i].DecisionAt != ordered[j].DecisionAt {
			return ordered[i].DecisionAt < ordered[j].DecisionAt
		}
		return ordered[i].Index < ordered[j].Index
	})

	cands := make([]candidate, 0, len(ordered))
	for _, m := range ordered {
		c, err := simulatePath(spec, m, k15, minutes)
		if err != nil {
			return Ledger{}, err
		}
		cands = append(cands, c)
	}

	out := Ledger{RunID: runID, Spec: spec}
	var accepted []candidate
	sigN, trN, flN := 1, 1, 1
	for _, c := range cands {
		sig := Signal{
			SignalID: "S" + strconv.Itoa(sigN),
			RunID:    runID,
			Trigger: Trigger{
				Type: TriggerStar, Ref: c.ref, KnownAt: c.knownAt, SignalPrice: c.signal,
			},
		}
		sigN++
		if c.skip != "" {
			sig.SkipCode = c.skip
			out.Signals = append(out.Signals, sig)
			continue
		}
		if spec.ConcurrentMode == ConcurrentIgnore && occupied(accepted, c.entryTime) {
			sig.SkipCode = SkipIgnoredOpen
			out.Signals = append(out.Signals, sig)
			continue
		}
		qty := sizeQty(spec, c, equityAtEntry(spec, out.Trades, accepted, c.entryTime))
		if !finitePositive(qty) {
			sig.SkipCode = SkipNoQty
			out.Signals = append(out.Signals, sig)
			continue
		}
		tradeID := "T" + strconv.Itoa(trN)
		trN++
		entryID := "F" + strconv.Itoa(flN)
		flN++
		entry := makeFill(entryID, tradeID, FillEntry, c.entryTime, c.entryRef, spec.EntrySlippageBps, c.entryPx, qty, spec.TakerRate)
		var exit Fill
		exitID := ""
		if c.closed {
			exitID = "F" + strconv.Itoa(flN)
			flN++
			exit = makeFill(exitID, tradeID, FillExit, c.exitTime, c.exitRef, spec.ExitSlippageBps, c.exitPx, qty, spec.TakerRate)
		}
		side := SideLong
		if !c.long {
			side = SideShort
		}
		tr := Trade{
			TradeID: tradeID, RunID: runID, SignalID: sig.SignalID,
			Side: side, Qty: qty,
			GeometryEntry: c.geometry, StopPrice: c.stop, TPPrice: c.tp,
			PlannedR: c.plannedR, TargetR: spec.TargetR,
			EntryFillID: entryID,
			MAEPrice:    c.mae, MFEPrice: c.mfe, MAEAt: c.maeAt, MFEAt: c.mfeAt,
		}
		out.Fills = append(out.Fills, entry)
		if c.closed {
			tr.Status = StatusClosed
			tr.ExitFillID = exitID
			tr.ExitReason = c.exitReason
			tr.RealizedPnl = cashPnL(c.long, qty, entry, exit)
			tr.RealizedR = tr.RealizedPnl / (qty * c.plannedR)
			out.Fills = append(out.Fills, exit)
		} else {
			tr.Status = StatusOpenIncomplete
			tr.IncompleteReason = c.incomplete
		}
		sig.TradeID = tradeID
		out.Signals = append(out.Signals, sig)
		out.Trades = append(out.Trades, tr)
		accepted = append(accepted, c)
	}
	return out, nil
}

func occupied(accepted []candidate, entryTime int64) bool {
	for _, a := range accepted {
		if a.skip != "" {
			continue
		}
		if a.entryTime > entryTime {
			continue
		}
		if !a.closed {
			return true
		}
		if releaseAt(a) > entryTime {
			return true
		}
	}
	return false
}

func realizedBefore(trades []Trade, accepted []candidate, entryTime int64) float64 {
	var sum float64
	for i, t := range trades {
		if t.Status != StatusClosed || i >= len(accepted) {
			continue
		}
		if accepted[i].closed && accepted[i].exitTime <= entryTime {
			sum += t.RealizedPnl
		}
	}
	return sum
}

func realizedBeforeCausal(trades []Trade, accepted []candidate, entryTime int64) float64 {
	var sum float64
	for i, t := range trades {
		if t.Status != StatusClosed || i >= len(accepted) {
			continue
		}
		if accepted[i].closed && releaseAt(accepted[i]) <= entryTime {
			sum += t.RealizedPnl
		}
	}
	return sum
}

func equityAtEntry(spec Spec, trades []Trade, accepted []candidate, entryTime int64) float64 {
	switch spec.SizingMode {
	case SizingCapitalAllocation, SizingRiskPercent:
		return spec.StartingEquity + realizedBeforeCausal(trades, accepted, entryTime)
	case SizingRiskFraction:
		return spec.StartingEquity + realizedBefore(trades, accepted, entryTime)
	default:
		return spec.StartingEquity
	}
}

func sizeQty(spec Spec, c candidate, eq float64) float64 {
	switch spec.SizingMode {
	case SizingFixedQty:
		return spec.Qty
	case SizingRiskFraction:
		if !finitePositive(c.plannedR) {
			return 0
		}
		return eq * spec.RiskFraction / c.plannedR
	case SizingCapitalAllocation:
		if !finitePositive(c.entryPx) {
			return 0
		}
		return eq * spec.AllocationFraction / c.entryPx
	case SizingRiskPercent:
		d := math.Abs(c.entryPx - c.stop)
		if !finitePositive(d) || !finitePositive(c.entryPx) {
			return 0
		}
		qty := eq * spec.RiskFraction / d
		if qty*c.entryPx > eq {
			return 0
		}
		return qty
	default:
		return 0
	}
}

func releaseAt(c candidate) int64 {
	if !c.closed {
		return math.MaxInt64
	}
	if c.exitReason == ExitTime {
		return timeExitAvailableAt(c.exitTime)
	}
	return c.exitTime
}

func timeExitAvailableAt(expiryOpen int64) int64 {
	return expiryOpen + interval15mMs
}

func makeFill(id, tradeID, role string, t int64, ref, bps, px, qty, rate float64) Fill {
	notional := qty * px
	return Fill{
		FillID: id, TradeID: tradeID, Role: role, Time: t,
		RefPrice: ref, SlippageBps: bps, Price: px, Qty: qty,
		Notional: notional, TakerRate: rate, FeeCash: notional * rate,
	}
}

func cashPnL(long bool, qty float64, entry, exit Fill) float64 {
	move := (exit.Price - entry.Price) * qty
	if !long {
		move = (entry.Price - exit.Price) * qty
	}
	return move - entry.FeeCash - exit.FeeCash
}

func simulatePath(spec Spec, ref starlens.StarRef, k15 []exchange.Kline, minutes Minutes) (candidate, error) {
	c := candidate{ref: ref, long: ref.Side == nodes.WozduhXoverSideUp}
	if ref.Side != nodes.WozduhXoverSideUp && ref.Side != nodes.WozduhXoverSideDown {
		return candidate{}, fmt.Errorf("starbacktest: side %q", ref.Side)
	}
	known, err := data.BarCloseTimeMs(ref.DecisionAt, Interval15m)
	if err != nil {
		return candidate{}, err
	}
	c.knownAt = known
	star := market.StarSnapshot{Side: ref.Side, AnchorAt: ref.DecisionAt, ConfirmedAt: ref.DecisionAt}
	idx := klineIndex(k15, ref.DecisionAt)
	if idx < 0 {
		c.skip = SkipNoFill
		return c, nil
	}
	c.signal = k15[idx].Close
	read := len(k15) - idx - 1
	if read < 1 {
		read = 1
	}
	path, err := market.BuildPricePath(star, k15, read)
	if err != nil {
		return candidate{}, err
	}
	c.signal = path.Signal
	if !path.FillOK || len(path.Bars) == 0 {
		c.skip = SkipNoFill
		return c, nil
	}
	stop, err := starStopFromPath(k15, star, path)
	if err != nil {
		return candidate{}, err
	}
	switch stop.Status {
	case forecast.StarStopStatusValid:
	case forecast.StarStopStatusNoStructure:
		c.skip = SkipNoStructure
		return c, nil
	case forecast.StarStopStatusNoATR:
		c.skip = SkipNoATR
		return c, nil
	case forecast.StarStopStatusNoEntry:
		c.skip = SkipNoEntry
		return c, nil
	default:
		c.skip = SkipInvalidGeometry
		return c, nil
	}
	geom := path.Fill
	planned := geom - stop.StopPrice
	if !c.long {
		planned = stop.StopPrice - geom
	}
	if !finitePositive(planned) {
		c.skip = SkipInvalidGeometry
		return c, nil
	}
	tp := geom + float64(spec.TargetR)*planned
	if !c.long {
		tp = geom - float64(spec.TargetR)*planned
	}
	c.geometry, c.stop, c.tp, c.plannedR = geom, stop.StopPrice, tp, planned
	c.entryTime = path.Bars[0].OpenTime
	c.entryRef = geom
	c.entrySlipBps = spec.EntrySlippageBps
	c.entryPx = slip(c.long, true, geom, spec.EntrySlippageBps)
	if !finitePositive(c.entryPx) {
		c.skip = SkipNoFill
		return c, nil
	}

	for i, bar := range path.Bars {
		updateExcursion(&c, bar)
		exited, reason, refPx, err := exitOnBar(c.long, c.stop, c.tp, bar, minutes)
		if err != nil {
			return candidate{}, err
		}
		if !exited {
			if spec.HoldBars >= 1 && i == spec.HoldBars-1 {
				cl, err := klineClose(k15, bar.OpenTime)
				if err != nil {
					return candidate{}, err
				}
				c.closed = true
				c.exitTime = bar.OpenTime
				c.exitReason = ExitTime
				c.exitRef = cl
				c.exitSlipBps = spec.ExitSlippageBps
				c.exitPx = slip(c.long, false, cl, spec.ExitSlippageBps)
				if !finitePositive(c.exitPx) {
					return candidate{}, fmt.Errorf("starbacktest: exit price")
				}
				return c, nil
			}
			continue
		}
		c.closed = true
		c.exitTime = bar.OpenTime
		c.exitReason = reason
		c.exitRef = refPx
		c.exitSlipBps = spec.ExitSlippageBps
		c.exitPx = slip(c.long, false, refPx, spec.ExitSlippageBps)
		if !finitePositive(c.exitPx) {
			return candidate{}, fmt.Errorf("starbacktest: exit price")
		}
		return c, nil
	}
	c.incomplete = IncompleteDataEnd
	if path.Complete == market.PathPrimaryGap {
		c.incomplete = IncompletePrimaryGap
	}
	return c, nil
}

func updateExcursion(c *candidate, bar market.PathBar) {
	var fav, adv float64
	if c.long {
		fav = bar.High - c.entryPx
		adv = c.entryPx - bar.Low
	} else {
		fav = c.entryPx - bar.Low
		adv = bar.High - c.entryPx
	}
	if c.mfeAt == 0 || fav > c.mfe {
		c.mfe = fav
		c.mfeAt = bar.OpenTime
	}
	if c.maeAt == 0 || adv > c.mae {
		c.mae = adv
		c.maeAt = bar.OpenTime
	}
}

func exitOnBar(long bool, stop, tp float64, bar market.PathBar, minutes Minutes) (bool, string, float64, error) {
	open := bar.Open
	var gapStop, gapTP, touchStop, touchTP bool
	if long {
		gapStop = open <= stop
		gapTP = open >= tp
		touchStop = bar.Low <= stop
		touchTP = bar.High >= tp
	} else {
		gapStop = open >= stop
		gapTP = open <= tp
		touchStop = bar.High >= stop
		touchTP = bar.Low <= tp
	}
	if gapStop && gapTP {
		return resolveDual(long, stop, tp, bar.OpenTime, open, true, minutes)
	}
	if gapStop {
		return true, ExitStop, open, nil
	}
	if gapTP {
		return true, ExitTarget, open, nil
	}
	if touchStop && touchTP {
		return resolveDual(long, stop, tp, bar.OpenTime, stop, false, minutes)
	}
	if touchStop {
		return true, ExitStop, stop, nil
	}
	if touchTP {
		return true, ExitTarget, tp, nil
	}
	return false, "", 0, nil
}

func resolveDual(long bool, stop, tp float64, parentOpen int64, fallbackRef float64, gapBoth bool, minutes Minutes) (bool, string, float64, error) {
	var mins []exchange.Kline
	var err error
	if minutes != nil {
		mins, err = minutes(parentOpen)
		if err != nil {
			return false, "", 0, err
		}
	}
	side := nodes.WozduhXoverSideUp
	if !long {
		side = nodes.WozduhXoverSideDown
	}
	touch, err := market.ResolveMinuteTouch(mins, parentOpen, side, tp, stop)
	if err != nil {
		return false, "", 0, err
	}
	switch touch.State {
	case market.MinuteFavorable:
		ref := tp
		if gapBoth {
			ref = fallbackRef
		}
		return true, ExitTarget, ref, nil
	case market.MinuteAdverse:
		ref := stop
		if gapBoth {
			ref = fallbackRef
		}
		return true, ExitStop, ref, nil
	default:
		ref := stop
		if gapBoth {
			ref = fallbackRef
		}
		return true, ExitUnavailable, ref, nil
	}
}

func slip(long, entry bool, ref, bps float64) float64 {
	f := bps / 10000
	if entry {
		if long {
			return ref * (1 + f)
		}
		return ref * (1 - f)
	}
	if long {
		return ref * (1 - f)
	}
	return ref * (1 + f)
}

func starStopFromPath(k15 []exchange.Kline, star market.StarSnapshot, path market.PricePath) (forecast.StarStop, error) {
	idx := klineIndex(k15, star.AnchorAt)
	if idx < 0 {
		return forecast.StarStop{}, fmt.Errorf("starbacktest: star not in 15m")
	}
	bars := make([]forecast.CanonicalClosedBar, idx+1)
	for i := 0; i <= idx; i++ {
		k := k15[i]
		bars[i] = forecast.CanonicalClosedBar{
			OpenTime: k.OpenTime, Open: k.Open, High: k.High, Low: k.Low, Close: k.Close, Volume: k.Volume,
		}
	}
	in := forecast.StarStopInput{
		Side: star.Side, DecisionAt: star.AnchorAt, Bars: bars,
		ATR: path.ATR, ATROK: path.ATROK,
	}
	if path.FillOK && len(path.Bars) > 0 {
		in.EntryOK = true
		in.EntryAt = path.Bars[0].OpenTime
		in.EntryPrice = path.Fill
	}
	return forecast.BuildStarStop(in)
}

func klineIndex(k15 []exchange.Kline, open int64) int {
	for i := range k15 {
		if k15[i].OpenTime == open {
			return i
		}
	}
	return -1
}

func klineClose(k15 []exchange.Kline, open int64) (float64, error) {
	i := klineIndex(k15, open)
	if i < 0 || !finitePositive(k15[i].Close) {
		return 0, fmt.Errorf("starbacktest: expiry close")
	}
	return k15[i].Close, nil
}
