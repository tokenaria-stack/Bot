# Strategy Lab — Study definition geometry.v1 (Discovery orange × RSX correlation)

**Status:** operator accepted / frozen as specification (**STRATEGY-LAB-STUDY-GEOMETRY-V1**). Implemented: no. Tested: n/a (docs). Not a Lens condition. Git SHA pending the operator’s freeze commit.

Does **not** authorize a Go runner, heatmap UI, V0-C, Holdout, outcome analysis, or catalog scan.

Does **not** modify frozen `study-definition.v0`–`v4` or existing orange-midline / V4 artifacts.

Related: [STUDY-V0-A.md](STUDY-V0-A.md) (population, causal clock, catalog identity), [RESEARCH-ARCHITECTURE-V1.md](RESEARCH-ARCHITECTURE-V1.md) (named questions, fail-closed versions), [RSX-ORANGE-RESIDUAL-ANALYSIS.md](RSX-ORANGE-RESIDUAL-ANALYSIS.md) (429 residual is a different population).

**Question:** On certified Discovery unique Stars (A∪B after the Discovery wall), do the eight listed RSX coordinates largely describe the same **state geometry** as the eight listed orange-midline coordinates, or do they retain independent multi-timeframe structure?

This is **structure across Stars**, not a time-series correlation, not Target-first prediction, and not the 429-Star orange residual parent.

---

## Corrections to the planning prompt

These override GPT’s draft where it conflicted with audited code or the agreed verdict.

1. **M15 RSX catalog IDs are not `RSX.Value` / `RSX.Slope`.** Schema 3 / `ResearchCatalog` identity is `RSX` (15m value) and `RSXSlope` (15m slope). HTF IDs are `H1RSX.Value`, `H1RSX.Slope`, `H4RSX.Value`, `H4RSX.Slope`, `D1RSX.Value`, `D1RSX.Slope`. Invented aliases are invalid.

2. **“Discovery unique Stars” is not every Star before the wall.** V0-A: analysis set = **saved snapshot members** with `DecisionAt < DiscoveryHoldoutAt`. Universe Discovery (~7862) includes Stars that fail A/B recipes (distance, R-state, etc.). This study uses the **unique A∪B Discovery pool** from the same certified snapshots as orange-midline V0. Expected order of magnitude: 5335 unique refs if overlap stays 0 and holdout drops match V0 (counts are observations, not identity).

3. **A/B membership defines the pool, not two correlation matrices.** Do not compute or store Target-first / Stop-first rates. Do not split Pearson/Spearman by cohort in this version. Unique identity is `StarRef` `(index, decisionAt, side)` with the existing `uniqueDen` / unique-pool rule.

4. **Do not call `RunStudy` quantile / candidate / Wilson machinery for this result.** Architecture V1: new capability → **new definition `version`**. V0–V4 remain quantile occupancy and A/B. Geometry.v1 **reuses** attach, provenance, Discovery intersect, catalog `Number`, unique refs. It does **not** add a second ingress or a second coordinate table. It does **not** stuff Pearson into `study-definition.v0`.

5. **Causal HTF rule is V0-A, not `closeTime <= decisionAt`.** `DecisionAt` is the Star 15m **open**. HTF/Daily visibility is `tf.CloseTime <= star 15m CloseTime` (`readCausalTF`). Coordinates come from frozen Schema 3 / Matrix; the study must not recompute indicators.

6. **`sideAlign` is frozen `false`.** V0 orange used `true` for slope/accel because A/B was trade-relative. This question is **market-state** geometry at the decision point (long and short Stars together). Side-aligning only slopes while leaving `ChanMid` unaligned would mix conventions. A later named study may request `sideAlign: true`; it is a different definition hash.

7. **ChanMid is not commensurate with RSX.** `ChanMid` is channel midline on the Volume RSI EMA5 channel (catalog family/unit as Schema 3), not a 0–100 RSX. Pearson of `M15.ChanMid` vs `D1.ChanMid` will largely reflect **shared price-level / era** across Stars, not “the same oscillator.” Interpretation of orange×RSX **level** pairs must say that. The primary geometry comparison is **MidSlope × RSX slope** and **within-family timeframe structure**. Do not log-transform or difference ChanMid in v1 (that would be a new named transform).

8. **Directional agreement is not RSX-only.** The prompt’s RSX four-TF codes omit orange MidSlope and same-TF orange×RSX sign agreement — those are required to answer the stated question. Pearson is not a substitute for sign tables.

9. **120 pairs are unordered `{i<j}` in definition field order.** A heatmap consumer may mirror the triangle. The result stores each unordered pair once, plus per-field coverage (diagonal n).

10. **No outcome, no residual 429, no Matrix extras, no Accel/Signal/MinusSignal, no 191-scan, no UI in this chapter.**

11. **`definitionHash` is SHA-256 of the exact frozen definition file bytes.** It is not `hashStudyDefinition` / `studyHashDTO` (V0–V4 semantic marshal). That function sorts `fields`, which would erase geometry.v1 pair-index identity, and it hashes quantile knobs this study does not have. V0–V4 keep their existing `definitionHash` meaning. Geometry.v1 does not add a second hash field (`definitionFileHash`) on the result. See §8.1.

---

## 1. Product

A versioned **geometry** study:

| Piece | Role |
|-------|------|
| Definition `study-definition.geometry.v1` | Named 16 IDs, snapshots, transforms, methods |
| Runner (not this chapter) | Pairwise Pearson/Spearman + sign tables in Go |
| Result `study-result.geometry.v1` | Compact coefficients, n, missingness, signs |
| Future paint | Consumer of the result only |

One definition family may later name a different 16-or-fewer field list. The runner is generic over the listed catalog IDs. This first instance is **orange midline × RSX**, not a catalog dump.

---

## 2. Provenance and population

Same certified picture as V0-A / orange-midline V0:

| Artifact | Rule |
|----------|------|
| Schema 3 | `Schema3Digest` `934e2e0d…eee7` |
| Matrix | `MatrixDigest` `8c08c2a6…c3ec8a` |
| Outcome | `OutcomeDigest` `6a11ed61…cfe62` (required for snapshot equality; **not analyzed**) |
| Snapshots | `aSnapshotId` `065186c7…a803`, `bSnapshotId` `408b8888…249a` (frozen orange-midline V0) |
| `split` | `"discovery"` only |
| Wall | `market.DiscoveryHoldoutAt = 1767225600000` |

**Membership algorithm (must match V0-B):**

1. Load snapshots; fail if provenance differs, retired, or not compare-eligible.
2. Require coordinates attached (`AttachFrozenCoordinates` / certified attach). Fail if Schema 3 / Matrix / Outcome identity mismatch.
3. Intersect each snapshot’s members with `DecisionAt < wall`. Count `holdoutDropped`. Do not fail solely because drops > 0.
4. After drop, empty A or empty B → fail.
5. Unique population = distinct `StarRef` in A∪B. Overlap → warning `overlap`; unique n deducts overlap (existing `uniqueDen`).
6. Each unique ref is **one observation**. Duplicate snapshot membership must not double-count.

**Forbidden populations:** residual parent cells `(3,1)`/`(4,1)`, Holdout-only, Universe-wide without snapshot recipes, hand-cut Lens children.

---

## 3. Exact 16 coordinates

Definition `fields` must be **exactly** this list, this order (canonical pair indexing). All IDs must exist in `ResearchCatalog()`.

**Orange midline (Schema 3)**

| Order | Catalog ID | Timeframe | Kind |
|------:|------------|-----------|------|
| 0 | `M15.ChanMid` | 15m | value |
| 1 | `H1.ChanMid` | 1h | value |
| 2 | `H4.ChanMid` | 4h | value |
| 3 | `D1.ChanMid` | 1D | value |
| 4 | `M15.MidSlope` | 15m | slope |
| 5 | `H1.MidSlope` | 1h | slope |
| 6 | `H4.MidSlope` | 4h | slope |
| 7 | `D1.MidSlope` | 1D | slope |

**RSX (Schema 3)**

| Order | Catalog ID | Timeframe | Kind |
|------:|------------|-----------|------|
| 8 | `RSX` | 15m | value |
| 9 | `H1RSX.Value` | 1h | value |
| 10 | `H4RSX.Value` | 4h | value |
| 11 | `D1RSX.Value` | 1D | value |
| 12 | `RSXSlope` | 15m | slope |
| 13 | `H1RSX.Slope` | 1h | slope |
| 14 | `H4RSX.Slope` | 4h | slope |
| 15 | `D1RSX.Slope` | 1D | slope |

Family sets (for pair `familyPair`):

- `orange` = indices 0–7  
- `rsx` = indices 8–15  

`familyPair` is `orange_orange` | `rsx_rsx` | `orange_rsx` (order of IDs does not change the label).

Display labels for a future matrix: catalog `Label` (e.g. `15m RSX`, `1h RSX slope`, `Daily midline slope`). IDs remain identity.

**Transforms**

```text
transforms.sideAlign          false
transforms.withinTfQuantile   false   # ignored; must be false or omitted; true → fail
```

Value extraction: `Row.Number(id)` as in `extractMembers`. Unavailable if unknown ID (definition fail), `!OK`, NaN, or Inf. **Never substitute 0.**

`fieldKind` for slopes uses existing `study_validate.go` (`leaf` suffix `Slope`, including `RSXSlope`).

---

## 4. Observation model

Let \(N\) = unique Star count after §2.

For unique Star \(s\) and field \(x\), \(X_s\) is defined iff `Number` is OK and finite.

**Pairwise-complete:** for unordered pair \((x,y)\),

- \(n_{xy}\) = number of unique Stars with both \(X_s\) and \(Y_s\) defined  
- \(n^{\mathrm{miss}}_{xy} = N - n_{xy}\)  
- Coefficients use only those \(n_{xy}\) Stars  

Do not reuse one global complete-case subset for all 120 pairs. Do not impute.

This is **across Stars at `decisionAt`**, one row per unique Star. It is not \(\mathrm{corr}(x_t, y_t)\) along BTC time.

---

## 5. Pearson

Sample product-moment on the pairwise-complete values:

\[
r_{xy} = \frac{\sum_s (X_s-\bar X)(Y_s-\bar Y)}{\sqrt{\sum_s (X_s-\bar X)^2 \sum_s (Y_s-\bar Y)^2}}
\]

Means and sums are over the \(n_{xy}\) complete pairs only. The \(n\) vs \(n-1\) variance convention **cancels** in \(r\); implement the formula above (or algebraically equivalent stable form). Range \([-1,1]\).

**Undefined** (`unavailable` reason, omit coefficient):

| Code | When |
|------|------|
| `n_lt_3` | \(n_{xy} < 3\) |
| `zero_variance_x` | \(\sum (X-\bar X)^2 = 0\) (exact) |
| `zero_variance_y` | \(\sum (Y-\bar Y)^2 = 0\) |
| `zero_variance_both` | both |

Do not emit `NaN` JSON numbers. Use `null` coefficient + `unavailable` string.

---

## 6. Spearman

1. Rank the \(n_{xy}\) \(X\) values with **midranks** for ties (average of occupied ranks). Same for \(Y\), independently.  
2. Pearson of the two rank series (same formula and undefined rules on ranks).  
3. If all X ranks equal → `zero_variance_x` (and analogously Y).

Spearman answers monotonic association; Pearson answers linear co-movement. Store both. Do not average them.

No p-values, no Fisher z, no bootstrap in this version.

---

## 7. Directional agreement (separate block)

Sign of a defined slope \(v\):

| Sign | Rule |
|------|------|
| `+` | \(v > 0\) |
| `-` | \(v < 0\) |
| `0` | \(v = 0\) exactly |

Missing stays missing. Do not fold `0` into `+`/`-`.

### 7.1 Neighbor 3×3 (required)

For each neighbor pair of **the same family**:

- RSX: (`RSXSlope`,`H1RSX.Slope`), (`H1RSX.Slope`,`H4RSX.Slope`), (`H4RSX.Slope`,`D1RSX.Slope`)  
- Orange: (`M15.MidSlope`,`H1.MidSlope`), (`H1.MidSlope`,`H4.MidSlope`), (`H4.MidSlope`,`D1.MidSlope`)  

For each pair, count unique Stars in the 3×3 of `{+,-,0}×{+,-,0}` plus `nBothOk`, `nMissing` (\(N - nBothOk\)).

Derived (from the 3×3, both signs in `{+,-}` only — **exclude zeros from the agreement ratio**, report zero counts beside it):

- `nAgree` = `++` + `--`  
- `nDisagree` = `+-` + `-+`  
- `nEitherZero` = cells involving `0`  
- `agreeShare` = `nAgree / (nAgree+nDisagree)` or unavailable if denominator 0  

### 7.2 Same-TF orange × RSX slope 3×3 (required)

For each TF: (`M15.MidSlope`,`RSXSlope`), (`H1.MidSlope`,`H1RSX.Slope`), (`H4.MidSlope`,`H4RSX.Slope`), (`D1.MidSlope`,`D1RSX.Slope`). Same 3×3 and derived shares as §7.1.

### 7.3 Four-TF sign codes (required, two families)

For orange MidSlope (4 IDs) and RSX slope (4 IDs), separately:

- A Star is **available** iff all four slopes are defined.  
- Code = concatenation of `{+,-,0}` in TF order M15, H1, H4, D1 (e.g. `+-+-`).  
- Store **observed codes only** (`n > 0`), sorted lexicographically, plus `nAvailable`, `nUnavailable = N - nAvailable`.  
- Do not emit 81 zero rows.

Do **not** merge these counts into Pearson/Spearman.

---

## 8. Definition contract — `study-definition.geometry.v1`

Unknown keys → fail. `version` other than this string → fail (V0–V4 parsers must keep rejecting it).

```text
study-definition.geometry.v1
  version            "study-definition.geometry.v1"
  name               string     # first instance: "discovery-orange-rsx-geometry"
  aSnapshotId        string
  bSnapshotId        string
  split              "discovery"
  fields             [16]string # exact IDs, exact order in §3
  transforms         { sideAlign: false }
  measurements       { pearson: true, spearman: true, directionalAgreement: true }
```

`measurements.*` must all be `true` for the first instance. A future definition may drop directional agreement only with a **new version string**, not a silent omit.

Optional `id`, `description`, `provenance` object: if present, must match certified store (same fail-closed as V4).

No `pairs` quantile list, no `parent`, no `analysis.quantileCount`, no `interactionBaselineKind`.

### 8.1 `definitionHash` (authoritative)

**Rule:** `definitionHash` = lowercase hex SHA-256 of the **exact byte sequence** of the frozen `study-definition.geometry.v1` JSON **file** that the runner read.

| Must | Must not |
|------|----------|
| Hash the bytes as stored / as read (`os.ReadFile` / equivalent) | Re-encode, pretty-print, compact, sort keys, or `json.Marshal` a DTO before hashing |
| Include whitespace, key order, and UTF-8 as in the file | Strip BOM as a silent repair (a BOM is a different file; reject or hash as-is only if the frozen file actually contains one — first instance must be UTF-8 **without** BOM) |
| Result `definitionHash` equals that digest | Call `hashStudyDefinition` / reuse `studyHashDTO` |
| Changing field order, snapshots, or any byte changes the hash | Apply `applyStudyDefaults` or sort `fields` for the hash |

**Why not V0–V4 `definitionHash`:** those results store SHA-256 of `json.Marshal(studyHashDTO)` after parse, with **sorted** `fields`/`pairs` and quantile analysis fields (`forecast/starlens/study.go` `hashStudyDefinition`). V4 additionally checks parent **`definitionFileHash`** = SHA-256 of parent def **file** bytes, as a *separate* field. Copying either convention blindly would be wrong: DTO hashing would not preserve listed field order; adding both `definitionHash` and `definitionFileHash` on geometry.v1 would be two interpretations of the same identity.

Geometry.v1 has one frozen definition file and no quantile DTO. File-byte identity is the single rule. V0–V4 artifacts are unchanged.

**Runner input:** the definition is a file path (or an in-memory buffer that **is** those file bytes in tests). Hash that buffer. Do not hash a reparsed struct.

**Result artifact freeze (later, not a second definition hash):** if a result JSON is frozen, its content identity is SHA-256 of **that result file’s** bytes. That value is not `definitionHash`. This spec does not require embedding `resultHash` inside the result body.

**Coefficient rounding** (§9) is serialization of the **result**, not part of `definitionHash`.

---

## 9. Result contract — `study-result.geometry.v1`

Preserve: definition identity, provenance, unique \(N\), field IDs, methods, coefficients, pair n, missingness, unavailable reasons, sign tables, deterministic order.

Do **not** store per-Star value arrays or copy Schema 3.

```text
study-result.geometry.v1
  version, name, definitionHash
  provenance          Schema3 / Matrix / Outcome digests
  aSnapshotId, bSnapshotId
  split               "discovery"
  nA, nB, nOverlap, nUnique, nHoldoutDroppedA, nHoldoutDroppedB
  transforms          { sideAlign: false }
  observationModel    "across_stars_at_decision"
  fields[]            { id, timeframe, family: orange|rsx, kind, nOk, nMissing }
  pairs[]             120 objects, i<j in fields order
  directional         §7
  warnings[]          holdoutDropped, overlap, conditional notes none
```

**Pair object**

| Field | Rule |
|-------|------|
| `x`, `y` | Catalog IDs, `index(x) < index(y)` in `fields` |
| `familyPair` | `orange_orange` \| `rsx_rsx` \| `orange_rsx` |
| `n` | pairwise-complete unique count |
| `nMissing` | `nUnique - n` |
| `pearson` | number or `null` |
| `spearman` | number or `null` |
| `unavailablePearson` | omitted or reason code |
| `unavailableSpearman` | omitted or reason code |

Coefficients: JSON numbers rounded for **result** serialization stability to **8 decimal places** (half away from zero). Tests compare unrounded compute with a tight epsilon. That rounding is not used in `definitionHash`.

**Compact example (illustrative numbers, not a run):**

```json
{
  "version": "study-result.geometry.v1",
  "name": "discovery-orange-rsx-geometry",
  "definitionHash": "<sha256>",
  "observationModel": "across_stars_at_decision",
  "nUnique": 5335,
  "fields": [
    {"id": "M15.ChanMid", "timeframe": "15m", "family": "orange", "kind": "value", "nOk": 5335, "nMissing": 0}
  ],
  "pairs": [
    {
      "x": "M15.MidSlope",
      "y": "RSXSlope",
      "familyPair": "orange_rsx",
      "n": 5330,
      "nMissing": 5,
      "pearson": 0.12,
      "spearman": 0.11
    }
  ],
  "directional": {
    "neighbor": [
      {
        "x": "RSXSlope",
        "y": "H1RSX.Slope",
        "nBothOk": 5330,
        "nMissing": 5,
        "cells": {"++": 0, "+-": 0, "+0": 0, "-+": 0, "--": 0, "-0": 0, "0+": 0, "0-": 0, "00": 0},
        "nAgree": 0,
        "nDisagree": 0,
        "nEitherZero": 0,
        "agreeShare": null
      }
    ],
    "sameTfOrangeRsxSlope": [],
    "fourTf": [
      {"family": "rsx", "nAvailable": 0, "nUnavailable": 0, "codes": [{"code": "+-+-", "n": 0}]}
    ]
  }
}
```

(`cells` keys are required in that nine-key set; zeros allowed.)

---

## 10. How to read the result (interpretation law, not software)

| Pattern | Reading |
|---------|---------|
| High \|ρ\| inside RSX values across TFs | Multi-TF RSX **level occupancy** (structure) |
| High \|ρ\| inside MidSlope across TFs | Orange slope cascade (structure) |
| High \|ρ\| MidSlope vs RSX slope, same TF | Shared **slope geometry** |
| Low \|ρ\| orange×RSX while RSX×RSX high | RSX internally consistent, **not** the same as orange |
| High ChanMid×ChanMid | Shared **level/era**, weak evidence for oscillator identity |
| Sign `agreeShare` high, Pearson modest | Directional cascade without linear magnitude lock |
| Opposite of residual-429 occupancy | Discovery-wide structure ≠ orange-cell mixture |

Do not treat |ρ| as a trading edge. Do not auto-threshold into Lens.

---

## 11. Compatibility with V0–V4

| Item | Action |
|------|--------|
| `study-definition.v0`–`v4` JSON | Unchanged; parsers keep rejecting `geometry.v1` |
| Frozen study JSON under `research/starstop/studies/` | Do not rewrite |
| `RunStudy` quantile path | Unchanged |
| Attach / catalog / Discovery / unique refs | Reuse |
| V4 parent / patterns | Not used |
| New CLI surface | Later implementation may add a command or a `kind` switch; must not change V0–V4 hashes |

First instance files (when implementation is authorized, not now):

- `research/starstop/studies/discovery-orange-rsx-geometry-v1-def.json`  
- `research/starstop/studies/discovery-orange-rsx-geometry-v1-result.json`  

---

## 12. Minimal tests (implementation stage)

1. Catalog: all 16 IDs resolve; unknown alias `RSX.Value` fails parse.  
2. Pair count: `C(16,2)=120`; order i<j matches `fields`.  
3. Unique refs: overlapping A/B member counted once.  
4. Pairwise n: Star missing only Y does not enter \(n_{xy}\) but remains in \(N\).  
5. Zero-fill forbidden: `OK=false` vs `Value=0` differ.  
6. Pearson: perfect linear \(y=a+bx\) → \(r=1\) (or \(-1\)); orthogonal synthetic → \(\approx 0\).  
7. Spearman: strictly monotone nonlinear \(y=x^3\) on a spread-x sample → \(\rho=1\), Pearson \(<1\).  
8. Ties: midrank Spearman matches a fixture.  
9. Undefined: constant X → `zero_variance_x`, null coefficients.  
10. Signs: `+`, `-`, `0` distinct; missing excluded from 3×3 `nBothOk`.  
11. `sideAlign: true` rejected; `true` quantile flags rejected.  
12. Holdout members dropped; provenance mismatch fails closed.  
13. `definitionHash` equals SHA-256 of the **unmodified** fixture definition file bytes; a one-byte edit changes it; `json.Marshal` of the parsed struct must **not** be the hash input.  
14. Golden: tiny in-memory table, locked result JSON (no NaN).  

No full-repo suite, no UI tests, no live chart.

---

## 13. Unresolved (must stay unresolved until an accepted decision)

None that block implementation of **this** question. Explicitly **rejected for v1** (not unresolved):

- Log/return ChanMid  
- Dual raw + side-aligned matrices  
- Pearson p-values / CI  
- Cohort-stratified (A vs B) correlation  
- Outcome heatmap  
- Residual 429 replay  
- Extra fields  

If a reviewer wants A-vs-B stratified ρ, that is a **new named question** (mixture risk again), not a silent extra table.

---

## 14. Consistency checks (this freeze review)

| Check | Spec |
|-------|------|
| 16 fields, listed order | §3 |
| 120 unordered pairs, `i<j` in that order | §9; \(C(16,2)=120\) |
| Unique Discovery A∪B of frozen V0 snapshots | §2; not 429; not Holdout; not Universe-all |
| Pairwise-complete n; missing ≠ 0 | §4 |
| Pearson and midrank Spearman separate; undefined → `null` + reason | §5–§6 |
| Directional: RSX neighbors, orange neighbors, same-TF orange×RSX, two four-TF codes; `0` distinct | §7 |
| `sideAlign: false`; V0-A HTF clock | §3, correction 5–6 |
| Geometry.v1 versions separate from V0–V4 | §8, §11 |
| No outcome / Lens / heatmap in this chapter | corrections 3, 10 |
| One `definitionHash` = file bytes | §8.1 |

No other contradiction with the accepted scope was found. `nUnique: 5335` in the compact example remains **illustrative**, not identity.

---

## 15. Acceptance of this specification

An implementer must not guess:

- Population = unique Discovery A∪B of the frozen V0 snapshots  
- 16 IDs and order  
- Pairwise-complete Pearson and midrank Spearman  
- Unavailable codes  
- Neighbor, same-TF orange×RSX, and two four-TF sign tables  
- Version strings  
- `definitionHash` = SHA-256 of exact definition file bytes (§8.1)  
- Result coefficient rounding is independent of that hash  

**Implementation blockers:** none in the hashing or measurement contract. This freeze does **not** authorize the runner, a frozen def JSON under `research/starstop/studies/`, tests, or UI.

**Stop.** Await an explicit **implement geometry.v1 runner** authorization.
