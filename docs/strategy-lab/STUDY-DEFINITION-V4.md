# Strategy Lab — Study definition V4 (conditional parent)

**Status:** accepted / frozen (**STRATEGY-LAB-STUDY-V4**). Specification. Runner: **STRATEGY-LAB-STUDY-V4-B**.

Does **not** authorize Findings, V0-C, k-way search, Holdout, strategy, UI, or higher-order certification.

Does **not** modify frozen `study-definition.v0`–`v3` or existing orange-midline artifacts.

Related: [RESEARCH-ARCHITECTURE-V1.md](RESEARCH-ARCHITECTURE-V1.md) (named questions, fail-closed versions, joint ≠ lift ≠ interaction), [ORANGE-RESIDUAL-RSX-CONDITIONAL-RESEARCH.md](ORANGE-RESIDUAL-RSX-CONDITIONAL-RESEARCH.md) (capability stop), [ORANGE-MIDLINE-M15-D1-CONTINUOUS-REVIEW.md](ORANGE-MIDLINE-M15-D1-CONTINUOUS-REVIEW.md) (parent cells).

**First instance (engine verification, not a research conclusion):** `research/starstop/studies/orange-residual-rsx-v4-def.json` / `orange-residual-rsx-v4-result.json`. See [STUDY-V4-IMPLEMENTATION.md](STUDY-V4-IMPLEMENTATION.md).

---

## 1. Why V4 exists

V0–V3 studies read **full** certified A/B Lens snapshots. They cannot name “Stars that occupied frozen pair cells in result R.”

Hand-cut Lens JSON with the same A/B recipes and a subset of members would pass `validateStudySnapshots` and **misrepresent** the population. V4 exists so that lie is impossible: parent identity is hashed, membership is replayed from **stored parent edges** (not new orange quantiles), and counts **fail closed** if they disagree with the parent result cells.

V4 is still the **same** `RunStudy` path: attach frozen Schema 3 / Matrix, Discovery wall, unique A∪B dens, Wilson, named pairs. It is not a second engine.

---

## 2. Laws

1. **Conditional ≠ interaction.** A split of RSX (or a pattern) **inside** the parent is joint evidence on a restricted pool. It is **not** a certified 3-way orange×RSX interaction. Mandatory result warnings: `conditionalOnParent`, `notHigherOrderCertified`.
2. **No fake snapshots.** V4 still loads the **original** A and B snapshot IDs and validates the frozen recipes. It does not write residual Lens children.
3. **Parent membership is integer cells of a hashed result.** Identity uses `parentResultHash` + `parentPair` + `parentCells` `{ix,iy}`. Not float restatement of edges as identity (edges are **used** for replay, not as the ID).
4. **Replay, do not re-rank, the parent axes.** Nested RSX quantiles use `quantilePool: parent_members`. Parent M15/D1 bins are **not** recomputed with `discovery_rank_v1` on 429 Stars.
5. **Fail closed** on unknown definition keys (same as v1–v3), unknown `version`, parent artifact inconsistency (§4.1), hash mismatch, cell count mismatch, missing parent pair, empty parent after intersect, invalid `parentMembership` row, A/B overlap if an outcome interaction kind is requested.
6. **Keep sparse cells.** `minBinN` may omit **candidate ranking** (existing V0 behavior) but must **not** drop cells from the archive.
7. **Named questions only.** No Cartesian RSX lattice, no Accel/SignalSlope unless listed, no auto triples.
8. **Pattern missingness is not zero.** Unavailable ≠ `0`.
9. **Pattern signs are raw** for `transform: raw`. Star-side alignment of the parent orange slopes is a **parent** fact; it does not apply to the RSX sign tuple.
10. **Retain parent cell of origin** for every selected Star so `(3,1)` vs `(4,1)` can be tabulated without a second grid.

---

## 3. Definition — `study-definition.v4`

Same body as v3, **plus** required `parent` and optional `patterns`. Strict JSON (unknown keys rejected).

```text
study-definition.v4
  version                 "study-definition.v4"
  id, name, description   optional
  aSnapshotId             string     # certified full A (not a residual child)
  bSnapshotId             string     # certified full B
  provenance              Provenance # must match both snapshots and certified store
  split                   "discovery"
  fields                  []string   # catalog continuous IDs
  pairs                   []{ x, y } # named pairs; may be empty if patterns-only? NO — first instance has pairs
  transforms
    sideAlign             bool       # applies to catalog slope/accel univariates/pairs only
    withinTfQuantile      bool
  analysis                same knobs as V0 (quantileCount 4..10, minBinN, candidates, wilson95)
  interactionBaselineKind optional; same three strings as v3, or omitted
  parent                  required object (below)
  patterns                []StudyPattern  # 0..N; first instance has exactly one
```

Empty `pairs` is **allowed** in v4 if `patterns` is non-empty (unlike v1–v3). Empty `fields` is **not** allowed if any pair or pattern references a catalog ID — pattern field IDs must be in `fields`. If `pairs` is empty and `patterns` is empty → fail.

### 3.1 `parent` (required)

| Field | Type | Rule |
|-------|------|------|
| `resultPath` | string | Repo-relative path to the frozen parent result JSON (e.g. `research/starstop/studies/orange-midline-v3-outcome-lift-product-result.json`). |
| `resultHash` | string | SHA-256 hex of **raw file bytes** of that JSON. Mismatch → fail. |
| `definitionPath` | string | Repo-relative path to the frozen parent **definition** JSON (needed for `transforms`; not stored on the result). |
| `definitionFileHash` | string | SHA-256 hex of raw definition file bytes. |
| `definitionHash` | string | Must equal `definitionHash` inside the parent result **and** the hash `RunStudy` computes from that definition. |
| `pair` | `{x,y}` | Must match one `pairs[]` entry in the **parent result** (`xField`/`yField`). |
| `cells` | `[{ix, iy}, …]` | Non-empty. Integer effective-bin indices from that pair. Duplicates → fail. |
| `pool` | string | Only legal value in v4: `pair_valid_unique`. |
| `quantilePool` | string | Only legal value in v4: `parent_members`. |

`cells` union is the parent population. Order of cells does not change membership; it is preserved in the result as listed.

**First instance (not executed in this chapter):**

- Snapshots: `065186c7…` / `408b8888…`
- Parent result: orange V3 lift-product JSON (hash recorded at implementation time from file bytes)
- Pair: `M15.MidSlope` × `D1.MidSlope`
- Cells: `{ix:3,iy:1}`, `{ix:4,iy:1}`
- Expected after fail-closed replay: **209 A / 220 B / 429 unique** (78+131 and 131+89)

If replay ≠ those counts → fail. Do not “close enough.”

Expected cell counts are **locked to the parent result JSON**, not copied as literals into the V4 definition. The 78/131/209 numbers above are the first-instance check values from the frozen continuous review / V3 lift-product file.

### 3.2 `patterns[]`

```text
id          string     # stable in this definition, e.g. rsxSlopeSign4
kind        "sign_tuple"
transform   "raw"      # only legal value in v4
fields      []string   # ordered; length >= 2; catalog IDs; must be in definition.fields
```

Alphabet per component, after `transform: raw` (no `sideAlign`):

| Condition | Glyph |
|-----------|--------|
| finite value `> 0` | `+` |
| finite value `< 0` | `-` |
| finite value `== 0` | `0` |
| `OK` false, NaN, Inf | pattern **unavailable** for that Star |

Code string is concatenation in `fields` order (`++++`, `+-+-`, `000+`). Do not coalesce `0` with `+` or `-`. Do not skip zeros. Do not treat missing as `0`.

Unknown `kind` / `transform` → fail closed.

---

## 4. Membership resolution (implementation contract)

Inputs: certified table + A/B snapshots (full) + parent result bytes.

1. `validateStudySnapshots` unchanged (provenance + A/B recipes).
2. Hash `resultPath` file; compare to `parent.resultHash`.
3. Parse and **validate parent artifact** (§4.1).
4. Discovery-intersect A and B (existing `holdoutDropped` warnings).
5. Build the parent pair-valid pool **exactly as V1**: both parent fields OK after the **parent** transforms (orange used `sideAlign: true` on MidSlope). Assign bins with **parent result edges** and `right_closed_le` (`v <= edge[i]`). Do **not** call `discovery_rank_v1` on parent axes.
6. Keep Stars whose `(ix,iy)` is in `parent.cells`. Record `parentIx`, `parentIy`, cohort A or B, `StarRef`.
7. **Verify:** for each listed cell, unique `nA`/`nB`/`n` equal the parent result cell. Union unique n equals the sum of cell n when overlap is 0.
8. Emit `parentMembership` (§4.3). Subsequent nested analysis uses **only** these members. `cohortA.n` / `cohortB.n` in the V4 result are **parent** sizes (209 / 220), not 2719 / 2616. Report also `parentSourceCohortA` / `parentSourceCohortB` (2719 / 2616) so the restriction is visible.
9. Nested field quantiles: existing `discovery_rank_v1` (§4.2) on unique parent members with that field OK (`quantilePool: parent_members`).
10. Univariate/pair `p0Cohort` = unique parent A / unique parent A∪B **among parent members** (209/429 if overlap 0). Pattern `p0` is **not** this number when any slope is missing (§5.1).

If a Star is in both listed cells → fail (bin assignment must be unique).

### 4.1 Parent result integrity (fail closed)

After byte-hash match, reject unless **all** of the following hold:

| Check | Rule |
|-------|------|
| `version` | `study-result.v1`, `study-result.v2`, or `study-result.v3` (v0 is insufficient if pair-valid pool is required; first instance is v3) |
| `definitionVersion` | matching family (`study-definition.v1`–`v3`) |
| `definitionHash` | equals `parent.definitionHash` |
| `aSnapshotId` / `bSnapshotId` | equal the V4 definition snapshot IDs |
| `provenance` | equal certified / V4 definition provenance |
| `split` | `discovery` |
| `quantileMethod` | `discovery_rank_v1` |
| `assignment` | `right_closed_le` |
| Named pair | exactly one `pairs[]` with `xField`/`yField` = `parent.pair` |
| Pair omit | that pair `omit` is false |
| Field edges | parent result `fields[]` for `pair.x` and `pair.y` exist, `omitBins` false |
| Edge count | `len(edges)` ≥ 1; `effectiveBins` = `len(edges)+1`; each `parent.cells[].ix` ∈ `[0, xEffectiveBins)`, `iy` ∈ `[0, yEffectiveBins)` |
| Cell present | each requested `(ix,iy)` exists on that pair’s `cells[]` with `nA`/`nB`/`n` |
| Transforms for replay | parent result’s definition is not stored in the result file; V4 must take **parent side-align from the hashed parent definition** if needed, **or** require `parent.definitionPath` + `parent.definitionFileHash` in a later tweak. **This spec requires both files:** add `definitionPath` and `definitionFileHash` (SHA-256 of parent **definition** JSON bytes). Replay uses that definition’s `transforms.sideAlign` / `withinTfQuantile`. Result `definitionHash` must match a hash of the canonical definition object as `RunStudy` already computes. |

Malformed JSON, missing `fields`/`pairs`, NaN edges, or `effectiveBins` inconsistent with `len(edges)+1` → fail. Do not repair.

**First instance:** load `orange-midline-v3-outcome-lift-product-result.json` **and** `orange-midline-v3-outcome-lift-product-def.json`.

### 4.2 Nested quantiles (ties and collapse)

Reuse `buildQuantilePlan` / `discoveryRank` / `assignEffectiveBin` in `forecast/starlens/study_quantile.go`. Do **not** invent a second ranker.

Pool: one numeric value per unique `StarRef` with that field OK among **parent members** (`uniquePooled`). Duplicate **values** from different Stars remain in the sorted slice (ties are real). Map iteration order must not affect edges: the implementation **sorts** before ranking.

`discovery_rank_v1`: on sorted length `n`, percentile `p` is `sorted[floor((n−1)·p)]` (no interpolation).

Requested `k` bins produce `k−1` raw edges. Duplicate raw edges (`e` not strictly greater than previous unique edge) are **dropped**. `collapsedEdges = (k−1) − len(unique edges)`. `effectiveBins = len(unique edges)+1`. `binMap` maps original bin indices onto unique edges (existing function). Warning `collapsedEdges:<fieldId>` retained. All-equal sample → omit bins (`no_valid_bins`), still report `nOk` / `nMissing`.

Assignment: `v <= edge[i]` → effective bin `i`; last bin is `v > last edge`. Values **exactly equal** to an edge sit in that right-closed bin (same as the orange residual edge case).

Preserve on each nested field result: `quantileCount`, `effectiveBins`, `binMap`, `edges`, `collapsedEdges`, `omitBins`.

### 4.3 `parentMembership` identity

Each row: `index`, `decisionAt`, `side`, `cohort` (`A` or `B`), `parentIx`, `parentIy`.

**Validate every row:**

- `cohort A` ⇒ `StarRef` is in Discovery-kept snapshot A members; not in B (unless overlap is separately counted; first instance overlap is 0 — membership in both snapshots → fail)
- `cohort B` ⇒ in Discovery-kept B, not in A (same)
- `rowAt(table, ref)` succeeds; `DecisionAt` and `Side` match the table and the snapshot member
- Schema 3 / Matrix identity already attached on that row (`ConfirmedAt`, `Side`)
- `(parentIx, parentIy)` is one of `parent.cells`
- No duplicate `StarRef`

**Order (stable JSON):** `cohort` A then B; then `index` ascending; then `decisionAt`; then `side`.

Row count = `nA + nB` membership (209+220). Unique refs = 429 when overlap is 0.

---

## 5. Result — `study-result.v4`

Same field/pair/candidate/Wilson machinery as the executed definition version for nested measurements, plus:

| Block | Content |
|-------|---------|
| `version` | `study-result.v4` |
| `definitionVersion` | `study-definition.v4` |
| `parent` | Echo of parent identity: path, hashes, pair, cells, pool, quantilePool |
| `parentMembership` | One row per selected Star: `index`, `decisionAt`, `side`, `cohort` (`A`\|`B`), `parentIx`, `parentIy` |
| `parentCells` | Per listed cell: `ix`, `iy`, `nA`, `nB`, `n` (must match parent result) |
| `cohortA.n` / `cohortB.n` | Parent membership |
| `nHoldoutDroppedA/B` | From the **full** snapshots (same as today) |
| `warnings` | Must include `conditionalOnParent` and `notHigherOrderCertified`. If `interactionBaselineKind` is set, also `interactionIsNestedNotCertifiedKWay` |
| `fields` / `pairs` | Nested RSX (and any listed fields) on the parent pool |
| `patterns` | See §5.1 |

`parentMembership` ordering and checks: §4.3.

Do **not** claim V3 `outcome_lift_product` on nested pairs is a 3-way with orange. Nested V3 kinds, if requested, are **inside the parent pool only** (RSX×RSX), still not orange×RSX×RSX certification.

### 5.1 Pattern result and dens

**Available pool** for one pattern ID: unique parent Stars for which **every** listed slope is OK and finite. This pool is **not** automatically 429.

| Symbol | Meaning |
|--------|---------|
| `nOkA` / `nOkB` | Membership counts in the available pool |
| `N_ok` | Unique A∪B in the available pool (`uniqueDen`) |
| `p0Pattern` | `nOkA_unique / N_ok` on that available pool. Den string: `unique parent A∪B with pattern available` |
| `nMissingA` / `nMissingB` | Parent members with pattern unavailable |
| `p0Cohort` | Still 209/429-style mix of **all** parent members; used for nested **numeric** bins/pairs, **not** for pattern codes |

**Each observed code:**

- `nA`, `nB`, `n` = unique A∪B **with that code** (`n` is Wilson `n`, den `unique A∪B with this code`)
- `p` = unique A with that code / `n`
- `p0` = `p0Pattern` (available pool), **not** `p0Cohort` and **not** 429 when slopes are missing
- `lift` = `p / p0Pattern` when `p0Pattern > 0` and Wilson OK
- Wilson 95% on `(nA_unique, n)` via existing `wilson95`; `wilsonOk` false if `n <= 0`
- `cells[]` split by `parentIx/parentIy` for every listed parent cell (`nA`/`nB`/`n`; no separate lift required on the split — counts only)

**Unavailable row:** `nA`/`nB`/`n` and per-parent-cell counts. No `p` / `lift` / Wilson against `p0Pattern` (missing is not a sign code).

Do not emit unused codes. Do not use 429 as the Wilson denominator of a code. Do not put unavailable Stars into any `+`/`-`/`0` code.

Low-n codes stay in `codes[]`.

### 5.2 First RSX instance (fields — coverage already READY)

**Individuals (12):**  
`RSX`, `RSXSlope`, `H1RSX.Value`, `H1RSX.Slope`, `H4RSX.Value`, `H4RSX.Slope`, `D1RSX.Value`, `D1RSX.Slope`, `RSXMinusSignal`, `H1RsxMinusSignal`, `H4RsxMinusSignal`, `D1RsxMinusSignal`

**Joints (6):** value×value and slope×slope on M15–H1, H1–H4, H4–D1.

**Matrix gaps (3), listed as individuals, not as substitutes for joints:**  
`M15H1Rsx`, `H1H4Rsx`, `H4D1Rsx`

**Pattern (1):** `rsxSlopeSign4`, `sign_tuple`, `raw`, fields  
`RSXSlope`, `H1RSX.Slope`, `H4RSX.Slope`, `D1RSX.Slope`

**Out:** Accel, SignalSlope, extra pairs, k-way, Holdout.

**Recommended `transforms.sideAlign`:** `false` for this instance so univariate RSX slopes match the raw pattern. Parent orange assignment still used `sideAlign: true` during replay.

---

## 6. Validation summary

| Condition | Behavior |
|-----------|----------|
| `version` not v4 | Existing parsers reject (already true for unknown versions) |
| v4 missing `parent` | Fail |
| `pool` / `quantilePool` other strings | Fail |
| Parent file hash ≠ `resultHash` | Fail |
| Parent definition file hash / `definitionHash` / snapshots / provenance / version / assignment / edges (§4.1) | Fail |
| Parent pair missing / cells missing / `ix,iy` out of range | Fail |
| Replay cell n ≠ parent cell n | Fail |
| `parentMembership` row not in snapshot or table identity mismatch | Fail |
| Pattern field not in `fields` | Fail |
| Pattern `transform` ≠ `raw` | Fail |
| `interactionBaselineKind` with `nOverlap > 0` | Fail (same as v3 outcome models) |
| Unknown JSON key | Fail |
| `kway` or other extra | Fail |

V0–V3 definitions that omit `parent` remain valid. A v3 file that accidentally contains `parent` is already rejected by strict decode.

---

## 7. What V4 does not do

- Certify orange × RSX as a three-way interaction
- Mint Findings or Compare charts
- Recompute indicators or Matrix
- Change Lens Evaluate
- Auto-suggest the next field
- Allow `quantilePool: discovery_cohort` (different question; later version if ever needed)

---

## 8. Implementation chapter (not this freeze)

Authorized only when the operator names it. Until then: no `RunStudy` v4, no RSX study JSON.

1. Extend `ParseStudyDefinition` with `study-definition.v4` (strict decode + validate).
2. Resolve parent membership; fail closed on counts.
3. Run existing field/pair/Wilson code on that member slice.
4. Emit `study-result.v4` with `parentMembership` and pattern codes.
5. Tests (minimum): frozen parent replay **exactly 429** unique Stars with locked cell counts; hash, definition-hash, version, assignment, or cell-count mismatch fails; pattern `0` ≠ missing; nested quantiles deterministic (same JSON twice; collapsedEdges preserved); V0–V3 parse/run unchanged (`parent` key still rejected on v3).
6. Then, and only then, one RSX instance definition + result + a short research report.

---

## 9. Corrections vs informal notes

- Frozen V3 **cells do not store StarRefs** (counts only). Membership is **edge replay + count lock**, not “read IDs out of the result.”
- `resultPath` is required because a hash is not a filesystem locator.
- Nested **numeric** `p0Cohort` is the parent mix (~209/429), not Discovery 2719/5335. Pattern **`p0Pattern` is the available-sign pool**, not 429 when any slope is missing.
- Parent integrity needs the **definition file** as well as the result file (`definitionPath` / `definitionFileHash`) because `sideAlign` is not on the result JSON.
- `sideAlign` on the V4 definition does not rewrite parent orange bins.
- Per-Star `parentIx/parentIy` is the cheap way to see whether a pattern lives in `(3,1)` or `(4,1)` without a 2×(RSX) extra Cartesian.
