# Orange-midline interaction — real-data review

Research interpretation of three independent `study-definition.v3` runs on the frozen orange-midline A/B snapshots. Not a Lens freeze. Not Findings. Not V0-C.

**Engine:** existing `cmd/star_study` / `RunStudy` (no source changes).  
**Archive:** `research/starstop/studies/orange-midline-v0-final.json` was not rewritten.

---

## A. Preflight — PASS

### Source artifacts (read, not rebuilt)

| Artifact | Status |
|----------|--------|
| A `research/starstop/populations/065186c7ebdcd72e1c256613d8cc06cf9b79fe28fb474b80dde7a5d501d9a803.json` | Present. ID match. 2988 members, 0 duplicate refs. |
| B `…/408b8888eeeed11a6c5d08fa1e203b4d4f0fbc06a7234ec0ca6841e108c2249a.json` | Present. ID match. 2912 members, 0 duplicate refs. |
| Outcome `research/starstop/star_sl_outcome.json` | Present (CLI input). |
| Schema 3 `research/starstop/star_snapshot_v3.json` | Present (coordinate attach). |
| Matrix `research/starstop/star_relative_v1.json` | Present. |
| Snapshot A∩B (full membership) | **0** |
| `history.db` | **Not used** by `star_study`. Stop condition does not apply. |

Provenance on both snapshots equals the certified triple and the frozen v0 result:

- Schema 3 `934e2e0d…eee7` commit `975da0d`
- Matrix `8c08c2a6…c3ec8a` commit `0389023`
- Outcome `6a11ed61…cfe62`

### Overlap gate

| Check | Value |
|-------|--------|
| Full snapshot overlap | 0 |
| Discovery-restricted `nOverlap` (all three results) | **0** |
| Pair-valid `nOverlap` (all six pairs) | **0** |

Outcome models were **run**. Occupancy was also run.

### Discovery / Holdout (identical on all three results; matches frozen v0)

| | A | B |
|--|--|--|
| Snapshot members | 2988 | 2912 |
| Holdout dropped | 269 | 296 |
| Discovery cohort `n` | 2719 | 2616 |
| `p0Cohort` | 0.5096532333645736 | |
| `holdoutAt` | 1767225600000 | |

### Three definitions (only `interactionBaselineKind` differs)

| Kind | Definition path | Definition hash | Result path | Result SHA-256 (CLI bytes) |
|------|-----------------|-----------------|-------------|------------------------------|
| `membership_independence` | `research/starstop/studies/orange-midline-v3-membership-independence-def.json` | `08c3e71b6b03fad18f045a668a966205f3395b5346870c20c9fc86b447ba5a37` | `…/orange-midline-v3-membership-independence-result.json` | `fa218fba0369c615b07441f4fa141ba140c32f83a8193fa10a489f5d5a336925` |
| `outcome_lift_product` | `…/orange-midline-v3-outcome-lift-product-def.json` | `08c158b6a0564d1d41e0334891fac697d6651d77d7ef76c16b1071ac67fed2e0` | `…/orange-midline-v3-outcome-lift-product-result.json` | `d0658d600ec573d3cf79356d944a5331695308335ae0f6030e5dd23cf700a1ce` |
| `outcome_odds_product` | `…/orange-midline-v3-outcome-odds-product-def.json` | `7ef6338cb42e39bc5aa5d3edfd86d7b5accac29363d540abc8f5e2ce69667896` | `…/orange-midline-v3-outcome-odds-product-result.json` | `d0afae9c03a41cd37819f53a62b2593d2dabf8cd42110f061b36638e1f8aac5e` |

Three distinct definition hashes (kind is in the hash DTO). Snapshots, provenance, fields, pairs, quantile 5, `minBinN` 50, Wilson, side-align: match.

Frozen v0 definition hash remains `228b72f239a1e70bdd980456305100a71a5f20a92681e1848d50075243ea831f`.

### Pair-valid vs field-level coverage

Slope field-level Discovery OK:

| Field | nOkA | nOkB | missing A/B |
|-------|------|------|-------------|
| M15.MidSlope | 2719 | 2616 | 0 / 0 |
| H1.MidSlope | 2719 | 2616 | 0 / 0 |
| H4.MidSlope | 2719 | 2616 | 0 / 0 |
| D1.MidSlope | 2718 | 2613 | 1 / 3 |

Pair-valid unique N (identical on all three runs):

| Pair | unique N | nA | nB | pair-missing A/B | vs field-level |
|------|----------|----|----|------------------|----------------|
| M15×H1 MidSlope | 5335 | 2719 | 2616 | 0 / 0 | = M15 and H1 nOk |
| M15×H4 | 5335 | 2719 | 2616 | 0 / 0 | = field-level |
| H1×H4 | 5335 | 2719 | 2616 | 0 / 0 | = field-level |
| M15×D1 | **5331** | 2718 | 2613 | 1 / 3 | **4 Stars drop vs M15** |
| H1×D1 | **5331** | 2718 | 2613 | 1 / 3 | same D1 hole |
| H4×D1 | **5331** | 2718 | 2613 | 1 / 3 | same D1 hole |

`p0Pair` = 0.5096532333645736 on 5335-N pairs; **0.509848058525605** on D1 pairs. Do not use field-level D1 rates for those cells.

All six pairs: 5×5 = **25 cells**, no omit, no empty effective bins. Cell unique `n` ranges 66–344. **No cell is below `minBinN` 50.** Label: all **usable**; M15×H1 `(0,0)` n=66 is the **smallest** (still usable).

Validation: X/Y pair-valid bin unique `n` sums to pair N; joint unique `n` sums to pair N; three runs share those N and `p0Pair`. Missing stays missing (D1 miss 1+3, not zeros). Lift `pExpected` never left `[0,1]` on this dataset (no clamp occurred). Odds: **0** unavailable cells (no 0/1 rates).

**Correction vs planning notes:** adjacent TF slopes are almost fully observed; D1 is the only pair-valid leak (4 Stars). Occupancy expected cell mass is ~213 on 5×5 — this is not a sparse matrix.

---

## B. Six named pairs

Wilson 95% is on **observed** cell `p` only. It is **not** an interval for `pExpected` or occupancy `E[n]`.

Lift-product and odds-product **agree to ~0.001** on this picture because `p0Pair ≈ 0.51` (near ½, so multiplicative lift ≈ odds product). They are still different formulas; they are not interchangeable in general (see unit fixture 1.125 vs 0.9).

### 1. M15.MidSlope × H1.MidSlope — N=5335, p0=0.50965

**Membership independence (clustering)**  
Largest occupancy deviations (unique n, E≈213.4):

| ix,iy | n | E[n] | n−E | obs/E |
|-------|---|------|-----|-------|
| 0,0 | 66 | 213.4 | **−147.4** | 0.31 |
| 3,0 | 344 | 213.4 | +130.6 | 1.61 |
| 0,3 | 320 | 213.4 | +106.6 | 1.50 |
| 4,0 | 318 | 213.4 | +104.6 | 1.49 |
| 4,4 | 109 | 213.4 | −104.4 | 0.51 |

Same-extreme bins (both lowest, both highest) are **under-occupied**. Mixed-TF bins are **over-occupied**. This is bin clustering, not an outcome claim.

**Outcome lift product**  
Largest |p−pExpected|: `(0,0)` p=0.606 vs 0.499 (diff +0.107), n=66, Wilson **0.485–0.715** — covers both pExpected and p0. `(0,2)` p=0.484 vs 0.544 (diff −0.060), n=219, Wilson 0.419–0.550 — covers both.

**Outcome odds product**  
Same cells, pExpected 0.500 and 0.544, differences +0.106 and −0.060. No unavailable.

**Story:** Strong **occupancy** structure (15m vs 1h slopes do not sit in the same quantile). **Outcome** at those cells is compatible with the marginal reference; Wilson at `(0,0)` is wide.

### 2. M15.MidSlope × H4.MidSlope — N=5335, p0=0.50965

**Occupancy:** max |n−E| is only **+40.6** at `(4,0)` n=254 (ratio 1.19). Much weaker clustering than M15×H1.

**Lift / odds:** `(2,1)` p=0.428 vs ~0.495 (diff −0.067), n=215, Wilson **0.364–0.495** — **excludes p0** (0.510); pExpected sits on the upper bound. `(3,0)` p=0.422 vs 0.478, n=232, Wilson 0.361–0.487 — excludes p0, covers pExpected.

**Story:** Little occupancy news. A few cells sit **below** p0 after accounting for marginal lifts, with usable n. Effect size is modest (~6–7 pp vs reference).

### 3. M15.MidSlope × D1.MidSlope — N=**5331**, p0=0.50985

**Occupancy:** no cell with |n−E| > 40. Max |n−E| ≈ 28 at `(1,0)` n=186.

**Lift / odds:** `(3,1)` p=**0.373** vs ~0.460 (diff **−0.087**), n=209, Wilson **0.310–0.441** — **excludes p0 and pExpected**. `(4,1)` p=0.595 vs ~0.510 (diff +0.086), n=220, Wilson 0.529–0.658 — excludes p0 and pExpected.

**Story:** **Opposite of pair 1.** Occupancy is near independent. Joint **outcome** at two D1-Y bins is **not** explained by the pair-valid multiplicative/odds reference. D1 missingness is 4 Stars only; it does not create these cells. Still not a Lens rule: no Holdout, no causality, modest n, one study.

### 4. H1.MidSlope × H4.MidSlope — N=5335, p0=0.50965

**Occupancy:** `(0,0)` n=93 vs E 213 (diff **−120**); `(2,0)` n=320 vs 213 (+107); `(4,4)` n=129 vs 213 (−84). Same-extreme avoidance, similar to M15×H1, weaker.

**Lift / odds:** largest |p−pExpected| `(4,3)` +0.067 n=182 and `(4,4)` −0.060 n=129; both Wilson intervals **cover** pExpected and p0. `(2,2)` p=0.596 vs 0.544, n=166, Wilson 0.520–0.668 — covers pExpected, **excludes p0** (joint lift vs mix, not vs interaction reference).

**Story:** Occupancy clustering again. Outcome vs **interaction** reference is small and mostly inside Wilson. Do not treat `(2,2)` joint lift vs p0 as interaction.

### 5. H4.MidSlope × D1.MidSlope — N=5331, p0=0.50985

**Occupancy:** `(0,0)` n=144 vs 214 (−70); `(4,4)` n=145 vs 213 (−68); mixed `(0,3)` +52. Moderate same-extreme avoidance.

**Lift / odds:** max |diff| `(2,0)` p=0.574 vs 0.514 (+0.059), n=230, Wilson 0.509–0.636 — covers pExpected and p0.

**Story:** Occupancy without a matching outcome-reference gap.

### 6. H1.MidSlope × D1.MidSlope — N=5331, p0=0.50985

**Occupancy:** no |n−E| > 40.  
**Lift / odds:** no |p−pExpected| > 0.05 (max ~0.041, n=226, Wilson covers p0).

**Story:** Quiet pair on all three views.

---

## C. Sample size

All 150 cells (6×25) have unique n ≥ 66. None are **thin** under the study’s `minBinN=50`. Smallest: M15×H1 `(0,0)` n=66 (widest Wilson). Largest: M15×H1 `(3,0)` n=344.

Cells were **not** dropped for ranking. Candidate caps in the JSON are a view; the archive keeps all cells.

---

## D. Comparison

Start from frozen V0: orange-midline **univariates did not separate cleanly**. That still holds (p0≈0.51; bin lifts stay near 1).

| Pair | Occupancy | Outcome vs lift/odds reference |
|------|-----------|--------------------------------|
| M15×H1 | **Strong clustering** (same-quantile avoided) | Outcome refs ≈ observed; Wilson covers |
| H1×H4 | Strong–moderate clustering | Small outcome diffs; mostly covered |
| H4×D1 | Moderate clustering | Small outcome diffs; covered |
| M15×H4 | Weak clustering | A few cells below p0; modest |
| M15×D1 | **Near independent occupancy** | **Largest outcome-reference gaps** (`(3,1)`, `(4,1)`) |
| H1×D1 | Near independent | Quiet |

**Occupancy ≠ outcome.** M15×H1 is the occupancy story. M15×D1 is the only pair where observed p is clearly off both p0 **and** the pair-valid lift/odds reference, **without** occupancy outliers.

**Lift product vs odds product:** on this dataset they tell the **same** story (p0 near ½). They did not disagree here. They remain separate models for later series where p0 is far from ½ or lifts are large (`pExpected` can leave `[0,1]` only for lift product).

**Marginals:** for M15×H1, the multiplicative reference already predicts p≈0.50 at `(0,0)`; extra occupancy emptiness does not buy a usable Target-first edge. For M15×D1, marginal product does **not** fully account for `(3,1)` / `(4,1)` — that is a **named** residual, not a strategy.

**Timeframes:** adjacent 15m–1h and 1h–4h show **quantile anti-alignment**. Daily pairs do not show that occupancy pattern; only 15m×D1 shows outcome residuals.

**Missingness:** D1 drops 4 Stars. That is not the occupancy or outcome story.

---

## E. Explicit non-conclusions

- No causality.
- No validated predictive edge (Discovery only; **no Holdout**).
- **No Lens condition** and no SaveChild from these cells.
- **No Findings** minted (`resultHash` recorded as file SHA-256 for audit only, not identity).
- **No V0-C / UI** approved. If anything were later painted: occupancy heat (n vs E) and outcome (p vs pExpected) must stay **separate** glyphs; do not color occupancy as lift.
- Lift product was **not** observed outside `[0,1]` here; the synthetic 1.125 example still forbids treating it as a probability.

---

## Operator note

This chapter did not change Go, Lens, Compare, snapshots, or `orange-midline-v0-final.json`.
