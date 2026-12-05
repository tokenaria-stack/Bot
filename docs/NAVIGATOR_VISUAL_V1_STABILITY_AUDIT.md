# Navigator Visual V1 — Historical Coverage and Timeframe Race Audit

**Status:** read-only. No implementation. N3.1 remains frozen `df752c4`. V2 / N3.2 / extra-chart overlay unauthorized.

**Baseline:** branch `2026-07-06-puvo`, HEAD / origin `f140965`. Visual V1 is local working-tree only. Inspected 2026-12-04.

**Evidence classes:** **Verified** = current source. **Not measured live** = no running Frame/pack census in this audit. **Hypothesis** = consistent with code, not proven on a live chart.

This document does not claim visual correctness. Operator still needs V3.

---

## Verdict

The ~370-bar look is **not** a mapper clip, **not** `MaxLineBars` (5000), and **not** a Frame/HistoryBus cap. It is the **N3.1 presentation pack rewriting line timestamps to the visible TimeCamera window**.

The TF-switch empties / right-shift is a **real async race**, not a guess: `liveNavigatorResult` is a single global with **no generation/tf check** on viewport packs, and viewport packs **do not paint**.

---

## 1. Where the ~370-bar limit lives

### Path (what each stage actually does)

| Stage | Owner | What it keeps | Typical bound (code, not live count) |
|-------|--------|---------------|--------------------------------------|
| Frame bootstrap | `NavigatorBootstrapPrice` ← Cap-closed Frame klines | `engine.histTimes` = that closed RAM | Native **3000** / 1s **9000** (N3.0.2 contract). **Not 370.** |
| Engine | `NavigatorEngine.Execute` / live `Update` | All completed + one active line per layer; `MaxLineBars` **5000** | Geometry can be older than the current Frame ring after live Update. |
| Canonical DTO | `canonicalFromEngine` → `GetResultDTO` | Original `time1`/`time2` Unix **ms** | Unclipped. |
| `PackLiveNavigators` | `market/navigator_n3.go` | **Copy** clipped by `fromMs`/`toMs` | **This is the visual window.** |
| Clip | `ClipNavigatorLinesToTimeRange` → `clipNavigatorLineToWindow` | Drops lines fully outside; **rewrites `Time1`/`Time2` to the window** | `TestN31_ClipPreservesIntersectingLine` asserts `Time1 == from`. |
| FE `fromMs`/`toMs` | `navigatorViewportProjectionParams` | Visible logical range → `timesSec[i0..i1]` → `secToMs` | **≈ visible bars**, not store length. |
| Boot | `liveNavigatorResult` | Last pack body | One global. |
| Compositor | `_flushFull` / `_flushPrepend` | Passes pack into overlay | Only when scheduler is dirty. |
| Mapper | `mapNavigatorLinesForChart` | ms → LWC **sec**; **no** first-candle minTime | Verified: no `minTime` / `candles[0]` clip. |
| Primitive | `TrendlinePrimitive` | Interpolates **the packed** `time1`/`time2` | Cannot recover original anchors once pack rewrote them. |

**Live census (eligible n, first/last OpenTime, canonical line counts) was not taken.** Do not treat 370 as an engine length.

### Verified cause of “only ~370 candles of lines”

1. N3.1 REST clip is **intersection + timestamp rewrite**, not “keep original anchors and draw the visible piece.”  
   `clipNavigatorLineToWindow` sets `Time1 = minMs` and `Y1` to the interpolated price at `minMs` (same for `Time2`/`maxMs`).
2. The FE asks for **the visible camera range**, not the loaded ColumnarStore island.  
   `logicalRangeToViewTimes` clamps `from`/`to` to `[0, n-1]` of `timesSec`. Width = visible logical bars.
3. TimeCamera healthy width is **150**; `MAX_HEALTHY_VISIBLE_BARS` is **400**. A slightly zoomed-out live view of **~350–400** bars is normal. **~370 matches camera width, not bootstrap n.**
4. V1 correctly stopped the **frontend** first-candle clip. That cannot undo a pack that already replaced `time1` with `fromMs`.
5. After that rewrite, panning/zooming the primitive only stretches the **already clipped** segment. Older geometry is gone from the DTO copy.

**Not the cause (verified):**

- `mapNavigatorLinesForChart` loaded-candle minTime (removed in V1).
- `navigatorDefaultMaxLineBars` (5000).
- Raising Frame / HistoryBus / store caps (would not change pack `fromMs`).
- Primitive dropping off-screen original anchors (it never receives them).

**Hypothesis (not live-counted):** if the operator’s visible range was ~370 bars at last successful pack+paint, the overlay will look like a 370-bar product even on a 3000-bar store.

### Pack vs mapper (V1 mistake to record)

V1 assumed “N3.1 already intersects; FE must not clip again” and kept **canonical** timestamps through the mapper. Pack is not a pure keep/drop filter. It **mutates** `Time1`/`Time2` on the copy. Primitive interpolation of original left anchors is therefore **dead** for bounded GETs.

N3.1 freeze allowed that clip (`docs/ARCHITECTURE.md` pack `fromMs`/`toMs`; `server/navigator_n3_1_pack_test.go`). Visual V1 did not change it.

---

## 2. Empty space to the right of the candles

Two mechanisms, different evidence.

### A. Stale timeframe pack on a new series — **verified possible, likely for TF switch**

`liveNavigatorResult` is one boot global. `packLiveNavigatorsForViewport` assigns it after `await` with **no** `projectionEpoch`, **no** `tf`, **no** symbol check.

A 15m pack finishing after a 1h `replaceMonolith` paints 15m Unix times onto 1h candles. LWC `timeToCoordinate` interpolates or places times **after** the 1h tip (15m last bar can be newer than the unclosed 1h bar). That is **empty right-of-tip** space.

Same path: overlay missing until refresh because the 1h flush ran with `liveNavigatorResult === null` (handoff) and the late pack **never marks the compositor dirty**.

### B. Active-ray draw into live-edge padding — **verified in primitive, weaker for “whole overlay shifted”**

`resolveActiveLineEndpoints` extends **active** lines to `visibleTimeRange.to`. TimeCamera live-edge guard leaves empty logical bars to the right of the last candle. Active rays can legally enter that pad.

That does **not** explain completed lines jumping into whitespace, or a full overlay translation. Prefer A for TF-switch reports.

**Hypothesis:** overlay applied while the price series still has the previous TF `setData` (soft handoff). Compositor order on a successful load is `applyFullData` then `setNavigatorOverlay` — good **if** that flush uses the matching pack. Soft handoff does **not** clear the primitive when `liveNavigatorResult` is nulled; old geometry stays until the next overlay apply.

---

## 3. Timeframe-switch lifecycle (async)

```
TimeframeController.setTimeframe
  → currentTf = new
  → prepareLiveTfHandoff
       bumpProjectionEpoch()
       liveNavigatorResult = null
       // primitive NOT cleared
  → loadDashboard({ userTfChange, viewportAnchor })
       bumpProjectionEpoch() again
       navParams = navigatorViewportProjectionParams()
            // uses CURRENT store times (still OLD TF) + camera logical range
       Promise.all(
         fetchColumnarHistory(new tf),
         fetchLiveState({ tf: new, navigatorsOnly, params: navParams })
            // userTfChange is NOT passed → no abort of in-flight nav GET
       )
       if (!isCurrentEpoch) return   // only this stack
       liveNavigatorResult = stateResult
       replaceMonolith(new candles)
       markDirty(full, timeframeReplace)
  compositor: applyFullData + setNavigatorOverlay(liveNavigatorResult)
  if !navParams.fromMs: scheduleNavigatorViewportPack()  // 50ms, no epoch
```

Parallel: any earlier `packLiveNavigatorsForViewport` still awaiting.

### Out-of-order: **verified**

| Guard | Present? |
|-------|----------|
| `loadDashboard` continuation vs `projectionEpoch` | Yes |
| `packLiveNavigatorsForViewport` vs epoch / tf / symbol | **No** |
| `API.fetchLiveState` abort on TF change | Only if `userTfChange: true`. **loadDashboard does not pass it.** |
| Inflight coalescing | Key `nav:${tf}` **ignores** `fromMs`/`toMs`. A later pack can **return the earlier promise**. |
| `window.navigatorRequestId` | Declared; **never incremented or checked** |
| Overlay identity (slot/tf/generation) | **None.** One `liveNavigatorResult`. Extra compositors have no getter (V1 extra no-op). |
| Viewport pack → compositor | **No `markDirty`.** Overlay waits for an unrelated full/prepend/tick flush. |
| Overlay clear on TF handoff | Result pointer nulled; **primitive/markers not cleared** until next flush with empty/new data |
| Navigator GET after new series + camera restore | **No.** GET is parallel with history, params from **old** store. |
| Unbounded vs bounded pack ordering | If first GET has no `fromMs`, later bounded pack can overwrite (and vice versa) with no generation |

**Verified race recipes:**

1. Old viewport pack completes after new TF paint → wrong times (right-shift / garbage) or stale geometry.
2. New TF flush while result still null → overlay cleared / empty; late pack stored but **not painted** until refresh or reselect TF (`loadDashboard` again).
3. Same-tf inflight reuse → new camera bounds ignored; overlay clipped to the **previous** window.
4. TF-switch Navigator GET uses **old** `timesSec` for `fromMs`/`toMs` while requesting **new** `tf`. Wall-clock window may be a 15m viewport mapped onto 1h geometry (too short) or a logical range that is meaningless on the new island.

Reselecting the same TF / refresh works because a new `loadDashboard` often runs after the camera and store already match, so pack+paint agree.

This is **not** “maybe a race.” The missing checks are in the source.

---

## 4. Identity / lifecycle guarantees (required vs actual)

| # | Required | Actual |
|---|----------|--------|
| 1 | Request tied to symbol, interval, chart generation | Interval on query `tf`. Symbol from `#symbol` on history only, **not** on nav GET identity. Generation unused on packs. |
| 2 | Discard old tf / old generation | `loadDashboard` only. Viewport pack **keeps** stale bodies. |
| 3 | Clear overlay during TF transition | Pointer null; **no** `setNavigatorOverlay(null)` on handoff. |
| 4 | Apply Navigator only after matching candle series ready | Overlay is in the same flush as `applyFullData` (good), but the **body** may be from a GET started against the **previous** store. |
| 5 | Refresh not required | **Fails** when pack is late and does not dirty paint. |
| 6 | Same time domain as candles | Mapper ms→sec is correct **for the pack’s tf**. Stale pack breaks this. |
| 7 | Unbounded vs bounded cannot clobber out of order | **No** sequence token. Last `await` wins. |

**Smallest corrections (proposal only — not done):**

Do **not** add a second request framework. Reuse `projectionEpoch`, `window.currentTf`, existing `API.abortLiveStateFetch`, compositor `markDirty`.

1. **Stop rewriting paint timestamps for overlay** (choose one; A is FE-only and smallest vs frozen clip tests):
   - **A (FE):** overlay GET uses loaded-island `[firstStoreMs, lastStoreMs]` or omits bounds so packed `time1`/`time2` stay canonical. Primitive already intersects the viewport. Visible-range pack stays optional for payload later.
   - **B (needs N3.1 pack amendment):** clip for *membership* but leave original `Time1`/`Time2`. Would change `TestN31_ClipPreservesIntersectingLine`. Out of this audit’s implement scope.
2. **`packLiveNavigatorsForViewport` / `loadDashboard` nav assign:** capture `epoch` + `tf` before `await`; discard if `!isCurrentEpoch` or `tf !== window.currentTf`; then `liveRenderScheduler.markDirty({ mode: 'full', ... })` or a paint path that only refreshes overlay.
3. **`fetchLiveState` on TF `loadDashboard`:** pass `userTfChange: true` (already aborts `_liveStateAbort`) **or** include `fromMs|toMs|epoch` in `liveStateRequestKey` so coalescing cannot mix windows.
4. **Handoff:** `ChartAdapter.setNavigatorOverlay(primary, null)` when clearing `liveNavigatorResult`.
5. **Order:** do not `Promise.all` Navigator with history using **old** `navigatorViewportProjectionParams`. Fetch overlay **after** `replaceMonolith` (and preferably after camera restore) with params from the **new** `timesSec`.
6. Use or delete `window.navigatorRequestId`.

Do not raise Frame/store caps for this. Do not build a global state manager.

---

## 5. Primitive and timestamps

| Check | Result |
|-------|--------|
| Canonical DTO times | Unix **ms** (`OpenTime`). Verified. |
| Mapper | `navigatorMsToChartSec` = `/ 1000`. Not `chartTime()`. |
| Double conversion | Primitive `toChartTimeSec` floors only. Mapper already seconds. **No second `/1000`.** |
| Logical index as time | Mapped `x1`/`x2` are **unix sec** copies of `time1`/`time2`. Bar index kept as `barX1`/`barX2` only. |
| Off-screen interpolation | Uses packed `time1`/`time2` + LWC time scale. Correct **if** those times belong to the current series. |
| Price scale | Primitive `series.priceToCoordinate` on attached price series. Style swap nulls `_navPrimitiveSeries` so the next overlay re-attaches. TF replace **reuses** the series (`setData`); attach is kept. |
| Markers | Same `navigatorMsToChartSec` as lines. Wick/HH/LL/CloseBreak. Dedicated `_navMarkerSink` (not Star). |
| Cleanup | Empty pack clears primitive data. TF handoff does not. |

---

## 6. Marker semantics

Backend: `markerToDTO` maps engine `Type == "Label"` → DTO `type` = `Text` (`HH` / `LL`). Wick/CloseBreak keep their type.

Default colors (`market/trendline_navigator.go`):

| DTO `type` | Engine meaning | Default color | FE map (`mapNavigatorMarkersForChart`) | LWC |
|------------|----------------|---------------|----------------------------------------|-----|
| `HH` | Confirmed higher high (pivot high vs previous). Text `HH`. | Bull `#089981` (green) | `aboveBar`, circle, **text `HH`** | Green labeled pivot |
| `LL` | Confirmed lower low. Text `LL`. | Bear `#f23645` (red) | `belowBar`, circle, **text `LL`** | Red labeled pivot |
| `WickBreak` | Wick crossed the active line; close did **not**. Text `●`. Bull vs bear from `WickBullColor` / `WickBearColor`. | Bull wick `#085def` (blue); bear wick `#ff5d00` (orange) | `inBar`, circle, **no text** | Unlabeled blue/orange dots |
| `CloseBreak` | Line ended on close-through (`NavigatorEndCloseBreak`). Color = **the line’s** bull/bear color. Text `CloseBreak`. | `#089981` or `#f23645` | `inBar`, circle, **no text** | Unlabeled **green/red** dots |

No other marker types are emitted on the Price DTO path.

**Why some green/red dots have no HH/LL text (verified, not color-guessed):**

1. **`CloseBreak`** uses the same green/red as HH/LL and the FE **does not copy `text`**. Those are close-through ends, not pivots.
2. **`WickBreak`** is blue/orange in defaults, not green/red. If the screenshot dots are green/red, they are **not** default wick breaks.
3. **HH/LL** do set `text: 'HH'|'LL'`. If LWC omits marker captions at the current zoom, they can also look like plain dots — **hypothesis** for labeled types only. CloseBreak is unlabeled **by mapping**.

V1 does **not** apply `filterNavigatorMarkersByHHLL` (default `None` would drop everything).

`PackLiveNavigators` does **not** copy `backgroundZones` / `barColors` from canonical. Zones/bar colors on V1 are empty unless some other path fills them. Not this ticket’s 370-bar bug.

---

## 7. Focused tests to add later (not written)

1. Old `nav:15m` body assigned after `projectionEpoch` bump / `currentTf === '1h'` is discarded.
2. Viewport pack completing after new `replaceMonolith` cannot remain `liveNavigatorResult` without matching tf+epoch.
3. `fetchLiveState` coalescing: second call with different `fromMs` must not return the first promise.
4. Unbounded pack vs later bounded pack: older `await` must not overwrite newer.
5. After TF switch, packed `interval` / line `time1` sit on the new store’s `timesSec` domain (not previous tf opens).
6. `prepareLiveTfHandoff` + overlay apply null clears primitive lines/markers without refresh.
7. Bounded pack today: intersecting line `time1 === fromMs` (document current clip). Desired FE island pack: `time1` stays **before** first loaded candle and mapper keeps it.
8. Marker fixture: `HH`/`LL` text; `WickBreak` blue/orange no text; `CloseBreak` green/red no text.

No browser MCP. No broad telemetry framework.

---

## 8. Limitations

- No live `histTimes.length` / pack line counts from a running process.
- ~370 is **identified as visible-window width**, not counted on the operator’s screenshot.
- N3.1 pack clip is frozen behavior; FE can avoid sending a tight `fromMs` without editing Go.
- Background zones / bar colors still not on the live pack.
- Extra-chart overlay still out of scope.
- Operator visual (V3) still required after the smallest fix.

---

## Corrections to the V1 implementation / prompt

1. Removing the **mapper** left-clip could not fix historical left-side lines while pack **rewrites** `Time1`. That was the wrong layer.
2. `filterNavigatorMarkersByHHLL` must stay unused until V2 (already noted in V1).
3. Dedicated marker sink vs Star is correct.
4. Always-calling overlay on flush is correct; **assigning packs without flush** undoes it.
5. Do not treat empty-right as a primitive bug first; check **stale tf timestamps** and **active-ray live-edge** separately.

---

## Stop

Audit only. No V2, no N3.2, no extra-chart overlay, no source edits in this step.
