# Strategy Lab — Research Architecture V1 readiness

**Read-only audit.** Maps frozen `docs/strategy-lab/RESEARCH-ARCHITECTURE-V1.md` onto frozen V0-B (`forecast/starlens` study runner + `cmd/star_study`). Does not change V0-A, V0-B, Architecture V1, Compare, or artifacts.

**Sources:** `forecast/starlens/study_types.go`, `study.go`, `study_validate.go`, `study_quantile.go`, `study_wilson.go`, tests `study_test.go` / `study_quantile_test.go` / `study_wilson_test.go`, CLI `cmd/star_study/main.go`, contracts `STUDY-V0-A.md` and `RESEARCH-ARCHITECTURE-V1.md`, canonical result `research/starstop/studies/orange-midline-v0-final.json`.

**Tests:** none run. Version rejection and unique dens are unambiguous in source.

---

## A. Current implementation

| Capability | Class | Evidence |
|------------|--------|----------|
| Study definition `study-definition.v0` | **IMPLEMENTED** | `StudyDefinition` (`study_types.go`). Fields, named `pairs`, transforms, analysis knobs. Instance: `research/starstop/studies/orange-midline-v0-def.json`. |
| Study result `study-result.v0` | **IMPLEMENTED** | `StudyResult` + CLI `json.MarshalIndent` (`cmd/star_study/main.go`). Canonical artifact `orange-midline-v0-final.json`. |
| `RunStudy` does not rewrite Lens membership | **IMPLEMENTED** | Comment and body of `RunStudy` (`study.go`): reads `Population.Members`, Discovery-filters, does not `Evaluate`. |
| Discovery split + holdout drop | **IMPLEMENTED** | `discoveryMembers`; `nHoldoutDroppedA/B`; warning `holdoutDropped`. Empty after drop fails (`empty discovery cohort`). Tests: `TestRunStudyDiscoveryAndMissingAndAlign`, `TestRunStudyEmptyAfterDiscovery`. |
| Provenance fail-closed | **IMPLEMENTED** | `validateStudySnapshots` vs certified Schema 3 / Matrix / Outcome. Test: `TestStudyProvenanceMismatch`. |
| Unique vs membership dens | **IMPLEMENTED** | `nA`/`nB` membership; `n` = unique A∪B (`uniqueDen`, `setOverlap`). Cohort `p0Cohort = \|A\| / unique(\|A∪B\|)`. Test: `TestPairOverlapUniqueDenominator`. |
| Quantile bins `discovery_rank_v1` / `right_closed_le` | **IMPLEMENTED** | `study_quantile.go`; result `quantileMethod`, `assignment`, `effectiveBins`, `binMap`, `edges`, `collapsedEdges`. Tests: `study_quantile_test.go`. |
| Full univariate bins (all effective bins, including weak) | **IMPLEMENTED** | `analyzeField` writes every effective bin. Candidate cap is a **view** (`rankCandidates`); archive keeps all bins. |
| Named pairs, all effective-bin × effective-bin cells | **IMPLEMENTED** | `analyzePair` nested loops; `Omit` only if a field plan omits or pair-valid unique den is 0. |
| Pair-valid lift baseline `p0Pair` | **IMPLEMENTED** | `StudyPairResult.P0Pair` = `nBothOkA / unique(pair-valid A∪B)`. Cell `lift = p / P0Pair`. Semantic name in V1: `liftBaselineKind = pair_valid_p0`. **No** `liftBaselineKind` JSON key (Architecture §15: wire unchanged). |
| Univariate lift vs `p0Cohort` | **IMPLEMENTED** | Bin `P0`/`Lift`. Semantic `liftBaselineKind = cohort_p0`. Same: no kind string on the wire. |
| Wilson 95% on unique `n` | **IMPLEMENTED** | `wilson95`; `pLo`/`pHi`/`wilsonOk`. Tests: `study_wilson_test.go`. |
| Coverage retained % | **IMPLEMENTED** on **candidates** | `StudyCandidate.ARetained` / `BRetained` vs `cohortA.n` / `cohortB.n`. Bins/cells store `nA`/`nB`; cohort sizes sit on the result root. Not duplicated on `StudyBin` / `StudyPairCell`. |
| Den strings | **IMPLEMENTED** | `pDen`, `shareDenA`/`shareDenB`, `aRetainedDen`/`bRetainedDen` (candidates), `signDenominator`. |
| Sign classes `with` / `against` / `flat` | **IMPLEMENTED** as diagnostics | Counts on slope/accel fields. **Not** candidate kinds (Architecture §15: frozen V0-B). |
| Side-align slope/accel; not ChanMid | **IMPLEMENTED** | `extractMembers`; `TestChanMidNotSideAligned`. |
| Definition hash | **IMPLEMENTED** | `hashStudyDefinition` SHA-256 of canonical DTO (`study.go`). Final artifact hash `228b72f2…831f`. |
| Unknown definition `version` fail-closed | **IMPLEMENTED** | `validateStudyDefinition`: `def.Version != study-definition.v0` → error. No dedicated test; code is a strict equality. |
| Extra JSON keys on v0 | **IMPLEMENTED** (ignore) | `encoding/json` unmarshal into `StudyDefinition` drops unknown keys. Architecture: do not smuggle analysis this way. |
| Split / uncertainty other than discovery / wilson95 | **IMPLEMENTED** fail-closed | Same validator. |
| Candidate rank lift then `nA`, caps | **IMPLEMENTED** | `sortCandidates`, `TestCandidateCaps`, `TestCandidateJSONKeepsZeroBins`. |
| Compare membership vs research JSON | **IMPLEMENTED** (separated) | Compare: `forecast/starlens/compare.go` `Compare`, `POST /api/research/star-lens/compare`. Study: CLI + `RunStudy` only. No study bins on Compare payload. |
| Orange-midline recipe lock (A/B clauses) | **IMPLEMENTED** (V0-B scope) | `expectedRecipeA` / `expectedRecipeB`. Tests: `TestStudyRecipeRejectsExtraAndMissing`, `TestStudyStatusAlias`. Architecture V1 does not unlock this. |
| Named `liftBaselineKind` field | **NOT IMPLEMENTED** | Semantics only (`p0` vs `p0Pair`). Correct per Architecture §8.1. |
| `interactionBaselineKind` and three models | **NOT IMPLEMENTED** | No types, no math, no tests. Spec only (`RESEARCH-ARCHITECTURE-V1.md` §8.2). |
| Pair-valid univariate rates (same pool as cell) | **NOT IMPLEMENTED** | Field-level `nOk` / bin lifts use field-OK pool, not pair-valid subset. Open question §16.1. |
| Outcome overlap fail-closed for interaction | **NOT IMPLEMENTED** | Overlap today: **warning** + unique dens (`overlap`). Correct for **lift**. Outcome-class interaction is unspecified in code. |
| `membership_independence` occupancy E[n] | **NOT IMPLEMENTED** | Would need unique pair-valid N and unique n per X/Y bin **on that pool**. |
| k-way relationships | **NOT IMPLEMENTED** | No definition key; pairs are two IDs only. |
| Finding identity / store / `resultHash` | **NOT IMPLEMENTED** | Architecture: V0-B must not emit `resultHash`; first Finding chapter owns it. CLI bytes exist for a future hash (`MarshalIndent` + trailing newline). |
| Definition version `study-definition.v1` (or other) | **NOT IMPLEMENTED** | Constant `StudyDefinitionVersion` is v0 only. |
| Finding refs as study inputs | **NOT IMPLEMENTED** | |
| Research Results UI / V0-C | **NOT IMPLEMENTED** | Explicitly unauthorized. |
| Temporal study kind | **NOT IMPLEMENTED** | Boundary only in Architecture §14. |
| Cartesian / beam / auto discovery | **NOT IMPLEMENTED** | Forbidden. V0-B only listed fields/pairs. |
| Strategy / Simulate | **NOT IMPLEMENTED** | |

---

## B. Contract gaps

Distinguish only what the frozen documents and code actually show.

### Existing behavior that already satisfies V1

- Two engines: Lens filter vs `RunStudy` evidence JSON.
- Named univariates and named pairs; no catalog Cartesian product.
- Discretize once per field; pair cells are quantile **indices**.
- Keep all bins/cells; candidates are a capped view.
- Joint fact: field IDs, TF, kind, effective indices, `lo`/`hi` (open ends), `nA`/`nB`, unique `n`, shares, `p`, lift vs documented baseline, Wilson, den strings.
- Lift is **not** interaction; V0-B has no interaction object.
- Overlap: warn, unique dens, continue. Matches V1 for lift. Outcome-class models are future and must fail closed when `nOverlap > 0`.
- `study-definition.v0` must not request k-way, interaction, or Finding refs — current Go struct cannot express them; extra JSON keys are ignored, not executed.
- V0-B rejects `version != study-definition.v0`.
- Compare membership API is not the research result API.
- Compact V0-B JSON **is** the archive until a Finding chapter.
- Sign classes remain diagnostics.

### Missing implementation (specified in V1, not in V0-B — by design)

1. Optional `interactionBaselineKind`: `membership_independence`, `outcome_lift_product`, `outcome_odds_product` (formulas in Architecture §8.2).
2. Fail-closed outcome models when `nOverlap > 0`; fail-closed odds model when a rate is 0 or 1; do not clamp `p_ref` outside `[0,1]`.
3. Pair-valid univariate lifts/rates on the **same unique pair-valid pool** as the cell (required before honest `outcome_*` models).
4. k-way named tuples and all cells of that tuple.
5. Finding identity JSON (`coordinates` + `relationshipId` + `resultHash`), canonical key-sorted identity bytes, Finding record fields.
6. `resultHash` of canonical **result** bytes (CLI encoding).
7. New definition **version string** plus a parser that **rejects** named analysis the runner cannot compute (silent omit forbidden). First analysis chapter owns this; must not patch v0 smuggling.
8. Research Results paint of study JSON beside Compare (V0-C).

### Missing specification detail (Architecture §16; do not invent)

1. Exact pair-valid univariate recomputation table when missingness differs across fields (e.g. D1 vs M15).
2. Quality-label vocabulary beyond examples `thin` / `modest` / `exploratory`.
3. k-way storage: full \(k^5\) vs sparse; default remains all cells of the named tuple when first implemented.
4. Exact `resultHash` bytes: Finding chapter must freeze the CLI encoding already used (`MarshalIndent` with `"  "` and a trailing newline in `cmd/star_study/main.go`). Identity JSON itself has no floats.

### Not gaps

- Absence of `liftBaselineKind` on the wire (Architecture: spec clarification).
- V0-B orange-midline **recipe** lock (V0-B freeze; V1 does not require a generic cohort engine).
- V0-A text that unknown field IDs warn per field: V0-B **fails the study** if any listed ID is unknown (`validateStudyDefinition`). Architecture law 12 prefers fail-closed; this is V0-B frozen behavior, not a V1 defect.
- No migration framework, plugin `engine` enum, or unused `Revision` fields (forbidden).
- Orange-midline research outcome remaining inconclusive.

---

## C. Version boundaries

### What stays valid on `study-definition.v0` / `study-result.v0`

- Snapshot IDs, certified provenance, `split: discovery`, field ID lists, named two-field pairs, `sideAlign`, quantile knobs, Wilson.
- Result: method/assignment strings, `definitionHash`, Discovery sizes, `nOverlap`, holdout drops, `p0Cohort`, per-field bins, pair `p0Pair` + full cells, candidates, warnings.
- Adding **more existing catalog IDs** or **more named pairs of two IDs** does **not** bump the definition version (V0-A §9; Architecture §6). A V0-B runner that can resolve those IDs remains valid.
- Existing orange-midline definition and `orange-midline-v0-final.json` remain valid archives. Do not retune bins.

### What requires a new definition version

Any request the V0-B struct/runner cannot compute:

- `interactionBaselineKind` (any of the three kinds)
- k-way relationship lists
- Finding hashes as inputs
- Temporal / pre-Star window study kind
- Any other named analysis not in v0

Example string in Architecture: `study-definition.v1` **when an implementation chapter exists**. Do not add unused keys to v0.

### How V0-B fails closed today

1. `validateStudyDefinition`: `Version` must equal `study-definition.v0`.
2. Split, uncertainty, quantile range, non-empty unique fields, pairs subset of fields.
3. Snapshots: certified provenance, exact A/B recipes, coordinates attached, non-empty Discovery cohorts.
4. Unknown catalog ID: whole-study error (not a partial result).
5. Unknown extra JSON keys: **not executed** (dropped on unmarshal). That is why new capabilities must **not** live as ignored v0 keys.

There is no test named for wrong `version`; the check is a single equality in `study_validate.go`.

### Result / snapshot migration

**Not required.** Architecture: do not redefine unique-Star `n`; compact v0 result is the archive; do not emit `resultHash` until Findings; do not patch V0-B in the architecture chapter. Existing `study-result.v0` files stay readable. Snapshot files under `populations/` are Lens membership, not study results. No identity was minted without `resultHash`, so there is nothing to rename.

---

## D. Minimal future implementation sequence

Each step is independently understandable. Do not start any step until a named chapter authorizes it. **Leave V0-B v0 runner and artifacts unchanged** until a chapter must extend the engine in-place with a **new version** parser (Architecture: extend V0-A/V0-B, do not fork a second study engine).

1. **Keep V0-B frozen.** Reuse `RunStudy`, quantile plans, unique dens, Wilson, named pair cells, CLI indent encoding.
2. **New definition version + fail-closed parser** (first analysis chapter). Advertise only capabilities that chapter computes. Reject unknown kinds, incomplete named lists, and v0 files that suddenly contain v1 keys if opened by a v0-only path.
3. **Pair-valid pool tables** (closes Architecture open question 1). For each named pair: unique pair-valid refs; univariate bin occupancy and outcome rates **restricted to that pool**; document dens. Needed before honest interaction claims.
4. **`membership_independence` (optional).** Occupancy `E[n_ij]`; overlap allowed; no outcome `p`. Joint lift columns stay `liftBaselineKind` semantics (`p0Pair`).
5. **Outcome interaction kinds (optional, later).** `outcome_lift_product` then `outcome_odds_product` using pair-valid univariates. Fail closed if `nOverlap > 0` or degenerate rates. Do not clamp `p_ref`. Do not display cohort lift as interaction.
6. **`resultHash` + Finding identity** (Finding-library chapter). Hash the same CLI result bytes; identity = canonical JSON of integer coordinates + `relationshipId` + `resultHash`. Mint Findings from existing v0 artifacts by hashing files if needed; do not rewrite historical JSON unless that chapter says so.
7. **Research Results UI (V0-C).** Paint packed JSON; no JS re-bin / Wilson; second data source beside membership Compare; do not color cells as interaction unless an interaction block is present.
8. **k-way** only when a definition lists a tuple; all cells of that tuple; new version if v0 cannot express it.
9. **Temporal kind** only with its own causal contract (Architecture §14).

Do not insert Cartesian search, beam search, strategy, or Simulate between these steps.

---

## E. Explicitly deferred

Unauthorized until a separate operator chapter:

- V0-C and Research Results UI
- Finding creation, persistence, and navigation
- Higher-order / k-way analysis
- Temporal research
- Automated discovery, Cartesian combinations, and beam search
- Strategy generation and simulation
- Holdout fitting
- Interaction calculations in this audit (not implemented here)

---

## Stop

V0-B already implements the evidence engine V1 describes for **named univariates, named pairs, lift, unique dens, and fail-closed v0**. V1’s unimplemented surface is **optional interaction, Findings, k-way, temporal, and UI** — all specified to require a **new definition version** and a **new named chapter**.
