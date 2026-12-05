# Navigator Visual Recovery Audit

**Status:** read-only audit. No implementation. N3.1 remains frozen `df752c4`. N3.2 unauthorized.

**Baseline:** branch `2026-07-06-puvo`, HEAD / origin `f140965`. Inspected 2026-12-04.

**Evidence classes:** **Verified** = current tree. **Historical** = git (chiefly `0a732ce` `web/adapter.legacy.js`, deleted `64cc188`). **Recommendation** = this document.

TradingView screenshots (chart overlay, Inputs, Style, Visibility) are the visual reference. They are not a requirement to clone every TV control.

---

## Central question

**Can we recover and extend the original Navigator visual implementation, or do we need a new visual layer?**

**Answer (proven):** recover and extend. Do not rewrite the primitive, mapper, or settings popup.

What exists today is a **disconnected but still-correct visual stack**:

1. Backend N3.1 packs `NavigatorResultDTO` (ms times, layers, styles, colors).
2. Boot already hydrates `liveNavigatorResult` and the compositor already calls `ChartAdapter.setNavigatorOverlay`.
3. `TrendlinePrimitive` (`web/trendline_plugin.js`) still draws solid/dashed/dotted segments and background zones, including off-screen endpoint interpolation.
4. `web/mappers.js` still converts DTO ms → LWC seconds.
5. `NavigatorController` + three DOM popups (`#popup-price|rsx|wozduh`) still implement Inputs-like settings and localStorage.

The **missing live path** is one deleted adapter function: `applyNavigatorOverlays` / `ChartAdapter.setNavigatorOverlay`. Boot shims it to `noop` (`web/boot.js` `installChartAdapterShims`). Renaissance `chart-core.js` never reimplemented it. Overlay paint is therefore structurally present and **functionally dead**.

A new renderer is not justified. A **small LWC-v5 attach + overlay apply** in ChartAdapter, plus menu wiring, is.

---

## 1. Existing visual components (verified)

| Component | Path | Role today |
|-----------|------|------------|
| Pack GET / viewport bounds | `web/boot.js` `packLiveNavigatorsForViewport`, `navigatorViewportProjectionParams`; `web/api.js` `fetchLiveState` | **Active.** Sends `navigators=1` + `fromMs`/`toMs`. Assigns `liveNavigatorResult`. |
| Demand | `boot.js` `syncWorkspaceNavigatorDemand` | **Active.** Primary + extra-chart TFs. |
| Compositor hook | `web/chart-compositor.js` `_flushFull` / `_flushPrepend` | **Active call, dead sink.** Calls `ChartAdapter.setNavigatorOverlay` when `_getNavigatorResult()` is truthy. Extra slots construct compositor **without** `getNavigatorResult`. |
| Overlay shim | `boot.js` `setNavigatorOverlay: noop` | **Blocks paint.** |
| Primitive | `web/trendline_plugin.js` `TrendlinePrimitive` | **Loaded** (`index.html` `trendline_plugin.js?v=3.1.0`). **Not attached** to any live series. Draws lines + zones; **no wick/HH markers**. |
| DTO map | `web/mappers.js` `mapNavigatorLinesForChart`, `mapNavigatorBackgroundZones`, `navigatorBarColorMap`, `navigatorMsToChartSec` | **Loaded.** Tests in `web/navigator_timestamp_test.js`. Mapper **also clips `time1` to first loaded candle** — that is the old left-side island clip. N3.1 pack already intersection-clips; this mapper clip must not be reused as-is. |
| Settings UI | `web/ui/navigator-controller.js`; popups in `web/index.html` | **Partially live.** `NavigatorController.init()` binds Ok/MTF checkboxes. **`initLegends()` is never called.** Boot does not call `onSettingsChanged` / `API.postNavigatorSettings`. |
| Persistence (browser) | `web/config.js` `LS_NAV_SETTINGS_LIVE_PREFIX`, `defaultNavigatorPaneSettings` | **Writes on Ok.** Server does not read localStorage. |
| Persistence (server) | `POST /api/settings/navigators` `handleNavigatorSettings` | **Implemented.** `API.postNavigatorSettings` exists. **No live caller.** Default panes = Price only (`market/navigator_defaults.go`). |
| Pane chrome | `web/ui/legend-renderer.js`; `index.html` `.chart-legend[data-pane]` | Oscillator legends = title + eye + **indicator** gear (RSX/Wozduh menus). Price legend is empty. No TLine control next to Indicators. |
| User drawings | `web/ui/drawing-controller.js` Trendline tool | **Unrelated.** Comment: “Not TrendlinePrimitive (navigator research).” Do not reuse. |
| LWC attach pattern | `chart-core.js` `attachResearchPrimitive`; `wozduh-crossovers.js` / `rsx-scale-lines.js` `series.attachPrimitive` | **Verified pattern** for v5 primitives on the live series. Navigator should follow this, not recreate LWC. |
| Extra charts | `web/ui/workspace.js` `mountRuntime` | Extra compositor has **no** navigator result. Extra TFs **do** demand engines (N3.1 freeze limit: overlay outstanding). |

Git status before audit: parked Star / drawing-sync / Step 2 / MCP dirty files present. This audit did not touch them.

---

## 2. Historical implementations (git)

| Artifact | Commit | Fate |
|----------|--------|------|
| `web/adapter.legacy.js` `setNavigatorOverlay` → `applyNavigatorOverlays` → `applyNavigatorPaneOverlay` | Last live at `0a732ce` | **Deleted** `64cc188` (“remove inactive legacy frontend files”). Not ported into `chart-core.js`. |
| Plugin attach at chart create | same file ~L941–958 | `new TrendlinePrimitive()` then `candleSeries.attachPrimitive` / `rsxSeries.attachPrimitive` / Wozduh host series. Live pane (`isLivePane`) **skipped** RSX/Wozduh navigator plugins historically. |
| MTF overlay series | `ensureMtfNavigatorLayer` | Hidden line series + extra primitive per HTF period. Tied to N2 HTF pack / `periods[]`. N3.1 Price live is chart-TF; HTF pack-on-live is still open. Do not revive MTF layers in the first visual chapter. |
| `web/app.legacy.js` live overlay call | `0a732ce` | Deleted with adapter. Compositor now owns that call. |
| `NavigatorController` Phase 19.5 | still in tree (`afabbc4` era) | **Present.** Legends + popups designed for pre-Renaissance multi-chart handles (`ChartAdapter.getChartHandle`). Handle shim in boot is incomplete (no plugins). |
| Pine | `pine/luxalgo_trendline_breakout_navigator.pine` | Reference for engine, not FE. |

**Recoverable with adaptation:** `applyNavigatorOverlays` / `applyNavigatorPaneOverlay` (drop backtest/`_btNav*` and MTF extra series for v1). **Obsolete:** multi-chart `charts.price|rsx|wozduh` attach; live vs backtest dual stores; `mapNavigatorLinesForChart` min-candle clip.

---

## 3. Price Navigator visual status

**Data path (verified):**

`GET /api/state?navigators=1&fromMs&toMs` → `PackLiveNavigators` → `MarketState.Navigators["price"]` (`lines`, `markers`, `barColors`, `backgroundZones`) → boot `liveNavigatorResult` → compositor `_getNavigatorResult()` → **`setNavigatorOverlay` noop**.

DTO (`market/trendline_navigator.go`): `Time1`/`Time2` Unix **ms**; `style` `solid|dashed|dotted`; `color`; `layer`; `isActive`; markers `HH`/`LL`/`WickBreak` with engine colors `#089981` / `#f23645` / `#085def` / `#ff5d00`.

**Can the existing overlay paint N3.1 DTO?** Yes, after:

1. Implementing `ChartAdapter.setNavigatorOverlay` (port of `applyNavigatorOverlays`, LWC v5 attach).
2. Mapping ms → sec via `navigatorMsToChartSec` **without** clipping to `candles[0]`.
3. Attaching `TrendlinePrimitive` to the **native price series** (`ChartAdapter.getPriceSeries` / `attachPrimitive`), not a deleted per-pane chart.
4. Painting markers via `createSeriesMarkers` (`chart-core.js` already has `seriesMarkerSink` because LWC 5 removed `setMarkers`).

**Layers:** backend merges Long/Medium/Short into one DTO with `style`/`layer`. Primitive draws all lines in one list. Independent visibility = client filter (`filterNavigatorLinesByTerm` already maps useLong→solid, useMedium→dashed, useShort→dotted). That is presentation, not a second engine.

**Timestamps:** canonical ms retained in owner; pack may rewrite DTO copies at `fromMs`. Mapper converts to LWC sec. Primitive interpolates in time/price space when endpoints leave the visible range (`resolveCompletedSegment` / `resolveActiveLineEndpoints`). That is the correct place to handle “line starts before viewport,” **not** dropping the line in the mapper.

**Mismatch:** `mapNavigatorLinesForChart` currently forces `time1 = minTime` of the **loaded candle array**. Compositor `snapshotToStoreData` candles are the painted store window, not the engine. Reusing that clip **recreates the left-side bug** even with N3.1 pack intersection.

**Styles:** primitive supports solid/dashed/dotted and per-line color. Engine sets colors; **no color pickers in UI**.

**Price menu:** popup `#popup-price` exists (Periods MTF, target Price/RSX/Wozduh, Trend Type, Long/Medium/Short lengths, Term, HH/LL, Momentum, Time Hold, Bar/Background color). **No Style tab, no Visibility tab, no color inputs.** Gear to open it is `NavigatorController.renderChartLegends` → TLine ⚙️, which is **not mounted**. Intended placement (near price Indicators) requires a small chrome addition, not a new settings system.

**Settings vs N3.1:** Ok saves localStorage only. Live calc uses server `d.liveNavigators`. Until `postNavigatorSettings` + demand resync is wired, toggling Long in the popup **cannot** change engines.

---

## 4. RSX / Wozduh menu status

**Do not mix with Price.** Price popup `targetRSX` / `targetWozduh` is a **legacy enablement leak**. N3.1 Price-first + DAG-DEMAND law: those checkboxes must not turn on oscillator Navigator demand.

**Pane identity (verified):** `data-pane-host="wozduh"|"rsx"` wraps; legends `data-pane`; LayoutController / LegendRenderer; DDR indicator menus `.indicator-settings-menu` inside those wraps.

**Navigator popups `#popup-rsx` and `#popup-wozduh` already exist** (same Inputs body, no target checkboxes). `getNavigatorSettingsFromUI` maps pane → `NAVIGATOR_SOURCE_MAP` (`Price`/`RSX`/`Wozduh`) and **gates osc enabled off Price popup flags**. That coupling is the defect to remove later, not a reason to delete the popups.

**Oscillator Navigator overlay:** historical live path **did not attach** RSX/Wozduh plugins (`!isLivePane`). So osc overlay was never a completed live product. Primitive can attach to the pane’s host series the same way `rsx-scale-lines.js` does.

**This audit must not enable RSX/Wozduh live calculation.** Menu chrome can be reserved; POST must not set `enabled: true` on osc panes until DAG-DEMAND exists.

Extra-chart: same pane hosts in slot DOM (`workspace.js`); still no per-slot navigator result.

---

## 5. TradingView feature comparison

Do not treat a control as supported unless the path setting → calc **or** setting → renderer is closed.

| TradingView feature | Existing implementation | Backend support | Missing work |
|---------------------|-------------------------|-----------------|--------------|
| Long / Medium / Short enable + swing lengths | Popup + localStorage + `navigatorSettingsToAPI` | **Yes** `UseLong/Medium/Short`, `LongLen`… N3.1 `NavigatorPriceSpecs` | Wire POST + demand; do not use Price popup to enable RSX/Wozduh |
| Trendline colors | Engine DTO `color`; primitive uses `line.color` | **Hardcoded** bull/bear (`navigatorColorBull/Bear`) | No Style color UI; future if product wants TV-like pickers |
| Wick dot colors | Engine wick markers; `buildNavigatorMarkers` WickBreak | **Hardcoded** blue/orange | Marker apply not hooked; no color UI |
| Solid / dashed lines | DTO `style`; primitive dash | **Yes** Long solid / Medium dashed / Short dotted | None for default Lux mapping; custom per-plot style = future |
| HH/LL selection | Popup `hhll`; `filterNavigatorMarkersByHHLL` | Markers always computed; **no hhll field on `NavigatorUISettings`** | Presentation-only filter. Default `None` hides all HH/LL. Wire after overlay lives |
| Term | Popup `term` | **Yes** Term layer drives bar/background | POST wiring |
| Bar color | Checkbox; historical `applyNavigatorBarColors` | DTO `barColors` when enabled | Port bar-color apply onto v5 `priceSeries` without mutating store history |
| Background color | Checkbox; primitive zones | DTO `backgroundZones` | Overlay apply + `setBackgroundVisible` |
| Pane labels | LegendRenderer titles Woz/RSX; price empty | n/a | Price TLine / Indicators-adjacent control |
| Line visibility | `linesVisible` + primitive `setLinesVisible`; TLine eye unused | Geometry still packed | Mount TLine eye; filter by layer |
| Timeframe visibility (ticks…months min/max) | **Absent** | **Absent** | Future product; not N3.1 |
| Settings persistence | localStorage pane keys | Server map `liveNavigators` | Join FE Ok → POST |
| Per-source Price / RSX / Wozduh | Three popups + payload keys | Three sources in cache identity; **osc live disabled** | Isolate enable flags; delay osc POST |

---

## 6. Reuse versus rebuild

| Piece | Decision | Why |
|-------|----------|-----|
| Price renderer (`TrendlinePrimitive`) | **Reuse with adaptation** | Still matches DTO line/zone fields. Attach to v5 price series. |
| Line/marker primitives | **Reuse lines/zones; adapt markers** | Markers were series `setMarkers` in legacy; v5 needs `createSeriesMarkers` (`seriesMarkerSink`). |
| DTO mapping | **Reuse with adaptation** | Keep `navigatorMsToChartSec`. **Remove** `candles[0]` minTime clip. |
| Settings controller | **Reuse with adaptation** | Keep pane localStorage + `navigatorSettingsToAPI`. Add `onSettingsChanged` → POST. Stop osc enable-from-Price. |
| Inputs panel | **Reuse** | `#popup-*` already has TV Inputs-like fields. Drop/hide MTF `periods` + Russian sync group for first Price chapter (HTF pack-on-live open). |
| Style panel | **Build new (later)** | No color/line-style pickers. Engine defaults are enough for recovery. |
| Visibility panel (TV interval matrix) | **Do not build now** | No backend. TLine eye is enough. |
| Price-chart menu | **Reuse popup; new small chrome** | Restore TLine (or “Navigator”) next to price legend, separate from DDR Ind menu. `initLegends` for **price only**, or one button in `#price-wrap`. Do not let `renderChartLegends` overwrite RSX/Wozduh LegendRenderer. |
| RSX / Wozduh Navigator menus | **Reuse popups; new pane-local gear later** | Separate from indicator gear. Do not POST enabled osc. |
| Settings persistence | **Reuse both stores, connect them** | localStorage UX + server SSOT for engines. |
| `applyNavigatorOverlays` | **Recover from git + adapt** | Port into `chart-core.js` ChartAdapter. Drop backtest, drop MTF dummy series until HTF chapter. |
| `adapter.legacy.js` wholesale | **Do not restore file** | Renaissance ChartAdapter is SSOT. Copy the overlay functions only. |
| DrawingController Trendline | **Do not reuse** | User drawings. |
| Extra-chart overlay | **Build new (small)** | Demand exists; compositor option + pack `tf=` already on API. Same primitive. |

**Incompatibility if restored blindly:** (1) three LWC charts vs one chart / three native panes; (2) mapper island clip vs N3.1 pack intersection; (3) Price `targetRSX` enabling osc demand; (4) `setMarkers` vs v5 marker plugin; (5) `initLegends` stomping LegendRenderer.

---

## 7. Proposed visual architecture

```
                    ┌─ Price popup (#popup-price) ── localStorage price ──┐
Chart legend TLine ─┤                                                     │
                    └─ POST /api/settings/navigators ── liveNavigators ───┤
                                                                          ▼
N3.1 cache (Price streams) ── GET pack fromMs/toMs ── liveNavigatorResult
                                                                          │
ChartCompositor._flush* ── ChartAdapter.setNavigatorOverlay ──┬─ TrendlinePrimitive (price series)
                                                              ├─ seriesMarkerSink (HH/LL/wick)
                                                              └─ optional bar color on priceSeries

Later (backend osc live):
  RSX legend extra gear → #popup-rsx → same POST key "rsx" → pack pane "rsx" → primitive on RSX series
  Wozduh likewise. Shared primitive + mappers. Independent settings and DTO panes.
```

**Frontend only:** read canonical DTO, convert ms→sec, attach primitives, apply presentation filters, request pack on VIEW. **No browser Navigator math.**

**Extra slot:** same apply function with slot context + that slot’s pack (`tf` query already in `fetchState`).

---

## 8. Ordered implementation chapters

### V1 — Recover Price overlay (no menu redesign)

**Do:** Port `setNavigatorOverlay` into ChartAdapter; attach one `TrendlinePrimitive` to live price series; map lines **without** island clip; paint wick/HH markers via `seriesMarkerSink`; compositor path already calls it.

**Don’t:** MTF extra series, osc attach, extra-slot paint, Style panel, N3.2.

**Depends:** frozen N3.1 pack.

**Accept:** lines/markers visible on primary Price; pan/zoom interpolates; GET counters still calculation-free; mapper tests updated if clip removed.

### V2 — Price menu + settings wire

**Do:** Price-only TLine/Navigator control next to price legend; `init` calls `onSettingsChanged` → `postNavigatorSettings` + demand; hide/ignore `targetRSX`/`targetWozduh` and MTF periods for this chapter.

**Accept:** toggling UseLong/lengths changes packed geometry after POST; localStorage still caches UI.

### V3 — Historical clip, markers, pan/zoom (visual)

**Do:** Manual check against TV screenshots; prove lines that start before VIEW still show; no mapper island clip; pack `fromMs`/`toMs` still used.

**Accept:** operator visual (N3.1 recorded this as pending). No browser automation required.

### V4 — Shared apply helper, extra-chart overlay

**Do:** Slot compositor `getNavigatorResult`; pack per `ChartSlot.timeframe`; same primitive attach per slot price series.

**Accept:** extra 1h chart shows **that TF’s** Price Navigator, not primary’s DTO.

### V5 — RSX / Wozduh pane controls (blocked on backend)

**Do:** Extra gear beside each oscillator **label**, opening existing `#popup-rsx` / `#popup-wozduh`; enable flags **not** from Price. Attach primitives only when osc pack is non-empty.

**Depends:** DAG-DEMAND + N3 osc live (not N3.1, not this audit).

**Accept:** settings never cross sources; no osc Execute until backend chapter.

---

## 9. Unresolved questions and limitations

1. Product: keep hardcoded Lux colors or add Style pickers (requires engine/settings fields).
2. HH/LL default `None` hides markers even when DTO has them — confirm product default (`Only` vs `None`).
3. Bar coloring vs Jeweler “viewport must not mutate market series”: apply as overlay/options, not store writes (`applyNavigatorBarColors` historically upserted backtest store — **do not port that**).
4. Active-line “ray to viewport edge” is Lux/Pine behavior; TV screenshots show finite segments. Confirm whether `isActive` rays stay.
5. HTF `periods` / empty HTF pack: leave off until a dedicated HTF visual chapter.
6. Extra-chart overlay is an outstanding N3.1 presentation task, not a demand bug.
7. Primary left-side trendline is **not visually verified** (N3.1 freeze).
8. Future Cap/MarketKey venue identity does not affect this visual audit.
9. Parked WT (Star, drawing-sync, Step 2) must stay out of visual commits.

**N3.2** (heal) remains unauthorized and is not required to paint current canonical geometry.

---

## 10. Files and components

**Current (verified):**  
`web/trendline_plugin.js` (`TrendlinePrimitive`, `TrendlinePaneRenderer`)  
`web/mappers.js` (`mapNavigatorLinesForChart`, `navigatorMsToChartSec`)  
`web/ui/navigator-controller.js` (`openNavigatorPopup`, `buildNavigatorMarkers`, `filterNavigatorLinesByTerm`, `getNavigatorPayload`)  
`web/config.js` (`defaultNavigatorPaneSettings`, `NAVIGATOR_PANES`)  
`web/index.html` (`#popup-price|rsx|wozduh`, `.chart-legend`)  
`web/boot.js` (`liveNavigatorResult`, overlay **noop**, pack/demand)  
`web/api.js` (`fetchLiveState`, `postNavigatorSettings`, `syncNavigatorDemand`)  
`web/chart-compositor.js` (`_getNavigatorResult`, `setNavigatorOverlay` call)  
`web/chart-core.js` (`attachResearchPrimitive`, `seriesMarkerSink`, `getPriceSeries`)  
`web/ui/legend-renderer.js`  
`web/navigator_timestamp_test.js`  
`market/trendline_navigator.go` DTO  
`market/navigator_defaults.go`  
`server/webserver.go` `handleNavigatorSettings`, `buildNavigatorOnlyState`

**Historical:** `0a732ce:web/adapter.legacy.js` `applyNavigatorOverlays`, `applyNavigatorPaneOverlay`, plugin attach ~L941; deleted `64cc188`.

**Not Navigator:** `web/ui/drawing-controller.js` Trendline; `pine/luxalgo_trendline_breakout_navigator.pine` (engine reference).

---

## Corrections relative to a naive “build a new UI” brief

- Three Navigator popups and the Lux primitive are **not** gone; only the ChartAdapter apply/attach was deleted with `adapter.legacy.js`.
- `NavigatorController.init()` does **not** show the menu; `initLegends` is unused, so empty price legend is expected.
- Oscillator Navigator menus exist as DOM, but live overlay never attached plugins on the live chart historically.
- Price `targetRSX`/`targetWozduh` must not be treated as the N3.0.2 source model.
- Mapper min-candle clip is a **known incompatibility** with N3.1 pack intersection; recovering overlay without removing it would re-break left-side lines.
- Drawing toolbar Trendline is a different product.

---

**Stop.** No implementation, no N3.1/N3.2 changes, no commit.
