# Orange-midline — M15 × D1 continuous residual review

Read-only investigation of Discovery pair-valid Stars in frozen cells `(3,1)` and `(4,1)`. No engine, Lens, or quantile change.

**Correction to the planning prompt:** the two cells share a **vertical** quantile wall (aligned M15 cut `0.02499…`) at the **same** D1 bin. That looks like a discretization artifact until you check distances to that wall. The residual **survives** after dropping observations near the cut. It is **isolated** in the 5×5 grid, not a smooth M15–D1 diagonal.

Percentiles below use the study rank `sorted[floor((n−1)·p)]` (same family as `discovery_rank_v1`), not a different interpolation.

---

## A. Data integrity — PASS

| Item | Value |
|------|--------|
| A snapshot | `065186c7ebdcd72e1c256613d8cc06cf9b79fe28fb474b80dde7a5d501d9a803` |
| B snapshot | `408b8888eeeed11a6c5d08fa1e203b4d4f0fbc06a7234ec0ca6841e108c2249a` |
| Provenance | Schema 3 `934e2e0d…eee7` / Matrix `8c08c2a6…c3ec8a` / Outcome `6a11ed61…cfe62` (certified; unchanged) |
| Split | Discovery (`DecisionAt < 1767225600000`) |
| Holdout dropped | A 269, B 296 (same as V3 JSON) |
| Extracted pair-valid unique N | **5331** (A 2718, B 2613, overlap 0, unique keys 5331) |
| Missing | D1 not OK skipped; not stored as 0 |
| Bin assignment | Frozen V3 field edges + `right_closed_le` (`v <= edge[i]`) |
| Aligned slope | `sideSign × raw` (`up` +1, `down` −1); unknown side skipped (none in this extract) |

**Cell reconciliation (exact vs lift-product result JSON):**

| Cell | extract nA / nB / n | frozen nA / nB / n |
|------|---------------------|---------------------|
| (3,1) | 78 / 131 / **209** | 78 / 131 / 209 |
| (4,1) | 131 / 89 / **220** | 131 / 89 / 220 |

All 25 cells sum to 5331. One B Star in `(3,1)` sits **exactly** on the M15 upper edge (`0.02499297358517083`) and is correctly assigned to bin 3 (right-closed).

Extractor was a disposable helper (`research/starstop/tmp_m15d1`); removed after this report. Production `forecast/starlens` was not modified.

---

## B. Existing cell results (frozen V3)

**X (M15.MidSlope, aligned)** edges:  
`-0.7203187149230388`, `-0.3699375950071442`, `-0.1443784048118033`, `0.02499297358517083`

**Y (D1.MidSlope, aligned)** edges:  
`-0.9881273109255488`, `-0.11273482703755633`, `0.11468157171668736`, `0.9782344833134147`

| | `(3,1)` | `(4,1)` |
|--|---------|---------|
| X interval | `(-0.1443784048118033, 0.02499297358517083]` | `(0.02499297358517083, +∞)` |
| Y interval | `(-0.9881273109255488, -0.11273482703755633]` | same |
| nA / nB / n | 78 / 131 / 209 | 131 / 89 / 220 |
| Observed p | **0.37320574162679426** | **0.5954545454545455** |
| Wilson 95% (observed only) | 0.3104773464989045 – 0.44051101688828104 | 0.529499262990764 – 0.6581335384628919 |
| `p0Pair` | 0.509848058525605 | same |
| Lift-product `pExpected` | 0.4597456637428896 | 0.5094816175162007 |
| Lift-product p − pExpected | −0.08653992211609536 | +0.08597292793834473 |
| Odds-product `pExpected` | 0.4588089251042428 | 0.5098592989226974 |
| Odds-product p − pExpected | −0.08560318347744855 | +0.08559524653184802 |

Lift and odds references **agree** (p0 near ½). Wilson **excludes** p0 and both `pExpected` values in **both** cells.

Meaning of the boxes: `(3,1)` is **near-flat / slightly-with 15m** (aligned M15 straddling 0 from below) **and moderately-against Daily**. `(4,1)` is **clearly-with 15m** and the **same** Daily against-bin.

---

## C. Continuous distributions inside the cells

Cliff’s δ is descriptive (A vs B on that axis). |δ| ≈ 0.11 is small. No significance test.

### `(3,1)` — aligned M15

| | min | p10 | p25 | med | p75 | p90 | max | mean | sd |
|--|-----|-----|-----|-----|-----|-----|-----|------|-----|
| A (n=78) | −0.14247 | −0.11865 | −0.09239 | −0.04683 | −0.01584 | 0.00186 | 0.02412 | −0.05273 | 0.04566 |
| B (n=131) | −0.14375 | −0.11884 | −0.10092 | −0.06107 | −0.02395 | 0.00179 | **0.02499** | −0.06118 | 0.04534 |

Cliff δ (M15, A vs B) = **+0.107** (A slightly higher aligned 15m than B). Overlap of ranges is essentially the **whole** X interval.

### `(3,1)` — aligned D1

| | min | p10 | p25 | med | p75 | p90 | max | mean | sd |
|--|-----|-----|-----|-----|-----|-----|-----|------|-----|
| A | −0.9442 | −0.8145 | −0.6284 | −0.4336 | −0.1962 | −0.1368 | −0.1128 | −0.4501 | 0.2457 |
| B | −0.9825 | −0.7930 | −0.6323 | −0.3757 | −0.2142 | −0.1408 | −0.1137 | −0.4344 | 0.2502 |

Cliff δ (D1) = **−0.044**. A and B Daily values are not separated.

Side mix is balanced (A 41 up / 37 down; B 63 up / 68 down). The residual is not a leftover side-alignment artifact.

### `(4,1)` — aligned M15 (open high)

| | min | p10 | p25 | med | p75 | p90 | max | mean | sd |
|--|-----|-----|-----|-----|-----|-----|-----|------|-----|
| A (n=131) | 0.02602 | 0.05692 | 0.1035 | 0.1872 | 0.3924 | 0.6965 | 1.685 | 0.3014 | 0.2956 |
| B (n=89) | 0.03031 | 0.05003 | 0.0943 | 0.1682 | 0.3204 | 0.5247 | 1.304 | 0.2456 | 0.2246 |

Cliff δ (M15) = **+0.091**. Both cohorts span a **wide** open tail; A’s mean is higher but distributions overlap heavily.

### `(4,1)` — aligned D1

Cliff δ = **+0.034**. Medians −0.413 (A) vs −0.443 (B). No material Daily separation inside the cell.

**2-D:** Pearson corr(M15, D1) inside cells is weak (`(3,1)` A −0.21, B −0.03; `(4,1)` A −0.03, B +0.07). No clear diagonal cloud.

---

## D. Boundary analysis

Shared X wall: `0.02499297358517083` (bin 3 right = bin 4 left).

| Check | Result |
|-------|--------|
| Stars with \|aligned M15 − wall\| ≤ 0.02, iy=1 | n=33, p=0.485 (not 0.37 or 0.60) |
| Drop \|Δwall\| ≤ 0.02 from `(3,1)` | n=192, **p=0.370** (unchanged) |
| Drop \|Δwall\| ≤ 0.02 from `(4,1)` | n=204, **p=0.598** (unchanged) |
| Drop 10% of `(3,1)` closest to X-hi | p=0.370 |
| Drop 10% of `(4,1)` closest to X-lo | p=0.605 |
| `(3,1)` A/B within 10% of X-interval width of nearest X bound | 8/78 and 15/131 — similar rates, not A-only |

Y-interval is wide (~0.875). Many points are nearer the **Daily** edges than the X wall; A and B Y-nearest-bound distributions match.

**Conclusion:** the residual is **not** a pile-up on the M15 cut. Right-closed equality on the wall is one B Star and does not move p.

---

## E. Neighboring-cell context

Observed p on the frozen 5×5 (same extract):

**Row iy=1 (same Daily bin):**  
`(0,1)` 0.495 (n=210) · `(1,1)` 0.523 (220) · `(2,1)` 0.488 (205) · **`(3,1)` 0.373 (209)** · **`(4,1)` 0.595 (220)**

**Column ix=3:** 0.466, **0.373**, 0.477, 0.527, 0.515  
**Column ix=4:** 0.502, **0.595**, 0.531, 0.486, 0.500  

No monotone gradient in M15 inside Daily bin 1. The dip and the bump are **adjacent** and **localized** to this Y bin. That is a 2-cell island, not a broad regime stripe.

---

## F. Interpretation

| Question | Answer |
|----------|--------|
| Broad continuous M15–D1 relationship? | **No.** Neighbors stay near p0; within-cell corr is weak. |
| Narrow region inside the quantile cell? | **Not at the shared X wall.** Inside `(4,1)` the open M15 tail is wide; A/B still overlap. |
| Boundary-sensitive (cut creates the residual)? | **Weakened.** Removing near-cut Stars leaves p≈0.37 and ≈0.60. |
| Driven by a handful of points? | **No.** n=209 and 220; min cell n on the pair is 186. |
| Hidden continuous configuration? | **Unproven.** Within-cell Cliff δ on both axes is small (~0.03–0.11). The 5-bin residual is **not** explained by A sitting in a different corner of the same rectangle than B. |
| Supports the V3 residual observation? | **The cell rates are real on this Discovery extract.** Continuous evidence **does not** show a simple slope-vs-slope cloud that would justify a new cut. **Inconclusive** as a market mechanism. |
| Lift vs odds | Same residual magnitude (~8.6 pp vs reference) on both models. |

The interesting object is **the pair of opposite residuals in adjacent X bins at one Daily quantile**, not a smooth 15m×Daily surface. Possible remaining explanations (not tested here): time clustering of Stars, other Schema 3 covariates, or chance in one Discovery pass.

---

## G. Explicit non-conclusions

- No validated predictive edge; **no Holdout**.
- No causality.
- **No Lens condition**, no new population, no threshold search.
- No Findings, no V0-C.
- Do not treat `(3,1)` / `(4,1)` as “15m with vs flat given daily against” as a trading rule: within-cell A/B slopes barely differ; the label is the **bin**, not a clean regime.

**Limitations:** one pair, five frozen bins, Discovery only, BTCUSDT Schema 3 picture, side-aligned oscillator slopes (not price trend). Unresolved: whether the 2-cell island repeats on Holdout or another symbol — that would be a **new authorized** study, not this extract.
