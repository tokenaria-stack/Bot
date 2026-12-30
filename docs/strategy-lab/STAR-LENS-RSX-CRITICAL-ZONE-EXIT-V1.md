# Star Lens — Extreme Fast / Extreme Steps V1

**Dwell supersession:** Fast (and Medium) Dwell is a **maximum** duration (`1 ≤ actualDwell ≤ configuredDwell`), not an exact bar count. Chapter `STAR-LENS-RSX-EXTREME-MEDIUM-SEMANTICS-AND-INPUT-FIX-1` / `docs/DECISIONS.md`. Exact-Dwell sentences below are historical V1 text.

**Event-age supersession:** Lens event eligibility is `0 ≤ T−E ≤ N`. The confirmation/exit bar (age 0) is eligible. N counts subsequent bars; the window is N+1 bars (E through E+N). Chapter `LENS-EVENT-AGE-CONTRACT-1` / `docs/DECISIONS.md`. Sentences below that exclude age 0 (`1 ≤ T−E ≤ N`, `E+1…E+N`, `T = E` fails) are historical V1 text.

**Lens feature specification.** Named chapter: **STAR-LENS-RSX-CRITICAL-ZONE-EXIT-V1** (filename kept). Specification only. Not implemented.

Two independent temporal events on closed RSX:

| Clause `kind` | Name | What it is |
|---------------|------|------------|
| `rsx_extreme_fast` | Extreme Fast | Exact-length brief visit to 30/70, then exit |
| `rsx_extreme_steps` | Extreme Steps | Path from episode extreme to 30/70 exit (steps / slowdown measurements) |

Not a study runner. Not Geometry V1. Not Schema 3 / Matrix. Not a strategy. Not a backtester. Not a second RSX engine.

Related: Lens evaluator `forecast/starlens`; Schema 3 projection `market/star_snapshot.go`; RSX slots `core.SlotJurikRSX` / `core.SlotJurikSignal`; Explain HTTP `server/star_lens_api.go` `handleStarLensExplain`; Microscope `web/ui/star-inspection-panel.js`.

**Status:** accepted / frozen (specification). Implemented: no. Tested: n/a. Implementation not authorized until the operator names that chapter.

---

## Corrections to the planning prompt

These override the prompt where it conflicted with audited code or with event math.

1. **Do not use `CloseTime <= DecisionAt` as the last eligible bar of a Star consumer.** `Row.DecisionAt` / Schema 3 `ConfirmedAt` is the Star **15m open** (`projectStar` in `market/star_snapshot.go`). HTF and Daily visibility use the Star **15m close**: `readCausalTF(series, M15.CloseTime)` with `tf.CloseTime <= starClose`. Last eligible bar of event interval `I` for a Star = latest closed `I` bar with `CloseTime <= M15.CloseTime`, where `M15.CloseTime = data.BarCloseTimeMs(DecisionAt, "15m")`. Using `DecisionAt` would exclude the Star’s own 15m bar.
2. **Evaluate and Explain cannot see an RSX series today.** `Evaluate(parent, table []Row, clauses)` and `Explain(row, clauses)` only read `starlens.Row`. Schema 3 stores **one** RSX sample per TF (`projectStarRSX`). Implementation **must** add a `ClosedRSXSource` (name; not a packer onto `Row.coords`). Nil source when these kinds are present → Evaluate **error**.
3. **Do not reuse `forecast.GeomFamilyZoneExit`.** Adjacent-bar 30/70 on `FeatureRow2` is not this SSOT.
4. **Do not use fractal/TV pivots for Steps legs.** `indicators.FractalFacts` confirms after `DefaultRSXMacroPivotRadius = 7` or `DefaultRSXPivotRadius = 2`. Live `rsx_settings.json` is forbidden. V1 Steps legs = min-run + `MinStepDelta` on `SlotJurikRSX`.
5. **`starlens.Clause` has no settings bag.** Identity is `json.Marshal` of `idBody{ Parent, Operation, Provenance, Clauses }` (`populationID`). New knobs are `omitempty` JSON fields on `Clause`. Two new `kind` values. Old continuous/R/status children keep their hash.
6. **Explain today has no event body.** V1 must return the detector record beside `result`. No JS 30/70 scan.
7. **HTTP Lens does not load klines.** Bind `ClosedRSXSource` to the Schema 3 replay path (`ResearchRSXSettings`: length 14, signal 9, `hlc3`). Archive handle is unresolved (§13). Not `FeatureRuntime2`.
8. **Signal line is not V1 Fast/Steps path math.** Later clause. Detector uses `SlotJurikRSX` only.
9. **There is no `rsx_zone_exit` kind.** Fast and Steps are two kinds. They do not share an episode. They do not share dwell/duration filters. `exitAgeMin` / `exitAgeMax` do not exist. `ExtremeToExit + ExitAge <= Lookback` is **not** event validity.
10. **V1 Fast `dwell` domain is `{1,2,3}` as the allowed values of one exact parameter**, not a min–max range and not three detector implementations. Validate rejects other dwells in V1 so 1 vs 2 vs 3 stay comparable later. That is a domain, not a hardcoded “1–3 range filter.”
11. **Extreme Steps does not exclude short pokes in V1.** Fast uses exact dwell; Steps does not filter dwell. The same short episode **may** be selected by both clauses independently. Disjointness (min duration / min steps) is **not** a V1 membership rule. Do not invent it.
12. **Bar-index `N` is on the event’s own timeframe.** Never subtract a 15m index from a 1h index. Map the consumer to the event series with timestamps (`latestCloseIndex` on that series).
13. **Post-exit slope remains an optional Steps measurement, not a filter, not Fast.**
14. **Selection is covering-first, then latest exit.** Do not take the latest complete episode and then fail it if `T` is outside `[E, E+N]` while an earlier episode still covers `T`. That is a false fail under overlapping lifespans. Fast and Steps each apply this rule on their own candidate set. Age 0 (`T = E`) is inside the covering window (`LENS-EVENT-AGE-CONTRACT-1`).

---

## 1. Objective

Detect **Extreme Fast** and **Extreme Steps** as two reusable events on one closed RSX timeframe each.

Each event:

- Completes at a critical-zone **exit** (same 30/70 equality as before).
- Stays **valid for N closed bars after the exit**, on that timeframe.
- Is **not** identified by a Star or by a 20-bar pre-Star window.
- Carries its own clause JSON (interval, direction, type-specific knobs, `N`, detector version).

A Star is one consumer: its last eligible bar on the **event** timeframe either lies in `[E, E+N]` or it does not.

Both clauses may appear in one Lens definition (AND). Each detector selects its own qualifying event.

---

## 2. Non-goals (this chapter)

- Implementation, tests, UI beyond the Explain/projection **contract**.
- Strategy bundle, backtester, optimization, outcome research, comparing dwell 1 vs 2 vs 3 now.
- Schema 3 / Matrix / Geometry V1 edits.
- Second Jurik / `FeatureRuntime2` / live `GetRSXSettings`.
- Baking events into `Row` or coords.
- Composite `StairStepScore`; mutually exclusive stair vs decel classes.
- `ExitConfirmedAt`.
- Fractal / TV divergence, 50-cross, RSX−signal as this event.
- Mixing two timeframes inside one episode path.
- Min/max exit-age ranges; min/max dwell ranges.

---

## 3. Minimal interface inventory

Unchanged owners (audited). Semantics of **search** vs **lifespan** are in §6.

### 3.1 Closed RSX series

| Item | Owner |
|------|--------|
| Replay | `market.replayStarSeries` → `replayClosedBarsCap` → `core.HistoryBus` |
| RSX column | `historySlotSeries(..., core.SlotJurikRSX)` on `starSeries.rsx` |
| Signal column | `starSeries.sig` / `core.SlotJurikSignal` (unused in V1 path) |
| Per-bar sample | `market.projectStarRSX` (`ValueOK`) |
| Certified settings | `market.ResearchRSXSettings()` |
| Last bar of `I` at Star | `latestCloseIndex(I.close, M15.CloseTime)` |
| Star open / close | `DecisionAt` = 15m open; `M15.CloseTime` = 15m close |
| Catalog TFs | 15m / 1h / 4h / 1d (`catalog.go`; Daily display `1D`, engine `1d`) |

One detector instance = one interval series.

**Readiness:** bar usable iff `ValueOK`. Hole, non-monotonic opens, or any `!ValueOK` in the **search** window → **unavailable** for that consumer (left edge not certifiable).

### 3.2 Pivot source (Steps only)

**Rejected:** `indicators.FractalFacts` / `FactSourceRSXFractalPivot`.

**Chosen:** min-run on signed first differences, `MinStepDelta` / `PauseSlope` / `MinRetraceDelta` (§7). Fast does not use path legs for membership.

### 3.3 Lens Evaluate / Explain / identity

| Item | Owner |
|------|--------|
| Evaluate | `starlens.Evaluate` → `Clause.holds` |
| Explain | `starlens.Explain` → `VerdictPass` / `VerdictFail` / `VerdictUnavailable` |
| Membership | `holds` false on unavailable (same as continuous). Explain still says unavailable. No fourth verdict. |
| Coordinates gate | Not required for these kinds |
| Child id | `populationID` SHA-256 of clauses |
| HTTP | `handleStarLensEvaluate` / `handleStarLensExplain` — no series today |

**Implementation contract:**

```
ClosedRSXSource.Series(interval) (opens, closes, rsx, ok)
DetectExtremeFast(series, dwell, N, direction) → events[]
DetectExtremeSteps(series, step knobs, N, direction) → events[]
ConsumerIndex(series, consumerCloseTime) → last eligible index on that series
Holds(event, consumerIndex, N) → 1 <= consumerIndex - event.ExitIndex <= N
```

Events are computed on the series. The Star (or any later trigger) only supplies a timestamp. Nil source → Evaluate **error**.

`kind` in Evaluate/Explain: `rsx_extreme_fast` | `rsx_extreme_steps` (not `rsx_zone_exit`).

### 3.4 Microscope / chart

| Item | Owner |
|------|--------|
| Fetch | `POST /api/research/star-lens/explain` |
| Paint verdict | `star-inspection-panel.js` `conditionsHtml` / `condStateClass` |
| Labels | `StarLens.clauseLabel` must name Fast / Steps |
| Sync line | `StarSync` at `decisionAt` — not these marks |

Explain for these kinds **must** include the event record. Chart marks, if painted, use that record only.

---

## 4. Shared zone episode (geometry only)

Both types **complete** on a critical-zone exit. Episode geometry is the same; **membership filters and lifespan are not**.

### 4.1 Bullish

- Inside: `RSX <= 30`. Outside: `RSX > 30`.
- Entry: first inside bar whose previous usable bar is outside.
- Extreme: lowest RSX in the episode; ties → **earliest** bar.
- Exit: first bar with `RSX > 30`.

### 4.2 Bearish

- Inside: `RSX >= 70`. Outside: `RSX < 70`.
- Entry: first inside after outside.
- Extreme: highest RSX; ties → earliest.
- Exit: first bar with `RSX < 70`.

### 4.3 Identity and resets

- Episode starts at entry, ends at exit.
- Re-entry after exit = new episode. `episodeId = {interval}|{direction}|{zoneEntryOpen}`.
- New extreme **before** exit resets `ExtremeAt` and path measurements. Same `episodeId`.
- Path (Steps) starts at `ExtremeAt`, not at the approach into the extreme.

On **one** episode, `DwellBars >= DurationBars` always (`iEntry <= iExt < iExit`). That inequality is **not** a Lens config check and **must not** be used to forbid Fast and Steps in the same definition.

### 4.4 Dwell formula (both types; Fast filters on it)

`DwellBars = iExit - iEntry`  
Inside bars only. **Exit bar excluded.** Adjacent entry/exit ⇒ `DwellBars = 1`.

`DurationBars = iExit - iExt` (Steps). Minimum 1.

---

## 5. Extreme Fast

Brief visit, then exit.

**Exact dwell** `dwell` ∈ `{1, 2, 3}` (V1 domain). Membership requires `DwellBars == dwell`. Not a range. Not three engines. Saved children with `dwell: 1` vs `2` vs `3` are different identities so a later backtester can compare them.

No Steps path filters. No `MinStepDelta` on this kind.

**N** is independent of `dwell` (§6).

---

## 6. Shared lifespan N (not Star age)

Each clause has its own integer `N >= 1`.

Exit on bar index `E` of the **event** series (`ConfirmedAt` / zone exit):

- `E` **is** valid (`age 0` — confirmation bar).
- Valid indices: `E, E+1, …, E+N` inclusive (N+1 bars).
- Consumer last-eligible index `T` on **that same series**:

`0 <= T - E <= N`

`N` is not dwell, not extreme-to-exit duration, not `searchBars`.

No `exitAgeMin` / `exitAgeMax`.

The detector does not take Star id. A Star is mapped to `T` as in §3.1. Any later consumer uses the same map: `T = latestCloseIndex(eventCloses, consumerCloseTime)` with the consumer’s close clock (for a Star: `M15.CloseTime`).

### 6.1 Cross-timeframe consumers

If the clause `interval` is `1h` and the consumer is a 15m Star, **do not** use 15m bar indices.

1. Event lives on the 1h series.
2. `T` = last 1h bar with `CloseTime <= M15.CloseTime`.
3. `E` = 1h exit index.
4. Test `0 <= T - E <= N` in **1h** bars.

If that 1h bar is missing → unavailable.

---

## 7. Extreme Steps

Longer recovery/unwind **measurements** from extreme to exit. **Does not** use Fast `dwell`.

Path indices `iExt … iExit`. Values `x[k]`. Sign `s`: bull `+1`, bear `-1`. `d[k] = s * (x[k] - x[k-1])` for `k > iExt`.

| Field | Definition | Unavailable |
|-------|------------|-------------|
| `DurationBars` | `iExit - iExt` | never if complete |
| `NetProgress` | `s * (x[iExit] - x[iExt])` | never if complete |
| `PathLength` | `sum_{k=iExt+1..iExit} \|x[k]-x[k-1]\|` | never if complete |
| `Efficiency` | `NetProgress / PathLength` | if `PathLength == 0` (not 0) |

### 7.1 Min-run

Vs `PauseSlope` `p`:

- recovery: `d[k] > p`
- pause: `-p <= d[k] <= p`
- retrace: `d[k] < -p`

**StepCount:** recovery runs with `sum(d) >= MinStepDelta` (reset on new extreme).

**PauseCount:** pause runs between recovery runs, or after first recovery before exit. Leading pauses after extreme **not** counted.

**RetracementCount:** retrace runs with `sum(-d) >= MinRetraceDelta` that do not make a new extreme.

### 7.2 Slowdown / reaccel

On recovery bars, `a[k] = |x[k]-x[k-1]|`.

Slowdown: ≥ 2 consecutive recovery steps, strictly decreasing `a`. Equal `a` breaks.

Reaccel: ≥ 2 consecutive, strictly increasing `a`.

`SlowdownBars` / `ReaccelBars` = longest such run lengths. None ⇒ **0**, available. Not membership gates. Pauses break runs.

### 7.3 Steps JSON (identity)

UI insert must persist `minStepDelta`, `pauseSlope`, `minRetraceDelta`. Omitted on a saved child → validate **error**.

Suggested first insert (not a hidden engine default): `minStepDelta = 1.0`, `pauseSlope = 0.15`, `minRetraceDelta = 1.0`. Require `pauseSlope < minStepDelta`.

### 7.4 Optional post-exit slope (Steps only)

Not a filter. Optional `postExitBars` `n`. Needs `n` closed event-TF bars after `E` with `CloseTime <= consumerCloseTime`. Else measurement unavailable.

`PostExitSlope = s * (x[E+n] - x[E]) / n`.

---

## 8. Search bound (not identity)

`searchBars` is how far **back from `T`** the consumer’s Evaluate/Explain may scan to **find** a complete episode. It is not `N`, not dwell, not the event id.

Suggested (UI insert, persisted in JSON):

- Fast: `searchBars >= N + dwell + 2` (lifespan + exact inside bars + one outside bar for entry).
- Steps: operator-chosen; must cover the path the operator cares about plus `N`. V1 does not freeze a 20-bar identity.

If the search window is shorter than `searchBars`, or left edge is already **inside** the zone so entry/extreme are unknown → **unavailable**.

If the window is complete and the covering set below is empty → **fail**.

### 8.1 Episode selection (normative)

Apply **independently** for Fast and for Steps.

Let `C` be the set of complete episodes on the event series that:

1. Match the clause type filters (Fast: `DwellBars == dwell`; Steps: complete exit of `direction`; no Fast dwell filter).
2. Have exit index `E` with **`0 <= T - E <= N`** (`T` is the consumer’s mapped index on **this** series).

**Select** the member of `C` with the **greatest `E`** (most recent exit among those still valid at `T`).

**Forbidden:** order all complete episodes by `E`, take the global latest, then test `N` and fail if that one has expired. An earlier episode still in `C` must win.

If `C` is empty and the search window is complete → **fail**.  
If two members of `C` share the same `E` → treat as a detector bug (one exit, one episode); fail closed (Evaluate error) if it occurs.

Every covering exit satisfies `T - N <= E <= T`. Older exits cannot be in `C`. `searchBars` exists so the **body** of those covering episodes (entry / extreme / path) is visible. If a covering exit is in range but its entry lies before the window (left edge inside) → **unavailable**, not a truncated Fast/Steps match.

Explain / chart use the selected episode’s record. Fast and Steps may select different `episodeId`, or the same by chance.

Validate: `searchBars >= N + 2`; Fast also `searchBars >= N + dwell + 2`.

---

## 9. Computation ownership

- `Row` stays scalar.
- Detector: pure function of closed RSX series + clause settings.
- Consumer maps time → index on that series.
- Browser does not detect.
- `candidate_geometry` unchanged.

---

## 10. Clause JSON and records

### 10.1 Extreme Fast

```json
{
  "kind": "rsx_extreme_fast",
  "interval": "15m",
  "direction": "bull",
  "dwell": 2,
  "n": 8,
  "searchBars": 16
}
```

Validate: `dwell ∈ {1,2,3}`, `n >= 1`, interval/direction as below. `Bound` stays `0`.

`key()`: `fast:{interval}:{direction}:{dwell}:{n}`

`clauseLabel` example: `15m Extreme Fast dwell 2 N 8`.

### 10.2 Extreme Steps

```json
{
  "kind": "rsx_extreme_steps",
  "interval": "1h",
  "direction": "bear",
  "n": 8,
  "searchBars": 40,
  "minStepDelta": 1.0,
  "pauseSlope": 0.15,
  "minRetraceDelta": 1.0
}
```

`key()`: `steps:{interval}:{direction}:{n}`

`clauseLabel` example: `1h Extreme Steps N 8`.

Pictures/histograms for these kinds are **not** required in V1.

### 10.3 Shared validate

- `interval` ∈ {`15m`,`1h`,`4h`,`1d`}
- `direction` ∈ {`bull`,`bear`}
- New fields `omitempty` so old children hash-stable
- Two clauses (Fast + Steps) in one definition are independent; Lens AND is Evaluate’s existing loop

### 10.4 Detector record (Explain / packer)

| Field | Fast | Steps |
|-------|------|-------|
| `version` | `rsx-extreme-fast-v1` | `rsx-extreme-steps-v1` |
| `interval`, `direction`, `n` | yes | yes |
| `dwell` | yes (exact) | no |
| `episodeId`, `zoneEntryAt`, `extremeAt`, `exitAt` | yes | yes |
| `dwellBars` | yes (equals `dwell` on pass) | recorded, not filtered |
| `durationBars` + path fields | optional/omit | yes |
| `validFromAt`, `validToAt` | open times of `E` and `E+N` | same |
| `settings` | echo | echo |

Timestamps = bar **open** times. Chart uses that interval’s containing candle.

### 10.5 Layers

1. Detector: events on the series (`complete` list / series unavailable).
2. Clause: type filter + `T` in lifespan → pass/fail/unavailable.
3. Explain: verdict + record of the selected event (empty record on fail/unavailable as needed).
4. Chart: same timestamps.

### 10.6 Direction vs Star side

Clause `direction` is RSX. Not `Row.Side`. Combine with `kind: "side"` if wanted.

### 10.7 Verdict table (per clause)

| Situation | Explain | `holds` |
|-----------|---------|---------|
| Source nil | Evaluate error | — |
| Series gap / `!ValueOK` / short search / left edge inside | unavailable | false |
| Duplicate `E` in covering set | Evaluate error | — |
| Complete search, covering set `C` empty | fail | false |
| `C` non-empty, selected greatest `E` | pass | true |

There is **no** “latest episode expired” fail. Expired later exits are simply not in `C`.

---

## 11. Missingness

- Forming bars never in series.
- Fast: `DwellBars != dwell` does not match that event; another episode in range may still pass.
- Steps: `PathLength == 0` ⇒ efficiency unavailable; episode may still pass.
- Invalid JSON: Evaluate/Explain **error**.
- Fast + Steps: two detectors, AND at Lens.

---

## 12. Future comparison (not authorized now)

`dwell` 1, 2, and 3 are three reproducible Fast settings. A later backtester may compare them on one strategy/population.

This revision does **not** authorize running that comparison, optimizing `N`, strategy code, or a backtester.

---

## 13. Acceptance criteria (implementation chapter)

1. Fast `dwell` 1, 2, 3: only exact match passes; other V1 dwells fail validate.
2. Fast and Steps in one clause list: independent covering-first selection; AND membership; may select different `episodeId`.
3. Each has its own `N`; confirmation/exit bar included; `E` through `E+N` included; `T = E` passes; `T = E+N+1` fails.
4. Overlapping lifespans: later exit expired, earlier exit still in `C` → pass on the earlier event. Must not fail because the later exit is outside `N`.
5. Consumer on another TF: timestamps / `latestCloseIndex` on the **event** series; no mixed bar indices.
6. Left-edge inside → unavailable; complete empty covering set → fail.
7. 30/70 equality; extreme ties earliest; extreme reset clears Steps counts; `Efficiency` unavailable on zero path.
8. Causal Star map uses 15m **close**, not `DecisionAt`.
9. Old child ids unchanged; changing Fast/Steps knobs changes id.
10. No Schema 3 / Matrix / Geometry / `candidate_geometry` edits.
11. No browser-side event detection.
12. Explain record timestamps equal detector timestamps.

---

## 14. Implementation boundary

**This document:** specification only.

**When implementation is named:** Fast + Steps detectors, `ClosedRSXSource`, Evaluate/Explain/HTTP, Microscope labels/records, optional chart marks from the same record.

**Deferred:** strategy, backtester, optimization, dwell 1/2/3 bake-off, RSX−signal, 50-cross/TV/fractal as this event, Steps min-duration disjointness, `ExitConfirmedAt`, Schema bake, Simulate.

---

## 15. Unresolved (do not invent)

1. **Kline handle for HTTP Evaluate.** Tests use `history.db` `loadClosedRange`. Production `loadLens` has no series. Must reuse Schema 3 RSX math, not a second engine.
2. **Jurik warmup.** Any `!ValueOK` in the search window → unavailable.
3. **Chart primitive host.** Record required. LWC marks vs Microscope-only is an operator call at implementation start.
4. **Default `searchBars` for Steps** when the UI first inserts a clause. Not event identity. Must be persisted. Not frozen here as 20.

---

## 16. Assumptions

- Engine intervals: `15m` / `1h` / `4h` / `1d`.
- Open-time identity matches `DecisionAt` / fact `AnchorAt`.
- Fast V1 dwell domain `{1,2,3}` only; widening the domain is a new detector version.
- `PauseCount` leading-pause exclusion is Steps V1 law; change ⇒ new `rsx-extreme-steps-v1` version string.
- Overlap Fast ∩ Steps on a short poke is allowed in V1.
