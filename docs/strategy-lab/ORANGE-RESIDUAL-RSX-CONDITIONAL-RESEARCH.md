# Orange residual × multi-timeframe RSX — capability stop

**Status:** capability stop (historical). Conditional contract is frozen as **STRATEGY-LAB-STUDY-V4** (`STUDY-DEFINITION-V4.md`). This file is not the V4 spec. No RSX study was run.

**Not:** a study result, a Lens condition, a certified 3-way interaction, Findings, or V0-C.

This file is the deliverable required when exact parent membership cannot be fed through the existing runner safely.

---

## Corrections to the planning prompt

1. **The runner already keeps a complete Star vector.** Schema 3 + Matrix attach on every Universe row. The gap is **not** “RSX is not on the Star.” The gap is **conditional membership + categorical MTF pattern** as first-class study inputs.
2. **Writing new Lens snapshots whose `members` are the residual cells is not a legal substitute.** `validateStudySnapshots` only checks provenance and the frozen A/B **recipes**. It does **not** check that `Members` equal Evaluate(Universe). A hand-cut JSON with the same clauses and a subset of Stars would pass the checker while **lying** about snapshot identity (full Target-First / Stop-First pictures). That is the workaround the prompt forbids.
3. **Running `star_study` on the original A/B IDs does not select the residual.** Those IDs are the full Discovery cohorts (2719 / 2616 after holdout drop). There is no `parentCells` / `parentResultHash` field.
4. **The four-TF slope-sign pattern is not a catalog coordinate.** `continuousIDs` are Schema 3 + Matrix + outcome numbers only. `++++` cannot appear in `fields`. The runner has no categorical pattern type.
5. **Do not reuse orange `sideAlign` blindly for RSX.** Orange MidSlope used `sideSign × raw` because the first study asked “with / against the Star side.” RSX “rising / falling” is the oscillator’s own increment. For this experiment, `+` / `-` on RSX slope should be **raw** (or an explicit named transform), not trade-side alignment, unless a later definition says otherwise.
6. **Parent n is pair-valid unique, not all Discovery A∪B.** Frozen continuous review: unique pair-valid N for M15×D1 MidSlope is **5331**; cells `(3,1)` **209** (78 A / 131 B) and `(4,1)` **220** (131 A / 89 B); **union 429** (209 A / 220 B). Quantiles for RSX **inside** that union are a different pool than Discovery-wide RSX quantiles. The contract must say which pool is used.
7. **V3 outcome products on a 429-Star parent with `minBinN` 50 and 5×5 joints will be sparse.** That is acceptable if weak cells are kept; it is not a reason to skip the contract. It is a reason not to add Accel/SignalSlope grids.
8. **A disposable Python extract (as in the continuous review) is not this chapter.** The prompt requires the Go runner or a versioned extension. Replaying that helper would recreate membership but would not produce a `study-result` bound to a definition hash.

---

## 1. What was inspected

- `forecast/starlens/study.go` — `RunStudy` uses `a.Members` / `b.Members` after Discovery intersect only. No cell filter.
- `forecast/starlens/study_types.go` — `StudyDefinition` has snapshot IDs, `fields`, named `pairs`, transforms, analysis, optional `interactionBaselineKind`. No parent result, no cells, no categoricals.
- `forecast/starlens/study_validate.go` — snapshots must match certified provenance and **exact A/B recipes**. Unknown definition `version` fail-closed (`v4` already rejected in tests).
- `forecast/starlens/coord.go` — attach frozen Schema 3 / Matrix; RSX IDs are already legal **if listed in `fields`**.
- `cmd/star_study/main.go` — `-def` + snapshot IDs only.
- `docs/strategy-lab/ORANGE-MIDLINE-M15-D1-CONTINUOUS-REVIEW.md` — exact cells, edges, nA/nB.
- Frozen V3 defs/results under `research/starstop/studies/orange-midline-v3-*`.
- Architecture V1: new analysis ⇒ new definition `version`; silent omit is a defect; k-way / Findings not authorized.

No production code, frozen orange artifacts, or populations were modified. No study was run. No tests.

---

## 2. Engine capability (section 3 of the prompt)

| Need | Existing V0–V3 |
|------|----------------|
| Accept a conditional parent population | **No.** Membership = full snapshot members ∩ Discovery. |
| Preserve original A/B labels inside that parent | Labels exist on the **full** A/B snapshots. Subsetting is not a definition field. |
| Run distributions / pairs / V1–V3 on a subset | **Yes, if** `Population.Members` were already that subset — but then identity is not the certified A/B snapshots. |
| Store a deterministic conditional definition + result | **No** parent identity in the definition, so a result cannot hash “this was cells (3,1)∪(4,1) of result R.” |
| RSX value/slope and Matrix `*Rsx` / `*RsxMinusSignal` as `fields` / `pairs` | **Yes** (catalog IDs exist; coverage on A/B is READY). |
| Named neighbor joints M15–H1, H1–H4, H4–D1 | **Yes** as `pairs` of two Schema 3 IDs. |
| Separate Matrix gap vs joint bins | **Yes** if both are listed as distinct fields/pairs. |
| Four-TF slope-sign pattern | **No.** |
| Frozen orange quantile edges as parent selector | **No.** Nested studies recompute `discovery_rank_v1` on the members they receive. Parent cells must be **integer coordinates from a hashed parent result**, not re-binned M15/D1. |
| Bypass `validateStudySnapshots` | Forbidden. |

**Verdict:** RSX measurements are available. The **experiment as specified** is not.

---

## 3. Parent identity (verified on paper, not re-extracted)

From the frozen continuous review (reconciled to V3 lift-product JSON):

| | |
|--|--|
| A snapshot | `065186c7ebdcd72e1c256613d8cc06cf9b79fe28fb474b80dde7a5d501d9a803` |
| B snapshot | `408b8888eeeed11a6c5d08fa1e203b4d4f0fbc06a7234ec0ca6841e108c2249a` |
| Pair | `M15.MidSlope` × `D1.MidSlope`, side-aligned, `right_closed_le` |
| M15 edges | `-0.7203187149230388`, `-0.3699375950071442`, `-0.1443784048118033`, `0.02499297358517083` |
| D1 edges | `-0.9881273109255488`, `-0.11273482703755633`, `0.11468157171668736`, `0.9782344833134147` |
| `(3,1)` | 78 A / 131 B / 209 |
| `(4,1)` | 131 A / 89 B / 220 |
| Union parent | **209 A / 220 B / 429 unique**, overlap 0 |

This chapter did **not** re-list StarRefs. Membership is recoverable from the frozen result + same assignment rule (already done once in the continuous review). Recovery without a hashed parent binding is not a study definition.

---

## 4. Smallest versioned contract extension (not implemented)

Do **not** mint `study-definition.v4` in this tree until the operator approves a spec.

Minimum that would make **this** experiment honest:

1. **`parent` block** (integer identity, Architecture V1 style):
   - `parentResultHash` (SHA-256 of the frozen orange V3 result used for cells)
   - `parentPair` `{x, y}` matching that result
   - `parentCells` `[{ix, iy}, …]` e.g. `(3,1)`, `(4,1)`
   - `parentPool` `"pair_valid_unique"`
2. **Membership:** runner intersects Discovery A/B with Stars that occupy those cells in the **parent result’s** assignment (do not recompute orange edges).
3. **Nested quantile pool:** `quantilePool: "parent_members"` so RSX bins are ranks **inside the 429**, not the 5331. State this explicitly; the other choice is a different question.
4. **Categorical pattern:** one named `patterns[]` entry, e.g. `{ "id": "rsxSlopeSign4", "kind": "sign_tuple", "fields": ["RSXSlope","H1RSX.Slope","H4RSX.Slope","D1RSX.Slope"], "transform": "raw" }`. Alphabet `+` / `-` / `0`; missing field ⇒ pattern unavailable (not `0`). Result: counts per observed code, Wilson on unique A∪B in that code. Not a 5×5×5×5 grid.
5. **Fail closed:** unknown `version` remains reject. V0–V3 definitions must not grow optional keys that older runners ignore.
6. **Label:** result `warnings` must include `conditionalOnParent` and `notHigherOrderCertified`.

This is still **named** research (one parent + listed RSX fields/pairs + one pattern). It is not k-way search and not Findings.

**Out of this minimum:** Accel, SignalSlope, auto triples, Holdout, UI, Lens children.

---

## 5. What a later run should compute (when the contract exists)

Scope stays as agreed:

- Individuals: `RSX`, `RSXSlope`, `H1RSX.Value`, `H1RSX.Slope`, `H4RSX.Value`, `H4RSX.Slope`, `D1RSX.Value`, `D1RSX.Slope`, `RSXMinusSignal`, `H1RsxMinusSignal`, `H4RsxMinusSignal`, `D1RsxMinusSignal`.
- Joints: value×value and slope×slope on M15–H1, H1–H4, H4–D1 only.
- Matrix gaps listed separately: `M15H1Rsx`, `H1H4Rsx`, `H4D1Rsx`.
- One sign pattern on the four slopes (raw sign).
- Occupancy ≠ outcome; V3 kinds optional and still not “certified 3-way with orange.”

Expected sparse joints: 429 unique Stars, five bins, `minBinN` 50. Keep small cells.

---

## 6. What this does and does not establish

**Established:** the RSX/HTF numbers exist on this A/B picture; the orange parent is identified; V0–V3 cannot name that parent or the sign pattern.

**Not established:** any RSX split inside the residual; any 3-way interaction; any Lens rule.

**Next authorized step:** operator approval of the v4 (or equivalently named) **spec only**, then implement the runner against that spec. Until then, do not cut subset snapshots, do not re-bin orange, do not run an unofficial extract as if it were `star_study`.

---

## 7. Preservation

Frozen orange-midline defs/results untouched. No commit. Dirty/untracked tree preserved.
