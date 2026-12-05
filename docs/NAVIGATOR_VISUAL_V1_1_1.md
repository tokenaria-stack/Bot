# Navigator Visual V1.1.1 — Historical Coverage and Price Crosshair

**Status:** implemented in working tree, not frozen. N3.1 remains frozen `df752c4`. V2 / N3.2 unauthorized.

**Baseline:** branch `2026-07-06-puvo`. V1 / V1.1 / V1.1.1 local only.

This chapter measured the remaining ~400-bar look and the missing primary horizontal cursor guide. It did not change NavigatorEngine, N3.1 pack rewrite, history caps, or `MaxLineBars`.

## Coverage (where 400 does and does not live)

Code-path census (not a live Frame run — no dashboard process, no MCP):

| Stage | What the code actually keeps |
|-------|------------------------------|
| ColumnarStore | `timesSec()` is the full `_times` array. Compositor paints the full snapshot (not a 400-bar extract). |
| Island bounds | `navigatorIslandPackBounds(timesSec[0], timesSec[n-1])`. Not TimeCamera. |
| Engine `histTimes` | Not on the REST JSON (`barTimes` unexported). Measuring it would reopen N3.1. Not inferred. |
| Pack | Frozen N3.1 still **rewrites** intersecting `Time1`/`Time2` to `[fromMs, toMs]`. If fromMs is the island start, rewritten left anchors are the **loaded island**, not a 400-bar camera. |
| Mapper | 1:1 ms→sec. No minTime drop. |
| Primitive | Completed segments that fail `timeToCoordinate` at the visible edge now fall back to the visible range / pixel edge (same class as active rays). |

**Proven FE defects this chapter fixed:**

1. **Stale narrower pack could stick.** Commit required exact `toMs`. A GET started on island `[from, toA]` could be rejected after the tip moved to `toB`, leaving an older overlay. Commit now requires the same left edge + identity, and allows `request.toMs` inside the current island. A pack whose `fromMs` is **later** than the loaded island (the 400-bar leftover) is still rejected.
2. **Completed geometry dropped when LWC returned null for an off-screen time.** Visible-range clip existed, but a null pixel aborted the whole segment.

**Not the cause (verified in source, not a live bar count):** `MaxLineBars` 5000; mapper minTime (already removed in V1); compositor 400-bar paint window (there is none).

**Honest unmeasured live facts:** actual `liveColumnarStore.barCount()` on the operator chart; actual pack line timestamps from a running `/api/state`. After load, read `window.__navigatorCoverageV111` (store count, island bounds, pack/mapper/primitive counts).

**If the operator still sees ~400 bars of lines while zoomed in:** TimeCamera `MAX_HEALTHY_VISIBLE_BARS` is 400. That is viewport width, not pack width. Zoom out: lines that intersect the island should span the island. Do not raise that cap in this chapter.

**If zoomed out across a 3000-bar store and lines still stop ~400 from the tip:** the coverage snapshot will show whether the store itself is ~400 (history not loaded) or the pack `fromMs` is not the store first time. Do not guess; read the snapshot.

## Crosshair

V1.1 restored horz **color**. That was incomplete.

**Root cause (code, matches operator note that it started after Navigator):** V1 attached a **second** `createSeriesMarkers` plugin on the same primary price series that already has Star’s `seriesMarkerSink`. Indicator panes have no Navigator overlay and kept a working horz guide. LWC v5 is one markers plugin per series; the extra sink sits in the pane stack with the native crosshair.

**Fix:** draw wick / HH / LL in `TrendlinePrimitive` (`setMarkers` + canvas dots). `hitTest` returns null so the primitive does not steal the cursor. Star’s single `seriesMarkerSink` is unchanged. No custom SVG/canvas overlay, no last-price-line confusion. `applyHorzVisibility` still uses `horzLineChrome` (visible, color, width, style).

## Tests

`web/navigator_visual_v1_1_1_test.js` plus existing V1 / V1.1 suites.

## Remaining

- Operator must confirm zoomed-out lines vs TradingView (V3) and that the price-pane horz guide tracks the cursor.
- Pack still rewrites anchors to island edges (N3.1 freeze).
- Engine histTimes still not on the wire.
- V2 menu not started.
