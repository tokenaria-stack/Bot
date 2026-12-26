# BACKTESTER-V1-INSPECTION-CONTRACT

Specification only. No `Inspect()` implementation, no UI, no Microscope.

**Status:** operator accepted / frozen 2026-12-27. Implementation: `BACKTESTER-V1-INSPECTION-1` (`starbacktest.Inspect`). Do not reopen except a real defect. UI is not this freeze.

**Depends on:** frozen execution (`docs/strategy-lab/BACKTESTER-V1-CONTRACT.md`) and frozen analytics (`docs/strategy-lab/BACKTESTER-V1-ANALYTICS-CONTRACT.md`). This chapter does not amend either.

**Schema:** existing `starbacktest.Ledger` only. No new ledger fields.

**Source types (verify before implement):** `starbacktest/ledger.go`, `starbacktest/spec.go`, `forecast/starlens.StarRef`.

---

## 1. Purpose

Define V1 one-trade inspection:

```
Inspect(ledger Ledger, tradeId string) (View, error)
```

Inspection **explains** one existing ledger trade by lookup and join. It is a deterministic, read-only projection of authoritative records.

It is **not** a replay. It does not reconstruct prices, recalculate PnL, or evaluate Lens conditions.

---

## 2. Ownership

| Layer | Owns |
|---|---|
| Engine `Run()` | Triggers, fills, geometry, fees, `realizedPnl`, `realizedR`, MAE/MFE, status |
| `Project()` | Aggregate stats, equity, drawdown |
| `Inspect()` (this contract) | One-trade View: copy stored fields after structural validation |

The ledger is the sole source of inspection facts. Do not introduce a second truth.

### 2.1 Graph (existing IDs)

```
Ledger.Trades[]  keyed by Trade.TradeID
  → Trade.SignalID → Ledger.Signals[] (Signal.SignalID)
       → Signal.Trigger (Type, Ref, KnownAt, SignalPrice)
  → Trade.EntryFillID / Trade.ExitFillID → Ledger.Fills[] (Fill.FillID)
Run context: Ledger.Spec, Ledger.RunID
```

Trades, Signals, and Fills are **slices**, not maps. Lookup is linear (or a transient index built inside `Inspect`). Duplicate IDs are invalid.

### 2.2 Exact source fields

**`starlens.StarRef`:** `Index int`, `DecisionAt int64`, `Side string` (Lens side: `nodes` Wozduh crossover strings, **not** `long`/`short`).

**`Trigger`:** `Type`, `Ref`, `KnownAt`, `SignalPrice`.

**`Signal`:** `SignalID`, `RunID`, `Trigger`, `SkipCode`, `TradeID`.

**`Trade`:** `TradeID`, `RunID`, `SignalID`, `Side`, `Qty`, `Status`, `GeometryEntry`, `StopPrice`, `TPPrice`, `PlannedR`, `TargetR`, `EntryFillID`, `ExitFillID`, `ExitReason`, `IncompleteReason`, `RealizedPnl`, `RealizedR`, `MAEPrice`, `MFEPrice`, `MAEAt`, `MFEAt`.

**`Fill`:** `FillID`, `TradeID`, `Role`, `Time`, `RefPrice`, `SlippageBps`, `Price`, `Qty`, `Notional`, `TakerRate`, `FeeCash`.

**`Spec` (run context used in the View):** `Symbol`, `ExecutionInterval`, `MembershipID`, `ParentID`, `TargetR`, `TakerRate`, `EntrySlippageBps`, `ExitSlippageBps`. Other spec fields exist on the ledger; V1 inspection **may copy** them onto View run-context as stored values. It **must not** use them to recompute fills.

**Persisted statuses:** `closed`, `open_incomplete` (`starbacktest.StatusClosed`, `StatusOpenIncomplete`). Execution contract `open` is in-flight only and **must not** appear on a ledger given to `Inspect`.

---

## 3. View

Read-only value type. Nested structs are **copies**. No pointers or slices that alias ledger-owned memory.

Logical sections A–E. JSON names follow existing ledger tags where the field is a direct copy.

### 3.1 Unavailable vs defined zero

Reuse the analytics `Optional` pattern (`Value *float64`, `Unavailable string`) for numeric results that may be absent (`RealizedPnl`, `RealizedR`).

For absent **records** (exit fill) and absent **string/id/time** fields: omit the nested object / use empty with an explicit `Unavailable` reason on that slot. Do **not** emit a zero fill, zero timestamp, or `0` PnL as a fake closed result.

Do not use JSON `omitempty` on a non-pointer `float64` for realized results (ledger `Trade.RealizedPnl` already has that hazard). View realized fields are `Optional`.

| Stored | View |
|---|---|
| Closed `RealizedPnl` / `RealizedR` (including `0`) | `Optional` **defined**, pointer to the stored value |
| Incomplete realized fields | `Optional` **unavailable** `not_closed` — even if Go zeros are `0` |
| Exit fill when `ExitFillID == ""` | exit section absent / unavailable `not_closed` |
| `MAEAt` / `MFEAt` `== 0` | time unavailable `mae_at_unset` / `mfe_at_unset`; still copy `MAEPrice` / `MFEPrice` |
| `MAEPrice` / `MFEPrice` including `0` | defined copies (excursion can be zero) |

### 3.2 Section A — Identity and origin

| View field | Source |
|---|---|
| `TradeID` | `Trade.TradeID` |
| `SignalID` | `Trade.SignalID` |
| `RunID` | `Ledger.RunID` (must equal `Trade.RunID` and `Signal.RunID`) |
| `StarRef` | copy `Signal.Trigger.Ref` (`Index`, `DecisionAt`, `Side`) |
| `TriggerType` | `Signal.Trigger.Type` |
| `KnownAt` | `Signal.Trigger.KnownAt` |
| `SignalPrice` | `Signal.Trigger.SignalPrice` |
| `Symbol` | `Spec.Symbol` |
| `ExecutionInterval` | `Spec.ExecutionInterval` |
| `MembershipID`, `ParentID` | `Spec` (run provenance, **not** Lens clause text) |
| `Side` | `Trade.Side` (`long` \| `short`) |

Do **not** require `Trade.Side == StarRef.Side`. Those strings are different alphabets.

### 3.3 Section B — Entry

Copy the fill addressed by `Trade.EntryFillID`:

`FillID`, `Role`, `Time`, `RefPrice`, `Price`, `Qty`, `SlippageBps`, `FeeCash`, `Notional`, `TakerRate`.

Also copy `Trade.GeometryEntry` beside the fill (geometry vs slipped actual). Do not recompute slippage from bps.

### 3.4 Section C — Risk and target geometry

Copy from **Trade** only: `StopPrice`, `TargetR`, `PlannedR`, `TPPrice`, `GeometryEntry`.

Do not call `forecast.BuildStarStop`. Do not recompute ATR, wick, or `targetR * plannedR`.

If `Trade.TargetR != Spec.TargetR`, refuse (`inconsistent_trade`) — identity check, not a recipe replay.

### 3.5 Section D — Exit

**Closed:** copy the fill at `Trade.ExitFillID` (same fill fields as entry) and copy `Trade.ExitReason`. `IncompleteReason` must be empty.

**Open incomplete:** no exit fill object. `ExitReason` unavailable. Copy `Trade.IncompleteReason` (`data_end` \| `primary_gap`). Do not invent a terminal price, time, or reason.

### 3.6 Section E — Results

| Field | Closed | Open incomplete |
|---|---|---|
| `Status` | `closed` | `open_incomplete` |
| `RealizedPnl` | defined copy | unavailable `not_closed` |
| `RealizedR` | defined copy | unavailable `not_closed` |
| `MAEPrice`, `MFEPrice` | copy | copy |
| `MAEAt`, `MFEAt` | copy; `0` → unavailable time | same |

---

## 4. Status semantics

### 4.1 Closed

Requires:

- Unique `Trade` with `Status == closed`
- Unique `Signal` with `SignalID == Trade.SignalID`, `SkipCode == ""`, `TradeID == Trade.TradeID`
- `EntryFillID` and `ExitFillID` non-empty and distinct
- Exactly **two** fills whose `TradeID` equals this trade
- Entry fill: `Role == entry`, `FillID == EntryFillID`
- Exit fill: `Role == exit`, `FillID == ExitFillID`
- `IncompleteReason == ""`
- `RealizedPnl` and `RealizedR` finite (zero allowed)
- `Qty` and `PlannedR` finite and `> 0`
- Entry and exit fill `Qty` equal `Trade.Qty` (structural; no PnL math)

Copy stored realized PnL, R, MAE/MFE, exit reason, both fills.

### 4.2 Open incomplete

Requires:

- Unique `Trade` with `Status == open_incomplete`
- Signal rules as closed (no skip)
- `EntryFillID` non-empty; `ExitFillID == ""`
- Exactly **one** fill for this `TradeID`, and it is the entry fill (`Role == entry`)
- `ExitReason == ""`
- `IncompleteReason` is `data_end` or `primary_gap`
- `RealizedPnl == 0` and `RealizedR == 0` on the **ledger** (engine zeros). View still marks them **unavailable**, not defined zero.

Do not convert incomplete into closed. Do not add other statuses.

---

## 5. Fail-closed validation

No View body on failure. Small error type, same shape as analytics `Reject` (**do not** reuse analytics `Error()` prefix):

```
type InspectReject struct { Code string }
func (r InspectReject) Error() string { return "starbacktest inspect: " + r.Code }
```

Inspection checks **references and structure**. It does not check that `cashPnL` was computed correctly.

| Code | When |
|---|---|
| `missing_trade` | no trade with `tradeId`, or `tradeId` empty |
| `duplicate_trade` | more than one trade with that id |
| `missing_signal` | no signal with `Trade.SignalID` |
| `inconsistent_signal` | duplicate `SignalID`; `SkipCode` set; `Signal.TradeID` ≠ this trade; `RunID` mismatch vs ledger/trade |
| `invalid_closed_trade` | closed rules in §4.1 fail (missing exit, qty, geometry, extra fills, empty ids, non-finite realized) |
| `invalid_incomplete_trade` | incomplete rules in §4.2 fail (exit present, realized non-zero on ledger, missing entry, bad incomplete reason) |
| `inconsistent_fills` | fill `TradeID`/`Role`/`FillID` disagree with the trade; duplicate `FillID` in the ledger |
| `unknown_trade_status` | status not `closed` or `open_incomplete` |
| `inconsistent_trade` | `Trade.TargetR != Spec.TargetR`; `Trade.RunID != Ledger.RunID` |

Analytics already uses `invalid_closed_trade`, `invalid_incomplete_trade`, `inconsistent_fills`, `unknown_trade_status` for the **same structural facts**. Inspection may share those **code strings**. It must not call `Project()`.

---

## 6. Non-recalculation laws

Implementation may only look up, validate, and copy.

**Forbidden calls:** `forecast.BuildStarStop`, `market.WalkStarOutcome`, `market.ResolveMinuteTouch`, `cashPnL`, `starbacktest.Project`, `starlens.Explain` / Lens population evaluation, `Run()`.

**Forbidden calculations:** PnL, realized R, fees, slippage, stop/target prices, MAE/MFE, equity, drawdown, win/loss stats.

**Forbidden inputs:** chart candles, `history.db`, 1m series, dual-touch ordering reconstruction.

Membership IDs on Spec are copied as opaque provenance. They are not an explanation of why the Star was in the Lens.

---

## 7. Determinism and copy rules

- Same ledger bytes + same `tradeId` → identical View (including `Optional` pointers’ values, not pointer identity).
- `Inspect` must not mutate `ledger` (no writes to slices, maps, or nested structs). Tests compare ledger JSON or deep equality before/after.
- Copy `StarRef`, `Trigger`, `Fill` by value. If a future field is a slice, clone it.
- No inferred timestamps or prices. No hidden defaults (`0` fee, `1` qty, now-clock).
- No analytics fields on the View.

---

## 8. Minimum implementation tests

Do not add these tests in this specification chapter. Implementation chapter (`BACKTESTER-V1-INSPECTION-1`) must include exactly this focused set:

1. **Real closed archive trade** — reuse `runOneRealStar` / `TestRun_OneRealStarStopRow` path. `Inspect` joins signal + both fills; copied prices, fees, `RealizedPnl`, `RealizedR`, MAE/MFE, `ExitReason` equal the ledger. No `Project()` assertion required.
2. **`open_incomplete`** — reuse or hand-build a ledger with `data_end` or `primary_gap` (existing engine tests already produce this). View has entry fill, geometry, MAE/MFE copies; **no** exit fill; realized `Optional` unavailable; status remains `open_incomplete`; `IncompleteReason` copied.
3. **Fail closed** — missing trade; missing signal; closed without exit fill; incomplete with exit fill or non-zero stored realized; wrong fill `TradeID` / role; duplicate fill ids; unknown status.
4. **Defined zero vs unavailable** — closed trade with stored `RealizedPnl == 0` serializes as defined `value: 0`; incomplete does not.
5. **No mutation** — ledger equal before and after `Inspect`.

Reuse existing fixtures. No new candle corpora. No UI snapshots.

---

## 9. Non-goals

Out of V1 inspection:

- Analytics / `Project` / equity / drawdown
- Lens explanations and research conditions
- Chart candles, overlays, 1m resolver detail
- Execution replay
- New ledger fields
- UI, Microscope, HTTP, export
- Portfolio or multi-trade inspection
- Skip-signal inspection (`Inspect` is **trade** id only)

---

## 10. Implementation chapter

`BACKTESTER-V1-INSPECTION-1`: `starbacktest.Inspect` + tests in §8. Engine and `Project` unchanged.

---

## 11. Notes vs the GPT outline (this chapter)

- **`IncompleteReason` is in the View** for `open_incomplete`. The outline listed exit fields and status but not this stored reason; it is required to explain incomplete without inventing an exit.
- **Fill `Notional` and `TakerRate`** are stored cost context and are copied on each fill (outline: “where stored”).
- **`Trigger.Type` and Spec membership ids** are copied as origin/provenance, not as Lens math.
- **`Trade.Side` vs `StarRef.Side`** must not be string-equal-checked.
- **Inspect errors** use a distinct `Error()` prefix from analytics so failures are not misattributed to `Project`.
- **Qty equality** trade↔fills is a structural check, not a PnL reconstruction.

No unresolved field names relative to `ledger.go` / `StarRef`. MAE/MFE times of `0` are treated as unset rather than assumed present; the live engine sets them on the first path bar, but inspection must not invent a clock if a hand-built ledger leaves them zero.
