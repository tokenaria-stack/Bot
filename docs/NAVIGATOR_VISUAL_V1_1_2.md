# Navigator Visual V1.1.2 — Historical Coverage and Native Crosshair Recovery

**Status:** implemented in working tree, not frozen. Not accepted. N3.1 frozen `df752c4`. V2 / N3.2 unauthorized.

Operator 2026-12-05: lines still only on the last ~370–400 bars when panning; horz cursor guide appears only while the mouse button is held to drag, then vanishes.

## Coverage — Scenario A vs B

| | Meaning |
|--|---------|
| **A (camera)** | ~400 candles fit on screen (`MAX_HEALTHY_VISIBLE_BARS`). Panning left into loaded bars **shows** Navigator on those bars. |
| **B (defect)** | Loaded older bars have **no** Navigator. Geometry exists only near the live tip. |

Acceptance is **B vs A**, not “how many candles fit.” Caps were not raised.

**This chapter (code, not a live Frame census):**

- Island pack still uses `timesSec[0]…[n-1]`.
- History prepend/append **force** a new island pack so a first pack taken on a short island cannot stick after the store grows left.
- Primitive: a line that spans the island still resolves when the visible range is an older window (pan left).
- Engine `histTimes` is still not on the REST DTO. Do not claim 3000.

After reload, pan left through loaded history and read `window.__navigatorCoverageV111`:

- `columnarStore.count` vs visible ~400
- `islandBounds.fromMs` vs `restPack.fromMs`

If store count ≫ 400 and pack `fromMs` equals store first, remaining cutoff is pack rewrite / missing canonical lines — not TimeCamera. If store count is ~400, history was not loaded.

## Crosshair — restore native LWC, not another chrome patch

V1.1.1’s second-`createSeriesMarkers` hypothesis was plausible and the extra plugin is gone; the **drag-only** guide was still there.

**Root cause (one LWC chart, three native panes):**

After every cursor move, `applyPeerCrosshair` (one-chart branch) and `applyHorzVisibility` called `applyBottomAxisLabel`. That `setCrosshairPosition`s the **shared** crosshair onto the bottom-axis pane (usually RSX). Price-pane Y is stolen. Indicator panes look fine because that is where the guide was moved.

While dragging, `TimeCamera.isGesturing` ignores peer sync, so native LWC keeps the price-pane guide. On mouse-up, sync resumes and the steal returns. Matches the operator report.

**Isolation (code, not a live toggle UI):**

| Test | Result |
|------|--------|
| Detach overlay | Extra markers plugin already removed; steal path is ChartAdapter, not TrendlinePrimitive. |
| Primitive empty vs lines | Primitive `zOrder` is `normal` (under the LWC top canvas that holds the crosshair). Attachment does not explain drag-only. |
| One-chart `applyBottomAxisLabel` | **This** is the post-release hide. |

**Fix:** On a single slot chart, do not re-place the shared crosshair onto the bottom-axis series. Do not set `horzLine.visible` from the hover map (`false` while `hoveredHostId` is null). Native LWC show/hide with the pointer. No custom SVG/canvas guide. Indicator `applyCrosshairTime` chrome unchanged. Multi-chart extra slots keep the old horz map + bottom-axis label path.

## Tests

`web/navigator_visual_v1_1_2_test.js` plus V1 / V1.1 / V1.1.1.

## Manual

1. Mouse over price **without clicking**: horz guide at cursor price. Drag must not be required.
2. Release mouse: guide still follows the cursor.
3. RSX / Wozduh: previous behavior.
4. Pan left through loaded history: Navigator present where canonical lines exist. Console `__navigatorCoverageV111`.
