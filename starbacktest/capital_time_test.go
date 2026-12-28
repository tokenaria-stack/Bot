package starbacktest

import (
	"math"
	"testing"

	"trading_bot/core/nodes"
	"trading_bot/data"
	"trading_bot/exchange"
	"trading_bot/forecast/starlens"
)

func TestTimeExitAvailableAtIsIntervalNotSeries(t *testing.T) {
	open := int64(1_700_000_000_000)
	open -= open % interval15mMs
	got := timeExitAvailableAt(open)
	if got != open+interval15mMs {
		t.Fatalf("%d want %d", got, open+interval15mMs)
	}
	if got == open+2*interval15mMs {
		t.Fatal("must not skip to a later observed bar")
	}
}

func TestRun_CapitalAllocationAndRiskPercent(t *testing.T) {
	k15, ref := longFixture(t)
	entryPx := k15[k15Index(k15, mustStop(t, k15, ref).EntryAt)].Open
	start := 10_000.0

	alloc := baseSpec()
	alloc.SizingMode = SizingCapitalAllocation
	alloc.AllocationFraction = 1
	alloc.StartingEquity = start
	alloc.Qty = 0
	full, err := Run(alloc, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	want := start / full.Fills[0].Price
	if math.Abs(full.Trades[0].Qty-want) > 1e-9 {
		t.Fatalf("100%% qty %v want %v", full.Trades[0].Qty, want)
	}

	half := alloc
	half.AllocationFraction = 0.5
	got, err := Run(half, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if math.Abs(got.Trades[0].Qty-want/2) > 1e-9 {
		t.Fatalf("50%% qty %v", got.Trades[0].Qty)
	}

	stop := mustStop(t, k15, ref)
	risk := baseSpec()
	risk.SizingMode = SizingRiskPercent
	risk.RiskFraction = 0.01
	risk.StartingEquity = start
	risk.Qty = 0
	rg, err := Run(risk, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	d := math.Abs(rg.Fills[0].Price - stop.StopPrice)
	wantR := start * 0.01 / d
	if math.Abs(rg.Trades[0].Qty-wantR) > 1e-9 {
		t.Fatalf("risk qty %v want %v", rg.Trades[0].Qty, wantR)
	}

	over := risk
	over.RiskFraction = 1
	og, err := Run(over, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(og.Trades) != 0 || og.Signals[0].SkipCode != SkipNoQty {
		t.Fatalf("1x skip %+v %+v", og.Signals, og.Trades)
	}
	_ = entryPx
}

func TestRun_HoldBarsTimeExitAndPricePrecedence(t *testing.T) {
	k15, ref := holdFlat(t)
	stop := mustStop(t, k15, ref)
	entry := k15Index(k15, stop.EntryAt)
	k15[entry].Close = stop.EntryPrice + 7
	k15[entry+1].Close = stop.EntryPrice + 8
	k15[entry+2].Close = stop.EntryPrice + 9
	k15[entry+2].Low = stop.EntryPrice - (stop.EntryPrice-stop.StopPrice)*0.2

	spec := baseSpec()
	spec.HoldBars = 3
	spec.ExitSlippageBps = 10
	spec.TakerRate = 0.0005
	got, err := Run(spec, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if got.Trades[0].ExitReason != ExitTime {
		t.Fatalf("reason %s", got.Trades[0].ExitReason)
	}
	ex := got.Fills[1]
	if ex.Time != k15[entry+2].OpenTime || ex.RefPrice != k15[entry+2].Close {
		t.Fatalf("time fill %+v close %v", ex, k15[entry+2].Close)
	}
	wantPx := k15[entry+2].Close * (1 - 10/10000.0)
	if math.Abs(ex.Price-wantPx) > 1e-9 || ex.FeeCash != ex.Notional*spec.TakerRate {
		t.Fatalf("slip/fee %+v want %v", ex, wantPx)
	}

	k2 := append([]exchange.Kline(nil), k15...)
	k2[entry+2].Low = stop.StopPrice - 1
	k2[entry+2].High = stop.EntryPrice
	pr, err := Run(spec, []starlens.StarRef{ref}, k2, nil)
	if err != nil {
		t.Fatal(err)
	}
	if pr.Trades[0].ExitReason != ExitStop {
		t.Fatalf("SL on expiry %s", pr.Trades[0].ExitReason)
	}

	one := baseSpec()
	one.HoldBars = 1
	o, err := Run(one, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if o.Trades[0].ExitReason != ExitTime || o.Fills[1].RefPrice != k15[entry].Close {
		t.Fatalf("hold 1 %+v %+v", o.Trades[0], o.Fills)
	}

	zero := baseSpec()
	z, err := Run(zero, []starlens.StarRef{ref}, longFixtureMust(t), nil)
	if err != nil {
		t.Fatal(err)
	}
	if z.Trades[0].ExitReason != ExitTarget {
		t.Fatalf("hold 0 %s", z.Trades[0].ExitReason)
	}
}

func TestRun_HoldBarsIncompleteBeforeExpiry(t *testing.T) {
	k15, ref := holdFlat(t)
	stop := mustStop(t, k15, ref)
	entry := k15Index(k15, stop.EntryAt)
	k15 = k15[:entry+2]
	spec := baseSpec()
	spec.HoldBars = 3
	got, err := Run(spec, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if got.Trades[0].Status != StatusOpenIncomplete || got.Trades[0].IncompleteReason != IncompleteDataEnd {
		t.Fatalf("%+v", got.Trades[0])
	}
	if len(got.Fills) != 1 {
		t.Fatalf("fills %d", len(got.Fills))
	}
}

func TestRun_TimeExitCausalRelease(t *testing.T) {
	k15, a := holdFlat(t)
	stop := mustStop(t, k15, a)
	entry := k15Index(k15, stop.EntryAt)
	k15[entry].Close = stop.EntryPrice + 11
	T := k15[entry].OpenTime
	next, err := data.NextBarOpen(T, Interval15m)
	if err != nil {
		t.Fatal(err)
	}

	spec := baseSpec()
	spec.HoldBars = 1
	spec.SizingMode = SizingCapitalAllocation
	spec.AllocationFraction = 1
	spec.StartingEquity = 10_000
	spec.ConcurrentMode = ConcurrentIgnore
	spec.TakerRate = 0
	b := starlens.StarRef{Index: 1, DecisionAt: a.DecisionAt, Side: nodes.WozduhXoverSideUp}
	ig, err := Run(spec, []starlens.StarRef{a, b}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(ig.Trades) != 1 {
		t.Fatalf("ignore trades %d %+v", len(ig.Trades), ig.Signals)
	}
	var skipped bool
	for _, s := range ig.Signals {
		if s.SkipCode == SkipIgnoredOpen {
			skipped = true
		}
	}
	if !skipped {
		t.Fatalf("want ignored_open %+v", ig.Signals)
	}
	if ig.Fills[1].Time != T {
		t.Fatalf("Fill.Time %d want T %d", ig.Fills[1].Time, T)
	}

	ind := spec
	ind.ConcurrentMode = ConcurrentIndependent
	both, err := Run(ind, []starlens.StarRef{a, b}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(both.Trades) != 2 {
		t.Fatalf("independent %d", len(both.Trades))
	}
	if both.Trades[0].Qty != both.Trades[1].Qty {
		t.Fatalf("same-T sizing used A's PnL %v %v", both.Trades[0].Qty, both.Trades[1].Qty)
	}

	later := starlens.StarRef{Index: 2, DecisionAt: T, Side: nodes.WozduhXoverSideUp}
	rel, err := Run(ind, []starlens.StarRef{a, later}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(rel.Trades) != 2 {
		t.Fatalf("release trades %d %+v", len(rel.Trades), rel.Signals)
	}
	var laterEntry int64
	for _, f := range rel.Fills {
		if f.FillID == rel.Trades[1].EntryFillID {
			laterEntry = f.Time
		}
	}
	if laterEntry != next {
		t.Fatalf("later entry %d want %d", laterEntry, next)
	}
	eq := 10_000 + rel.Trades[0].RealizedPnl
	laterFill := fillByID(t, rel, rel.Trades[1].EntryFillID)
	if math.Abs(rel.Trades[1].Qty-eq/laterFill.Price) > 1e-6 {
		t.Fatalf("released qty %v equity %v px %v", rel.Trades[1].Qty, eq, laterFill.Price)
	}
}

func TestRun_LegacySizingUnchanged(t *testing.T) {
	k15, ref := longFixture(t)
	fix := baseSpec()
	fix.Qty = 1
	a, err := Run(fix, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	if a.Trades[0].Qty != 1 {
		t.Fatalf("fixedQty %v", a.Trades[0].Qty)
	}
	leg := baseSpec()
	leg.SizingMode = SizingRiskFraction
	leg.RiskFraction = 0.01
	leg.StartingEquity = 10_000
	leg.Qty = 0
	b, err := Run(leg, []starlens.StarRef{ref}, k15, nil)
	if err != nil {
		t.Fatal(err)
	}
	want := 10_000 * 0.01 / b.Trades[0].PlannedR
	if math.Abs(b.Trades[0].Qty-want) > 1e-12 {
		t.Fatalf("legacy risk %v want %v", b.Trades[0].Qty, want)
	}
}

func holdFlat(t *testing.T) ([]exchange.Kline, starlens.StarRef) {
	t.Helper()
	k15, ref := longFixture(t)
	stop := mustStop(t, k15, ref)
	entry := k15Index(k15, stop.EntryAt)
	planned := stop.EntryPrice - stop.StopPrice
	for i := entry; i < len(k15); i++ {
		k15[i].Low = stop.EntryPrice - planned*0.2
		k15[i].High = stop.EntryPrice + planned*0.2
		k15[i].Open = stop.EntryPrice
		k15[i].Close = stop.EntryPrice
	}
	return k15, ref
}

func longFixtureMust(t *testing.T) []exchange.Kline {
	t.Helper()
	k15, _ := longFixture(t)
	return k15
}
