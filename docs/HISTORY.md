# History (Completed Phases)

**On demand.** Do not load this file at chat start.

**SSOT for:** what was done in the past.  
**Read only on request** (regression archaeology, "how did we fix X?").  
Do **not** load this file for routine feature work — use `ARCHITECTURE.md` + `OPEN_DEBTS.md`.

Full pre-Core-6.0 Russian chronicle lived in `MEMORY.md`; git history retains it. This file is the English condensed canon.

---

## STRATEGY-BUILDER-CONTRACTS-V1

- Operator accepted freeze as specification: Strategy Builder Contracts V1. Audit remains historical evidence. Lens research, Strategy Builder composition, Backtester execution, and Microscope inspection stay separate. Recursive All/Any retained; `Expr` identity/validation may change later. Lens empty-root pass-through preserved. Incomplete Entry cannot admit the universe. Named universes reuse Lens parents; name is not identity. Preview is Entry only. Exit composition allowed, execution inactive. No source change. Next named chapter: Microscope frozen-definition transport. Checkpoint SHA recorded after the freeze commit.

## LENS-DIV-FRACTAL-LOOKUP-1

- Operator accepted freeze: Lens Div Fractal A/B/C with one `FractalFacts` per certified series; shared `fractalPrep` six class/direction lists; confirmation index by binary search; per-Star newest `E ≤ T` upper bound; eligibility `0 ≤ T−E ≤ N`; newest-event wins with no older fallback; research cache identity (market, span First/Last/AsOf, timeframe, research RSX fingerprint). Live chart RSX settings are not the Lens cache key. **Cache limitation:** no kline content-version token; in-place SQLite repair under the same identity can reuse RAM until process restart. Tests: `go test ./forecast/starlens/ -count=1 -run FractalDiv` PASS; targeted server Lens cache tests PASS (`navigator_n3_1_pack_test.go` omitted; full `./server/` still blocked). Population 8000 Stars / 76 facts / Div C N=8: 3.93 ms; `BenchmarkFractalDivCLookup` ~3.66 ms/op (Apple M1). Manual: full population evaluates quickly. Checkpoint `b3eac96`.

## RSX-CHART-ABC-AND-SETTINGS-1

- Operator accepted freeze: live chart Fractal Div A/B/C markers and independent visibility; RSX numeric commit (zeros, debounce); visibility paint without WS; `applyProjection` preserves `windowMode`; POST `impact`; AnnotationOnly merges annotations only. **Not accepted:** Lens Div Fractal A/B/C (lookup cost). Checkpoint `e93107e`.

## LENS-EVENT-AGE-CONTRACT-1

- Operator accepted freeze: Lens event eligibility `0 ≤ T−E ≤ N` for Cross50, Fast, Medium, and Steps. Confirmation/exit bar eligible; N unchanged; window N+1. Shared `eventAgeEligible`. Tests: `go test ./forecast/starlens/ -count=1`, `node web/star_lens_panel_test.js`, `node web/star_inspection_conditions_test.js`. Checkpoint `cc412ab`.

## STAR-LENS-RSX-CROSS50-1

- Operator accepted freeze: `rsx_cross50` on ClosedRSXSource; LONG/SHORT 50-line crossing; N lifespan `1 ≤ T−E ≤ N`; latest matching crossing wins. No Search Window. Fast/Medium/Steps unchanged. Tests: `go test ./forecast/starlens/ -count=1`, `node web/star_lens_panel_test.js`, `node web/star_inspection_conditions_test.js`. Checkpoint `f5dc38a`.

## STAR-LENS-RSX-EXTREME-MEDIUM-SEMANTICS-AND-INPUT-FIX-1

- Operator accepted freeze: Fast and Medium Dwell is maximum duration (`1 ≤ actualDwell ≤ configuredDwell`); Fast still 1–3; Medium unrestricted positive integer; Steps Search `N+2` unchanged; numeric Search/N/Dwell commit without catalog rebuild. V1 exact-Dwell superseded. Tests: `go test ./forecast/starlens/ -count=1`, `node web/star_lens_panel_test.js`. Checkpoint `b31176a`.

## LENS-EVENT-CLAUSE-GROUP-PRESERVATION-FIX-1

- Operator accepted: custom ANY OF / ALL OF membership is preserved when Fast/Steps settings change. `leafKey` for those kinds is `kind` + `interval`, not full JSON. Tests: `node web/star_lens_panel_test.js`. Continuous grouped-leaf edits remain out of freeze. Checkpoint `7cd286f`.

## CHART-DEFAULT-VISIBLE-BARS-300-1

- Operator accepted freeze: default visible bars 150 → 300 (`HEALTHY_VISIBLE_BARS`). Fresh LIVE and invalid-seed fallback only. Saved VIEW and TF-switch preserve unchanged. Tests: `node web/time_camera_test.js`, `node web/viewport_history_tf_switch_test.js`, `node web/viewport_preserve_prepend_test.js`, `node web/chart_v5_ch2_test.js`, `node web/extra_slot_microscope_test.js`. Checkpoint `f5cdd7a`.

## STAR-MICROSCOPE-BACKTESTER-TRADE-NAVIGATION-AND-INSPECTION-POLISH-1

- Operator accepted freeze: Backtester-run Star walk; pin chip; Inspect sync on scoped Prev/Next; Clear restores Lens walk; Execution presentation (signed PnL, no Geometry/levels); two persistent Star/Execution folds; Indigo–Slate header tokens shared with Lens. Pack copies `starRef`. Tests: `node web/star_inspection_backtest_test.js`, `node web/star_research_nav_test.js`, `node web/star_inspection_conditions_test.js`, `node web/backtester_test.js`, `node web/star_lens_panel_test.js`, `go test ./server/backtest/ -count=1`. Follow-ons in the same freeze: visual hierarchy/PnL signs; Lens+Microscope color hierarchy. Checkpoint `c6bfa70`.

## BACKTESTER-V1-CHART-AND-JOURNAL-PRESENTATION-1

- Operator accepted freeze: Backtester presentation (adaptive dates, Drawdown `$`, journal PnL % and column drag, HOLD KPI, snake CLOSED span, Time result, chart selection/crosshair/legend without page jump). Packing `entryNotional` and HOLD. Tests: `node web/backtester_test.js`, `go test ./server/backtest/ -count=1`. Checkpoint `507f09e`.

## BACKTESTER-V1-CAPITAL-SIZING-AND-TIME-EXIT-IMPLEMENTATION-1

- Operator accepted freeze: capital allocation / risk-percent sizing, optional `holdBars` time exit, causal release at T+15m, compact Position/Capital strip. Legacy Pins keep `fixedQty`/`riskFraction`. `Project` unchanged. Tests: `go test ./starbacktest/ -count=1`, `go test ./server/backtest/ -count=1`, `node web/backtester_test.js`. Checkpoint `5ccef1d`.

## BACKTESTER-V1-PRICE-CHARTS-AND-RESPONSIVE-WORKSPACE-1

- Operator accepted freeze: existing charts stay visible; resizable Backtester; grouped KPI dash; one Inspect/Microscope pathway from Journal, curves, and chart markers. Checkpoint `72607d6`.

## BACKTESTER-V1-TOOLTIPS-AND-EQUITY-CURVES-LABEL-1

- Operator accepted freeze: Backtester contextual hover help (800 ms) and chart heading Equity Curves. Reuses `nav-tip-bubble`. No Go contract change. Tests: `node web/backtester_test.js`. Checkpoint `30057e2`.

## BACKTESTER-V1-INSPECTION-AND-PIN-LIFECYCLE-1

- Operator accepted freeze: Inspect GET, pin/unpin, session snapshot, GET `{runId}` Pack. Active run is client-side. Eight stored ledgers and four pins, fail-closed, no eviction. GET Pack JSON matches committed POST Pack (report, equity, trades, period, provenance); snapshot scalars omit series. Tests: `go test ./server/backtest/ -count=1`. No frontend. Checkpoint `87b9274`.

## BACKTESTER-V1-ADAPTER-IMPLEMENTATION-1

- Operator accepted freeze: first Backtester V1 adapter slice. `POST /api/research/backtests` evaluates Lens, filters `DecisionAt` on `[from, to)`, runs frozen `Run`, stamps analytics equity on a ledger copy, `Project`, commits session RAM (8, fail-closed). Defect audit passed: last-bar membership, dual-touch 1m `Minutes` window, no silent eviction. Tests: `go test ./server/backtest/ -count=1`. No Inspect GET, pins, or frontend. Checkpoint `7da247b`.

## BACKTESTER-V1-UI-FOUNDATION-SPEC

- Operator accepted freeze: Backtester workspace specification only (`docs/strategy-lab/BACKTESTER-V1-UI-FOUNDATION-SPEC.md`). Period filters membership; `Run` unchanged; empty membership is a valid empty report; post-period unresolved paths stay engine `open_incomplete`. No Go adapter or frontend in this freeze. Checkpoint `7a5e8f5`.

## BACKTESTER-V1-INSPECTION-1

- Operator accepted freeze: `starbacktest.Inspect` is a lookup-and-copy projection of one ledger trade (`closed` and `open_incomplete`). Spec `docs/strategy-lab/BACKTESTER-V1-INSPECTION-CONTRACT.md`. Tests: `go test ./starbacktest/ -count=1`. Engine `Run`, `Project`, and ledger schema unchanged. Same freeze lands execution + analytics contracts and the `starbacktest` package. Next named chapter is UI foundation spec, not Microscope. Checkpoint `2fe93a6`.

## STAR-MICROSCOPE-CONDITION-INSPECTION-POLISH-1

- Operator accepted freeze: Microscope All conditions are compact expandable rows (name + color; no verdict words; hide unavailable; clause-keyed fold memory). Explain payload unchanged. Tests: `node web/star_inspection_conditions_test.js`, `node web/star_inspection_grammar_test.js`, `node web/star_lens_panel_test.js`. Checkpoint `533a0a1`.

## STAR-LENS-RSX-EXTREME-STEPS-BREAK-V2

- Operator accepted freeze: Extreme Steps V2 break-depth membership, min bars to exit, optional exit-accel checkbox; V1 clauses without the new fields unchanged; Go teaching preview in the gear editor. Spec `docs/strategy-lab/STAR-LENS-RSX-EXTREME-STEPS-BREAK-V2.md`. Tests: `go test ./forecast/starlens/ -count=1`, `node web/star_lens_panel_test.js`. Frozen V1 spec untouched. Checkpoint `3df0513`.

## LENS-GROUP-SELECTION-OPERATOR-FIX-1

- Operator accepted freeze: selection-toolbar Group-as keeps an explicit ANY OF / ALL OF choice in `state.exprOp`. Empty boolean `data-expr-group-op` had been treated as missing. Focused test `node web/star_lens_panel_test.js`. Checkpoint `f9738c3`. The freeze commit also lands the previously uncommitted Lens expression, Fast/Steps, and grouping bundle.

## STAR-LENS-RSX-CRITICAL-ZONE-EXIT-V1

- Operator accepted freeze: Extreme Fast / Extreme Steps **specification** only (`docs/strategy-lab/STAR-LENS-RSX-CRITICAL-ZONE-EXIT-V1.md`). Two independent clause kinds; exact Fast dwell 1/2/3; Steps min-run path; covering-first `N` lifespan on the event TF. Not implemented. Not a strategy or backtester. Checkpoint `e65507b`.

## STRATEGY-LAB-STUDY-GEOMETRY-V1-D1-H4-DESC-1

- Operator accepted freeze: geometry.v1 runner + first Discovery result; HTF reuse (H1 rare, D1 2090 candles / 90.57% Stars reused); D1/H4 ChanMid×RSX descriptive CSVs (inventory, containment, latest-attached, same-close 85, one-H4 later-close 462). Typical latest-attached |diff| ~9; EQUAL 0; close-clock split does not change that. Result SHA `f8fee940…d0ccdc0b`. Spec `4b4877e`. Not Lens. NEXT: M15.ChanMid − H1RSX latest-attached when named. Checkpoint `c36afdb`.

## STRATEGY-LAB-STUDY-GEOMETRY-V1-PAINT-1

- Operator accepted: in-chat paint of frozen geometry.v1 120 pairs. ChanMid × next-TF RSX value is a selective stripe. Separate observation: H1/H4 and H4/D1 MidSlope × next RSX slope are strong; M15→H1 slope is not. Strongest negative is M15.MidSlope × RSX value. Result JSON unchanged. Directional 3×3 cells left in JSON. Next: HTF reuse inventory when named. Spec remains `4b4877e`. Docs-only (no git SHA until operator commit).

## STRATEGY-LAB-STUDY-GEOMETRY-V1-READ-1

- Operator accepted freeze: first Discovery geometry.v1 result is a real structural observation in unique A∪B; interpretation limited to four descriptive facts (same-TF slope opposition; weak same-TF ChanMid×RSX; strong ChanMid×next-TF RSX; mapping audit clean). Result JSON unchanged. Not Lens. Not a mechanism. Next named chapter: paint-only heatmap consumer. Spec freeze remains `4b4877e`. Docs-only (no git SHA until operator commit).

## STRATEGY-LAB-STUDY-GEOMETRY-V1

- Operator accepted freeze: Discovery orange × RSX geometry **specification** only (`docs/strategy-lab/STUDY-DEFINITION-GEOMETRY-V1.md`). File-byte `definitionHash`; 16 fields; pairwise Pearson/Spearman; directional tables. Not implemented. Not Lens. V0–V4 hashes unchanged. Checkpoint `4b4877e`. SHA-record / origin `4bccbc4`.

## STRATEGY-LAB-STUDY-V4-B

- Operator accepted freeze: `RunStudy` `study-definition.v4` / `study-result.v4` (parent edge replay, nested parent-member quantiles, raw sign-tuple). Tests `go test ./forecast/starlens/ -count=1` including frozen 429. Engine-check artifacts `orange-residual-rsx-v4-*.json` are not Lens. Spec remains `STRATEGY-LAB-STUDY-V4`. Checkpoint `0d19d16` (origin `2cff6ec`).

## STRATEGY-LAB-STUDY-V4

- Operator accepted freeze: conditional parent study contract only (`docs/strategy-lab/STUDY-DEFINITION-V4.md`). Hashed parent result+definition; edge replay; nested `quantilePool: parent_members`; raw slope-sign patterns; `parentMembership`. Spec only; no runner, no RSX study. V0–V3 unchanged. Checkpoint `4f43557`.

## STRATEGY-LAB-STUDY-V3

- Operator accepted freeze: study definition/result `v1`–`v3` on existing `RunStudy` (pair-valid unique pools; occupancy independence; outcome lift/odds product). Orange-midline V3 real-data reviews: occupancy clustering on adjacent TFs; M15×D1 residual isolated, not wall-driven, not Lens. Populations untracked. V0-C / Findings not authorized.

## STRATEGY-LAB-RESEARCH-ARCHITECTURE-V1

- Operator accepted freeze: Strategy Lab evidence-system contract (`docs/strategy-lab/RESEARCH-ARCHITECTURE-V1.md`). Named relationships; lift vs interaction; artifact-bound Findings; fail-closed new definition versions. Spec only; no V0-C. Checkpoint `3f61209` (origin `fa0fa95`).

## STRATEGY-LAB-STUDY-V0-B

- Operator accepted freeze: deterministic Discovery A/B study runner (`forecast/starlens` + `cmd/star_study`), `study-result.v0` contract, artifact `research/starstop/studies/orange-midline-v0-final.json`. Orange-midline research outcome recorded as inconclusive; no Lens children. Checkpoint `2b41c25` (origin `cf11ffd`).

## STRATEGY-LAB-STUDY-V0-A

- Operator accepted freeze: research-process specification only (`docs/strategy-lab/STUDY-V0-A.md`). Orange midline (`ChanMid` / `MidSlope` / `MidAccel`) across 15m–1D; A/B cohort recipes; Discovery intersect; generic study definition/result. No runner, no Compare charts, no strategies. Checkpoint `4c0c5f1` (origin `2beb5bc`).

## STRATEGY-LAB-COMPARE-RETIRED-LIST-1

- Operator accepted freeze: Compare A/B drops Stage 3 retired snapshot IDs; BUILD Entries and Compare snapshots stay distinct contracts. Provenance/`POST {a,b}` unchanged. Tests: `node web/star_lens_panel_test.js`. `TestStarLensRetiredSnapshotNotCompareEligible` added (`./server/` still does not compile because of parked overlay). Checkpoint `3b596eb`.

## STRATEGY-LAB-CHAPTER-C1.1

- Operator accepted freeze with C1: full Lens chrome/catalog/editor coverage on the shared explainer; no help cursor; native options excluded. Tests: `node web/star_lens_panel_test.js`. Checkpoint `be426ef`.

## STRATEGY-LAB-CHAPTER-C1

- Operator accepted freeze with C1.1: shared 200 ms label bubble; `mouseover` delegation; body-level tip. Intro/All-conditions `i` unchanged. Same JS commit as C1.1.

## STRATEGY-LAB-CHAPTER-B2

- Operator accepted freeze: derived `r1DistancePercent` (planned 1R distance as fraction of entry); compact Target-row `%` control; empty bound = off. Archive/digest/B1/`holds` unchanged. Tests: `go test ./forecast/starlens/ -count=1`, `node web/star_lens_panel_test.js`. Checkpoint `1620a95` (not pushed).

## STRATEGY-LAB-CHAPTER-B1.1

- Operator accepted freeze: Outcome label; simple Target/Outcome; raw R/Stop/Status in Advanced; workspace `advancedOpen` chrome-only. Auto-expand is a Custom transition, not every render. Tests: `node web/star_lens_panel_test.js`. Checkpoint `4ebc92c` (not pushed).

## STRATEGY-LAB-CHAPTER-B1

- Operator accepted freeze: Target/Outcome presets write existing `r`+`status` only. Exact match; Custom when unmatched. Same JS commit as B1.1. Go/archive/`holds` unchanged. Tests: `node web/star_lens_panel_test.js`. Checkpoint `4ebc92c` (not pushed).

## STRATEGY-LAB-COMPARE-BASED-PARENT-1

- Operator accepted freeze: Compare eligibility resolves BASED `source:*` parents so Save-from-Survived (and other BASED) children appear in A/B. BASED itself stays out. Provenance gate unchanged. Test added: `TestStarLensCompareEligibilityChildOfBased` (package `server` still does not compile because of parked overlay). Checkpoint `2202164` (not pushed).

## STRATEGY-LAB-CHAPTER-A

- Operator accepted freeze: MFE % / MAE % UI is percentage points; stored/Evaluate bounds stay fractions. Saved child restores outcome, R, Stop, Side, Status. Read-only Parent line; BASED is the eval source, not a duplicated clause. Tests: `node web/star_lens_panel_test.js`. `holds` / `Evaluate` / outcome archive unchanged. Target-before-stop and tooltips are not this freeze. Checkpoint `569b9dd` (not pushed).

## STAR-LENS-CHROME-1

- Operator accepted (not a freeze): sticky Lens counts header; intro `i`; catalog group bars with restored `▸`/`▾`. Tests: `node web/star_lens_panel_test.js`. Uncommitted after `STAR-MICROSCOPE-CHAPTER-1`.

## STAR-MICROSCOPE-CHAPTER-1

- Operator accepted freeze: Microscope `k / N` is the StarResearch walk; catalog index is secondary. All conditions · N from last Evaluate; Go Explain pass/fail/unavailable; parent in/out separate. Tests: `go test ./forecast/starlens/`, `node web/star_inspection_grammar_test.js`, `node web/star_research_nav_test.js`, `node web/star_lens_panel_test.js`. `holds`/`Evaluate` unchanged. D2 is not this freeze. Checkpoint `2afed4f`.

## STAR-RESEARCH-WORKSPACE-V1-POP-STAGE-3

- Operator accepted freeze: lineage-only population picker; folders/Copy/Delete; BASED/SAVED groups; retire hides deleted snaps without rewriting ParentID; catalog checkmarks on load. Tests: `node web/star_lens_panel_test.js`. `go test ./server/` still fails on parked overlay. Slice E is not this freeze. Checkpoint `8b7608a`.

## STAR-RESEARCH-WORKSPACE-V1-POP-STAGE-2

- Operator accepted freeze: BUILD picker name search; RAM-only query; Built-in/Saved groups; trigger catalog counts unchanged. Tests: `node web/star_lens_panel_test.js`. Stage 1 contracts kept. Stage 3 and E are not this freeze. Checkpoint `9577f05`.

## STAR-RESEARCH-WORKSPACE-V1-POP-STAGE-1

- Operator accepted freeze: Entry index over immutable snapshots; custom picker; load / Use as parent / Save / Update; duplicate 409 preflight; workspace v2. Tests: `go test ./forecast/starlens -count=1`, `node web/star_lens_panel_test.js`. `go test ./server/` still fails on parked overlay. Stage 2–3 and E are not this freeze. Checkpoint `b8e7cfe`.

## STAR-RESEARCH-WORKSPACE-V1-D1

- Operator accepted freeze: catalog checkboxes drive `draftClauses`; Evaluate/Save use that array; Aligned-4 four `same_direction`; workspace persist `star-lens-workspace-v1`; New vs Build/Compare; All conditions fold + fixed `i` tip; Diagram settings for MFE/MAE. Tests: `node web/star_lens_panel_test.js`. D2/E and overlay lifecycle are not this freeze. Checkpoint `c7c47b2`.

## STAR-RESEARCH-WORKSPACE-V1-SLICE-C-UI

- Operator accepted freeze: one Name field, Save and Rename on one row, one help line. Slice C identity unchanged. Tests: `node web/star_lens_panel_test.js`. Checkpoint `5882ad6`.

## STAR-RESEARCH-WORKSPACE-V1-SLICE-C

- Operator accepted freeze: persistent display names on saved Star Lens children. Name is not in `populationID`. Save-with-name; rename same `{id}.json`; collision returns existing + `alreadySaved`. Tests: `go test ./forecast/starlens/`, `node web/star_lens_panel_test.js`. Overlay lifecycle and Slices D–E are not this freeze. Checkpoint `7d058c9`.

## STAR-RESEARCH-WORKSPACE-V1-SLICE-B

- Operator accepted freeze: timeframe-first Wozduh / RSX / RSI / Relations / neighbor pairs in Lens and Microscope. Visible 1D. No OTHER for known fields. Lens catalog uses the destination scroller. Microscope RSX father is Value. Tests: `forecast/starlens` Catalog, `web/star_metric_group_test.js`, `web/star_inspection_swatch_test.js`, `web/star_lens_panel_test.js`. Slices C–E and overlay lifecycle are not this freeze. Checkpoint `e602cb8`.

## STAR-RESEARCH-WORKSPACE-V1-SLICE-A

- Operator accepted freeze: Star Lens and Star Microscope are two exclusive dock destinations in one `#star-inspection` chrome. Lens un-nested from the microscope scroller. Lucide microscope icon. Tests: `web/tool_dock_shell_test.js`, `web/star_lens_panel_test.js`. Slices B–E and overlay lifecycle are not this freeze. Checkpoint `35320f8`.

## STRATEGY-LAB-COMPARE-V1

- Operator accepted (not a freeze, not committed): two saved/Universe populations compared in Go on stored `StarRef` membership; certified Lens pictures reused; Compare rail isolated from BUILD. V1.1 presentation report. V1.2 sources eligibility + clause labels; historical Matrix-less children stay ineligible. Operator verified Universe 8783 vs Aligned-4 1751 (shared 1751 / A only 0 / B only 7032). Overlay lifecycle parked.

## STRATEGY-LAB-ALIGNED-4

- Operator accepted (not a freeze, not committed): `same_direction` Lens clause; Aligned-4 is four VWEMA-slope directional clauses on Universe. Automated `forecast/starlens` and `web/star_lens_panel_test.js`. Operator UI workflow green. 8783 parent, 1751 pass. Overlay lifecycle parked.

## EXTRA-NAVIGATOR-LOW-TF-MICROSCOPE-B

- Operator accepted freeze: extra microscope HISTORY on native 1m/3m/5m reuses a Navigator island only when series coverage includes the requested window; coverage demand does not fall through to live-tip bootstrap. Tests: `market/navigator_hist_pack_invariant_test.go`, `market/navigator_demand_settings_test.go`, `web/navigator_history_pack_test.js`. Overlay lifecycle not this chapter. 10m/45m and seconds remain excluded. Checkpoint `68bb0ae`.

## WORKSPACE-NAV-LIFECYCLE-1

- Operator accepted freeze: one-time UI boot vs LWC retry; idempotent workspace chrome; primary slot in HTML before chart create; wrap/unwrap toolbar-only; orphan Nav legends do not inherit primary. Tests: `web/workspace_nav_lifecycle_test.js`, `web/navigator_legend_lifecycle_test.js`. Overlay lifecycle not this chapter. Checkpoint `f03e414`.

## NAVIGATOR-NATIVE-EXPANSION-UNCAPPED-1

- Operator accepted: drop the global 3 native-TF Navigator expansion cap after a live BTCUSDT session expanded 5m–1d extras to 9000-bar coverage. Catalog, 9000 output, warmup/completeness, 48-pin, and island sharing unchanged. Experiment env removed. Not a freeze. Overlay lifecycle remains dirty.

## EXTRA-RIGHT-APPEND-V1

- Operator accepted extra right-append viewport eviction at the 9000-bar cap. Captured times outside surviving `[head, tip]` are eviction, not index-0 matches. Four survival cases: both remap; left-evicted right-anchor; both-evicted remaining-head width; right-evicted left-anchor. Failed restore does not pin stale logical coordinates. LIVE pending rechecks the current viewport; HISTORY stays one chunk per nav. Tests: `web/extra_slot_microscope_test.js`, `web/extra_history_paging_test.js`. Browser verification outstanding. Overlay lifecycle and low-TF Navigator not this chapter. Checkpoint `8caf2d6`.

## EXTRA-RIGHT-PAGING-V1

- Operator accepted extra right paging: last-N overlap / `added <= 0` is a recoverable stall, not `historyHasNewer = false`. Pending cleared; later userNav may retry. Live-edge `endTimeSec == null` still does not latch EOF. Tests: `web/extra_history_paging_test.js`, `web/extra_slot_microscope_tf_test.js`. Not mixed with overlay lifecycle. Checkpoint `5894552`.

## EXTRA-SLOT-MICROSCOPE-V1

- Operator accepted independent extra historical browsing. Extra TimeCamera vs now decides HISTORY vs LIVE. HISTORY TF switch preserves market-time center on a slot-owned `ColumnarStore`; failed fetch stays on the old TF; extra prepend rejects B3. Tests: `web/extra_slot_microscope_test.js`, `web/extra_slot_microscope_tf_test.js`. Checkpoint `e82e706`. Not a freeze. Overlay lifecycle remains uncommitted.

## EXTRA-HISTORY-PAGING-V1

- Operator accepted extra left/right paging on Workspace (no extra hydrator). Merge-time viewport capture; in-flight until scheduler idle. Operator: extra-slot history scroll is smooth. Tests: `web/extra_history_paging_test.js`, `web/mtf_m4_history_nav_test.js`. Checkpoint `571fc1b`. Not a freeze. Overlay lifecycle is next.

## NAVIGATOR-SLOT-SETTINGS-ADMISSION-V1

- Operator accepted demand `UnionNavigatorPriceSpecs` for enabled slot pane sets. Extra 1h and primary 15m both READY. Tests: `market/navigator_demand_settings_test.go`. Not a freeze.

## NAVIGATOR-RENDERING-HISTORY-3

- Operator accepted extra HISTORY pack on that slot window; READY-EMPTY/READY range-merge; forming tip is not incomplete closed coverage. Tests: `web/navigator_history_pack_test.js`. Not a freeze.

## NAVIGATOR-RENDERING-SLOT-DECORATE-2

- Operator accepted per-slot overlay style/length (`decorateOverlay` + `filterNavigatorLinesByTerm` + `mapPriceNavigatorLines` `slotId`). C.1 Save as default untouched. Tests: `navigator_slot_decorate_test.js`. Pack Step 1 in the same tree. Not a freeze.

## MA-HIST-WINDOW-REUSE-1

- Operator accepted MA `reusePaint` keyed by loaded `count:endMs` so history prepend refetches `/api/ma` (`a0ad930`). Color/reorder still skip math. Caps unchanged. Tests: `ma_lifecycle_test.js`, `ma_interaction_test.js`. Not a freeze.

## WOZDUH-RSX-DEFAULT-SETTINGS-V1 freeze

- Operator accepted Save as default / Default for Wozduh visibility and RSX (MA mechanic) (`7d7e5a9`). Shared baselines; Wozduh live vis per slot; extra seed without rewriting existing keys; extra RSX Default is vis-only. RSX calc and crossover overlay stay global. Tests: `wozduh_rsx_default_prefs_test.js`.

## EXCHANGE-CONNECTION-RECOVERY-1 freeze

- Operator accepted exchange heartbeat, Wake, Offline/Connecting/Synchronizing badge, Retry on Synchronizing, and 32s auto-retry after failed reconcile (`4c9ca96`). 5-minute ticker stays fallback. Tests: `web/timeline_recovery_test.js`, `web/timeline_recovery_state_test.js`, `exchange` wake/heartbeat tests, `market` schedule/join tests. CDN LWC / offline F5 not this freeze.

## WOZDUH-CROSSOVER-HOST-ISOLATION-1 freeze

- Operator accepted fail-closed Wozduh crossover targeting (`b5a6c10`). Missing host updates no overlay. Compositor does not `setEvents` when the slot pane is null. Tests: `wozduh_crossover_paint_test.js`. Operator: no flicker. Detection, Lens, roster unchanged.

## WORKSPACE-ROSTER-P1 freeze

- Operator accepted extra-slot board persistence (`4c5574e`). `dashboard_workspace_roster_v1` restores extra IDs, TFs, order, cols, row heights, and maximize after primary hydrate. Pref/drawing stores unchanged. Tests: `mtf_workspace_test.js`, `m2_e_maximize_restore_test.js`. Camera/Star/legend persist not started.

## MTF-LEGEND-COLLAPSE-D freeze

- Operator accepted per-chart overlay legend collapse. One in-memory flag per slot. Count from prefs `enabled` (MA is one). Caret under chips when expanded (up); count when collapsed (down). Close extra disposes state. Tests: `legend_collapse_test.js`.

## MTF-NAV-MA-SLOT-SETTINGS-C1 freeze

- Operator accepted per-chart MA and Navigator settings. MA keys stay per slot. Navigator Inputs and presentation are per slot. Primary alone updates the server live Navigator document. Extra packs send `navSettings` on the request. Save as default is the shared baseline. Default copies it onto the current slot only. Tests: `ma_prefs_test.js`, `navigator_ui_reliability_test.js`, `navigator_incident_15m_test.js`.

## MTF-EXTRA-INDICATORS-B

- Extra charts own a price legend, SVP settings and loaded-window paint, and a Navigator overlay. `52da344`. Extra compositor no longer flushes a null pack. Different TF packs that slot’s island. Same TF reuses the primary pack. `TrendlinePrimitive` only. Operator accepted the extra Navigator overlay. Automated: `navigator_extra_overlay_test.js`, `navigator_visual_v1_test.js`, `navigator_visual_v1_1_test.js`, `navigator_ui_reliability_test.js`, `svp_phase2_test.js`, `ma_prefs_test.js`.

## MTF-RULER-EVERY-CHART-A freeze

- Operator accepted the ruler on every open chart. Frozen `41e0bd5`. One FSM; per-slot interaction and overlay; primary two-click semantics unchanged. Automated: `ruler_controller_test.js`, `drawing_controller_test.js` (drawing still wins when armed). Manual: primary and extra charts. Drawing-sync and indicators not in this chapter.

## STAR-SYNC-SLOT-LOCAL-UI-1 freeze

- Operator accepted extra-header **Sync tf** (`syncSlot`, slot-local guide) and a toolbar **Sync** that shares microscope `syncAsync` (`d506ccd`). Tests: `star_sync_test.js`. Follow Star not started.

## STAR-SYNC-EXTRA-HISTORY-1 freeze

- Operator accepted extra-slot Microscope HISTORY islands for Star Sync `outside` (`53b072b`). Slot-owned `ColumnarStore`; shared LIVE `MarketStore` unchanged. Tests: `star_sync_test.js`. Follow Star not started.

## STAR-SYNC-TO-STAR-2B freeze

- Operator accepted one-shot Sync to Star (`4e2357e`): gear of open charts, containing-candle HISTORY commit per slot, no auto-sync, no extra island fetch. Yellow pane guide; extra pan clears that extra only. Tests: `star_sync_test.js`. Follow Star not started.

## WOZDUH-STAR-INTERACTION-2A freeze

- Operator accepted Wozduh STAR_PAIR hover (grab), single-click select, and double-click maximize veto. Shared `canonicalOpenSec`. LWC point is pane-local. Manual: stacked and fullscreen. Tests: `wozduh_crossover_paint_test.js`, `star_research_click_test.js`. Snapshot and Lens membership unchanged. Chapter 2B Sync not started.

## DRAWING-OBJECT-SETTINGS-V1 freeze

- Operator accepted object toolbar and per-drawing settings. Commit subject `Implement drawing object settings V1`. Trendline color/width persist v1. Gear opens existing dialogs with Cancel/OK. Toolbar default top-right; dialog default center; dragged chrome positions remembered. Extra same-symbol charts remain read-only while sync is on.

## DRAWING-CHAPTER-5-V1 freeze

- Operator accepted primary-owned drawing synchronization. Frozen `af5b781`. Commit subject `Implement primary-owned drawing synchronization V1`. Same-symbol extras paint primary geometry on their own scale and cannot mutate it while sync is on. Independent bags when off. `#sync-drawings-btn`. MTF-4 and `chart-core.js` unchanged. Extra create/edit while synced is out of slice.

## PROJECT-MEMORY-OS-FREEZE-AND-RSX-NOTICE-1

- Memory/docs OS was already in `4c320fb`. This chapter reconciled stale inventory that still listed docs, RSX notice, and tool-dock as dirty.
- RSX global-settings notice was already in `5bed839` (menu copy in HTML and JS). Chapter 1 is still not a product freeze tag.
- Tool-dock closed-at-boot `0d62b83` / `1993dc6` is accepted under `TOOL-DOCK-SHELL-V1` (`a69b54a`). Not a second freeze.
- Drawing Chapter 5 and Star/stop research stay parked.

## MA-MENU-POLISH-AND-REORDER-1

- Operator accepted: MA settings dialog fits its rows. Line order is drag-and-drop from a row grip. Title still moves the window. Reorder does not refetch averages. Per-chart prefs keep the order.

## INDICATOR-GEAR-TOGGLE-1

- Operator accepted: MA and SVP legend gears Cancel-toggle the settings menu. Indicator rules record that path for future indicators.

## WEEKEND-RANGE-1 freeze

- Operator accepted Weekend Range. Commit subject `Freeze Weekend Range indicator`. Open-time UTC boxes, chart-owned window, price-series rectangles, Inputs/Visibility menu. Keep refetches. Color and transparency do not call `/api/weekend`.

## MOON-PHASES-1 freeze

- Operator accepted Moon Phases. Commit subject `Freeze Moon Phases indicator`. Close-time UTC events, chart-owned window, price-series tint and markers, Inputs/Style/Visibility menu. Style edits do not call `/api/moon`. Monthly stays unsupported.

## BB-BANDS-1 freeze

- Operator accepted Bollinger Bands. Commit subject `Freeze Bollinger Bands indicator`. SMA/EMA basis, population deviation, chart-owned window, price-series lines and fill. No RMA, WMA, VWMA, or signal arrows.

## MA-LINES-1 freeze

- Operator accepted the multi-line SMA/EMA indicator. Commit subject `Freeze multi-line SMA EMA indicator`. Per-chart collection, chart-owned history window, price-series paint. No smoothing or bands.

## PROJECT-MEMORY-CLEANUP-1

- Removed cleanup reports whose conclusions already have a `HISTORY.md` heading (Falcon, Qdrant, Socket, Score wire, and the matching one-off freezes). Left Star, stop, drawing, MTF, and LWC notes in place. Deleted the stale untracked `GIT-STATE-AUDIT-2026-11-30.txt`.

## SVP-PHASE-2-UI-1 freeze `819eab3`

- Operator accepted three named session boxes with Go VAP inside. Commit subject `Freeze SVP Phase 2 UI`. Windows parent `6ac1555`. On origin with this branch.

## PARKED-WORK-INVENTORY-1 (partial land)

- MTF tests `5d39c99`. Docs OS `4c320fb`. Tool-dock closed-at-boot `0d62b83`. RSX notice `5bed839`. Drawing-sync and Star research remain parked.

## TOOLBAR-TF-STYLE-CHROME-1 freeze `f8f5ef4`

- Top chrome inner scroller (no visible bar). Caret-only TF/style menus; 2px cluster gaps; full-control hover; fixed-position dropdowns. Operator accepted.

## TRENDLINE-NAVIGATOR-LIFECYCLE-1 freeze `4b97103`

- Price Navigator island lifecycle (`98a7b7c`), unused-import compile (`e8e6eb7`), browser-demand startup only (`0783744`). Operator accepted; no further Trend Navigator refactor in this chapter.

## NAVIGATOR-SETTINGS-MENU-INTERACT-1 freeze `201c61a`

- Navigator settings: default cursor on `i`; click tip lifecycle; chart outside click confirms like OK; empty menu click only dismisses an open tip (label `preventDefault`). Operator accepted.

## Project Memory & Documentation Lifecycle (docs only, working tree)

- Repo is long-term memory; chat is temporary. Lifecycle law in jeweler-protocol. Write routing unchanged in the role rule. Cursor `state.vscdb` monitoring in `docs/AI_CONTEXT_AUDIT.md`. New chat still reads HANDOFF + NOW only. No application or research code.

## CHROME-ZOOM-STACK-OWNER-1 freeze `be441bb`

- Chrome full-screen / reduced-view left an empty board under the time axis. Size owner is `#charts-stack`. Single-chart window resize does not rewrite `gridAutoRows` to a second `1fr`. Operator verified.

## Native HTF history prefix + dense join freeze `dac164d`

- SQLite facts: 12h min 2022-07-13; 2h min 2022-03-24; 6h/4h/8h/1d internally continuous. Tail-only history HIT never REST-filled the missing prefix. HasMore now continues to genesis. 2h–1d left backfill on short historical HIT. Dense store refuses non-adjacent append/prepend.

## Navigator native 2h–1d island freeze `dac164d`

- Admitted `2h` `4h` `6h` `8h` `12h` `1d` into `navigatorHistoricalBootstrapIDs`. Same `LoadRAMHistoryRange` / REST pages / Cap / NextBarOpen as 1m–1h. 1w/1M calendar out. Tests: `market/navigator_htf_island_test.go`.

## Navigator 5s–45s derived island freeze `967d4a6`

- Fold 1s `micro_klines` via `FoldSparseSecondParents`. Closed children only. Live `processNavigatorAfterTick` on reducer `didClose`. Tests: `market/navigator_sparse_island_test.go`, `market/navigator_sparse_gap_test.go`. Record `aa8a009`.

## Navigator 1s historical island freeze `5a65503`

- Demand island uses `micro_klines` ∪ Frame RAM. No REST. Sparse holes do not rebuild. Gap reloads the published island. Tests: `market/navigator_micro_island_test.go`, `market/navigator_micro_gap_test.go`. 5s–45s / 2h+ out.

## Historical Navigation V2 parked (Dec 2026)

- Adjacent-island prefetch designed, not implemented. Audit `docs/NAVIGATOR_HISTORICAL_V2_PREFETCH_AUDIT.md`. Deferred in OPEN_DEBTS. Island freeze `757b725` / tip `bf0cea2` unchanged.

## Navigator historical island + Visual V1 freeze `757b725`

- Bootstrap 3000 native Price 1m/3m/5m/15m/30m/1h. Rolling 9000 island. Rebuild storm fixed (latest pending, contained skip). Operator confirmed history scroll on 1m–15m, 30m, 1h. 10m derived excluded. 45m not in catalog. No settings menu. Prefetch not authorized.

## STAR-LENS-STARTUP-VISIBILITY-1 freeze `aaa6d98`

- Boot does not evaluate. Show defaults off. Yellow-dot prefs untouched. Tests: `web/star_lens_panel_test.js`.

## Navigator Historical Bootstrap — source/coverage design (working tree, no code)

- Census: 1m Case A (401 bars from 04:35); 1s engine 2.5h, pack = ~3000-bar 1s island. Design: reuse `LoadRAMHistory` / `micro_klines`, not Frame boot. Gap rebuild must not snap back to Frame 400. Not implemented.

## Navigator Visual V1.1.3 — coverage vs rebuild boundary audit (working tree)

- Two histories: ColumnarStore vs `NavigatorEngine.histTimes`. Native ~400 = `FrameBootKlineLimit`. Seconds depth = 1s Frame fill after boot/rebuild, still not FE yesterday. Gap rebuild proven to drop older geometry. Inspect log `[NavigatorCoverage]`; tests `TestV113_*`. No cap/pack/renderer change. Not committed.

## Navigator Visual V1.1.2 — pan coverage and native horz guide (working tree)

- Distinguishes TimeCamera ~400 visible bars from missing geometry on pan-left. Prepend/append force island pack. One-chart adapter no longer re-places the shared LWC crosshair onto the bottom-axis pane after mouse-up; hover map cannot hide `horzLine`. Tests: `web/navigator_visual_v1_1_2_test.js`. Not committed. V2 not started.

## Navigator rolling 9000-bar island window (working tree)

- Demand POST `coverageFromMs`/`coverageToMs` replaces the native Price calculation window (cap 9000, warmup inside cap). History-only windows ignore live `Update`. `BoundHistWindow` slides retained hist after live Update. Max 3 expanded catalog TFs. No worker. Tests: `market/navigator_island_v1_test.go`. Not committed.

## Navigator Historical Bootstrap V1 — native Price 1m–1h (working tree)

- One `LoadRAMHistory` per `symbol|interval|Price` at policy 3000; Long/Medium/Short share the series. Two-snapshot Frame handoff; last 3000 Cap-closed bars; gap rebuild uses the same loader and a new epoch. `streamBusy` wait/retry. Frame boot 400 unchanged. 2h/1s/derived/RSX/Wozduh out. Tests: `market/navigator_bootstrap_v1_test.go`. Not committed. No N3.2.

## Navigator Visual V1.1.1 — coverage and price crosshair (working tree)

- Island pack bounds unchanged. Commit accepts tip `toMs` drift; rejects a pack whose `fromMs` is later than the loaded island. Completed `TrendlinePrimitive` segments no longer drop when LWC `timeToCoordinate` is null at the visible edge. Navigator wick/HH/LL markers draw in the primitive; the extra price-series `createSeriesMarkers` plugin is gone so the native horz cursor guide can paint. Coverage snapshot `window.__navigatorCoverageV111`. Tests: `web/navigator_visual_v1_1_1_test.js`. Not committed. V2 not started.

## Navigator Visual V1.1 — loaded-island pack and TF lifecycle (working tree)

- Pack bounds = ColumnarStore first/last times, not the camera. Pan/zoom do not GET. Island prepend/append and closed-bar `isNewBar` debounce a pack. TF handoff aborts, clears overlay, fetches Navigator only after the new monolith. Responses must match epoch/tf/symbol/bounds; compositor is marked dirty on accept. `navigatorRequestId` removed. Price-pane horizontal crosshair keeps stroke color after horz policy apply. Tests: `web/navigator_visual_v1_1_test.js`. Not committed.

## Navigator Visual V1 — primary Price overlay (working tree)

- Restored `ChartAdapter.setNavigatorOverlay` on the Renaissance adapter. Boot shim no longer noops it. Compositor always flushes overlay (empty/withheld clears stale paint). One `TrendlinePrimitive` per price-series lifecycle; dedicated LWC v5 marker plugin. Removed loaded-candle min-time clip in `mapNavigatorLinesForChart`. Bar colors not applied. Tests: `web/navigator_visual_v1_test.js`. Not committed. V2+ not started.

## Navigator N3.1 — live closed-bar Price — accepted

- Runtime notify after Frame commit ∧ Cap; deferred CloseTime+1ms timer. Price `Execute` bootstrap from Frame closed RAM; live `Update`; pin/admission 48; REST pack-only `fromMs`/`toMs`. Safeguards: withhold `reconcileRequired`; shared-holder pin; Cap cancel on last holder / epoch rebuild / Runtime stop; GET counters ExtractDAG, ReplayDAG, resolve, Execute, Update. Cap identity `symbol|interval|openTime`. Hosted extra-chart TFs register/release demand; UI `extraTFs` is not demand. Primary viewport projection (logical → unix ms). Operator accepted 2026-12-04. Frozen `df752c4`. **Outstanding (not this freeze):** extra-chart Navigator overlay paint; primary trendline manual visual; RSX/Wozduh live; N3.2 heal; archive backfill; HTF pack-on-live. N2/N2.1 unchanged.

## Navigator N2.1 — retained one-bar Update — accepted

- Per-layer retained `NavigatorEngine`. Exact prefix + one closed bar → `Update`. Same series → hit. Corrections, prepend/gap/remove/reorder/multi-append, eviction, HTF non-prefix → `Execute`. Per-stream serialization; waiters retry. Identity fingerprint unchanged (O(N) scan). Operator accepted. Frozen `0c1013f`.

## Navigator N2 — closed-bar calculation ownership — accepted

- Forming last candle excluded from Execute, cache identity, and facts (`IsFormingCloseTime`). Price / RSX / Wozduh isolated. Per-layer canonical cache in `market` with series fingerprint (every OpenTime + OHLC) + `RSXSettingsGeneration`. Fourth Execute removed (Term `TrendHistory`). HTF empty strict-before = no facts. `ConfirmedAt` vs geometry `Time`; CloseBreak only from confirmed close-break paths. Operator accepted. Frozen `5f9591e`. N2.1 not started.

## MTF-5 — native pane maximize / restore — accepted

- After LWC v5, Wozduh/RSX share one host wrap. LayoutController dblclick always resolved `price`, then `fullscreenPaneId` made `participatesInStack` drop oscillators and `applyNativePaneMembership` `removePane`d them. Maximize is now per-slot `setStretchFactor`: snapshot current stretches, collapse others to epsilon, restore the snapshot. Extra stacks bind the same handler. M2-A hide and M2-E board maximize unchanged. Cache `chart-core.js?v=5.16.0-mtf-5`, `layout-controller.js?v=5.2.0-mtf-5`. Operator accepted. Frozen `e0630e7`.

## MTF-4 — slot-aware drawing interaction — accepted

- Extra inits bound `#price-wrap`; extras got no events. Routing uses each slot wrap + that chart’s scale; pointer capture; toolbar arms PRIMARY; extra copies arm on down. One-drag: pointerup synthesizes the second create-down when the tool’s finished SSOT actually moved.
- Correction: FRVP commit gate is time-only (price is 0 by contract). Extra complete disarms PRIMARY so the tool is not left armed. Hit-test on an idle extra skips re-arm so selection works. One document keydown uses `_drawingFocusSlot`. `drawing-controller.js` not edited. Cache `chart-core.js?v=5.15.1-mtf-4b`. Operator accepted. Frozen `e9a483a`.

## MTF-UX-1 — exit board, last-row resize, live primary header — accepted

- Boot no longer wraps primary. `exitBoard` is shared by the MTF button and last extra ×. 1-col last row: right-edge visible-midpoint grip (not a bottom bar). Headers use `ChartSlot` identity. Drawing tools not in this chapter. Operator accepted. Frozen `d605e0b`.

## MTF M2-E — maximize / restore chart slot — accepted

- Board maximize is CSS Grid: one `minmax(0, 1fr)` track, other `.chart-slot` `display:none`. Snapshot `cols` + `oneColRowHeights`. Same ChartAdapter instances. Square control far right, left of ×. No `fitContent`, no WS/history reload. Cache `1.7.0-m2-e`. Operator accepted. Frozen `32ae2c5`.

## MTF plot-demand routing + Step 4 extra-key fetch — accepted

- Root: one WS `slots` list was applied to every subscribed TF (`client.plotIDs`), so a 1h-only id arrived on 15m ticks. `appendTick` allocated a full-length sentinel column with only the tip filled. Hide→re-enable hydrating that column painted a stub on every chart.
- Fix: `slotsByTf` (demand union per timeframe). Go `plotIDsByTF` + `FilterPlotMapExact`. `appendTick` updates existing plot columns only. Same-key drop walks `demandSlotIds`. Extra-key `fetchPlotColumns` kept. Operator verified. Frozen `224a8b5`.

## MTF Step 3 — native overlay position after resize

- Grid/`resizeAll` uses `chart.resize(w,h,true)`. Extra slots also listen to `pane.getHTMLElement()` size. Stale `getHeight()` (sum ≠ host) is not written. New extra charts still layout after first world paint. No retry loop. Operator verified. Frozen `e4ce3f5`.

## Primary candle gaps — leaked chrome hosts

- Shared LWC time scale unions every attached series. Crossover/bands/RSX hosts that stayed after `series.remove()` kept a previous-TF tip (visible as gaps). Fix: `IChartApi.removeSeries`; `loadDashboard` remounts crossovers once after history. TfReplaceDiag / TfTimeAudit removed. Camera/FPS/scheduler untouched. Operator verified. Frozen `d90fe4d`.

## Primary TF replace — hidden DDR scale (working tree)

- Primary `loadDashboard` world paint calls `applyTimeframeReplace` over the full `seriesMap`. Hidden series take new-TF columns or `[]`. `hydrateFromColumnar(..., { attachedSeries: true })` so `_neededPlotIds` cannot drop those columns. HIDDEN-RENDER-SKIP-1 unchanged for ordinary hydrate/tick. Extra-slot TF path unchanged.

## MTF Step 2 — TF replace / stale series (working tree)

- Visible DDR series with no new-TF column get `setData([])`. Extra TF hydrate defers paint until after resize; one `viewport: 'fresh'`. Oscillator chrome uses `chartContext()`. Hidden plots still skip LWC writes (HIDDEN-RENDER-SKIP-1). No `fetchPlotColumns`.

## MTF Step 1 — visibility-only viewport intent (`0e0c4b2`)

- Extra RSX Signals and primary RSX vis checkboxes `mode: 'indicators'` (no candle `setData`, no FreshLive). Compositor: unspecified `viewport` on full is preserve; no `proposeFreshLive({})` while waiting for host layout. `viewport: 'fresh'` unchanged for TF hydrate. Operator accepted.

## MTF-M2-C/D — slot ownership + independent Ind (working tree)

- M2-B factories were not enough: extra ticks, hide, and `dropPlotsNotIn` still hit primary/global chrome. Closed with `disposeHost`, slot `updateTick`, union plot demand, per-slot PaneLayout/Ind, slot Wozduh prefs, extra RSX marker mask.
- Report `research/cleanup/MTF-M2-C-D-SLOT-OWNERSHIP-V1.txt`. Maximize is M2-E.

## MTF-M2-B — extra slot full native stack (working tree)

- Extra charts mount Price + Wozduh + RSX native panes. Slot-local DDRFactory paints that MarketStore. TimelineDecoration refresh is per chart. Ind/maximize deferred.

## MTF-M2-A — primary Ind/eye on native LWC panes (recovery)

- Last known-good user behavior: `51272a9` / pre-`54939b1` — `applyStack` hid `#osc-wrap`/`#rsx-wrap` (whole slave charts). LWC-V5 Ch1 (`54939b1`) ignored `visible[]` on native panes.
- Stretch-0 attempt left strips and misplaced Auto/Log (layoutNativeControls assumed three bands).
- Recovery: `removePane` / `addPane`+remount from hydrated DDR; overlay chrome follows `visible[]`; scale bands only for participating panes. Operator accepted.
- LWC 5.3 dropped `ISeriesApi.setMarkers`. RSX Signals (TV/ZZ/Fractal annotations) paint via `createSeriesMarkers` on `line_rsx`. Not a missing Go calculation.

## MTF-M4 — extra-slot history navigation

- Extra TimeCamera user VIEW near the left edge prepends that slot’s MarketKey only. Shared primary store does not double-fetch. Compositor prepend + viewportAnchor; no `fitContent`.
- Report `research/cleanup/MTF-M4-HISTORY-NAV-V1.txt`. Primary HydrationOrchestrator unchanged.

## MTF workspace board — M1 live/hydrate + G1/G3 grid + G2 rail/split (`f242383`)

- Extra charts hydrate their MarketKey (rsxSettings + commitPaired). Live ticks use the WS TF union; primary buffer does not swallow extra TFs.
- Equal CSS-grid tracks; board scrolls. 1-column splitter grows only the row above (no pair-sum).
- Reports under `research/cleanup/MTF-*.txt`. Next: **M4** extra-slot history navigation. M2/M3 not started. Drawing-sync parked.

## TOOL-DOCK-SHELL-V1 — right rail for the research pane (Oct 2026)

- 40px dock, one Research button. Pane sits left of the dock. Hide does not destroy Lens/Star state.
- Chart padding is dock + panel (panel 0 when closed). Research starts closed (`0d62b83` / `1993dc6`); operator accepted; not a second freeze.
- Report `research/cleanup/TOOL-DOCK-SHELL-V1.txt`. Commit `a69b54a`.

## TOP-TOOLBAR-CLEANUP-V1 — one chrome row (Oct 2026)

- Merged command-bar and toolbar. Live sits before BTCUSDT. Ind is last among tools.
- Removed L/S, Matrix, Risk, Regime, and the duplicate TF label.
- Report `research/cleanup/TOP-TOOLBAR-CLEANUP-V1.txt`. Commit `c3d8493`.

## POPULATION-OVERLAY-PERFORMANCE-V1 — viewport glyphs only (Oct 2026)

- `getMarks` returns `marksInView` of `state.last.pass`. Pan updates the Chart-view count and glyph list, not histogram SVG.
- `candleHighLowAt` is a binary search. Evaluate, header pass length, and Prev/Next are unchanged.
- Report `research/cleanup/POPULATION-OVERLAY-PERFORMANCE-V1.txt`. Commit `18609b1`.

## RESPONSIVE-HISTOGRAM-V2 — one threshold, two inputs (Oct 2026)

- Histogram click writes one continuous bound and moves the slider. No interval clauses. Yellow line is the bound.
- Report `research/cleanup/RESPONSIVE-HISTOGRAM-V2.txt`. Commit `1399186`.

## LEGACY-CHART-TOGGLE-CLEANUP-V1 — unreachable spike painter and toggle shims (Sep 2026)

- Removed `buildSpikeMarkers*`, FE spike annotation ingest, and boot `renderFib` / `lastFibZones` shims.
- Did not change `market` Volume Spike detector, Frame fields, or `ChartOscillator` JSON.
- Report `research/cleanup/LEGACY-CHART-TOGGLE-CLEANUP-V1.txt`.

## STAR-MICROSCOPE-SHELL-V1 — rail navigator, style menu, dead checkbox bar (Sep 2026)

- Star identity, ordinal, Prev/Next/Clear live only on the inspection header. Lens collapse does not hide them.
- Chart Star appearance (shape, size, colors) lives in the style popover. The old indicator-bar checkboxes are deleted.
- Report `research/cleanup/STAR-MICROSCOPE-SHELL-V1.txt`.

## STAR-CHART-VISUAL-DISPLAY-V1 — Star4, display menu, 96-bar path clip (Sep 2026)

- Population glyphs use the Wozduh four-pointed star on canvas. Shape and up/down colors are local display prefs.
- Swing keeps the circle. Path lines start at swing (or decision) and end at successor bar 96.
- Report `research/cleanup/STAR-CHART-VISUAL-DISPLAY-V1.txt`.

## POPULATION-LENS-DISPLAY-V2 — candle Stars and a scrolling rail (Sep 2026)

- Population members use Lightweight Charts markers on the decision candle. Up green, down red.
- Inspection rail overflow-y auto. Show Stars remains independent of Save.
- Report `research/cleanup/POPULATION-LENS-DISPLAY-V2.txt`.

## POPULATION-LENS-UI-V1 — chart consumes the evaluator (Sep 2026)

- Sources All / Up / Down / Survived / Stop First / Unordered / Discovery / Holdout and saved children.
- Histograms and 1R / 0.15 rates come from `starlens` pictures. Viewport does not change membership.
- Report `research/cleanup/POPULATION-LENS-UI-V1.txt`.

## POPULATION-LENS-CORE-V1 — typed evaluator (Sep 2026)

- `forecast/starlens` evaluates membership, self-excluded pictures, and save-child replay.
- 1R / 0.15 is reached only when stored `r` is present and positive. 47 rows are no R.
- Report `research/cleanup/POPULATION-LENS-CORE-V1.txt`. Outcome JSON is not in this commit.

## UI-INSPECTION-SHELL-V1 — one Star on the existing chart (Sep 2026)

- Right panel for the selected Star. Path words, schema-3 groups, and the 49 stored relations.
- Color dots use discovery-period ranges frozen on the server. Holdout Stars do not move those ranges. Hue stops are a browser preference.
- Line squares read the existing series color. A relation shows the two lines. Side is a green or red dot on the title.
- Report `research/cleanup/UI-VISUAL-GRAMMAR-AND-INSPECTION-SHELL-V1.txt`. The stop artifact the selector reads is not in this commit. No region was named.

## DISCOVERY-PROTOCOL-V1 — path join, no named region (Sep 2026)

- 8783 Stars joined to stop survival, full-window MFE, and full-window MAE. Same order, side, and decision time. Measurement 0.15 ATR, Williams k = 2, window 96.
- Survival readings 8734: survived 2777, stop first 5887, unordered 70. No survival reading on 49. Excursion readings 8780.
- Discovery period 7862 Stars. Holdout 921, unused for slices. Side does not split the three facts by much. 80 overlapping runs. Median run 69. Longest 581.
- Join digest `72f653c3cbf51a22cd9c3ae2bc555e9535a845f709a696ee9d1bdab1977adb8b`. Artifact `research/starstop/star_discovery_v1.json`. Report `research/cleanup/DISCOVERY-PROTOCOL-V1.txt`.
- The outcome source digest is `6a11ed6121ae16bb39de247afabb39c454d6985b751fc995410ba5b7cb0cfe62`. That file is not part of this commit. No region was named. No learner.

## RELATIVE-MATRIX-V1 — 49 relations on the frozen Stars (Sep 2026)

- Schema 3 rows in. Arithmetic only. 8783 Stars, 4392 up, 4391 down. Same order, side, and decision time.
- 16 same-bar gaps, 3 higher-timeframe RSX-minus-signal gaps, 24 adjacent level gaps, 6 adjacent width gaps. No 15m−4h column. The 15m RSX gap stays the stored root field.
- Digest `8c08c2a643023ee04985d2e5fed6d1cbbf285a4148e216681088f4ec49c3ec8a`. Artifact `research/starstop/star_relative_v1.json`. Report `research/cleanup/RELATIVE-MATRIX-V1-1.txt`. Audit `research/cleanup/STAR-STATE-RELATIVE-FEATURE-AUDIT-1.txt`.
- Schema 3 stays digest `934e2e0d584297b50f199cd102511f6ecfb93a034ce94d9b27d6046675d8eee7`. The raw numbers are not copied. No learner.

## SCHEMA-3-DAILY-PROJECTION — daily context on the same Stars (Sep 2026)

- Schema 3. 8783 Stars, 4392 up, 4391 down. Same decision times and sides as schema 2.
- One more `replayStarSeries` walk on closed `1d` bars. `D1` and `D1RSX` read that HistoryBus. The causal clock is the 15m close. 8782 Stars have a daily bar. One does not, because the first daily bar was still open. 66 Stars close on a daily close.
- Digest `934e2e0d584297b50f199cd102511f6ecfb93a034ce94d9b27d6046675d8eee7`. Artifact `research/starstop/star_snapshot_v3.json`. Report `research/cleanup/SCHEMA-3-DAILY-PROJECTION-1.txt`.
- Schema-2 file unchanged, digest `1d86391613f56ad82895d6d98e3f16673c2c3b8ff3e230cc74400c7ac36196cb`. No learner.

## STAR-STATE-SNAPSHOT-V2 — expanded static state on the same Stars (Sep 2026)

- Schema 2. 8783 Stars, 4392 up, 4391 down. Same decision times and sides as schema 1.
- The three closed-bar walks are unchanged. New fields read existing Wozduh and RSX slots. Slope and acceleration are differences on that timeframe.
- Digest `1d86391613f56ad82895d6d98e3f16673c2c3b8ff3e230cc74400c7ac36196cb`. Artifact `research/starstop/star_snapshot_v2.json`. Report `research/cleanup/STAR-STATE-SNAPSHOT-V2.txt`.
- Schema-1 stop, outcome, and dataset files were not rewritten. No learner.

## STAR-EXCURSION-TIMING-AUDIT-1 — four windows on the certified path (Sep 2026)

- Same 8783 Stars. Read length 96. Prefixes 16, 32, 72. Five Stars fall short of 96 bars at the frozen end. One Star has no ATR. Fill absent 0. No primary gap.
- Median share of the 24-hour favorable extreme: up 0.478 / 0.798 / 1.000 at 16 / 32 / 72. Down 0.539 / 0.859 / 1.000. Median favorable ATR at 24 hours: up 4.392, down 4.555. Median adverse ATR: up 4.529, down 4.474.
- Digest `8ca97eed20854c0503630f4880dd675f323ccca0eb6a883071e191af8bc08bd1`. Report `research/cleanup/STAR-EXCURSION-TIMING-AUDIT-1.txt`. No hold, TP, or SL. NEXT **STAR-OUTCOME-RECIPE-AUDIT-1**.

## STAR-PRICE-PATH-CERTIFICATION-1 — path certified on the snapshot window (Sep 2026)

- Same BTCUSDT futures opens as the snapshot certification. 8783 Stars, 4392 up, 4391 down. Read length 16. Filled 8782. Truncated 1 (open `1790327700000`, 15 bars, fill present). Primary gap 0. Fill absent 0. ATR unavailable 1 (open `1567965600000`).
- Path digest `40c84ed2c78df3de5ee72ce6ee50730f05b9c621e248559eacfac15a484c7672`. Report `research/cleanup/STAR-PRICE-PATH-CERTIFICATION-1.txt`. `BuildPricePath` was not modified.
- NEXT **STAR-OUTCOME-RECIPE-AUDIT-1**.

## STAR-PRICE-PATH-1 — raw future bars after a Star (Sep 2026)

- `market.BuildPricePath` (`1317724`). Successor 15-minute open/high/low only. Star bar excluded. Fill does not fall back to the close. ATR(14) through the Star bar. Read length is an argument.
- Smoke on 16 Stars from a later archive tip (8787 Stars). Not a recertification of the 8783-row snapshot window.
- Outcome recipe, TP, and SL are not in this chapter. NEXT **STAR-PRICE-PATH-CERTIFICATION-1**.

## STAR observation layer — snapshot certified (Sep 2026)

- Extractor `44de969`. One replay per timeframe, then reads. Archive certification: 247086 × 15m, 61772 × 1h, 15443 × 4h, 8783 Stars, 0 causal violations. Report `research/cleanup/STAR-SNAPSHOT-CERTIFICATION-1.txt`.
- Price-path contract `research/cleanup/STAR-PRICE-PATH-CONTRACT-AUDIT-1.txt`. Outcome vocabulary `research/cleanup/STAR-OUTCOME-VOCAB-AUDIT-1.txt` is a proposal only. No multiplier chosen.

## STAR-CONTRACT-AUDIT-1 — Star clock frozen (Sep 2026)

- Read-only. Report `research/cleanup/STAR-CONTRACT-AUDIT-1.txt`.
- Star edge is the existing closed-bar crossover. Clock is kline OpenTime in milliseconds, not chart seconds. One `ReplayClosedBars` per timeframe. RSX is optional context from that walk.
- Outcome slots unbound. `FeatureRuntime2` is not the Star RSX source. Dedup of that second Jurik is **RSX-COMPUTE-DEDUP-AUDIT**, required before the next RSX research-engine use.
- NEXT **STAR-SNAPSHOT-DATAFLOW-AUDIT-1**.

## WOZDUH-TIME-INDEX-PIN-1 — shared VIEW after oscillator setData (Sep 2026)

- LWC `setData` on Wozduh/RSX can fit that pane independently. Identical TimeCamera commit is a no-op, so the oscillator stayed stretched vs price.
- After DDR in full / prepend / indicators (and F2 prepend decoration), ChartAdapter force-applies canonical range+spacing+offset while `_liveUpdating`. Caps / preserve / demand unchanged.
- Remaining full zoom-out vibration stays **HISTORY-ZOOM-OUT-EDGE-1**. Operator GREEN. NEXT **ATOMIC-VOCAB-AUDIT-1**.

## WOZDUH-X-AND-CAMERA-LEAK-1 — Wozduh X + user VIEW history demand (Sep 2026)

- Cursor: Wozduh peer X is `TimelineDecoration` (full times). Extreme Bands `applyCrosshairTime` is a no-op; host stays Auto + Y. No `CROSSHAIR_ANCHORS`. RSX chrome path unchanged.
- Jump: preserve txn stays open until Boot wheel/pointer `releasePreserveTransaction`. Crossover remount is inside `_liveUpdating`. Live proof: Wozduh echo `{from: -2942}` was blocked.
- Demand: `TimeCamera.onUserViewCommit` → `ChartAdapter.setUserViewCommit` → `scheduleHistoryLoad`. Price LWC range no longer notes `userNav`. Hydration must not invent a LEFT page from a RIGHT-only pending.
- Operator: visuals good enough for strategy testing if not zoomed fully out. Remaining edge vibration → **HISTORY-ZOOM-OUT-EDGE-1**. NEXT **ATOMIC-VOCAB-AUDIT-1**.

## PRICE-SERIES-STYLE-1.1 — candles/bars/line as one priceSeries (Sep 2026)

- Toolbar: starred style glyphs one-click; `[glyph ▾]` catalog + stars. Line ⚙ color/width; `applyOptions` only. Factory `PRICE_LINE_FACTORY`; sparse `dashboard_price_style_v1`.
- One `priceSeries` handle. Style swap uses the already-painted OHLC window. Line source is Close.
- Reload removed from chrome. `/api/cache/clear` + `reloadDashboard()` remain ops/debug. Recovery stays hydration / TF / reconnect.
- Operator GREEN. Frozen at `71c929b`.

## WOZDUH-FAMILY-EYE-1 — visual-family mute on existing Wozduh visibility (Sep 2026)

- Eye left of each channel name batches `wozduh_visibility_prefs_live` for that family. Snapshot `wozduh_family_mute_snap_v1` is restore-only. Eye open/closed is derived from member checkboxes.
- Channel Boundary/Middle/Fill (and RSI split fills) stay behind the channel gear. Families: RSI close, then Volume RSI EMA5. Crossovers are not family members.
- Operator GREEN. Frozen at `b9ae83b`.

## WOZDUH-CROSSOVER-PAINT-1 — closed-bar A×B dots as presentation chrome (Sep 2026)

- Four pairs: EMA12×EMA5, VWEMA(HL2)×EMA5, VWEMA(HL2)×EMA12, VWEMA(HL2)×EMA5 channel mid. Dot Y = B.
- Go closed-bar edge trigger (equality included). History scan before forming-tip projection. One overlay, z-order above Wozduh strokes (remount after DDR). Autoscale ignore.
- Sparse `wozduh_crossover_prefs_v1`. Enabled pair sources union into existing `_neededPlotIds`. Gear opens size/shape/outline. Not VolCross / fact / tape / FeatureSpec.
- Operator GREEN. Artifact: `research/cleanup/WOZDUH-CROSSOVER-PAINT-1.txt`.

## CHART-RENDERING-FAMILY-1 — live indicator paint closed (Sep 2026)

- Operator accepted live RSX/Wozduh/price paint. Do not start `RSX-ANNOTATION-OWNERSHIP-AUDIT-1` / `RSX-ANNOTATION-PANE-HOST-1`.
- Native LWC markers remain on `line_rsx` (paint socket). Facts stay `IndicatorFactEvent` → `wire.Annotation`.
- Family already frozen: maximize, channel fills, Wozduh Auto host, hydration, pane-host crosshair, RSX Auto host.
- Closed after `01e2a7d` / docs `80ad426`.

## RSX-PANE-AUTOSCALE-OWNER-1 — pane-owned RSX Auto domain (Sep 2026)

- Bounded `[-5,105]` moved from hideable `line_rsx` to the RsxScaleLines private host. Host is seeded after DDR `setData` so LWC `firstValue()` is non-null.
- Frozen at `01e2a7d`. Artifact: `research/cleanup/RSX-PANE-AUTOSCALE-OWNER-1.txt`.

## CROSSHAIR-PANE-HOST-1 — oscillator native crosshair is pane chrome (Sep 2026)

- Removed `CROSSHAIR_ANCHORS` / oscillator `hydratedValueAtTime`. RSX/Wozduh native apply uses private chrome hosts (one-point series; historical time is chart time-scale).
- Frozen at `87fd5a8`. Artifact: `research/cleanup/CROSSHAIR-PANE-HOST-1.txt`.

## HYDRATION-OWNERSHIP-1 — prefs-first history, time-keyed plot merge (Sep 2026)

- Cold-boot Wozduh shift: visibility refetch pasted a right-aligned window at index 0.
- Law: prefs → `requestedPlotIds` → one history → canonical `times[]` → ticks; later missing plots merge by OpenTime.
- Frozen at `c254253`. Artifact: `research/cleanup/HYDRATION-OWNERSHIP-1.txt`. Audit: `WOZDUH-BOOT-HYDRATION-PARITY-AUDIT-1.txt`.

## WOZDUH-PANE-AUTOSCALE-OWNER-1 — pane-owned Wozduh Auto domain (Sep 2026)

- Bounded `[-5,105]` moved from hideable `woz_vol_rsi_ema5` to the Extreme Bands private host.
- Frozen at `1a409e9`. Artifact: `research/cleanup/WOZDUH-PANE-AUTOSCALE-OWNER-1.txt`.

## CHANNEL-SPLIT-FILLS-1 — split interior channel fills + shared boundary (Sep 2026)

- Rejected unpushed outer-fill (pane-edge) model. RSI close fills are upper↔mid and mid↔lower.
- One `boundColor` for both edge strokes on RSI close and Volume EMA5 channel. Volume keeps whole-band `fillColor`; RSI close keeps split fills.
- Frozen at `a02aa98`. Artifact: `research/cleanup/CHANNEL-SPLIT-FILLS-1.txt`.

## PANE-WORKSPACE-MAXIMIZE-1 — maximize panes inside #charts-stack (Sep 2026)

- Deleted viewport-fixed `.fullscreen-pane` overlay (`100vw`/`100vh` / `z-index: 9999`).
- `applyStack` maximize = one `minmax(0, 1fr)` track, one participating wrap, no splitters.
- Layout suppression ≠ `visible[]`. Frozen at `51272a9`. Artifact: `research/cleanup/PANE-WORKSPACE-MAXIMIZE-1.txt`.

## WOZDUH-STYLE-SECTION-1 — unify Wozduh visibility and color controls (Sep 2026)

- One `collectConfigurable` list: checkbox + color on the same row; owners stay separate.
- Channel checkbox on the composed title; nested Upper/Middle/Lower/Fill are paint-only.
- Frozen at `b55b64f`. Artifact: `research/cleanup/WOZDUH-STYLE-SECTION-1.txt`.

## WOZDUH-COLOR-OVERRIDES-1 — sparse Wozduh color prefs (Sep 2026)

- Factory colors stay in `ui_config`. User deviations in `wozduh_color_prefs_v1`.
- Reset deletes the override; fill RGB keeps factory-parsed alpha (no hardcoded 0.12).
- Paint via `applyOptions` only. No Style UI, no `setSeriesVisible`, no DAG/history.
- Artifact: `research/cleanup/WOZDUH-COLOR-OVERRIDES-1.txt`. Audit: `INDICATOR-STYLE-OWNERSHIP-AUDIT-1.txt`.

## WOZDUH-VOLCROSS-REMOVE-1 — delete discrete Wozduh cross event (Sep 2026)

- Deleted `SlotWozduhVolCross`, `detectVolCrossCode`, `WozduhBitVolCrossPair`, prev-cross Snapshot/Restore, `woz_vol_cross`.
- Removed dead `volCrossMarker` JSON readers (never filled from the DAG slot).
- No replacement event or Wozduh tape/fact.
- Artifact: `research/cleanup/WOZDUH-VOLCROSS-REMOVE-1.txt`.

## WOZDUH-NUMERIC-NAMES-1 — mathematical Wozduh vocabulary (Sep 2026)

- Replaced Pine/color/speed names with math identities (`woz_vol_rsi_ema12` / `woz_vol_rsi_ema5`, …).
- Slot indexes, demand bits, formulas, and paint colors/widths unchanged.
- One-shot visibility pref remap; no permanent old-ID aliases.
- Legacy `VolCross` kept for **WOZDUH-VOLCROSS-REMOVE-1**.
- Artifact: `research/cleanup/WOZDUH-NUMERIC-NAMES-1.txt`.


## FALCON-REMOVE-1 — retire Falcon engine (Sep 2026)

- Deleted ownerless `market/falcon.go` (FalconEngine, DetectVolCross, duplicate Wozduh).
- Removed `prevFalcon*` snapshot debris. Inlined `evaluateFalconSignalsLocked` into `evaluateTickLocked`.
- Canonical RSX/Wozduh/DAG/facts unchanged. `ApplyBacktestRSXConfig` name kept.
- Artifact: `research/cleanup/FALCON-REMOVE-1.txt`.

## FALCON-FRAME-UNWIRE-1 — remove Falcon from Frame ownership (Sep 2026)

- Deleted `Frame.falcon` / `falconSignals`, `NewFalconEngine` from `resetStreamingEngines`, and Falcon `SetRSX*` from `ApplyBacktestRSXConfig` / `UpdateRSXScanConfig`.
- Kept pin + `replayStreamingLocked` + DAG `OnConfigChange`. Did not rename `ApplyBacktestRSXConfig`.
- Deleted `FalconSnapshot` / Frame `RSXSignalLine` (zero real callers). `falcon.go` still exists.
- Artifact: `research/cleanup/FALCON-FRAME-UNWIRE-1.txt`.

## FALCON-ORACLE-REPLACE-1 — retire Falcon as test twin (Sep 2026)

- WozduhNode certifies vs a second node + frozen bar-20 fixture, not Falcon.
- RSX length/source/signal invariants moved to RSXNode tests.
- Deleted market falcon_test / falcon_cross_test / Falcon SetRSX* tests.
- Frame.falcon and ApplyBacktestRSXConfig Falcon SetRSX* still present.
- Artifact: `research/cleanup/FALCON-ORACLE-REPLACE-1.txt`.

## FALCON-LIVE-ORPHAN-STREAM-1 — stop unpublished Live Falcon extra stream (Sep 2026)

- Production ticks no longer call `FalconEngine.Evaluate` (ChartOnly or Live).
- Removed Live flags / DataBus Falcon writes / Frame ZZ-fib-geometry updates / Falcon-fed volEngine / DAG-Falcon shadow logs.
- Live unused Wozduh internal wt11/wt22 mask dropped (was shadow-only).
- Kept Frame.falcon, ApplyBacktestRSXConfig, canonical DAG/facts/chart.
- Artifact: `research/cleanup/FALCON-LIVE-ORPHAN-STREAM-1.txt`.

## FALCON-HTF-OSC-DEAD-1 — delete unread HTF Falcon oscillators (Sep 2026)

- Audit: `FALCON_AUDIT_GREEN_RETIREMENT_PATH_FOUND` (`research/cleanup/FALCON-CONSUMER-MIGRATION-AUDIT-1.txt`).
- Deleted `evaluateHTFOscillators` and `HTFState` RSX/Wozduh floats. Deleted `mtf_oscillators_test.go`.
- Kept `BuildHTFNavigatorLayer`, tracker Update/Prefetch, Frame Falcon, `ApplyBacktestRSXConfig`.
- Did not migrate values to DAG. Did not start Live orphan stream cleanup.
- Artifact: `research/cleanup/FALCON-HTF-OSC-DEAD-1.txt`.

## FRACTAL-MARKER-SSOT-1 — retire unused RSX fractal scanner APIs (Sep 2026) GREEN / FROZEN

- Production owner was already `FractalFactsAt` → `IndicatorFactEvent` → `Frame.rsxFractalFacts`.
- Deleted unused `ScanRSXMarkers`, `RSXHitAtDisplayBar`, `RSXLabelAtDisplayBar`, `scanRSXFractalHits`, `rsxFractalHitAtDisplayBar`.
- Kept `fractalHitAtPivot` / `factFromFractalHit` kernel, `RSXMarkerHit` for TV `scanRSXTVHits`, projector, annotations, navigator, trade-marker wire.
- Artifact: `research/cleanup/FRACTAL-MARKER-SSOT-1.txt`. Untracked MARKER-OWNERSHIP-AUDIT-1 is evidence, not this freeze.

## SCORE-WIRE-1 — remove legacy ScoreDecision wire fossils (Sep 2026) GREEN / FROZEN

- Deleted `ScoreDecision` / `ScoreFactor` / `ActionType` (`BUY`/`SELL`/`WAIT`) and `decision/score_types.go`.
- Removed empty `ScoreDecisionForTelemetry` / `closedBarTelemetry.score` and zeroed `/api/state` + WS tick score fields.
- Kept DECISION-CONTRACT-1 (`ApplyDecision` / `ForecastEvidence` / `DecisionSpec` / `DirectionalIntent`). Did not rename DirectionalIntent. Did not add TradeIntent / ExecutionPolicy.
- Live import DAG is `exchange → market → server/web`. Research opinion is `forecast → decision → decisionresearch`.
- Artifact: `research/cleanup/SCORE-WIRE-1.txt`. Untracked SCORE-WIRE-CONSUMER-AUDIT-1 is evidence, not this freeze.

## SOCKET-CLEAN-1 — delete unused execution package and ScoreEngine husk (Sep 2026) GREEN / FROZEN

- Deleted `execution/` (`RiskManager` / sizing had no importer). Deleted `ScoreEngine`, `DefaultScoreEngine`, unused `ScoreDecision` methods.
- Kept DECISION-CONTRACT-1 (`ApplyDecision`). Kept `ScoreDecision`/`ScoreFactor` on the wire until SCORE-WIRE-1. Kept `strategy/doc.go`.
- Law: Decision contract ≠ Score engine ≠ Strategy Book ≠ ExecutionPolicy. Did not rename DirectionalIntent. Did not add ExecutionPolicy.
- Artifact: `research/cleanup/SOCKET-CLEAN-1.txt`.

## QDRANT-REMOVE-1 — retire unused vector database subsystem (Sep 2026) GREEN / FROZEN

- Deleted Falcon-era `vector_db/` (Qdrant client wrappers, `ReportSnapshot` 6-float packing, unused fractal/trade upsert). No final consumer.
- Removed `github.com/qdrant/go-client`. `go mod tidy` dropped the gRPC stack pulled only by that client; `modernc.org/sqlite` correctly moved to a direct require (already used by `data/`).
- Brain3, FeatureTape, `/api/history` DAG replay, Falcon Live/HTF: untouched.
- **ANALOGUE-MEMORY-RESEARCH-1** parked (microscope → optional neighbour facts → infra only if needed). Not a production socket.
- Artifact: `research/cleanup/QDRANT-REMOVE-1.txt`. Do not mix untracked `ARTIFACT-INDEX-AUDIT-1.txt` / `QDRANT-CONSUMER-AUDIT-1.txt` into this freeze.

## INDEX-FOREST-1 — exclude generated artifacts from agent indexing (Sep 2026) GREEN / FROZEN

- `.cursorignore` only (`1b03f00`). ~2.01 GiB venv/tapes/OOF/CatBoost/work/`history.db` hidden from index; bytes kept. `research/` not globally ignored.
- No deletion, no `.gitignore` edit, no runtime change. Artifact `research/cleanup/INDEX-FOREST-1.txt`.
- Untracked leftover: `research/cleanup/ARTIFACT-INDEX-AUDIT-1.txt` — do not mix into Qdrant; Git policy for research audit reports is a later decision.

## PRE-STRATEGY-CLEAN-1 slice 1 — Falcon-era backtester amputated (Sep 2026) GREEN / FROZEN

- Deleted Backtest/Stats tabs, `/api/backtest/run|stop`, `BacktestEngine`, Falcon `RunStreamingReplay` packing, backtest FE pipeline/store.
- Kept live history (`ReplayClosedBarsMasked` / DAG / `/api/history` columnar) as truth/fact replay. No policy simulator yet.
- Neutral trade accounting was empty sockets — nothing extracted.
- SLICE-1-FINISH: removed proven debris (dead CSS/LS/`isBacktest*`/store trade methods) and orphan `/api/history/chunk` + `server.ChartPoint`. `ApplyBacktestRSXConfig` kept. Artifact `research/cleanup/PRE-STRATEGY-CLEAN-1-SLICE-1-FINISH.txt`.

## SCALE/TIMELINE test-forest cleanup (Sep 2026) ✅

- Deleted diagnostic `scale_blank_price_diag_test.js`. Kept ownership-law scale + timeline tests. Kept `[FEGap]` / `[HealProbe]`. Deleted volume-ingest canvas.

## TIMELINE-RECOVERY-STATE-1 — FE recovery current-state handshake (Sep 2026) ✅

- Local distrust starts recovery; Master bool decides wait vs replace; recovery ends in `replaceMonolith`.
- Wire: welcome `timeline_state` once; `timeline_state_request` on an open socket; no echo on TF subscribe.
- Live 2026-09-16 16:26 +08: Binance WS drop → Master heal → FE `[FEGapRecovered]` generation=2, tip `deltaSec: 0`, no stalled badge.
- Frozen. Do not reopen FE recovery / native gap repair except a real regression.

## SCALE-GESTURE-OWNERSHIP-1 — Y-axis first-drag snap (Sep 2026) ✅

- Command: UI/prefs → `applyBinding` → LWC. Observation: native axis gesture → prefs/UI only (`syncPanePrefsFromChart`).
- `paintCandles` does not `ScaleController.applyAll()`. No drag flags, no `manualRange` persistence, TimeCamera untouched.
- Frozen. Do not reopen ScaleController except a real regression.

## VOLUME-SOURCE-ARBITRATION-1 STEP 2 — futures BaseVolume v1 (Sep 2026) ✅

- REST-family SSOT with 1m additive integrity. 18 REST_15M_PARENT, 2 REST_1M_RECONSTRUCTION (2024-10-28 20:15/20:45).
- Identity `volume-truth:futures-base-v1`. Digests in `research/volume/volume-truth-futures-base-v1.json`.
- Verdict **VOLUME_SSOT_GREEN_V1**. Next (not started): WOZDUH-TRUTH-1.

## TP-STOP-INFORMATION-FORK-1 — locked binary probe (Sep 2026) ✅

- Spec `888c103b…` frozen before audit. Inner resolved train ≥1145. N*=65/78/155/83. Python≈Go binary parity passed.
- Pooled binary OOF logloss 0.632 vs prior 0.631 (Δ −0.001). Only 2023 beats the prior. Verdict **FACT_GAP_SUPPORTED**. Next: TP-STOP-FACT-GAP-1.

## SETUP-PROBABILITY-DECOMPOSITION-1 — a vs q (Sep 2026) ✅

- Frozen OOF `72bb757e…`. a ranks TIMEOUT out 4/4 (STRONG_RESOLUTION). q resolved-only 50% TP rate 32.5%→34.0%; pooled binary logloss **loses** to causal resolved prior (−0.004).
- Spearman ρ(a,q)≈0.41. q_undefined=0. Verdict **FLAT_Q**. Result `9c068648…`. HARD STOP. Consumed by TP-STOP-INFORMATION-FORK-1.

## SETUP-QUALITY-CURVE-1 — fold-local P(TP) ranking (Sep 2026) ✅

- Frozen OOF `72bb757e…` (4227). Score P(TP_FIRST); fold-local top-X%; ceil coverage.
- Product region: TP better 4/4 at 50/30/20; STOP lower 0/4 at 50/30; TIMEOUT lower 4/4. Pooled 100% TP/STOP/TO = 27.5/57.1/15.4%; 50% = 32.0/62.2/5.9%.
- Verdict **TIMEOUT_FILTER_RANKING**. Result digest `beb5d25e…`. HARD STOP. Consumed by SETUP-PROBABILITY-DECOMPOSITION-1.

## BRAIN3-METALABEL-1 — Spec1 causal OOF (Sep 2026) ✅

- Hypothesis `MetaLabelCatBoostSpec1` on SETUP-DATASET-1 (66) + SETUP-VALIDATION-1. Inner tails compiled (min inner train 1355). N* = 258/231/328/259 (not the 1000 cap).
- Official `brain3-oof-logits-v1` 4227 rows. Dataset digest `a87f4d1a…`. Spec digest `df6b9856…`. OOF digest `72bb757e…`.
- Pooled OOF logloss 0.882 vs causal prior 0.963 (Δ 0.081). Fold-0 train n=2413 (compiled), not the 2417 never-val prefix.
- HARD STOP. Consumed by SETUP-QUALITY-CURVE-1. Do not retune CatBoost.

## BRAIN3-FOUNDATION-1 — isolated learner socket (Sep 2026) ✅

- `brain3` consumes SETUP-DATASET-1 (6644×66) + SETUP-VALIDATION-1 compiled folds. Schema TP/STOP/TIMEOUT. OOF val 1083/1084/1042/1018; train-only 2417; holdout 0.
- Portable CatBoost eval moved to `ml` (width-generic). Feature-65 fixture. No archive fit.
- HARD STOP. Consumed by BRAIN3-METALABEL-1.

## SETUP-DATASET-1 — DEV join matrix (Sep 2026) ✅

- Exact At join: FeatureTape2[64] + copied STOP-2 `ROverATR15` + `AnchorAgeBars`. Width 66. Wall and validation digests embedded. `MaxCandidateAt < 2026-01-01` hard fail.
- Archive: DEV source 6652 / usable labels 6644 / final N=6644 (`FEATURE_NOT_READY=0`). HOLDOUT 752/750 excluded. OOF val n unchanged (1083/1084/1042/1018). ContentDigest `a87f4d1ade50600b7f578afbd9d4025d4cdedd03ef36ae9727121d7981e68da0`.
- HARD STOP. No CatBoost.

## SETUP-VALIDATION-1 — event-scale H=72 walk-forward (Sep 2026) ✅

- Same compiler seam; 365d × **4 OOF folds (~2022–2025)**; wall = `DefaultResearchHoldoutStartAt` (2026-01-01), hashed in `DataSplitPolicy` + `ValidationPlan` identity. Defaults mint new identities. 2026 HOLDOUT usable n=750 (source 752). No holdout class rates.
- HARD STOP. SETUP-DATASET-1 consumed this geometry. No CatBoost.

## SETUP-TARGET-1 / SETUP-LABELSET-1 — LONG +2R baseline labels (Sep 2026) ✅

- Identity: LONG 50-cross, S0±0.15 ATR15, +2R, H=72. Labels from STOP-2 assignments. **MOVE-POTENTIAL +2R MATCH required.**
- HARD STOP. No CatBoost / Dataset / ValidationPlan / SHORT. Year UTC table for the next chapter.

## MOVE-POTENTIAL-1 — R-space on frozen STOP-2 (Sep 2026) ✅

- Descriptive: +2ATR/+1R/+2R/+3R buckets, two MFE clocks, time-to-MFE CDF, continuation P(2R|1R)/P(3R|2R). LONG≠SHORT pooled. No EV.
- Review: H=72 retained; **+2R earned as first mature-move hypothesis.** Stop/buffer not redesigned from MFE_full_H gap.

## STRUCTURAL-STOP-2 — S0 wick + 0.15 ATR15(entry) (Sep 2026) ✅

- Wick = latest causal OHLC Williams k=2 (`ConfirmedAt ≤` 50-cross). RSX is ignition only. Execution stop = S0 ± **0.15 × Canonical ATR14 on 15m at entry** (visual freeze vs 0.10/0.20; not a hit-rate scan). S1 parked. H=72. Overlay paints `stop` (red) and `wick` (grey).
- **NO TARGET SELECTED.** HARD STOP after overlay sanity. Next: MOVE-POTENTIAL-1 in R-space. No CatBoost / SETUP-TARGET-1.

## STRUCTURAL-STOP-1 — 50-cross fractal invalidation (Sep 2026) ✅

- v0: last confirmed `rsx_fractal_pivot` (LOW/HIGH), stop = AnchorAt bar Low/High, H=72. No ATR stop, no age cap, no buffer. Overlay consumes assignment JSON. **NO TARGET SELECTED.**
- Archive: LONG VALID 6916 / INVALID 488 / NO_STRUCTURE 0. Median R ≈ 2.14 ATR15 (not ~4). +2 ATR ≈ 0.94R median. MFE_full_H > MFE_before_stop (stop often precedes later move).
- HARD STOP. Human review of 30 even LONG samples (`[` / `]`). Do not freeze +2R or train CatBoost.

## CANDIDATE-GEOMETRY-1 — event-conditional path geometry (Sep 2026) ✅

- Four atoms × both sides; ignition `age==0`; TV=`ConfirmedAt`; zone-exit from Tape2 RSX series. Canonical `EvaluateBarriers` on explicit 15m-close ± k,2k v. v = ATR14 15m or last-closed native 1h. H=72, R=2, k∈{1,2}.
- MFE/MAE over full H; 1m dual-hit; no TargetSpec winner; no CatBoost. Archive two-run report bit-matched. **NO TARGET SELECTED.**
- HARD STOP. Next: human review, then at most ONE setup-target hypothesis.

## SIGNAL-DIAGNOSTICS-C — read-only CatBoost OOF ranking autopsy (Sep 2026) ✅

- Frozen logits only. `D` tails at 50/20/10/5/2/1%. `q` is β=1 readout of `D`. CatBoost OOF folds for stability. `du=1/dr=8` EU-band autopsy via existing causal projection. Predeclared RSX/TV/50-cross baselines. No model, ticket, SHAP, UI, or eligibility.
- **MIXED:** bear elite ranks better than population; bull elite inverts and is fold-unstable. TIMEOUT ~2%. Isolated TV/50-cross present=1 ≈ coin-flip on Target C.
- HARD STOP. Next: candidate-event discussion, not a new fit.

## DECISION-RESEARCH-C — causal projection + frozen DecisionContract on CatBoost OOF (Sep 2026) ✅ frozen `018309b`

- Gate A: native `catboost-oof-logits-v1` door; fold-local `fit_temperature` / `build_rank_reference` / `project_forecast` on decision TRAIN; project TRAIN and VAL with the same β/rankRef.
- Gate B: `ResearchDecisionValidationPlanC` + existing compiler; TargetH=72; decision span 8640 (not CatBoost 17568). Formats `decision-validation-plan-c` (DV2C) and `decision-research-c` (DR2C) because V1 source fields name forecast evidence.
- Gate C: existing 9×9 selector (`train_select_one; validation_evaluate_selected_only`), per-fold Go Run (overlapping trains cannot share one projected array). No global recipe/evidence. No CatBoost retrain. Holdout sealed.
- Canonical logits `71213ef705dc390ee7d551695c1fc9c275044dab4625b86f8a6176fbc67c96ad`. Plan-C `54f349437d3f27a73a8399dd34b6a6d7a0a7e8298d955ae7cf3d4ad771c31d38`. Research-C `5d6b4e31dd74ee440e37c9f208467b442b17d607e10f4a2878f6e834ac307f12`. `eligible_for_finalization=false` (pooled U=−664, 1/4 positive). Two complete runs bit-matched.
- HARD STOP. Do not start FINALIZATION-C. Next hypothesis may trigger RESEARCH-WINDOW-1.

## CATBOOST-BRAIN-1 — first certified OOF-MATRIX-C CatBoost consumer (Sep 2026) ✅ frozen `cecc5a3`

- Gates A–C: CatBoostSpec1 + `SplitCausalTail` FitPlan; vendor JSON → Go `portable-catboost-v1`; four-fold inner MaxIterations / Go prefix logloss / fresh outer N; official Go OOF logits.
- Python is `CatBoost.fit` only. Class map UP/DOWN/TIMEOUT = 0/1/2. Inner tail end = `NextBarOpen(last outerTrain At)`. No scaler, class weights, eval_set, holdout, final development model, or Brain registry.
- Canonical OOF-MATRIX-C `6793d8fe01a8533fc20ec372801b4c864396adde0c493aaeb9f3eed107c8e4e7`. Selected N `[97, 150, 286, 182]`. OOF logits ContentDigest `71213ef705dc390ee7d551695c1fc9c275044dab4625b86f8a6176fbc67c96ad` (70264 rows). DETERMINISM_PROVEN. Artifacts under gitignored `research/catboost/`.
- Consumed by DECISION-RESEARCH-C. Do not reopen CatBoostSpec1.

## OOF-MATRIX-C — Brain V2 certified X/y/fold socket (Sep 2026) ✅ frozen `307b5e8`

- Native `GenerateOOFMatrixFromTape2`; shared `assembleOOFMatrix` / JSONL writer with V1. Format kept `oof-matrix-v1` (generic width). Class order: UP_FIRST, DOWN_FIRST, TIMEOUT.
- Development-only matrix: Dataset-C trainable `[0:DevelopmentEndIndex)`. Holdout and H=72 seam absent. No CatBoost, logits, scaler, or holdout eval.
- Canonical snapshot: 221058 rows; ContentDigest `6793d8fe01a8533fc20ec372801b4c864396adde0c493aaeb9f3eed107c8e4e7`.
- Next: CATBOOST-BRAIN-1 (`cecc5a3`). Do not reopen this socket.

## DATASET-C + VALIDATION-PLAN-C — Brain V2 population and H=72 geometry (Sep 2026) ✅ frozen `151e530`

- Native `BuildResearchDatasetFromTape2`; shared exclusive partition with V1. `ResearchRow2` keeps `FeatureVector2`. In-memory only.
- `ResearchValidationPlanC()` + existing `CompileValidationPlan` on trainable `At[]`. TargetH from Target C. Policy: holdout wall unchanged, span 17568, MinTrainRows 35040 observations, ExtraGapBars 0.
- Next when asked: OOF-MATRIX-C. Do not start it here.

## LABEL-SET-C — Brain V2 native Tape2 labels (Sep 2026) ✅ frozen `ce3e542`

- Native `GenerateLabelSetFromTape2` reads `feature-tape-v2`. Canonical core `buildLabelsFromCandidates` is tape-format agnostic. V1 `GenerateLabelSet` still opens `feature-tape-v1` only as a legacy door.
- Target C (H=72, U=L=2.0). Format `label-set-v2`. New artifact slot. No Dataset-C, validation, OOF, CatBoost, or holdout.
- Next when asked: RESEARCH-DATASET-C / VALIDATION-PLAN-C preparation. Do not start it here.

## FEATURE-TAPE-2 — Brain V2 sensory runtime + feature-tape-v2 (Sep 2026) ✅ frozen `61d5ca0`

- `FeatureRuntime2` one-pass native 15m/1h/4h; `DumpFeatureTape2(FeatureSpec2, …)`; format `feature-tape-v2`.
- V1 FeatureEvaluator/tape-v1 unchanged. No labels, CatBoost, or live host.
- Next when asked: LABEL-SET-C. Do not start it here.

## FEATURE-SPEC-2 — 64-feature causal input contract (Sep 2026) ✅ frozen `0c54848`

- Exact ordered 64 FeatureIDs, Target C (H=72, U=L=2.0), q=18, analysis:v2 RSX14/signal14, named pattern templates, native 1h/4h join, structured HistoryDemand.
- Does **not** generate FeatureTape-v2, labels, CatBoost, or holdout. Frozen v1 tape/target/plan identities unchanged.
- Next when asked: FEATURE-TAPE-2. Do not start it here.

## DECISION-RESEARCH-1 — frozen 9×9 selector (Sep 2026) ✅ frozen `789ddcd`

- Train selects one DecisionSpec or `ABSTAIN_BASELINE`; validation evaluates that one result. `decision.ApplyDecision` is the only decision brain. Target-space TotalUtility; no PnL/execution/holdout/final spec.
- Canonical development run: all four folds selected baseline; `eligible_for_finalization=false`. Valid frozen negative experiment. Do not densify the grid. Do not start FINAL-DECISION-SPEC-1 unless eligible and explicitly asked.

## DECISION-CONTRACT-1 — runtime decision language (Sep 2026) ✅ frozen `b7a76b4`

- `decision.ApplyDecision`: ForecastEvidence + DecisionSpec → UP_INTENT/DOWN_INTENT/ABSTAIN. Target-space EU, independent rank gate. No selector, folds, metrics, execution, or holdout.

## DECISION-VALIDATION-PLAN-1 — decision-research geometry (Sep 2026) ✅ frozen `a0da055`

- Evidence `At[]` only into existing `CompileValidationPlan`; fresh `decision-validation:walk-forward-v1`; same sealed wall + TargetH; 4×90d val; MinTrainRows 35040.
- Not performance. Execution timing / decision research / holdout not started.

## OOF-FORECAST-EVIDENCE-1 — decision-development evidence (Sep 2026) ✅ frozen `124f273`

- `research.evidence`: `oof-forecast-evidence-v1`; OOF logits → existing frozen recipe; matrix target-law witness; numerical Python/NumPy provenance; MATCH does not reenact projection or load rank.
- Not end-to-end evaluation. DECISION-VALIDATION-PLAN-1 is frozen `a0da055`. Decision research / HOLDOUT-EVAL not started.

## FORECAST-BUNDLE-1 — executable forecast contract (Sep 2026) ✅ frozen `a9e1228`

- `research.bundle`: `forecast-bundle-v1`; feature_plan_digest + target_digest law bind; portable raw logits; existing recipe projector; type-state feature bind.
- Holdout fork documented, not chosen. Next when asked: do not start holdout or decision research here.

## FINAL-MODEL-FIT-1 — all-development base model (Sep 2026) ✅ frozen `9cb03f5`

- `research.finalfit`: recipe→logits→matrix provenance; reuse `fit_fold_model` on all OOF-matrix rows; `final-base-model-v1`.

## RECIPE-FREEZE-1 — forecast composition (Sep 2026) ✅ frozen `c2d278a`

- `research.recipe`: tiny `forecast-recipe-v1`; load without OOF logits; independent P and rank projection.

## RANK-1 — exact empirical directional rank (Sep 2026) ✅ frozen `cc49528`

- `research.rank`: raw `D = UP − DOWN` on frozen `oof-logits-v1`; exact sorted sample; midrank step CDF; signed rank `2u−1`; `empirical-rank-v1`.
- Sibling of CALIBRATION-1: no β, no `research.calibration` import. Runtime gate is Python/NumPy only.

## CALIBRATION-1 — global inverse temperature (Sep 2026) ✅ frozen `4c8c08e` + `b550613`

- `research.calibration`: one `β` on all OOF logits; `temperature-calibration-v1`; sibling of RANK-1.
- L-BFGS-B `ftol` is explicit in CalibrationSpec (SciPy 1.13.1 default made a resolved rule). Logic version not bumped.
- Reuses `read_oof_logits`. Runtime gate is Python/NumPy/SciPy only.
- MODEL-FIT-1 remains frozen `0d60270` + `29cb928`.

## MODEL-FIT-1 — train-only OOF logits (Sep 2026) ✅ frozen `0d60270` + `29cb928`

- Python `research.modelfit`: pinned `model-fit:multinomial-logistic-v1`, train-only scaler+logistic, validation-only `decision_function`, `oof-logits-v1` logits only.
- Runtime pin includes SciPy (L-BFGS provenance). SciPy is not part of `ModelSpecDigest`. Logic version not bumped for the pin completion.
- Consumes frozen OOF-MATRIX-1 `d749042`. No metrics, no calibration, no holdout.
- Next when asked: CALIBRATION-1. Do not start it here.

## OOF-MATRIX-1 — development-only interchange (Sep 2026) ✅ frozen `d749042`

- `forecast.GenerateOOFMatrix` writes `oof-matrix-v1` JSONL: legal development prefix, no seam, no holdout, raw canonical X/y, matrix-local fold ranges, existing tape/label provenance, ValidationPlan identity, OOF ContentDigest.
- VALIDATION-PLAN-1 remains frozen `0737c59` / docs `45155eb`.
- Next when asked: MODEL-FIT-1. Do not start it here.

## VALIDATION-PLAN-1 — outcome-blind walk-forward geometry (Sep 2026) ✅ frozen `0737c59`

- `forecast.CompileValidationPlan` packs four 17568-bar 15m windows backward from the holdout causal edge. Rules-only identity `validation:walk-forward-v1`. Binding in `market.ResearchValidationPlan` (TargetH from TargetSpec).
- Frozen. Do not reopen packing.

## RESEARCH-DATASET-1 — tape + LabelSet consumption (Sep 2026) ✅ frozen `f311203`

- `forecast.BuildResearchDataset` opens both artifacts, checks all three tape identities + exact MarketKey + TargetDigest, locksteps `At[i]`, partitions eligibility. In-memory `ResearchRow` only.
- Provenance, lockstep, fail-closed mutations, eligibility partition, feature-copy immunity. No dataset file, no statistics.
- Next when asked: VALIDATION-PLAN-1. Do not start it here.

## FEATURE-TAPE-RSX-REGEN-1 — analysis:v2 tape (Sep 2026) ✅

- Regenerated four-column FeatureTape via frozen `market.DumpFeatureTape`.
- First dump incorrectly used chart continuous-contract (spot from 2017). **Rejected.** Canonical tape starts at USD-M listing genesis (`BinanceFuturesGenesisMs`).
- AnalysisLogicVersion `analysis:v2`. Consumed by RESEARCH-DATASET-1.

---

## RSX-TV-ONE-BRAIN-1 — one Everget transducer (Sep 2026) ✅ frozen `4688160`

- `indicators.RSTVState.UpdateClosed` owns `rsx_tv_div` and `rsx_tv_pivot`. Deleted windowed/prefix reconstructors.
- AnalysisLogicVersion `analysis:v2`. UI Bull/Bear match TradingView. `TV-BULL-QUARANTINE-1` closed.
- Do not reopen RSX/Everget unless a real regression. **FEATURE-TAPE-RSX-REGEN-1** closed.

---

## LABEL-SET-1B — pinned finer dual-hit resolution (Sep 2026) ✅ frozen `8e88844`

- `TargetSpec.FinerTimeframe` is identity (`omitempty` keeps exclude TargetDigest = 1A).
- One primary walker; `resolveFinerDualHit` only on primary `DUAL_HIT` + `resolve_finer_history`.
- Same-family finer MarketKey; `NextBarOpen` tiling; no TF fallback. Research pin: 15m→1m.
- v2 LabelSet: `label:first-passage-finer-v1`, `FinerSourceDigest` of consulted bars, `FinerWindowCount` = attempts.
- Deferred: **TARGET-RESOLUTION-2** (separate 15m→1s TargetSpec). Kill-check GREEN. Do not reopen.

## LABEL-SET-1A — causal first-passage labels (Sep 2026) ✅ frozen `690d0be` + `1433626`

- Immutable JSONL `label-set-v1`. Logic `label:first-passage-primary-v1`. One row per FeatureTape row.
- ATR source `[init | candidates]` must be `NextBarOpen`-contiguous else REFUSE. `ATRSeries` stops at last candidate. Future-path gap → `PRIMARY_GAP`.
- Barriers freeze at `t`. Scan starts `t+1`. High/Low first-passage. Consumed label source is `[0 .. i+H]` inclusive.
- `market.DumpLabelSet` is Kline conversion only. Next when asked: **LABEL-SET-1B**.

## ATR-TRUTH-1 — canonical ATR (Sep 2026) ✅ frozen `84124a0`

- `indicators.ATR` law `atr:wilder-rma-first-tr-v1`. `ATRSpec` + `UpdateClosed` + `ATRSeries`. `CalculateATR` deleted.
- Kill-check GREEN. Do not reopen ATR unless a consumer regression.
- `TargetSpec.ATR` is `indicators.ATRSpec`. Next when asked: **LABEL-SET-1A**.

## FEATURE-TAPE-1B — immutable feature tape (Sep 2026) ✅ frozen `6715718`

- JSONL `feature-tape-v1`: header / row / footer. `forecast` writer/reader; `market.DumpFeatureTape` O(N) Fill dump.
- Identities: PlanDigest (semantics), SourceRangeDigest (consumed OHLCV range), ContentDigest (file integrity).
- Storage kill-check GREEN. One writer per final path (rename not race-safe). Do not re-audit.
- Next: **LABEL-SET-1A** after ATR-TRUTH-1.

## FEATURE-TAPE-1A — trusted feature vectors (Sep 2026) ✅ frozen `b88bcd2`

- `market.FeatureEvaluator` reads Jurik slots + TV facts. Four FeatureIDs only. Persistent `rsxForecastDemand`.
- Parity: hydrate prefix vs live-style closed ticks, `Float64bits` every Ready bar. Fill 0 allocs/op.
- Kill-check GREEN. Do not re-audit unless a later regression falsifies the contract.

## FORECAST-SPEC-1 — evidence→probability contracts (Sep 2026) ✅ frozen `5afabfc` + `0ed000d`

- New `forecast/` package: identities and laws only. No FeatureTape, model, Python, or live inference.
- `0ed000d`: `FeatureHistoryBars` (not fake complete reconstruction history); deleted unused `Digest.IsZero`, `FeaturePlanFiller`, `FillSource`.
- Next: FEATURE-TAPE-1A frozen; FEATURE-TAPE-1B done. **LABEL-SET-1** when asked.

## MICRO-IDLE-1 — residual 5s–45s cost (Aug 2026) ✅ closed, not implemented

- Read-only measure (`TestMicroIdle_ResidualCostVsOldAnalytics`): idle ChartOnly, no micro charts.
- 1200 1s parents: reducer-only ≈ 5µs/parent; reducers + unused Frame ticks ≈ **6µs/parent**; 6000 forming / 505 closed child ticks; unused Frames stay analytical-0.
- Same path with `RSXWorkAll` is only ~2.4× because remaining cost is OHLCV + empty DAG skip, not Jurik.
- Production rate is one 1s parent per wall-clock second → ~6µs CPU/s. **Not worth a reducer lifecycle.**
- Next: **#76 ScoreNodes**.

## DAG-DEMAND-1 — per-TF RSX analytical demand (Aug 2026) ✅ frozen `0837c77`

- Per-Frame mask `NeedRSXCore|NeedRSTV|NeedRSFractal|NeedRSZZ` = WS plots ∪ facts ∪ Live Core (`validateDAGShadowLocked` Jurik). ChartOnly unused 1s–45s: all bits 0; OHLCV stays on.
- WS `facts *[]string`: omitted/null = all families; `[]` = none. Visibility checkboxes send consumption intent only (no Jurik POST).
- Wake: closed bars only; one Jurik rebuild per transaction; family wake uses live retained RSX if Core stayed on. Sleep NaNs Core slots; facts are not deleted.
- Two ZigZags remain separate. Wozduh mask untouched. HTTP history independent.
- Next: **#76 ScoreNodes**. MICRO-IDLE-1 closed (measured residual negligible).

## WOZDUH-ACTIVE-1B — persistent live Wozduh demand (Aug 2026) ✅ frozen `1b724ef`

- Per-Frame mask = WS client union OR proven internal demand. ChartOnly internal = 0. Live internal = VolBase|Wt11|Wt22 (`validateDAGShadowLocked` woz_fast/slow). VolCross is not mandatory.
- Nil/empty live `plotIDs` = `WozduhMaskAll`. Sleep NaNs outputs immediately. Wake uses a temp `WozduhNode` over retained closed bars (`dagHistoryCap`), installs only newly activated fields, then SaveState.
- `clientsMu` is released before the Frame lock. Disconnect / TF change recomputes that Frame’s union.
- Measured streams/update: ALL=18, default-visible=6, Live unused=4, ChartOnly unused seconds TFs=0.
- `chart_cache` `finiteOrZero` is not live-mask packing: it maps warmup NaN→0 on `ReplayClosedBars` (compute-all) for legacy JSON history only. Live chart truth is columnar + WS; `/api/state` Plots omit non-finite. Left unchanged (not a demand source).
- Next when asked: **#76 ScoreNodes**. Not DAG-DEMAND / MICRO-DEMAND / further Wozduh polish.

- Per-Frame mask = WS client union OR proven internal demand. ChartOnly internal = 0. Live internal = VolBase|Wt11|Wt22 (`validateDAGShadowLocked` woz_fast/slow). VolCross is not mandatory.
- Nil/empty live `plotIDs` = `WozduhMaskAll`. Sleep NaNs outputs immediately. Wake uses a temp `WozduhNode` over retained closed bars (`dagHistoryCap`), installs only newly activated fields, then SaveState.
- `clientsMu` is released before the Frame lock. Disconnect / TF change recomputes that Frame’s union.
- Measured streams/update: ALL=18, default-visible=6, Live unused=4, ChartOnly unused seconds TFs=0.
- Next when asked: **#76 ScoreNodes**. Not DAG-DEMAND / MICRO-DEMAND.

## WOZDUH-ACTIVE-1A — masked stateless Wozduh history replay (Aug 2026) ✅ frozen `2cd4ca4`

- `/api/history` derives a fixed Wozduh compute mask from requested plot IDs. Same klines/warmup; unused streams do not Update.
- `ReplayClosedBars` remains compute-all.

## WOZDUH-WIRE-1 — subscribe only requested Wozduh plots (Aug 2026) ✅ frozen `0c2ecce`

- Visibility checkboxes → subscribed scalar plot IDs (channels expand to up/mid/dn). No second Subscribe UI.
- History `slots` + per-WS-client live tick filter. DAG still computes all atoms.
- Enable: subscribe → fetch current window → `updatePlots` → one `setData` → reveal. `woz_slow` stays subscribed while hidden (WOZDUH-OWNER-1).

## RSX-VISIBILITY-1 — independent RSX fact visibility (Aug 2026) ✅ frozen `749912f`

- Deleted `div_method` and `show_pivots`. Five FE flags (all default ON, no migration): `show_tv_div`, `show_tv_pivot`, `show_zz_div`, `show_fractal_div`, `show_fractal_pivot`.
- TV facts ungated from UI selection. Paint filters by annotation `source` only. Compositor key: revision + `visibilityMask` + `line_rsx` series. Visibility is not in the RSX fingerprint.
- Visibility does not define factual existence. Next when asked: WOZDUH-ACTIVE-1, not ScoreNodes.

## RSX-SIGNAL-3 — fractal facts, not L/LL/S/SS (Aug 2026) ✅ frozen `c856fef`

- Salvaged `scanRSXFractalHits` / `CheckClassicDivergence`. Published `rsx_fractal_div` (`class_a`/`class_b`/`class_c`) and `rsx_fractal_pivot`.
- Class C was documented but never assigned; classifier now returns it (new price extreme + oscillator double top/bottom). Hits carry Class at detection time (old LL/SS collapsed A vs C).
- `FractalFactsAt` is confirm-bar only (O(lookback)); not a prefix rescan. Not gated on `div_method`. Menu unchanged.

## FALCON-SCORE-CLEAN-1 — delete write-only Falcon divergence scoring (Aug 2026) ✅

- Deleted `SmartDivergenceEngine`, `AnalyzeWithRSX`, `DivSignal`, `Frame.divSignal`, Frame `orangeRsi`.
- Kept `FalconEngine.Evaluate`, HTF Falcon numbers, DAG ZigZag, Frame ZigZag (fib/geometry), TV/ZZ facts and fractal scanners.
- Surgical edits in `indicators/divergence_rsx.go`; did not delete that file.

## SLOT-CLEAN-1 — compact dead DAG slots (Aug 2026) ✅

- Removed `SlotDivScore`, `SlotDivState`, `SlotMicroDivScore`, `SlotTotalScore`. Later slots renumber via iota. No aliases.
- `SlotCount` is live layout only. HistoryBus width follows `SlotCount`. `LongScore` stays 0 with no fake slot to poison.

## LEGACY-SCORE-CLEAN-1 — remove dead DAG score chain (Aug 2026) ✅

- Deleted `MicroPatternNode` and `ScoreNode` from `newDAGRunner`. No parked helpers, no `rsx_micro` facts.
- `SlotMicroDivScore` / `SlotTotalScore` had no DAG writers. Compacted in SLOT-CLEAN-1.
- Falcon / `SmartDivergenceEngine` scoring later deleted in FALCON-SCORE-CLEAN-1.

## RSX-SIGNAL-2B — remove obsolete ZigZag divergence meaning (Aug 2026) ✅

- Deleted `DivergenceNode` and SlotDivState / SlotDivScore consumers. No adapter. Facts stay `rsx_zz_div` only.
- ScoreNode / MicroPatternNode removed later in LEGACY-SCORE-CLEAN-1.
- Slot iota not compacted (`SlotDivScore` / `SlotDivState` are holes). `ann_rsx_div.Slot` → `SlotJurikRSX` (pane ownership; not DivState).
- Not fractal, menu, or ScoreNodes.

## RSX-SIGNAL-2A.1 — ZZ plumbing / live annotation skip (Aug 2026) ✅

- **Frozen** with 2A at `39d6f78`. Idle LIVE a bit cooler. Do not reopen one-walk / collector / revision gate.
- One closed-bar DAG walk (`ReplayClosedBars`) produces Hist + `rsx_zz_div`. No second ZigZag/Jurik pass.
- `ZZDivFactCollector` samples RSX at confirm via `Hist.Get` lookback (not session `ValueAtBar`), then stores `{AnchorAt, IsHigh, Price, RSX}`.
- FE: ColumnarStore `annotationRevision`; compositor skips slice/`setMarkers` when revision + `show_pivots` + `line_rsx` series identity are unchanged.

## RSX-SIGNAL-2A — ZigZag divergence facts (Aug 2026) ✅

- **Frozen.** Commit `39d6f78` (2A + 2A.1 in one commit). `rsx_zz_div` Pattern regular|hidden. Four geometries; equal price/RSX is not a fact. Event on new confirmed swing only. Hidden paint: `H Bull` / `H Bear`. Regular: arrows only.
- ZigZag remains RSX-adaptive (ATR sensitivity). `SlotDivScore` / `SlotDivState` removed from the live path in 2B (iota holes kept).
- Not fractal, not menu, not ScoreNodes.

## RSX-SIGNAL-1.1 — TV arrows + Pine TV pivots (Aug 2026) ✅

- **Frozen.** Smoke green. Commit `b4ac2ae`. Divergence facts unchanged (`rsx_tv_div`). Projector: no Bull/Bear captions; brighter red/green arrows.
- New fact family `rsx_tv_pivot` (`high`/`low`): Pine `pivoth`/`pivotl` on rolling max_rsi/min_rsi, 2-bar confirm, `AnchorAt` two bars back. Blue arrows, no text.
- Show Pivots is presentation-only (FE filter). Detector always runs on TV closed bars.
- Not fractal `P`, not ZigZag, not Class A/C.

## RSX-SIGNAL-1 — Pine TV divergence facts on the chart (Aug 2026) ✅

- **Frozen.** `feat: publish RSX TV divergence facts`. Same TV detector as history (`rsxTVHitAtDisplayBar`); facts use closed-bar OpenTime ms (`AnchorAt` visual, `ConfirmedAt` knowledge). Projector paints Bull/Bear on `ann_rsx_div`. No ScoreFactor / BUY/SELL.
- Also fixed `UpdateKlineTick` new-bar `lastCommittedOpenTime` when the arriving bar is closed — missing pin re-Saved the previous bar and desynced DAG hist vs klines (live facts ≠ ReplayDAG).
- Next chapter was **RSX-SIGNAL-2A** (`rsx_zz_div`).

## RSX-TRUTH-CLEAN-1 — backend RSX is numerical/factual only (Aug 2026) ✅

- **Frozen.** Commit `5f8a290`. Do not reopen Go slope-vs-50 color, backend `rsxColor` wire, or old L/LL/S/SS chart-factory sockets.
- Deleted: `RSXColor` / `JurikRSXColor` / `BuildRSXChart`, replay/backtest/tick color copies, write-only `HTFState.RSXColor`, dead tail-poll / empty marker helpers, `ChartTheme.rsxMarkerStyle`.
- Kept: Jurik + signal math, Snapshot/Restore, DAG/projector scalars, Cap/closed-bar, divergence facts, HTF numeric RSX, FE `rsxStrokeColor` + 30/50/70 scale.
- Trusted inputs for future ScoreNodes: RSX value, RSX signal, HTF RSX numbers, divergence facts, thresholds. Not colors, old labels, or presentation strings.
- `TestGoldenAudit` Binance Forbidden is orthogonal; do not reopen this chapter for it.

---

## SPARSE-ADR010-TIP-1 — sparse HTTP forming tip append-only (Aug 2026) ✅

- **Frozen.** User smoke green: 5s/15s RSX closed points stable; only the forming row moves. Commit `a452cb5`.
- 5s–45s: Replay closed prefix immutable; Frame forming child APPEND-only after `replayClosedOpenMs == Frame.LastCommittedOpenTime()`. No sparse OVERWRITE. Forming identity is Frame lifecycle, not `CloseTime`.
- Native / 1s / HTF remain on `projectViewportFormingTip`. Do not reopen unless a real regression.

---

## SPARSE-LIVE-INGEST-1 — 5s–45s WS ingest uses windowMode (Aug 2026) ✅

- **Frozen.** User-confirmed: LIVE 5s–45s stay alive without mouse movement. Commit `1b67400`.
- `pushLiveTickDelta`: 1s keeps `historyHasNewer` veto; 5s–45s (`isSparseSecondChart`) ingest by `windowMode` only. TimeCamera stays paint-only.
- Do not reopen unless a real regression: `_maybePromoteLiveWindow`, ISLAND-SLIDE, HISTORY-IDLE-PUMP, source continuation, camera.

---

## HISTORY-IDLE-PUMP-1 — human-owned viewport history demand (Aug 2026) ✅

- **Frozen.** Smoke green: parked chart has no viewport-history spam; TF switch is good enough; travel/reversal still pages.
- Law: human movement creates/refreshes one coalesced viewport-history intent. Paint / restore / `setData` / range echo may consume it; they must never invent a new speculative page. `sourceContinue` / `parentResumeAfter` stay automatic (sparse source fold, not camera prefetch).
- `onAfterFlush` → `tryConsumePending()` only. Latest `cause: 'userNav'` wins (clears stale opposite slot; in-flight reverse is accepted). Paint/echo opposite notes stay ignored.
- Commit `636ff55`. Do not start cursor-overlap, last-price-line, or RAF-violation “fixes” from idle-pump symptoms. Temporary `[HISTORY-IDLE]` travel logs are not a remaining defect (1m pages advance head by a full chunk, not ~1 bar).

---

## MICRO-2A — durable sparse 1s history (Aug 2026) ✅

- Closed 1s bars enqueue on the existing PersistenceQueue into `micro_klines` (same `history.db`, same writer). Forming bars and raw aggTrade are not stored.
- `/api/history?tf=1s` reads `micro_klines` (chunk ≤3000 + warmup) with RAM overlay for unflushed closed bars. `hasMore` is true iff an older micro row exists. Empty DB is `no_data`.
- Boot hydrates the 1s Frame from the latest ≤9000 micro rows. Sparse holes are legal. No continuity/Master gate. Retention 24h (startup + hourly DELETE).
- Native `historical_klines` / `archive_gaps` / Ensure / REST / catalog `Persist` unchanged. 5s–45s, ticks, camera, MICRO-2B/2C, LIVE-EDGE-1 not in this slice.

## LIVE-EDGE-1 — live tip 1-bar floor (Aug 2026) ✅

- LIVE + new bar: if `visible.to - tip < 1`, shift range forward by the overflow. Same-bar and HISTORY never move the camera.
- Extra right pad is kept (floor, not a magnet). Width / barSpacing unchanged. One TimeCamera commit.
- LIVE `proposeAfterData` restore uses the same floor (HISTORY→LIVE has no second nudge). All TFs.

---

## MICRO-2C — sparse off-screen live paint (Aug 2026) ✅

- Sparse VIEW=HISTORY: store still ingests; no LWC `series.update` for hidden live bars.
- HISTORY→LIVE: one full paint from store (`restore`/`preserve`), then deltas resume.
- Native/derived Fix F unchanged (HISTORY new bars still delta). Camera math untouched.

---

## MICRO-2B — sparse recovery isolation (Aug 2026) ✅

- Sparse live TFs (`requiresDenseTimeContinuity` false) do not enter TimelineRecovery on Master `timeline_healing` / `timeline_publishable`.
- Browser↔bot reconnect: quiet Shot 10B RAM snapshot + tip handoff; preserve VIEW. No Synchronizing/Retry.
- Seconds buffer coalesces same OpenTime. Ticks identity unchanged. No SQLite, no paint-policy change, no builder rewrite.

---

## MICRO-1.1 — sparse micro live series (Aug 2026) ✅

- FE `appendTick` chronology-gap heal is dense-only (`requiresDenseTimeContinuity`).
- Native + derived time bars stay dense. Seconds / ticks are sparse: missing buckets append, they do not enter timeline healing.
- No synthetic no-trade candles. No 1s REST/SQLite. Camera / watchdog timing unchanged.

---

## MICRO-1 — aggTrade 1s RAM bars (Aug 2026) ✅

- Combined WS adds `BTCUSDT@aggTrade` (same client). Builder folds T/p/q into 1s OHLCV; no raw trade list.
- Own Frame, RAM cap 9000, no SQLite/REST/Ensure/heal. Quiet seconds are honest holes.
- 1s is excluded from Master/native timeline health. Does not unpublish kline Frames.
- `/api/history?tf=1s` is Frame RAM only (`hasMore=false`). Restart starts empty.
- Not in this slice: 5s–45s, tick bars, 1s persist, reconnect backfill.

---

## TF-B — derived time-bar views (Aug 2026) ✅

- Live derived TFs: `2m←1m`, `10m←5m`, `45m←15m`, `3h←1h`. Own Frame; no WS, no SQLite.
- One OHLCV law (`exchange/derived_bars.go`): history fold + live accumulator. Child close = complete distinct closed parents.
- `/api/history` fetches parent then folds. `EnsureHistoryWindow` / heal / persist remain native-only.
- Trading / HTF / backtest stay native. Camera unchanged. Seconds / ticks / 6m not in this slice.
- **`3d` withdrawn** from the project catalog: Binance sells it; our fixed-duration floor is not Binance 3d. No Frame/WS/menu. Revisit only with venue-observed 3d boundaries.

---

## HIST-1.1 — historical tail-coverage HIT (Aug 2026) ✅

- Historical `/api/history` HIT is `last GetWindow OpenTime == CurrentBarOpen(cappedEnd)`. `len>0` is not a hit.
- Stale tail: futures-era Ensure once, then same predicate; still stale → 200 `no_data` / `WINDOW_UNAVAILABLE` (do not pack). Pre-futures stale → no futures REST.
- Live-end `/api/history` unchanged.

## HIST freeze (Aug 2026) ✅

- Live seam smoke after rebuild: `15m` and `1h` @ 2019-09-08 16:00 UTC → HTTP 200 `no_data` / `WINDOW_UNAVAILABLE`.
- Do not reopen HIST unless a regression appears. Next chapter: DATA-1 archive acquisition (not Ensure-as-sync).

## DATA-1A — spot Vision 15m key + import (Aug 2026) ✅

- `history_sync -market=spot` persists `SpotStorageSymbol` (`BTCUSDT_SPOT`); Vision URL still uses `BTCUSDT`.
- Operator import: BTCUSDT spot 15m, 2018-01 through 2019-09. No stitch rewrite.
- Smoke: pre-genesis 15m READY from spot; first UM 15m (17:45) READY; 16:00 listing-day gap still `WINDOW_UNAVAILABLE`.

---

## HIST-0/1/2 — on-demand historical window (Aug 2026) ✅
- Persist via `PersistenceQueue.PersistClosedBarsNow`. Single-flight per symbol+interval.
- HTTP: 200 payload / 200 `no_data` / 502 exchange / 500 sqlite. FE keeps previous island on `NO_DATA`.
- BeforeEnd does not pad post-genesis windows with pre-genesis spot.
- Not done: HIST-3 microscope matrix, DATA-1 bulk/gap policy.

---

- `resolveLiveTfSwitchFetchLimit`: `min(MAX_STORE_BARS, max(HISTORY_CHUNK_LIMIT, ceil(visibleBars)))` on `userTfChange` + LIVE only.
- Scroll/prefetch still `HISTORY_CHUNK_LIMIT` (3000). Camera TF-1 unchanged.

---

## TF-1 phase 2 — delete dead pad clamp (Aug 2026) ✅

- Removed `clampRightPadding` (unused after LIVE phase 1). HISTORY microscope unchanged.

---

## TF-1 phase 1 — LIVE TF restore (Aug 2026) ✅

- LIVE switch keeps `visibleBars`, `barSpacing`, `rightPadding`. Width cap = `MAX_VISIBLE_BARS` via `clampVisibleLogicalWidth` (same as wheel).
- Dropped LIVE 50–400 / pad-50. Capture `from < 0` is not poison. No FreshLive on valid LIVE layout-defer.
- HISTORY microscope unchanged.

---

## SQLITE-2b — single SQLite connection (Aug 2026) ✅

- Idle `database/sql` handles (default 2 idle after boot) blocked `wal_checkpoint(TRUNCATE)` every 5 minutes after MCP-off.
- Fix: `SetMaxOpenConns(1)` / `SetMaxIdleConns(1)`. No pragma change.

---

## SQLITE-2 — MCP off by default (Aug 2026) ✅

- `.cursor/mcp.json` is empty. `sqlite-history` must not autostart on `history.db` (WAL pin).
- Opt-in copy from `.cursor/mcp.json.example` only on user request or SQLITE diagnosis; disable after.
- No WAL pragma change.

---

## SQLITE-1 — WAL reader lifetime audit (Aug 2026) ✅

- Audit only. No WAL pragma change. No SQLITE-2 fix.
- Go `data` readers close `Rows`; checkpoint `busy` is concurrent GetWindow / boot / `QueryKlineCacheBounds`, plus out-of-process `mcp-server-sqlite` on `history.db`.
- Findings: [`docs/OPEN_DEBTS.md`](OPEN_DEBTS.md) SQLITE-1 section.

---

## DOC-1 — archive closed process paperwork (Aug 2026) ✅

- Moved Track B plans/validations, Working Set scorecards/S5–S6 audits, and Cache Lifetime acceptance/evidence into [`docs/archive/`](archive/README.md).
- Law unchanged: `WORKING_SET_CONTRACT.md`, `CACHE_LIFETIME_CONTRACT.md`. Chronicle links below now point at `archive/`.

---

## Chart / camera / hydration freeze — `CHART_FROZEN` (Aug 2026) ✅

- Chapter **closed**. Local annotated tag: `CHART_FROZEN`.
- Frozen runtime: store **9000**, visible **5000**, chunk **3000**, prefetch **25%**. Pressure-only contiguous collector unchanged.
- Fix C–G retained. Patch 2 live-delta 250 ms throttle **rolled back / not active**. Live ingest full-rate.
- Known remaining: LWC live-edge `[Violation]` RAF cost — accepted. Future speed = reduce painted indicator series / LOD, not camera/hydration.
- Out of scope until a real regression: TimeCamera, LEFT/RIGHT hydration redesign, RenderScheduler, render-window, chunk/prefetch/cap experiments, tick throttle, indicator LOD, SQLite/WAL, timestamps, microscope, RAF micro-opts.
- Next chapters (not this freeze): prove-dead cleanup → SQLite/WAL reader audit → TF-switch same market time at same screen X → later LOD → ScoreNodes. S6 / Working Set lifetime **not** reopened here.

---

## #83 Timestamp contract — Go A–D+E2 + FE F2/F3/F5a–F5f (Aug 2026) ✅

- **PASS.** Tag: `TS_CONTRACT_CLEAN`.
- Canonical: ingress/SQLite/Frame = Unix **ms**; wire/LWC/chart = Unix **sec**; camera/geometry = Unix **ms** via explicit `secToMs` / `msToChartSec`.
- Go: load bounds ms-only; persist as supplied; no production `NormalizeKline` / `ensureUnixMillis`; `ChartTimeSec = ms/1000`; genesis clamp E2 on continuous-contract load (spot genesis). Calendar lookback still *computes* 1993; loaders clamp.
- FE: no active magnitude (`1e12`) inference on the data path (F2 primitives, F3 Navigator ms→sec, F5a seconds identity, F5b sec→ms, F5c search query, F5d history fetch end, F5e ruler, F5f trendline).
- Inactive leftover: `app.legacy.js` comments/helpers. Do **not** reopen #83 for that.
- Frozen: chart/camera layout, SQLite schema, genesis calendar. Next work is **not** timestamp cleanup.

---

## S6 Repair Plan — commit-paired ≠ TARGET wall (Aug 2026) ✅

- Plan only: [`WORKING_SET_S6_REPAIR_PLAN.md`](archive/WORKING_SET_S6_REPAIR_PLAN.md). STATUS: **READY**.
- Root cause: commit-paired accept → legacy `_pruneToCount(TARGET)` with no protected set.
- Minimal repair: skip TARGET/HARD_CAP truncation on commit-paired world accept only. No code yet.

## Lifetime & Capacity Constitution freeze (Aug 2026) ✅

- Frozen: [`LIFETIME_CAPACITY_CONSTITUTION.md`](LIFETIME_CAPACITY_CONSTITUTION.md).
- Runtime **FAIL**: commit-paired hydrate → TARGET ≈12k = P-01 + Lifetime/Capacity violation (not excused by commit-paired).
- Capacity **numbers** deferred; browser FPS/heap UNKNOWN. No S6 fix implemented.

## Gate S6 — Lifetime / Product Boundary Audit (Aug 2026) ✅

- Investigation only: [`WORKING_SET_S6.md`](archive/WORKING_SET_S6.md).
- STATUS: **FAIL** (P-01) — HARD_CAP/TARGET still product-visible on commit-paired truncate; preserve+RN can grow past 16k.
- Accordion-on-narrow: **not present** (Lazy Contract). LWC/FPS at 50k–200k: **UNKNOWN**.
- Next: Lifetime/Capacity constitution gate — do not retune HARD_CAP alone.

## Gate S5 — Pressure ≠ Navigation (Aug 2026) ✅

- Report: [`WORKING_SET_S5.md`](archive/WORKING_SET_S5.md).
- STATUS: **PASS** — pressure/prune is not a navigation authority on live Boot.
- Residual: capture-null (WS-01 conditional); 16k wall → next Lifetime/product gate.

## Step 1 Completion Audit — retention coverage re-verify (Aug 2026) ✅

- Re-audit: [`WORKING_SET_STEP1_COVERAGE.md`](archive/WORKING_SET_STEP1_COVERAGE.md) (post Track B).
- Every `_enforceBudget` path classified: Preserve / Commit / Legacy.
- Boot preserve-paired supplies VIEW; commit-paired explicit; capture-null = residual not unclassified.
- Verdict: **Working Set retention layer complete.** No code in this audit.

## Track B Step 3 — Lazy Contract / guaranteed RN lifetime (Jul 2026) ✅

- Report: [`TRACK_B_STEP3.md`](archive/TRACK_B_STEP3.md). Plan: [`TRACK_B_STEP3_PLAN.md`](archive/TRACK_B_STEP3_PLAN.md).
- Law: exploration events ≠ contraction; soft projection restores omitted RN bars.
- Lifetime **≈ 6 / 7** (L2 Pass; L7 not claimed). No validation / Step 4 in this stage.

## Track B Step 3 Plan — Guaranteed RN lifetime / exploration≠contraction (Jul 2026) ✅

- Plan only: [`TRACK_B_STEP3_PLAN.md`](archive/TRACK_B_STEP3_PLAN.md).
- Critical: no new Lifetime abstraction after RN; Step 3 = final Lifetime guarantee before Capacity.
- Law draft: exploration events ≠ contraction; retention lifetime only under pressure or world replace.
- Expected Lifetime ~6 / 7 (L2 Pass; L7 Partial). No code.

## Track B Step 2 Validation (Jul 2026) ✅

- Investigation only: [`TRACK_B_STEP2_VALIDATION.md`](archive/TRACK_B_STEP2_VALIDATION.md).
- Verdict: Retained Neighborhood correct; no WS/Lifetime regressions.
- Lifetime **5 / 7 Pass**; **C2 Pass**. Monotonic RN until world replace = expected (eviction unspecified).
- Recommendation: **Proceed to Track B Step 3** (no Step 2 repair).

## Track B Step 2 — Retained Neighborhood (Jul 2026) ✅

- Report: [`TRACK_B_STEP2.md`](archive/TRACK_B_STEP2.md). Plan: [`TRACK_B_STEP2_PLAN.md`](archive/TRACK_B_STEP2_PLAN.md).
- Law: absorb Mutation into Retained Neighborhood; protect under pressure; reset only on world replacement.
- Lifetime **~5 / 7**; **C2 Pass**. Eviction unspecified (Capacity later). No Step 3.

## Track B Step 2 Plan — Retained Neighborhood / Neighborhood Lifetime (Jul 2026) ✅

- Plan only: [`TRACK_B_STEP2_PLAN.md`](archive/TRACK_B_STEP2_PLAN.md).
- Objective: multi-op fetch→prune→refetch thrash via Retained Neighborhood (not Capacity).
- Preserves WS + Step 1 Mutation Set. No timers/hysteresis/HARD_CAP philosophy.
- Honest post-step Lifetime estimate ~4–5 / 7. No code in this stage.

## Track B Step 1 Validation (Jul 2026) ✅

- Investigation only: [`TRACK_B_STEP1_VALIDATION.md`](archive/TRACK_B_STEP1_VALIDATION.md).
- Verdict: Mutation Set law correct; no WS/Lifetime regressions introduced.
- Lifetime **3 / 7 Pass**; CL-05 / C2 Partial (same-op only).
- Recommendation: **Proceed to Track B Step 2** (no Step 1 repair).
- Evidence delta: [`CACHE_LIFETIME_EVIDENCE.md`](archive/CACHE_LIFETIME_EVIDENCE.md) §6.

## Track B Step 1 — Mutation Set same-op prune guard (Jul 2026) ✅

- Report: [`TRACK_B_STEP1.md`](archive/TRACK_B_STEP1.md). Plan: [`TRACK_B_STEP1_PLAN.md`](archive/TRACK_B_STEP1_PLAN.md).
- Law: successful growth establishes Mutation Set; same-op prune must not remove it.
- Paths: prepend / append new bar / soft applyProjection protected; commit-paired replace excluded.
- Lifetime headline **~2–3 / 7**. No Capacity / Camera / Paint ownership changes.

## Track B Step 1 Plan — Cache Lifetime anti-thrash (Jul 2026) ✅

- Plan only (superseded by implementation above): [`TRACK_B_STEP1_PLAN.md`](archive/TRACK_B_STEP1_PLAN.md).
- Objective: mutation-local neighborhood protection after growth prune (CL-05 / C2); WS untouched.
- Honest post-step Lifetime estimate ~2–3 / 7.

## Stage E5 — Constitution Consistency Audit (Jul 2026) ✅

- Docs-only audit: [`CONSTITUTION_CONSISTENCY_E5.md`](archive/CONSTITUTION_CONSISTENCY_E5.md).
- Cores WS-01…WS-05 / CL-01…CL-07 coherent; no hard contradictions.
- Residuals: WS-05 wording soft tension; acceptance-doc leaks; multi-VIEW / LOD identity gaps.
- Constitutions unchanged. No runtime / Lifetime implementation.

## Stage E4 Freeze — Cache Lifetime Contract (Jul 2026) ✅

- **Frozen:** [`CACHE_LIFETIME_CONTRACT.md`](CACHE_LIFETIME_CONTRACT.md), [`CACHE_LIFETIME_ACCEPTANCE.md`](archive/CACHE_LIFETIME_ACCEPTANCE.md).
- Evidence ledger closed: [`CACHE_LIFETIME_EVIDENCE.md`](archive/CACHE_LIFETIME_EVIDENCE.md).
- Declaration: Working Set Contract and Cache Lifetime Contract are both frozen constitutions.
- Capacity / Emergency still unspecified. No lifetime implementation in this stage.

## Stage E4 — Cache Lifetime & Pressure Audit (Jul 2026) ✅

- Investigation only: [`CACHE_LIFETIME_EVIDENCE.md`](archive/CACHE_LIFETIME_EVIDENCE.md).
- Proposed (unfrozen): [`CACHE_LIFETIME_CONTRACT.md`](CACHE_LIFETIME_CONTRACT.md), [`CACHE_LIFETIME_ACCEPTANCE.md`](archive/CACHE_LIFETIME_ACCEPTANCE.md).
- Finding: TARGET/HARD_CAP thrash is lifetime (P-01/P-02), not WS amputate; S6–S7 need CL layer.
- No TARGET/HARD_CAP changes; no implementation.

## Working Set Validation Audit (post Steps 1–2) (Jul 2026) ✅

- Investigation only: canvas `stage-e3-working-set-validation`.
- WS-01…WS-04 pass on main Boot path with VIEW capture; scorecard **~5/7** (S6–S7 Partial).
- HARD_CAP reclassified: lifetime/product on main path; conditional contract hazard if capture-null.
- No implementation in this stage.

## Track A Step 2 — Paint contains VIEW / WS-04 (Jul 2026) ✅

- [`WORKING_SET_STEP2_PAINT.md`](archive/WORKING_SET_STEP2_PAINT.md): `extractWindow` VIEW-covering; no tip-tail amputate.
- S4 pass; E3-02 resolved. Scorecard **4 / 7**. S5–S7 not in this step.

## Track A Step 1 Completion — retention coverage (Jul 2026) ✅

- Audit: [`WORKING_SET_STEP1_COVERAGE.md`](archive/WORKING_SET_STEP1_COVERAGE.md) — every `_enforceBudget` path classified.
- Preserve-paired closed: `appendTick` + soft `applyProjection` now receive VIEW bounds (Boot `captureStoreViewTimes`).
- Commit-paired: `loadDashboard` `replaceMonolith` documented (VIEW omit intentional).
- Verdict: **Working Set retention layer complete.** Step 2 paint not started.

## Track A Step 1 — VIEW-preserving prune (Jul 2026) ✅

- Contract: WS-01, WS-02, WS-03 · Acceptance: S1–S3 (partial) · Evidence: E3-01, E3-04, E3-05 (partial).
- `ColumnarStore._prunePreservingView`: prune only outside captured VIEW time bounds; never shrink below VIEW span.
- Boot `mergeIntoStore` passes `viewFromSec`/`viewToSec` from logical range before prepend.
- Paint tip-tail (S4 / E3-02) and product HARD_CAP wall (S6 / E3-03) not in this step — stopped for review.

## Stage E3.5b — Working Set acceptance gate frozen (Jul 2026) ✅

- [`WORKING_SET_ACCEPTANCE.md`](archive/WORKING_SET_ACCEPTANCE.md): done = Gate 1 (S1–S7) + Gate 2 (blocking E3) + Gate 3 (U1–U7).
- Track name: **Implementation Track A — Working Set Compliance (#69D)** — not “Wave 4.”
- Implementation Rule: each commit maps WS-xx / Sx / E3-xx (contract-driven, not symptom-driven).
- Pre-implementation only; no store/paint code in this stage.

## Stage E3.5 — Working Set Contract frozen (Jul 2026) ✅

- Normative constitution: [`WORKING_SET_CONTRACT.md`](WORKING_SET_CONTRACT.md) (not ADR, not plan, not APIs).
- Freezes WS-01…WS-05, P-01/P-02, ownership, out-of-contract list, acceptance scorecard.
- Follows Stage E3 audit (runtime 0/7 vs contract). No implementation in this stage.

## Phase ADR-028 Wave 3 — Distinguishable history completion (Jul 2026) ✅

- Invariant: every history request completes with a well-defined outcome; EOF ≠ empty/overlap/error.
- `historyHasMore` / EOF only from authoritative `hasMore === false` (after success, or empty body with explicit EOF).
- Zero-overlap and bare empty payload are recoverable; errors never clear EOF flag. True EOF clears Wave 2 pending.
- TimeCamera / ChartAdapter / Boot detector unchanged. E2-03 resolved.

## Phase ADR-028 Wave 2 — Busy never loses intent (Jul 2026) ✅

- Invariant: busy may delay left-history need; silent drop impossible.
- Single pending left-history intent in HydrationOrchestrator (newest supersedes; not a queue).
- Boot detects only (`noteLeftHistoryIntent`); never retries. Consume on Hydration idle + compositor `onAfterFlush` / dashboard end — no poll/rAF/setTimeout retry loops.
- TimeCamera untouched. E2-02 resolved (busy-loss class).

## Phase ADR-028 Wave 1 — Data never changes VIEW (Jul 2026) ✅

- Invariant: Store/Hydration/Boot/Compositor publish facts; only TimeCamera decides VIEW; ChartAdapter sole CameraCommit writer.
- Boot `maybeReturnToLiveFromHistory` no longer maps `windowMode` → `loadDashboard`/FreshLive (E2-01).
- Prepend preserve via `TimeCamera.proposePreserveViewport` from left-time facts; Compositor no longer owns camera policy (E2-04).
- Heal/reconnect may still FreshLive as System via TimeCamera after hydrate (E2-06 partial). Busy-intent / EOF / RESET_LIVE / perf out of scope.

## Phase ADR-028 / ADR-029 D2 — TimeCamera cutover (Jul 2026) ✅

- Ownership migration: TimeCamera is sole live navigation policy owner; ViewportManager demoted to capture/translate (+ Debt #80 layout deferral helper).
- TF path: `capture → TF change → paint → observeCommittedWorld → propose → CameraCommit → ChartAdapter`.
- LIVE: tip sticky + healthy zoom + clamped rightPadding. HISTORY: DataResolve centerTime → nearest logical; never jumps to live.
- Retired: VM live restore policy, compositor direct camera fallbacks, boot `syncVisibleLogicalRange` shim. Same-TF `RESET_LIVE` not implemented (TODO only).

## Phase ADR-028 D1.5 — Shadow fidelity observe-only (Jul 2026) ✅

- After production setData + CameraCommit, ChartCompositor publishes `tipLogical` + `timesSec` via `TimeCamera.observeCommittedWorld`.
- Shadow fills ViewIntent + centerTime from committed world; no tip←rightOffset inference.
- ViewportManager still authoritative — zero behavior / ownership / LWC-write changes. D2 not started.

## Phase ADR-028 D1 — Shadow TimeCamera (Jul 2026) ✅

- Shadow ViewIntent + ViewGeometry inside TimeCamera; capture after commit only.
- Pure helpers (classify / center / clamp); DataResolve seam unbound.
- ViewportManager still paint authority — **zero behavior change**. D2 not started.

## Phase ADR-028 / ADR-029 — Navigation ownership + TF transition (Jul 2026) ✅ docs

- **ADR-028:** TimeCamera owns user VIEW (ViewIntent + ViewGeometry); one CameraCommit write path; ViewportManager → translator; no bar lookup in TimeCamera.
- **ADR-029:** TF transition protocol — LIVE sticky + clamped breathing room; HISTORY center-time + zoom; DataResolve for nearest logical.
- Constitution laws: TF ≠ navigation; navigation ≠ density; one camera write path.
- Runtime Phase D1/D2 **not started** — docs freeze only.

## Phase Architecture Freeze — Core Ownership Model (Jul 2026) ✅

- Frontend chart architecture declared stable (ADR-023 / 026 / 027 + Ownership Audit).
- Permanent **Core Ownership Model (Jeweler Constitution)** section in `docs/ARCHITECTURE.md` (not a separate OWNERSHIP.md).
- Strategy shift: stop inventing architecture; polish behavior within frozen owners. Navigation later extended by ADR-028/029.

## Phase ADR-027 P4 — Ownership Audit & Consolidation (Jul 2026) ✅

- Live path: one owner per concern (DisplayTimeline / TimelineDecoration / ChartAdapter / CrosshairController / PaneLayout). No Group A duplicates requiring removal.
- Consolidated: private `applyBottomAxisLabel` naming (was `ensureBottomAxisTimeLabel` — not a public concept).
- Kept: Group B translations; quarantined `adapter.legacy.js` peer sync (dormant; not loaded).
- Category C left for future ADRs: global destroy / `_disposers`, Primitive peer guide.

## Phase ADR-027 — Decoration Plane / display timeline (Jul 2026) ✅

- **Invariant:** `candleSeries` = real market candles only; decoration never enters the market-data plane.
- **Two planes:** Market (`ColumnarStore` / DDR / `candleSeries` / `update(tip)`) vs Decoration (`DisplayTimeline` math + sealed `TimelineDecoration` LWC whitespace).
- ChartAdapter composes only — rejected `setData(real+whitespace)` (broke tip `update()` invariant).
- Decoration attached on all live panes; native axis ticks + crosshair time labels in the future strip.
- **Polish:** bottom-axis time label is rendered on the ADR-023 axis owner from synchronized crosshair state — not owned by the hovered pane.
- Group B (HTML peer guide, mid-Y) left as encapsulated adapter translation. Docs freeze = Phase 3; Ownership Audit & Consolidation = Phase 4.

## Phase ADR-026 — Crosshair empty-space sync (Jul 2026) ✅

- Peer sync payload `{ logical, time? }`; clear only when logical missing.
- Native `setCrosshairPosition` when time exists; else ChartAdapter logical guide (no fake time).

## Phase Debt #91 — Datetime chrome (Jul 2026) ✅

- `localization.timeFormatter`: detailed local-TZ crosshair (`dd MMM yyyy HH:mm`).
- `tickMarkFormatter`: minimal labels by LWC `TickMarkType` (not `currentTf`).
- `vertLineChrome()` shared by create options + `applyHorzVisibility` (peer sync cannot wipe contrast).
- No new controllers/DOM; ADR-023 ownership unchanged.

## Phase ADR-025 — TV Ruler complete (Jul 2026) ✅

- Anchors `logical+price` (time optional); two-click FSM; finite rectangle; `RulerMetrics` tooltip (no Vol).
- Empty/future space via `coordinateToLogical`; bars from logical Δ; Esc/right-click cancel → stay armed.

## Phase ADR-024 / ADR-021 P3 — InteractionController (Jul 2026) ✅

- Thin router: pointer / range / crosshair-time → TimeCamera + CrosshairController.
- ChartAdapter is LWC-only for interaction; no behavior change. Ruler can plug in next.

## Phase ADR-023 — Single bottom time axis (Jul 2026) ✅

- PaneLayout owns bottom-axis HostID; LayoutController marks DOM + calls `ChartAdapter.setBottomTimeAxis`.
- Non-owner panes: `timeScale.visible: false` (no blank reserved strip). Splitter gutters kept.

## Phase ADR-022 / #68 — Oscillator scaleContribution (Jul 2026) ✅

- Per DDR component `scaleContribution` (`bounded` / `ignore` / `dynamic`) → LWC `autoscaleInfoProvider`.
- ScaleController unchanged (Auto≡autoScale). RSX/`woz_fast` bounded `[-5,105]`; peers `ignore`.

## Phase ADR-021 — Hover ownership (Jul 2026) ✅

- `hoveredHostId` from wrapper `pointerenter`/`pointerleave` only (`data-pane-host`).
- `syncTime` is time-only; cannot steal hover. Peers: local Y + horz re-asserted off.

## Phase ADR-021 / #49 P2 — CrosshairController (Jul 2026) ✅

- Hover policy: horz only on hovered HostID; peers get time-aligned vert with **local** Y only.
- Never mutates TimeCamera. Module: `web/ui/crosshair-controller.js`.

## Phase ADR-021 / #49 P0–P1 — TimeCamera (Jul 2026) ✅

- `TimeCamera` atomic commit + echo lock; ChartAdapter apply-only for timeline.
- Deleted `attachSlaveWheelProxy`; footers native pan/zoom; all panes propose. Crosshair unchanged (P2 later).

## Phase ADR-020 / #91 — Footer Y-scale Manual parity (Jul 2026) ✅

- Slave charts: Y drag/wheel/dblclick reset enabled; time-pan proxy skips price-scale hit zone.
- ScaleController already tracked Auto OFF per HostID; restore `repairScalePrefs` unchanged (incomplete Manual → Auto ON on reload).

## Phase ADR-020 / #91 — Scale prefs self-sufficiency repair (Jul 2026) ✅

- Pure `repairScalePrefs` / `hasValidManualRange`: Auto OFF without `manualRange` → Auto ON (keep Log); dirty → one persist.
- In-session Manual still works; incomplete Manual is not valid across reload until range persistence ships.

## Phase ADR-020 / #91 P1 — ScaleController HostID (Jul 2026) ✅

- Generic `register({ context, hostId, chart, allowLog, scaleGroup? })`; v3 prefs migrate from v2 price global.
- Price Auto+Log; footers Auto-only; prefs survive hide/show. Debt **#91** P1. Regression: `web/scale_controller_test.js`.
- Corrections: `toggleLog` gated by binding/`data-allow-log` (no hostId hardcode); prefs keyed by hostId across contexts; dormant `scaleGroup` only.

## Phase ADR-019 / #90 P5 — Fullscreen UX (Jul 2026) ✅

- Dblclick empty LWC plot → `PaneLayout.toggleFullscreen`; Escape / dblclick again clears.
- Ignores legends, scales, splitters, buttons. LayoutController renders `.fullscreen-pane` from state only.
- Debt **#90** Phase 5.

## Phase ADR-019 / #90 P4 — Pane Reordering (Jul 2026) ✅

- Legend drag → `PaneLayout.moveHostBefore` / `setOrder`; Grid rebuilds from `order`; heights/visible/fullscreen untouched.
- Drop-once commit (no live DOM reordering as SSOT). Debt **#90** Phase 4.

## Phase ADR-019 / #90 P3 — Adjustable Pane Heights (Jul 2026) ✅

- Splitter drag → `PaneLayout.setFooterHeight` (px only); price stays `1fr`.
- Mid-drag: update `grid-template-rows` only (keep pointer capture); resize coalesced to one rAF.
- Debt **#90** Phase 3. Regressions: `web/pane_layout_test.js`, `web/layout_controller_test.js`.

## Phase ADR-019 / #90 P2 — LayoutController CSS Grid (Jul 2026) ✅

- `LayoutController` applies Grid from `PaneLayout`: price `minmax(120px,1fr)`, footers px, dynamic gutters only between visible panes.
- Ind + legend eye collapse whole footer; price absorbs space; explicit LWC resize after apply.
- Debt **#90** Phase 2. Regression: `web/layout_controller_test.js`.

## Phase ADR-019 / #90 P1 — PaneLayout Foundation (Jul 2026) ✅

- FE SSOT: `web/ui/pane-layout.js` — `visible` / `order` / `footerHeights` (px) / `fullscreenPaneId`.
- Restore = versioned localStorage ∩ Manifest HostIDs; Ind menu generated from catalog (no hardcodes).
- No Grid / drag / `setHostActive` yet. Debt **#90** Phase 1. Regression: `web/pane_layout_test.js`.

## Phase ADR-018 — TimelineRecovery UX (Jul 2026) ✅

- FE owner: `web/timeline-recovery.js` (LIVE ↔ HEALING); idempotent `enter`; one-shot 25s watchdog.
- Non-blocking `#timeline-sync-badge`; chart stays visible. Heal no longer drives `#orderflow-buffer`.
- Debt **#89**. Regression: `web/timeline_recovery_test.js`.

## Phase ADR-017 / B3.0 — Timeline Heal Continuity (Jul 2026) ✅

- Root: Cap grace REST + pending tip jump + ungated flush → one-bar hole; publishable too early.
- Fix: Exact closed-gap fill (`FetchClosedRangePagesExact`) before flush; publishable only after Frame contiguity.
- Debt **#88**. Regression: `market/timeline_heal_b3_test.go`. Buffering 75s UX not in this phase.

## Probe dormancy — TipSSOT / ProjCont (Jul 2026)

- After ADR-016, continuous `[TipSSOT]` / `[ProjCont]` runtime logs default **OFF**.
- Opt-in: `DEBUG_TIP_SSOT=1`, `DEBUG_PROJ_CONT=1`; FE `DEBUG_PROJ_CONT` localStorage / query.
- Kept always-on: TransportDiag, Self-Healing, MemoryBudget. Regression tests untouched.

## Phase ADR-016 — Replay Lifecycle Ownership (Jul 2026) ✅

- Frame `replayStreamingLocked` / `warmupStreaming`: split by Cap forming predicate → closed `isClosed=true` + commit → optional forming `isClosed=false` (never commit).
- Root cause of post-settings tip jump: forming tip was replayed as closed then re-opened by WS (double Jurik).
- History Cap Replay unchanged (closed-only). Debt **#87**. Regression: `market/replay_lifecycle_test.go`.

## Phase B2.1 — Atomic Projection Apply (Jul 2026) ✅

- Soft RSX settings path: `applyProjection(columnar)` instead of `updatePlots` (Case 2 lost N+1 tip).
- Camera: capture/restore — never `viewport:fresh` (ADR-014).
- Regression: `web/projection_apply_test.js`. Debt #86 B2.1.

## Phase B2.2 — Projector OVERWRITE mode (Jul 2026) ✅

- `projectViewportFormingTip`: APPEND (`frameOpen > histLast`) + OVERWRITE (`frameOpen == histLast`, replace tip OHLC/plots from Frame).
- Completes ADR-010 contract (handoff OVERWRITE was documented, only APPEND implemented).
- ADR-015 probe: skip on new bar / timeline heal / elapsed > 2s.

---

- **ADR-013:** `ChangeImpact` + `RSXImpactOfChange`; SetRSX* only inside IndicatorReplay path; DivMethod = AnnotationOnly (Jurik untouched).
- **ADR-014:** settings apply = soft `updatePlots` / `mode: 'indicators'`; never `viewport: 'fresh'`.
- FE: 200ms debounce, Save/outside flush, AbortController + sync seq, fingerprint skip when synced.
- Debt **#85** closed. Remaining tip vs TV → forming-bar Model 2 only.

---

- Split knowledge SSOT: Protocol / Role (always-on) vs Architecture / Debts / History / Decisions.
- Controlled English rewrite; `MEMORY.md` → index; README = landing.
- **6.1 polish (no new files):** Project identity, When NOT to refactor, harder Anti-patterns,
  Role before-coding checklist, ADR Rejected+Reason, README read order.

## Debt #69A — Frontend Memory Budget (Jul 2026) ✅

- `ColumnarStore` TARGET/HARD_CAP + atomic prune; `windowMode` live/history.
- WS + gap-heal gated in history mode; return-to-live → `loadDashboard`.
- Cache button → Reload Dashboard (HTF + FE hydrate).
- Protocol invariants: FE bounded viewport; viewport never mutates market series.

## Debt #69C — Focal-time prune (Jul 2026) ✅

- `ColumnarStore.pruneDirectionFromFocal` / `resolveBudgetPruneDirection`.
- `prependMonolith(opts)` uses viewport `centerTimeMs` + `isAtRightEdge` from boot.
- Drop side farthest from focal; `atLiveEdge` forces FROM_OLDEST.
- Open: **69D** sliding window + viewport-centered `extractWindow`.

## Debt #80 — ViewportManager.restore 0×0 (Jul 2026) ✅

- Root: `setVisibleLogicalRange` on 0×0 host → LWC NaN barSpacing → blank chart (Core 4.10 class).
- Fix: layout guard + fresh `applyOptions` fallback + ResizeObserver deferred restore;
  ChartAdapter no-op; TF switch with null capture → fresh (no synthetic restore).

## Debt #67 — Closed-bar Boundary + Viewport Tip (Jul 2026) ✅

- Falsified: Warmup 400vs3000, Replay≡Frame math, Snapshot/commit, live continuation.
- Proven: `GetWindow(Now)` tip ≠ Cap/Frame tip during `KlineSettleGraceMs` → ΔRSX 0.8–2.7.
- Fix (ADR-009): `GetWindow` → `resolveClosedBarBoundary` = `CapKlineEndToLastClosed`.
- Verify: Cap-aligned OHLCV+RSX bit-identical; `TestClosedBoundarySSOT` locks the invariant.
- **ADR-010:** Viewport seeds Frame forming tip after closed Replay (TV Model 2); F5 OVERWRITE.
- Open: none for tip product branch; #68 scale bounds next.

## Debt #81 — Timeline Publish Gate (Jul 2026) ✅

- Invariant: WS Connected ≠ History Reconciled ≠ Timeline Publishable.
- Phases A–D: exchange reconnect hooks; Runtime pending + gate; WS `timeline_*`; FE await.
- P0: gap threshold `> 1×interval`; forced REST on `ReconcileTimeline`; publishable only if fetch OK + contiguous.
- Manual: offline→online chart contiguous (Buffering ≈ forced multi-TF REST). P1/P2 deferred.

---

## Core 5.0 — Data Plane SSOT (Phases A–G) ✅

**Goal:** one candle = one lifecycle = one canonical version. Trigger: Golden Audit volume drift + boot race + merge duplication (#19).

| Phase | Summary |
|-------|---------|
| **A Ingress SSOT** | `exchange/ingress.go`: Authority, merge, Validate, metrics, edge ledger. Deleted duplicate merges. |
| **B Boundary + WAL** | REST Grace 5s; monotonic UPSERT firewall; WAL checkpoint. |
| **C Boot FSM** | WS first → load → reconcile via `routeTick` → live. |
| **D Bar Source Seam** | Purge micro-candles; tick TF menu left as socket for TickBarBuilder. |
| **E Repair + repo** | `cmd/repair_volumes`; cleanup binaries/backups; `.gitignore`. |
| **F Legacy purge** | Delete ScoreEngine/trade FSM/matrix/risk/A-B CLI; keep sockets; ChartOnly default. |
| **G Rebrand** | `Frame`/`Runtime`; `market/` + `decision/`; `strategy/` beacon; DAG audit. |

---

## Core 4.4–4.10 — Continuity chain ✅

Trigger: chart holes + RSX tip spike vs TradingView at History/Live boundary.

| Shot | Summary |
|------|---------|
| 4.3 | Golden Audit: OHLC+RSX bit-identical vs REST; volume differed |
| 4.4–4.5 | FE gap-detect + WS reconnect → `loadDashboard` (no silent glue) |
| 4.6 | Tracer: bad `line_rsx` already wrong on WS |
| 4.7–4.8 | Root cause: double DAG commit on bar boundary; `lastCommittedOpenTime` fix |
| 4.9 | TF interval shim was hardcoded 60s → false gap storms |
| 4.10 | Cold boot camera: width-independent `applyOptions` only |

---

## Core 4.0 — Great Purge ✅

Wozduh math → DAG bus (`WozduhNode` + slots); Falcon Evaluate gated; tip via plots; TV floating UI (legend chrome only). Keep `falcon.go` until ScoreNodes (#76).

---

## Core 3.5 — Projection (11A–11E) ✅

Tip Ownership; `projectionEpoch`; Atomic TF handoff; Sticky Live Edge / Microscope; delta integrity. **TF mechanics CLOSED.**

---

## Core 3.0 — Frontend (10A–10B) ✅

`ScaleController` Auto/Log SSOT; zero-gap WS-first handoff around monolith replace.

---

## Core 2.3 — Data Foundation (Shots 9A–9J) ✅

| Shot | Summary |
|------|---------|
| 9A | `HistoryProvider.GetWindow` = SQLite ∪ RAM |
| 9B | Atomic `BroadcastChartTick` all TFs |
| 9C | `PersistenceQueue` sole runtime UPSERT |
| 9D | SQLite tip catch-up independent of RAM |
| 9E | Sterile `FetchClosedRange`; delete synthesize path |
| 9F | `EngineMode` ChartOnly \| Live |
| 9H–9J | Navigators/annotations/header from DAG; Falcon off delivery path |

**UI paint laws (still current):** ChartAdapter-only LWC; paint via window; RenderScheduler sole initiator; Store → Window → Geometry → Series → Adapter.

---

## Core 2.0 — DDR / DAG shadow ✅

DAG dual-write; columnar history hydration; frontend DDR cutover; projector annotations path.

---

## Earlier frontend SSOT (Phase 19.5–20 / 28)

Pre-fetch assembly; ViewportManager time anchors; store seal guards; backtest view-plane split; black screen root cause = HTML tab nesting (`#tab-backtest` under hidden `#tab-live`).

---

## How to use this file

- Hunting a regression → search phase/shot name, then open the files listed in that era's commits.
- Asking "why?" → prefer `DECISIONS.md`; use History for chronology.
- Closed debt numbers → mentioned in phase tables; open ones live only in `OPEN_DEBTS.md`.
