# Open Debts

**SSOT for:** named debts, freeze catalog, and parked technical detail.
**Not SSOT for:** current HEAD / NEXT / parked summary → [`docs/NOW.md`](NOW.md).
Completed items live in `docs/HISTORY.md` — do not re-list them here.

Update this file when a debt opens, closes, or changes priority.

**Current status:** [`docs/NOW.md`](NOW.md) (new-chat SSOT). This file is the named-debt register. Search a debt by id; do not ingest this whole file at chat start.

## WEEKEND-RANGE-1 (frozen)

Operator accepted Weekend Range. Commit subject `Freeze Weekend Range indicator`.

**Behavior.** One overlay per chart (`dashboard_weekend_v1:<slot>`). `GET /api/weekend` on the chart’s loaded candles. Membership is OpenTime in UTC, Saturday 00:00 through Sunday 23:59 hour-inclusive. Left = first member OpenTime. Right = last member CloseTime (interpolated when it is not a bar open). Oldest-first ranges. Keep newest N (1–200, default 50). Ind checkbox removes the indicator. The corner eye hides the boxes. Gear opens Inputs and Visibility. The menu starts at the title, which is the drag handle. Empty-chart click, Escape, and close save. Cancel restores the last saved drawing. Keep refetches. Border, fill, transparency, and timeframe visibility reuse the last payload and do not call `/api/weekend`.

**Known limits.** Formula tests are not a TradingView run. Weekly Monday-open bars produce no boxes. Friday 20:00 4h is excluded; Sunday 20:00 4h is included. Coverage cannot exceed the chart’s existing history cap. No extra session days and no Style tab.

---

## MOON-PHASES-1 (frozen)

Operator accepted Moon Phases. Commit subject `Freeze Moon Phases indicator`. Chart paint is `f55f109`.

**Behavior.** One overlay per chart (`dashboard_moon_v1:<slot>`). `GET /api/moon` on the chart’s loaded candles. Events from close time in UTC. Waxing tint and New Moon use one color; waning tint and Full Moon use the other. Ind checkbox removes the indicator. The corner eye hides the drawing. Gear opens Inputs, Style, and Visibility. The menu starts at the title, which is the drag handle. Empty-chart click, Escape, and close save. Cancel restores the last saved drawing. Color, marker show/position, background show, and timeframe visibility reuse the last payload and do not call `/api/moon`. Monthly (`1M`–`12M`) returns `unsupported` and draws nothing.

**Known limits.** Formula tests are not a TradingView run. NASA instants are a six-hour window, not a second-exact ephemeris. No extra phases, precision, status line, or marker-size control. Coverage cannot exceed the chart’s existing history cap.

---

## BB-BANDS-1 (frozen)

Operator accepted Bollinger Bands. Commit subject `Freeze Bollinger Bands indicator`.

**Behavior.** One indicator per chart (`dashboard_bb_v1:<slot>`). Basis SMA or EMA. Population deviation of the source. No output before `length` samples. Offset shifts finished points inside the loaded window. Ind checkbox removes the indicator. The corner eye hides lines and fill. Gear opens Inputs, Style, and Visibility. The menu starts at the title, which is the drag handle. Empty-chart click saves.

**Known limits.** NaN and missing prices are not defined. Tests are formula checks, not a TradingView run. No RMA, WMA, VWMA, or signal arrows. No multi-timeframe basis. Coverage cannot exceed the chart’s existing history cap.

---

## MA-LINES-1 (frozen)

Operator accepted the multi-line SMA/EMA indicator. Commit subject `Freeze multi-line SMA EMA indicator`.

**Behavior.** One collection per chart (`dashboard_ma_v1:<slot>`). Cap 12. SMA plots when `Ready()` is true. EMA starts at the first source sample. The request ends at the chart’s last loaded candle. Offset only shifts a computed value inside that window. Ind checkbox removes the indicator. The corner eye only hides the lines. The settings dialog fits the inline rows. Line order is the saved `lines` array and a row-grip drag; reorder, color, and width do not refetch. `reusePaint` also requires the loaded window `count:endMs` (`MA-HIST-WINDOW-REUSE-1`).

**Known limits.** NaN and missing prices are not checked against Pine. The parity tests are formula checks, not a TradingView run. Coverage cannot exceed the chart’s existing history cap. No smoothing, Bollinger bands, WMA, VWMA, or multi-timeframe average.

---

## SVP-PHASE-2-UI-1 (frozen locally, not pushed)

Operator accepted the browser UI. Commit subject `Freeze SVP Phase 2 UI`. Phase 1B windows are `6ac1555`.

**Behavior.** `BuildSessionWindows` plus `SelectSessionBars` (`OpenTime` in `[start, end)`). `BuildNamedSessionProfiles` drops forming bars (`CloseTime > 0 && now <= CloseTime`) and calls `ComputeVAP` on that slice only. Rectangle left/right are the first open and last close of those bars. High/low are that slice. Label sits under the box. Defaults: Tokyo 09:00–15:00 `Asia/Tokyo` `#2962FF`, London 08:30–16:30 `Europe/London` `#FF9800`, New York 09:30–16:00 `America/New_York` `#089981`. They may overlap. Eye hides paint and stops fetches. Outside click saves. Cancel, ×, and Escape discard the draft. Settings key `dashboard_svp_v1`.

**Route.** `GET /api/svp`. History is the primary chart’s loaded candle window (`limit` + `endTime` of the last loaded candle, then `loadKlines` + `trimMABars`, same helpers as MA/Weekend). Cap is the existing chart history policy (`CHART_FROZEN` store 9000 / chunk 3000), not a live-only 3000 tail. No second VAP engine. `/api/vap` unchanged.

**Known limits.** Uniform BaseVolume. No delta, no ticks-per-row, tick-range control disabled. No forming/developing profile. No exchange calendar. No pre-market/RTH/post-market partition. Ticks and Ranges visibility rows are disabled because those bar types are not on this chart. Seconds and derived timeframes use only the history `loadKlines` already returns for that loaded window. Primary chart only. No extra archive page.

**Tests.** `go test ./market/ -run 'TestBuildNamedSessionProfiles|TestSelectSessionBars|TestProfileSessionBars|TestSession_'`, `go test ./server/ -run 'TestHandleSVP|TestHandleVAP_'`, `node web/svp_phase2_test.js`.

---

## PARKED-WORK-INVENTORY-1 (open; Star still dirty vs HEAD)

Do not mix into Navigator freeze commits. No delete without operator approval.

| Class | Bundle | Files / notes |
|-------|--------|----------------|
| **Landed `4c320fb`** | Memory/docs OS | Rules, `AGENTS.md`, `HANDOFF`, `AI_CONTEXT_AUDIT`, README Chapter 1 status. Reconciled in PROJECT-MEMORY-OS-FREEZE-AND-RSX-NOTICE-1. |
| **Landed `5bed839`** | RSX menu notice | `rsx-controller.js` insert + `index.html` + `.rsx-global-notice` CSS. Test: `navigator_ind_menu_test.js` case 16. Not an RSX engine change. |
| **Landed `0d62b83` / `1993dc6`** | Tool-dock closed at boot | Accepted follow-on of `TOOL-DOCK-SHELL-V1` (`a69b54a`). Not a second freeze. |
| **Landed `5d39c99`** | MTF compositor tests | `m2_b_extra_stack_test.js`, `rsx_pane_autoscale_owner_test.js`, `m2_step2_tf_stale_series_test.js`, `primary_tf_replace_hidden_ddr_test.js`. |
| **Landed `DRAWING-OBJECT-SETTINGS-V1`** | Object toolbar + settings | Product: `drawing-object-chrome.js`, `drawing-controller.js`, `chart-core.js` (paint + dialogs), `index.html`, `style.css`, `boot.js`, persist tests. UI positions in `dashboard_drawing_chrome_ui_v1`. Audit `DRAWING-OBJECT-SETTINGS-ARCHITECTURE-AUDIT-V1.txt` remains untracked evidence. |
| **Landed `DRAWING-CHAPTER-5-V1`** | Drawing sync Ch5 | Primary-owned `drawOnAllCharts`. Extra-slot create/edit while sync is on stays out of slice. Report `CHAPTER-5-DRAWING-SYNC-IMPLEMENTATION-V1.txt` remains untracked evidence. |
| **Research** | Star stop / outcome | Untracked Go: `forecast/star_{capture,outcome,stop}.go` + tests; `market/star_{outcome_dataset,sl_buffer_compare,sl_outcome,stop}_cert_test.go`, `market/star_stop_test.go`. JSON: `research/starstop/*.json` + `populations/` (4 files). Reports: `STAR-STOP-1`, `STAR-SL-*`, `STAR-OUTCOME-*`, `STOP-RESEARCH-*`, `STAR-STATE-*`, `STAR-STATIC-*`. Certified under env flags; not a live trading consumer. |
| **Research** | Cleanup reports | Reports whose milestone is already a `HISTORY.md` heading were removed in PROJECT-MEMORY-CLEANUP-1. Remaining `research/cleanup/` files stay as historical evidence. Star/stop reports and `research/starstop/` stay. Do not treat them as current status. |
| **Unfinished** | Extra-chart drawing create/edit while sync ON | Named V1 limit, not this freeze. |
| **Unfinished** | Extra-chart Navigator, Ch2 MTF Period, 1w/1M | Not in this working tree. |

**Not obsolete without approval:** any research JSON, Star Go.

---


## Chart freeze

**Status:** Frozen (tag `CHART_FROZEN`). Caps: store **9000** / visible **5000** / chunk **3000** / prefetch **25%**. Fix C–G kept. Patch 2 not active. Default healthy width: **CHART-DEFAULT-VISIBLE-BARS-300-1** (`HEALTHY_VISIBLE_BARS` = 300).

Do **not** change TimeCamera, hydration, RenderScheduler, store/render-window, chunk/prefetch/caps, or tick throttling unless a real regression appears. The 300-bar default is an authorized constant change, not a camera refactor.

**CHART-DEFAULT-VISIBLE-BARS-300-1 ✅ frozen `f5cdd7a`.** New chart / invalid-seed fallback is 300 bars. Preserve saved VIEW and TF-switch width. Do not restore 150. Do not restore a 50–400 sanitize clamp.

**HISTORY-IDLE-PUMP-1 ✅ frozen** (`636ff55`). Do not reopen viewport-history demand, cursor-overlap, or last-price-line work from idle-pump / rAF symptoms.

**SPARSE-LIVE-INGEST-1 ✅ frozen** (`1b67400`). Do not reopen 5s–45s WS ingest, `_maybePromoteLiveWindow`, ISLAND-SLIDE, or `historyHasNewer` producers unless a real regression appears.

**SPARSE-ADR010-TIP-1 ✅ frozen** (`a452cb5`). Do not reopen `projectSparseSecondFormingTip`, sparse OVERWRITE, or calendar `isFormingKline` on 5s–45s. Native `projectViewportFormingTip` stays isolated.

**SCALE-GESTURE-OWNERSHIP-1 ✅ frozen.** Command: prefs → LWC. Observation: native Y-axis gesture → prefs/UI only. Do not reopen ScaleController except a real regression. No drag flags, no `manualRange` persistence.

**TIMELINE-RECOVERY-STATE-1 ✅ frozen** (live 2026-09-16 16:26 +08). Current Master bool + snapshot replace. Do not reopen browser reconnect / dense `gapDetected` recovery / native gap heal except a real regression.

**WOZDUH-RSX-DEFAULT-SETTINGS-V1 ✅ frozen `7d7e5a9`.** Save as default / Default for Wozduh vis and RSX, MA mechanic. Baselines `wozduh_visibility_prefs_default_v1`, `wozduh_crossover_prefs_default_v1`, `dashboard_rsx_settings_default_v1`. Extra Wozduh seed does not rewrite an existing slot key. Extra RSX Default is vis-only. Do not reopen except a real regression. RSX length stays live-global. Crossover overlay prefs stay global. Extra RSX vis stays session RAM.

**EXCHANGE-CONNECTION-RECOVERY-1 ✅ frozen `4c9ca96`.** Heartbeat 8s/ping 4s, `Wake`, badge Offline/Connecting/Synchronizing, Retry on all three, 32s auto-retry after failed reconcile. 5-minute ticker is fallback. Do not reopen except a real regression. CDN LWC / offline F5 Nav spam closed as `WORKSPACE-NAV-LIFECYCLE-1`.

**MTF-CHART-GAPS-INCIDENT-2026-12-31** (record only, not a freeze). Overnight 3m/5m/30m visual holes; 1m OK; F5 did not clear; bot reload did. Reconnect gate all-native RAM; `/api/history` ignores `timelinePublishable`. 08:03–10:00: no tip-gap / REST error. Root cause unproven. Next: HAR of first F5 while gapped. Stale post-publish flag is a **separate** debt, not the proven cause. `docs/MTF-CHART-GAPS-INCIDENT-2026-12-31.md`. Do not reopen EXCHANGE-CONNECTION-RECOVERY-1 or ADR-017 from this incident.

**WORKSPACE-NAV-LIFECYCLE-1 ✅ frozen `f03e414`.** One-time `bootUiOnce`; LWC retry is `startLiveBoot` only. Idempotent `bindChrome`. Primary slot wraps `#charts-stack` before `initLiveCharts`. Toolbar-only wrap/unwrap. Orphan Nav legends do not inherit primary. Do not reopen except a real regression. Overlay lifecycle and mid-session offline remain outside this freeze.

**PANE-WORKSPACE-MAXIMIZE-1 ✅ frozen** (`51272a9`). Maximize = one `#charts-stack` track. Do not reopen viewport-fixed pane fullscreen, header-height offsets, or z-index wars vs `#app-chrome`. Layout suppression ≠ `visible[]`.

**CHANNEL-SPLIT-FILLS-1 ✅ frozen** (`a02aa98`). Shared `boundColor` on both Wozduh channels; RSI close split fills; Volume whole-band `fillColor`. Do not reopen pane-edge outer fills or twin Volume `upperColor`/`lowerColor`.

**WOZDUH-PANE-AUTOSCALE-OWNER-1 ✅ frozen** (`1a409e9`). Wozduh Auto domain is the Extreme Bands host (`[-5,105]`). Do not put bounded autoscale back on hideable `woz_vol_rsi_ema5`. ScaleController stays generic.

**HYDRATION-OWNERSHIP-1 ✅ frozen** (`c254253`). Plot hydrate: prefs → `requestedPlotIds` → one `/api/history` → time-keyed store. Do not positional-paste `updatePlots`. Do not refetch columns already in the store when applying visibility.

**CROSSHAIR-PANE-HOST-1 ✅ frozen** (`87fd5a8`). Oscillator native crosshair is pane chrome, not DDR plot IDs. Do not restore `CROSSHAIR_ANCHORS` / oscillator `hydratedValueAtTime`. Do not invent a history-length fake chrome series.

**RSX-PANE-AUTOSCALE-OWNER-1 ✅ frozen** (`01e2a7d`). RSX Auto domain is the RsxScaleLines host (`[-5,105]`). Do not put bounded autoscale back on hideable `line_rsx`. Do not add primitive `autoscaleInfo()` or a history-length fake chrome series. ScaleController stays generic.

**CHART-RENDERING-FAMILY-1 ✅ frozen** (after `01e2a7d`). Live indicator paint closed. Native RSX markers stay on `line_rsx`. Do not start annotation-pane-host work. Do not reopen scale / crosshair / hydration / fills / maximize unless a real regression.

**PRICE-SERIES-STYLE-1.1 ✅ frozen** (`71c929b`). Candles/bars/line are presentations of the same OHLC store. One `priceSeries`. Toolbar favorites one-click; Line color/width `applyOptions` only. Do not restore labeled Candles/Bars/Line buttons or a user-facing Reload. Do not add Renko/Kagi here.

**TOOLBAR-TF-STYLE-CHROME-1 ✅ frozen `f8f5ef4`.** Top chrome `#toolbar-scroll`: overflow-x without a visible scrollbar. TF and bar-style **menu** triggers are caret-only (16×28); favorites keep labels/glyphs. 2px gaps in those clusters. Hover/open lights the full control outline. Dropdowns `position: fixed` from the trigger. Operator accepted. Do not restore a labeled `1H ▾` chip, a visible toolbar scrollbar, or Candles/Bars/Line text buttons. Do not put `overflow-x` on `.toolbar` (clips menus). `#charts-stack` / TimeCamera unchanged.

**WOZDUH-FAMILY-EYE-1 ✅ frozen** (`b9ae83b`). Eye mutes/restores existing Wozduh visibility IDs for two visual families. Do not add `groupVisible`, a second demand system, or treat the mute snapshot as live visibility SSOT. Crossover dots stay outside both families. Do not reopen crossover overlay architecture, hydration, autoscale, or channel math.

**WOZDUH-CROSSOVER-PAINT-1 ✅ frozen.** Four closed-bar Wozduh A×B dots. Presentation microscope only. Do not restore VolCross as a slot/fact/tape/`IndicatorFactEvent`. Do not attach dots to DDR series B. Do not invent a generic marker/event/demand framework. Gear menu is paint prefs only (`wozduh_crossover_prefs_v1`). Do not reopen Wozduh numeric semantics, hydration architecture, autoscale, or crosshair for this overlay.

**WOZDUH-CROSSOVER-HOST-ISOLATION-1 ✅ frozen `b5a6c10`.** Missing overlay host must not broadcast. Shared MarketKey store is allowed; shared paint destination is not. Do not reopen except a real regression. Extreme Bands no-host `refresh` remains debt.

**WOZDUH-X-AND-CAMERA-LEAK-1 accepted for strategy testing.** Wozduh peer cursor X uses `TimelineDecoration` (full times); Extreme Bands stays Y/Auto. Preserve txn is not released by the first LWC echo. History demand is TimeCamera user VIEW commits, not price `subscribeVisibleLogicalRangeChange`. Operator GREEN enough without full zoom-out. Do not reopen Wozduh chrome, `CROSSHAIR_ANCHORS`, or cap retune from this chapter.

**WOZDUH-TIME-INDEX-PIN-1 accepted.** After oscillator `setData`, compositor force-applies TimeCamera VIEW on all panes (`pinLiveTimeView` → `applyCommittedCamera`). Identical `TimeCamera.commit` must not leave Wozduh on LWC fit-to-content. Operator GREEN. Do not retune caps. Do not delay `userNav`. Do not loosen preserve. Do not reopen this pin except a real pane time-domain regression.

**Chart polish later (does not touch learning math / FeatureTape / labels / CatBoost):**

| ID | What | Why later |
|----|------|-----------|
| **HISTORY-ZOOM-OUT-EDGE-1** | Chart vibrates / clips when panning at the loaded-island edge while fully zoomed out. Geometry: visible **5000** + chunk **3000** ×2 > store **9000**. Working-set / zoom-out-wall experiments (including any later store/visible resize) stay here. | Operator will not zoom fully out for strategy work. Do not delay `userNav` fetch. Do not loosen preserve. Do not retune 5000/9000/3000 until this chapter. |
| **RSX-ANNOTATION-PAINT-1** | Paint host is still `line_rsx` (LWC 5 `createSeriesMarkers` plugin). Hiding the RSX stroke still hides arrows. Facts remain `wire.Annotation`. | Operator accepted live look. Chrome-host markers are unsafe (historical times + `aboveBar` relative to series value). |
| **WOZDUH-AUTOSCALE-FIRSTVALUE-1** | Extreme Bands host owns `[-5,105]` on paper; LWC 4.2.1 skips null `firstValue()`. Wozduh plots already span ~0–100 so the pane *looks* correct. | Do not copy the RSX post-DDR refresh “to be safe.” Reopen only if Auto collapses when plots are hidden. |
| **UI-PALETTE-1** | Factory `ui_config` colors vs operator taste. | Explicit ask only. Not FeatureSpec. |

Do not mix these into TP-STOP / FeatureSpec / tape chapters.

**STAR observation layer ✅ frozen.** Contract, dataflow, extractor (`44de969`), and archive certification are closed. Star is the 15-minute edge `woz_rsi_hl2_vwema` × `woz_vol_rsi_ema5_chan_mid`. One `ReplayClosedBars` per timeframe. RSX on that walk is optional context. `FeatureRuntime2` is not a Star source. Do not attach RSX-ignition labels by timestamp. Do not reopen the snapshot because a later strategy idea appears.

**STAR-PRICE-PATH-1 ✅ frozen** (`1317724`) and **certified** on the snapshot window. `market.BuildPricePath` copies raw successor 15-minute open/high/low after the Star. Signal entry is the Star close. Fill entry is the next open, or absent. ATR(14) stops at the Star bar. Stored ATR `0` with `ATROK` false is unavailable, not a volatility. No TP, SL, horizon, or outcome on the type. `ResolveMinuteTouch` is unused by the builder. Reports: `research/cleanup/STAR-PRICE-PATH-CONTRACT-AUDIT-1.txt`, `research/cleanup/STAR-PRICE-PATH-1.txt`, `research/cleanup/STAR-PRICE-PATH-CERTIFICATION-1.txt`.

**RSX-COMPUTE-DEDUP-AUDIT (gate).** `FeatureRuntime2` computes Jurik again beside `ReplayClosedBars`, which already writes `SlotJurikRSX` and `SlotJurikSignal`. Do not start another RSX research engine, tape regen, or `FeatureRuntime2` extension until this audit picks the single compute owner. Frozen Brain3 artifacts stay frozen. Live DAG RSX is unchanged. Star research must not call `FeatureRuntime2`.

**STAR-EXCURSION-TIMING-AUDIT-1 ✅ frozen.** One 96-bar read of the certified Stars; 16, 32, and 72 are prefixes. Report `research/cleanup/STAR-EXCURSION-TIMING-AUDIT-1.txt`. Digest `8ca97eed20854c0503630f4880dd675f323ccca0eb6a883071e191af8bc08bd1`. No hold, TP, or SL was chosen. Do not rebuild the snapshot or the path to re-ask this question.

**STAR-STATE-SNAPSHOT-V2 ✅ frozen.** Schema 2, digest `1d86391613f56ad82895d6d98e3f16673c2c3b8ff3e230cc74400c7ac36196cb`. Report `research/cleanup/STAR-STATE-SNAPSHOT-V2.txt`. Same Stars. Orange midline slope, the RSI-close family, and 1h/4h RSX are projections of the existing replay. Do not add a second indicator owner. Do not reopen the row for a slot the vocabulary audit left out.

**SCHEMA-3-DAILY-PROJECTION ✅ frozen.** Schema 3, digest `934e2e0d584297b50f199cd102511f6ecfb93a034ce94d9b27d6046675d8eee7`. Report `research/cleanup/SCHEMA-3-DAILY-PROJECTION-1.txt`. Same Stars. `D1` and `D1RSX` are the causal daily read. The schema-2 file stays byte-identical. Do not fold `M15` / `H1` / `H4` into a map. Do not add daily TV.

**RELATIVE-MATRIX-V1 ✅ frozen.** Digest `8c08c2a643023ee04985d2e5fed6d1cbbf285a4148e216681088f4ec49c3ec8a`. Report `research/cleanup/RELATIVE-MATRIX-V1-1.txt`. Forty-nine relations. The raw schema-3 numbers stay in their own file. Do not add a VWEMA OK field. Do not add 15m−4h. Do not reopen the list to insert a ratio or a points-per-hour slope.

**DISCOVERY-PROTOCOL-V1 ✅ frozen.** Join digest `72f653c3cbf51a22cd9c3ae2bc555e9535a845f709a696ee9d1bdab1977adb8b`. Report `research/cleanup/DISCOVERY-PROTOCOL-V1.txt`. Three path facts on every Star. Five fixed slices. Empty region catalog. Do not reopen the join to rank a coordinate. Do not put the 2026 Stars into a slice. The outcome file that fed the join is not frozen with this chapter.

**UI-INSPECTION-SHELL-V1 ✅ frozen.** Report `research/cleanup/UI-VISUAL-GRAMMAR-AND-INSPECTION-SHELL-V1.txt`. The panel reads certified rows. Do not recompute relations in the browser. Do not add a best-coordinate sort.

**POPULATION-LENS-CORE-V1 ✅ frozen.** Report `research/cleanup/POPULATION-LENS-CORE-V1.txt`. The UI must call `forecast/starlens`. Do not recompute R or missingness in the browser.

**POPULATION-LENS-UI-V1 ✅ frozen.** Report `research/cleanup/POPULATION-LENS-UI-V1.txt`. The rail sends typed clauses to `forecast/starlens`. Do not compute R or missingness in the browser.

**STAR-LENS-STARTUP-VISIBILITY-1 ✅ frozen `aaa6d98`.** Boot must not `evaluate()` or paint population glyphs. Show defaults off. Appearance stays in `star-population-display-v1`. Do not persist Show-on.

**STAR-SYNC-SLOT-LOCAL-UI-1 ✅ frozen `d506ccd`.** Extra-header **Sync tf** is `syncSlot` only. Toolbar **Sync** is the same `syncAsync` as microscope Sync. Gear stays on the microscope. Do not reopen except a real regression. Follow Star is not this freeze.

**STAR-SYNC-EXTRA-HISTORY-1 ✅ frozen `53b072b`.** Extra Star Sync `outside` uses a slot-owned HISTORY island around `decisionAt`. Shared LIVE `MarketStore` is not replaced. Return via extra `hydrate`. Independent extra TF HISTORY is `EXTRA-SLOT-MICROSCOPE-V1`. Do not grow prepend chunks. Do not reopen except a real regression. Follow Star is not this freeze.

**STAR-SYNC-TO-STAR-2B ✅ frozen `4e2357e`.** One-shot Sync; open-chart gear; containing-candle HISTORY per `TimeCamera`; yellow LWC guide; extra pan clears that extra only. Extra HISTORY islands are `STAR-SYNC-EXTRA-HISTORY-1`. Do not reopen except a real regression. Follow Star is not this freeze.

**WOZDUH-STAR-INTERACTION-2A ✅ frozen `9541e6e`.** Wozduh STAR_PAIR: grab on hover, click selects Microscope without seek, Star dblclick does not maximize, empty Wozduh dblclick still does. LWC `param.point` is pane-local. Hit is `canonicalOpenSec`. Primary 15m. Price/RSX out. Operator verified stacked and fullscreen. Do not reopen except a real regression.

**Navigator historical island ✅ frozen `757b725`.** Native catalog 1m/3m/5m/15m/30m/1h, bootstrap 3000, rolling 9000, contained/live-tip skip Execute, latest pending only, empty pack does not wipe overlay. **10m and 45m excluded.** **N3.2 unauthorized.** Extra-chart overlay and RSX/Wozduh Navigator remain later.

**Historical Navigation V2 — Adjacent Island Prefetch.** Status: **Deferred, not authorized.** Audit: `docs/NAVIGATOR_HISTORICAL_V2_PREFETCH_AUDIT.md`. Reason: frozen synchronous island load is acceptable; prefetch adds concurrency, cancellation, candle/geometry sync, and a second working set. Revisit only when historical wait is a real product limit. Do not implement any V2 slice.

**Navigator 1s historical island ✅ frozen `5a65503`.** `micro_klines` ∪ Frame; not `LoadRAMHistoryRange`. Sparse live Update. Gap reloads the micro island.

**Navigator 5s–45s derived island ✅ frozen `967d4a6`.** 1s parent fold; event-confirmed close; 9000 child bars. Record `aa8a009`.

**Navigator native 2h–1d island ✅ frozen `dac164d`.** Same native loader as 1m–1h. 1w/1M/3h out.

**HTF archive prefix ✅ frozen `dac164d`.** 12h min 2022-07-13 and 2h min 2022-03-24 were missing prefixes, not a 9000 cap. Left backfill after tail HIT + HasMore until genesis. Dense append refuses non-adjacent joins. Re-verify 2h/6h/12h on a running chart.

**TRENDLINE-NAVIGATOR-LIFECYCLE-1 ✅ frozen `4b97103`.** Island lifecycle checkpoint `98a7b7c`; compile follow-up `e8e6eb7`; demand-driven startup `0783744`. Browser demand is the only Price-engine consumer. Do not reopen except a real regression. Extra-chart overlay, Chapter 2, 1w/1M, N3.2, V2 prefetch stay out.

**NAVIGATOR-RENDERING-V1** (operator accepted Steps 1–3 + slot-settings demand). Pack READY-EMPTY/READY range-merge; per-slot C.1 decorate; HISTORY window pack; `UnionNavigatorPriceSpecs` admission. Extra 15m and extra 1h Navigator display. Not a freeze. Do not reopen N3.1 math, C.1 keys, or compositor keep-last.

**EXTRA-HISTORY-PAGING-V1** (operator accepted `571fc1b`; extra-slot scroll verified). Extra left prepend + right append on Workspace paging. Merge-time viewport capture; lock through paint. Independent EOF flags. HISTORY right extend without LIVE rebind. Overlay may stay stale until overlay lifecycle. Not a freeze. Right zero-progress latch is `EXTRA-RIGHT-PAGING-V1`.

**EXTRA-RIGHT-APPEND-V1 ✅ frozen** (`8caf2d6`). Extra right append at the 9000-bar cap: captured market times must lie in surviving `[head, tip]`. Out-of-series is eviction. Pin only after successful restore or committed fallback. LIVE pending rechecks `extraApproachingRight` on the post-restore viewport. HISTORY remains one chunk per userNav. `findIndexByTimeMs`, prune direction, 9000 cap, left V2, and primary right pin unchanged. Browser/runtime verification outstanding. Overlay lifecycle and low-TF Navigator defect B are not this freeze.

**EXTRA-RIGHT-PAGING-V1 ✅ frozen** (`5894552`). Dense `/api/history` is last N with open ≤ `endTime`. Extra right `added <= 0` / `refusedNonAdjacent` clears pending and does not set `historyHasNewer = false`. Right `noData` still latches. Live-edge `endTimeSec == null` does not. Do not reopen except a real regression. Left paging, primary hydrator, cursor math, `appendMonolith`, and overlay lifecycle are not this freeze.

**EXTRA-NAVIGATOR-LOW-TF-MICROSCOPE-B ✅ frozen `68bb0ae`.** Extra microscope HISTORY on native 1m/3m/5m: reuse only `nativeIslandCoversRequest`; coverage demand does not live-tip bootstrap. 10m/45m and seconds stay excluded. Overlay lifecycle not this freeze.

**EXTRA-SLOT-MICROSCOPE-V1** (operator accepted `e82e706`; not a freeze). Extra owns candle window, TimeCamera, TF, and market-time center. Behind-LIVE uses that slot’s camera vs now, not `windowMode` / `historyStore` / primary. HISTORY TF switch keeps market-time center on a slot-owned series (`keepSource`). Extra prepend rejects B3. Primary must not drive extra Microscope. Star Sync may consume later; it must not own it. No `seekHistoryIsland` / `loadDashboard`.

**EXTRA-RETURN-TO-LIVE-UI** (open). Explicit Return-to-LIVE is `Workspace.hydrate` + FreshLive. No extra-header chrome in Microscope V1.

**EXTRA-15M-LIVE-SHARE-1** (open). Extra 15m LIVE still shares `MarketStore.get(BTCUSDT, 15m)` / `liveColumnarStore`. HISTORY TF *into* 15m is isolated. Paging a LIVE 15m extra can still mutate the primary series.

**NAVIGATOR-OVERLAY-LIFECYCLE-V1** (dirty working tree; not committed). Generation, invalidate, pack coalesce, same-TF fallback, `applyLivePresentation`. Do not mix into Extra Slot Microscope commits.

**NAVIGATOR-SAME-TF-FALLBACK** (parked inside overlay lifecycle). Extra same-TF still may paint primary pack when extra result is missing.

**NAVIGATOR-SAME-TF-SLOT-ISLAND-1** (parked; do not start). Operator accepted Navigator load/paint for distinct TFs (tests green). Two slots on the **same TF** still share one `symbol|interval|Price` island: a later slot tends to reuse the previous slot’s window instead of loading its own. Paint fallback is `NAVIGATOR-SAME-TF-FALLBACK`. Operator does not use duplicate TFs yet; reopen only when that product need exists. Not overlay lifecycle; not `EXTRA-NAVIGATOR-LOW-TF-MICROSCOPE-B`.

**NAVIGATOR-SETTINGS-MENU-INTERACT-1 ✅ frozen `201c61a`.** Operator accepted. Default cursor on `.nav-info`; tip show/hide/switch; outside chart click confirms like OK; empty menu click never opens a tip. Not Chapter 1 freeze. Not Chapter 2.

**CHROME-ZOOM-STACK-OWNER-1 ✅ frozen `be441bb`.** Operator verified: Chrome full-screen / reduced-view no longer leaves an empty board under the price chart. Size owner is `#charts-stack` client box → `chart.resize`. Single-chart `window.resize` only `resizeSlot`s. Single/max `gridAutoRows` is `auto`, not a second `1fr`. Do not observe `#workspace-grid` for chart size. Do not treat that hole as an extra LWC pane.

**Indicator Menu & Navigator Settings Chapter 1 (not a freeze tag).** Engine/legend/15m eye+null-pack tests landed in `98a7b7c`. RSX global-settings notice landed in `5bed839`. **Chapter 2 MTF Period selector not started.** Extra-chart overlay still V1 no-op.

**NEXT (Navigator product, not prefetch):** Wait for a new operator task. Later options: extra-chart overlay; 1w/1M calendar audit before any week/month island. Do not mix parked drawing/Star.

**LEGACY-CHART-TOGGLE-CLEANUP-V1 ✅ frozen.** Report `research/cleanup/LEGACY-CHART-TOGGLE-CLEANUP-V1.txt`. Presentation spike painter gone. Do not restore `.indicator-bar`. Do not delete Frame/wire Volume Spike facts in a UI chapter.

**STAR-MICROSCOPE-SHELL-V1 ✅ frozen.** Report `research/cleanup/STAR-MICROSCOPE-SHELL-V1.txt`. One Star navigator on the rail. Do not put Star Prev/Next back on the chart toolbar. Do not restore `.indicator-bar`. Volume-spike Frame/wire stubs wait for a later fact chapter.

**STAR-CHART-VISUAL-DISPLAY-V1 ✅ frozen.** Report `research/cleanup/STAR-CHART-VISUAL-DISPLAY-V1.txt`. Population paint is canvas Star4 plus local colors/shape. Path clip is 96 successor bars. Do not write those prefs into Population JSON.

**POPULATION-LENS-DISPLAY-V2 ✅ frozen.** Report `research/cleanup/POPULATION-LENS-DISPLAY-V2.txt`. Population Stars sit on the 15m candle, green up / red down. The rail scrolls. Show is not Save.

**RSX-CHART-ABC-AND-SETTINGS-1 ✅ frozen `e93107e`.** Live Fractal Div A/B/C markers + independent vis; RSX numeric/vis; window identity; AnnotationOnly. Do not reopen except a real chart/settings regression.

**STRATEGY-BUILDER-CONTRACTS-V1 ✅ frozen as specification `624289b`.** `docs/strategy-lab/STRATEGY-BUILDER-CONTRACTS-V1.md`. Audit evidence: `docs/strategy-lab/STRATEGY-BUILDER-ARCHITECTURE-AND-CONTRACTS-AUDIT-1.md`. Strategy Builder owns Entry/Exit composition. Lens empty-root pass-through stays. No implementation in this freeze. Next named chapter: Microscope frozen evaluation-definition transport. Do not reopen except a real spec defect.

**LENS-DIV-FRACTAL-LOOKUP-1 ✅ frozen `b3eac96`.** One `FractalFacts` per certified series; six ordered lists; O(log F) newest `E ≤ T`; research cache identity. **Limitation:** no kline content-version; same market/span/settings can reuse RAM after in-place SQLite repair until restart. Do not reopen lookup/cache/detector. Div TV is next when named.

**STAR-LENS-RSX-CROSS50-1 ✅ frozen `f5dc38a`.** `rsx_cross50`; latest 50-line crossing; N lifespan; ClosedRSXSource. Timer/Div parked.

**STAR-LENS-RSX-EXTREME-MEDIUM-SEMANTICS-AND-INPUT-FIX-1 ✅ frozen `b31176a`.** Fast+Medium max Dwell; Search Window clamp; Steps floor `N+2` unchanged.

**STAR-LENS-RSX-EXTREME-STEPS-BREAK-V2 ✅ frozen `3df0513`.** `docs/strategy-lab/STAR-LENS-RSX-EXTREME-STEPS-BREAK-V2.md`. Steps V2 break-depth membership + compact gear preview. V1 covering-exit when V2 fields omitted. Frozen V1 spec unchanged.

**STAR-LENS-RSX-CRITICAL-ZONE-EXIT-V1 ✅ frozen as specification `e65507b`.** `docs/strategy-lab/STAR-LENS-RSX-CRITICAL-ZONE-EXIT-V1.md`. Extreme Fast / Extreme Steps Lens events. Spec freeze. Fast/Steps implementation in `f9738c3`. Break V2 is **STAR-LENS-RSX-EXTREME-STEPS-BREAK-V2**.

**STRATEGY-LAB-STUDY-GEOMETRY-V1-D1-H4-DESC-1 ✅ frozen `c36afdb`.** Geometry.v1 runner + result `f8fee940…d0ccdc0b`. HTF reuse + D1/H4 descriptive CSVs. Typical latest-attached |diff| ~9; 85 vs 462 one-H4 close split does not change it. Not Lens. NEXT: M15.ChanMid − H1RSX latest-attached when named.

**STRATEGY-LAB-STUDY-GEOMETRY-V1-PAINT-1 ✅ accepted (git SHA with D1-H4-DESC-1 freeze).** Paint-only 16×16 of frozen 120 pairs. Selective ChanMid × next-TF RSX-value stripe. Not Lens.

**STRATEGY-LAB-STUDY-GEOMETRY-V1-READ-1 ✅ accepted (docs; git SHA pending operator commit).** First Discovery geometry.v1 result: four descriptive facts only. Result JSON frozen unchanged. Not Lens. Paint chapter is **STRATEGY-LAB-STUDY-GEOMETRY-V1-PAINT-1**. Catalog ChanMid `unit: price` is `STARLENS-CHANMID-UNIT-1`.

**STARLENS-CHANMID-UNIT-1 (deferred):** Catalog marks `*.ChanMid` as `unit: price`. Calculation is volume-RSI oscillator space (`WozduhNode` / Schema 3 `chanMid`). Do not change frozen Geometry result or `4b4877e`. Fix catalog metadata in a named chapter.

**STRATEGY-LAB-STUDY-GEOMETRY-V1 ✅ frozen as specification `4b4877e` (SHA-record / origin `4bccbc4`).** `docs/strategy-lab/STUDY-DEFINITION-GEOMETRY-V1.md`. Unique Discovery A∪B; 16 orange/RSX coordinates; Pearson + Spearman; directional signs; `definitionHash` = definition file bytes. Spec freeze. Runner and first result exist; interpretation is **STRATEGY-LAB-STUDY-GEOMETRY-V1-READ-1**. Heatmap not this freeze. V0–V4 unchanged. Not Lens.

**STRATEGY-LAB-STUDY-V4-B ✅ frozen `0d19d16` (origin `2cff6ec`).** `RunStudy` v4; `docs/strategy-lab/STUDY-V4-IMPLEMENTATION.md`; artifacts `research/starstop/studies/orange-residual-rsx-v4-*.json`. Engine verification only; not Lens. V0-C / Findings not authorized.

**STRATEGY-LAB-STUDY-V4 ✅ frozen `4f43557` (origin `1f0889e`).** `docs/strategy-lab/STUDY-DEFINITION-V4.md`. Conditional parent contract. Spec only; runner still rejects v4. No RSX study until implementation chapter. V0-C / Findings / k-way search not authorized.

**STRATEGY-LAB-STUDY-V3 ✅ frozen `87343ab` (origin `3e976da`).** `study-definition.v1`–`v3`; pair-valid pools; `membership_independence`; `outcome_lift_product` / `outcome_odds_product`. Orange-midline V3 reviews are not Lens. V0-C / Findings / k-way not authorized.

**STRATEGY-LAB-RESEARCH-ARCHITECTURE-V1 ✅ frozen `3f61209` (origin `fa0fa95`).** `docs/strategy-lab/RESEARCH-ARCHITECTURE-V1.md`. Evidence-system contract. V0-C / Finding library / k-way not authorized.

**STRATEGY-LAB-STUDY-V0-A ✅ frozen `4c0c5f1` (origin `2beb5bc`).** `docs/strategy-lab/STUDY-V0-A.md`. Orange midline study contract.

**STRATEGY-LAB-STUDY-V0-B ✅ frozen `2b41c25` (origin `cf11ffd`).** Runner `forecast/starlens` + `cmd/star_study`. Artifact `research/starstop/studies/orange-midline-v0-final.json`. Orange-midline research outcome is inconclusive (not a Lens freeze). V0-C Compare charts not authorized.

**STRATEGY-LAB-CHAPTER-C1 / C1.1 ✅ frozen `be426ef`.** Shared Lens label explainer + full coverage; `i` unchanged; no `cursor: help`.

**STRATEGY-LAB-CHAPTER-B2 ✅ frozen locally `1620a95` (not pushed).** Derived `r1DistancePercent`; compact Target-row `%` control.

**STRATEGY-LAB-CHAPTER-B1.1 ✅ frozen locally `4ebc92c` (not pushed).** Outcome simple view; Advanced outcome filters; `advancedOpen` workspace chrome. Same commit as B1.

**STRATEGY-LAB-CHAPTER-B1 ✅ frozen locally `4ebc92c` (not pushed).** Target/Outcome presets compose existing `r`+`status`. No new Go kinds.

**STRATEGY-LAB-COMPARE-RETIRED-LIST-1 ✅ frozen `3b596eb`.** Compare A/B excludes Stage 3 `retiredSnapshotIDs`. Files stay; POST provenance eligibility unchanged.

**STRATEGY-LAB-COMPARE-BASED-PARENT-1 ✅ frozen locally `2202164` (not pushed).** Compare eligibility joins BASED `source:*` parents. BASED itself stays out of A/B.

**STRATEGY-LAB-CHAPTER-A ✅ frozen locally `569b9dd` (not pushed).** MFE/MAE percent-point UI; fractional stored bounds; saved-child outcome restore; Parent caption. Target-before-stop is not this freeze. Status/tooltips are C1/C1.1.

**STRATEGY-LAB-ALIGNED-4 + COMPARE V1–V1.2** operator accepted 2026-12-18, **not freeze tags.** Implementation in the Slice C freeze commit. Specs `docs/strategy-lab/`. Status `docs/NOW.md`. Historical pre-Matrix saved children remain ineligible (do not migrate). Overlay lifecycle remains parked. `go test ./server/` compile break is overlay, not this chapter. Next Strategy Lab chapter is plan-first after the operator names it.

**STAR-LENS-CHROME-1** operator accepted 2026-12-20, **not a freeze tag.** Sticky counts; intro `i`; catalog group bars. Status `docs/NOW.md`.

**BACKTESTER-V1-CHART-AND-JOURNAL-PRESENTATION-1 ✅ frozen `507f09e`.** Adaptive dates, Drawdown `%|$`, journal PnL % / column drag, HOLD packing benchmark, snake KPI CLOSED span, chart selection/crosshair/legend. Tests: `node web/backtester_test.js`, `go test ./server/backtest/ -count=1`. Do not reopen except a real defect.

**BACKTESTER-V1-CAPITAL-SIZING-AND-TIME-EXIT-IMPLEMENTATION-1 ✅ frozen `5ccef1d`.** Capital allocation / risk-percent, `holdBars` time exit, T+15m causal release, Position/Capital strip. Spec `docs/strategy-lab/BACKTESTER-V1-CAPITAL-SIZING-AND-TIME-EXIT-SPEC.md`. Do not reopen except a real defect.

**BACKTESTER-V1-PRICE-CHARTS-AND-RESPONSIVE-WORKSPACE-1 ✅ frozen `72607d6`.** Splitter, existing charts, unified `handoffChartPoint`. Tests: `node web/backtester_test.js`.

**BACKTESTER-V1-TOOLTIPS-AND-EQUITY-CURVES-LABEL-1 ✅ frozen `30057e2`.** Hover help 800 ms + Equity Curves heading. Tests: `node web/backtester_test.js`.

**BACKTESTER-V1-INSPECTION-AND-PIN-LIFECYCLE-1 ✅ frozen `87b9274`.** Inspect GET, pin/unpin, session snapshot, GET Pack. Frontend workspace is in TOOLTIPS freeze stack.

**BACKTESTER-V1-ADAPTER-IMPLEMENTATION-1 ✅ frozen `7da247b`.** `POST /api/research/backtests`; `server/backtest`.

**BACKTESTER-V1-UI-FOUNDATION-SPEC ✅ frozen as specification `7a5e8f5`.** `docs/strategy-lab/BACKTESTER-V1-UI-FOUNDATION-SPEC.md`. Adapter POST is `BACKTESTER-V1-ADAPTER-IMPLEMENTATION-1`. Empty membership = valid empty report. Post-period unresolved = engine incomplete.

**BACKTESTER-V1-INSPECTION-1 ✅ frozen `2fe93a6`.** `starbacktest.Inspect`; spec `docs/strategy-lab/BACKTESTER-V1-INSPECTION-CONTRACT.md`. Execution + analytics freeze with that commit. UI not included.

**STAR-MICROSCOPE-BACKTESTER-TRADE-NAVIGATION-AND-INSPECTION-POLISH-1 ✅ frozen `c6bfa70`.** Run-scoped Microscope walk; pin chip; Prev/Next syncs Backtester `runId+tradeId`; Clear restores Lens; signed PnL; Indigo–Slate headers on Microscope and Lens. Includes `STAR-MICROSCOPE-VISUAL-HIERARCHY-AND-PNL-POLISH-1` and `STAR-MICROSCOPE-AND-LENS-COLOR-HIERARCHY-1`. Do not reopen except a real defect.

**STAR-MICROSCOPE-CONDITION-INSPECTION-POLISH-1 ✅ frozen `533a0a1` (origin `f0fe779`).** Compact All conditions rows; hide unavailable; fold persists across Stars. Explain/membership unchanged.

**STAR-MICROSCOPE-CHAPTER-1 ✅ frozen `2afed4f`.** Walk ordinal `k / N`; last-Evaluate All conditions; Go Explain; parent line separate. D2 is not this freeze.

**STAR-RESEARCH-WORKSPACE-V1-POP-STAGE-3 ✅ frozen `8b7608a`.** Lineage-only picker; BASED/SAVED; retire skip; folders/Copy/Delete. Slice E became `STAR-MICROSCOPE-CHAPTER-1`.

**STAR-RESEARCH-WORKSPACE-V1-POP-STAGE-2 ✅ frozen `9577f05`.** Picker name search (RAM-only). Stage 3 superseded the list UI. Slice E is not this freeze.

**STAR-RESEARCH-WORKSPACE-V1-POP-STAGE-1 ✅ frozen `b8e7cfe`.** Entry vs snapshot; load/Save/Update; Use as parent. Stage 2 is `STAR-RESEARCH-WORKSPACE-V1-POP-STAGE-2`. Stage 3 and E are not this freeze.

**STAR-RESEARCH-WORKSPACE-V1-D1 ✅ frozen `c7c47b2`.** Catalog checkboxes + `draftClauses`; workspace persist; New; All conditions `i` tip. D2/E not this freeze.

**STAR-RESEARCH-WORKSPACE-V1-SLICE-C-UI ✅ frozen `5882ad6`.** Compact Name + Save/Rename row. Slice C identity remains `7d058c9`.

**STAR-RESEARCH-WORKSPACE-V1-SLICE-C ✅ frozen `7d058c9`.** Persistent display names on saved lens children. Name is not identity. Slices D–E are not this freeze.

**RESPONSIVE-HISTOGRAM-V2 ✅ frozen `1399186`.** Report `research/cleanup/RESPONSIVE-HISTOGRAM-V2.txt`. Histogram click sets the same single bound as the slider. Do not restore interval-bin populations.

**POPULATION-OVERLAY-PERFORMANCE-V1 ✅ frozen `18609b1`.** Report `research/cleanup/POPULATION-OVERLAY-PERFORMANCE-V1.txt`. Paint the visible pass slice only. Do not add LOD, workers, or a second population. Do not rank. TP-STOP-FACT-GAP-1 stays on the Brain-3 ledger.

**TOP-TOOLBAR-CLEANUP-V1 ✅ frozen `c3d8493`.** Report `research/cleanup/TOP-TOOLBAR-CLEANUP-V1.txt`. One chrome row. Do not restore L/S, Matrix, Risk, or Regime.

**STAR-RESEARCH-WORKSPACE-V1-SLICE-A ✅ frozen.** Two exclusive dock destinations in one `#star-inspection`. SHA in `docs/NOW.md` / `docs/HISTORY.md` after the freeze commit. Do not remount on dest switch. Do not add a second aside. Slices B–E are not this freeze.

**TOOL-DOCK-SHELL-V1 ✅ frozen `a69b54a`.** Report `research/cleanup/TOOL-DOCK-SHELL-V1.txt`. Right dock controls research visibility only. Closed at boot `0d62b83` / `1993dc6` is accepted, not a second freeze. Do not unmount the pane. Do not put Ind on the dock. Slice A extends dest buttons without replacing this freeze.

**Cleanup (scale + timeline forest):** deleted `web/scale_blank_price_diag_test.js` (diag duplicate of paint/ownership tests). Keep `scale_paint_ownership_test.js`, `scale_controller_test.js` observation tests, timeline state/recovery tests, `[FEGap]`/`[FEGapRecovered]`, `[HealProbe]`, opt-in TipSSOT/ProjCont. Keep Brain3/opportunity canvases. Deleted volume-ingest canvas (SSOT is `research/volume/`).

**After freeze (cleanup rule):** prove dead → delete → tests → smoke → checkpoint. No speculative deletion of TimeCamera / hydration / prune.

## UI MTF workspace

**Landed `f242383`:** M1 live+hydrate, G1/G3 equal grid + board scroll, G2 rail wheel + 1-col independent row growth.

**M4 extra-slot LEFT prepend ✅** (`9dfd93f`). User VIEW on an extra TimeCamera fetches that MarketKey only (`Workspace.noteHistoryNav` → `prependMonolith` + compositor `prepend`). Shared store with primary does not double-fetch. Primary HydrationOrchestrator unchanged. No `fitContent`. Cache `workspace.js?v=1.4.0-mtf-m4`.

**M2-A ✅ frozen `f8c4f0a`.** Hide = `removePane`. Show remounts DDR from store; Wozduh plot demand parked; LWC 5 RSX Signals via `createSeriesMarkers`.

**M2-B/C/D + Step 1 `0e0c4b2`.** Extra stack + vis intent. **Primary candle gaps ✅ `d90fe4d`.** **Step 3 overlay position ✅ `e4ce3f5`.** — `chart.resize(..., true)`, slot pane `getHTMLElement()` observers, pane-sum vs host before `style.top`. Operator verified. No retry loop / stretch estimates. **Step 2 (working tree):** extra TF replace paints after layout (`viewport: 'fresh'` once); visible missing DDR `setData([])`; oscillator chrome takes slot context. **Primary TF replace (working tree):** factory hydrates **attached** plot ids and `applyTimeframeReplace` `setData`s the entire `seriesMap` (or `[]`). Ordinary `applyHydratedData` / `updateTick` still skip hidden. Camera / extra choreography unchanged. **Step 4 extra-key fetch + plot-demand routing frozen `224a8b5`.** `slotsByTf` per TF; ticks do not allocate plot columns; same-key drop union uses `demandSlotIds`. **M2-E maximize frozen `32ae2c5`.** Snapshot `cols`/`oneColRowHeights`; hide other slots; `chart.resize(w,h,true)` via existing `resizeAll`. Cache `workspace.js?v=1.7.0-m2-e`. **MTF-UX-1 frozen `d605e0b`.** `exitBoard` + 1-col last-row **right-edge visible grip** + live primary header. Cache `workspace.js?v=1.8.1-last-row-grip`. **MTF-4 frozen `e9a483a`.** **MTF-5 frozen `e0630e7`.** Per-slot native pane maximize (stretch snapshot, not `fullscreenPaneId`). Cache `chart-core.js?v=5.16.0-mtf-5`. **M3 board persist ✅ `WORKSPACE-ROSTER-P1` `4c5574e`.** Extra IDs/TFs/layout/maximize in `dashboard_workspace_roster_v1`. Not cameras, Star, or legend. M2-F blocked.

**Wozduh Save as default ✅ frozen `WOZDUH-RSX-DEFAULT-SETTINGS-V1`.** Line vis default + extra seed; existing slot keys kept. Crossover default is primary/global. RSX default is a separate key.

**Later:** M3 headers (slot chrome only; board roster is `WORKSPACE-ROSTER-P1`). M2-F. M5 Star. Camera/Star/legend persist not authorized. M6 drawing-sync (Ch5 remains uncommitted). 15m reconnect holes are Frame/heal, not this board. RSX length stays live-global. Crossover overlay prefs stay global. Extra RSX vis stays session RAM.

**NEXT order (do not start inside this freeze):**

**Navigator N2 ✅ frozen `5f9591e` / `8169d0c`.** **Navigator N2.1 ✅ frozen `0c1013f`.** **Navigator N3.1 ✅ frozen `df752c4`.** Do not reopen N2/N2.1. Do not expand N3.1 into RSX/Wozduh live, archive backfill, extra-chart overlay paint, or claim visual verification of left-side trendlines. Outstanding presentation: extra-chart Navigator overlay; primary viewport visual. Identity scan remains O(N). **N3.2 unauthorized** until a new approval: historical authority and healing only (committed-bar corrections, authoritative series reconcile, rebuild affected streams + new epoch, equivalence vs clean replay). Oscillator live DAG-DEMAND join remaining. Archive backfill later. HTF pack-on-live open.

**Navigator Visual V1 (working tree).** Primary Price overlay wiring is in (`setNavigatorOverlay` + `TrendlinePrimitive` + v5 markers; mapper left-clip removed). Extra-chart overlay still V1 no-op. Bar colors deferred.

**Navigator Visual V1.1 (working tree).** Loaded-island pack + TF/stale-response lifecycle + price horz crosshair color. Not frozen.

**Navigator Visual V1.1.1 (working tree).** Historical coverage commit/primitive fixes + price horz crosshair (remove second markers plugin). Not frozen.

**Navigator Visual V1.1.2 (working tree).** Pan-through-history pack force + restore native one-chart horz guide. Crosshair operator-OK.

**Navigator Visual V1.1.3 (audit, working tree).** Remaining missing-left geometry was **engine/Frame coverage**, not a 400-bar renderer. Native boot `FrameBootKlineLimit=400`; 1s cap 9000.

**Navigator Historical Bootstrap V1 (working tree, not frozen).** Native Price **1m, 3m, 5m, 15m, 30m, 1h**, `policyN=3000`.

**Navigator rolling 9000 island window (working tree).** Demand `coverageFromMs`/`coverageToMs`; replace window; live Update only on live-tip windows; `BoundHistWindow` after Update. No worker. Synthetic Execute 3000≈0.15ms, 9000≈0.34ms (CPU only). Demand POST still blocks TF hydrate (kept). N3.2 / 1s / V2 not started.

1. **PRE-STRATEGY-CLEAN-1 / SLICE-1 GREEN / FROZEN** — Falcon-era Backtest product amputated. Do not reopen old Backtest. `/api/stats` is a **FUTURE CONSUMER AUDIT**. `ApplyBacktestRSXConfig` is **SURVIVING NAME DEBT**.
2. **FALCON-REMOVE-1 frozen** — FalconEngine deleted. Canonical RSX/Wozduh are DAG + `indicators`. `ApplyBacktestRSXConfig` remains a legacy-named RSX pin/replay helper. **WOZDUH-NUMERIC-NAMES-1 frozen.** **WOZDUH-VOLCROSS-REMOVE-1 frozen.** **WOZDUH-COLOR-OVERRIDES-1 frozen** (`1c7ae3d`). **WOZDUH-STYLE-SECTION-1 frozen** (`b55b64f`). **CHANNEL-SPLIT-FILLS-1 frozen** (`a02aa98`). **WOZDUH-PANE-AUTOSCALE-OWNER-1 frozen** (`1a409e9`). **HYDRATION-OWNERSHIP-1 frozen** (`c254253`). **CROSSHAIR-PANE-HOST-1 frozen** (`87fd5a8`). **RSX-PANE-AUTOSCALE-OWNER-1 frozen** (`01e2a7d`). **CHART-RENDERING-FAMILY-1 frozen.** **WOZDUH-CROSSOVER-PAINT-1 frozen.** **WOZDUH-FAMILY-EYE-1 frozen** (`b9ae83b`). **PRICE-SERIES-STYLE-1.1 frozen** (`71c929b`). Do **not** retune `ui_config` until asked. Falcon retirement chapters frozen. Next unfinished: **DATA-1B** (ledger seam vs listing-day ownership — not chart paint).
3. Dead-code / legacy cleanup ✅ CLEAN-1–4 + DOC-1  
4. SQLite/WAL — **SQLITE-1 ✅** + **SQLITE-2 ✅** (MCP off) + **SQLITE-2b ✅** (single-conn pool; idle handles were pinning TRUNCATE)  
5. TF-switch UX — **TF-1 ✅** + **TF-2A ✅**. **HIST frozen** (0/1/2 + 1.1 + 3). **DATA-1A ✅** (spot `history_sync` key + BTCUSDT 15m Vision Jan 2018–Sep 2019). **DATA-1B** next: choose ledger cleanup vs listing-day seam ownership from smoke (do not assume 16:00 becomes READY).  
6. FE paint skip + Wozduh demand: HIDDEN-RENDER-SKIP-1 + WOZDUH-OWNER-1 + **WOZDUH-WIRE-1 frozen** (`0c2ecce`) + **WOZDUH-ACTIVE-1A frozen** (`2cd4ca4`) + **WOZDUH-ACTIVE-1B frozen** (`1b724ef`). **Do not reopen Wozduh.**  
7. **DAG-DEMAND-1 ✅ frozen** (`0837c77`). **FORECAST-SPEC-1 ✅** `5afabfc`+`0ed000d`. **FEATURE-TAPE-1A ✅ frozen** (`b88bcd2`). **FEATURE-TAPE-1B ✅ frozen** (`6715718`). **ATR-TRUTH-1 ✅ frozen** (`84124a0`). **LABEL-SET-1A ✅ frozen** (`690d0be` + `1433626`). **LABEL-SET-1B ✅ frozen** (`8e88844`). **RSX-TV-ONE-BRAIN-1 ✅ frozen** (`4688160`). **FEATURE-TAPE-RSX-REGEN-1 ✅**. **RESEARCH-DATASET-1 ✅ frozen** (`f311203`). **VALIDATION-PLAN-1 ✅ frozen** (`0737c59` / docs `45155eb`). **OOF-MATRIX-1 ✅ frozen** (`d749042`). **MODEL-FIT-1 ✅ frozen** (`0d60270` + SciPy `29cb928`). **CALIBRATION-1 ✅ frozen** (`4c8c08e` + ftol `b550613`). **RANK-1 ✅ frozen** (`cc49528`). **RECIPE-FREEZE-1 ✅ frozen** (`c2d278a`). **FINAL-MODEL-FIT-1 ✅ frozen** (`9cb03f5`). **FORECAST-BUNDLE-1 ✅ frozen** (`a9e1228`). **OOF-FORECAST-EVIDENCE-1 ✅ frozen** (`124f273`). **DECISION-VALIDATION-PLAN-1 ✅ frozen** (`a0da055`). **DECISION-CONTRACT-1 ✅ frozen** (`b7a76b4`). **DECISION-RESEARCH-1 ✅ frozen** (`789ddcd`). **FEATURE-SPEC-2 ✅ frozen** (`0c54848`). **FEATURE-TAPE-2 ✅ frozen** (`61d5ca0`). **LABEL-SET-C ✅ frozen** (`ce3e542`). **DATASET-C / VALIDATION-PLAN-C ✅ frozen** (`151e530`). **OOF-MATRIX-C ✅ frozen** (`307b5e8`). **CATBOOST-BRAIN-1 ✅ frozen** (`cecc5a3`). **DECISION-RESEARCH-C ✅ frozen** (NOT_ELIGIBLE). Brain V2 ledger (this file). Holdout sealed. **TARGET-RESOLUTION-2** deferred. Do not start FINALIZATION-C. V1 KEEP ≠ SUPPORT.

**RSX-TRUTH-CLEAN-1 ✅ frozen** (`5f8a290`). Backend RSX is numerical/factual only. Live paint stays FE. Do not reopen slope-vs-50 color, `rsxColor` wire, or empty L/LL/S/SS sockets.

**RSX-SIGNAL-1 ✅ frozen** (`1c353e0`). Pine TV divergence facts (`rsx_tv_div`).

**RSX-SIGNAL-1.1 ✅ frozen** (`b4ac2ae`). TV family closed.

**RSX-SIGNAL-2A ✅ frozen** + **RSX-SIGNAL-2A.1 ✅ frozen** (`39d6f78`). ZigZag facts + one-walk/wrap collector + annotation revision gate. Do **not** reopen 2A plumbing.

**RSX-SIGNAL-2B ✅** — obsolete ZigZag DivState/DivScore path deleted.

**LEGACY-SCORE-CLEAN-1 ✅** — DAG MicroPatternNode / ScoreNode deleted.

**SLOT-CLEAN-1 ✅** — compacted dead slots.

**FALCON-SCORE-CLEAN-1 ✅** — write-only SmartDivergenceEngine / `divSignal` deleted. FalconEngine numerical calculator later deleted in **FALCON-REMOVE-1**. Frame ZigZag kept (fib/geometry).

**RSX-SIGNAL-3 ✅ frozen** (`c856fef`). Fractal facts (`rsx_fractal_div` class_a/b/c, `rsx_fractal_pivot`) + bounded `FractalFactsAt`. Do **not** reopen detector math or lookback search.

**RSX-VISIBILITY-1 ✅ frozen** (`749912f`). Five FE visibility flags; `div_method` / `show_pivots` deleted. Facts independent of **presentation** (not of compute demand). Visibility not in RSX fingerprint. Do **not** reopen.

**WOZDUH-ACTIVE-1B ✅ frozen** (`1b724ef`). Persistent Frame Wozduh mask = per-TF WS union OR proven internal (`Live`: VolBase|VolRsiEma12|VolRsiEma5). ChartOnly unused Frames are mask 0. **WOZDUH-NUMERIC-NAMES-1 frozen.** **WOZDUH-VOLCROSS-REMOVE-1:** discrete cross event deleted. Do **not** mint a replacement Wozduh fact. **WOZDUH-COLOR-OVERRIDES-1 frozen** (`1c7ae3d`). **WOZDUH-STYLE-SECTION-1 frozen** (`b55b64f`). **CHANNEL-SPLIT-FILLS-1 frozen** (`a02aa98`). **WOZDUH-PANE-AUTOSCALE-OWNER-1 frozen** (`1a409e9`). **RSX-PANE-AUTOSCALE-OWNER-1 frozen** (`01e2a7d`). User palette next; no factory retune until asked.

**DAG-DEMAND-1 ✅ frozen** (`0837c77`). Per-TF RSX analytical demand. ChartOnly unused: Core/TV/Fractal/DAG-ZZ/ZZ collector = 0. Live internal: Core only. Facts `*[]string` tri-state. One coherent RSX series per wake. HTTP history independent. Frame `a.zigzag` untouched.

**FORECAST-SPEC-1 ✅ frozen** (`5afabfc` + `0ed000d`). **FEATURE-TAPE-1A ✅ frozen** (`b88bcd2`). **FEATURE-TAPE-1B ✅ frozen** (`6715718`). **ATR-TRUTH-1 ✅ frozen** (`84124a0`). **LABEL-SET-1A ✅ frozen** (`690d0be` + `1433626`). **LABEL-SET-1B ✅ frozen** (`8e88844`). Do not reopen ATR, 1A physics, or 1B. **TARGET-RESOLUTION-2** deferred (separate 15m→1s TargetSpec).

**MARKET-RSX-PARITY-1 ✅ audit closed (no production code).** Stages 1–4: OHLC exact vs Binance; Jurik matches literal Pine replica; prefix cold-start ~105–130 then trailing facts match full archive; published TV facts miss a real Bear because `rsxTVHitAtDisplayBar` is a second Everget reconstruct (3×lookback ratchet restart, one winner). Full `scanRSXTVHits` has the Bear. Not TV builtin / not Jurik / not prefix. Fixture: BTCUSDT USD-M 15m AnchorAt `1788630300000` (2026-09-05 17:45 UTC = 01:45 UTC+8), ConfirmedAt `1788631200000`.

**RSX-TV-ONE-BRAIN-1 ✅ frozen `4688160`.** One `RSTVState` owns `rsx_tv_div` + `rsx_tv_pivot`. AnalysisLogicVersion `analysis:v2`. UI Bull/Bear matches TradingView. Do **not** reopen RSX/Everget unless a real regression. **FEATURE-TAPE-RSX-REGEN-1 ✅ closed.** **TV-BULL-QUARANTINE-1 ✅ closed.**

**Parked (found on the RSX audit path — not ONE-BRAIN):**

| ID | What | Why later |
|----|------|-----------|
| **VOLUME-INGEST-1** | Semantic fixtures + census. Not broadly V-poisoned. | Consumed by VOLUME-TRUTH-RECOVERY-1. |
| **VOLUME-TRUTH-RECOVERY-1** | **FROZEN.** Producer green. 1265 assigned. | Do not extend. |
| **VOLUME-SOURCE-ARBITRATION-1** | **FROZEN STEP 2. Verdict VOLUME_SSOT_GREEN_V1.** REST-family SSOT + 1m additive integrity. 18 REST_15M_PARENT + 2 REST_1M_RECONSTRUCTION. Identity `volume-truth:futures-base-v1`. 1m/3m/spot SOURCE_CONFLICT still quarantined. Report `research/volume/VOLUME-SOURCE-ARBITRATION-1.txt`. | Wozduh Style frozen (`b55b64f`). Do not silently refresh v1 from future Binance history. |
| **FRACTAL-MARKER-SSOT-1** | Unused ScanRSXMarkers / display-bar fractal scanner APIs | ✅ GREEN / FROZEN. Production owner was already `FractalFactsAt`. `RSXMarkerHit` kept for `scanRSXTVHits` TV parity. Do not reopen detector math. |
| **ATR-VALUES-FRAME-1** | `market/frame.go` still hydrates via `indicators.ATRValues` (legacy batch). ATR-TRUTH-1 left `ATRSeries` as canonical. | ATR leftover, not TV facts. |
| **ANALOGUE-MEMORY-RESEARCH-1** | Does causal nearest-neighbour information add predictive/explanatory value beyond certified facts Brain3 already has? Microscope first; neighbour-derived features only if OOF lift; retrieval infra (possibly Qdrant) only if scale/latency require it. As-of law: memory at T may use only examples whose features **and** outcomes were knowable before T. | Parked until Wozduh / opportunity vocabulary / Brain3 maturity. No socket in HEAD. First experiment: in-memory kNN on a certified matrix — not Qdrant. |
| **FEATURE-TAPE-RSX-REGEN-1 ✅ closed** | analysis:v2 four-column tape regenerated with `DumpFeatureTape`. | Consumed by RESEARCH-DATASET-1. Do not reuse analysis:v1 tapes. |
| **TV-BULL-QUARANTINE-1 ✅ closed** | Visual Bull/Bear match TV after ONE-BRAIN. | Features eligible; old `analysis:v1` tapes must not be reused. |
| **TV-HIGHESTBARS-TIE-1** | Stage 3 leftover: possible TV builtin `highestbars` vs Go newest-wins on equal RSX. | Do **not** mix into ONE-BRAIN. Reopen only with real TV Data Window evidence of a mismatch after the Bear is published. |

Do not start a generic “indicator certification framework.”

**MICRO-IDLE-1 ✅ closed (not worth implementing).** Idle ChartOnly, no micro charts: five child reducers + unused Frame ticks ≈ **6µs per 1s parent** (~6µs CPU per wall-clock second). Forming ticks dominate count (6000 forming / 505 closed per 1200 parents); that is OHLCV + empty DAG skip, not Jurik. Sleeping that path is not worth a second lifecycle. Reducers and sparse tip stay frozen.

**Parked (keep intentionally — not DAG-DEMAND):** Wozduh SaveState while asleep; wake under Frame lock; 1024 IIR epsilon; legacy `finiteOrZero`; unfiltered WS = Wozduh all.

**Product later (do not mix in):** #69 S6/69D, DATA-1B, #81 P1/P2, #82 FE calendar snap, fib/drawings. **POLICY-SIMULATOR-1** after Strategy Book + ExecutionPolicy (not a renovation of the deleted Falcon backtester).

**WOZDUH-ACTIVE-1A ✅ frozen** (`2cd4ca4`). `/api/history` replay uses a fixed Wozduh compute mask. Do **not** reopen.

**WOZDUH-WIRE-1 ✅ frozen** (`0c2ecce`). Pack/send only subscribed Wozduh scalar plot IDs. Enable hydrates current window before reveal. Do **not** reopen.

S6 / Working Set lifetime remains a later debt — **not** reopened by this freeze.

---

## Forecast deferred laws (OPEN_DEBTS ledger)

At chapter start: read rows whose **Owner** is this chapter. Implement or reassign with reason. Do not invent a second backlog file.

**ATR-TRUTH-1 resolved:** canonical `indicators.ATR` `atr:wilder-rma-first-tr-v1`; ATRSpec Period+Method+Logic; IIR provenance (spec ≠ state); `ATRSeries` over streamer; `ATRValues` legacy; `CalculateATR` deleted; `navigatorATR` noncanonical; ATR=0 legal; nonfinite/malformed no-commit; Save/Restore tested; no runtime map.

### Owner: LABEL-SET-1A ✅

Implemented: TargetSpec ATR does not rebuild FeatureTape; label source = ATR prefix + candidates + needed H tail; ATR source = prefix + candidates and must be `NextBarOpen`-contiguous else REFUSE generation; `ATRSeries` stops at last candidate; future-path gap → `PRIMARY_GAP` (not whole-run refuse); barriers frozen at `t`; scan `t+1`; High/Low; ATR<=0 → `ATR_ZERO`; nonfinite ATR/barriers refuse; truncated no-hit → `TRUNCATED_HORIZON`; caller prefix is the actual IIR init (no invented history); 1:1 tape rows including Ready=false; primary dual-hit → `DUAL_HIT`; canonical ATR only.

### Owner: LABEL-SET-1B ✅ frozen `8e88844`

Implemented: one pinned `FinerTimeframe` on resolve TargetSpec (`omitempty` when empty so exclude digests stay 1A); SameFamily finer MarketKey; calendar tiling via `data.NextBarOpen`; resolver only after primary `DUAL_HIT`; `FINER_MISSING` / `FINER_GAP` / `FINER_DUAL_HIT` / `FINER_INCONSISTENT`; successful resolve is UP/DOWN + `Reason=NONE`; `HitAt` stays primary; `label-set-v2` + `FinerSourceDigest` of consulted evidence; `FinerWindowCount` = attempts. No 1s fallback, no provider, no second walker.

### Owner: TARGET-RESOLUTION-2

CURRENT LAW: historical 15m research TargetSpec pins `FinerTimeframe=1m` so deep-history resolution is uniform.

DEFERRED: when durable 1s history exists, publish a **separate** TargetSpec (`primary=15m`, `finer=1s`). Do not silently upgrade 15m→1m. Different `FinerTimeframe` ⇒ different TargetDigest, LabelSet, and downstream ForecastArtifact/calibration/ranking.

CURRENT 1s DATA: about 24h durable history today.

RESEARCH BEFORE ADOPTION (do not implement in 1B): on the overlap where 1m and 1s both exist, compare total 15m primary dual-hits; % resolved by 1m; % remaining `FINER_DUAL_HIT` under 1m; % additionally resolved by 1s; 1m vs 1s UP/DOWN disagreement; ambiguity reduction from 1s. Purpose: whether years of durable 1s storage are worth the cost.

### Owner: chart TargetBarrier chapter

Go-computed `{At,ATR,Upper,Lower,TargetSpecID}`. No JS ATR. Forecast barriers ≠ execution SL/TP.

### Owner: live TargetBarrier / FORECAST-RUNTIME

Same MarketKey+ATRSpec → eligible to share state; different spec → separate. Same spec ≠ equal value if init history differs. Reconstruction policy (persist / replay / bounded) undecided. No runtime map yet. Do not claim 1024-bar live replay equals 2019→2026 research ATR.

### Owner: future FeaturePlan ATR columns

Canonical ATR only. Feature ATRSpec is FeaturePlan identity → **does** invalidate FeatureTape. Distinct from TargetSpec ATR.

### Owner: future ExecutionPolicy

May use canonical ATR for stops/sizing with a **different** ATRSpec than TargetSpec. Sharing is an optimization when spec+state match.

---

## BRAIN-V2 production ledger (Sep 2026)

**Product law:** KEEP V1 ≠ SUPPORT V1. Logistic four-column experiment is frozen historical evidence. Production architecture is designed as if **Brain V2 is the first production brain**. No production arrow to `FeatureEvaluator` / `feature-tape-v1` / signal-9 / H=24 OOF.

**FEATURE-SPEC-2 ✅ frozen** `0c54848` (docs `efc3408`). Do not reopen.

**BRAIN3-FOUNDATION-1 ✅.** Isolated `brain3` + `ml` portable eval.

**BRAIN3-METALABEL-1 ✅.** Spec1 one archive OOF (4227).

**SETUP-QUALITY-CURVE-1 ✅.** Fold-local P(TP) curves. TIMEOUT_FILTER_RANKING.

**SETUP-PROBABILITY-DECOMPOSITION-1 ✅.** a strong / q FLAT vs causal resolved prior.

**TP-STOP-INFORMATION-FORK-1 ✅.** Locked binary probe. Verdict **FACT_GAP_SUPPORTED**. HARD STOP. Next **TP-STOP-FACT-GAP-1** (target-side room to +2R). Do not retune CatBoost. Do not second-ignition yet.

### Chapter sequence (do not skip causal prerequisites)

| # | Chapter | Job | Not this chapter |
|---|---------|-----|------------------|
| 1 | **FEATURE-TAPE-2** | `FeatureRuntime2` + `feature-tape-v2`. One forward pass, three native streams. | Labels, CatBoost, live host, Frame DAG, V1 dump |
| 2 | **LABEL-SET-C** ✅ `ce3e542` | Same first-passage + 1m dual-hit engine; Target C (H=72, U=L=2.0). Native Tape2 door. | New label math |
| 3 | **RESEARCH-DATASET-C** ✅ `151e530` | Tape2 + LabelSet-C lockstep on `At`. In-memory `ResearchRow2`. | Statistics / training |
| 4 | **VALIDATION-PLAN-C** ✅ `151e530` | `CompileValidationPlan`, TargetH=72. New digest. | New compiler; reuse H=24 folds |
| 5 | **OOF-MATRIX-C** ✅ | Generic matrix of X[64] + y + C folds. | Feature-specific OOF logic / CatBoost |
| 6 | **CATBOOST-BRAIN-1** ✅ | Learner sees only X, y, folds. Portable dump + Go logits. | RSX/HTF/SQL/patterns inside the model |
| 7 | **DECISION-RESEARCH-C** ✅ `018309b` | Gate A–C on frozen CatBoost OOF logits. NOT_ELIGIBLE. | Finalization; rescue via new β/grid/target |
| 7b | **SIGNAL-DIAGNOSTICS-C** ✅ MIXED | Read-only D-tail / baseline / du=1 autopsy on paid OOF. | Ticket geometry, SHAP, new CatBoost |
| 7c | **CANDIDATE-GEOMETRY-1** ✅ | Event path geometry; no TargetSpec. **NO TARGET SELECTED.** | SETUP-TARGET-1, CatBoost, combinations |
| 7d | **STRUCTURAL-STOP-1** ✅ | Fractal-pivot stop v0 + overlay. **NO TARGET SELECTED.** | CatBoost, +2R freeze, pivot alternatives |
| 7e | **MOVE-POTENTIAL-1** ✅ | R-space path on frozen STOP-2. **+2R earned as first mature-move hypothesis.** | H change, EV, CatBoost |
| 7f | **SETUP-TARGET-1 / SETUP-LABELSET-1** ✅ | LONG +2R labels; MOVE-POTENTIAL +2R MATCH. | CatBoost, FeatureSpec3, SHORT |
| 7g | **SETUP-VALIDATION-1** ✅ | Event-scale year folds; **2026 HOLDOUT**; H72 embargo. Identity includes wall digest. | Dataset, CatBoost, 2026 as OOF |
| 7h | **SETUP-DATASET-1** ✅ | DEV join 66; copy STOP-2 geometry; exact Tape2 At. N=6644. | CatBoost, FeatureSpec3, 2026 rows |
| 7i | **BRAIN3-FOUNDATION-1** ✅ | Isolated learner package; outer-fold join; width-generic portable. | Archive CatBoost, Python fitter, inner tails |
| 7j | **BRAIN3-METALABEL-1** ✅ | Spec1 causal CatBoost OOF + prior logloss. | Quality curves, 2026, final model, CatBoost grid |
| 7k | **SETUP-QUALITY-CURVE-1** ✅ | Fold-local P(TP) coverage tables. TIMEOUT_FILTER_RANKING. | Strategy, 2026, second ignition, CandidateSpec |
| 7l | **SETUP-PROBABILITY-DECOMPOSITION-1** ✅ | a vs q on frozen OOF. a strong, q FLAT. | Features, CatBoost, TV-div ignition |
| 7m | **TP-STOP-INFORMATION-FORK-1** ✅ | Locked binary probe. FACT_GAP_SUPPORTED. | Feature design, CatBoost grid, 2026 |
| 8 | **FINALIZATION-C** | Only if ELIGIBLE (this path is closed until a new eligible hypothesis). | Premature global recipe or final fit |
| 9 | Holdout / live | Sealed holdout after finalization. Live host later. | Holdout because CatBoost exists |

Do not present V2 success as an ablation vs logistic-v1 unless a separate predeclared experiment exists.

### FEATURE-TAPE-2 design freeze (implement in that chapter)

**Split (one chapter, three objects):** FeatureSpec2 = meaning; FeatureRuntime2 = causal state; feature-tape-v2 = durable provenance.

**API firewall:** `DumpFeatureTape2(spec FeatureSpec2, src15, src1h, src4h)`. Never `(plan, RSXSettings, []Kline)`. Runtime constructed from bound AnalysisRecipe (RSX14 / signal **14** / hlc3 / TV90 / analysis:v2). No `ResearchRSXSettings`, `FeatureHistoryBars`, `BindFeatureEvaluator`, `validateTape1ASchema`, `feature-tape-v1`.

**Packages:** `forecast/` identity + tape-v2 IO + `FeatureVector2 [64]float64`; `indicators/` + existing RSTV/ATR owners (wrap, do not reimplement); `market/` FeatureRuntime2 + dump host (sources, continuity, CloseTime merge). `forecast` does not import `market`. No Go `research/featuretape2` package. Python `research/` does not compute the 64 values.

**Runtime:** created once; `Update4h` / `Update1h` / `Update15m` (or equivalent); no DB inside runtime; no labels. Thin NativeRSXContext ×3. Primary adds pivots, 50-cross, ATR, naive H=72 price windows, four O(1) pattern automata. HTF exposes exactly 11. Not a mega-engine for every future FeatureSpec — reusable **primitives**, versioned **Runtime2** assembly. FeatureSpec3 may be Runtime3.

**Scheduler (invariant):** at canonical `CloseTime` T (`data.BarCloseTimeMs`, not spoken “11:00”): apply 4h@T, then 1h@T, then 15m@T, then emit. Host owns merge; runtime fail-closed `latestHTF.CloseTime <= primary.CloseTime`.

**HTF cache:** hold-last-state between native closes is legal. Replacing cache with a newer closed NotReady row ⇒ primary NotReady. Skipping a newer closed row / using previous Ready when the latest is NotReady or missing ⇒ illegal (gap abort if expected bar absent).

**HistoryDemand:** only warmup authority. Finite 90 = windows/ages/TV lookback, **not** IIR start. IIR from `ResearchSourceStartMs(MarketKey)` per TF. Native 15m / 1h / 4h; never 15m aggregation.

**Provenance:** SourceRangeDigest = actually consumed prefix: 15m start→last primary At; 1h/4h start→latest HTF row with CloseTime ≤ last primary CloseTime. Future SQLite rows after T do not enter the digest. Stable source cut (snapshot or hash-before/after). Do not change WAL/MCP.

**Rows:** one row per primary closed 15m bar. Ready ⇒ Values `[64]` finite, no NaN repair. NotReady ⇒ reason only (`PRIMARY_WARMUP` / `HTF_1H_WARMUP` / `HTF_4H_WARMUP` / `PRICE_NOT_READY`); no fake zero vector. Unexpected gap ⇒ abort `SOURCE_GAP`. Typed blocks encode to Spec-2 order (20+6+16+11+11); offset must equal 64. No FeatureID string switch on the hot path.

**Determinism:** double generate ⇒ identical ContentDigest and `Float64bits`. Single-thread per tape; parallelize across symbols later.

**Snapshot/Restore:** do **not** reopen frozen `RSTVState`. Tape-2-local state may be trivially copyable for fork tests. No snapshot framework.

**Live:** design `UpdateClosed` so a later host can share math. Do **not** build live subscriptions, forming bars, or recovery in Tape-2. Production binary must not import tape writers / trainers.

### V1 quarantine (later, not Tape-2)

**Owner: LEGACY-V1-QUARANTINE-1** — only if the import graph still creates real friction after the CatBoost live path exists.

KEEP frozen evidence (tapes, OOF, logistic, Decision-Research-1). Do not modernize V1. Do not add `FeatureEngine` V1/V2 interface or `if plan.Version` on the production path. Optional later: rename legacy cmds, docs HISTORICAL / NOT PRODUCTION, package move only if linker/startup still reach V1.

### Parked (not Brain V2 now)

VOLUME-INGEST-1 is **open CASE C** (see parked RSX-audit table above), not a Brain-V2 item. LightGBM challenger; learned pattern mining; V1 vs V2 comparison study; feature-importance theater; generic multi-brain / feature plugin / snapshot frameworks.

**Later optimization — do not build in DATASET-C / VALIDATION-PLAN-C / OOF-MATRIX-C / CATBOOST-BRAIN-1.** Two real consumers first; extract the stable abstraction second.

| ID | What | Trigger | Not now |
|----|------|---------|---------|
| **CANDIDATE-UNIVERSE-1** | LabelSet identity today binds Tape2 `PlanDigest` + `ContentDigest` + `At[]`. That is strict and correct for Brain V2. FeatureSpec3 (same 15m candidates / 15m+1m truth / Target C, different HTF or columns) would force a new LabelSet file even if first-passage math is identical. Eventual shape: candidate-universe digest + TargetSpec → LabelSet; FeatureTape identity stays on Dataset/OOF for `X`. | Second sensory tape or FeatureSpec3 that actually shares the primary candidate population | `CandidateUniverse-v1` type, public FeatureTape interface, LabelSet-v3 just to drop ContentDigest |
| **MODEL-SOCKET-1** | Durable model-facing socket is OOF-MATRIX (`At`, `X[N]`, `Outcome`, fold ranges in the header). CatBoost / LightGBM / NN each own a trainer. | Second real model family consuming the same matrix | Go `Brain` interface, trainer plugin bus, Model registry |
| **MODEL-IDENTITY-LAYERS-1** | CATBOOST-BRAIN-1 mixed hypothesis + execution + vendor `get_all_params` into one `CatBoostSpec1`. Frozen `cecc5a3` stays. Next family binds ModelSpec + ExecutionProfile + RunWitness separately. | Second model family, second trainer environment, or UI model editor | Splitting CatBoostSpec1 now; UI showing 47 CatBoost internals; double full train as everyday automation |
| **RESEARCH-AUTOMATION-1** | MATCH / GENERATE / REFUSE over frozen identities (FeatureSpec → Tape → Target → LabelSet → Dataset → ValPlan → OOF → ModelSpec → Model → decision). UI later **selects** those specs; it does not own H / U/L / formulas. | After RESEARCH-WINDOW-1 / next hypothesis | Orchestrator that reruns the whole stack; UI that duplicates Target/Feature math |
| **RESEARCH-WINDOW-1** | `ResearchWindow` = candidate `[StartAt, EndAt)`. Does not reset IIR/source. Scout ≠ qualification (never ELIGIBLE). Reuse parent X/y when FeatureSpec+Target unchanged. New FeatureSpec: replay from source start, emit in window. One scout run; one full qualification run; second full run only if ELIGIBLE; MATCH = 0. Planner never uses outcomes. Contiguous market-clock only. See **RESEARCH-SCALE-1**. | Before next hypothesis sweep (FeatureSpec3 / CatBoostSpec2 / second coin), after DECISION-RESEARCH-C | PreviewMode digest lie; IIR restart at window start; random row subsample; SplitStrategy; changing CatBoostSpec1 in place; always double-train |

### Owner: FEATURE-TAPE-2 ✅

Implemented: FeatureRuntime2 + feature-tape-v2; DumpFeatureTape2(spec, 15m, 1h, 4h); HistoryDemand/IIR from ResearchSourceStartMs; consumed-range SourceRangeDigest; equal-CloseTime HTF-before-primary; no FeatureEvaluator. Frozen `61d5ca0`.

### Owner: LABEL-SET-C ✅

Native `GenerateLabelSetFromTape2` / `DumpLabelSetFromTape2`. Canonical core `buildLabelsFromCandidates`. Format `label-set-v2`. New Target-C slot. No new label math. Frozen `ce3e542`.

### Owner: RESEARCH-DATASET-C ✅ / VALIDATION-PLAN-C ✅

Native Tape2 dataset door + shared partition core; V1 `BuildResearchDataset` stays a legacy door. In-memory join only. `ResearchRow2` keeps `FeatureVector2 [64]`. Exclusive partition: FeatureNotReady first. `ResearchValidationPlanC` + `CompileValidationPlan` on trainable `At[]`. Market-time H=72. Frozen `151e530`.

### Owner: OOF-MATRIX-C ✅

Native Tape2 door `GenerateOOFMatrixFromTape2`. Shared generic assembler/writer. Format `oof-matrix-v1`. Development-only X/y/fold socket — not OOF logits. Holdout/seam absent. Frozen `307b5e8`.

### Owner: CATBOOST-BRAIN-1 ✅

No Kline/RSX/TV/ATR/HTF/pattern/DB on the trainer path. Python fits only. Go owns portable-catboost-v1 and official OOF logits. Frozen `cecc5a3`.

### Owner: DECISION-RESEARCH-C ✅

Causal fold-local projection + frozen DecisionContract on CatBoost OOF logits. NOT_ELIGIBLE. No global recipe/evidence. Frozen `018309b`. Do not start FINALIZATION-C.

### Owner: FORECAST-RUNTIME / live brain host

Later: same FeatureRuntime2 + portable-catboost + existing β/rank + DecisionContract. Reconstruction of live IIR vs research genesis still undecided (do not claim 1024-bar live replay equals 2019→2026). Chart TargetBarrier remains a separate owner.

### Owner: future FeatureSpec3+

New certified fact / TF / named pattern ⇒ new FeatureSpec version + native demand. Same tape primitives / later same CatBoost host / same decision architecture. No indicator-specific decision knobs.

---

## NEXT (priority)

| # | Debt | Status | Notes |
|---|------|--------|-------|
| **76** | **ScoreNodes → Forecast engine** | 🟡 **Brain 3** | **FORK-1 done (FACT_GAP_SUPPORTED).** Next TP-STOP-FACT-GAP-1. Do not reopen geometry. |
| **93** | **DAG-DEMAND-1** — unused TF analytical CPU (RSX/facts/ZZ) | ✅ frozen `0837c77` | ChartOnly unused 1s–45s: 0 Jurik/ZZ/TV/Fractal/ZZ-col Updates. |
| **94** | **MICRO-IDLE-1** — unused 5s–45s reducer/forming fanout | ✅ closed | Measured ~6µs/1s parent for five unused children. Not worth implementing. |
| **67** | **Closed-bar Boundary + Viewport Tip** | ✅ | ADR-009 Cap + ADR-010 viewport forming tip (TV Model 2). Engine identity proven. F5 handoff = OVERWRITE same open |
| **84** | **RSX settings SSOT (B0)** | ✅ | ADR-012: engine owns config, default hlc3, autosave `rsx_settings.json`, dumb menu POST pipe |
| **85** | **ChangeImpact + Viewport (B1)** | ✅ | ADR-013/014: classify impact before Set*; soft indicator paint; debounce/Abort/generation |
| **86** | **Projection continuity (ADR-015)** | ✅ **B2.1+B2.2** | Soft `applyProjection`; projector APPEND + **OVERWRITE** same-open tip. ADR-015 probe skips heal/new-bar |
| **87** | **Replay Lifecycle Ownership (ADR-016)** | ✅ | Frame `replayStreamingLocked`: closed→forming; never commit forming tip. History Cap stays closed-only |
| **88** | **Timeline Publishability (ADR-017)** | ✅ **B3.0** | Exact closed-gap fill before pending flush; publishable only if Frame contiguous. Buffering UX separate |
| **89** | **TimelineRecovery UX (ADR-018 + TIMELINE-RECOVERY-STATE-1)** | ✅ frozen | Current `timeline_state`; reconnect ≠ HEALING; recovery ends in `replaceMonolith`. Live-certified 16:26 +08. |
| **90** | **PaneLayout / Ind (ADR-019)** | 🟡 **P5** | P1–P5 layout done. Optional later: `setHostActive` |
| **91** | **Scale / time axis / Ruler (ADR-020)** | ✅ | Scale + bottom axis + Ruler (ADR-025) + **HH:mm datetime chrome**. Fib/drawings = future product, not blocking |
| **68** | Osc fixed scale bounds (RSX/Wozduh TV-like `[-5,105]`) | ✅ | ADR-022: per-component `scaleContribution` → `autoscaleInfoProvider` |
| **69** | **MemoryBudget / WindowPolicy** | 🟡 **S1–S5 PASS; S6 FAIL (constitution frozen)** | Lifetime+Capacity constitution frozen. Fix: commit-paired ≠ TARGET wall. Cap numbers deferred. |
| **69C** | Focal-time prune (drop side farthest from viewport center) | ✅ | `pruneDirectionFromFocal` + boot passes `ViewportManager.capture` into `prependMonolith` |
| **69D** | Full sliding viewport window + paint alignment | 🟡 partial | Track A + Track B Lifetime Steps 1–3 done. Lifetime category model complete. |
| **80** | `ViewportManager.restore` 0×0 width risk (`setVisibleLogicalRange`) | ✅ | D2: layout deferral via `whenHostHasLayout` → TimeCamera.propose (no raw LWC); live restore retired |
| **81** | **Timeline Publish Gate** (reconnect heal) | ✅ | Phases A–D + P0: WS hooks, Runtime gate, forced REST@1bar, FE await `timeline_publishable`. P1/P2 (status poll / GetWindow degraded) deferred |
| **82** | **Calendar bar boundary** (`1w`/`1M` time model) | ✅ **A1+A2** | ADR-011 Cap/align/CloseTime. A2: catch-up/gap/reconcile via `NextBarOpen`/`BarStepsBetween`; `intervalSkipsKlineGapFill` removed. FE snap deferred unless runtime proves need |

---

## SQLITE-1 — WAL reader lifetime (audit only, Aug 2026) ✅

Log: `[WAL] checkpoint blocked by readers (frames=N checkpointed=N) — will retry next tick`.

**Mechanism:** `PersistenceQueue` calls `PRAGMA wal_checkpoint(TRUNCATE)` every **5 minutes**. `busy≠0` means another SQLite connection still has a snapshot (in-process pool or another process). Passive `wal_autocheckpoint=1000` is starved the same way. **Do not hide the log. Do not tune WAL pragmas in SQLITE-2 until the readers are classified in a live run.**

**In-process readers (request-scoped, `defer rows.Close()` — no held `*sql.Rows` / `Begin` on the read path):**

| Path | When | Duration |
|------|------|----------|
| `GetWindow` → `LoadContinuousContractBeforeEnd` → `LoadKlinesBeforeEnd` | `/api/history` LEFT/prefetch/TF hydrate | Query + scan (~chunk size) |
| `sqliteHasBarsBefore` / `liveHistoryHasMore` → `QueryKlineCacheBounds` | After every GetWindow | `COUNT(*)` then `MIN/MAX` per futures+spot — **table scan class**, two round-trips |
| `LoadRAMHistoryFromDB` → `LoadContinuousContractFromDB` (`limit=0` window) | Parallel Frame **boot** only | Large range scan; many TFs at once (`SetMaxOpenConns` = CPU 4–16) |
| Catch-up / gap heal | Every **5 min** (same cadence as checkpoint) | Short `QueryRow` / `ListArchiveGaps`; REST does **not** hold SQLite |
| `SaveKlines` write tx | Persist worker | Same goroutine as checkpoint, but HTTP `NoteGapsFromOpenTimes` can write from GetWindow |

**Not a lifetime leak in Go:** no stored iterators; comments blaming “long-lived catch-up readers” are stale — catch-up does not keep `Rows` open across REST.

**Out-of-process (likely persistent pin):** `.cursor/mcp.json` `sqlite-history` → `mcp-server-sqlite --db-path …/history.db`. Second process on the **same file** for the whole Cursor session. Python sqlite often leaves a deferred read txn open after SELECT. That alone can make **every** 5-minute TRUNCATE log `busy`. Repair tools (`cmd/repair_*`, `history_sync`) same class if run while the bot is up.

**Verdict:** log cadence matching chart use = overlapping GetWindow (expected). Log every ~5 min while idle in Cursor = MCP (or idle pool is innocent; MCP is not). SQLITE-2 removed autostart MCP (see below). Do not hide the WAL log; do not retune pragmas unless GetWindow-only busy remains after MCP-off.

---

## SQLITE-2 — stop autostart MCP on `history.db` (Aug 2026) ✅

**Fix:** empty `.cursor/mcp.json` (`mcpServers: {}`). Recipe lives in `.cursor/mcp.json.example`. Agents: `.cursor/rules/mcp-on-request.mdc`.

Enable `sqlite-history` only when the user asks, or when a WAL/archive diagnosis cannot proceed without it — then remove it again. GitHub MCP is the same (not autostart). No `PRAGMA` / `busy_timeout` change.

At SQLITE-2 apply time, `lsof` showed only the bot `main` on `history.db`; no `mcp-server-sqlite` process.

---

## SQLITE-2b — idle pool pins WAL TRUNCATE (Aug 2026) ✅

Live proof after MCP-off: `[WAL] checkpoint blocked` still every **5 minutes** (`20:11:29` then `20:16:29`, frames=checkpointed). That is the ticker, not overlapping GetWindow.

**Cause:** `SetMaxOpenConns(CPU)` + Go default `MaxIdleConns=2`. Idle sqlite handles stay open after parallel Frame boot. `wal_checkpoint(TRUNCATE)` cannot restart WAL while any other connection exists — so every tick logged busy even with no history GET.

**Fix:** `SetMaxOpenConns(1)` + `SetMaxIdleConns(1)`. Boot SELECTs serialize. Busy log kept; if it still fires, include `open/in_use/idle` (in-flight GetWindow or a second process). No pragma change. Test: `TestCheckpointWAL_TruncateAfterParallelReads`.

---

## TF-1 — LIVE TF switch (Aug 2026) ✅ phase 1–2

**Wanted:** Same bar count, same forming-bar screen X, same spacing. Not time-span. Not Mode B.

**Phase 1:** LIVE `proposeAfterData` keeps bars/spacing/pad; width = `clampVisibleLogicalWidth` / `MAX_VISIBLE_BARS`. Capture `from < 0` not poison. No FreshLive on valid LIVE layout-defer.

**Phase 2:** Deleted dead `clampRightPadding` (no production caller after phase 1). HISTORY still uses `sanitizeVisibleBars` (50–400) + healthy 150 at `cameraIntentForTfSwitch`.

---

## Data / exchange sockets

| # | Debt | Status | Notes |
|---|------|--------|-------|
| **44** | Order Flow / TickBarBuilder / `@aggTrade` | ⏸ | Amputated until settings UI + consumer; seam documented in Ingress |
| **8** | Falcon-era Qdrant / `vector_db` | ✅ | **QDRANT-REMOVE-1:** deleted; was never wired in `main`. Analogue retrieval is **ANALOGUE-MEMORY-RESEARCH-1** (parked), not a veto in front of execution. |
| **64** | Navigators full `ReplayDAGKlines` each request (CPU) | 🟢 | N3.1: ordinary REST pack-only (no ExtractDAG). Oscillator **live** still not on Hist. Bootstrap may ReplayDAG only if osc streams are later enabled. |

---

## Trading stack (paused — ChartOnly)

| # | Debt | Status | Notes |
|---|------|--------|-------|
| **35** | DAG → TradeManager wiring | ⏸ | Re-enable only with `ENGINE_MODE=live` + new strategies |
| **36** | TradeIntent wire contract | ⏸ | Type does not exist. `ScoreDecision` was deleted SCORE-WIRE-1. Do not rename `DirectionalIntent` → TradeIntent. |
| **37** | Execution gate `isClosed` only | ⏸ | TickLiveCh frozen in ChartOnly |
| **38** | Risk/settings SSOT parity | ⏸ | `execution.RiskManager` deleted SOCKET-CLEAN-1; revisit with first real ExecutionPolicy consumer |

---

## Frontend / UX polish

| # | Debt | Status | Notes |
|---|------|--------|-------|
| **79** | Self-heal `loadDashboard` resets camera to fresh | 🟢 | Wire `viewportAnchor` on gap-heal/reconnect |
| **49** | Active Driver / slave scroll (Shot 6B) | ✅ **ADR-021 P0–P3** | TimeCamera + Crosshair + **InteractionController** (ADR-024); ChartAdapter = LWC adapter only |
| **35** (charts) | Phase 8B annotations UI on prepend | 🔜 | `applyUniversalAnnotations` |
| **29** | Backtest history bypasses Projection | ✅ closed | Falcon-era backtester amputated; SLICE-1 GREEN / FROZEN. |
| **82** | `prependMonolith` times not normalized via `chartTime` | 🟢 | Latent; server sends seconds |
| **92** | **DAG-DEMAND-1** (was “backend skip unused plots”) | ✅ | Implemented with #93. |

---

## Explicitly dead (do not revive)

| Item | Reason |
|------|--------|
| Name / type `Analyst`, `ChiefAnalyst`, `MasterGeneral`, `Marker` (type), `Layer2` | Phase G vocabulary — see Glossary |
| Legacy ScoreEngine / matrix / thresholds / risk_settings APIs | Phase F purge |
| `strategy/` active code | Beacon `doc.go` only |
| Micro-candles / synthesized time bars in ledger | Phase D purge; TickBarBuilder is the future socket |
| Second merge implementation outside Ingress | Debt #19 closed in Core 5.0 Phase A |

---

## Ops

- `cmd/repair_volumes` — volume healer; run only with bot **stopped**.
