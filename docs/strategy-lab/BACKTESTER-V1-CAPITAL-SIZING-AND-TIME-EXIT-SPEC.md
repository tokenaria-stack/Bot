# BACKTESTER-V1-CAPITAL-SIZING-AND-TIME-EXIT-SPEC

Specification amendment. Does not replace frozen `BACKTESTER-V1-CONTRACT.md`.

**Status:** operator accepted / frozen as `BACKTESTER-V1-CAPITAL-SIZING-AND-TIME-EXIT-IMPLEMENTATION-1`. Do not reopen except a real defect. SHA recorded in `docs/NOW.md`.

**Basis:** `docs/strategy-lab/BACKTESTER-V1-CAPITAL-BASED-SIZING-AUDIT-1.md` plus source verification in this chat.

**Labels:** **FROZEN** = do not change. **VERIFIED** = current source. **PROPOSED** = this amendment. **LIMITATION** = accepted and documented, not a later surprise.

---

## 1. Purpose and scope

One execution-model change with two parts:

1. **User-facing capital sizing.** New Spec modes `capitalAllocation` and `riskPercent`. The operator never enters base-asset quantity. Go computes internal `Qty`.
2. **Optional time exit.** Spec field `holdBars`. Count from the **entry** 15m bar. Expiry at that bar’s **close**, after SL/TP/dual-touch on that bar.

Out of this amendment: leverage, margin reservation, liquidation, funding, fixed-dollar sizing, user-facing `fixedQty`, Trade Preview, concurrency redesign, analytics formula changes except copying a new exit reason.

---

## 2. Frozen execution laws (unchanged)

Cite `docs/strategy-lab/BACKTESTER-V1-CONTRACT.md`. This amendment does **not** edit that file.

| Law | Status |
|---|---|
| Ledger is the only performance SSOT | FROZEN |
| Lens membership is frozen; `Run` does not Evaluate | FROZEN |
| One execution TF: 15m | FROZEN |
| Geometry entry = next 15m **open** (`path.Fill`). TP = geometry ± `targetR × plannedR` with `plannedR = \|geometry − stop\|` | FROZEN |
| Entry fill = geometry after **entry** slippage; fee on slipped notional | FROZEN |
| Per-bar SL/TP, gap-through, `ResolveMinuteTouch` dual-touch | FROZEN |
| Fill `Time` = 15m bar **open** (Q5) | FROZEN |
| `concurrentMode` `ignore` \| `independent` (Q3–Q4): no merge, no max-N, no one-per-direction | FROZEN |
| No MTM into sizing equity; closed net only (Q3) | FROZEN |
| No qty rounding (Q2) | FROZEN |
| `primary_gap` / series end → `open_incomplete`; do not invent a price | FROZEN |
| Period filter is `DecisionAt` only; post-period hold continues | FROZEN |
| Do not use `WalkStarOutcome`, research 96-bar window, or `StarOutcomeWindow` as execution | FROZEN |
| `BuildPricePath` `readBars` is a copy budget, not a strategy horizon | FROZEN (`market/star_price_path.go`) |

Legacy Spec modes `fixedQty` and `riskFraction` remain **readable** with **their original math**. New POSTs from the Backtester UI must not send them.

---

## 3. New and legacy Spec fields

**VERIFIED today** (`starbacktest.Spec`): `SizingMode` `fixedQty` \| `riskFraction`; `Qty`; `RiskFraction`; `StartingEquity` required on engine only for `riskFraction`; adapter stamps start for `Project` always.

**PROPOSED** engine Spec additions (JSON names as used on Pack / POST; Go export names in parentheses):

| Field | Type | Meaning |
|---|---|---|
| `sizingMode` | string | New: `capitalAllocation` \| `riskPercent`. Legacy: `fixedQty` \| `riskFraction`. |
| `allocationFraction` | float64 | `(0, 1]`. Required iff `capitalAllocation`. **1.0 = 100%.** |
| `riskFraction` | float64 | `(0, 1]`. Required iff `riskPercent` **or** legacy `riskFraction`. |
| `startingEquity` | float64 | Finite `> 0`. **Required on engine Spec** for both new modes (and still for analytics). |
| `holdBars` | int | `0` or omitted = off. `>= 1` = max holding bars including entry. Default **0**. |
| `qty` | float64 | **Not a user input** for new modes. Ignored on new modes. Legacy `fixedQty` only. |

**Validation (PROPOSED):**

- Unknown `sizingMode` → reject run (same fail-closed as today).
- `capitalAllocation`: `allocationFraction` finite, `> 0`, `<= 1`; `startingEquity` finite `> 0`.
- `riskPercent`: `riskFraction` finite, `> 0`, `<= 1`; `startingEquity` finite `> 0`.
- `holdBars` integer `>= 0` (reject negative). No max; series end handles oversize windows.
- Costs unchanged: `takerRate`, slippage bps finite `>= 0`.
- New UI POST must not send `sizingMode: fixedQty`.

**Run identity:** `snapshotID` hashes Spec + members. New fields change `runId`. Old Spec bytes without the new fields hash as today if Go zero values match omitted JSON. Implementation must keep **legacy JSON** decode: missing `holdBars` = 0; missing `allocationFraction` = unused.

**Adapter (`server/backtest`):** map POST camelCase into Spec. Always copy `StartingEquity` onto **engine** Spec for new modes (closes analytics Q1 split for those modes). Do **not** precompute `Qty` and store `fixedQty`.

---

## 4. Accounting definitions

Let:

- `S` = `Spec.StartingEquity`
- `closedNet(t)` for **legacy** SL/TP/`unavailable` exits = sum of `Trade.RealizedPnl` whose **exit fill time** `<= t`. **VERIFIED:** `realizedBefore` (`engine.go`): `accepted[i].exitTime <= entryTime`.
- **Time exits** must **not** use that `<=` test against `Fill.Time`. See **§11.7**. Sizing equity may include a time-exit PnL only after that trade is **causally released**.
- **Sizing equity** at a candidate entry time `t`:  
  `E(t) = S + closedNet_causal(t)`  
  Open and `open_incomplete` trades **do not** enter `E(t)`. **FROZEN Q3** for MTM. Time-exit causality is **this amendment**, not Q3.

- **Geometry entry** `G` = `path.Fill` = `path.Bars[0].Open`. **VERIFIED.**
- **Stop** `L` = `BuildStarStop.StopPrice` when `valid`.
- **Geometry planned R** `P = |G − L|` (signed by side as today). Used for **TP** and stored `Trade.PlannedR`. **FROZEN.**
- **Actual entry price** `Epx = slip(side, entry, G, entrySlippageBps)`. **VERIFIED** `slip` then `makeFill`.
- **Cash stop distance** (new sizing denominator): `D = |Epx − L|`. Must be finite `> 0` or skip `no_qty`.

**Available notional (V1 1×, this amendment):** `Avail = E(t)`.

No leverage. Fees are **not** subtracted from `Avail` (LIMITATION: entry commission can make cash slightly more committed than `E`; do not invent a fee reserve here).

---

## 5. Capital Allocation (PROPOSED)

Mode `capitalAllocation`. User input: allocation **percent** in the UI; Spec stores **fraction** `A ∈ (0, 1]`. Default **A = 1.0**.

```
notionalIntent = E(t) × A
qty            = notionalIntent / Epx
entryNotional  = qty × Epx     // equals notionalIntent when Epx > 0
```

If `A <= 1`, **per-trade** `entryNotional <= E(t)` (equality at 100%). Do **not** skip for the 1× test when `entryNotional <= Avail`.

If `qty` is not finite `> 0` → skip `no_qty`.

**Internal only:** `Trade.Qty = qty`. UI never shows a coin input.

**Pin #18 numbers (A = 1, S = 10_000, Epx = 41_944.51, 0 bps):**  
`qty ≈ 0.238410` BTC, entry notional `$10,000`, gross stop loss `qty × |Epx − 40_450.29| ≈ $356.23` (not $1,494.22).

---

## 6. Risk Per Trade (PROPOSED)

Mode `riskPercent`. User input: risk **percent**; Spec `riskFraction` `R ∈ (0, 1]`. UI default when this method is selected: **0.01 (1%)**. Not used unless this mode is selected. Default **sizing method** remains allocation 100%.

```
riskBudget    = E(t) × R
qty           = riskBudget / D
entryNotional = qty × Epx
```

`D = |Epx − L|` uses **slipped entry vs stop**, not geometry `P`.

**VERIFIED contrast:** today’s `riskFraction` mode is `qty = E(t) × R / P` with `P = |G − L|`, **no** 1× skip. Legacy runs keep that formula. New `riskPercent` is the amendment.

**Planned stop loss (gross, before exit slip and fees)** ≈ `qty × D` = `riskBudget` when `D > 0`.

**Actual net PnL** if the stop fills: still `cashPnL` = price move on slipped fills minus **both** fees. Realized R remains `RealizedPnl / (qty × P)` with **geometry** `P`. **FROZEN** R definition. A stop can print slightly different from `−R` because of fees and because `D ≠ P` when entry bps `> 0`.

**1× skip:** if `entryNotional > Avail` → skip `no_qty` (D3). Do not cap.

Example (S = 10_000, Epx = 41_944.51, L = 40_450.29, D = 1_494.22, R = 0.02):  
`qty ≈ 0.133849`, notional ≈ `$5,614` ≤ `$10,000` → trade.  
R = 0.05 → notional ≈ `$14,036` `>` `$10,000` → **skip** `no_qty` (this is the point of D3; a 5% risk on a 3.56% stop is more than 1× cash).

---

## 7. Sizing order of operations (PROPOSED)

Inside `Run`, after skip-or-accept concurrency, **before** `makeFill`:

1. Compute `Epx` (already on the candidate; **VERIFIED** `simulatePath` sets `entryPx` before the hold loop).
2. Compute `E(t)` if mode is `capitalAllocation` or `riskPercent`.
3. Compute `qty` by §5 or §6.
4. `entryNotional = qty * Epx`.
5. If mode is `riskPercent` and `entryNotional > E(t)` → `no_qty`.
6. If `qty` not finite `> 0` → `no_qty`.
7. Else open the trade with that `qty`.

**VERIFIED:** `simulatePath` currently completes the whole price path (including exit) **before** sizing. That split stays: `holdBars` is a **path** rule; sizing does not change SL/TP/time.

Legacy `fixedQty` / `riskFraction`: **do not** apply the new 1× skip (old Pins stay replayable).

---

## 8. Insufficient capital (D3)

Skip code **`no_qty`** (existing, **VERIFIED** `SkipNoQty`). No fills, no trade, signal kept.

Do not add `no_capital` in this amendment (extra skip surface without UI). Implementation tests must cover risk-notional overflow as `no_qty`.

No silent cap. No Trade Preview.

---

## 9. Fees and slippage vs sizing

| Step | Uses |
|---|---|
| SL / TP geometry | `G`, `L`, `P` |
| Allocation qty | `E(t)`, `A`, `Epx` |
| Risk qty | `E(t)`, `R`, `D = \|Epx − L\|` |
| 1× compare | `qty × Epx` vs `E(t)` |
| Entry fee | `qty × Epx × takerRate` after size |
| Exit (any reason) | exit ref → exit slip → fee on slipped exit notional |

**LIMITATION:** 1× does not reserve entry+exit fees or adverse exit slippage.

---

## 10. Concurrency compatibility (FROZEN + LIMITATION)

| Mode | New sizing |
|---|---|
| `ignore` | At most one open / incomplete. `E(t)` and 1× are unambiguous. |
| `independent` | Each new Star sizes from the **same** `E(t)` (closed-only). Two overlapping 100% allocation trades can be **~2×** aggregate notional. |

**LIMITATION (accepted this chapter):** no portfolio reservation, no max-open, no one-per-direction. Aggregate 1× under `independent` is **leverage/margin chapter** work. Do not pretend it is solved. Document in UI copy: Independent research trades can overlap cash.

Color/side: irrelevant. **FROZEN.**

---

## 11. `holdBars`

**PROPOSED** optional int, default **0**.

| Value | Behavior |
|---|---|
| `0` / omitted | **VERIFIED** current: walk successors until SL, TP, `unavailable`, gap, or series end. **Not** a 96-bar cap. |
| `n >= 1` | Holding bars `1…n` with bar 1 = **entry bar** = `path.Bars[0]`. |

### 11.1 Indexing vs the successor walk

**VERIFIED:** `BuildPricePath` does **not** copy the Star bar. `path.Bars[0]` is the first successor (geometry/fill open). `Run` sets `readBars = len(k15) - starIdx - 1` (at least 1) so the path is the remaining series, **not** a research window.

**PROPOSED:** do **not** pass `holdBars` as `readBars`. Keep the current copy budget. Enforce expiry **in the existing loop** over `path.Bars`:

```
last = holdBars - 1          // 0-based index in path.Bars
for i, bar := range path.Bars:
    updateExcursion
    if SL/TP/gap/dual-touch fires: price exit; return
    if holdBars >= 1 and i == last: time exit; return
if loop ends without exit: open_incomplete (unchanged reasons)
```

`lastAllowedBarIndex = entryIndex + holdBars - 1` with `entryIndex = 0` on `path.Bars` → last index `holdBars - 1`.

**Example `holdBars = 3`:** `path.Bars[0]`, `[1]`, `[2]`. If no price exit, time-exit on `[2]`.

**`holdBars = 1`:** only the entry bar. Same-bar SL/TP still wins (contract §6.1 already allows SL/TP on the fill bar). Else exit at that bar’s close.

### 11.2 PathBar has no Close — required implementation fact

**VERIFIED:** `market.PathBar` is `{OpenTime, Open, High, Low}`. **Close is omitted by design** (`star_price_path.go`).

**PROPOSED:** time-exit reference close is `exchange.Kline.Close` on the **execution 15m series** (`k15` already passed to `Run`) at `bar.OpenTime`. Do not turn `BuildPricePath` into a 96-bar outcome window. Do not invent Close on PathBar unless an implementation chapter needs it for execution only (not research recipes).

If that kline is missing or Close is not finite `> 0` → fail closed as an engine error (same class as today’s non-finite exit price), not a fake fill.

### 11.3 Precedence on the expiry bar

1. Existing `exitOnBar` (gap, range, `ResolveMinuteTouch`). **FROZEN.**
2. If that returns an exit → reasons `stop` \| `target` \| `unavailable` as today. Fill ref = today’s ref (open / stop / tp). **Not** close.
3. Else time exit.

### 11.4 Time-exit fill (PROPOSED)

| Fill field | Value |
|---|---|
| `Role` | `exit` |
| `Time` | expiry bar **OpenTime** (Q5) |
| `RefPrice` | that bar’s **Close** |
| `SlippageBps` | `exitSlippageBps` |
| `Price` | `slip(side, exit, Close, exitSlippageBps)` |
| `Qty` | trade qty |
| `Notional` / `FeeCash` | same `makeFill` formulas |

`Trade.ExitReason = time` (new constant, e.g. `ExitTime = "time"`).

Existing `RefPrice` + `ExitReason` is enough provenance: time exits are the only exits whose ref is a bar close. Do not add a new Fill field in this amendment.

MAE/MFE: include the expiry bar’s range via the existing `updateExcursion` **before** the time fill (same as a price-exit bar).

**Q5 vs causality:** `Fill.Time` stays the expiry **open**. That stamp must **not** be used as “this trade is done at the open.” Close has not happened yet. §11.7.

### 11.7 Causal release (PROPOSED; proven necessary)

**VERIFIED current `Run` (no `holdBars` yet):**

1. `simulatePath` finishes each candidate (exit already decided) **before** the accept loop.
2. Accept loop order: `DecisionAt` then `Index` (**FROZEN** §6.7).
3. `occupied(accepted, entryTime)`: a closed trade still blocks `ignore` only if `exitTime > entryTime`. **Equal times do not occupy.**
4. `realizedBefore(..., entryTime)`: includes PnL if `exitTime <= entryTime`. **Equal times include PnL.**
5. `exitTime` / `Fill.Time` for SL/TP/`unavailable` is the **exit bar OpenTime** (Q5). Same-bar as another entry is already possible for those reasons; **leave that frozen**.

**Proven defect if time exit reused (3)–(4) unchanged:**

Let expiry bar open = `T`. Time exit price is the **close** of `T`. Another Star can fill at `T` open (`path.Bars[0].OpenTime == T`) when its `DecisionAt` is the previous 15m bar. That later Star is processed **after** the earlier holder (later `DecisionAt`).

If `Fill.Time = T` and we keep `exitTime <= entryTime` / `exitTime > entryTime`:

| Question | Naive reuse of Q5 stamp | Causal truth |
|---|---|---|
| `ignore` at `T` open | A not occupying (`T > T` is false) → **B may enter** | A still open until `T` **close** → **B must skip** `ignored_open` |
| `independent` sizing at `T` open | A’s PnL **in** `E(T)` (`T <= T`) | Close has not printed → **exclude** A’s PnL |

The suspected issue **exists** for the **proposed** time exit. It is **not** a current engine bug (`holdBars` is unimplemented). It is **not** a reason to change Q5 or SL/TP occupancy.

**Minimum correction (do not change `Fill.Time`):**

Let `T` = expiry bar **OpenTime** = time-exit `Fill.Time` (Q5). Execution interval is 15m only.

```
timeExitAvailableAt = T + 15 minutes
```

That is **calendar / interval arithmetic** on the 15m grid (`15 * 60 * 1000` ms). It is **not** “the next row present in `k15`.” A gap after `T` does not delay availability to a later observed candle and does not skip the 10:15 boundary.

`data.NextBarOpen(T, "15m")` is **allowed as an implementation** of `T + 15m` because it is `cur + stepMs` (`data/bar_boundary.go`), not a series walk. **Forbidden:** `klineIndex` / successor scan to pick the next existing bar.

```
release(c) =
  timeExitAvailableAt                 if c.closed && c.exitReason == "time"
  c.exitTime                          if c.closed && reason in {stop, target, unavailable}
  +∞                                  if !c.closed
```

Applies **only** to:

- `ignore` occupancy / release
- realized PnL in **sizing equity** (`capitalAllocation` / `riskPercent`)

Does **not** apply to: `Fill.Time`, SL/TP/`unavailable` occupancy, SL/TP sizing (`realizedBefore` as frozen), Inspect copies, or `Project`.

**Equality at the boundary:** the previous bar’s close is processed **before** the next bar’s open decision. `release(c) <= candidate.entryTime` means available. Example (`T = 10:00`):

| Candidate entry | Occupies `ignore`? | A’s PnL in `E`? |
|---|---|---|
| 10:00 (`T`) | yes | no |
| 10:14 | yes (no 15m entry exists; if it did, still `< 10:15`) | no |
| 10:15 (`T+15m`) | no | **yes** |
| 10:30 | no | yes |

**Concurrency (`ignore`):** occupy if `!closed` OR `release(c) > candidate.entryTime`. Time-exited A remains occupied until `timeExitAvailableAt`.

**Sizing:** add `RealizedPnl` iff `c.closed` and `release(c) <= candidate.entryTime`.

**`independent`:** does not skip; still excludes time-exit PnL until `release`. Same helper.

**`Project` (FROZEN, not this chapter):** equity points use exit **fill `Time`**. For a time exit that is `T` (bar **open**), so the curve can show cash **15 minutes before** causal availability (`timeExitAvailableAt`). That is **visual backdating**, not a sizing clock. Do **not** feed `Project.Equity[].Time` into `occupied` / `E(t)`. Do not redesign `Project` here.

Do not persist `release` on the ledger. Derive from `ExitReason == time` and `T + 15m`.

### 11.5 Incomplete vs expiry

If `len(path.Bars) < holdBars` because of `PathTruncated` or `PathPrimaryGap` **before** index `holdBars-1` exists:

- **FROZEN:** `open_incomplete` with `data_end` or `primary_gap`.
- Do not time-exit on a bar that was never completed as a successor.
- Do not use `periodToMs` as an execution kill.

A member with `DecisionAt` inside the Backtester period may hold past `periodToMs` until SL, TP, `time`, or incomplete. **FROZEN** adapter period law.

### 11.6 Not a research window

`holdBars` is an execution kill switch. It is not Lens, not `WalkStarOutcome`, not `SURVIVED_WINDOW`. Default 0 preserves “hold beyond 96”.

---

## 12. Ledger and report

| Surface | Change |
|---|---|
| `Signal.SkipCode` | Still `no_qty` / `ignored_open` / geometry skips. No new skip required. |
| `Trade.Qty` | Internal; still stored. |
| `Trade.ExitReason` | May be `time`. |
| `Fill` | Time exit as §11.4. |
| `Project` | Unchanged fold of **closed** net PnL. Time exits **are closed** and enter totals. **LIMITATION:** a time-exit equity point is x-placed at `Fill.Time` = expiry **open**, so the curve can print PnL **before** `timeExitAvailableAt`. Not used for sizing. |
| Journal | Still trades, not skips. Time exits show like other closes. **PROPOSED UI later:** optional notional column; not this spec’s implementation. |
| `Inspect` | Copy `ExitReason` including `time`. Frozen inspect math stays copy-only. Allow-list tests that only accept stop/target/unavailable must add `time`. |

---

## 13. Backward compatibility

| Artifact | Rule |
|---|---|
| Pin #18 and any `fixedQty` / `riskFraction` ledger | Replay with **legacy** sizing. Do not rewrite. |
| New UI | Cannot select coin qty. Cannot POST `fixedQty`. |
| `holdBars` missing | Treat as 0. |
| Session RAM | Unrelated to disk Pins; new Runs only. |
| `runId` | New Spec fields change hash for new snapshots only. |

---

## 14. Frontend settings (PROPOSED semantics; no code now)

**ACCOUNT:** Starting capital (default `10000`). Always posted. Always on engine Spec for new modes.

**POSITION SIZING (exclusive):**

- Method: **Capital allocation** \| **Risk per trade**. Default **allocation**.
- **Capital allocation:** percent of sizing equity used as **position notional**. Default **100**. Stored `allocationFraction = percent / 100` with percent in `(0, 100]`.
- **Risk per trade:** percent of sizing equity that is the **planned stop-loss cash**, not the position value. Default **1** when this method is selected (`riskFraction = 0.01`). Control visible **only** in this method.
- Tooltip (risk): planned loss at the stop. If implied notional exceeds 1× sizing equity, the Star is **skipped** (`no_qty`); size is not capped.

**EXITS:** **Holding period** = max 15m bars including the entry bar (`holdBars`). Default **0** (off = hold until SL/TP/data end).

**COSTS:** Label **Commission per fill**. Applies to **entry and exit**. New-run default **0.05%** → POST `takerRate = 0.0005`. (Today’s UI default `0.0004` is not kept; operator chose 0.05% for this amendment.) Entry/exit **slippage** = expected worsen-only deviation in bps.

**CONCURRENCY:** Default **Ignore** (`ignore`). Relabel Ignore / Independent; values unchanged. Tooltip (Independent): overlapping trades are separate; **each** may use up to 100% of sizing equity; combined notional can exceed the account until a later margin chapter.

**New-run defaults (accepted):**

| Setting | Default |
|---|---|
| Starting capital | `$10,000` |
| Position sizing | Capital allocation |
| Capital allocation | `100%` |
| Risk per trade (when that method is selected) | `1%` |
| Commission per fill | `0.05%` (`takerRate = 0.0005`) |
| Holding period | `0` (off) |
| Concurrency | Ignore |

Legacy Pins keep their stored Spec (including old `takerRate` / `fixedQty`). 0.05% is a **new-run** assumption, not an exchange claim.

**Strip:** drop coin `qty`. Keep starting capital, sizing method, one percent, holding period.

**localStorage:** bump to **v2**. Use the table above. Do not load old `{sizingMode: fixedQty, qty: 1}`.

---

## 15. Tests required in the implementation chapter (not now)

Go `starbacktest`:

1. `capitalAllocation` 100% → `qty = S / Epx`; notional ≤ S; Pin #18 prices → ~0.2384 not 1.
2. `capitalAllocation` 50%.
3. `riskPercent` **1%** on those prices → qty `riskBudget / D`; notional `<` S.
4. `riskPercent` that implies notional `>` S → skip `no_qty`, no fills.
5. Allocation 100% does **not** skip at equality.
6. Sizing equity uses closed net only (reuse overlap fixture).
7. `independent` two opens: each sized from same `E(t)` (documents LIMITATION).
8. Legacy `fixedQty` qty=1 and legacy `riskFraction` / `P` **unchanged**.
9. `holdBars = 0`: existing engine tests still pass.
10. `holdBars = 3`: no SL/TP → exit `time`, `RefPrice = k15 close` of third path bar, `Time = that OpenTime`, fees/slip applied.
11. SL or TP on bar 3 with `holdBars = 3` → not `time`.
12. Dual-touch on expiry bar → existing 1m winner, not `time`.
13. `holdBars = 1` + no SL/TP → close of entry bar.
14. Gap / truncate before last holding bar → `open_incomplete`, no time fill.
15. `holdBars` does not change `BuildPricePath` read length vs today.
16. **Causality:** A time-exits on bar `T`; B enters at `T`. `ignore` → `ignored_open`. `independent` → B sizes **without** A’s PnL. `Fill.Time` stays `T`. B at `T+15m` may trade; A’s PnL **is** in `E`. Availability is `T+15m`, not the next observed kline.
17. SL/TP same-bar occupancy remains **legacy** (`exitTime` vs `entryTime` as today). Do not “fix” those in this chapter.

Adapter: POST new modes; reject `fixedQty` from this UI path if that is how the chapter gates it; `startingEquity` on engine Spec; `holdBars` round-trip.

JS: POST body has `sizingMode` `capitalAllocation` \| `riskPercent`, `allocationFraction` or `riskFraction`, `holdBars`, **no** user qty; localStorage v2 default allocation 100%.

---

## 16. Implementation sequence (later chapter only)

1. Spec/constants: new modes, `allocationFraction`, `holdBars`, `ExitTime`.
2. `simulatePath` expiry loop + k15 close lookup.
3. `Run` sizing branches + 1× skip for `riskPercent` only (allocation `A<=1` cannot exceed per trade).
3b. `occupied` / sizing `closedNet`: `timeExitAvailableAt = T + 15m` for `ExitReason == time` only. SL/TP comparisons unchanged. Do not walk `k15` for the clock.
4. Adapter validation + always-on start equity.
5. UI + localStorage v2.
6. Tests in §15. No full suite. No leverage.

---

## 17. Non-goals

Leverage, reserved margin, liquidation, funding, `$` sizing, user `fixedQty`, Trade Preview, third concurrency mode, silent qty cap, rewriting Pins, editing frozen V1 contract files in place, using `holdBars` as `BuildPricePath` `readBars`, JS PnL.

---

## 18. Unresolved / limitations (not blockers)

| ID | Item | Disposition |
|---|---|---|
| L1 | `independent` aggregate notional can exceed `E(t)` | **LIMITATION** this chapter. Margin chapter. |
| L2 | 1× ignores fees | **LIMITATION**. |
| L3 | `PathBar` has no Close | **VERIFIED**; implementation reads `k15`. Not a product question. |
| L4 | Default risk percent | **Accepted 1%** when method is risk. |
| L7 | Time-exit `Fill.Time` vs causal release | **Resolved §11.7.** Stamp = open (Q5); `ignore`/sizing use `T+15m`. |
| L8 | `Project` equity x-axis at time-exit open | **LIMITATION.** Visual backdating vs `timeExitAvailableAt`. Do not redesign `Project`. |
| L5 | Journal notional column | Deferred UI polish. |
| L6 | Inspect tests allow-list for exit reasons | Implementation must extend; copy-only contract stays. |

No product blocker remains for an implementation chapter after this spec is **accepted**. Commission default **0.05%** per fill is operator-accepted for new runs.

---

## 19. Corrections vs the prompt’s draft formulas

The HTTP prompt used `quantity = notional / actualEntryPrice` and `quantity = riskBudget / abs(actualEntry − stop)`. Those are **PROPOSED** here.

They are **not** today’s engine: **VERIFIED** risk uses **geometry** `P`, and `fixedQty` ignores capital. TP/`PlannedR` stay on geometry so a slipped entry does not move the target.

**VERIFIED extra:** time-exit close cannot come from `PathBar`; the prompt did not mention that. This spec requires `k15.Close`.
)
