# Strategy Lab — Study V0-A

**Research process specification.** Operator accepted and frozen **STRATEGY-LAB-STUDY-V0-A**. Not implemented. Does not authorize V0-B (runner) or V0-C (Compare charts).

Lens, Compare, B1/B1.1, B2, C1/C1.1 stay as frozen/accepted. Overlay lifecycle stays parked.

Related: [PRODUCT.md](PRODUCT.md) (modes), [DATA.md](DATA.md) (causal snapshot clock), [EVENT_DICTIONARY.md](EVENT_DICTIONARY.md) (direction `d`). Evaluator: `forecast/starlens`. Snapshot: `market/star_snapshot.go`.

**Status:** accepted / frozen (specification). Implemented: no. Tested: n/a (docs). V0-B and V0-C not authorized.

---

## Corrections to the planning prompt

These override the prompt where it conflicted with audited code.

1. **Do not use `bar.closeTime <= decisionAt` as the HTF rule.** Lens `DecisionAt` / Schema 3 `ConfirmedAt` is the Star **15m open** (`projectStar`). HTF (and Daily) visibility uses the Star **15m close**: `readCausalTF(series, M15.CloseTime)` with `tf.CloseTime <= starClose`. Applying `closeTime <= decisionAt` would exclude the 15m Star bar itself (its close is after the open).
2. **Population A is not a status clause.** B1 `target_first` is only `{ kind: "r", level: 1, state: "reached" }` (`vsStopRecipe` in `web/ui/star-lens-panel.js`). Keep it that way. Do not add `STOP_FIRST` exclusion to A unless a later recipe change is accepted.
3. **Catalog labels and paint colors are not identity.** Operator “middle orange line of the Volume RSI EMA5 channel” is **`ChanMid`**, not `Ema5`. `Ema5` is the underlying Volume RSI EMA5. The channel midline is `SMA(24)` of that series (`core/nodes/wozduh.go`, `wozduhChannelPeriod = 24`).
4. **Aligned-4 is VWEMA slope, not the orange midline.** `M15.Slope` is VWEMA. Orange-mid slope IDs are `M15.MidSlope`, `H1.MidSlope`, `H4.MidSlope`, `D1.MidSlope`.
5. **Compare does not restrict Discovery.** `Compare` requires equal `Provenance` and reports Discovery/Holdout counts (`PeriodCounts`, wall `market.DiscoveryHoldoutAt`). Membership may still contain Holdout. The study runner must intersect Discovery itself.
6. **Existing `DisplayHistogram` is not the study.** `forecast/starlens/histogram.go` bins one `NumberPicture` for Lens chrome. It is not A/B quantile research and must not be reused as the result schema.
7. **Matrix neighbor IDs are not the named-pair study.** `M15H1OrangeMid` is a stored **level gap**. Pair analysis of 15m vs 1h **MidSlope** is computed from two Schema 3 fields.
8. **30m is not in Schema 3.** Do not put 30m in the V0 field list.
9. **Holdout, strategy, Simulate, agent, auto-Lens, Compare UI** remain out of V0-A and V0-B.

---

## 1. Product

Reusable **population research process**: given two saved Lens populations and a list of existing catalog field IDs, a future **Study Runner** (V0-B) produces one compact **Study Result**. Adding an existing indicator or timeframe is a new definition, not a new pipeline.

| Component | Role now | V0 |
|-----------|----------|-----|
| Lens | Define/save populations (AND of clauses) | Unchanged |
| Compare | A/B membership + outcome pictures | Unchanged in V0-A/B. V0-C may **paint** a result under Compare |
| Study definition | What to measure | This document |
| Study runner | Distributions, pairs, candidates | V0-B only |
| Research agent | Interpret the result | Not V0 |

The runner is **generic** over certified continuous field IDs. It does not know “Volume RSI EMA” except as IDs in the definition.

One calculation, two later consumers: Compare charts (V0-C) and an optional agent. Neither recomputes indicators.

---

## 2. Provenance (verified)

Certified research picture (`forecast/starlens/population.go`):

| Artifact | Digest / commit |
|----------|-----------------|
| Schema 3 | `Schema3Digest` `934e2e0d…eee7`, commit `975da0d` |
| Matrix | `MatrixDigest` `8c08c2a6…c3ec8a`, commit `0389023` |
| Outcome | `OutcomeDigest` `6a11ed61…cfe62`, buffer ATR `0.15` |
| Universe | `UniverseStars` = 8783 |

Attach identity: Schema 3 / Matrix row `ConfirmedAt` and `Side` must match the outcome row (`AttachCoordinates`).

**Discovery wall:** `market.DiscoveryHoldoutAt = 1767225600000` (2026-01-01 00:00 UTC). Built-in `source:discovery` is `DecisionAt < wall` (`server/star_lens_api.go`). Holdout is `>= wall`.

**Compare failure (reuse):** `starlens: provenance differs` → UI “different research dataset”. Study uses the same equality: `a.Provenance != b.Provenance` is invalid.

Study **additionally** requires:

- Both snapshots `compareEligible` (existing Compare rules: not retired, matrix provenance when clauses need it).
- After Discovery intersect, both sides have members.
- If A/B provenance does not match the certified Schema 3 + Matrix + Outcome digests on the running store, fail closed.

---

## 3. Cohort recipes (frozen recipes, not counts)

Counts **2,988** and **2,912** are Evaluate observations on one Discovery picture. They are **not** identity.

### Shared

- Same `Provenance` (Schema 3 + Matrix + Outcome).
- Study analysis set = members with `DecisionAt < DiscoveryHoldoutAt`.
- `r1DistancePercent >= 0.005` (UI 0.5%). Stored fraction: `StopDistance / EntryPrice` (`FieldR1DistancePercent`). Missing entry or stop → `OK` false → clause fails (`r1_distance_test.go`).

### Population A — Target first

Existing B1 `target_first` at 1R **plus** B2 distance:

```text
REvent(1, "reached")
Continuous("r1DistancePercent", ">=", 0.005)
```

No status clause. Stars that reached 1R and later (or also) carry `STOP_FIRST` remain in A if the outcome file marks `R1 == Reached`. That is existing R-state semantics (`outcome_test.go` counts `STOP_FIRST && R1 == Reached`).

### Population B — Stop first

Existing B1 `stop_before` at 1R **plus** B2 distance:

```text
Status("stop first")          // stored STOP_FIRST
REvent(1, "not_reached")      // NotReachedValidR only; NoR does not pass
Continuous("r1DistancePercent", ">=", 0.005)
```

`not_reached` is **not** “hit flag false”. Undefined R (`NoR`) fails the clause (`TestUndefinedRIsNotNotReached`).

### Identity

When saved, A and B are **immutable snapshot IDs** (`Population.ID` / `ChildID`). The study definition stores those IDs, not the counts.

### Provenance / Discovery failure

| Condition | Behavior |
|-----------|----------|
| Provenance A ≠ B | Fail. Same message family as Compare. |
| Snapshot missing / retired | Fail. |
| Coordinates not attached | Fail (`requireCoordinatesAttached`). |
| Holdout members present | **Drop** them; warning `holdoutDropped` with count. Do not fail solely for this. |
| After drop, A or B empty | Fail. |
| A∩B nonempty | Warning `overlap`; still run. (Recipes above should be disjoint; overlap is a data/recipe bug to report.) |

Do not redefine R / status / stop semantics.

---

## 4. Measurement audit — Volume RSI EMA5 **orange midline**

### Identity (verified)

First study series: **orange middle of the Volume RSI EMA5 channel**, not the EMA5 line, not VWEMA, not EMA12.

| Layer | EMA5 (not first study) | Orange midline (first study) |
|-------|------------------------|------------------------------|
| Live slot | `SlotWozduhVolRsiEma5` | `SlotWozduhVolRsiEma5ChanMid` |
| Compute | EMA5 of volume RSI | `SMA(24)` of that EMA5 (`wozduhChannelPeriod`) |
| Snapshot column | `starSeries.ema5` | `starSeries.mid` |
| Struct | `Ema5`, `Ema5Slope`, `Ema5Accel` | `ChanMid`, `MidSlope`, `MidAccel` |
| Catalog IDs | `M15.Ema5` … | `M15.ChanMid`, `M15.MidSlope`, `M15.MidAccel` … |
| Microscope | `*.ema5` | `*.orange` / “Orange midline” (`server/star_inspection.go`) |
| Catalog display | family `EMA`, label `EMA5` | family `Orange`, unit `price` (same **wrong** unit; oscillator domain), labels `Orange mid` / `Orange-mid slope` / `Orange-mid acceleration` |

Channel upper/lower (`ChanUp` / `ChanDn`) and width are **not** the first study.

**EMA5, EMA12, VWEMA, RSI close, RSX** stay out of the first definition. They are later `fields` lists on the same contract.

### First-study field catalog (Schema 3, all four TFs)

| Field ID | TF | Measurement | Stored | Missing |
|----------|----|-------------|--------|---------|
| `M15.ChanMid` | 15m | Level | yes | `Present` false or non-finite (`finiteObs` with `p`) |
| `M15.MidSlope` | 15m | Slope | yes | `!Present \|\| !MidSlopeOK` |
| `M15.MidAccel` | 15m | Accel | yes | `!Present \|\| !MidAccelOK` |
| `H1.ChanMid` | 1h | Level | yes | same pattern on `H1` |
| `H1.MidSlope` | 1h | Slope | yes | / **1h bar** |
| `H1.MidAccel` | 1h | Accel | yes | / **1h bar²** |
| `H4.ChanMid` | 4h | Level | yes | |
| `H4.MidSlope` | 4h | Slope | yes | |
| `H4.MidAccel` | 4h | Accel | yes | |
| `D1.ChanMid` | 1D | Level | yes | Daily walk; same `StarTF` flags |
| `D1.MidSlope` | 1D | Slope | yes | |
| `D1.MidAccel` | 1D | Accel | yes | |

**Acceleration is in the first study** for the midline: `slopeAccel(s.mid, i)` — same discrete second difference as other projected lines.

Lens already accepts these IDs (`RawObservations` → `schema3IDs`).

### Daily availability (certified file, counted)

Frozen `research/starstop/star_snapshot_v3.json` (8783 Stars), orange-mid flags:

| TF | Present | ValuesOK (includes ChanMid finite with VWEMA/channel) | MidSlopeOK | MidAccelOK |
|----|---------|------------------------------------------------------|------------|------------|
| M15 | 8783 | 8783 | 8783 | 8782 |
| H1 | 8783 | 8783 | 8782 | 8782 |
| H4 | 8782 | 8782 | 8782 | 8781 |
| D1 | 8782 | 8782 | 8778 | 8777 |

Daily orange midline **is in Schema 3** with nearly full coverage. An older Wozduh audit that excluded Daily does **not** apply to this artifact. Missing D1/H4 rows stay `OK` false in the study; they are not zeros.

`ChanMid` OK is tied to `Present` + finite value (`appendTF` uses `finiteObs(name+".ChanMid", tf.ChanMid, p)`), not a separate `ChanMidOK` flag. Level missing follows `Present` / non-finite. Slope/accel use `MidSlopeOK` / `MidAccelOK`.

### Slope and acceleration math (verified)

Orange midline uses `slopeAccel(s.mid, i)` (`readStarTF`). Same helper as other lines:

```text
slope[i] = x[i] - x[i-1]          // needs i>0 and finite x[i], x[i-1]
accel[i] = x[i] - 2*x[i-1] + x[i-2]  // needs i>1 and three finite samples
```

One closed bar of the **native** series. Not a fitted regression, not annualized, not comparable across TFs as raw numbers.

Positive slope: line higher than previous native bar. Positive accel: slope increased (discrete second difference). **Side alignment is valid for both.**

Warmup: slope missing on the first bar of the replay window; accel missing on the first two. `OK` false is missing, not zero (`Observed`).

### Optional Matrix fields (not required for the first midline study)

Stored **level** gaps: `M15H1OrangeMid`, `H1H4OrangeMid`, `H4D1OrangeMid`. No midline-slope gaps. No 15m–1D or 1h–1D orange-mid gap in the frozen 49-relation matrix.

### Causality (verified)

| Series | Bar selection |
|--------|----------------|
| 15m | The Star bar: `readStarTF(m15, starIndex)`. `OpenTime` = `ConfirmedAt` = Lens `DecisionAt`. Values are that **closed** 15m bar. |
| 1h, 4h | `readCausalTF(series, local.CloseTime)`: latest index with `close[i] <= M15.CloseTime`. Errors if a closer bar was skipped or `CloseTime > starClose`. |
| 1D | Same helper: `readCausalTF(daily, row.M15.CloseTime)` in `ExtractStarSnapshotsV3`. |

All four TFs share **`latest close <= Star 15m close`**. The 15m **open** is not the HTF visibility test (`ExtractStarSnapshotsV3` comment). Forming HTF bars are not in Schema 3.

**Unresolved:** whether every production `star_snapshot_v3.json` row was built with this extractor (certified digest says yes for the frozen file). The runner **reads stored Schema 3**, it does not re-walk candles in V0-B.

---

## 5. Study definition contract

**Version:** `study-definition.v0`

The runner must not special-case the orange midline. First study is one instance of this schema.

```text
study-definition.v0
  id                  string          # optional human slug
  name, description   string
  version             "study-definition.v0"
  aSnapshotId         string          # immutable Population.ID
  bSnapshotId         string
  provenance          Provenance      # must match both snapshots
  split               "discovery"     # only legal value in V0
  fields              []string        # catalog Field IDs
  timeframes          []string        # informational; IDs already encode TF
  pairs               []{ x, y }      # two field IDs, same measurement kind
  measurements        []"value"|"slope"|"accel"  # documentation; IDs win
  transforms
    sideAlign         bool            # apply to slope and accel IDs
    withinTfQuantile  bool
  analysis
    quantileCount     int             # default 5, allowed 4..10
    minBinN           int             # default 50
    maxUnivariateCandidates int       # default 12
    maxPairCandidates int             # default 6
    uncertainty       "wilson95"      # only legal value in V0
```

### Initial timeframe set

`15m`, `1h`, `4h`, `1D` (catalog group label for daily is `Daily`; ID prefix `D1.`).

### Initial named pairs (configuration)

Pairs are **the same measurement on two TFs**, using **orange-mid slope** for the first study. Value and accel pairs are legal later by listing other ID pairs.

| Pair | Field X | Field Y |
|------|---------|---------|
| 15m–1h | `M15.MidSlope` | `H1.MidSlope` |
| 15m–4h | `M15.MidSlope` | `H4.MidSlope` |
| 15m–1D | `M15.MidSlope` | `D1.MidSlope` |
| 1h–4h | `H1.MidSlope` | `H4.MidSlope` |
| 4h–1D | `H4.MidSlope` | `D1.MidSlope` |
| 1h–1D | `H1.MidSlope` | `D1.MidSlope` |

Adding `1h–1D` does not need a new engine. Do **not** auto-add value×slope×accel×TF lattices.

Unknown field ID → fail that field with a warning; do not abort the whole study unless **all** fields fail.

---

## 6. Transformations (proposed contract)

### Side alignment (matches existing `same_direction` sign)

Star side: `up` → `+1`, `down` → `-1`, else missing.

```text
aligned = sideSign * raw
```

Apply to **slope and accel** IDs when `sideAlign` is true. **Do not** side-align **ChanMid** (level is not a direction).

Existing Lens `same_direction` is `aligned > 0` only (zero and missing fail). The study keeps **signed** `aligned` for distributions. Report also a 3-way coarse class for slope/accel: `against` (`aligned < 0`), `flat` (`aligned == 0`), `with` (`aligned > 0`). Zero is rare for floats; still count it. Do not invent a “near zero” epsilon in V0 unless a later definition sets `flatAbsBound`.

### Within-TF quantile / rank

For each field ID, on **pooled Discovery A∪B** observations with `OK` true:

- Sort unique? No: empirical quantiles on the **aligned** series if side-align applies, else raw.
- Edges: `quantileCount` interior cuts (for 5 bins: 20/40/60/80 percentiles), matching the **method** of discovery slices (`market/star_discovery.go`: five slices, missing is not a slice) but **refit on A∪B**, not on Universe Discovery and not reused as named regions.

Keep **raw** (or aligned) values in summaries: min, p25, median, p75, max.

**Do not** compare raw `H1.MidSlope` to `D1.MidSlope` as the same scale. Pair cells use **each TF’s own** quantile index.

---

## 7. Analysis rules (protocol)

Order is mandatory:

1. Validate snapshots, provenance, Discovery intersect.
2. Validate field IDs exist in `continuousIDs`; collect missing rates.
3. Univariate **value** (raw) per requested value ID, all TFs.
4. Univariate **side-aligned slope** per slope ID.
5. Univariate **side-aligned accel** per accel ID (midline: included).
6. Pooled within-field quantile edges; A/B counts and **shares** per bin.
7. Named pair tables: quantile-index of X vs quantile-index of Y; cell `n`, `nA`, `nB`, A-rate.
8. Candidate list (below). No other combinations.
9. Compact result.

**Forbidden:** Cartesian product of all fields × all bins × all TFs; auto thresholds such as `slope > 0.3`; auto `SaveChild`; Holdout fitting.

### Denominators (freeze)

Let `A`, `B` be Discovery-restricted membership sets.

- **Baseline target-first rate:** `p0 = |A| / (|A| + |B|)` if A∩B empty; if overlap, `p0 = |A| / |A ∪ B|` and warn.
- **Bin share A:** `nA_bin / |A_obs|` where `A_obs` is A with that field `OK` (missing excluded from share denominator; missing counted separately).
- **Slice target-first rate:** `p = nA_slice / n_slice` with `n_slice = nA_slice + nB_slice` (overlap: unique Stars in the slice).
- **Lift:** `p / p0` when `p0 > 0`. Also report **A retained** `nA_slice / |A|` and **B retained** `nB_slice / |B|` (coverage vs quality).
- Filtering **cannot increase** `|A|`. Success is higher `p` and lower `|B|` retained, with usable `|A|` coverage.

### Uncertainty

Wilson score interval, 95%, on `p` with `n = n_slice`. Report `pLo`, `pHi`. A candidate with `n_slice < minBinN` is listed only under warnings, not as a candidate.

### Candidate selection (deterministic, no search saga)

Univariate: among bins (and the three slope classes `with` / `against` / `flat`) with `n_slice >= minBinN`, rank by `lift` descending, then by `nA_slice` descending. Keep at most `maxUnivariateCandidates`.

Pairs: among cells with `n_slice >= minBinN`, same rank, keep at most `maxPairCandidates`.

Do not emit a Lens clause object. Emit interval bounds (raw or aligned, and quantile index) so a human can later type a Lens continuous clause.

### Accepted interpretation safeguards (V0-B, not spec changes)

1. **Quantile algorithm.** V0-B must pick one deterministic percentile method, document it in the result, and unit-test edges (ties, n < quantileCount, all-equal). Do not search algorithms against cohort lift.
2. **Pair cells** are conditional A/B distributions on two quantile indices. They are not proof that two timeframes add independent predictive information.
3. **Candidates.** Rank may use lift, but reports and later charts must keep **A retained** and **B retained** prominent. A high-lift bin with tiny `nA_slice` is not a useful condition.

A weak or inconclusive first result is a valid outcome if the measurements and protocol were followed. Do not retune the methodology to force an attractive table.

---

## 8. Study result contract

**Version:** `study-result.v0`

Must be compact (thousands of Stars stay in Go). Suitable for V0-C charts and a later agent.

### Identity

- `definitionVersion`, definition hash or verbatim definition
- `aSnapshotId`, `bSnapshotId`
- `provenance`, `split: discovery`, `holdoutAt`
- `schema3Digest`, `matrixDigest`, `outcomeDigest` as executed
- `nA`, `nB`, `nOverlap`, `holdoutDroppedA`, `holdoutDroppedB`
- `executedAt` (clock metadata only; not used as causality)

### Per field

- `fieldId`, `timeframe`, `kind` (`value` \| `slope` \| `accel`)
- `nOk`, `nMissing` (A and B separately)
- summary: min, p25, median, p75, max on pooled OK (aligned if applicable)
- `quantileEdges` (raw/aligned units)
- bins: `{ lo, hi, nA, nB, shareA, shareB, p, lift, pLo, pHi }`
- slope/accel extra: counts for `with` / `against` / `flat`

### Pairs

- `xField`, `yField`
- `quantileCount × quantileCount` cells: `nA`, `nB`, `p`, `lift`, `n`

### Candidates

- `kind`: `univariate` \| `pair_cell`
- field(s), interval or quantile indices
- `nA`, `nB`, `shareA`, `shareB`, `p`, `p0`, `lift`, `pLo`, `pHi`
- `aRetained`, `bRetained`

### Warnings

Missing fields, `n < minBinN`, provenance, causal/OK gaps, unsupported IDs, overlap, holdout dropped, empty bins.

No per-Star arrays.

---

## 9. Extension and versioning

| Change | How |
|--------|-----|
| New Schema 3 / Matrix scalar | Add field IDs to `fields` |
| New TF already on Schema 3 | Add IDs / pair rows |
| New named pair | Add `{x,y}` |
| New criterion (e.g. 2R) | New **cohort** snapshots via Lens; not a runner feature |
| Quantile count | `analysis.quantileCount` |
| New **time semantics** (pre-Star window, multi-bar event) | **New** definition version with its own causal rule. **Not V0.** |

Bump `study-definition.v0` → `v1` only when the schema keys change. Adding IDs does not bump the version.

Definition vs result stay two documents. Re-run is a new result on the same definition if data digests are unchanged; if digests change, the result must record the new digests (not silently compared to the old one).

---

## 10. Explicit exclusions

- Holdout analysis, strategy, Simulation, ExecutionPolicy
- Autonomous agent / token-heavy Star dumps
- Automatic Lens children
- Compare redesign (V0-C is paint-only, later)
- 30m, Aligned-5
- Pre-Star windows, N-bar features, event-in-window
- Recomputing Wozduh from candles in the runner
- Frontend indicator math
- Treating catalog unit `price` as true for ChanMid
- Treating `M15.Ema5` or `M15.Slope` as the orange midline
- First-study expansion to EMA5, EMA12, VWEMA, RSI close, RSX, or channel width
- Histogram overlay UI (unauthorized until V0-C is named)

---

## 11. First study instance (configuration, not a second product)

After V0-A acceptance, the first V0-B run should use:

- Saved A/B snapshot IDs (recipes in §3), Discovery intersect
- `fields`: the twelve orange-midline IDs in §4 (`ChanMid` / `MidSlope` / `MidAccel` × four TFs)
- `pairs`: the six slope pairs in §5
- `sideAlign: true`, `withinTfQuantile: true`, `quantileCount: 5`

---

## 12. Proven facts vs unresolved

**Proven**

- `ChanMid` / `MidSlope` / `MidAccel` stored on M15, H1, H4, D1 Schema 3; D1 Present 8782/8783; MidAccelOK 8777; same `slopeAccel` formula
- Causal HTF/D1 = latest close ≤ 15m close
- B1/B2 clause shapes; `r1DistancePercent` storage; `not_reached` ≠ `NoR`
- Compare provenance equality; Discovery wall; `same_direction` sign convention
- EMA12 has no stored accel
- Matrix orange-mid gaps (`M15H1OrangeMid`, …) are levels, adjacent TFs only

**Unresolved (do not invent)**

- Exact chart hex vs “orange” paint token: microscope label is “Orange midline”; operator confirmed the channel middle, not EMA5
- Exact percentile algorithm (type 7 vs midrank) for quantile edges — V0-B must pick one and test it; not specified in frozen Go discovery beyond “20/40/60/80 percent ranks”
- Whether saved A/B snapshots in the operator’s terminal are children of `source:discovery` or of Universe (runner must Discovery-filter either way)
- Statistical power of Wilson vs other intervals — Wilson is the V0 choice, not a claim of optimality

---

## 13. V0-B / V0-C (not authorized)

**V0-B:** Implement the runner against this contract. No new Lens clauses. No Compare chrome.

**V0-C:** After a real result exists, paint that JSON under Compare. Charts do not calculate.

Wait for explicit approval before V0-B.
