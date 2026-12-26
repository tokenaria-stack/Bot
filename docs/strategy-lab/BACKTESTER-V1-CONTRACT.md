# BACKTESTER-V1-CONTRACT

Specification only. No engine, no UI.

**Status:** operator accepted 2026-12-26. Q1–Q5 frozen as proposed. Engine chapter: `BACKTESTER-V1-ENGINE`.

**Basis:** `docs/strategy-lab/BACKTESTER-EXECUTION-FOUNDATION-AUDIT-1.md`. Do not reopen that audit except a real defect.

**First engine milestone:** one Lens-qualified Star → one valid entry → one deterministic exit → one closed, auditable trade.

---

## 1. Scope

This document freezes V1 run snapshot, trigger socket, fill/exit policy, skip vs trade, ledger records, determinism, exclusions, and code boundaries.

It does not authorize Go, JavaScript, HTTP, or charts.

---

## 2. Frozen V1 laws

1. **Ledger is the only performance SSOT.** Equity, drawdown, win rate, profit factor, R stats, charts, and Microscope are projections of ledger rows. No parallel PnL model. If a charted event cannot name a fill (or an explicit skip/open-incomplete row), it does not ship.
2. **Research outcome is not a trade.** Do not use `WalkStarOutcome`, `UNORDERED_BAR`, `SURVIVED_WINDOW`, `HitNR`, or the 96-bar window as execution.
3. **Lens supplies frozen membership.** The fill loop does not evaluate clauses.
4. **Star is a V1 trigger only.** Orders and fills are separate records. A later trigger type must not rewrite the fill engine.
5. **One execution timeframe: 15m.** Lens may use other TFs for membership; fills do not.
6. **No live path.** No `market.Frame`, `Runtime.routeTick`, WS ticking, `execution/` package, Falcon revival, or `decision.ApplyDecision` as a ticket.

---

## 3. Run snapshot

Captured once at run start. **Immutable** for that run. Changing a control later is a new run.

| Field | V1 meaning |
|---|---|
| `runId` | Stable identity of this snapshot (hash of canonical snapshot bytes). |
| `symbol` | e.g. `BTCUSDT` |
| `market` | USD-M futures (quote notional in USDT) |
| `executionInterval` | `15m` only |
| `membershipId` | Saved Lens child / population `id` |
| `parentId` | Parent population id |
| `provenance` | Schema3 / outcome / matrix digests as on that population |
| `members` | Frozen `[]StarRef` (Index, DecisionAt, Side). Copy, do not re-Evaluate. |
| `targetR` | `1` \| `2` \| `3` (close 100% at that multiple) |
| `sizingMode` | `fixedQty` \| `riskFraction` |
| `qty` | Base-asset quantity when `fixedQty` (strictly > 0) |
| `riskFraction` | Fraction of equity at entry when `riskFraction` (e.g. `0.01`) |
| `startingEquity` | USDT cash at run start (required if `riskFraction`) |
| `concurrentMode` | `ignore` \| `independent` |
| `takerRate` | Commission as **fraction of notional** (e.g. `0.0005`). Same rate every fill. |
| `entrySlippageBps` | Non-negative. `0` allowed. See §11. |
| `exitSlippageBps` | Non-negative. `0` allowed. See §11. |
| `dataStore` | `history.db` via `data.LoadKlines` |
| `dataFromMs` / `dataToMs` | Inclusive closed-bar open-time bounds used for the run |

Do not add presets, BNB, maker, funding, trail, or extra knobs.

**First vertical slice defaults (engine chapter, still in this snapshot):** `concurrentMode=ignore`. Both sizing modes remain legal.

---

## 4. Trigger socket

```
Trigger
  type: "star"          // V1 only value
  ref: StarRef          // Index, DecisionAt, Side
  knownAt: int64        // 15m close of the decision bar
  signalPrice: float64  // Star bar close (PricePath.Signal)
```

- `DecisionAt` = 15m **open** (`StarRef.DecisionAt` / `AnchorAt` = `ConfirmedAt`).
- `knownAt` = `data.BarCloseTimeMs(DecisionAt, "15m")`.
- Side `up` = long. Side `down` = short.
- A trigger is **not** an order and **not** a fill.
- V1 `type` is `star`. Later chapters may add other `type` values that still emit this shape (identity, side, knownAt, signalPrice). The fill engine consumes triggers, not Lens.

---

## 5. Geometry vs actual fill

Do not collapse these prices.

| Name | Definition | Used for |
|---|---|---|
| Signal price | Star 15m close | Audit / Microscope only. Never a fill. |
| Geometry entry | Next 15m **open** (`PricePath.Fill`) | `BuildStarStop` entry, planned R, TP levels, sizing denominator |
| Actual entry fill | Geometry entry after **entry** slippage | Ledger entry fill, MAE/MFE origin, cash PnL |
| Stop price | `BuildStarStop.StopPrice` when status `valid` | SL level (absolute). Not recomputed after entry. |
| Planned R | `\|geometryEntry − stopPrice\|` | 1R distance. TP = geometryEntry ± `targetR` × planned R (long +, short −) |
| Actual exit fill | SL, TP, or gap open after **exit** slippage | Ledger exit fill |

`BuildStarStop` already keys geometry on the next open, not the Star close. The engine must pass that same next open as `EntryPrice` / `EntryAt`.

Invalid stop (`no_structure`, `no_atr`, `no_entry`, `invalid_geometry`) → skip. No trade.

**Do not** use `forecast/structural_stop.go`.

---

## 6. Fill and exit policy

### 6.1 Entry

1. Trigger known at 15m close.
2. Require a successor 15m bar whose open = `data.NextBarOpen(DecisionAt, "15m")`.
3. If missing or non-finite open → **skip** `no_fill` (never use Star close).
4. `BuildPricePath` / equivalent successor rule supplies `Fill`, `FillOK`, ATR at Star.
5. `BuildStarStop` on prefix through the Star + that fill.
6. If stop not `valid` → skip (reason = stop status).
7. Size quantity (§6.6). If qty cannot be formed → skip `no_qty`.
8. Actual entry fill: apply **entry** slippage to geometry entry (§6.5). Charge taker fee on that fill.
9. Position is open at that 15m **open**. The **same bar** may then hit SL/TP (including gap through). The Star bar itself never hits.

### 6.2 Hold

Walk **closed 15m** successors from the entry bar inclusive, using `data.NextBarOpen("15m")` continuity.

- Hold until stop, selected TP, or no further honest bar.
- **Not** capped at 96 bars.
- Intermediate 1R/2R when `targetR` is higher: **ignore** (do not close, do not partial).
- `primary_gap` (next open ≠ expected) or series end: **do not invent an exit**. Trade stays `open_incomplete` (§7).

Engine may reuse `BuildPricePath` successor semantics but must not use `StarOutcomeWindow` as the hold.

### 6.3 Per-bar exit (one 15m bar, position already filled at or before this bar’s open)

Levels: `stopPrice`, `tpPrice` (selected R only).

**Gap through** (bar **open** already beyond a level, long: `open <= stop` or `open >= tp`; short inverted):

1. Reference price = that **open**.
2. If open is through **both** levels: treat as dual-touch on this bar (go to 1m). If 1m cannot decide → stop, reason `unavailable`, reference = **open** (gap), then exit slippage.
3. If open is through exactly one level: that level is the exit; reference = **open**; then exit slippage.

**No gap through; range test** (long: `low <= stop`, `high >= tp`; short inverted):

| Stop touched | TP touched | Action |
|---|---|---|
| no | no | Continue; update MAE/MFE |
| yes | no | Exit stop; reference = `stopPrice`; then exit slippage |
| no | yes | Exit TP; reference = `tpPrice`; then exit slippage |
| yes | yes | `ResolveMinuteTouch(minutes, bar.OpenTime, side, favorable=tpPrice, adverse=stopPrice)` |

1m result:

| State | Exit |
|---|---|
| `favorable` | TP; reference = `tpPrice` |
| `adverse` | stop; reference = `stopPrice` |
| `finer_missing`, `finer_gap`, `finer_dual`, `finer_inconsistent` | stop; reason `unavailable`; reference = `stopPrice` |

1m orders **which** level; it does not supply the fill price. Load 1m via `data.LoadKlines` for `[bar.OpenTime, next 15m open)`.

Do not map `UNORDERED_BAR` to an exit.

### 6.4 Commission

On **every** fill (entry and exit):

`feeCash = abs(qty) × fillPrice × takerRate`

`notional = abs(qty) × fillPrice`

Store `takerRate`, `notional`, `feeCash` on the fill. Rate is the snapshot value. No maker path in V1.

### 6.5 Slippage

Independent of commission.

**Proposed V1 (see §11):** slippage in **basis points of the reference price**, non-negative, always **worsens** the fill.

| Side | Entry | Exit (stop or TP or gap open) |
|---|---|---|
| Long | `fill = ref × (1 + entryBps/10000)` | `fill = ref × (1 − exitBps/10000)` |
| Short | `fill = ref × (1 − entryBps/10000)` | `fill = ref × (1 + exitBps/10000)` |

Order: **reference price → slippage → fee on slipped fill.**

Ledger stores `refPrice`, `slippageBps`, `fillPrice`.

### 6.6 Sizing

Planned risk cash per unit = planned R (price).

| Mode | Quantity |
|---|---|
| `fixedQty` | Snapshot `qty` |
| `riskFraction` | `qty = (equityAtEntry × riskFraction) / plannedR` |

`equityAtEntry` = `startingEquity` + **realized net cash of already closed trades** in this run. Open trades do not mark-to-market into sizing (see §11).

No exchange lot/step rounding in V1 (see §11). Qty must be finite and > 0.

If planned R is not positive → skip `invalid_geometry` (already covered by stop).

### 6.7 Concurrent

Process triggers in **strict** order: `DecisionAt` ascending, then `Index` ascending.

| Mode | If a position is already `open` or `open_incomplete` on this symbol |
|---|---|
| `ignore` | Skip new trigger `ignored_open` |
| `independent` | Open another trade; each has its own qty, stop, TP, fills |

`open_incomplete` still occupies `ignore` (do not start a new trade because data ended).

No pyramiding into one average. No max-N cap in V1 (see §11).

---

## 7. Skip versus trade

**Skip:** no position, no fills, no PnL. Stored on the **Signal** row.

| Code | When |
|---|---|
| `no_fill` | Next 15m open missing or not finite |
| `no_structure` / `no_atr` / `no_entry` / `invalid_geometry` | `BuildStarStop` status |
| `no_qty` | Sizing produced non-positive or non-finite qty |
| `ignored_open` | `concurrentMode=ignore` and a position is already open / open_incomplete |

Minimum skip audit: trigger ref, code, knownAt, and stop status fields if stop was attempted.

**Trade exists** once an **entry fill** is recorded.

| Trade status | Meaning |
|---|---|
| `open` | Entry fill; no exit yet; more bars remain in-run (engine-internal) |
| `closed` | Exit fill exists; terminal |
| `open_incomplete` | Entry fill; **no exit fill**; data ended or `primary_gap`. **Not** a closed trade. **Not** a skip. **Do not** invent a terminal price. |

Closed exit reasons:

| Code | Meaning |
|---|---|
| `stop` | Stop level (or gap through stop) |
| `target` | Selected TP (or gap through TP) |
| `unavailable` | Dual-touch unresolved on 1m; filled as stop policy |

PnL and realized R exist **only** on `closed` trades (from fills). `open_incomplete` has no realized PnL.

---

## 8. Ledger records

All ids are stable within a run. Cash is USDT. Qty is base asset, always stored positive; side is on the trade.

### 8.1 Run

Snapshot §3 plus `runId`. Members list is part of the snapshot.

### 8.2 Signal

| Field | Required |
|---|---|
| `signalId` | yes |
| `runId` | yes |
| `trigger` | yes (socket §4) |
| `skipCode` | if skipped |
| `tradeId` | if a trade was created |

One trigger → at most one trade in V1.

### 8.3 Trade

| Field | Required |
|---|---|
| `tradeId` | yes |
| `runId`, `signalId` | yes |
| `side` | `long` \| `short` |
| `qty` | yes |
| `status` | `closed` \| `open_incomplete` (persisted). `open` is in-flight only. |
| `geometryEntry`, `stopPrice`, `tpPrice`, `plannedR` | yes if entered |
| `targetR` | copy from snapshot |
| `entryFillId` | yes |
| `exitFillId` | if `closed` |
| `exitReason` | if `closed` |
| `incompleteReason` | `data_end` \| `primary_gap` if `open_incomplete` |
| `realizedPnl` | if `closed`: cash after **both** fill fees |
| `realizedR` | if `closed`: `realizedPnl / (qty × plannedR)` |
| `maePrice`, `mfePrice` | max adverse / favorable **price excursion from actual entry fill**, 15m High/Low, **while open through the exit bar (inclusive) if closed**, else through last honest bar |
| `maeAt`, `mfeAt` | 15m open of the bar that set the extreme |

Do not copy research post-exit MFE/MAE. Do not write realized PnL on `open_incomplete`.

Long favorable = high − entryFill; adverse = entryFill − low. Short inverted. First update includes the entry bar after the fill (open already used for fill; high/low of that bar still count).

### 8.4 Fill

| Field | Required |
|---|---|
| `fillId` | yes |
| `tradeId` | yes |
| `role` | `entry` \| `exit` |
| `time` | 15m **open** of the fill bar (entry or exit bar). 1m `HitOpen` is **not** the fill timestamp in V1 (ordering only). |
| `refPrice` | Pre-slippage reference |
| `slippageBps` | Applied bps |
| `price` | Actual fill |
| `qty` | yes |
| `notional` | `qty × price` |
| `takerRate` | snapshot |
| `feeCash` | yes |

V1 closed trades have exactly two fills (100% in, 100% out).

### 8.5 Derived projections (not stored as a second truth)

Equity curve, drawdown, win rate, profit factor, expectancy: fold **closed** trades in `DecisionAt` / fill-time order from `startingEquity`. Open incomplete trades are listed, not marked into equity.

Formulae belong in a later analytics chapter; they must read only these fields.

---

## 9. Determinism

- Trigger order: `DecisionAt`, then `Index`.
- Bars: closed 15m only; HTF Lens facts already baked into membership, not re-read at fill time.
- No forming bar. No look-ahead: stop uses prefix through Star; fills use successor opens ≥ next open after `DecisionAt`.
- Dual-touch: 1m policy §6.3 only.
- Fees and slippage: §6.4–6.5.
- Same snapshot bytes → same `runId` → same ledger.
- `history.db`: one reader; do not pool connections; do not autostart MCP on this file.

---

## 10. Out of V1

No design for these here:

Partial exits; maker; funding rows; exchange/BNB presets; trailing; live orders; `execution/` package; sim inside Frame / `routeTick` / WS; 96-bar hold; JS PnL; dashboard / equity UI / Microscope implementation; lot filters; walk-forward; optimization.

---

## 11. Existing reuse and package boundary

| Existing | Engine uses it for | Engine still owns |
|---|---|---|
| `starlens.EvaluateExprSource` | Produce frozen `[]StarRef` **before** the run | Must not call inside fill loop |
| `starlens.StarRef` | Trigger identity | Trade/fill ids |
| `market.BuildPricePath` | Signal, next-open fill, ATR at Star, successor OHLC continuity | Hold beyond 96; gap vs incomplete |
| `forecast.BuildStarStop` | Stop price / status | Skip mapping |
| `indicators.CanonicalATRSpec` | ATR(14) via path | — |
| `market.ResolveMinuteTouch` | Dual-touch order | Map states → exit; fill at SL/TP/open + slippage |
| `data.LoadKlines` | 15m path, 1m dual-touch | Bounds, no second store |
| `data.NextBarOpen` / `BarCloseTimeMs` | Clocks | — |

**Package (not created in this chapter):** a new research package that may import `forecast`, `market`, `forecast/starlens`, `data`. Must not live in `forecast/` if it imports `market`. Must not live in `decision/` or `execution/`. Must not be imported by live `Runtime`.

---

## 12. Operator decisions (accepted 2026-12-26)

| ID | Decision |
|---|---|
| Q1 | Slippage = non-negative **bps of reference price**, worsen-only (§6.5). `0` allowed. |
| Q2 | **No** quantity rounding. Reject non-finite or non-positive qty. Do not round on the execution path. |
| Q3 | `riskFraction` equity = `startingEquity` + realized **closed** net only. No MTM, no margin reserve. Overlapping `independent` trades may size from the same realized basis. This is not exchange margin. |
| Q4 | `independent` has **no** max-open cap. |
| Q5 | Fill `time` is the **15m bar open**. 1m `HitOpen` orders dual-touch only. |

---

## 13. Engine chapter

`BACKTESTER-V1-ENGINE` implements this contract in package `starbacktest`. No UI.
