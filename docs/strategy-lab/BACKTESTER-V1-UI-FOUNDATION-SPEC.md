# BACKTESTER-V1-UI-FOUNDATION-SPEC

Specification only. No frontend, no new HTTP handlers, no engine edits in this chapter.

**Status:** operator accepted / frozen 2026-12-27 as specification. Implementation is **not** authorized until a named adapter/UI chapter. Do not reopen except a real spec defect. Two freeze clarifications: §7.7 empty membership, §7.8 post-period horizon.

**Depends on (frozen, do not amend):**

- `docs/strategy-lab/BACKTESTER-V1-CONTRACT.md` — `starbacktest.Run`
- `docs/strategy-lab/BACKTESTER-V1-ANALYTICS-CONTRACT.md` — `starbacktest.Project`
- `docs/strategy-lab/BACKTESTER-V1-INSPECTION-CONTRACT.md` — `starbacktest.Inspect`

**Verified against:** `starbacktest/{spec,ledger,analytics,inspection,engine}.go`, `forecast/starlens/{population,eval}.go`, `server/star_lens_api.go` (`lensEvalRequest`, `handleStarLensEvaluate`).

---

## 1. Purpose

Define Backtester V1 as a **dedicated research workspace**, not a KPI dashboard and not a candle Microscope.

Workflow: **Lens draft → one POST → report → equity as trade index → ledger → Inspect.** Optional **pins** overlay earlier immutable runs.

The browser **renders Go JSON**. It must not recompute fills, fees, PnL, R, equity, drawdown, or membership.

---

## 2. Existing vs proposed

### 2.1 Existing (do not re-specify as new math)

| Capability | Where |
|---|---|
| `Run(spec, members, k15, minutes)` | `starbacktest` — frozen |
| `Project(ledger)` | `starbacktest.Report` |
| `Inspect(ledger, tradeId)` | `starbacktest.View` |
| Lens evaluate POST | `POST /api/research/star-lens/evaluate` |
| Evaluate request | `source`, `clauses`, `expression`, `selectedField`, `viewFrom`, `viewTo` |
| Evaluate pass set | `result.Pass []StarRef` (`index`, `decisionAt`, `side`) |
| Lens `ViewCount` | **Presentation** count of pass members with `DecisionAt ∈ [viewFrom, viewTo)`. **Does not change Pass.** |
| Spec clocks | `DataFromMs`, `DataToMs` — execution contract: inclusive closed-bar open-time bounds **for loaded klines**. Analytics uses `DataFromMs` as **equity series t0** when `> 0`. `Run()` does **not** filter members by those fields. |
| Research HTTP prefix | `/api/research/star-lens/…` already on `DashboardServer` |
| Lens draft | Client `draftClauses` / `draftExpr`; server sees them only when POSTed |

### 2.2 Proposed (this chapter — not implemented)

| Addition | Owner |
|---|---|
| Dedicated Backtester workspace chrome | `web/` later |
| `POST /api/research/backtests` | `server/` adapter |
| `GET /api/research/backtests/{runId}/trades/{tradeId}` | adapter → `Inspect` |
| `POST …/pins` (or pin flag on run pack) | session RAM |
| Research period `periodFromMs` / `periodToMs` | adapter; **not** a `Run()` calendar kill |
| Session ledger map | process RAM |
| Trade-row JSON projection | Go pack, not JS |
| Coverage snapshot fields | run pack provenance |

**Forbidden in this chapter’s later implementation unless a freeze amendment says so:** changing `Run()`, `Project()`, `Inspect()`, ledger schema, or Lens Evaluate membership semantics. The adapter may **copy** Spec and **subset** members before `Run`.

---

## 3. Product split

| Tool | Owns |
|---|---|
| **Lens** | Only condition editor. Existing dock/editor. No second builder. |
| **Backtester** | Experiment runner + visual analysis. Consumes the same evaluate payload. |

Mandatory Lens **file** save before Run: **no**.

Default membership source: **current draft** (POST `clauses` + `expression` + `source`, same as evaluate). Optional: load a saved population’s frozen clauses/expression into that payload (still one Evaluate implementation).

**Three identities (never collapse):**

1. **Lens draft** — mutable client clauses/expr.
2. **Membership snapshot** — copied `[]StarRef` + parent/clause digests after Evaluate, then period filter.
3. **Backtest run** — immutable `runId`, ledger, report, spec, period, coverage.

A run must **not** hold a pointer to the live draft. After Run, editing Lens marks **draft modified**; the painted run stays frozen until the next successful POST.

---

## 4. Layout (desktop)

Dedicated workspace. **Not** a third `data-tool` on the live candle chart. Do not unmount Backtester when focusing Lens.

```
[ Identity strip: Lens source · period · BTCUSDT 15m · 2R · sizing · equity · [Run] · settings ▾ ]
[ Pin chips: current + pinned headlines ]     [ Edit Lens ↗ ]
[ KPI row — ACTIVE RUN ONLY: Net PnL · Return · WR · PF · Exp · MaxDD · closed/incomplete/W/L/BE ]
┌─────────────────────────────────────────────┬──────────────────────────┐
│ Equity (step, large) — click = select trade │ Inspect dock (persistent │
│ Drawdown (sync, short) — peak/trough Go ids │ after successful run)    │
└─────────────────────────────────────────────┴──────────────────────────┘
[ Ledger FULL WIDTH — active run only ]
```

**Configuration** expands as a sheet from the strip (before first run, or via settings). After a successful run it **collapses** into the strip. Changing a control marks **modified**; it does not rewrite the visible report.

**Inspect** is a right dock, always mounted after a successful run, never a modal that hides equity.

**Ledger** is under the charts, full width, not only the left column.

---

## 5. Configuration fields

Strip + sheet (Go-validated on POST):

| Group | Fields | Notes |
|---|---|---|
| Lens | `source`, `clauses`, `expression` | Exact evaluate body. Optional saved-population fill. |
| Market | `symbol`, `market`, `executionInterval` | V1: existing Spec: `BTCUSDT` / `usd-m` / `15m` |
| Target | `targetR` | `1` \| `2` \| `3` |
| Sizing | `sizingMode`, `qty` or `riskFraction` | Frozen engine |
| Capital | `startingEquity` | **Always required** for analytics, including `fixedQty` |
| Costs | `takerRate`, `entrySlippageBps`, `exitSlippageBps` | |
| Concurrency | `concurrentMode` | `ignore` \| `independent` |
| Period | `periodFromMs`, `periodToMs` **or** preset id | See §7 |

`startingEquity`: POST required, finite `> 0`. Adapter stamps it on a **copy** of Spec **after** `Run` and **before** `Project`. Engine `validate()` for `fixedQty` stays unchanged (may run with empty start).

---

## 6. Interaction (P0)

### 6.1 Equity as index

Paint `Report.Equity` as a **step** series: value holds until the next point. **No linear interpolation** (that would fake MTM). Incomplete trades do not add steps (`Project` already excludes them).

| Gesture | Result |
|---|---|
| Hover equity point | `runId`, `tradeId`, `pnl`, `equity`, `time` (Go fields). Point `0` may have empty `tradeId` (start). |
| Click equity point with `tradeId` | Activate that run if needed; select that trade; ledger scroll-into-view; `Inspect`. |
| Click drawdown peak | Select `Report.PeakTradeID` (may be empty at t0). |
| Click drawdown trough | Select `Report.TroughTradeID`. **Do not** infer from pixel x. |
| Click ledger row | Select; Inspect. |
| Up/Down | Move in **current ledger sort order**; Inspect follows. |

Overlay series: each point must carry **`runId`** in the **wire pack** (add at pack time; `EquityPoint` today has `tradeId` only — **proposed pack field**, not a ledger schema change).

### 6.2 One active run

KPI row, ledger, Inspect, keyboard: **exactly one** `activeRunId`.

Pinned runs: overlay curves + compact headline (e.g. return %) + settings chip. Clicking a pin/curve **activates** that run (loads its rows + last selected or first trade). Never mix two ledgers in one table.

### 6.3 Closed vs incomplete (ledger + Inspect)

Copy stored status. Incomplete: no fabricated exit price/time; show `incompleteReason` (`data_end` \| `primary_gap`). Realized PnL/R: Inspect `Optional` unavailable `not_closed`. KPI unavailable: never paint as `0.00` (reuse `Optional` JSON).

### 6.4 Pins

**Lens Save** ≠ **Backtester Pin**. Pin freezes the **session run pack** (report, equity/drawdown, spec summary, period, coverage, trade rows identity) for overlay.

- **X** = unpin (drop from comparison). V1: do not require Discard.
- Finite RAM: **current + at most 4 pins** (8 session ledgers including current). Exceeding limit: POST **fails**; previous active report unchanged.
- Settings **diff** is P0: highlight period, Lens digest/source, `targetR`, sizing, costs, symbol, interval vs active run.

Align overlays on **`EquityPoint.time`** (exit fill time; t0 = analytics origin). Never by trade ordinal.

### 6.5 Draft vs last run

Strip: `Last result: {ordinal} frozen` vs `Lens draft modified`. Ordinal is display-only; identity is `runId`.

---

## 7. Research period (P0)

**The period filters membership. It is not an execution deadline.**

### 7.1 Eligibility

A Star from Evaluate `Pass` is in the experiment iff:

`periodFromMs ≤ StarRef.DecisionAt < periodToMs` (UTC, half-open). Same interval law as existing `ViewCount`, but **this filter changes who is passed to `Run`**.

Do **not** reuse evaluate `viewFrom` / `viewTo` as the experiment window. Those remain Lens **chart** presentation.

### 7.2 What the period must not do

- Must not change frozen `Run()` to flatten trades at `toMs`.
- Must not invent `open_incomplete` because the calendar ended.
- A member with `DecisionAt` in range may **enter/exit after `toMs`**. Adapter must load **subsequent** 15m (and 1m as today) so those paths can resolve. `data_end` / `primary_gap` remain **series** facts.

### 7.3 Warm-up vs execution coverage

Load k15 **before** `periodFromMs` for ATR/stop/structure. Warm-up bars **must not** add members.

### 7.4 Presets

UI presets: 1 month, 3 months, 6 months, 1 year, 2 years, 5 years, plus custom from/to.

Resolve against the **archive last closed 15m open** of the run symbol/interval, **not** wall-clock now. Store **resolved** `periodFromMs` / `periodToMs` on the run. Store optional `periodPreset` as a label only. Tomorrow’s “3 months” is a **new** period; diffs must show dates.

### 7.5 Fail closed on coverage

Reject the POST (no new `runId`, no pin, last successful report unchanged) when:

- `periodFromMs` / `periodToMs` empty, inverted, or not half-open-valid
- the archive cannot support the **requested eligibility window** (cannot know DecisionAt coverage honestly)
- required **warm-up** bars cannot be loaded

Never silently shorten the requested period.

**Not** a coverage rejection: Evaluate + period filter yield **zero members** (§7.7). **Not** a coverage rejection: a qualifying member cannot close because the **archive series** ends (§7.8). Those are honest empty or incomplete results.

### 7.6 Three clocks in the run pack (proposed names)

Do not overload one field.

| Name | Meaning |
|---|---|
| `periodFromMs`, `periodToMs` | Requested research eligibility (resolved UTC) |
| `warmupFromMs` | First 15m open loaded for structure (may be `< periodFromMs`) |
| `executionFromMs`, `executionToMs` | Closed-bar open bounds actually passed into `Run` as kline coverage (may extend **after** `periodToMs`) |
| `Spec.DataFromMs` | Copied for `Project` equity t0; V1 set equal to `periodFromMs` unless coverage failure |
| `Spec.DataToMs` | May record execution load end; **not** a membership or flatten-at-date switch inside `Run` |

Also record: `membersBeforePeriod`, `membersAfterPeriod`, `coverageError` (empty on success).

**Where enforced:** HTTP adapter **after** Evaluate, **before** `Run`. Not inside frozen `Run()`.

### 7.7 Empty membership (freeze clarification)

If Evaluate succeeds and period filtering leaves **zero** `StarRef`s, the adapter **must not** treat that as a technical failure and **must not** skip `Run`/`Project` in a way that looks like an error.

It is a **valid completed run**: `membersAfterPeriod = 0`, empty ledger trades, `Project` empty-closed report (already defined: ratios unavailable, equity is the starting point). UI must show an honest empty experiment (no signals in that regime), distinct from HTTP/eval/coverage failure.

`Project` already supports an empty closed set (`UnavailableEmptyClosed`). Do not invent zeros for win rate / PF.

### 7.8 Post-period execution horizon (freeze clarification)

The adapter loads 15m (and 1m as today) from warm-up through **as far as the archive can honestly go** after `periodToMs`, so members decided inside the window can still exit later.

How far to request: implementation chapter, using existing path/stop helpers plus archive last closed 15m — **not** a calendar flatten at `toMs`.

If the series ends before a trade can hit SL/TP: frozen `Run()` `open_incomplete` (`data_end` / `primary_gap`) is **authoritative**. Do not invent a period-end exit. Do not mark coverage as “complete” when incompletes exist because the archive ended. Do not fail the whole POST solely because some paths are incomplete.

---

## 8. Wire

Namespace: `/api/research/backtests` (alongside existing `/api/research/star-lens/…`).

### 8.1 `POST /api/research/backtests`

**Body (proposed):** evaluate fields (`source`, `clauses`, `expression`) **plus** execution Spec fields **plus** `startingEquity` **plus** period (`periodFromMs`/`periodToMs` and/or `periodPreset`) **plus** optional `pinCurrent` false.

**Adapter sequence (transactional):**

1. Validate equity, period, spec knobs. Fail → **400**, previous run untouched.
2. `EvaluateExprSource` (same path as Lens evaluate). Fail → previous untouched.
3. Snapshot `Pass`; filter by period; copy StarRefs.
4. Load klines (warm-up + period + post-period as needed) **read-only** via existing `history.db` / `data.LoadKlines`. **No extra SQLite writer.** Fail coverage → previous untouched.
5. `Run(engineSpec, members, k15, minutes)` — engine Spec **need not** carry analytics equity for `fixedQty`.
6. Copy ledger; set `Spec.StartingEquity` on the **copy**; `Project(copy)`. Analytics reject → previous untouched (do not keep a run that cannot report).
7. Pack trade rows from ledger (Go).
8. Insert session map under new `runId`. Evict only per §6.4 limit **before** insert if needed; if insert would exceed, **fail** and keep previous.

On any failure after step 1: **no partial pin, no activeRun replacement.**

**Success pack (proposed):** `runId`, display ordinal, frozen spec summary, period + coverage (§7.6), `membersBeforePeriod` / `membersAfterPeriod`, `report` (`Project` JSON), `trades[]` (row projection), `activeRunId`, pin list headlines (no second PnL model).

### 8.2 `GET /api/research/backtests/{runId}/trades/{tradeId}`

Session lookup ledger; `Inspect`; return View JSON. 404 if run evicted/restarted.

### 8.3 Trade row projection (proposed; copy stored fields)

`tradeId`, `signalId`, `side`, `status`, `knownAt`, `entryTime`, `entryPrice`, `exitTime` / `exitPrice` (omit or null if incomplete), `realizedPnl` / `realizedR` as `Optional`, `exitReason`, `incompleteReason`.

JS may **sort/filter those columns**. JS must not derive them from fills.

### 8.4 Session RAM

Ledgers + packs live in **process memory** keyed by `runId`. Survive in-process navigation. **Gone on server restart.** UI must say **session runs**, not a durable library.

Do not persist backtests in `history.db`.

---

## 9. Frontend non-recalculation

Forbidden: `cashPnL`, stop/target math, fee/slippage, MAE/MFE, equity/drawdown, win rate, Evaluate in the browser, reconstructing 1m dual-touch.

Allowed: layout, sort/filter of packed rows, step-path polyline from Go points, highlight, fetch Inspect.

---

## 10. Failure and loading states

| State | UI |
|---|---|
| Empty (no successful run) | Config sheet open; no fake KPIs; Inspect empty |
| Running | Disable Run; keep last successful report if any |
| POST fail | Error text; **last successful run remains** |
| Inspect fail | Dock error; ledger selection stays |
| Session lost | Clear pins/report; explain restart |

---

## 11. Out of V1

Candle chart, Star overlays, Trade Microscope, embedded second Lens builder, live execution, walk-forward, optimizer, AI strategies, portfolio, durable backtest DB, N-run metric matrix (pins + overlay + settings diff only), Discard-vs-unpin split (X = unpin).

---

## 12. Implementation milestones (later chapters)

1. Adapter POST: evaluate → period filter → `Run` → stamp equity → `Project` → pack. Tests: fail-closed coverage; previous run preserved; `fixedQty` + required start; `Run()` unchanged.
2. Inspect GET + session RAM + pin overlay pack (`runId` on equity points).
3. Workspace chrome: strip, KPIs, step equity, ledger, dock, keyboard, Lens handoff, period presets.

No UI in milestone 1.

---

## 13. Acceptance (when implementation is authorized)

- One click from current Lens draft (evaluate payload) produces a report without saving a Lens file.
- Period filters `DecisionAt` only; exits after `toMs` still resolve; no calendar `data_end`.
- Presets store resolved UTC, not only the label.
- Equity click / Go peak-trough / ledger / arrows drive Inspect of the **active** run.
- Pins overlay on exit-fill time; settings diff includes period; one ledger at a time.
- Failed POST does not replace the last good run.
- `go test ./starbacktest/` remains green without engine behavior changes.

---

## 14. Unresolved (do not guess)

- Exact warm-up bar count (ATR 14 + Williams k=2 + prefix for `BuildStarStop`) should be taken from **existing** `BuildPricePath` / stop helpers at implementation time, not invented here.
- Whether saved-population POST sends frozen child `members` and **skips** Evaluate, or always re-evaluates clauses against parent rows: default **re-evaluate clauses** so draft and saved share one path; skip-Evaluate is an amendment if a named child must be bit-identical without re-eval.
- Display ordinal assignment (monotonic per server process) is UI-only.
