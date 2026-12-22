# Strategy Lab — Study V4 implementation

**Status:** accepted / frozen (**STRATEGY-LAB-STUDY-V4-B**). Implemented and tested. Not Findings. Not an RSX trading conclusion.

Frozen contract: [STUDY-DEFINITION-V4.md](STUDY-DEFINITION-V4.md) (`STRATEGY-LAB-STUDY-V4`).

---

## Corrections to the planning prompt

1. **V3 must reject `parent` even after the Go struct grows the field.** Strict JSON decode no longer treats `parent` as unknown on v3. `validateStudyDefinitionV1`–`v3` now fail if `Parent` or `Patterns` is set. Otherwise a v3 file could advertise a parent and the v3 runner would ignore it.
2. **`studyHashDTO` must not embed a zero `StudyPair`.** `encoding/json` `omitempty` does **not** omit an empty struct `{"x":"","y":""}`. Putting `parentPair` on the hash DTO would change every historical `definitionHash`, including frozen orange V3 `08c158b6…`. V4 uses `*StudyPair` so v0–v3 hashes stay identical.
3. **Parent `definitionHash` is recomputed with `applyStudyDefaults` on the parsed parent definition** and must equal the parent result’s `definitionHash` and the V4 spec field. Byte hash of the definition **file** is a separate check.
4. **Repo-relative paths and absolute paths both work** (`readRepoFile`). Tests write parent artifacts under `t.TempDir()` with absolute paths. First instance uses repo-relative `research/starstop/studies/…`.
5. **This chapter ran one engine-verification instance.** That is not a research conclusion. Occupancy, lift, and pattern rates inside 429 Stars remain **conditional / exploratory**. Do not read them as certified 3-way interaction or Lens.

---

## What shipped

| Piece | Location |
|-------|----------|
| Parse / validate v4 | `forecast/starlens/study_parse.go`, `study_validate.go` |
| Parent replay | `forecast/starlens/study_parent.go` |
| Sign-tuple patterns | `forecast/starlens/study_pattern.go` |
| `RunStudy` membership filter + `study-result.v4` | `forecast/starlens/study.go`, `study_types.go` |
| CLI | `cmd/star_study` accepts v0–v4 |
| Tests | `forecast/starlens/study_v4_test.go` plus existing v0–v3 suite |

Frozen orange V3 JSON was **not** rewritten.

---

## Tests (`go test ./forecast/starlens/ -count=1`)

PASS, including:

| Test | Check |
|------|--------|
| `TestParseV3RejectsParentKey` | v3 + `parent` fails |
| `TestParseV4RequiresParent` | v4 without parent fails |
| `TestV4SyntheticParentReplayAndPattern` | hash mismatch fails; out-of-range cell fails; JSON deterministic |
| `TestV4PatternZeroDistinctFromMissing` | `0` glyph vs unavailable |
| `TestV4FrozenOrangeResidual429` | **209 A / 220 B / 429 members**; cells 78/131/209 and 131/89/220; source cohorts 2719/2616 |

V0–V3 tests still pass (definition hashes unchanged).

---

## Engine-verification instance (not interpretation)

Definition: `research/starstop/studies/orange-residual-rsx-v4-def.json`  
Result: `research/starstop/studies/orange-residual-rsx-v4-result.json`  
`definitionHash` `13af5a8d107bc990…`

| | |
|--|--|
| Parent cells | `(3,1)` 78/131/209; `(4,1)` 131/89/220 |
| Analysis cohort | 209 A / 220 B / **429** unique |
| `p0Cohort` | 209/429 ≈ 0.487 |
| Source Discovery | 2719 / 2616 (`holdoutDropped`) |
| Nested RSX fields | 15 listed; all nOK 209+220; `collapsedEdges` 0; 5 bins |
| Named pairs | 6; both-OK 209+220 |
| Pattern `rsxSlopeSign4` | nOK 209+220; missing 0; 18 observed codes; one code uses glyph `0` (`-++0`, n=1) |
| Warnings | `holdoutDropped`, `conditionalOnParent`, `notHigherOrderCertified` |

**Does not establish:** that any RSX code or pair predicts Target First outside this orange residual; that orange × RSX is a 3-way interaction; any Lens clause.

A later research chapter should read the result with Wilson intervals, per-cell splits, and sparse-cell caution (`minBinN` 50 vs many pattern codes with n ≪ 50).

---

## Files inspected / changed

Inspected: frozen V4 spec, `RunStudy`, quantile/Wilson, orange V3 def/result, A/B snapshots.

Changed: `forecast/starlens/*` as above, `cmd/star_study/main.go`, this report, optional first-instance JSON.

Unchanged: V0–V3 contracts, orange-midline V3 artifacts, Lens, Compare, overlay dirty tree.

Frozen with the V4-B runner chapter.
