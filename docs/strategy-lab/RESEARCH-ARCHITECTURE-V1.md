# Strategy Lab — Research Architecture V1

**Architecture contract.** Operator accepted and frozen **STRATEGY-LAB-RESEARCH-ARCHITECTURE-V1**. Specification only. Does not implement anything.

Does **not** authorize V0-C, a Finding library, a higher-order runner, temporal/event infrastructure, Holdout fitting, strategy, Simulate, or execution.

Does **not** modify frozen **STRATEGY-LAB-STUDY-V0-A** (`docs/strategy-lab/STUDY-V0-A.md`) or **STRATEGY-LAB-STUDY-V0-B** (runner `forecast/starlens` + `cmd/star_study`, artifact `research/starstop/studies/orange-midline-v0-final.json`).

Lens BUILD, Compare membership, overlay lifecycle, and accepted Strategy Lab chrome stay as they are.

Related: [STUDY-V0-A.md](STUDY-V0-A.md) (study process), V0-B implementation (`forecast/starlens/study*.go`). Evaluator / populations: `forecast/starlens`. Snapshot clock: [DATA.md](DATA.md).

**Status:** accepted / frozen (specification). Implemented: no. Tested: n/a (docs). V0-C, Finding library, and k-way runner not authorized.

---

## Corrections to the planning prompt

1. **Lift baselines are not interaction.** `cohort_p0` and `pair_valid_p0` are **`liftBaselineKind`** (V0-B). Interaction is a **separate** optional property **`interactionBaselineKind`**.
2. **Product of probability lifts is not statistical independence.** `p0 × lift_X × lift_Y` is a **descriptive multiplicative lift reference** (`outcome_lift_product`). Class-conditional independence of X and Y given exclusive A/B uses the **odds / likelihood-ratio** form (`outcome_odds_product`). Do not alias one as the other.
3. **Outcome-class models fail closed when cohorts overlap** (`nOverlap > 0`). A and B are not mutually exclusive classes. Occupancy (`membership_independence`) may still use unique refs.
4. **Finding identity binds a result artifact from the first Finding implementation.** Identity includes `resultHash` (SHA-256 of canonical `study-result.v0` bytes). Do not add `resultHash` later into an identity that previously omitted it. Identity body uses hashes, strings, and integer coordinates — not float bounds.
5. **Unknown requested analysis must fail closed.** A runner must reject a definition that asks for capabilities it does not compute. Silent omit of named relationships is a research defect. New analytical capabilities use a **new definition `version` string**; V0-B already rejects `version != study-definition.v0`.
6. **Findings are not the candidate cap.** Any preserved bin or cell may become a Finding. Weak cells stay in the result.
7. **Do not mint Finding files in this chapter.** Orange-midline JSON is inconclusive study evidence, not a Finding store.
8. **`with` / `against` / `flat` stay diagnostic counts** (V0-B).

---

## 1. Product

Strategy Lab is a **growing, reproducible evidence system**.

It explores a **deliberately named** space of measurements and relationships. It does not search an exhaustive space of trading rules or thresholds.

Central law:

> Every measurement and relationship is an explicit research question. Every result is preserved as evidence. New discoveries extend the evidence graph without rewriting previous findings.

Success is **reliable reusable knowledge**, not the count of impressive signals.

Weak individual results are **kept**, labeled, and eligible for later **named** combination. They are not deleted for failing a significance gate.

Orange-midline V0 remains an **inconclusive preserved result**, not a failed product and not a Lens condition.

---

## 2. Scope and non-goals

### In scope (this document)

- Two engines: Lens filter vs research.
- Named relationship space and cost model.
- Joint evidence vs lift vs named interaction (separate properties).
- Finding identity (artifact-bound) and immutability.
- Fail-closed definition versions for new analysis.
- Compare **payload** boundary (membership vs research JSON).
- Conceptual visual hierarchy (not pixels).
- Temporal research as a **future study kind** (boundary only).

### Out of scope (forbidden in this chapter)

- V0-C / Research Results UI / Finding library / k-way runner / temporal runner.
- Automatic beam search, Cartesian catalog search, auto-Lens, strategy, Simulate, Holdout tuning.
- Changes to Lens, Compare membership, `POST {a,b}`, V0-A text, V0-B **code or artifacts**.
- Unused `Version`/`Revision` fields, plugin systems, graph/SQL product selection, migration frameworks.
- Pixel layouts, CSS, chart libraries, parallel coordinates of thousands of Stars, event-sequence charts.

---

## 3. Terminology

| Term | Meaning |
|------|---------|
| **Star** | One research row, identity `StarRef` (index, `DecisionAt`, side) as in Lens/V0-B. |
| **Population / snapshot** | Saved Lens membership + recipe + provenance. |
| **Cohort A / B** | Discovery-restricted snapshot members used by a study (`split: discovery`). |
| **Lens BUILD** | AND of clauses; **filter**; produces a population. |
| **Research engine** | Named measurements and relationships; **evidence**; produces a study result (V0-B today). |
| **Measurement** | One catalog field ID after study transforms (e.g. side-aligned slope). |
| **Bin** | One effective quantile interval of one measurement (`discovery_rank_v1`, `right_closed_le`). |
| **Named relationship** | Explicit list in the study definition: univariate, pair, or optional k-way. |
| **Joint evidence** | What is observed in a named slice (bin, pair cell, k-way cell). |
| **`liftBaselineKind`** | How lift is defined vs the A/B mix (`cohort_p0` or `pair_valid_p0`). Not interaction. |
| **`interactionBaselineKind`** | Optional second comparison vs occupancy or outcome-reference formulas below. |
| **Finding** | Immutable content-hashed slice of a **hashed result artifact**. Not a strategy. |
| **Quality label** | Descriptive (`thin`, `modest`, `exploratory`, …). Not a delete gate. |

**Membership count:** Stars counted inside one cohort (A or B).  
**Unique-Star count:** distinct `StarRef` in a slice of A∪B (overlap deducted). V0-B already separates these.

---

## 4. Architectural laws

1. **Two engines.** Filter membership and research distributions are separate. Same Compare **surface** later is allowed; **payloads stay separate**.
2. **Never** compute research statistics by AND-ing Lens clauses and calling the remainder a joint distribution. A Lens child is a **new population**, not a pair cell.
3. **Named questions only.** No catalog Cartesian product. No automatic promotion of pairs to triples.
4. **Discretize once** per field per study (V0-B quantile method). Combinations are bin indices, not new thresholds.
5. **Keep all cells** of named relationships, including weak and low-count. Candidate ranking is a view, not the archive.
6. **Joint ≠ lift ≠ interaction.** Lift uses `liftBaselineKind`. Interaction uses optional `interactionBaselineKind`. No universal `interactionScore`. No silent baseline substitution. Do not display cohort lift as interaction.
7. **Findings are immutable** and bound to a **result artifact hash**. Later studies **reference** hashes. Combining evidence is a **new** study.
8. **Go owns math.** Browser paints packed JSON. No re-binning, no Wilson in JS.
9. **Extend V0-A/V0-B.** Do not invent a second study engine.
10. **Causality.** No HTF or future bar that would be illegal on the V0-A clock. Temporal kinds inherit that rule.
11. **Sockets, not plants.** Every new field in the definition has a consumer in the **same future implementation chapter**, or it stays out of the wire.
12. **Fail closed.** A runner must reject any definition that requests analysis it does not support. It must never silently omit named measurements or relationships. New capabilities require a new definition `version` that older runners reject.

---

## 5. Two engines

| | Star Lens BUILD | Research engine (V0-B today) |
|--|-----------------|------------------------------|
| Question | Which Stars remain? | How do named measurements sit together? |
| Operation | AND clauses | Distributions, joint cells |
| Output | Population snapshot | `study-result.v0` |
| Changes membership | Yes | No (reads saved Members; does not rewrite them) |
| Compare API | Membership `POST {a,b}` | **Not** that API |

Progressive Lens filters may be **shown** with the population scale (retained %). That scale is **not** an interaction matrix.

---

## 6. Named relationship space

Supported **conceptual** orders:

1. **Univariate** — one field, all effective bins.
2. **Operator-named pair** — two field IDs, **all** effective-bin × effective-bin cells (V0-B).
3. **Optional operator-named k-way** — three or more field IDs **listed in the definition**. Not inferred.
4. **Temporal study kind** — future document; not AND of 1–3.

**Cost** is “named questions × selected bins,” not “all thresholds × all indicators.”

Example (current orange-midline, already executed): 12 fields × 5 bins + 6 pairs × 25 cells. Adding one named triple is +125 cells on those quantile indices, not a new percentile search.

**Forbidden:** auto beam search; auto “promote interesting pairs”; scanning unused catalog IDs.

Promoting a pair to a k-way study is an **operator** decision: new definition, new `definitionHash`, and (when that analysis is implemented) a **definition version** the V0-B runner rejects.

---

## 7. Joint evidence (mandatory for every named slice)

For a univariate bin, pair cell, or future k-way cell, the result **must** be able to supply (V0-B already does for bins/cells):

- Field IDs, timeframes, kinds, effective bin indices, interval bounds (`lo`/`hi`, open ends).
- Membership `nA`, `nB`.
- Unique-Star `n` (A∪B in the slice).
- `shareA` / `shareB` with dens `nOkA` / `nOkB` (univariate).
- Outcome `p` = unique A in slice / unique `n` (Wilson on that `n`).
- **Lift** using `liftBaselineKind` (`p0` or `p0Pair`), lift, `pLo`, `pHi`.
- Coverage: `aRetained` = `nA / cohortA.n`, `bRetained` = `nB / cohortB.n`.
- Explicit den strings (V0-B: `pDen`, `shareDenA`, `aRetainedDen`, …).

This block is **joint (or univariate) fact**. It does not claim that two fields **interact**.

---

## 8. Lift vs interaction (two properties)

### 8.1 `liftBaselineKind` (V0-B)

| Value | Formula | Use |
|-------|---------|-----|
| `cohort_p0` | `p0 = \|A\| / \|A ∪ B\|` unique (V0-B `p0Cohort`). `lift = p / p0`. | Univariate bins. |
| `pair_valid_p0` | `p0Pair = nBothOkA / unique(pair-valid A ∪ pair-valid B)`. | Named pair cells. |

These answer: “is slice outcome different from the A/B mix?” They are **not** X–Y interaction.

V0-B default: univariates `cohort_p0`; pairs `pair_valid_p0`. **No interaction object.** That is correct.

### 8.2 `interactionBaselineKind` (optional; not in V0-B)

Omitted or inapplicable ⇒ **joint evidence only**; no interaction claim.

#### `membership_independence`

- **Question:** Is **occupancy** of cell `(ix, iy)` the product of X-bin and Y-bin membership shares on the **same unique pair-valid pool**?
- **Expected unique n:** `E[n_ij] = n_{X=i} × n_{Y=j} / N` with `N` unique pair-valid Stars; `n_{X=i}` unique Stars in X bin `i` **among pair-valid**.
- **Report:** observed unique `n`, `E[n]`, difference and/or ratio. **Not** an outcome `p`.
- **Overlap:** allowed (unique refs). Does not model class-conditional outcome.
- **Limitation:** Says nothing about target-first rate. Sparse cells make `E[n]` noisy. Must not mix pair-valid `N` with univariate `nOk`.

#### `outcome_lift_product`

- **Question (descriptive):** How does cell `p` compare to the **product of univariate lifts** on the pair-valid pool?
- **Formula:** `p_ref = p0Pair × lift_X[ix] × lift_Y[iy]` with lifts recomputed on **pair-valid unique Stars**.
- **Not** an independence expectation. Do not call it independence.
- **Overlap:** **fail closed** (`nOverlap > 0`). Outcome is not a two-class partition.
- **Limitation:** `p_ref` can leave `[0,1]`; do not clamp to invent a pass. Do not reuse V0-B field-level lifts when missingness differs from pair-valid.

#### `outcome_odds_product`

- **Question:** Named **class-conditional independence** of X and Y given exclusive labels A vs B (naive-Bayes / odds product).
- Let `p0` be `p0Pair` on the pair-valid unique pool, `p_X` / `p_Y` the pair-valid univariate outcome rates of those bins.
- `O0 = p0 / (1 - p0)` (fail closed if `p0` is 0 or 1).
- `LR_X = (p_X / (1 - p_X)) / (p0 / (1 - p0))` (fail closed if a rate is 0 or 1).
- `LR_Y` likewise.
- `p_exp = (O0 × LR_X × LR_Y) / (1 + O0 × LR_Y × LR_X)`.
- Compare observed cell `p` to `p_exp`. Wilson stays on observed `p` and unique cell `n`.
- **Overlap:** **fail closed**. Requires mutually exclusive A and B.
- **Limitation:** This is one named independence reference, not “the” interaction. Pair-valid univariate rates must be computed on the same pool as the cell.

### Rules

- Compatible unique-Star identities and dens. No mixing Discovery with Holdout. No mixing pair-missing Stars into pair baselines.
- Do not substitute `liftBaselineKind` for `interactionBaselineKind` in reports or UI.
- Do not introduce other scores in this architecture. A later spec may add a named kind; it does not alias an old kind.

---

## 9. Findings

A Finding is a **frozen reference** to one result slice. It is not a Lens clause and not sequential chrome (`Finding #14` is display-only).

### Identity (frozen rule for the first Finding implementation)

A Finding **must bind one immutable result artifact**, not merely a study definition.

`resultHash` = SHA-256 hex of the **canonical `study-result.v0` bytes** as produced by the CLI (the same bytes V0-B already treats as deterministic).

Finding identity = SHA-256 hex of **canonical JSON** of:

```text
{
  "coordinates": { ... },
  "relationshipId": <string>,
  "resultHash": <string>
}
```

`coordinates` for univariate: `{ "effectiveBin", "fieldId" }` (integer bin).  
For a pair: `{ "ix", "iy", "xField", "yField" }`.  
For future k-way: ordered field IDs and integer index tuple as listed in the definition.

**Canonical JSON:** UTF-8, object keys sorted lexicographically at every level, no insignificant whitespace. Identity contains **no floats**. Interval bounds live on the **record**, copied from the hashed result.

Do **not** later insert additional identity fields (including a delayed `resultHash`). That would rename existing Findings.

Snapshot IDs, `definitionHash`, and `split` are **inside the hashed result**; they need not be duplicated in the identity body.

**Collision:** identical hash ⇒ identical Finding. Do not insert a second row. Different payload with the same hash is a serialization bug (fail closed).

This chapter does **not** emit `resultHash` on V0-B results. The first Finding-library chapter adds `resultHash` to the result (or hashes the artifact file) **and** uses it in Finding identity from that chapter’s first mint.

### Record (preserve or reference)

- Finding hash (identity).
- `resultHash`, `definitionHash` (from the artifact).
- `relationshipId`, kind (`univariate` | `pair` | `kway`).
- Field IDs, timeframes, kinds.
- Bin indices and exact bounds (from the artifact).
- `nA`, `nB`, unique `n`.
- All den strings used.
- `p`, `liftBaselineKind`, lift, Wilson `pLo` / `pHi`.
- Optional interaction block: `interactionBaselineKind`, expected/reference value, observed vs expected — **omitted** if no claim.
- Provenance by reference to the hashed result.
- Quality label; optional note.

Quality examples: `thin` (small unique `n`), `modest` (small |p − p0|), `exploratory` (interaction not claimed). **Not** eligibility for save, rank, or Lens.

### Lifecycle

A later study **lists Finding hashes as inputs**. It does not patch source records. A combination study has a new definition, new result artifact, and new Findings.

---

## 10. Additive contract and fail-closed versions

Keep **`study-definition.v0`** / **`study-result.v0`** for the V0-B runner.

**Law:** `study-definition.v0` must not request k-way relationships, interaction baselines, or Finding refs. Those capabilities ship as a **new definition version string** (for example `study-definition.v1` when an implementation chapter exists).

V0-B (`study_validate.go`) already rejects `version != study-definition.v0`. That is the fail-closed path for older runners. Extra JSON keys on a **v0** file must not be used to smuggle unsupported analysis (`encoding/json` would ignore them).

Any runner that **does** advertise a version must reject named measurements or relationships it cannot compute. Silent incomplete results are forbidden.

**Do not** patch V0-B in this chapter. The first chapter that adds analysis keys owns the fail-closed parser for that version.

**Do not** add unused `revision`, plugin URLs, or a second `engine` enum.

Until a Finding chapter exists, the compact V0-B result **is** the archive.

**Incompatible change** would be required only if identity or dens were redefined (e.g. dropping unique-Star `n`). That is rejected.

---

## 11. Data flow and ownership

```text
exchange / archive facts
        → market Frame / Schema 3 (unchanged)
        → starlens table + saved Populations (Lens)
        → RunStudy (Go) → study-result.v0 JSON
        → (future) Compare Research Results paints JSON
        → (future) Finding records hash slices of a hashed result artifact
```

| Owner | Owns |
|-------|------|
| `exchange` / `market` | Bars, indicators, Schema 3 facts |
| Lens | Clauses, saved Members |
| Study runner | Quantiles, dens, Wilson, named joints |
| Compare membership | Set algebra A vs B |
| Future Research Results UI | Paint only |
| Future Finding store | Immutable hashed slices + references |

`decision` / live `server` Frame path stay out of this research loop.

---

## 12. Compare integration boundary

**Membership Compare (frozen behavior):** who is only-A, only-B, both; outcome pictures already on that path. API: existing `POST {a,b}`. **No** research bins.

**Research Results (future UI chapter, not authorized here):** load a `study-result.v0` (path or hash) **beside** membership Compare. Same Lab room, **second data source**.

Conceptual layout only: membership scale (who) vs research distributions/matrices (how measurements relate). Do not mix retained-% from Lens AND into a pair-cell color. Do not paint lift vs `p0` as interaction.

Provenance of a painted cell = the result slice (and Finding hash if minted). The UI must not recompute `p`.

---

## 13. Visual information principles (not pixels)

1. **Population scale** — A/B sizes, exclusive/shared, optional Lens retained % (filter engine).
2. **Full univariate distribution** — all effective bins, A vs B, not only candidates.
3. **Pairwise matrix** — every cell; encode **rate** and **unique n** (weight). Selection shows bounds, dens, Wilson, lift kind, optional interaction kind.
4. **Timeframe strip** — one measurement kind across definition TFs.
5. **Finding links** — from a slice to its hash when Findings exist.

Keep (1) visually distinct from (3).

Do not: parallel coordinates of raw Stars; event timelines before a temporal contract; a second app.

---

## 14. Temporal research (future kind)

Not a Boolean AND of Star-bar bins.

| Topic | Belongs in a later **temporal** definition |
|-------|------------------------------------------|
| Values on the Star bar | Current study kind (V0-B) |
| Values **before** the Star, causal | New measurement kind + window |
| Events in an explicit window | Event dictionary + causal close times |
| Order and Δt of events | Sequence contract |
| Look-ahead | **Forbidden** (V0-A clock) |

No event FSM, sequence runner, or temporal DSL in this document.

---

## 15. Compatibility with V0-A / V0-B

| Item | Status |
|------|--------|
| Discovery split, recipes, unique dens, Wilson, named pairs, all cells, candidate rank (lift then `nA`) | Frozen V0-B; unchanged |
| Sign classes as diagnostics | Frozen V0-B; unchanged |
| Orange-midline artifact | Inconclusive evidence; do not retune |
| `liftBaselineKind` as documented for V0-B | Spec clarification; wire unchanged |
| `interactionBaselineKind`, Findings, k-way, `resultHash` | Spec only; not in V0-B wire |
| Unknown `version` | V0-B already fail-closed |
| V0-C | Not authorized |

---

## 16. Open questions

1. **Pair-valid univariate rates** for `outcome_lift_product` / `outcome_odds_product` when missingness differs from field-level `nOk` (e.g. D1 vs M15). Exact recomputation table is an implementation chapter.
2. **Quality label vocabulary** beyond `thin` / `modest` / `exploratory` — operator may extend; not a gate.
3. **k-way cell storage** (full 5^k vs sparse named cells) — only when a definition first includes k-way; default remains “all cells of that named tuple.”
4. **Canonical bytes of `resultHash`** (indent vs compact) — the Finding chapter must freeze the exact CLI encoding already used for V0-B determinism (`MarshalIndent` today). Identity itself has no floats.

Unresolved items stay unresolved. They do not authorize code.

---

## 17. Stop

This file is the frozen architecture contract for **STRATEGY-LAB-RESEARCH-ARCHITECTURE-V1**.

Implementation of UI, Findings, k-way, interaction math, or temporal engines requires a **new named chapter**.
