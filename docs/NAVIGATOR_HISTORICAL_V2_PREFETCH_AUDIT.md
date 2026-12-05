# Historical Navigation V2 — Adjacent Island Prefetch (audit)

**Status:** Deferred. Not authorized to implement.  
**Baseline:** `bf0cea2` on `origin/2026-07-06-puvo` (Navigator historical island frozen `757b725`).  
**Debt:** `docs/OPEN_DEBTS.md` — Historical Navigation V2.

Read-only design from Dec 2026. Do not treat this file as an implementation brief until a later explicit approval.

The unused expansion-worker / monotonic-floor notes in `docs/NAVIGATOR_HISTORICAL_EXPANSION_V1_DESIGN.md` are obsolete relative to replace-not-union islands. Do not revive them with this chapter.

---

## Why deferred

Synchronous island load after left-edge history prepend is acceptable. Prefetch adds a second unpublished candidate, candle staging, cancellation, identity matching, and live-Update isolation. Those races are not justified while the frozen path works.

Revisit when historical navigation wait is a real product limit.

---

## Current lifecycle (verified)

Candle left-edge prefetch already exists (`isApproachingLoadedLeftEdge`, runway `max(50, ceil(visibleBars × 0.25))`, chunk 3000). Navigator Execute runs **after** `ColumnarStore.prependMonolith` via blocking `POST /api/navigator/demand`. `runNativePriceIslandHandoff` withholds published streams first. Pack GET is clip-only.

During that window, candles can already belong to the new 9000-bar island while geometry is still the previous window (or withheld). Empty packs must not clear a committed overlay.

## Intended V2 (not to build now)

- Predict the next island as **one history chunk** (up to 3000 bars). At store 9000: overlap 6000, discard 3000 newest.
- One active published island + at most one unpublished candidate for **primary** `currentTf` only.
- Stage `/api/history` without merging until Navigator candidate is ready; then one atomic prepend + engine swap **without** withhold.
- Latest identity wins. Failed or late prefetch falls back to the frozen demand path.
- Catalog: 1m, 3m, 5m, 15m, 30m, 1h. Exclude 10m and 45m. No extra-chart prefetch.

Checkpoints if ever approved: V2.0 prepare, V2.1 activate/cancel/fallback, V2.2 measure 15m then other native TFs.

## Risks that stopped the work

Demand POST is synchronous and withholds. Holding Hydration merge until Ready can stall the left edge. Predicted vs short source replies must retarget, not union. Warmup bars inside Execute are not the FE island identity. 15m end-to-end I/O is unmeasured. Live ticks must never hit prefetch engines.

## Explicit exclusions

No second store, worker framework, N3.2, unlimited retain, MaxLineBars/pivot changes, renderer rewrite, settings menu (that is a separate product chapter).
