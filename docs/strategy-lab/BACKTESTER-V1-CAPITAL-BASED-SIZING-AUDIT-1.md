# BACKTESTER-V1-CAPITAL-BASED-SIZING-AUDIT-1

Read-only audit. No engine, UI, or contract rewrite in this chapter.

**Status:** investigation only. Frozen `starbacktest.Run` / `Project` / `Inspect` are not reopened here.

**Operator product decisions already settled (this chat, not yet a freeze):**

- User-facing sizing is capital-based. The operator does **not** want to enter coin or contract quantity.
- Drop Fixed Quantity from the **product** model. Do not keep it as a third user-facing mode.
- Two intended methods: **Capital Allocation** (controls position notional) and **Risk Per Trade** (controls planned loss at the stop).
- Leverage / margin / liquidation: later chapter. Do not pretend they exist.
- No Trade Preview UI in this design.

---

## 1. Executive findings

| ID | Label | Finding |
|---|---|---|
| F1 | VERIFIED | Pin #18 first-trade cash loss **-$1,494.22** is **not** a PnL bug. It is `qty = 1` BTC × (`40,450.29 − 41,944.51`) with **zero fees**. Notional ≈ **$41,944.51**, not $10,000. |
| F2 | VERIFIED | UI `qty` / `risk` map to engine `fixedQty` / `riskFraction`. Default next-run is `fixedQty` + `qty: 1` + `startingEquity: 10000`. Starting capital does **not** size the position in `fixedQty`. |
| F3 | VERIFIED | `riskFraction` is ignored when `sizingMode === fixedQty`. The Settings field can look “set” (screenshot `0.05`) while the engine uses coin quantity. |
| F4 | VERIFIED | There is **no** notional, margin, or capital cap on the execution path. Oversize vs starting equity is contracted V1 behavior (`BACKTESTER-V1-CONTRACT` Q3), not an accidental formula error. |
| F5 | VERIFIED | Adapter **always** requires `startingEquity` for analytics. Engine `Run` copies `StartingEquity` into Spec **only** for `riskFraction`. `fixedQty` still executes with empty engine start; `Project` sees a stamped copy. |
| F6 | VERIFIED | Fees: `feeCash = qty × fillPrice × takerRate` on **each** fill. Net PnL subtracts entry + exit fees. UI default `takerRate` is **`0.0004`** (0.04%), not 0.05%. Screenshot Pin #18 used **Taker 0**. |
| F7 | VERIFIED | Selecting a pin / stored run does **not** overwrite next-run `localStorage` settings. Next-run draft is a separate object. Historical Pin #18 results are immutable for that `runId`. |
| F8 | VERIFIED | V1 does **not** model leverage, initial margin, maintenance margin, or liquidation. `market: usd-m` is a routing label. Fill notional is `qty × price` in quote (USDT). |
| F9 | PROPOSED | Replace user-facing coin qty with Capital Allocation (default 100% of current closed equity) and Risk Per Trade. Keep ledger `Qty` as an **internal** fill field. Version the Spec / POST; do not mutate old run hashes. |
| F10 | UNRESOLVED | Overlap + equity: compounding vs start-locked allocation; cap vs skip when risk-implied notional exceeds available cash; `%` vs `$` unit controls. See §10. |

The earlier GPT diagnosis of Pin #18 (1 BTC, not $10k) is **correct**. Corrections vs that write-up are in §1.1.

### 1.1 Corrections vs the prior GPT note

| Prior claim | This audit |
|---|---|
| Keep Fixed Quantity as a third user mode | **Rejected by operator.** Engine may still store `Qty`; the UI must not ask for coins. |
| Add Trade Preview | **Deferred.** Operator said not yet. |
| Add Leverage now | **Deferred.** Do not ship a non-functional leverage knob. |
| “Defect: no capital cap” | **Limitation of frozen V1**, documented (Q3). Treating it as a silent engine bug would rewrite frozen pins. Cap is a **new** product rule. |
| Stop distance ≈ 3.56% of entry | **VERIFIED:** `(41944.51 − 40450.29) / 41944.51 = 3.5623%`. The operator’s 3.69% and implied “order size $40,487” used a different percent on the same dollar loss; the journal prices imply notional **$41,944.51**. |
| Commission example 0.05% | Contract **example** is `0.0005`. Live UI **default** is `0.0004`. Labels say “Taker”, not “0.05%”. |
| `qty` only in the strip | **VERIFIED:** qty input is always on the strip even in `risk` mode. Risk fraction lives in the Settings sheet. Easy to set risk 5% while still posting `fixedQty`. |

---

## 2. Verified frontend settings and request payload

**Files:** `web/ui/backtester.js`. Tests: `web/backtester_test.js` (`buildPostBody`).

### 2.1 Control names (actual, not assumed)

| UI label | `data-bt` / cfg key | POST JSON | Engine |
|---|---|---|---|
| `qty` / `risk` | `sizingMode` | `sizingMode` | `fixedQty` \| `riskFraction` |
| number next to selector | `qty` | `qty` | `Spec.Qty` |
| unlabeled number (~10000) | `startingEquity` | `startingEquity` | analytics always; engine only if risk |
| Settings “Risk fraction” | `riskFraction` | `riskFraction` | used only if `riskFraction` mode |
| Settings “Taker” | `takerRate` | `takerRate` | fraction of **notional per fill** |
| Entry/Exit slip bps | `entrySlippageBps` / `exitSlippageBps` | same | worsen-only bps |
| Concurrency | `concurrentMode` | `concurrentMode` | `ignore` \| `independent` |

Default `defaultCfg()` (`backtester.js`):

- `sizingMode: 'fixedQty'`, `qty: 1`, `riskFraction: 0.01`, `startingEquity: 10000`
- `concurrentMode: 'ignore'`
- `takerRate: 0.0004`, slippage `0`

Screenshot Pin #18 strip: `qty`, `qty=1`, start `10000`, Settings `risk fraction 0,05`, `Taker 0`, `Concurrency independent`. That combination is legal and matches F1–F3.

Tooltips (same file `TIPS`):

- sizing: “fixedQty uses quantity. riskFraction sizes from risk.”
- qty: “Contracts or coins for the next run.”
- startEq: “Starting account equity **for analytics**.”
- risk: “Risk fraction when sizing mode is risk.”

**VERIFIED UX defect (presentation, not engine):** starting equity is described as analytics-only, while in `riskFraction` it **does** size trades. Coin language is first-class on the strip.

### 2.2 Persistence

- Key `backtester-next-run-v1` = `{ v: 1, cfg }` via `saveNextRunCfg` / `loadNextRunCfg`.
- Sheet open: `backtester-settings-open-v1`.
- `readCfgFromForm` runs on Run, Settings toggle, and input change; it writes `state.cfg` then localStorage.
- Selecting a chip (`selectRun`) loads Pack JSON only. It does **not** assign `pack.spec` into `state.cfg`.

**VERIFIED:** changing selected runs does not clobber next-run settings. Draft vs frozen is `isDraftModified()` vs `lastRunFingerprint` after last successful POST.

### 2.3 POST body

`buildPostBody` always sends both `qty` and `riskFraction` plus `sizingMode` and `startingEquity`. The unused field is still posted; the engine ignores it by mode.

---

## 3. Verified API-to-Spec mapping

**Files:** `server/backtest/pipeline.go` (`Request`, `validateBacktestRequest`, `executionSpec`, `Execute`).

| Request | Validation | `executionSpec` |
|---|---|---|
| `sizingMode` | must be `fixedQty` or `riskFraction` | copied |
| `qty` | finite `> 0` **if** `fixedQty` | copied always |
| `riskFraction` | finite `> 0` **if** `riskFraction` | copied always |
| `startingEquity` | **always** finite `> 0` (`missing_starting_equity`) | copied onto engine Spec **only** when mode is `riskFraction` |
| costs | non-negative finite | copied |
| `concurrentMode` | `ignore` \| `independent` | copied |

`Execute` then:

1. `Run(engineSpec, …)` — frozen engine.
2. Clone ledger.
3. Stamp `analyticsLed.Spec.StartingEquity = req.StartingEquity` even for `fixedQty`.
4. `Project(analyticsLed)`.
5. Session commit. Pin #18 bytes stay that snapshot.

Frontend and backend **agree** on mode names. They **disagree** with the operator’s mental model of “$10,000 = position size”.

Adapter tests of note: `server/backtest/pipeline_test.go` uses `SizingFixedQty`, `Qty: 1`, `StartingEquity: 10_000` as a typical POST.

---

## 4. Actual Go sizing formulas

**Files:** `starbacktest/spec.go`, `starbacktest/engine.go`. Frozen contract: `docs/strategy-lab/BACKTESTER-V1-CONTRACT.md` §6.6 and Q2–Q4.

### 4.1 Validation (`Spec.validate`)

- `fixedQty`: `Qty` finite `> 0`. `StartingEquity` **not** required on the engine Spec.
- `riskFraction`: `RiskFraction` and `StartingEquity` finite `> 0`. `Qty` unused.
- NaN / Inf / ≤ 0 rejected. Other modes rejected (`starbacktest: sizing`).

### 4.2 Quantity at entry (`Run`)

```
qty = Spec.Qty                          // fixedQty
qty = equityAtEntry * RiskFraction / plannedR   // riskFraction
```

If `qty` is not finite and `> 0` → skip `no_qty` (no fills).

**No rounding** (contract Q2). No lot/step filter (Out of V1).

### 4.3 `plannedR` (stop distance in **price**, not percent)

From geometry fill (`path.Fill` / `GeometryEntry`) to stop:

- Long: `plannedR = geometry − stop`
- Short: `plannedR = stop − geometry`

Must be finite `> 0` or skip `invalid_geometry`.

**VERIFIED:** sizing uses **geometry** distance, not slipped fill vs stop. With 0 bps (Pin #18), geometry = journal entry `41,944.51`. With nonzero entry slippage, risk qty still uses unslipped `plannedR`; cash risk at the slipped fill is slightly different.

Fees and slippage do **not** enter the qty formula.

### 4.4 Equity at entry (`riskFraction` only)

```
equityAtEntry = StartingEquity + realizedBefore(closed trades with exitTime <= this entryTime)
```

`realizedBefore` (`engine.go`): closed net `RealizedPnl` only. Open / `open_incomplete` do **not** mark-to-market. Test: `TestRun_RiskFractionUsesClosedEquityOnly`.

Contract Q3: overlapping `independent` trades may size from the **same** realized basis. No margin reserve.

### 4.5 Fills, notional, PnL

```
fillPrice = slip(side, role, ref, bps)     // worsen-only
notional  = qty * fillPrice
feeCash   = notional * takerRate
gross move (long) = (exitPrice − entryPrice) * qty
net PnL   = gross move − entry.feeCash − exit.feeCash
realizedR = net PnL / (qty * plannedR)
```

Tests: `starbacktest/engine_test.go` (fee on both fills; net PnL).

**VERIFIED:** position notional can exceed starting equity. Concurrent `independent` can stack notionals with no check.

### 4.6 Analytics equity (`Project`)

Starts at stamped `StartingEquity`. Folds **closed** net PnL in exit-time order. Return % in the Pack is that series vs start (`packReturnSeries`). Screenshot `RETURN +285.23%` is `28523.33 / 10000`, consistent with oversized 1-BTC compounding, not with 100% of $10k per trade.

Journal PnL is ledger `RealizedPnl`; JS does not recompute it.

---

## 5. Numerical examples

Shared inputs (Pin #18 first trade, 0 slippage):

- Start capital `S = 10_000`
- Entry `E = 41_944.51`
- Stop `L = 40_450.29`
- `plannedR = E − L = 1_494.22`
- Stop distance / entry = `1_494.22 / 41_944.51 ≈ 3.5623%`
- Fees = 0 in these rows (match the screenshot). With fees, subtract `2 × notional × takerRate` from net if the stop fill equals `L`.

### 5.1 Theoretical — Capital Allocation (PROPOSED; **not** in current engine)

| | Allocation 100% | Allocation 50% |
|---|---|---|
| Position notional | `10_000` | `5_000` |
| Internal qty | `10_000 / 41_944.51 ≈ 0.238410` BTC | `≈ 0.119205` BTC |
| Planned loss at stop (gross) | `0.238410 × 1_494.22 ≈ 356.23` | `≈ 178.12` |
| Loss as % of account | `3.562%` | `1.781%` |
| Notional / equity | 100% | 50% |

This is what the operator expected from “start $10,000, use the account”.

### 5.2 Theoretical — Risk Per Trade (PROPOSED product = existing `riskFraction` math)

| | 2% of equity | Fixed $200 risk |
|---|---|---|
| Risk budget | `200` | `200` |
| Internal qty | `200 / 1_494.22 ≈ 0.133849` BTC | same |
| Position notional | `≈ 5_614.23` | same |
| Planned loss at stop (gross) | `200` | `200` |
| Loss as % of account | 2% | 2% |
| Notional / equity | `≈ 56.14%` | same |

**VERIFIED current engine** already implements the **percentage** form: `qty = equity × 0.02 / plannedR`. It does **not** have a separate “fixed $ risk” mode; `$200` would be expressed today as `riskFraction = 200 / equityAtEntry` only if the client computed that fraction each run (it does not).

For screenshot `riskFraction = 0.05` **if the mode had been `risk`**:

- qty `= 10_000 × 0.05 / 1_494.22 ≈ 0.334623` BTC
- notional `≈ 14_035.57`
- planned stop loss `$500` (5% of equity)
- notional **>** $10k (56% extra). This is why Risk ≠ Allocation. A later cap is a product choice (§10).

### 5.3 Actual Pin #18 first trade (VERIFIED current engine)

| | `fixedQty`, `qty = 1` |
|---|---|
| Position notional | `41_944.51` |
| Qty | `1` |
| Planned / realized stop loss (0 fees) | `1_494.22` |
| Loss as % of $10k start | `14.94%` |
| Notional / equity | `419.4%` |

Journal `PNL -1494.22` and `PNL (R) -1.00` match `1 × 1_494.22` and `−1 R`.

Operator inverse check: `$1,494.22 / 3.69% ≈ $40,494` — same class of error (reading a ~4× oversized coin position as if $10k had been the notional). The precise notional from journal prices is **$41,944.51**.

---

## 6. Distinctions (keep these names)

| Term | V1 meaning | User-facing future |
|---|---|---|
| Starting capital | Analytics start; also risk-mode sizing base | **Starting Capital** |
| Position notional | `qty × fill price` on each fill | Derived; not a coin input |
| Quantity | Base asset on the ledger | **Internal only** |
| Planned risk | `qty × plannedR` (price distance × size) | Risk Per Trade target |
| Realized net PnL | Gross price move minus **both** fees | Keep; optionally show fees later (not this chapter) |
| Margin / leverage | **Not modeled** | Later chapter |
| Return % | Closed equity vs start | Unchanged formula once sizing is honest |

Do not label `takerRate` as “commission %” without converting: UI value `0.0004` = 0.04% per fill, **two** fills per round trip ≈ 0.08% of notional.

---

## 7. Limitations and potential defects

Labeled honestly.

| Item | Label | Notes |
|---|---|---|
| Coin default `qty=1` on BTCUSDT | VERIFIED product mismatch | First-run surprise; Pin #18. |
| Risk field visible while mode is qty | VERIFIED UX | Screenshot 0.05 unused. |
| No notional ≤ equity | VERIFIED V1 law (Q3) | New cap = spec amendment. |
| `independent` stacks risk on one equity | VERIFIED Q3 / Q4 | No max-open, no margin. |
| `ignore` default vs screenshot `independent` | VERIFIED | Persistence; not a calc bug. |
| Journal has no Qty / notional column | VERIFIED | Hard to see “1 BTC”. |
| startEq tooltip “analytics only” | VERIFIED copy error | False for risk mode. |
| Taker as raw fraction, default 0.0004 | VERIFIED | Easy to type `0.05` meaning 5% and destroy the book, or type `0` and think “no setting”. |
| Slippage vs sizing `plannedR` | VERIFIED | Tiny when bps = 0; document if bps > 0. |
| PnL formula vs journal | VERIFIED correct | Not a defect. |
| Leverage implicit in usd-m | VERIFIED none | Do not add a fake control. |

**Confirmed defect class:** communication and default sizing mode — not ledger arithmetic for Pin #18.

---

## 8. Tests and frozen-contract dependencies

Do not reopen these except a real defect. Capital-based sizing is a **later versioned** chapter.

| Artifact | Role |
|---|---|
| `docs/strategy-lab/BACKTESTER-V1-CONTRACT.md` §6.6, Q2–Q4 | Frozen `fixedQty` / `riskFraction` formulas |
| `docs/strategy-lab/BACKTESTER-V1-ANALYTICS-CONTRACT.md` Q1 | Engine may omit start on `fixedQty`; analytics needs stamp |
| `docs/strategy-lab/BACKTESTER-V1-UI-FOUNDATION-SPEC.md` | POST always sends start; engine copy rules |
| `starbacktest/engine.go` `Run` | Frozen execution |
| `TestRun_RiskFractionUsesClosedEquityOnly` | Closed-equity-only risk qty |
| `TestRun_IndependentKeepsOverlappingTrades` | Independent keeps `Qty` as snapshot (fixed) |
| `engine_test.go` fee/PnL | Dual-fill fees |
| `web/backtester_test.js` POST body | `fixedQty` + `qty: 1` + start 10000 |

**Saved / pinned runs:** identity is hash of Spec + members. Changing sizing semantics without a new field set would either collide or silently disagree with old UI. Keep old `sizingMode` values readable. New runs use new modes (or a new spec version). Journal rows already store `Qty`; old Pin #18 stays 1 BTC.

---

## 9. Recommended future capital-based sizing model (PROPOSED)

User-facing (one method at a time):

**ACCOUNT**

- Starting Capital (USDT, finite `> 0`). Required for execution **and** analytics (end analytics Q1 split).

**POSITION SIZING** (exclusive)

1. **Capital Allocation** — `%` of *sizing equity* **or** fixed USDT notional.  
   `qty = notional / entryRefPrice` (geometry/ref; document slippage separately).  
   100% of $10,000 → notional $10,000 → qty ≈ 0.2384 BTC on this example.

2. **Risk Per Trade** — `%` of sizing equity **or** fixed USDT risk.  
   `qty = riskBudget / plannedR` (same denominator as today’s engine).  
   2% of $10,000 → $200 → qty ≈ 0.1338 BTC here.

No Fixed Quantity control. No leverage. No Trade Preview.

**Costs (keep, relabel):**

- Commission: show as **percent per fill** in the UI; POST still a fraction (`0.05%` → `0.0005`).
- Entry / exit slippage bps unchanged.

**Concurrency:** keep `ignore` / `independent` until a later chapter. Do not imply margin.

**Internal engine:** still emit positive `Qty` and the same fill/PnL path. New modes are **how qty is chosen**, not a second ledger.

### 9.1 Behavior when equity changes after closed trades (PROPOSED default)

Use the same `equityAtEntry = start + closed net` as today’s risk mode (**compounding**). Allocation 100% on a $12,000 book → $12,000 notional. Alternative (always size off original $10,000) is §10.

### 9.2 Multiple open positions (PROPOSED until operator picks)

- `ignore`: at most one open; sizing equity is unambiguous.
- `independent`: **UNRESOLVED** — today both size off the same closed equity (can double allocation). Recommend: either keep documenting that research behavior, or subtract **reserved notional** of still-open trades from available allocation. Do not invent margin liquidation.

### 9.3 Allocation would exceed available capital (PROPOSED)

If we define available = sizing equity minus reserved open notional:

- Cap qty so notional ≤ available, **or** skip `no_qty`.
- Prefer **explicit cap + honest smaller size** only after operator approval. Silent cap without UI is how the current qty/risk confusion started.

Until leverage exists, **available should not exceed equity** (1×). Risk mode that wants $14k notional on a $10k book must hit this rule or be skipped.

### 9.4 Risk sizing vs allocation limit (PROPOSED)

If Risk Per Trade implies notional > allocation cap (default cap = 100% of available equity):

- **UNRESOLVED:** cap and show reduced actual risk, vs skip. Auditor preference: **skip or fail-closed** until the UI can show actual risk; silent cap hides that 2% risk became 1.4%. Operator previously preferred cap-with-display; that display is Trade Preview-adjacent and was deferred — so **skip is safer for the first implementation**.

---

## 10. Explicit unresolved product decisions

| ID | Question | Notes |
|---|---|---|
| D1 | Allocation / risk unit: `%` only, `$` only, or toggle | Operator asked for both. Default should be **%**. |
| D2 | Sizing equity: compounding closed PnL vs locked start | Engine already compounds for risk. |
| D3 | Oversize risk notional: cap vs skip | Preview deferred → skip is safer; operator leaned cap+display. |
| D4 | `independent` reserved capital | Q3 currently shares one equity. Changing this changes research results vs V1. |
| D5 | Default concurrent mode | Engine/UI default `ignore`; operator screenshot `independent`. |
| D6 | Commission UI: percent vs fraction; default 0.05% vs current 0.0004 | Relabel without changing old pins. |
| D7 | Engine: new `sizingMode` strings vs compute qty in adapter and still send `fixedQty` | Adapter-computed `fixedQty` would **reuse** frozen `Run` but make Pack Spec lie about how size was chosen. Prefer **honest new modes** + versioned Spec so pins remain auditable. |
| D8 | Journal: show notional and/or qty | Helps audit; not required to fix sizing. |
| D9 | localStorage `v: 1` migration | Old `{ sizingMode: 'fixedQty', qty: 1 }` must not remain the silent default after ship. |

Do not implement until D1, D3, D7 are answered. D2/D4/D5 can default as documented if the operator accepts them.

---

## 11. Minimal implementation sequence (later chapter)

Not authorized now.

1. **Spec amendment** (new doc, do not silently edit frozen V1 contract body): new sizing modes, field names (`allocationPct` / `allocationCash` / `riskPct` / `riskCash`), validation, skip codes, hash impact.
2. Operator answers D1, D3, D7 (and optionally D2, D4, D5, D6).
3. `starbacktest` sizing branch + tests (keep `fixedQty` **readable** for old ledgers; new POSTs do not offer it).
4. Adapter `Request` + `executionSpec` + fail-closed validation. Always put `StartingEquity` on engine Spec.
5. UI: strip = Start Capital, method, one allocation **or** risk control; Settings = commission **%**, slippage, concurrency. Remove coin qty. Migrate `backtester-next-run-v1` → v2 defaults (allocation 100%).
6. Pack identity / chips unchanged; **new Run only**. Pin #18 never rewritten.
7. Focused tests: Go sizing + `node web/backtester_test.js`. No full suite. No leverage. No Trade Preview.

---

## 12. Files inspected

- `docs/AGENT_HANDOFF.md`, `docs/NOW.md`
- `docs/strategy-lab/BACKTESTER-V1-CONTRACT.md` (§3, §6.6–6.7, §8, Q1–Q5)
- `docs/strategy-lab/BACKTESTER-V1-ANALYTICS-CONTRACT.md` (Q1, starting equity)
- `docs/strategy-lab/BACKTESTER-V1-UI-FOUNDATION-SPEC.md` (POST stamp)
- `starbacktest/spec.go`, `engine.go`, `ledger.go`, `analytics.go` (Project start)
- `starbacktest/validation_test.go`, `engine_test.go` (targeted)
- `server/backtest/pipeline.go` (`Request`, `executionSpec`, `validateBacktestRequest`, trade rows)
- `web/ui/backtester.js` (cfg, POST, paint, selectRun)
- `web/backtester_test.js` (POST body)
- Operator screenshot (Pin #18 journal + strip)

Not opened: full `ARCHITECTURE.md`, `MEMORY.md`, overlay, Lens study docs.

---

## 13. Stop

This document is the deliverable. No code, test, contract, or git changes.
)
