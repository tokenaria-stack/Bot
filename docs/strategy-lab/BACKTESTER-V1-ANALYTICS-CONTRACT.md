# BACKTESTER-V1-ANALYTICS-CONTRACT

Specification only. No Go projection, no UI, no Microscope.

**Status:** operator accepted / frozen 2026-12-26. Q1 leave execution `fixedQty` unchanged. Q2 signed average loss. Implementation: `BACKTESTER-V1-ANALYTICS-1`.

**Depends on:** `docs/strategy-lab/BACKTESTER-V1-CONTRACT.md` (execution + ledger). That contract is **frozen**. This chapter does not amend it.

**Execution:** `starbacktest` engine is implemented and validation-tested. Do not change fill, stop, fee, sizing, or ledger write behavior here.

---

## 1. Scope

Freeze V1 analytics as a **deterministic Go projection** of one completed `starbacktest.Ledger`.

It aggregates closed trades, lists incomplete trades, and builds equity and drawdown series. It does not execute.

---

## 2. SSOT and boundaries

| Layer | Owns |
|---|---|
| `starbacktest` engine | Triggers, fills, fees, `realizedPnl`, `realizedR`, trade status |
| Analytics (this contract) | Counts, ratios, equity/drawdown series, return % **from those fields** |
| Future UI | Paint prepared analytics JSON only |

Analytics **must not:** re-run entry/exit/stop/TP; recompute commission or slippage; Evaluate Lens; invent exits; treat `open_incomplete` as closed; keep a second PnL history; compute in JavaScript.

Use ledger `realizedPnl` and `realizedR` as stored. Do not re-derive them from prices in the analytics package (reconciliation tests may independently check the engine’s stored values against fills; that is engine law, not a second live path).

Implementation chapter chooses a function that **imports ledger types**. No new execution package. No rename of `starbacktest` APIs in this chapter.

---

## 3. Input

| Field | Rule |
|---|---|
| Ledger | Immutable `RunID`, `Spec`, `Trades`, `Fills` (signals optional; skips are not trades) |
| `startingEquity` | **Required, finite, > 0** on the **analytics** input |

Source of starting equity:

1. If `Spec.StartingEquity` is finite and `> 0`, use it.
2. Else analytics **refuses** with explicit `missing_starting_equity`. Never use 0. Never invent 10_000.

Execution still allows `fixedQty` runs with empty starting equity (`BACKTESTER-V1-CONTRACT` §3). **Do not change that engine validate.** Callers who want analytics on a `fixedQty` run must supply positive `startingEquity` on the spec (or a later execution-spec amendment — §13 Q1).

Fills are addressed by `fillId`. Analytics looks up `Trade.ExitFillID` / `EntryFillID` in `Ledger.Fills`. It does not guess times from `maeAt` / `mfeAt` / `DecisionAt`.

---

## 4. Classification and order

### 4.1 Sets

| Set | Predicate | Realized performance |
|---|---|---|
| Closed | `status == closed` | Yes |
| Incomplete | `status == open_incomplete` | No (list only) |
| Other | anything else | **Invalid ledger** — refuse |

Skipped signals (`skipCode`, no trade) are not incomplete trades.

### 4.2 Closed-trade validity (refuse, do not repair)

A closed trade is invalid if any of:

- `exitFillId` empty, or fill missing, or fill `tradeId` mismatch, or `role != exit`
- `entryFillId` empty / missing / mismatch / `role != entry`
- Not exactly those two fills for that `tradeId` (V1 is 100% in, 100% out)
- `realizedPnl` or `realizedR` not finite
- `qty` or `plannedR` not finite and `> 0`

An incomplete trade is invalid if it has an exit fill, non-zero stored realized PnL/R, or missing entry fill.

### 4.3 Order (equity walk)

Closed trades only, stable:

1. Exit fill `time` ascending (15m open, execution contract §8.4).
2. `tradeId` **as stored string**, ascending (Go string `<`).

Engine ids are `T` + decimal (`T1`…`T10`). Same-millisecond ties therefore use **lexical** `tradeId` (`T10` before `T2`). That is V1. Do not renumber the engine.

Do not sort by `DecisionAt`. Trigger order is execution; **cash time is exit fill time**.

Incomplete trades: separate list, any stable order (`tradeId` ascending). They **do not** enter the equity walk.

---

## 5. Aggregate statistics

Cash is USDT. All PnL below is **net** `Trade.realizedPnl` (fees already inside).

### 5.1 Win / loss / breakeven

| Class | Test |
|---|---|
| Win | `realizedPnl > 0` |
| Loss | `realizedPnl < 0` |
| Breakeven | `realizedPnl == 0` |

### 5.2 Counts (must reconcil)

`closed = wins + losses + breakeven`

Also report `incomplete` count (not in `closed`).

### 5.3 Formulas

Let `C` be the ordered closed set. `n = |C|`.

| Metric | Formula | Unavailable when |
|---|---|---|
| Net realized PnL | `sum(t.realizedPnl for t in C)` | never (0 if n=0) |
| Win rate | `wins / n` | `n == 0` |
| Gross profit | `sum(pnl where pnl > 0)` | never (0 if none) |
| Gross loss | `sum(-pnl where pnl < 0)` (≥ 0) | never (0 if none) |
| Profit factor | `grossProfit / grossLoss` | `grossLoss == 0` |
| Average win | mean pnl of wins | `wins == 0` |
| Average loss | mean pnl of losses (**signed, ≤ 0**) | `losses == 0` |
| Average trade | `netPnl / n` | `n == 0` |
| Expectancy | same as average trade | `n == 0` |
| Average realized R | mean of stored `realizedR` | `n == 0` |

**Unavailable** is a tagged empty optional (JSON omit + `unavailable` reason string, or equivalent). **Not** `Inf`, **not** `NaN`, **not** a fake `0` for ratios.

Gross profit/loss **are** 0 when the subset is empty (sums). Ratios and means of empty sets are unavailable.

Expectancy and average trade are the same number in V1; keep both names, one formula.

Do not use `HitNR`, planned R, or target R as “average R”.

---

## 6. Equity curve

Index `0` is the start, **not** a trade:

| Field | `equity[0]` | `equity[i]` for i≥1 |
|---|---|---|
| `time` | `Spec.DataFromMs` if `> 0`, else `0` (not a fill) | exit fill `time` |
| `tradeId` | empty | closed trade id |
| `exitFillId` | empty | that trade’s exit fill |
| `pnl` | `0` | that trade’s `realizedPnl` |
| `equity` | `startingEquity` | `equity[i-1] + pnl` |

`equity[i] = equity[i-1] + C[i-1].realizedPnl` for i = 1…n.

- Equity moves **only** on a close.
- Same `time`: still one point per trade, ordered by `tradeId`.
- Never subtract `feeCash` again.
- No MTM of incomplete/open.

Ending equity = `equity[n]`. If n=0, ending = starting.

---

## 7. Drawdown

Aligned with the equity series (same length, same indices).

```
peak[0] = equity[0]
peak[i] = max(peak[i-1], equity[i])
drawdownCash[i] = peak[i] - equity[i]          // ≥ 0
drawdownFraction[i] = drawdownCash[i] / peak[i]  // if peak[i] > 0
```

If `peak[i] <= 0`: `drawdownFraction[i]` **unavailable** (input starting equity is already `> 0`, so this is defensive).

**Maximum drawdown:** max `drawdownCash[i]` over i (first index on ties).

Report:

- `maxDrawdownCash`
- `maxDrawdownFraction` at that same index (unavailable if that peak ≤ 0)
- `troughTime`, `troughTradeId`, `troughExitFillId` from `equity[i*]`
- `peakTime`, `peakTradeId`, `peakExitFillId` from the latest index `j ≤ i*` where `equity[j] == peak[i*]` (the peak that defined that trough)

`equity[0]` may be the peak (empty ids, time as in §6).

No MAE/MFE, no intratrade, no MTM.

---

## 8. Return

`totalReturnPercent = (endingEquity - startingEquity) / startingEquity * 100`

If analytics starting equity is missing or `≤ 0`: input invalid (`missing_starting_equity`), no report.

Equals `netPnl / startingEquity * 100` when the walk is honest (§10.6).

---

## 9. Unavailable vs invalid

| Kind | Meaning | Output |
|---|---|---|
| Invalid input / ledger | Missing equity, broken fill refs, unknown status | **No** stats body; explicit reason (see below) |
| Unavailable metric | Formula denominator empty / zero | Report others; that field tagged unavailable |

Reasons (small set, not a framework):

| Code | When |
|---|---|
| `missing_starting_equity` | Analytics start not finite `> 0` |
| `invalid_closed_trade` | §4.2 closed |
| `invalid_incomplete_trade` | §4.2 incomplete |
| `unknown_trade_status` | not closed / open_incomplete |
| `inconsistent_fills` | fill/trade identity mismatch |

---

## 10. Reconciliation invariants

The implementation must satisfy these; tests use a **hand-built ledger** (no second engine):

1. Closed count = number of closed records included.
2. `wins + losses + breakeven = closed`.
3. Gross profit / gross loss = sums of the classified signed pnls (loss as abs).
4. Expectancy = `netPnl / n` when `n > 0`.
5. Each `equity[i].pnl` (i≥1) = exactly that trade’s `realizedPnl`.
6. `equity[n] = startingEquity + netPnl`.
7. Each i≥1 point names `tradeId` and `exitFillId` that exist on the ledger.
8. `drawdownCash` recomputes from `equity` and `peak` only.
9. Incomplete trades: zero contribution to netPnl, counts of wins/losses/BE, equity steps, return.
10. Sum of fill `feeCash` is **not** subtracted from `realizedPnl` again.

---

## 11. Out of V1

No histograms, Sharpe/Sortino, monthly/yearly tables, optimization, walk-forward, risk-of-ruin, sizing advice, MTM equity/drawdown, intratrade drawdown, MAE/MFE-as-risk, UI, Microscope, JS math.

Do not add statistics beyond §5–§8 (net pnl, return %, counts, win rate, gross profit/loss, profit factor, averages, expectancy, average R, equity, drawdown).

---

## 12. GPT outline — tightened here

- **Equity clock is exit fill time**, not trigger `DecisionAt` (execution §8.5 was informal; this is the analytics law).
- **Average loss is signed** (mean of negative pnls). Display abs later in UI if wanted.
- **`tradeId` tie-break is lexical**, matching stored ids; not a new integer key.
- **Closed-set validity** is fail-closed (missing exit fill ≠ drop the trade).
- **Skips ≠ incomplete.**
- **Profit factor** undefined when gross loss is 0, including all-wins.
- **Gross sums may be 0**; **means/ratios** of empty sets may not.

---

## 13. Operator decisions

**Q1 — Execution spec `startingEquity` on `fixedQty`.** Analytics requires it; the engine does not. Leave engine as-is. Optional later amendment: require positive `startingEquity` on every run so spec always feeds analytics. Not this chapter.

**Q2 — Average loss sign.** Operator accepted: **signed mean of losers**. Positive-magnitude display is future UI only.

No other gaps that block a Go projection.

---

## 14. Implementation

`BACKTESTER-V1-ANALYTICS-1`: `starbacktest.Project` — Go projection + hand-built ledger tests. Execution engine unchanged.
