# BACKTESTER-EXECUTION-FOUNDATION-AUDIT-1

Read-only map of existing Go facts for the first research trade simulator.

**Status:** audit (implemented as this document). Not a simulation engine. Not a UI. Not frozen until the operator accepts.

**No implementation of the engine is authorized in this chapter.**

---

## 1. Objective

Identify what can feed a deterministic research simulator that:

1. Consumes Lens-qualified Stars (`starlens.StarRef`).
2. Treats the Star as a **temporary V1 order trigger** (replaceable later).
3. Produces one authoritative **trade ledger**.

Charts, equity plots, and Microscope paint are later projections of that ledger.

---

## 2. Locked V1 product decisions

Do not reopen these as design questions in this audit.

| Topic | V1 |
|---|---|
| Signal | Lens-qualified Star. Star is the order trigger only. |
| Execution TF | **15m only**, even if Lens clauses use other TFs. |
| Knowledge | Star is known at the decision bar’s **15m close**. |
| Entry | **Next 15m open** after that decision bar. |
| Signal vs fill | Separate facts. Signal ≠ fill. |
| Stop | Existing Star stop: swing wick ± `forecast.StarStopBufferATR` (0.15) × ATR(14). |
| Target | One of 1R / 2R / 3R, **close 100%**. No partials. |
| Concurrent | `ignore` \| `independent`. First vertical slice: **ignore**. |
| Sizing | `fixedQty` \| `riskFraction` of equity at entry. |
| Commission | **Manual taker % only.** Per fill, notional × rate. Snapshot on the run. |
| Not in V1 | Exchange presets, BNB, maker, funding, resting TP-limit, trailing, scale-out, live orders. |
| Dual touch | 15m bar hits both SL and chosen TP → 1m `ResolveMinuteTouch`. If still both, missing, gapped, or inconsistent → **exit stop, reason `unavailable`**. |
| Gap through a level | Fill at the **gap open**, then apply slippage (separate from commission). |
| Slippage | Separate knobs (entry / exit). Not a fee. |
| Funding | Off. No funding rows. |

---

## 3. Import DAG and where a simulator may live

Live: `exchange → market → server / web`.

Research opinion: `forecast → decision → decisionresearch`.

`forecast` **must not** import `exchange`, `market`, or `decision` (`forecast/doc.go`).

`market` already imports `forecast` on research helpers. Tests already join `BuildPricePath` + `BuildStarStop` + `WalkStarOutcome`.

There is **no** `execution/` package (SOCKET-CLEAN-1). Falcon `/api/backtest` and `BacktestEngine` were deleted (PRE-STRATEGY-CLEAN-1). Do not revive them.

`decision.ApplyDecision` is forecast-evidence opinion. It is **not** an order or a fill.

**Placement (recommendation, not built):** a new research package that may import `forecast`, `market`, `forecast/starlens`, and `data`. It must not sit inside `market.Frame`, `Runtime.routeTick`, or the live WS path. Do not put it in `forecast/` if it needs `market.BuildPricePath`. Do not put it in `decision/`.

---

## 4. Clocks (do not collapse)

| Name | What it is | Owner |
|---|---|---|
| `AnchorAt` / `ConfirmedAt` | 15m **open** of the Star bar. `BuildPricePath` requires them equal. | `market.StarSnapshot` |
| `M15.CloseTime` | 15m **close** (`data.BarCloseTimeMs` = next open − 1). Knowledge time. | snapshot + `data` |
| Signal price | Star bar **close** | `PricePath.Signal` |
| Fill time | First successor 15m **open** | `PricePath.Bars[0].OpenTime`, `StarStop.EntryAt` |
| Fill price | That bar’s **open** | `PricePath.Fill` when `FillOK` |
| Stop search | Prefix through the Star only; bars after `DecisionAt` refused | `BuildStarStop` |
| Stop hit | A **successor** bar, never the Star bar | outcome + path |

Lens membership uses `StarRef{Index, DecisionAt, Side}` with `DecisionAt` = that 15m open.

V1 entry is valid only if `FillOK` and `EntryAt > DecisionAt`. Missing next open → skip signal, not a trade at the Star close.

---

## 5. Candle sources that can feed simulation

| Source | Use for V1 |
|---|---|
| `data.LoadKlines(symbol, interval, start, end, limit)` on `history.db` | Closed canonical 15m (and 1m for dual-touch). Same store live uses. One connection; do not pool, do not autostart MCP on this file. |
| `exchange.Kline` / cert loaders in `market/*_cert_test.go` | Proven join of Stars ↔ 15m series (BTCUSDT USD-M archive used for Star stop/outcome cert). |
| Live `market.Frame` | **Not** the research archive. Do not simulate by ticking the live Frame. |
| Browser series / LWC | Viewport only. Never compute fills in JS. |

`BuildPricePath` copies successor **Open/High/Low** (no Close on `PathBar`). Complete flags: `filled` (read budget met), `truncated` (series ended), `primary_gap` (calendar hole).

The outcome window length **96** is a **research observation budget**, not a V1 hold. A real trade holds until SL, chosen TP, or data end. Do not flatten winners at bar 96.

---

## 6. Reuse vs do not reuse

### Reuse as facts (do not fork the math)

| Piece | File | Simulator role |
|---|---|---|
| Next-open fill | `market/star_price_path.go` `BuildPricePath` | Entry time/price, signal, gap, ATR at Star, successor OHLC. |
| Star stop | `forecast/star_stop.go` `BuildStarStop` | SL price. Buffer **0.15 × ATR**, not “stop = 0.15 ATR from entry”. R = `\|entry − stop\|` in price. ATR period 14 (`indicators.CanonicalATRSpec`). Swing: `LatestCausalPriceSwing` k=2. Geometry uses **next open**, not Star close. |
| 1m order | `market/star_price_path.go` `ResolveMinuteTouch` | Only when 15m High/Low touch **both** SL and the chosen TP. States: `favorable`, `adverse`, `finer_missing`, `finer_gap`, `finer_dual`, `finer_inconsistent`. **Unused by `BuildPricePath` and by `WalkStarOutcome` today.** V1 must call it. Map non-unique 1m results → stop `unavailable`. |
| Lens membership | `starlens.EvaluateExprSource` → `[]StarRef` | Input socket. Population id / expression / provenance hash go on the run snapshot. Do not re-evaluate clauses inside the fill loop. |
| History read | `data.LoadKlines` | 15m path + 1m dual-touch. |

Invalid stop statuses (`no_structure`, `no_atr`, `no_entry`, `invalid_geometry`) → **no trade**. Record a skip. Do not emit PnL 0.

### Do not mistake for execution

| Piece | Why |
|---|---|
| `WalkStarOutcome` / `star_sl_outcome.json` | Path **observation**. `SURVIVED_WINDOW` is not a win. MFE/MAE continue after stop. `Hit1R`/`Hit2R`/`Hit3R` are **touches**, not 100% closes. `UNORDERED_BAR` means same 15m bar touched stop and some R; it does **not** pick SL vs TP and does **not** call 1m. Excursion uses High/Low only (Open dropped). |
| Lens Target / Outcome clauses (Chapter B1) | Filters on that archive. Not orders. |
| `r1DistancePercent` | Planned 1R / entry. Not capture, not fee. |
| Studies / Compare / Geometry / Fast–Steps | Membership and description. Not fills. |
| `forecast/structural_stop.go` | Other stop owner (RSX fractal / price k=2 research). Same 0.15 **buffer name**, different recipe. V1 uses **Star** stop only. |
| Forecast barriers / `TargetSpec` | Research barriers. Not execution SL/TP. |
| `decision.ApplyDecision` | Opinion, not a ticket. |
| Deleted Falcon backtester / any FE PnL | Forbidden revival. |
| Live Ingress / `routeTick` | Canonical live bars. Not a second sim pipeline. |

---

## 7. Dual-touch and gaps (certified vs V1)

**Today:** if a successor 15m bar’s range touches stop and an R level in the same bar, `WalkStarOutcome` sets `UNORDERED_BAR` and still records both stop and R times as that bar’s open. 1m is not consulted.

**V1 (operator):**

1. Detect both SL and **chosen TP** on that 15m bar (not “any R”).
2. Load contiguous **1m** bars covering that 15m open→next 15m open (`ResolveMinuteTouch`).
3. First exclusive 1m touch wins (`favorable` = TP, `adverse` = SL).
4. `finer_dual` / `finer_missing` / `finer_gap` / `finer_inconsistent` → close **stop**, reason `unavailable`.
5. Gap through SL or TP: 15m **open** is through the level → fill at that open (then slippage).

`ResolveMinuteTouch` already implements (2)–(4) for two absolute prices. The simulator must pass **TP price and stop price**, not the research “favorable excursion” vs “adverse excursion” unless those equal TP/SL.

---

## 8. Lens socket (unfinished Lens is not a blocker)

Evaluate already returns a pass list of `StarRef` plus population size. Saved children carry `Clauses` / `Expression`, parent id, and provenance digests.

V1 run input:

- Parent + expression (or saved child id).
- Frozen membership list (do not mutate).
- Definition / population identity on the ledger header.

The engine must not import Lens clause kinds. Fast/Steps, Compare, and studies stay out of the fill loop.

If Lens later changes membership, a new run is a new snapshot. Old ledgers stay.

---

## 9. What must be built (not present)

No trade ledger, no position FSM, no fee table, no slippage application, no concurrent-position policy, no equity curve from fills, no backtest HTTP, no UI.

Required for the first engine (later chapter):

1. **Spec snapshot** — sizing, concurrent mode, chosen R, taker %, slippage, data range, membership hash.
2. **Order trigger socket** — V1: Star qualifies. Later: other patterns.
3. **Fill loop on 15m Open/High/Low** — entry at next open; manage SL + one TP; 1m only on dual touch; gap-open fills.
4. **Ledger** — signal, entry fill, qty, stop, TP, each fill (qty, price, taker fee), exit reason, realized cash and R, MAE/MFE **while the position is open** (not the 96-bar research excursion after a research stop).
5. **Skips** — no fill, invalid stop, ignore-because-open, data end before exit (`incomplete`).
6. **Projections** — equity, drawdown, stats **only** from the ledger.

MAE/MFE on a trade stop at the **exit bar**, unlike `WalkStarOutcome`.

---

## 10. First vertical slice (after a V1 contract, not this chapter)

One saved Lens child → membership `StarRef`s → 15m (+1m as needed) from `history.db` → Go engine → ledger JSON + summary metrics. One symbol (BTCUSDT USD-M, same archive as Star certs) is enough.

UI and Microscope join after that ledger exists.

---

## 11. Corrections to the GPT draft (this chapter)

The incoming outline was truncated at “The simulation execution timeframe is” and mixed research types with fills. This file fills that gap and records:

1. Execution TF is **15m**.
2. `WalkStarOutcome` is not the simulator.
3. 0.15 is an **ATR buffer beyond the swing wick**, not stop distance = 0.15 ATR.
4. Outcome `R` is price distance entry→stop.
5. `ResolveMinuteTouch` exists and is **unwired** to the outcome archive.
6. `UNORDERED_BAR` ≠ V1 `unavailable` stop (V1 uses 1m, then pessimistic stop).
7. Outcome `HitNR` ≠ close 100% at NR.
8. Research 96-bar window is not the V1 hold.
9. `forecast` cannot own a package that imports `market`.
10. No presets / maker / funding in V1 (already locked in chat).
11. `structural_stop` is a different owner.
12. No commission code exists; V1 is one manual taker rate on every fill.

---

## 12. Next authorized chapter (not started)

`BACKTESTER-V1-CONTRACT` — freeze the spec/ledger types and fill policy in one document, still without a dashboard.

Then `BACKTESTER-V1-ENGINE` — one complete trade from one real Star, tests on dual-touch, gap, skip, and fee snapshot.
