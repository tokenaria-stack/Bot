# Architectural Decisions (ADR-lite)

**On demand.** Do not load this file at chat start. Search the heading for the decision.

**SSOT for:** why key choices exist.  
Keep this lean. Add a record only when a decision will be re-argued later.

Format per entry: Context → Decision → Rejected (with Reason) → Consequences.

---

## STRATEGY-BUILDER-CONTRACTS-V1 — composition contract (Jan 2027)

**Context:** Lens All conditions had become a partial strategy editor. Backtester owned execution exits. Microscope explained a flat clause list. The operator required a Strategy Builder, live Entry preview, named universes, repeated condition instances, and honest Unavailable inspection, without a second evaluator or a Backtester V1 rewrite. Audit: `docs/strategy-lab/STRATEGY-BUILDER-ARCHITECTURE-AND-CONTRACTS-AUDIT-1.md`. Contract: `docs/strategy-lab/STRATEGY-BUILDER-CONTRACTS-V1.md`.

**Decision:** Freeze Strategy Builder Contracts V1 as specification. Lens remains research. Strategy Builder owns Entry/Exit composition. Backtester owns simulation. Microscope explains frozen evaluation definitions. Go owns semantics. Recursive All/Any stays. `Expr` data model, identity, serialization, repeated-leaf validation, and context-specific validation may change. Lens empty-root pass-through stays. Incomplete Strategy Builder Entry is invalid and cannot admit the universe. Named universes reuse the existing Lens parent picker. Universe name is not historical identity. Preview is Entry only. Exit may be composed and saved, execution inactive in V1. Repeated instances before new generic operators. Condition configuration is typed by kind. Microscope Unavailable is distinct from No. Frozen Explain uses the evaluation definition that produced the result, not the live draft. Next implementation chapter is Microscope frozen-definition transport.

**Rejected:** Restyling Lens into the strategy editor — **Reason:** research and composition are different jobs. Changing Lens empty-root Evaluate to fail closed — **Reason:** empty Lens means no research filter. A second universe selector or JS evaluator — **Reason:** existing Go Evaluate and named parents already exist. Treating Star as the rule-tree identity — **Reason:** V1 candidate type is Star; contracts stay candidate/universe. Empty Entry admitting the parent universe — **Reason:** incomplete strategy. Generic operator field on every condition — **Reason:** event kinds are not continuous comparisons. Explaining the live draft after a run — **Reason:** historical runs must stay reproducible. Implementing conditional exits, new operators, hierarchical Microscope, layouts, or Price Behavior Explorer in this freeze — **Reason:** later named chapters.

**Consequences:** Spec freeze `624289b`. No source change. Frozen Backtester V1 fill semantics unchanged. Former “Lens is the only condition editor” rule is superseded here, not by editing the frozen UI spec file. Do not reopen except a real spec defect.

---

## LENS-EVENT-AGE-CONTRACT-1 — confirmation bar is eligible (Dec 2026)

**Context:** Frozen Fast/Medium/Steps/Cross50 used `1 ≤ T−E ≤ N`, so an event confirmed on the same closed bar as the Star could not participate in that Star’s entry. Operator required same-bar confirmation to qualify. Div TV / Fractal A/B/C are not this chapter.

**Decision:** Global Lens event-age law is `0 ≤ T−E ≤ N`. `E` is `ConfirmedAt` (crossing bar / zone exit), never `AnchorAt`. `T` is the latest closed event-TF bar with close ≤ Star consumer close (`consumerCloseMs`). `N` counts bars **after** confirmation; age 0 is additionally eligible; window length is **N+1**. Missing, conflicting, or incomplete required data is unavailable, not age 0. Future conditions inherit this default; excluding the confirmation bar requires a documented exception. Cross50, Extreme Fast, Extreme Medium, and Extreme Steps share `eventAgeEligible`. Latest-event selection is unchanged except that an age-0 latest event now **wins** instead of being skipped.

**Rejected:** Keeping `1 ≤ T−E ≤ N` — **Reason:** blocks same-bar entry. Subtracting 1 from N to keep the old window length — **Reason:** operator required an extra eligible bar, not a relabel. Measuring age from visual `AnchorAt` — **Reason:** lookahead. Encoding missing facts as age 0 — **Reason:** Schema 3 TV already distinguishes those.

**Consequences:** Frozen `cc412ab`. Supersedes eligibility wording in STAR-LENS-RSX-CROSS50-1 and STAR-LENS-RSX-CRITICAL-ZONE-EXIT-V1 (`1 ≤ T−E ≤ N`). Detectors, polarity, Dwell, Search Window, and N input meaning are unchanged. Explain `Age` JSON is not `omitempty` so age 0 is visible. Div / Timer / Strategy Builder not started.

---

## STAR-LENS-RSX-CROSS50-1 — directional RSX 50 crossing (Dec 2026)

**Context:** Next Lens event after max-Dwell Fast/Medium. Operator required a true crossing through 50, Star-side polarity, N lifespan, ClosedRSXSource only — not FeatureRuntime2.

**Decision:** Kind `rsx_cross50`. LONG: `prev ≤ 50 && now > 50`. SHORT: `prev ≥ 50 && now < 50`. Eligibility originally `1 ≤ T−E ≤ N`; **superseded** by LENS-EVENT-AGE-CONTRACT-1 (`0 ≤ T−E ≤ N`). Latest polarity-matching crossing at or before T wins; older crossings are ignored even if still inside N. No Search Window. Predicates copied from `Midline50CrossUp`/`Down` inside starlens so Lens does not import the tape pipeline.

**Rejected:** Connecting Lens to FeatureRuntime2 — **Reason:** different event-age and TF semantics. Qualifying while RSX sits above/below 50 — **Reason:** this is an event, not a state. Falling back to an older crossing when the latest is outside the eligible window — **Reason:** a newer event exists.

**Consequences:** Frozen `f5dc38a`. Event-age law updated in LENS-EVENT-AGE-CONTRACT-1. Timer / Div remain parked. Strategy Builder sequential composition is not this freeze.

---

## STAR-LENS-RSX-EXTREME-MEDIUM-SEMANTICS-AND-INPUT-FIX-1 — Dwell is a maximum (Dec 2026)

**Context:** Extreme Medium shipped as exact Dwell (same matcher as Fast 1–3). The operator rejected that: Dwell must mean the longest permitted visit. Fast must use the same rule. Search/N numeric fields discarded typed values and re-evaluated on every spinner click.

**Decision:** Fast and Medium membership is `1 ≤ actualDwell ≤ configuredDwell`. Fast still only allows configured Dwell ∈ {1,2,3}. Medium allows any positive integer limited by Search Window. Fast and Medium with the same Dwell 1–3 are mathematically identical and stay separate identities. Steps is unchanged (`SearchWindow ≥ N + 2`; Bars to Exit is not in that floor). Fast/Medium Search Window remains `≥ N + Dwell + 2`. Typed number fields (N, Dwell, Search Window) commit on change/Enter, clamp Search Window to the kind minimum instead of silent reject, do not rebuild the catalog input on commit, and `scheduleEvaluate` once. Visible label is Search Window.

**Rejected:** Keeping Fast as exact Dwell — **Reason:** operator required one Dwell meaning. Merging Fast and Medium — **Reason:** different UI ranges. Changing Steps to `N + BarsToExit + 2` — **Reason:** frozen V1 floor; left-edge unavailable already refuses truncated bodies. Evaluating on every keystroke — **Reason:** typing was unusable.

**Consequences:** Frozen `b31176a`. V1 spec exact-Dwell wording is superseded here. Cross50 / Timer / Div remain parked.

---

## CHART-DEFAULT-VISIBLE-BARS-300-1 — new-chart visible width 300 (Dec 2026)

**Context:** New LIVE charts and invalid-viewport fallback opened at 150 bars (`HEALTHY_VISIBLE_BARS`). Operator asked for 300 on screen without changing TimeCamera architecture.

**Decision:** Set `HEALTHY_VISIBLE_BARS` to 300 in `TimeCamera` (SSOT) and the ViewportManager mirror. `proposeFreshLive` and invalid-seed fallback use it. Valid saved VIEW and TF-switch preserve keep captured `visibleBars`. Compositor Extra last-resort numeric fallback matches 300. `HEALTHY_BAR_SPACING` stays 6. `sanitizeVisibleBars` stays invalid→healthy then `MAX_VISIBLE_LOGICAL_BARS` (5000), not a 50–400 clamp. `MAX_HEALTHY_VISIBLE_BARS` (400) remains exported and unused in sanitize.

**Rejected:** Reintroducing a 50–400 sanitize wall — **Reason:** D2 already keeps wide/narrow zoom; that clamp was retired. Changing bar spacing, live-edge, or TimeCamera commit math — **Reason:** out of scope. Force-reset VIEW on TF switch — **Reason:** operator required preserve.

**Consequences:** Frozen `f5cdd7a`. Do not reopen except a real defect.

---

## STAR-MICROSCOPE-BACKTESTER-TRADE-NAVIGATION-AND-INSPECTION-POLISH-1 — scoped Stars, Inspect sync, Indigo–Slate headers (Dec 2026)

**Context:** Microscope listed Backtest Execution as a long field dump; Path was a third accordion; Prev/Next walked the full Lens population while a Backtester run was selected. Operator required Journal-like PnL colors, two persistent folds, run-scoped navigation, pin chip `#N`, then bidirectional trade sync, then signed PnL and a shared Indigo–Slate header palette with Lens.

**Decision:** Identity is `runId + tradeId`. Walk comes from packed `TradeRow.starRef` in ledger order (`open_incomplete` in, skipped signals out). Pin `#N` is run ordinal. Scoped Prev/Next calls `followMicroscopeStar` via existing `handoffChartPoint(..., { fromMicroscope: true })`. Clear restores last Evaluate walk and does not clear Backtester selection. Header tokens `--star-hdr-1 #2A396D` / `--star-hdr-2 #284257` / `--star-hdr-3 #2A2E37` on Microscope and Lens structural rows only. Signed PnL `+`/`-`/`0.00`. Copy-only Pack `starRef`. `Run` / `Project` / `Inspect` math unchanged.

**Rejected:** Redesigning Microscope or Lens layout — **Reason:** operator kept existing chrome. PASS badges — **Reason:** green side dot is not a PASS. Path accordion — **Reason:** path belongs in Star. Geometry/Entry/Stop/Target/Exit in Execution — **Reason:** operator removed them. Journal sort as walk — **Reason:** visual order is not ledger membership. A second selection store in Microscope — **Reason:** canonical identity is Backtester `runId+tradeId`. Slate–Brown `#334455`/`#4F4437` — **Reason:** superseded by approved Indigo–Slate. Recoloring Lens selected-row brown — **Reason:** existing `rgba(240, 180, 41, 0.12)` stays. JS PnL — **Reason:** packed notional only.

**Consequences:** Frozen `c6bfa70`. Includes follow-ons `STAR-MICROSCOPE-VISUAL-HIERARCHY-AND-PNL-POLISH-1` and `STAR-MICROSCOPE-AND-LENS-COLOR-HIERARCHY-1`. Do not reopen except a real defect. Overlay lifecycle stays parked.

---

## BACKTESTER-V1-CAPITAL-SIZING-AND-TIME-EXIT-SPEC — capital sizing and holdBars (Dec 2026)

**Context:** `fixedQty` defaulted to 1 BTC, so a $10,000 start did not size the position. Coin qty was user-facing. Time exit did not exist. Spec: `docs/strategy-lab/BACKTESTER-V1-CAPITAL-SIZING-AND-TIME-EXIT-SPEC.md`.

**Decision:** New modes `capitalAllocation` (default 100%) and `riskPercent` (1% when selected). Skip `no_qty` if risk notional exceeds 1× equity. Optional `holdBars`; time exit at 15m **close**, `Fill.Time` = open (Q5); `ignore`/sizing release at **T+15m**. New-run commission 0.05%/fill. Legacy `fixedQty`/`riskFraction` unchanged. `Project` may backdate time-exit equity to bar open.

**Rejected:** User-facing coin qty — **Reason:** Pin #18. Adapter-computed `fixedQty` — **Reason:** Spec would lie. Silent cap — **Reason:** D3 skip. `data.NextBarOpen` via next **observed** kline — **Reason:** gaps. Leverage/preview/`$` sizing — **Reason:** later. Redesign `Project` — **Reason:** frozen analytics.

**Consequences:** Frozen as `BACKTESTER-V1-CAPITAL-SIZING-AND-TIME-EXIT-IMPLEMENTATION-1` `5ccef1d`. Independent still stacks notional. Presentation is `BACKTESTER-V1-CHART-AND-JOURNAL-PRESENTATION-1`.

---

## BACKTESTER-V1-CHART-AND-JOURNAL-PRESENTATION-1 — charts, journal, KPI (Dec 2026)

**Context:** Multi-year axes lacked years; Drawdown had no `$`; journal had no PnL % or column order; KPI wrap left a hole; pin #18-style coin qty was already gone. Operator then required HOLD, Time results, and chart selection that does not jump.

**Decision:** Presentation-only. Adaptive `formatChartDay`; Drawdown `%|$` from Go `drawdownCash` vs running peak; Pack copies `entryNotional`; HOLD is packing-only period Open→Close with fees/slip, no funding; one snake KPI grid; CLOSED span from dash track count (2 / 3 / full row); Result `Time` from `exitReason`; `patchRunView` keeps Equity SVG; empty-plot clears selection; no chart hover help on the plot.

**Rejected:** JS PnL from start capital — **Reason:** frozen analytics. Rebuilding `.bt-main` / full `.bt-charts` on cross-run click — **Reason:** scroll jump and first-click legend dismiss. `grid-column: auto / -1` — **Reason:** parked CLOSED on the last track. Timeouts to keep the legend — **Reason:** mask the destroyed-node click.

**Consequences:** Frozen as `BACKTESTER-V1-CHART-AND-JOURNAL-PRESENTATION-1` `507f09e`. `Run` / `Project` / `Inspect` unchanged. Session packs from before `entryNotional`/`hold` need a new Run.

---

## BACKTESTER-V1-PRICE-CHARTS-AND-RESPONSIVE-WORKSPACE-1 — charts beside Backtester (Dec 2026)

**Context:** Backtester hid `#workspace-grid`, so trades could not be seen on price. KPI wrap stranded outcomes. Journal did not share the Microscope path.

**Decision:** Keep the existing chart grid. Splitter on Backtester’s left edge. One `handoffChartPoint(runId, tradeId)` for Journal, Equity, Drawdown, and unambiguous `bt:` markers. Overlays merge with Star research markers; incomplete trades have no invented exit.

**Rejected:** A Backtester-owned candle rail / forced 15m-1h-4h stack — **Reason:** duplicate MTF and a second renderer. Viewport media queries for KPIs — **Reason:** Backtester width is independent of the window. Separate Journal vs chart inspect paths — **Reason:** one trade, one destination.

**Consequences:** Live follow is suppressed via existing HISTORY seek; close proposes fresh live. HTF markers only paint when a candle exists at that unix second. Checkpoint `72607d6`.

---

## BACKTESTER-V1-TOOLTIPS-AND-EQUITY-CURVES-LABEL-1 — hover help and Equity Curves (Dec 2026)

**Context:** Controls lacked explanations; the chart heading still said Comparison after multi-run curves existed.

**Decision:** One Backtester help bubble (`#bt-help-tip`, class `nav-tip-bubble`). `data-tip` on controls, KPIs, journal headers, and chart titles. Debounce **800 ms**. Heading **Equity Curves**. Chart value hover stays on `[data-bt-tip]`. Pointer-events none; hide on leave and pointerdown.

**Rejected:** 0.8 ms delay — **Reason:** that is 800 microseconds and would flicker; the intended pause is 0.8 s. A second tooltip library — **Reason:** Lens already uses `nav-tip-bubble`. Native `title` for every control — **Reason:** delayed, styled, viewport-clamped tips.

**Consequences:** Presentation only. Frozen Go contracts unchanged. Checkpoint `30057e2`.

---

## BACKTESTER-V1-INSPECTION-AND-PIN-LIFECYCLE-1 — Inspect GET and pins (Dec 2026)

**Context:** The POST adapter stored ledgers in RAM but the frontend needed Inspect, pin overlay, reconnect metadata, and a full Pack when switching runs. Operator accepted after a Pack serialization check.

**Decision:** Freeze session APIs: `GET /api/research/backtests/{runId}/trades/{tradeId}` calls frozen `Inspect` on a copied ledger; `POST`/`DELETE …/pin`; `GET /api/research/backtests` headline snapshot; `GET /api/research/backtests/{runId}` returns the stored Pack. Active run is client-side. Pin cap 4 independent of ledger cap 8. Fail closed; unpin does not delete.

**Rejected:** Server-owned activeRunId — **Reason:** UI selection, not authority. LRU / current-slot eviction to force 1+4 — **Reason:** silent loss; keep 8+4 explicit. Snapshot carrying equity[] — **Reason:** list payload; full series lives on GET Pack. Discard — **Reason:** X is unpin.

**Consequences:** Frontend paints Go JSON only. Spec wording “current + 4 pins” vs eight ledgers remains documented actual behavior. Checkpoint `87b9274`.

---

## BACKTESTER-V1-ADAPTER-IMPLEMENTATION-1 — POST adapter (Dec 2026)

**Context:** Frozen UI foundation spec required a transactional research POST without changing `Run` / `Project` / `Inspect`. Operator accepted after a three-point defect audit (last-bar `DecisionAt`, dual-touch 1m, session cap).

**Decision:** Freeze `server/backtest.Execute` + `POST /api/research/backtests`. Period half-open on 15m **open** `DecisionAt`; preset `to` = `NextBarOpen(archive tip)`. 1m only via engine `Minutes` on dual-touch, load `[parentOpen, next15-1]`. Session cap 8, fail `session_full`, no eviction. Zero members = valid empty report. Failures leave the previous session untouched. Subpackage isolation from parked `server/` overlay tests.

**Rejected:** Changing preset `to` to tip open — **Reason:** would drop the last closed Star (`DecisionAt` = open). Prefetching all 1m into `Run` — **Reason:** engine already owns dual-touch via `Minutes`. LRU eviction at cap — **Reason:** silent loss; pin chapter must name current vs pin slots. Flattening exits at `periodToMs` — **Reason:** frozen engine incomplete. JS PnL — **Reason:** second truth.

**Consequences:** Next named chapter is Inspect GET + pin/session lifecycle. Do not start frontend until that API is frozen. Do not amend frozen `Run`/`Project`/`Inspect`. Checkpoint `7da247b`.

---

## BACKTESTER-V1-UI-FOUNDATION-SPEC — research workspace (Dec 2026)

**Context:** After freezing `Run` / `Project` / `Inspect`, the operator needed a single-run visual workspace: Lens draft → report → equity as trade index → Inspect, plus session pins, without a candle Microscope or a second condition builder.

**Decision:** Freeze `docs/strategy-lab/BACKTESTER-V1-UI-FOUNDATION-SPEC.md`. Adapter consumes the same evaluate POST body plus execution, required `startingEquity`, and research `[periodFromMs, toMs)`. Period filters `DecisionAt` after Evaluate; not an execution deadline. Empty post-filter membership is a valid empty `Project` report. Archive-end unresolved trades stay frozen engine incomplete. Pins overlay on exit-fill time; one active ledger. Session RAM. Frontend paints only. Implementation not authorized in this freeze.

**Rejected:** Mandatory Lens file save before Run — **Reason:** blocks fast draft experiments. Embedding a second Lens builder — **Reason:** two UIs for one Evaluate. Flattening trades at period `toMs` — **Reason:** manufactures incomplete/false closes. Reusing Lens `viewFrom`/`viewTo` as the experiment window — **Reason:** presentation count, does not change `Pass`. JS PnL/equity — **Reason:** second truth. Durable backtest SQLite on `history.db` — **Reason:** WAL / second writer. Treating zero members as HTTP failure — **Reason:** hides “no signals in regime.”

**Consequences:** Do not start `/api/research/backtests` or workspace chrome until the operator names an implementation chapter. Do not amend frozen `Run`/`Project`/`Inspect` for calendar behavior. Checkpoint `7a5e8f5`.

---

## BACKTESTER-V1-INSPECTION-1 — one-trade ledger inspection (Dec 2026)

**Context:** After freezing execution (`Run`) and analytics (`Project`), the operator needed a way to explain one trade without a second PnL model or schema growth. A read-only audit showed Trade → Signal → Trigger → Fills plus Spec is enough.

**Decision:** Freeze `Inspect(ledger, tradeId) (View, error)` as lookup, structural validation, and copy. Closed and `open_incomplete` only. Stored `realizedPnl` / `realizedR` / MAE / MFE are authoritative. Incomplete realized fields are unavailable `not_closed`, not defined zero. `OptionalTime` for MAEAt/MFEAt. `InspectReject` prefix `starbacktest inspect: `. Deterministic full-slice error precedence. UI and Trade Microscope are not this freeze.

**Rejected:** Adding ledger fields for inspection — **Reason:** audit READY WITHOUT SCHEMA CHANGES. Replaying `BuildStarStop` / `cashPnL` in Inspect — **Reason:** second truth. Treating incomplete as closed with zero PnL — **Reason:** hides a real status. Reusing float `Optional` for timestamps — **Reason:** different semantics. Calling `Project` from Inspect — **Reason:** layer contamination. Building Backtester UI in this freeze — **Reason:** prove Go layers first.

**Consequences:** Next authorized chapter is `BACKTESTER-V1-UI-FOUNDATION-SPEC-1` (spec only). JavaScript must not reconstruct fills or PnL. Do not reopen execution or analytics contracts except a real defect. Checkpoint `2fe93a6`.

---

## STAR-LENS-RSX-EXTREME-STEPS-BREAK-V2 — Steps break-depth membership (Dec 2026)

**Context:** Extreme Steps V1 selected any covering zone exit. Path knobs (`minStepDelta`, `pauseSlope`, `minRetraceDelta`) were descriptive only, so Stars often did not match the operator’s recovery-from-extremum shapes. The operator wanted a compact visual editor for interruption strength and duration, not a staircase counter.

**Decision:** Freeze Break V2. Membership uses signed speed toward the exit; a break is a slowdown then resumption; strength `1 − v_min / v_before` (reversal > 100%). Filters: `breakStrength`, `minBarsToExit`, optional exact `v_exit >= v_previous`. Omitted fields keep V1. New inserts default break 60% and 7 bars. Gear shows one Go-synthesized minimum Long pattern (not market data). Search stays; V1 path knobs stay in JSON, off the editor. Fast and the frozen V1 spec file are unchanged.

**Rejected:** Forcing min-steps = 2 — **Reason:** references vary; not the visual grammar. Absolute `PauseSlope` as the shape slider — **Reason:** smoothed RSX still moves more than 0.15/bar on a shoulder. Fastest-since-extremum pace — **Reason:** later slower legs look like breaks. Peak-basin / pace-floor controls — **Reason:** operator asked for simpler curvature. Epsilon on exit equality — **Reason:** operator forbade it until asked. Three static preview cards — **Reason:** not an adjuster. Morphing market data in the preview — **Reason:** teaching curve is synthetic.

**Consequences:** Do not reopen except a real defect. Do not treat as strategy or backtester authorization. V1 spec `STAR-LENS-RSX-CRITICAL-ZONE-EXIT-V1` stays frozen separately. Checkpoint `3df0513`.

---

## LENS-EVENT-CLAUSE-GROUP-PRESERVATION-FIX-1 — Fast/Steps stay in custom groups (Dec 2026)

**Context:** Editing Extreme Fast or Extreme Steps settings inside a custom ANY OF (or ALL OF) group dropped the leaf from the group and appended it under All conditions (root ALL OF). Stage 1 audit: `reconcileExpr` keyed leaves by full clause JSON, so a parameter change looked like a new condition.

**Decision:** For `rsx_extreme_fast` and `rsx_extreme_steps`, `leafKey` is `kind` + `interval`. Parameter edits update the existing leaf in place (id, parent, siblings, operator preserved). Other clause kinds still use JSON identity. Fast/Steps math, Go Evaluate/Explain, and `defaultExpr` auto-pair are unchanged. Test: `node web/star_lens_panel_test.js`.

**Rejected:** Matching every clause kind by a generic slot registry — **Reason:** continuous bound edits share the same `reconcileExpr` defect class but were out of this freeze. Redesigning the expression tree — **Reason:** the catalog write path was already slot-stable; only custom-tree reconcile was wrong. Treating Timer/Cross50 as part of this freeze — **Reason:** grouping defect first.

**Consequences:** Frozen `7cd286f`, origin match. Do not reopen except a real grouping defect. Continuous grouped-leaf bound edits remain a known limitation, not this freeze. Condition expansion (`STAR-LENS-CONDITION-ONBOARDING-AND-RSX-EXPANSION-1`) stays unstarted.

---

## LENS-GROUP-SELECTION-OPERATOR-FIX-1 — Group-as operator retention (Dec 2026)

**Context:** After selecting two All Conditions rows, choosing Any of in the selection toolbar immediately reverted to All of. Changing an already created group's operator worked.

**Decision:** Freeze the accepted toolbar fix. Empty boolean `data-expr-group-op` was treated as missing, so the change handler never stored the explicit operator. The handler now writes ANY OF / ALL OF into `state.exprOp`. Suggestions still initialize a new selection; Cancel and successful Group still clear that temporary state. Focused test `node web/star_lens_panel_test.js` passed. Checkpoint `f9738c3`, origin match. The same commit lands the previously uncommitted Lens expression / Fast/Steps / grouping bundle required by the panel files.

**Rejected:** Staging only the operator-fix hunks against the previous HEAD — **Reason:** those hunks depended on uncommitted grouping code. Committing navigator, study, or other dirty work — **Reason:** unrelated to this Lens freeze.

**Consequences:** Do not reopen except a real defect. Do not treat this freeze as authorization for Strategy or Backtester work.

---

## STAR-LENS-RSX-CRITICAL-ZONE-EXIT-V1 — Extreme Fast / Extreme Steps specification (Dec 2026)

**Context:** The operator wanted Lens temporal conditions for the first test strategy (RSX critical-zone exit, stairs/deceleration, adjustable clocks) without another Discovery/geometry research chapter. A single `rsx_zone_exit` with min/max dwell and 6–10 exit-age ranges mixed two episode shapes and tied validity to a Star lookback.

**Decision:** Freeze `docs/strategy-lab/STAR-LENS-RSX-CRITICAL-ZONE-EXIT-V1.md` as two independent Lens event types: `rsx_extreme_fast` (exact dwell ∈ {1,2,3}) and `rsx_extreme_steps` (min-run path measurements, no dwell filter). Shared post-exit lifespan originally `1 ≤ T−E ≤ N` (exit bar invalid); **superseded** by LENS-EVENT-AGE-CONTRACT-1 (`0 ≤ T−E ≤ N`). Covering-first then latest `E` (do not fail an expired later exit while an earlier covering episode remains). Star is a consumer via `M15.CloseTime` / `latestCloseIndex`, not event identity. `searchBars` is a search bound. Evaluate needs `ClosedRSXSource` over `SlotJurikRSX` / `ResearchRSXSettings`. Spec only.

**Rejected:** One `rsx_zone_exit` clause — **Reason:** Fast and Steps are different properties and may both hold. `exitAgeMin`/`exitAgeMax` and dwell min–max ranges — **Reason:** one exact Fast dwell and one `N`. Pick-latest-then-test-N — **Reason:** overlapping lifespans false-fail. Artificial Fast/Steps disjointness — **Reason:** a short poke may satisfy both. Fractal pivots for Steps legs — **Reason:** confirm delay vs short paths; min-run. Baking into Schema 3 / `Row` / `candidate_geometry` / `FeatureRuntime2` — **Reason:** existing RSX replay; no second engine. Implementation, strategy, backtester, optimization in this freeze — **Reason:** spec-only.

**Consequences:** Do not reopen except a real spec defect. Do not start implementation, strategy, or backtester until named. HTTP kline handle, chart host, Jurik warmup, and Steps `searchBars` default stay unresolved. Geometry V1 and M15×H1 latest-attached stay closed/unnamed. Checkpoint `e65507b`.

---

## STRATEGY-LAB-STUDY-GEOMETRY-V1-D1-H4-DESC-1 — HTF reuse and D1/H4 descriptive stack (Dec 2026)

**Context:** After Geometry V1 paint, the operator authorized HTF reuse inventory, then one-row-per-D1 H4 ChanMid vs D1RSX description, interval containment, latest-attached H4 comparison, same-close (85), and one-H4 later-close (462). No new Pearson.

**Decision:** Freeze the descriptive stack. Unique Discovery A∪B = 5335 Stars. Distinct candles: H1 5241 (reuse rare), H4 4727 (moderate), D1 2090 (90.57% of Stars share a D1). H4.ChanMid × D1RSX.Value: D1RSX is usually outside the distinct-H4 ChanMid interval (~93%); latest-attached signed difference typically ~9 oscillator units, never EQUAL in sample; 85 same-close vs 462 later-close one-H4 days do not change that gap. Geometry result SHA `f8fee940c7ceebad8ee31470c56455234b348c12c3ebf6407c04a564d0ccdc0b` unchanged. Spec remains `4b4877e`. Artifacts: geometry.v1 runner + `discovery-orange-rsx-geometry-v1-*.json` + five D1/H4 CSVs under `research/starstop/studies/`. Not Lens. Next named chapter: `M15.ChanMid − H1RSX.Value` latest-attached signed difference (least HTF reuse), still without Pearson.

**Rejected:** More D1 close-clock slices — **Reason:** 85 vs 462 does not move the ~9-unit description. Dependence-corrected ρ in this freeze — **Reason:** inventory and signed differences only. Treating LatestAttachedH4 as calendar-day close — **Reason:** Star causal clock; often after D1 close. Interval inclusion as confirmation — **Reason:** different formulas; width mechanically raises INSIDE. Mixing Navigator/web dirty tree — **Reason:** parked overlay.

**Consequences:** Do not reopen this stack except a real artifact/hash defect. Do not start M15×H1 latest-attached until the operator names it. Checkpoint `c36afdb`.

---

## STRATEGY-LAB-STUDY-GEOMETRY-V1-PAINT-1 — paint-only correlation matrix (Dec 2026)

**Context:** READ-1 froze four descriptive facts. The operator authorized an in-chat consumer of frozen `discovery-orange-rsx-geometry-v1-result.json` (SHA `f8fee940c7ceebad8ee31470c56455234b348c12c3ebf6407c04a564d0ccdc0b`) to see whether ChanMid × next-TF RSX was a selective stripe or a filled block.

**Decision:** Close the paint-only chapter. The 16×16 matrix (mirrored `{i<j}`; no new ρ) shows the three ChanMid × next-higher-TF RSX **value** cells as a **selective stripe**: same-TF ChanMid×RSX stays weak; skip-one is milder, not ~0.95. Preserve a **second, separate** observation: H1 MidSlope × H4 RSX Slope and H4 MidSlope × D1 RSX Slope are strong (~0.82–0.84) while M15 MidSlope × H1 RSX Slope is not (~0.17). Strongest stored negative is M15.MidSlope × RSX **value** (−0.6749), not slope×slope. Coverage: 91 pairs n=5335 / nMissing=0; 29 pairs n=5331 / nMissing=4 (D1 slope fields). Result JSON, spec `4b4877e`, and READ-1 facts stay unchanged. Directional **summaries** were painted; the 3×3 sign cells remain in JSON and were not invented. Next named chapter: HTF observation-reuse inventory only.

**Rejected:** One universal +1 TF offset law — **Reason:** value stripe and slope pairs are different measurements and the M15→H1 slope cell is weak. Reopening Geometry V1 or recomputing ρ — **Reason:** paint chapter complete. Strategy Lab heatmap product — **Reason:** in-chat consumer was the chapter. Rebuilding the view for 3×3 sign cells — **Reason:** not required for the stripe question. Lead/lag, confirmation, Lens, dependence-corrected ρ in this freeze — **Reason:** not this chapter. HTF reuse implementation in this freeze — **Reason:** next named chapter.

**Consequences:** Do not reopen PAINT-1 except a real paint/source mismatch. HTF reuse and D1/H4 description are **STRATEGY-LAB-STUDY-GEOMETRY-V1-D1-H4-DESC-1**.

---

## STRATEGY-LAB-STUDY-GEOMETRY-V1-READ-1 — first Discovery geometry result, interpretation freeze (Dec 2026)

**Context:** Geometry.v1 runner and first unique Discovery A∪B result exist. Cross-family audit showed catalog → Schema 3 → `Row.Number` mapping is correct; ChanMid is volume-RSI oscillator space, not USD. Operator accepted a descriptive freeze, not a market mechanism.

**Decision:** Freeze interpretation of `research/starstop/studies/discovery-orange-rsx-geometry-v1-result.json` at four facts only: (1) same-TF MidSlope × RSXSlope is a real negative relationship in this sample; (2) same-TF ChanMid × RSX is weak; (3) ChanMid(TF) × RSX(next higher TF) is a strong positive linear association in this sample; (4) those pairs are not a swapped ID, USD mix-up, or field copy. Result bytes stay unchanged. Spec freeze remains `STRATEGY-LAB-STUDY-GEOMETRY-V1` (`4b4877e`). Next named chapter is a **paint-only** heatmap consumer of the stored 120 pairs (mirror `{i<j}`; no new ρ; directional cells only from existing tables). Catalog `unit: price` on ChanMid is a separate metadata debt.

**Rejected:** Lead/lag, confirmation, equivalent smoothing, or “offset law” as accepted explanation — **Reason:** Pearson is symmetric; no temporal study. Lens / Holdout / outcomes / A-vs-B ρ — **Reason:** structure description only. Recomputing correlations in a viewer — **Reason:** paint consumes Go JSON. Strategy Lab heatmap product in this freeze — **Reason:** smallest next chapter is paint-only, possibly in-chat. Changing ChanMid catalog unit in this freeze — **Reason:** metadata, not the frozen result. Independence / all-BTC-bars generalization — **Reason:** Discovery A∪B; HTF values repeat across Stars.

**Consequences:** Do not reopen the four facts except a real result-file or mapping defect. Paint-only matrix is **STRATEGY-LAB-STUDY-GEOMETRY-V1-PAINT-1**. Do not treat 0.95 as a trade edge. Docs-only; git SHA when the operator commits.

---

## STRATEGY-LAB-STUDY-GEOMETRY-V1 — Discovery orange × RSX geometry contract (Dec 2026)

**Context:** Residual RSX V4 on 429 orange parent Stars is not Discovery-wide structure. A heatmap of Pearson/Spearman cannot be painted from V0–V4 quantile results. The operator approved a named 16-field geometry study (orange ChanMid/MidSlope × RSX value/slope, four TFs) on unique Discovery A∪B, then hashing correction, then specification freeze — not a runner.

**Decision:** Freeze `docs/strategy-lab/STUDY-DEFINITION-GEOMETRY-V1.md`. Versions `study-definition.geometry.v1` / `study-result.geometry.v1`. Population = unique Discovery A∪B of frozen orange-midline V0 snapshots. Sixteen catalog IDs in listed order; 120 pairwise-complete Pearson + midrank Spearman pairs; separate directional tables (RSX neighbors, orange neighbors, same-TF orange×RSX slopes, two four-TF codes). `sideAlign: false`. `definitionHash` = SHA-256 of exact definition **file bytes** (field order is identity). V0–V4 keep `hashStudyDefinition`. Result coefficient rounding is not part of that hash. No `definitionFileHash` on the geometry result.

**Rejected:** Viewer or heatmap before a hashed result — **Reason:** paint must consume Go JSON. Reusing `hashStudyDefinition` — **Reason:** it sorts `fields` and hashes quantile knobs this study does not have. Dual `definitionHash` + `definitionFileHash` on geometry.v1 — **Reason:** one identity. Residual 429 as the population — **Reason:** mixture of orange cells, different question. Catalog 191 / Accel / Signal / MinusSignal / Matrix extras — **Reason:** named family only. `sideAlign: true` — **Reason:** market-state geometry, not trade-relative A/B. Outcome / A-vs-B stratified ρ / Holdout / Lens — **Reason:** structure study. Implementation in this freeze — **Reason:** spec-only chapter.

**Consequences:** Spec freeze in docs. Git SHA when the operator commits. Runner, first Discovery result, and heatmap remain unauthorized until named. Do not reopen except a real spec defect.

---

## STRATEGY-LAB-STUDY-V4-B — conditional parent runner (Dec 2026)

**Context:** STRATEGY-LAB-STUDY-V4 froze the spec. The operator authorized `RunStudy` v4 on the existing path: parent edge replay, nested quantiles, raw sign-tuple, fail-closed hashes, then an engine-check RSX instance inside the orange residual. Not Findings or Lens.

**Decision:** Freeze `study-definition.v4` / `study-result.v4` on `forecast/starlens` + `cmd/star_study`. Parent membership is hashed V3 result+definition, replayed with stored edges, locked to 209/220/429. Nested `discovery_rank_v1` on parent members. Patterns are raw `sign_tuple` (`0` ≠ missing). v1–v3 reject `parent`/`patterns`. Hash DTO uses `*StudyPair` so v0–v3 `definitionHash` is unchanged. Artifacts `orange-residual-rsx-v4-def.json` / `orange-residual-rsx-v4-result.json` are engine verification, not a certified 3-way or Lens condition. Report `docs/strategy-lab/STUDY-V4-IMPLEMENTATION.md`. Tests: `go test ./forecast/starlens/ -count=1`.

**Rejected:** Fake residual Lens snapshots — **Reason:** same as V4 spec. Changing v3 `definitionHash` via empty `parentPair` JSON — **Reason:** would invalidate frozen orange V3. Interpreting the RSX result in this freeze — **Reason:** sparse pattern cells; conditional ≠ interaction. Findings / V0-C / k-way search — **Reason:** still unauthorized. Bundling overlay or `populations/` — **Reason:** not this chapter.

**Consequences:** Spec V4 stays frozen. Checkpoint `0d19d16` (origin `2cff6ec`). Next authorized work is a **research read** of the v4 result, not more engine. V0-C / Findings remain unauthorized.

---

## STRATEGY-LAB-STUDY-V4 — conditional parent study contract (Dec 2026)

**Context:** Named RSX structure inside the frozen orange M15×D1 residual `(3,1)∪(4,1)` cannot be expressed on `study-definition.v0`–`v3`. Those versions read full A/B Lens snapshots. A hand-cut residual snapshot with the same recipes would pass `validateStudySnapshots` and misrepresent the population. Frozen V3 cells store counts, not StarRefs.

**Decision:** Freeze `docs/strategy-lab/STUDY-DEFINITION-V4.md` as the conditional-study contract. Parent identity is hashed result + definition files; membership is **edge replay** with fail-closed cell counts (209/220/429 unique for the first instance); nested quantiles use `parent_members` and existing `discovery_rank_v1`; `sign_tuple` patterns are raw (`0` ≠ missing); `parentMembership` retains cell of origin. Conditional evidence is not certified k-way interaction. V0–V3 unchanged.

**Rejected:** Fake Lens children as the residual — **Reason:** recipe check does not bind Evaluate membership. Re-ranking orange on 429 Stars — **Reason:** that is a different parent. H1-only RSX — **Reason:** MTF structure is the question. Cartesian RSX / Accel / SignalSlope — **Reason:** over-calc on 429. Calling a nested split a 3-way — **Reason:** no lower-order orange×RSX baseline. Disposable extract as `star_study` — **Reason:** no definition hash. Implementation in this freeze — **Reason:** spec-only chapter.

**Consequences:** Spec freeze only at `4f43557`. Runner is **STRATEGY-LAB-STUDY-V4-B**. V0-C / Findings / auto combination search remain unauthorized.

---

## STRATEGY-LAB-STUDY-V3 — pair-valid pools, interaction kinds, orange-midline review (Dec 2026)

**Context:** Architecture V1 specified named interaction kinds without implementing them. V0-B remains the archive runner. The operator needed fail-closed new definition versions, pair-valid unique pools, occupancy independence, then outcome lift/odds references, then a real orange-midline read — not Findings or V0-C.

**Decision:** Freeze `RunStudy` extensions: `study-definition.v1` (pair-valid tables), `v2` (`membership_independence`), `v3` (`outcome_lift_product` / `outcome_odds_product`, one `interactionBaselineKind` per definition). Outcome models fail closed on A/B overlap and on odds rates 0 or 1; do not clamp lift `pExpected`. Orange-midline V3 artifacts and reviews are research evidence: occupancy ≠ outcome; M15×D1 `(3,1)`/`(4,1)` residual is isolated and not a Lens condition. Populations stay untracked.

**Rejected:** Interaction keys on v0/v1/v2 — **Reason:** silent omit / dishonest advertisement. Multiple interaction kinds in one result — **Reason:** one statistical question per artifact. Cohort lift as interaction — **Reason:** already on the pair-valid lift column. Findings / V0-C in this freeze — **Reason:** no visualization until the numbers were read; still unauthorized. Holdout or threshold search on M15×D1 — **Reason:** that would be fitting, not this review. Bundling `populations/` or parked overlay — **Reason:** not this chapter.

**Consequences:** V0-B `study-definition.v0` path unchanged. V0-C, Finding library, k-way, temporal remain unauthorized.

---

## STRATEGY-LAB-RESEARCH-ARCHITECTURE-V1 — evidence-system contract (Dec 2026)

**Context:** V0-A/V0-B freeze a named-pair Discovery runner. The operator needs a Lab that preserves weak threads and combines them later, without exhaustive search or merging Lens AND into joint statistics. Compare must eventually show research without becoming the calculator.

**Decision:** Freeze `docs/strategy-lab/RESEARCH-ARCHITECTURE-V1.md`. Two engines (Lens filter vs research). Named univariates/pairs/optional k-way. `liftBaselineKind` vs optional `interactionBaselineKind` (`membership_independence`, `outcome_lift_product`, `outcome_odds_product`). Overlap fail-closed for outcome-class models. Findings bind `resultHash` of the result artifact from the first Finding implementation. New analysis uses a new definition version so V0-B fail-closes. No V0-C in this freeze.

**Rejected:** Product of lifts as independence — **Reason:** not the odds/LR model. Cohort lift as interaction — **Reason:** V0-B already reports that; UI would lie. Optional later `resultHash` in identity — **Reason:** would rename Findings. Ignore unknown definition keys — **Reason:** silent incomplete studies. Cartesian/beam search, temporal FSM, second study engine — **Reason:** sockets and cost.

**Consequences:** Spec only. Checkpoint `3f61209` (origin `fa0fa95`). V0-C / Finding library / k-way remain unauthorized.

---

## STRATEGY-LAB-STUDY-V0-B — deterministic study runner (Dec 2026)

**Context:** V0-A froze the research-process spec. The operator needed a standalone Discovery A/B runner that preserves saved membership, labels unique vs membership denominators, and emits a compact `study-result.v0` without Compare UI, Lens children, or Holdout fitting.

**Decision:** Freeze the runner in `forecast/starlens` (`RunStudy`) and `cmd/star_study`. Canonical real-data artifact `research/starstop/studies/orange-midline-v0-final.json`. Candidate ranking stays V0-A (lift, then nA, then stable ties); `with`/`against`/`flat` remain diagnostics; Wilson is evidence, not a rank gate. Orange-midline **research** finding is inconclusive and is not a trading-condition freeze. Operator snapshots under `populations/` stay untracked.

**Rejected:** Ranking sign classes as candidates — **Reason:** different question from quantile ranges. Wilson `pLo > p0` as a selection gate — **Reason:** would change frozen ranking. Retuning bins to force a prettier table — **Reason:** that turns process into search. Bundling population JSON or parked Navigator files — **Reason:** not the runner contract. V0-C charts in this freeze — **Reason:** no authorized Compare chapter.

**Consequences:** Technical freeze of the runner ≠ acceptance of orange-midline Lens clauses. V0-C remains unauthorized. Checkpoint `2b41c25` (origin `cf11ffd`).

---

## STRATEGY-LAB-STUDY-V0-A — research process spec (Dec 2026)

**Context:** Lens is good at named populations, not at discovering which orange-midline ranges distinguish Target-first from Stop-first Stars. Manual threshold populations do not scale. The operator wants a reusable study process (generic field IDs, all four Schema 3 TFs, compact report) before any strategy, Holdout, or Compare charts.

**Decision:** Freeze `docs/strategy-lab/STUDY-V0-A.md` as the research-process contract. First study series is Volume RSI EMA5 **channel orange midline** (`ChanMid` / `MidSlope` / `MidAccel` on M15, H1, H4, D1), not `Ema5` and not VWEMA. Cohorts: A = 1R reached + `r1DistancePercent >= 0.005`; B = `STOP_FIRST` + 1R `not_reached` + same floor. Runner intersects Discovery. Causal clock is 15m close for HTF. Definition ≠ result. V0-B/V0-C stay unauthorized.

**Rejected:** First study on `Ema5` — **Reason:** operator named the orange channel middle (`SMA(24)` of EMA5). Restricting V0 to 15m–1h only — **Reason:** that would make 4h/1D a new chapter; TFs are spec rows. Speculative pre-Star windows in V0 — **Reason:** sockets, not unused measurement kinds. Evolving Compare into a research workspace in V0-A — **Reason:** Compare freeze; charts are V0-C after a real result. Holdout/strategy/auto-Lens/agent in this freeze — **Reason:** process first. Cartesian combo search — **Reason:** overfitting and token cost.

**Consequences:** Operator accepted and froze `4c0c5f1`; origin matches at `2beb5bc`. No Go/UI in this freeze. Next named chapter is V0-B only when assigned.

---

## STRATEGY-LAB-COMPARE-RETIRED-LIST-1 — Compare excludes retired snapshots (Dec 2026)

**Context:** BUILD is an Entry/lineage tree that skips `retiredSnapshotIDs`. Compare A/B listed every provenance-eligible snapshot still loaded from disk. After Entry delete, Stage 3 retires unreferenced IDs in `entries.json` and keeps files. Those retired snapshots stayed `compareEligible`, so Compare kept old hashed test rows while new saves were hard to see in the native select. Save/delete already refetch `/sources`.

**Decision:** `compareSourceEligibility` returns false with reason `retired snapshot` when the ID is in the Entry index retired list. `compareChoices` / `fillCompareSources` also drop `retiredSnapshotIDs`. Provenance-mismatch note does not count retired rows. POST Compare still uses provenance `compareEligibility` (algebra unchanged). BASED parents stay out; certified BASED children stay eligible when provenance matches.

**Rejected:** Making Compare list BUILD Entries — **Reason:** Compare is snapshot membership, not catalog aliases. Deleting snapshot files on Entry delete — **Reason:** Stage 3 files stay; descendants may still need the parent snapshot. Auto-reviving retired IDs to “sync” menus — **Reason:** retirement is the hide rule. Treating this as a missing `/sources` refresh — **Reason:** both menus already refill from the same GET.

**Consequences:** Operator accepted and froze `3b596eb`. Snapshot files and IDs unchanged. `go test ./server/` still does not compile on parked overlay; JS panel tests pass.

---

## STRATEGY-LAB-CHAPTER-C1 / C1.1 — Star Lens shared label explainer (Dec 2026)

**Context:** Operators needed short meanings for Lens controls without a second help UI. C1 six BUILD labels did not appear until hover used bubbling `mouseover` (ancestor `mouseenter` never fired). C1.1 asked for the rest of the menu. Native `<select>` options cannot host a custom bubble.

**Decision:** One `LABEL_EXPLAIN` dictionary, one `#star-lens-label-tip` (`position:fixed`, moved to `document.body`), 200 ms hover delay, immediate keyboard focus. Catalog fields map to one leaf key per TF. Cursor on hosts is `inherit`, not `help`. Intro/All-conditions `i` stay immediate hover + click-to-pin.

**Rejected:** Per-control timers — **Reason:** C1 law. `cursor: help` — **Reason:** looks like a clickable hint. Tooltips on native option popups — **Reason:** unreliable. Inventing RSX/TVAge formulas — **Reason:** not established in this chapter.

**Consequences:** Operator accepted and froze C1+C1.1 at `be426ef`. Evaluate, B1 recipes, B2 units, Compare, and identity unchanged.

---

## STRATEGY-LAB-CHAPTER-B2 — 1R distance % (Dec 2026)

**Context:** Operators needed to drop Stars whose planned 1R target is too small for commissions/spread. MFE % is path excursion, not planned geometry. A 0.5%-before-stop capture question is a different unauthorized chapter.

**Decision:** Derive `r1DistancePercent = StopDistance / EntryPrice` at Lens `convertRow` from the frozen 0.15 outcome file. Store a fraction (`0.5` display → `0.005`). Existing continuous clauses. Compact control beside Target: comparator, number, `%`. A finite number enables the clause; empty disables it. Population is AND with `R1 reached`.

**Rejected:** Using MFE % ≥ 0.5 — **Reason:** wrong measurement. Filtering raw `stopDistance` in dollars — **Reason:** not a percent of entry. New Diagram `FIELDS` row / checkbox — **Reason:** operator wanted a small Target-row control. Rewriting `star_sl_outcome.json` — **Reason:** operands already persist. Pre-stop capture / new clause kind — **Reason:** out of scope.

**Consequences:** Operator accepted and froze locally `1620a95` (no push). Outcome digest, B1 recipes, R classification, Compare identity, and MFE/MAE units unchanged. New saves that include the clause get a new hash.

---

## STRATEGY-LAB-CHAPTER-B1.1 — Outcome simple view and Advanced fold (Dec 2026)

**Context:** B1 Target/Outcome presets sat beside the raw 1R/2R/3R/Stop/Status row, so the form showed two TP/SL stories. Fold state was lost on reload if it lived only in RAM.

**Decision:** Simple view is Parent, Target, Outcome (label was Vs stop), help sentence, then Advanced, then Side/Name/Save. Raw event controls stay in `Advanced outcome filters` on the same scrape path. Workspace v2 chrome `advancedOpen` restores after reload. Auto-open Advanced only on a transition into Custom or unmatched load; recognized presets collapse; user toggle is not overridden by later scrapes. `lastVsOutcome` is restored with the workspace so a closed Custom draft does not re-open on the next edit.

**Rejected:** Deleting raw controls — **Reason:** they remain the clause writers. A second Stop selector — **Reason:** Outcome already encodes stop-before. Putting `advancedOpen` on Entry/snapshot hash — **Reason:** presentation only. Re-opening Advanced on every Custom scrape — **Reason:** would fight a manual collapse.

**Consequences:** Operator accepted and froze locally with B1 (no push). Recipes, Evaluate, identity, Chapter A percent conversion unchanged.

---

## STRATEGY-LAB-CHAPTER-B1 — Target vs Outcome presets (Dec 2026)

**Context:** Operators needed “this R before stop” without a new Go outcome kind. Existing clauses already encode 1R–3R reached/not_reached and Status (survived / stop first / unordered).

**Decision:** UI presets compose existing `r` and `status` only. Target first is `r` reached at that level (no stop clause). Stop before target is Status stop first plus that R not_reached. Unordered / Neither / Unordered (ambiguous) follow the approved B1 recipes. 1R has no Ambiguous. Unmatched form-owned clauses show Custom. Matching is exact; Status wire aliases (`STOP_FIRST`, …) still match.

**Rejected:** New Go `kind` or archive fields — **Reason:** frozen WalkStarOutcome. Adding `stop` touched to Target first — **Reason:** later SL after TP is allowed. Using “all UNORDERED” for 2R/3R C — **Reason:** higher R reached plus lower R not_reached is the intended cut.

**Consequences:** Operator accepted and froze locally with B1.1 (no push). No Evaluate/`holds` change.

---

## STRATEGY-LAB-COMPARE-BASED-PARENT-1 — Compare children of BASED sources (Dec 2026)

**Context:** Save writes a lens child whose `parentId` is the BASED snapshot (`source:survived`, `source:stop_first`, …). The BUILD picker lists the Entry. Compare A/B only lists `compareEligible` snapshots. `compareParentOf` resolved Universe and saved lens files, not RAM BASED sources, so those children were marked `missing parent` and hidden. The Compare note called that a different dataset.

**Decision:** `compareParentOf` resolves `store.sources` the same way `evalSource` does. A certified lens child of a live BASED parent is Compare-eligible when provenance matches the current Universe. BASED rows themselves stay ineligible (`unsupported population type`). Historical foreign-provenance children stay ineligible. Compare algebra, POST `{a,b}`, and identity hashes are unchanged.

**Rejected:** Listing BASED sources in A/B — **Reason:** they are RAM cuts, not saved snapshots. Migrating old Universe ids — **Reason:** Compare V1.2. Treating missing BASED parent as incompatible provenance in the UI copy — **Reason:** that note is for digest mismatch; this freeze only opens the parent join.

**Consequences:** Operator accepted and froze locally (no push unless asked). Overlay lifecycle stays parked. `go test ./server/` still fails to compile on parked overlay.

---

## STRATEGY-LAB-CHAPTER-A — MFE/MAE percent points and saved-child restore (Dec 2026)

**Context:** Lens MFE % / MAE % sent the number box as the stored fraction, so `0.5` meant 50%. Loading a saved child restored catalog coordinates but not the lower outcome controls. BASED parent membership was invisible beside those controls.

**Decision:** UI shows percentage points; Evaluate/Save keep fractions (`0.5` → `0.005`). Hist/slider/click use the same display unit. `syncFormControlsFromDraft` restores MFE/MAE, R, Stop, Side, and Status from child clauses. Read-only `Parent:` names `evalParentSource` and is not a clause. BASED pick still clears the child draft. Load opens the catalog editor on the first non-form-owned field.

**Rejected:** Rewriting stored `0.005` clauses to `0.5` — **Reason:** identity and archive stay fractions. Copying BASED filters into `draftClauses` on load — **Reason:** would change the child hash. Relabeling `STOP_FIRST` / `SURVIVED_WINDOW` or adding target-before-stop — **Reason:** frozen outcome recipe; later chapter. Tooltips / Status menu redesign — **Reason:** Chapter A is units, restore, and parent caption only.

**Consequences:** Operator accepted and froze Chapter A locally (no push). Overlay lifecycle stays parked. Target-before-stop and 0.5%-before-stop data are not this freeze.

---

## STAR-LENS-CHROME-1 — sticky counts and catalog group rows (Dec 2026)

**Context:** Population counts scrolled away with the catalog. The Lens intro paragraph occupied header space. Group labels (15m, WOZDUH, RSX) needed a quiet bar without changing picker or Evaluate.

**Decision:** Sticky `.star-lens-chrome` holds Build/Compare/New, intro `i`, and counts. Intro text is `INTRO_TIP` (`position:fixed`), same mechanic as All conditions. Group `<summary>` uses flex + `▸`/`▾`; fills `#252a36` (TF) and `#20242e` (family). Native details marker is hidden on those rows only.

**Rejected:** `display:block` on summary for the fill — **Reason:** Chromium drops the disclosure triangle. Very dark `#1c212c` / `#181c26` — **Reason:** operator could not see the bar. Sticky coordinate search under the chrome — **Reason:** it overlapped the header.

**Consequences:** Operator accepted; not a freeze. Overlay lifecycle stays parked. D1/Stage 3 picker semantics unchanged.

---

## STAR-MICROSCOPE-CONDITION-INSPECTION-POLISH-1 — compact All conditions (Dec 2026)

**Context:** Microscope All conditions dumped the raw Explain `event` object (episode ids, clocks, efficiency, path length). The list was unreadable. Operator asked for one name line per rule, settings inside expand, no right-hand PASS/FAIL/UNAVAILABLE text, no UNAVAILABLE rows, and expand state that survives Star change.

**Decision:** Shape existing Explain JSON in the UI. Collapsed row is timeframe + name, colored by pass/fail. Expand shows type-specific essentials (Steps V2: direction, break vs required, bars to exit, optional exit accel, Search; Fast: dwell vs required, N, Search). Hide `unavailable`. Persist fold by clause identity on toggle; ignore toggle while remounting. No Go membership or Explain schema change.

**Rejected:** Settings on the collapsed line (GPT draft) — **Reason:** operator required simple rows. A second JS explanation engine — **Reason:** presentation only. Showing unavailable as gray rows — **Reason:** operator forbade display. Index-keyed folds — **Reason:** hiding unavailable reorders rows and remount forgot native collapse.

**Consequences:** Operator accepted and froze. Chapter 1 Explain contract unchanged. Tests: `node web/star_inspection_conditions_test.js`. Do not reopen except a real defect. Checkpoint `533a0a1`.

---

## STAR-MICROSCOPE-CHAPTER-1 — walk ordinal and per-Star condition explain (Dec 2026)

**Context:** Microscope titled Stars by universe `index+1` while the navigator used Lens walk ordinal `k / N`. Slice E still had no per-Star All conditions. Membership AND in Go already existed; the UI needed pass/fail/unavailable without a second engine.

**Decision:** Card primary number is `StarResearch.getState()` ordinal and walkLength. Catalog index is secondary. Conditions come from the last successful Evaluate snapshot (`source` + `clauses`), not live `draftClauses`. `starlens.Explain` returns pass/fail/unavailable beside unchanged `holds`. `POST /api/research/star-lens/explain` uses the lens table. Parent membership is a separate line (`inParent`); clause colors are not used to fake parent exclusion. Unavailable covers missing observations, NoR, NoStop, unattached coordinates, NaN/Inf, unknown side. Observed zero `same_direction` stays fail.

**Rejected:** Recalculating clauses in JavaScript — **Reason:** second engine. Changing `holds` so missing is not a membership fail — **Reason:** certified counts. Painting all conditions red when the Star is outside the walk — **Reason:** a non-member can still pass some clauses. Using inspection snapshots for Explain — **Reason:** coordinates live on the lens table. Live BUILD draft as the Microscope definition — **Reason:** unsaved edits are not evaluated.

**Consequences:** Operator accepted and froze Chapter 1. D2 load-saved definition remains later. Overlay lifecycle stays parked.

---

## STAR-RESEARCH-WORKSPACE-V1-POP-STAGE-3 — lineage picker, delete retire, BASED/SAVED (Dec 2026)

**Context:** Stages 1–2 left a Built-in/Saved list plus inspect-only lineage. Delete removed the Entry but sources still listed the snapshot file, so the tree showed Unnamed snapshot and descendants looked like files under a ghost parent.

**Decision:** One dropdown is the ancestry tree. BASED holds the eight built-ins; SAVED holds user snapshots with real ParentID among themselves (not nested under BASED). One node per snapshot ID; aliases are metadata. Load/pick on node click. Delete still never removes snapshot files; last Entry retires the ID. The picker skips retired IDs and attaches surviving children to the next visible ancestor without rewriting ParentID (eval parent stays the retired file). Catalog load opens folds so saved conditions show checkmarks. Expansion keyed by snapshot/group ID in localStorage.

**Rejected:** Always-visible second lineage panel — **Reason:** two pickers. Built-in/Saved list plus lineage in one menu — **Reason:** duplicate names. Mutating child ParentID on delete — **Reason:** would change Evaluate membership. Deleting snapshot files that descendants still reference — **Reason:** immutability and eval. Joining all alias names into the node label — **Reason:** looks like parent→child copies. Search list in this freeze — **Reason:** lineage-only menu.

**Consequences:** Operator accepted and froze Stage 3. Microscope E remains later. Overlay lifecycle stays parked.

---

## STAR-RESEARCH-WORKSPACE-V1-POP-STAGE-2 — picker name search (Dec 2026)

**Context:** Stage 1 picker listed Built-in and Saved in full. As saved Entries grow, finding a name needed a filter without changing research semantics.

**Decision:** Frontend-only search in the existing compact picker. Persistent `type="search"` beside a list container that `renderPicker` rewrites. `state.popSearch` is RAM-only (not workspace v2, not dirty fingerprint). Filter is trimmed case-insensitive substring on display names; group order preserved; empty groups omitted when querying; no matches → `No matching populations.` Open focuses search; close clears query; Escape clears then closes. Trigger counts stay catalog membership, not Lens Evaluate.

**Rejected:** Searching clauses or IDs — **Reason:** Stage 2 is name navigation. API/Go filter — **Reason:** names already on GET sources. Folders, drag, Copy/Delete — **Reason:** Stage 3. Snapshot-parent trigger rewrite — **Reason:** optional; Stage 1 copy kept. Arrow-key selection — **Reason:** extra controls.

**Consequences:** Operator accepted and froze Stage 2. Stage 3 and Microscope E remain later. Overlay lifecycle stays parked.

---

## STAR-RESEARCH-WORKSPACE-V1-POP-STAGE-1 — entry catalog, load, Save vs Update (Dec 2026)

**Context:** D1 saved immutable snapshots and used the source dropdown as parent. The operator needed to reopen a definition, revise it, save a new named row, and still filter further from a saved set, without hashes in labels or more permanent buttons.

**Decision:** Three identities: Entry (stable id, unique name, current snapshot), Snapshot (existing `populationID`), Parent snapshot (`ParentID`). Index `populations/entries.json`. Left-click saved = load clauses against original parent. Right-click **Use as parent**. Save always mints an Entry; Update retargets the editing target. Duplicate Save classified before any write (B then C then A). Names unique on Entries with `(n)` suffixes. Compare stays on snapshot `populations`. Workspace v2 stores `entryId`. Dirty = fingerprint vs baseline after load.

**Rejected:** Load button — **Reason:** selection loads. Overwriting a certified snapshot — **Reason:** identity and descendants. Select saved = parent (D1) — **Reason:** conflicts with load. Auto-suffix on Update — **Reason:** hides the intended label. Native `<select>` — **Reason:** no Use as parent menu. Folders/drag in Stage 1 — **Reason:** not needed for the daily loop.

**Consequences:** Operator accepted and froze Stage 1. Stage 2–3 and Microscope E remain later. Overlay lifecycle stays parked.

---

## STAR-RESEARCH-WORKSPACE-V1-D1 — multi-condition BUILD workspace (Dec 2026)

**Context:** The Lens evaluator already AND-combined typed clauses (Aligned-4). The catalog checkbox was a single-slot editor selection, so picking another coordinate replaced the previous clause. Add/Update/Remove then felt unlike the rest of the rail.

**Decision:** One `draftClauses` array. Catalog checkbox adds/removes membership for that Field ID. Name click opens the editor. Checked continuous edits update in place and Evaluate. Unchecked edits stage only. Aligned-4 still replaces with four `same_direction` clauses; session/workspace hints restore that kind on recheck. All conditions is a collapsible summary with a Navigator-style `i` tip, `position:fixed` outside the fold. Diagram settings wrap MFE/MAE only. **New** clears the unsaved draft to Universe (confirm if unsaved). Build/Compare only switch mode. `star-lens-workspace-v1` persists draft and chrome, not Evaluate counts.

**Rejected:** Add/Update/Remove as the only membership path — **Reason:** checkboxes looked like toggles but did not add. Merging Aligned-4 into an existing draft — **Reason:** would lose the four-clause identity. Checkbox confirm on every toggle — **Reason:** too slow. Merging D2 (load saved child definition) — **Reason:** parent still means filter further. Persisting `last.pass` / counts — **Reason:** they are not facts after reload.

**Consequences:** Operator accepted and froze D1. D2 and Microscope E remain later. Overlay lifecycle stays parked.

---

## STAR-RESEARCH-WORKSPACE-V1-SLICE-C-UI — compact save/rename chrome (Dec 2026)

**Context:** Slice C used two name fields stacked with Save and Rename. Operator found that layout messy.

**Decision:** One `Name` text field. One row with `[ Save population ] [ Rename ]`. One help line. Rename stays hidden for Universe and built-in sources. Dark panel chrome on the text input. Identity and APIs unchanged.

**Rejected:** Separate rename field — **Reason:** duplicated the same string. Stretching the buttons — **Reason:** operator asked for compact adjacent controls.

**Consequences:** Operator accepted and froze this chrome. Slice C identity freeze remains `7d058c9`.

---

## STAR-RESEARCH-WORKSPACE-V1-SLICE-C — persistent population names (Dec 2026)

**Context:** Saved Star Lens children were labeled from clauses or a short SHA. The operator needed user-owned display names without changing research identity.

**Decision:** `Population.Name` is optional JSON metadata (`omitempty`). `populationID` stays parent + operation + provenance + clauses. Save asks for a name and stores it on the existing `{id}.json`. Rename updates only `Name` on that file (`RenamePopulation`). Identity collision returns the existing child with `alreadySaved: true` (HTTP 200). One UI resolver: stored name, then Universe / Aligned-4 / empty / unfiltered / clauses / short SHA. Duplicate selector labels append a short ID. HTTP save requires a validated name; engine `SaveChild` may omit name.

**Rejected:** Name in the identity hash — **Reason:** rename would mint a new population. A second naming database or folders/tags — **Reason:** no consumer. Overwriting on SaveChild collision — **Reason:** would silently replace membership metadata. Migrating historical files to inject names — **Reason:** legacy load already works. Microscope population header — **Reason:** no current surface.

**Consequences:** Operator accepted and froze Slice C. Aligned-4 / Compare code in the same Star Lens packages ships in this freeze commit so HEAD compiles; they are not their own freeze tags. Overlay lifecycle stays parked. `go test ./server/` still fails to compile on `buildNavigatorOnlyState`.

---

## STAR-RESEARCH-WORKSPACE-V1-SLICE-B — timeframe families, no OTHER (Dec 2026)

**Context:** First Slice B pass labeled missing `band` as OTHER, left Matrix in a global dump, and nested a 280px catalog scroller. Operator rejected that UI.

**Decision:** Group by Field/inspection ID into Wozduh, RSX, RSI (includes MACD), Relations, and neighbor labels `15m to 1h` / `1h to 4h` / `4h to 1D` inside the source timeframe. Display Daily as 1D. Microscope RSX line under the RSX family is **Value**. Relation rows keep both series colors. Catalog height is the Lens destination, not an inner frame.

**Rejected:** Generic OTHER for known lines — **Reason:** hid Wozduh. `Relations to 1h` copy — **Reason:** operator kept `15m to 1h`. Inventing RSI AD / HL2 — **Reason:** not Schema 3 fields.

**Consequences:** Operator accepted Lens menu and Microscope after the RSX label fix. Slice C naming is not this freeze.

---

## STAR-RESEARCH-WORKSPACE-V1-SLICE-A — two destinations, one chrome (Dec 2026)

**Context:** Lens was injected into the microscope scroller. One dock button opened a single long rail.

**Decision:** Keep one `#star-inspection` aside (width, resize, overlay, Sync). Two ToolDock destinations (`lens` | `inspect`), exclusive, boot closed. Mount `#star-lens` as a sibling of the microscope bar and scroll. Hide destinations with `hidden`; do not remount. Shared population and Star state stay in existing modules.

**Rejected:** Two asides / two widths — **Reason:** chart inset and Sync assume one chrome. A new navigation framework — **Reason:** ToolDock already owns visibility.

**Consequences:** Operator accepted and froze Slice A. Compare remains inside Lens. Family grouping, rename, clause-checkbox sync, and microscope condition marks are later slices.

---

## STRATEGY-LAB-COMPARE-V1 — membership compare, provenance eligibility (Dec 2026)

**Context:** Compare must use immutable saved populations and certified Lens pictures. Some on-disk children still carry a pre-Matrix Universe `parentId` and provenance.

**Decision:** Go owns set algebra and pictures (`Evaluate` with empty clauses). Browser paints. Sources list exposes `clauses` / `compareEligible` using the same parent and provenance rules as Compare POST. Ineligible historical children stay on disk with original ids; they are not selectable in Compare. Do not retarget or recertify them onto the live Universe.

**Rejected:** Migrating old children onto current provenance — **Reason:** would falsely certify a different data contract. A second population engine or new outcome metrics — **Reason:** pictures already exist. Ranking colors — **Reason:** Compare is descriptive.

**Consequences:** Operator accepted Compare V1–V1.2 (not a Compare freeze tag). The implementation sits in the Slice C freeze commit because Slice C was built on that Star Lens tree. NEXT is an operator-named plan, not Simulate/30m by default.

---

## STRATEGY-LAB-ALIGNED-4 — directional Lens, one saved child (Dec 2026)

**Context:** Aligned-4 is `d × VWEMA slope > 0` on 15m, 1h, 4h, and 1d. Scalar Lens can compare a field to a constant, not to Star side. Two side-split children are not one population identity.

**Decision:** Add typed `same_direction` (`kind`, `field`; side from `Row.Side`). Aligned-4 is four such clauses AND-ed, one `SaveChild`. Reuse the existing rail. Go evaluates; the browser posts clauses.

**Rejected:** Generic expression language / OR / NOT — **Reason:** frozen AND evaluator. Two up/down children as the product — **Reason:** later Compare/Simulate need one identity. Rebuilding snapshots or a second VWEMA path — **Reason:** Schema 3 already stores the four slopes. Special Aligned-4 evaluator — **Reason:** the clause is reusable.

**Consequences:** Operator accepted 2026-12-18. Not frozen. Not committed. `go test ./server/` remains blocked by parked overlay tests. Compare V1–V1.2 followed this decision.

---

## NAVIGATOR-SAME-TF-SLOT-ISLAND-1 — defer per-slot islands on duplicate TF (Dec 2026)

**Context:** Operator accepted Navigator load and paint when slots use **different** TFs (tests green). Setting the **same** TF on two slots still loads incorrectly: the later slot reuses the previous slot’s `symbol|interval|Price` island instead of its own window. Paint-only same-TF fallback is a separate parked item (`NAVIGATOR-SAME-TF-FALLBACK`).

**Decision:** Keep current shared-engine loading. Do not split islands per slot. Reopen only when the operator actually needs the same TF on more than one slot.

**Rejected:** Fix now (slot-owned Navigator series / demand identity) — **Reason:** unused product path; not worth the refactor until that use exists.

**Consequences:** Debt `NAVIGATOR-SAME-TF-SLOT-ISLAND-1` in `docs/OPEN_DEBTS.md`. Distinct-TF Navigator remains accepted. Overlay lifecycle and `EXTRA-NAVIGATOR-LOW-TF-MICROSCOPE-B` stay out of this note.

---

## EXTRA-NAVIGATOR-LOW-TF-MICROSCOPE-B — extra HISTORY island coverage (Dec 2026)

**Context:** Extra microscope HISTORY on native 1m/3m/5m painted candles without Navigator lines. Demand, invalidate, and overlay were already slot-owned. Reuse used request-meta containment (`islandUnchanged`) plus streams covering the *published* series, not the requested `[fromMs,toMs]`. `SyncNavigatorWorkspaceIsland` fell through to live-tip `NavigatorNativePriceBootstrap` when the HISTORY island failed. Pack was INCOMPLETE; FE correctly refused; HISTORY has no primary-pack fallback.

**Decision:** Reuse only `nativeIslandCoversRequest` (series first/last vs requested window, existing warmup/forming slack). An explicit coverage demand runs `NavigatorNativePriceIsland` and returns; it must not live-tip bootstrap. Shared `symbol|interval|Price` engines stay. Failed HISTORY stays INCOMPLETE. Extra hydrate still packs before `extraAppendOneTowardLive`; generation reject unchanged.

**Rejected:** Copying primary Navigator into HISTORY — **Reason:** different window. Per-chart engines — **Reason:** same identity must share. Weakening READY/INCOMPLETE — **Reason:** honest miss. Admitting 10m/45m or seconds — **Reason:** out of catalog. Redesigning `navWindowGeneration` — **Reason:** first pack is awaited before append.

**Consequences:** Operator accepted freeze `EXTRA-NAVIGATOR-LOW-TF-MICROSCOPE-B` at `68bb0ae`. Overlay lifecycle stays dirty. Expansion-uncapped remains accepted, not this freeze tag. Browser verification of extra 1m/3m/5m microscope paint is outstanding.

---

## WORKSPACE-NAV-LIFECYCLE-1 — boot retry, wrap, legend slot (Dec 2026)

**Context:** Offline F5 retried all of `boot()` every 500ms when the unpkg LWC script was missing, stacking `Workspace.bindChrome` and other UI inits. `+Chart` called `wrapPrimary`, which moved an already-created `#charts-stack` into a new `.chart-slot` and `appendChild` the section to the grid end (ghost Nav pane before primary). `slotIdFromLegend` defaulted orphans to `primary`. `unwrapPrimary` reparented the live host again on exitBoard.

**Decision:** Split `bootUiOnce` / `startLiveBoot`. Guard `bindChrome`. Put primary in a `.chart-slot` in HTML before `initLiveCharts`. Toolbar-only wrap/unwrap. Skip Nav chips without a slot ancestor.

**Rejected:** Retrying full `boot()` — **Reason:** that was the listener leak. Delaying layout to hide the wrap — **Reason:** still reparents LWC. Leaving `unwrapPrimary` as a stack lift — **Reason:** same reparent on return to one chart.

**Consequences:** Operator accepted freeze `WORKSPACE-NAV-LIFECYCLE-1` at `f03e414`. Tests: `web/workspace_nav_lifecycle_test.js`, `web/navigator_legend_lifecycle_test.js`. Overlay lifecycle stays dirty. Mid-session disconnect is not this freeze.

---

## NAVIGATOR-NATIVE-EXPANSION-UNCAPPED-1 — no global 3-TF island cap (Dec 2026)

**Context:** `NavigatorMaxExpandedNativeTFs = 3` rationed expanded native Price islands process-wide. Extra charts on different catalog TFs stayed on 3000-bar bootstrap while candles paged to 9000. Operator experiment `NAVIGATOR_DISABLE_EXPANSION_CAP=1` on BTCUSDT expanded 5m, 15m, 30m, 1h, 2h, 4h, 1d with Navigator coverage as intended. Execute/hist cost is small versus the 48-pin stream budget. Repeated expand logs were window replacements (paging), not duplicate same-window Executes.

**Decision:** Eligible active native catalog islands may expand to the existing 9000-bar output limit. Remove the three-island admission count and the experiment env/startup log. Keep catalog, warmup/completeness, same `symbol|interval|price` sharing, READY/INCOMPLETE, 48-pin budget, 1s/sparse loaders.

**Rejected:** Keep the 3-cap as default — **Reason:** operator session showed it was an arbitrary ration, not a measured CPU/RAM wall. Resource-budget / eviction / visibility priority — **Reason:** no measured constraint; sockets without a consumer. Treating repeated expand logs as a bug — **Reason:** prepend/append changes `fromMs`; `islandUnchanged` correctly rebuilds.

**Consequences:** Operator accepted (implemented, not frozen). Single-instrument BTCUSDT only. Multi-symbol/exchange scaling is a later chapter. Pin 48 remains the hard stream identity budget.

---

## EXTRA-RIGHT-APPEND-V1 — extra viewport eviction at the 9000-bar cap (Dec 2026)

**Context:** Extra left history below the store cap was acceptable after extra B3 V2. Right-scroll toward live at 9000 still jumped, loaded future chunks fast, and sometimes stretched candles. Right append uses `appendMonolith` (prune oldest) then compositor `_flushPrepend` `edge:'right'` → `proposePreserveViewport`. `findIndexByTimeMs` maps times before the surviving head to index 0. The right path ignored propose failure and pinned leftover canonical logical `{from,to}` onto the pruned series. LIVE `extraContinueRightPending` reused the first-nav logical range without rechecking `extraApproachingRight`.

**Decision:** Extra right restore validates captured times against surviving `[head, tip]` (`capturedMarketTimeInSeries`). A miss is eviction, not a valid nearest-0. Both edges in series: existing `proposePreserveViewport`. Left gone / right in series: `_extraB3MarketTimeRange` right-anchor + previous width. Both gone: width-sized window on remaining head, never LIVE tip. Right gone / left in series: left-anchor + width. Pin and extra spacing follow-through only after successful restore or committed fallback. Failed restore drops canonical to a non-navigable range and does not pin pre-prune logical coordinates. LIVE pending rechecks post-restore `extraVisibleLogicalRange` + `extraApproachingRight` before each hop. HISTORY stays one chunk per userNav. Do not change `findIndexByTimeMs`, store prune, the 9000 cap, primary right pin, or Extra Right Paging V1 as a feature.

**Rejected:** Debounce / changing 9000 — **Reason:** not the first incorrect transition. Rewriting left V2 — **Reason:** left-below-cap was already acceptable; extra B3 helper is reused, not replaced. Removing `extraContinueRightPending` — **Reason:** accepted LIVE extra auto-continue; the defect was missing post-restore edge check. Treating `from === 0` as always invalid — **Reason:** a genuine surviving-head VIEW is legal.

**Consequences:** Operator accepted freeze `EXTRA-RIGHT-APPEND-V1` at `8caf2d6`. Tests: `web/extra_slot_microscope_test.js`, `web/extra_history_paging_test.js`. Browser/runtime verification outstanding. Overlay lifecycle and low-TF Navigator defect B remain separate.

---

## EXTRA-RIGHT-PAGING-V1 — extra right zero-progress is not EOF (Dec 2026)

**Context:** Extra general-view right paging used the same dense last-N `/api/history` cursor as primary (`endTimeSec = min(storeLast + 3000 × intervalSec, now)`). Overlapping tails are expected; `appendMonolith` skips `t <= tip`. Extra treated `added <= 0` as `historyHasNewer = false`, so `wantRight` stayed false after one overlap. Runtime trace (`[EXTRA-RIGHT-TRACE]`, removed) showed 3000/3001-bar responses, `added = 0`, then skip not-at-edge. Scheduler/`whenIdle` was not the stall. Left prepend still added ~2999 bars.

**Decision:** Extra right `pageExtraHistory` on `added <= 0` / `refusedNonAdjacent` clears `extraRightPending` only. Do not write `historyHasNewer`. Lock still drops in `finally`. Later `userNav` may retry. Right `noData` still sets `historyHasNewer = false`. Live-edge `endTimeSec == null` still does not. `extraContinueRightPending` stays for general-view pending (not microscope `historyStore === store`). Cursor, `appendMonolith`, `/api/history`, primary hydrator, and left paging unchanged.

**Rejected:** Last-N overlap as EOF — **Reason:** not an end-of-history signal on this contract. Copying primary `HydrationOrchestrator` onto extras — **Reason:** hydrator is bound to `liveColumnarStore`. Changing `resolveRightHistoryFetchEndSec` in this chapter — **Reason:** overlap is valid last-N; the defect was the extra latch.

**Consequences:** Operator accepted freeze `EXTRA-RIGHT-PAGING-V1` at `5894552` (manual extra right paging continues after overlap). Tests: `web/extra_history_paging_test.js` (overlap + later nav), `web/extra_slot_microscope_tf_test.js`.

---

## EXTRA-SLOT-MICROSCOPE-V1 — independent extra historical browsing (Dec 2026)

**Context:** Extra charts could page HISTORY (`EXTRA-HISTORY-PAGING-V1`) but TF switch always LIVE-hydrated (`historyStore = null`, `MarketStore.get`, FreshLive). B3 prepend could pin the island tip. `windowMode` / `historyStore` / primary camera cannot decide Microscope: a 1h extra can browse 2020 on a registry store with `windowMode: 'live'`. Star Sync must not own extra Microscope.

**Decision:** Each extra owns its candle window, TimeCamera, TF, and market-time center. Behind-LIVE = that slot’s camera right-edge market time vs wall clock (minus two bars), not store tip, `windowMode`, or primary. HISTORY TF switch captures center time / visible bars / bar spacing, fetches around that time, binds a slot-owned `ColumnarStore` (`keepSource` so `rekey` cannot move or overwrite primary 15m). Failed fetch reverts TF. LIVE extra TF switch stays hydrate + FreshLive. Explicit Return-to-LIVE is `Workspace.hydrate`. Extra prepend rejects camera case B3. No `seekHistoryIsland` / `loadDashboard` / `decisionAt`.

**Rejected:** `historyStore` or `windowMode` as Microscope flag — **Reason:** 2020 browsing can sit on a live-mode registry store. Using the extra store tip as live — **Reason:** island tip is not the market tip. Rekey without `keepSource` — **Reason:** would overwrite `liveColumnarStore` on 15m. Star/`decisionAt` as the extra position — **Reason:** extra Microscope is independent; Sync may consume later.

**Consequences:** Operator accepted (implemented + tests; not a freeze). `STAR-SYNC-EXTRA-HISTORY-1` return path is extra `hydrate`, not implicit TF LIVE. Return-to-LIVE UI and extra 15m *LIVE* shared-store paging remain debts. Overlay lifecycle stays a separate dirty chapter.

---

## EXTRA-HISTORY-PAGING-V1 — extra slots page both edges (Dec 2026)

**Context:** Extra charts hydrated a 3000-bar chunk and could prepend only. Truncated HISTORY islands (e.g. April tip) could not grow toward live. Navigator demand/pack does not own candles or TimeCamera.

**Decision:** Extend Workspace `noteHistoryNav` with right fetch via `ViewportManager.resolveRightHistoryFetchEndSec`, `appendMonolith`, independent `historyHasNewer`. Same `HISTORY_CHUNK_LIMIT`. HISTORY `includeForming: false`; `routeTick` still skips HISTORY.

**Rejected:** Per-slot `HydrationOrchestrator` — **Reason:** second pipeline; primary hydrator is bound to `liveColumnarStore`. Packing Navigator after every chunk — **Reason:** Chapter 2 overlay generation. Rebinding HISTORY to LIVE on right page — **Reason:** microscope ownership.

**Consequences:** Operator accepted. Extra-slot history scroll verified (no jump). Viewport recapture at merge; `navInFlight` until `whenIdle`. Stale Navigator overlay after paging remains Chapter 2.

---

## NAVIGATOR-SLOT-SETTINGS-ADMISSION-V1 — demand uses pack pane sets (Dec 2026)

**Context:** Demand admitted primary `navigatorPanesCopy()` while extra pack used slot `navSettings`. Different swing lengths → different stream keys → extra INCOMPLETE.

**Decision:** Pass unique enabled-slot pane maps on `POST /api/navigator/demand`. `UnionNavigatorPriceSpecs` + `SyncNavigatorWorkspaceIsland(..., paneSets)`. Empty body still live panes. `island` = published meta ∧ cover of those specs.

**Rejected:** Extra-only holder replace — **Reason:** would unpin primary digest on the same TF. New stream identity — **Reason:** keep `NavigatorPriceSpecs`.

**Consequences:** Operator accepted. Extra 1h and primary 15m both display.

---

## MA-HIST-WINDOW-REUSE-1 — MA paint follows the loaded island (Dec 2026)

**Context:** `/api/ma` already used `loadedCandleWindow` (same request shape as BB/SVP/Weekend/Moon). After the first paint, `reusePaint` skipped refetch whenever `sameCalc` matched, including after history prepend. Lines stayed on the first ~3000-bar body while the chart store grew toward 9000.

**Decision:** Keep paint-only reuse for color/order/width. Also require `windowKey` = `count:endMs`. History prepend or a new last bar refetches. Forming ticks with the same last open time still reuse. No second history loader and no cap retune.

**Rejected:** Dropping `reusePaint` entirely — **Reason:** Rule D; paint-only edits must not replay math. Raising `HISTORY_CHUNK_LIMIT` / store 9000 — **Reason:** `CHART_FROZEN`; the defect was reuse, not the cap. A client-side MA series from candles — **Reason:** math stays on `/api/ma`.

**Consequences:** Operator accepted (not a freeze) at `a0ad930`. Tests: `ma_lifecycle_test.js`, `ma_interaction_test.js`. `ma_render_test.js` remains stale vs the primitive path. Math freeze stays `MA-LINES-1`.

---

## WOZDUH-RSX-DEFAULT-SETTINGS-V1 — Save as default / Default (Dec 2026)

**Context:** MA already had a shared default key plus per-slot live keys (`MTF-NAV-MA-SLOT-SETTINGS-C1`). Wozduh extra visibility was per slot but always wrote factory vis on mount, so a user default could not seed new extras. RSX had no default key. Extra RSX only stores signal visibility in RAM. Calc and crossover chrome stay global.

**Decision:** Reuse the MA mechanic, not a new settings framework. Wozduh vis baseline `wozduh_visibility_prefs_default_v1`; live keys stay per slot. New extra slots seed from that baseline when the slot key is absent. Primary Save as default also snapshots crossover to `wozduh_crossover_prefs_default_v1`. Extra Wozduh Save as default / Default touch vis for that slot only. RSX baseline `dashboard_rsx_settings_default_v1`. Primary Default restores calc+vis onto live RSX. Extra Save as default updates vis in the baseline and keeps stored calc. Extra Default copies vis onto that extra’s runtime object only.

**Rejected:** Per-slot RSX length / per-slot crossover stores — **Reason:** existing ownership; OPEN_DEBTS still says RSX length and crossover overlay stay global. Extra Default rewriting live calc — **Reason:** would change every chart. Blind MA `enabled:false` seed on Wozduh — **Reason:** Wozduh vis maps have no enable flag. Persisting extra RSX vis to localStorage — **Reason:** out of existing persistence model.

**Consequences:** Operator accepted freeze `WOZDUH-RSX-DEFAULT-SETTINGS-V1` at `7d7e5a9`. Tests: `web/wozduh_rsx_default_prefs_test.js`. Color row Default / Default all colors unchanged. Extra RSX vis remains session RAM.

---

## EXCHANGE-CONNECTION-RECOVERY-1 — heartbeat, badge, auto-retry (Dec 2026)

**Context:** WAN loss was silent (no ping/deadline). Retry was a recursive handler and only polled `timeline_state`. After reconnect, failed `ReconcileTimeline` waited on the 5-minute gap-fill ticker. The badge said Synchronizing/stalled and hid Retry while Synchronizing. Cached `?v=` kept old JS live.

**Decision:** Binance WS read deadline 8s + ping 4s. `Wake()` interrupts reconnect sleep; `inSession` blocks a second Dial. Badge Offline / Connecting / Synchronizing; hide only after snapshot commit. Retry on all three. Failed reconcile arms one 32s `scheduleTimelineRetry` (CAS). 5-minute ticker remains fallback. Bump script `?v=` when this JS changes.

**Rejected:** HealingManager / extra reconnect loop — **Reason:** Rule 6; extend `WsClient` + `ReconcileTimeline`. LIVE on WS up — **Reason:** publishable + snapshot. Shortening the 5-minute interval — **Reason:** not the primary retry. CDN LWC / offline F5 Nav spam — **Reason:** other chapter.

**Consequences:** Operator accepted freeze `EXCHANGE-CONNECTION-RECOVERY-1` at `4c9ca96`. Continuity math unchanged. Hard-refresh required after `?v=` bumps.

---

## WOZDUH-CROSSOVER-HOST-ISOLATION-1 — fail-closed overlay targeting (Dec 2026)

**Context:** After MTF extras existed at reload, Wozduh Stars flickered and appeared on the wrong chart. Detection and timestamps were fine. `WozduhCrossovers.attachmentMatches(att, null)` treated a missing pane as every attachment, so compositor `setEvents` during extra init could broadcast one slot’s events.

**Decision:** Missing or invalid host updates nothing. A valid host updates only that attachment (`att.chart` or `primitive._chart`). `_applyWozduhCrossovers` returns if `getPane(slot, 'wozduh')` is null. Shared MarketKey stores stay allowed. `canonicalOpenSec`, `requestPaint()`, remount, and Star Lens stay unchanged.

**Rejected:** Implicit all-charts `setEvents` — **Reason:** that is the leak. Redraw skip and remount cuts in the same patch — **Reason:** would hide which change stopped the flicker. Changing hit-test — **Reason:** extra clicks already primary-only.

**Consequences:** Operator accepted freeze `WOZDUH-CROSSOVER-HOST-ISOLATION-1` at `b5a6c10`. Tests: `wozduh_crossover_paint_test.js`. Extreme Bands no-host `refresh` is still debt. Do not reopen except a real regression.

---

## WORKSPACE-ROSTER-P1 — extra-slot board persistence (Dec 2026)

**Context:** Extra charts, order, TFs, and grid geometry lived only in RAM. Per-slot MA/Nav/SVP/drawings already keyed by `slotId` but boot created primary only, so reload looked like a full visual reset.

**Decision:** Versioned `dashboard_workspace_roster_v1` owns board composition only: stable extra `slotId`s, order, symbol, timeframe, `cols`, `oneColRowHeights`, maximize + pre-max snapshot. `WorkspaceRoster` validates; invalid snapshots fall back to primary-only. `Workspace.mountExtra` is the shared extra lifecycle for `add()` and restore. Restore runs once after a successful primary `loadDashboard()`, not inside `loadDashboard` (TF switch must not rebuild extras). Indicator and drawing stores stay authoritative. `nextSlotId` advances past restored `slot-N`. Orphan pref keys are not garbage-collected.

**Rejected:** One JSON blob of all indicator prefs — **Reason:** duplicates C.1 stores. Restore before primary hydrate — **Reason:** races single-chart boot layout. IndexedDB/server workspace — **Reason:** no size or multi-machine consumer. Camera/Star/legend in the roster — **Reason:** frozen or out of P1.

**Consequences:** Operator accepted freeze `WORKSPACE-ROSTER-P1` at `4c5574e`. Reloading remounts extras with the same IDs so existing `dashboard_*:{slot}` keys reconnect. Cameras still `proposeFreshLive` on extra hydrate. Do not reopen except a real regression. Camera, Star Lens, and legend collapse persistence stay out.

---

## MTF-LEGEND-COLLAPSE-D — per-chart overlay legend collapse (Dec 2026)

**Context:** Each price legend stacked overlay chips with no collapse. Extra charts already had their own legends. The operator asked for TradingView-style collapse per chart without changing indicator math.

**Decision:** `LegendCollapse` owns one in-memory collapse flag per `slotId`. Count is prefs `enabled` for Navigator, MA (one overlay), SVP, BB, Moon, Weekend. Expanded: chips then an up-caret under them. Collapsed: down-caret plus that count. New charts start expanded. Close extra disposes that flag. Paint does not reparent the caret unless it is not last; toggle is `pointerdown`. Collapse does not write `enabled`, `visible`, or settings.

**Rejected:** Counting DOM chips or MA lines — **Reason:** not indicator state. Persisting collapse — **Reason:** no existing convention; session memory is enough. Re-appending the caret on every `syncLegend` — **Reason:** that dropped hover and clicks on live ticks.

**Consequences:** `d7b9af7`. Wozduh/RSX legends unchanged. Indicator menus and settings isolation stay `MTF-NAV-MA-SLOT-SETTINGS-C1`.

---

## MTF-NAV-MA-SLOT-SETTINGS-C1 — per-chart MA and Navigator settings (Dec 2026)

**Context:** MA lines were already per slot. Navigator HH/LL and markers were per slot. Navigator Inputs (lengths, momentum, trend type) still lived in one `dashboard_nav_settings_live_price` document. An extra-chart edit posted that document and every pack used it.

**Decision:** Navigator Inputs live in `dashboard_nav_settings_v1_{slotId}_price`. Primary migrates the old live key once. Only primary POSTs `/api/settings/navigators`. Extra packs send `navSettings` on that GET only; the server does not store them as the live document. MA stays `dashboard_ma_v1:{slot}`. Shared baselines are `dashboard_ma_default_v1` and `dashboard_nav_default_v1`. **Save as default** writes only the baseline. **Default** copies the baseline onto the current slot. Existing slot keys are not overwritten.

**Rejected:** Keeping one live Inputs document for all charts — **Reason:** that is the leak. Posting extra Inputs into `d.liveNavigators` — **Reason:** would still poison other TFs. Factory **Defaults** as the only reset — **Reason:** operator wanted the saved baseline.

**Consequences:** `6bf7b61`. BB/SVP/Moon/Weekend unchanged. Legend collapse is not this freeze.

---

## MTF-EXTRA-INDICATORS-B — per-chart Navigator, MA, SVP (Dec 2026)

**Context:** Extra Ind menus stored Navigator and MA per slot, but the extra price legend was missing, SVP was one global primary instance, and `setNavigatorOverlay` returned on any non-primary slot. After the slot gate was removed, extra compositors still flushed Navigator as null and the island pack used only the primary timeframe.

**Decision:** Each extra price pane has its own `.chart-legend[data-pane="price"]`. SVP prefs are `dashboard_svp_v1` on primary and `dashboard_svp_v1:{slotId}` elsewhere. Fetch and paint use that slot’s `loadedCandleWindow`. Navigator stays `TrendlinePrimitive` on that slot’s price series. Extra compositor reads `navigatorResultForSlot`. A different extra TF packs its own loaded island. The same TF reuses the primary pack. Closing the slot drops that pack.

**Rejected:** A second marker plugin — **Reason:** N3.1 primitive boundary. A second history loader — **Reason:** loaded-window contract. Copying primary MA lines onto a new extra — **Reason:** Chapter C owns saved defaults.

**Consequences:** `52da344`. Operator accepted the extra Navigator overlay. MA and SVP instances are in the same change. Collapse and Save-as-default are not this chapter.

---

## MTF-RULER-EVERY-CHART-A — slot-aware ruler (Dec 2026)

**Context:** The measuring tool (ADR-025) only bound pointers and overlay DOM on primary `#price-wrap` / `primaryState()`. Extra MTF charts already had per-slot drawing hit-test; the ruler did not.

**Decision:** Keep one `RulerController` FSM (one measure at a time). Store `slotId` on anchors and geometry. Bind pointers with `priceWrapForState` on every open price wrap. Convert and paint with that slot’s scales, TF, and `minMove`. Omitted `slotId` is primary. Overlay nodes live in that wrap (`ruler-shade` / `ruler-tooltip` on primary; suffixed ids on extras). Armed cursor on every eligible wrap. Arming the ruler disarms drawings on all slots. Drawing-sync extra read-only is unchanged.

**Rejected:** A second ruler controller or simultaneous measures — **Reason:** one tool. Pointer capture on the ruler wrap — **Reason:** would change primary leave/move. Falling extra measures back to `primaryState()` — **Reason:** wrong scales.

**Consequences:** Frozen `41e0bd5`. Operator accepted on primary and extra charts. Chapter B (per-chart Ind / Navigator / MA / SVP) is not this freeze.

---

## WOZDUH-STAR-INTERACTION-2A — STAR_PAIR hover, click, and maximize veto (Dec 2026)

**Context:** After LWC 5, Wozduh STAR_PAIR clicks missed because hit-test called `timeScale()` on the pane. Hover had no grab cursor. Double-click on a Star still maximized the pane. A later offset subtraction of pane-vs-chart Y made stacked layout miss while fullscreen still hit.

**Decision:** Shared hit is `WozduhCrossovers.canonicalOpenSec`. LWC `param.point` is pane-local; do not subtract pane offset. DOM dblclick converts client coordinates. Grab cursor lives on the Wozduh pane element. Primary 15m only. Click selects without seek. Double-click on a Star does not maximize; empty Wozduh space still does. Price and RSX stay out. Operator verified stacked and fullscreen.

**Rejected:** Price-chart Lens glyph click — **Reason:** never the STAR-RESEARCH-CLICK contract. Routing through drawing hover — **Reason:** drawings own the price host. Auto-seek extras on select — **Reason:** Chapter 2B Sync to Star.

**Consequences:** Frozen `9541e6e`. Certified 8783 snapshot unchanged. Chapter 2B is `STAR-SYNC-TO-STAR-2B`.

---

## STAR-SYNC-TO-STAR-2B — one-shot Sync to Star (Dec 2026)

**Context:** Extra charts did not move with Star identity. The operator wanted an explicit one-shot alignment to `decisionAt`, not Follow mode, and a yellow containing-bar guide after Sync.

**Decision:** Microscope **Sync** plus a gear checklist of currently open slots. Each checked slot’s existing `TimeCamera` HISTORY-commits around that TF’s containing candle. Missing history is not substituted. Yellow `StarSyncLinePrimitive` on that slot’s price, Wozduh, and RSX panes. Extra user pan (unchanged logical width) clears only that extra’s line. Primary pan keeps it. Bind Sync UI after the inspection panel creates the buttons.

**Rejected:** Auto-sync on Prev/Next, Star click, or TF change — **Reason:** one-shot only. Extra HISTORY island fetch on Sync — **Reason:** N3.2 unauthorized; use loaded series only. Toolbar status copy — **Reason:** operator removed it. DOM overlay line — **Reason:** would drift from candles. A second TimeCamera or Star logic in Frame — **Reason:** ownership already exists.

**Consequences:** Frozen `4e2357e`. Follow Star is not started. Certified 8783 snapshot unchanged.

---

## STAR-SYNC-SLOT-LOCAL-UI-1 — extra Sync tf and toolbar global Sync (Dec 2026)

**Context:** Global microscope Sync moves every checked chart. Operators needed one extra chart to jump to a Star without moving 15m or other extras, plus a toolbar copy of global Sync next to MTF columns.

**Decision:** `StarSync.syncSlot(slotId)` reuses `syncOne` + extra `enterStarHistory` and applies the yellow guide only on that slot. Extra header **Sync tf** sits with maximize/close. Toolbar **Sync** (`data-star-sync-global`) calls the same `syncAsync` as `#star-sync`. Gear and microscope Sync stay. Primary header has no local Sync.

**Rejected:** Calling `applySyncItems` from local Sync — **Reason:** it clears other slots’ guides. Primary-header Sync — **Reason:** deferred. A second engine — **Reason:** existing `StarSync`.

**Consequences:** Operator accepted freeze `STAR-SYNC-SLOT-LOCAL-UI-1` at `d506ccd`. Timing and HISTORY isolation remain `STAR-SYNC-TO-STAR-2B` / `STAR-SYNC-EXTRA-HISTORY-1`. Follow Star is not this freeze.

---

## STAR-SYNC-EXTRA-HISTORY-1 — slot-isolated extra HISTORY island (Dec 2026)

**Context:** Frozen 2B rejected extra HISTORY islands and used loaded series only. Live-tail prepend (`coverTowardTime`, 3000/9000) cannot reach a Star months behind on 1m–45m. Primary Microscope already hydrates a bounded BeforeEnd window around `centerTimeMs` and `replaceMonolith` `windowMode: 'history'`. Extra slots share `MarketStore` by symbol/timeframe, including primary when TFs match, so a HISTORY replace on that store would rewrite every chart on the key.

**Decision:** Extra Star Sync `outside` calls `Workspace.enterStarHistory`, not `seekHistoryIsland` and not live-tail prepend. Fetch uses the Microscope shape (`resolveHistoryTfFetchEndSec` when present, slot TF, `requestedPlotIds`, `rsxSettings`, chunk limit). Install on a **new** `ColumnarStore` owned by that slot runtime; bind `rt.store` / compositor `_store` to it; **never** `MarketStore.register`. `hydrate` / extra TF switch drop `historyStore` and rebind `MarketStore.get` LIVE `replaceMonolith`. `routeTick` skips `windowMode === 'history'`. In-window 1h/2h/4h/1d stay on the loaded series.

**Rejected:** Growing `STAR_SYNC_COVER_MAX_CHUNKS` — **Reason:** 9 000 1m bars are days, not months. Dual live+island in one store — **Reason:** dense join refuses holes. `seekHistoryIsland` from Sync — **Reason:** that is primary `loadDashboard`. Slot keys inside `MarketStore` — **Reason:** would redesign LIVE sharing; isolation is HISTORY-only.

**Consequences:** Operator accepted freeze `STAR-SYNC-EXTRA-HISTORY-1` at `53b072b`. Intentional extension of frozen `STAR-SYNC-TO-STAR-2B` (extra islands authorized for Star Sync `outside` only). Extra Return-to-LIVE is `Workspace.hydrate`; independent extra TF HISTORY is `EXTRA-SLOT-MICROSCOPE-V1` (TF switch no longer implies LIVE). Follow Star is not this freeze.

---

## DRAWING-OBJECT-SETTINGS-V1 — object toolbar and per-drawing settings (Dec 2026)

**Context:** Selected drawings had no TradingView-style object chrome. Trendlines had no persistable color/width. Settings panels lived under `#price-wrap`, so chart pointer capture deselected on any dialog click.

**Decision:** One document-level object toolbar (color, width where meaningful, gear, trash). Gear opens existing trend/fib/FRVP dialogs. Optional trendline `{ color, width }` on persist v1. Dialogs: Style+Visibility, Cancel/OK snapshot, document-level, first-open center. Toolbar first-open top-right. Dragged UI positions persist in `dashboard_drawing_chrome_ui_v1`, not drawing bags. `appendLine` reads object style. Pointer routing ignores the toolbar and settings menus. Operator accepted.

**Rejected:** A SelectionController or second drawing engine — **Reason:** bags and `selectedId` already exist. Write-through from extra slots — **Reason:** Chapter 5 read-only. Persist version 2 — **Reason:** missing style hydrates to theme default. Text/Coordinates/lock/templates — **Reason:** out of V1.

**Consequences:** Frozen with this commit. Extra-chart create/edit while sync is on stays out of slice. Star research stays uncommitted.

---

## PROJECT-MEMORY-OS-FREEZE-AND-RSX-NOTICE-1 — reconcile Memory OS inventory (Dec 2026)

**Context:** `PARKED-WORK-INVENTORY-1` still listed Memory/docs OS, RSX menu notice, and tool-dock closed-at-boot as dirty after those files had landed.

**Decision:** Treat `4c320fb` (docs OS), `5bed839` (RSX notice), and `0d62b83`/`1993dc6` (tool-dock closed at boot) as landed. Keep `TOOL-DOCK-SHELL-V1` freeze at `a69b54a`. Do not open Drawing Chapter 5 or Star research in this chapter.

**Rejected:** A second tool-dock freeze tag — **Reason:** operator accepted closed-at-boot as the existing shell. Re-implementing the RSX notice — **Reason:** already on HEAD with tests. Bulk-committing drawing/Star with docs — **Reason:** mixed completion.

**Consequences:** Inventory table in `OPEN_DEBTS.md`. Chapter 1 still not a product freeze. Drawing and Star stay parked.

## MA-MENU-POLISH-AND-REORDER-1 — content-width MA menu, row-grip order (Dec 2026)

**Context.** The inline MA row still sat in a wide dialog. Sorting needed a control that did not fight the window drag.

**Decision.** The dialog width follows the rows (`max-content`). Each line has a dedicated grip that only reorders the collection. The title remains the window drag handle. Order is the `lines` array in `dashboard_ma_v1:<slot>`. The legend uses that array. Reorder, color, and width reuse the last `/api/ma` payload. Length, type, source, offset, add, and remove still fetch.

**Rejected.** Sort arrows or a separate sort menu — **Reason:** extra controls for a short list. Making the whole row draggable — **Reason:** the other fields must stay clickable. Refetching on reorder — **Reason:** the same ids and calculation inputs already have points. Changing Bollinger, SVP, Moon, or Weekend menus in this slice — **Reason:** those menus are frozen.

**Consequences.** MA math freeze `MA-LINES-1` is unchanged. Drawing, Star, and research stay parked.

---

## INDICATOR-GEAR-TOGGLE-1 — legend gear Cancel-toggles MA and SVP (Dec 2026)

**Context.** The MA and SVP corner gears opened the menu, but a second click did nothing because `FloatingMenu` ignores `.legend-gear`.

**Decision.** A second click on that gear runs the Cancel path: drop pending debounce, restore the last confirmed settings, close. Future indicators follow the same rule in `docs/INDICATOR_RULES.md`. OK, Cancel, Escape, and empty-chart click stay as they are.

**Rejected.** Treating the second gear click as OK — **Reason:** the operator asked to discard. Changing Bollinger, Moon, or Weekend in this slice — **Reason:** those menus are frozen and still save on a second gear click.

**Consequences.** MA and SVP corner gears toggle. Ind-list gears are not `.legend-gear` and still open the menu.

---

## WEEKEND-RANGE-1 — open-time weekend boxes, keep vs style (Dec 2026)

**Context.** The chart needed TradingView Weekend Range rectangles with a small Inputs menu.

**Decision.** `WeekendRange` uses candle OpenTime in UTC. One box per contiguous Saturday–Sunday run. Right edge is last CloseTime. `Ranges()` is oldest-first and is not reversed on the API or in the browser. `GET /api/weekend` uses the chart’s loaded window. The browser draws on the price series. Settings key `dashboard_weekend_v1:<slot>`. Keep is the only calculation input. Border, fill, and transparency are style on the last payload. Empty-chart click saves. The title is the drag handle.

**Rejected.** Close-time membership — **Reason:** Pine uses `time` (open). `bar_index` boxes — **Reason:** this chart’s time scale is unix seconds. User drawing-stack rectangles — **Reason:** this is indicator output, not a drawing tool. Recalculating on color or transparency — **Reason:** those are not calculation inputs. Skipping a box when CloseTime is not a bar open — **Reason:** LWC only maps opens; interpolate like SVP. A Style tab — **Reason:** the reference menu is Inputs and Visibility only.

**Consequences.** Limits in `docs/OPEN_DEBTS.md` under `WEEKEND-RANGE-1`. Moon, BB, MA, and SVP were not reopened.

---

## MOON-PHASES-1 — close-time events, style on last payload (Dec 2026)

**Context.** The chart needed TradingView-style Moon Phases with a settings menu that changes the existing drawing.

**Decision.** `MoonCalc` uses candle close time in UTC. New Moon is phase `+1`, Full Moon is `-1`, one event on the transition candle. The browser paints tint and 20px markers on the price series. Settings key `dashboard_moon_v1:<slot>`. Waxing and waning colors are one value each, shared by Inputs and Style. Style edits call `setData` with the last calculation and keep `style` on the primitive. Empty-chart click saves. Monthly timeframes stay unsupported.

**Rejected.** A dedicated drag-grip row — **Reason:** accepted Bollinger and the indicator rules use the title as the drag handle. Recalculating `/api/moon` on color or position — **Reason:** those are not calculation inputs. Dropping `style` in `MoonPrimitive.setData` — **Reason:** the chart never saw menu changes. Extra phases, precision, and status-line controls — **Reason:** not in this freeze. A second time-scale series — **Reason:** `setData` moves the camera.

**Consequences.** Limits in `docs/OPEN_DEBTS.md` under `MOON-PHASES-1`. BB, MA, and SVP were not reopened.

---

## BB-BANDS-1 — one Bollinger indicator, source deviation, chart window (Dec 2026)

**Context.** The chart needed TradingView-style Bollinger Bands. An older `indicators.BollingerBands` is SMA-only and emits values before the window is full.

**Decision.** A separate `BandCalc`. Basis is SMA or EMA. Deviation is the population standard deviation of the same source, and the bands stay hidden until `length` samples exist. Offset shifts finished points. The request ends at the chart’s last loaded candle. The browser draws the three lines and the fill on the price series. Settings key `dashboard_bb_v1:<slot>`. Empty-chart click saves.

**Rejected.** Reusing `indicators.BollingerBands` — **Reason:** partial warmup and SMA only. Deviation of the basis — **Reason:** Pine measures the source. Painting before the full window because EMA already has a value — **Reason:** both series must be ready. RMA, WMA, VWMA, and `RSI_BB` arrows in this slice — **Reason:** not proved, and not in the V1 script. A second time-scale series — **Reason:** `setData` moves the camera.

**Consequences.** Limits in `docs/OPEN_DEBTS.md` under `BB-BANDS-1`. MA and SVP were not reopened.

---

## MA-LINES-1 — chart-owned history, per-chart SMA/EMA lines (Dec 2026)

**Context.** The chart needed several SMA and EMA lines. Existing `indicators.SMA` / `EMA` had not been checked against the Pine script, and a live-tip history request did not match a scrolled or microscope window.

**Decision.** One Moving Average indicator per chart. Each line has a stable id and its own SMA or EMA state. Cap 12. SMA plots only when `Ready()` is true; `Update` still returns a partial mean for older callers. EMA uses alpha `2/(length+1)` and the first source sample. The request ends at the last candle the chart has loaded. Go calculates. The browser draws on the price series and does not move the time scale. Settings key `dashboard_ma_v1:<slot>`.

**Rejected.** A fixed table of ten averages — **Reason:** the user adds and removes lines. Seeding EMA with an SMA — **Reason:** that is not `ta.ema`. Putting the lines in the shared Frame — **Reason:** two charts of one symbol would share one calculation. Requesting the latest N bars from now — **Reason:** the chart window can be an older island. A second line series via `setData` — **Reason:** it moved the time scale. An indicator-template document in this freeze — **Reason:** write it after the behavior is accepted, not before.

**Consequences.** Limits in `docs/OPEN_DEBTS.md` under `MA-LINES-1`. Navigator and SVP were not reopened.

---

## SVP-PHASE-2-UI-1 — named sessions plus profile inside the box (Dec 2026)

**Context.** Operator wanted a Trading Sessions look (Tokyo, London, New York) with a volume profile inside each box, inspected in the browser before more session types.

**Decision.** SVP is an indicator. FRVP stays the drawing and keeps overlap selection in `selectVAPBars`. SVP selects by open time, then `ComputeVAP` on that slice. The box covers observed closed bars only. Three named windows are the default. Settings live in `dashboard_svp_v1`. Outside click commits. Local freeze only until the operator approves a push.

**Rejected.** One generic UTC session — **Reason:** operator rejected the first chart. Stretching levels to the canvas — **Reason:** they must stay inside the session box. Partition All/Each in this slice — **Reason:** later. Changing `/api/vap` — **Reason:** FRVP contract stays. Pushing with this freeze — **Reason:** operator has not approved a push.

**Consequences.** Limits in `docs/OPEN_DEBTS.md` under `SVP-PHASE-2-UI-1`. Navigator and FRVP production logic were not part of this change.

**Window correction (Dec 2026, not a new freeze).** Phase 2 loaded the live `defaultStateCandleLimit` tail (`endTime = 0`). That disagreed with later indicator law (`INDICATOR_RULES` C). SVP now uses the primary `loadedCandleWindow` the same way MA/Weekend do. Session math and `/api/vap` are unchanged.

---

## DRAWING-CHAPTER-5-V1 — primary-owned drawing synchronization (Dec 2026)

**Context:** Multi-chart boards needed TradingView-like `drawOnAllCharts` without a second drawing engine. Parked controller shared paint via `sourceSlot()` while extras could still write a local bag. MTF-4 already routes pointers per slot.

**Decision:** Primary owns shared geometry when sync is on and `ChartSlot.symbol` matches. Extras project that list with their own candles. `isSharedReadOnly` blocks extra create/drag/style/delete/select of shared drawings. No redirect of extra writes into the primary bag. Flag persists on `dashboard_drawings_v1`. Default ON; missing key = ON. Hide-all stays per slot. Toolbar `#sync-drawings-btn`. Operator accepted.

**Rejected:** Bidirectional edit / `linkKey` unlink — **Reason:** V1 slice. Redirecting extra edits into primary — **Reason:** hidden mutation and MTF-4 ownership clash. Changing `chart-core.js` in this freeze — **Reason:** `paintSlotDrawings` / `toggleDrawOnAllCharts` already committed.

**Consequences:** Frozen with this commit. Extra-chart create/edit while sync is on stays unsupported. Star research stays uncommitted.

---

## PARKED-WORK-INVENTORY-1 — land parked bundles separately (Dec 2026)

**Context:** Navigator freeze left unrelated dirty/untracked work unreviewed. Operator wanted classification, then independent commits, no push until review, no mix into `TRENDLINE-NAVIGATOR-LIFECYCLE-1`.

**Decision:** Commit order: (1) MTF tests only, (2) Memory/Docs OS with reconciled Chapter 1 status, (3) tool-dock closed at boot, (4) drawing-sync only after `sync-drawings-btn` exists, (5) Star research as research, not a product freeze.

**Rejected:** One bulk parked commit — **Reason:** mixed completion levels. Amending Navigator commits — **Reason:** isolated milestone. Deleting research/drawing — **Reason:** not obsolete.

**Consequences:** Inventory table in `OPEN_DEBTS.md`. Items (2) docs OS, (3) tool-dock closed-at-boot, and (4) drawing-sync V1 landed. Star research remains parked.

---

## TOOLBAR-TF-STYLE-CHROME-1 — compact TF/style chrome, hidden scrollbar (Dec 2026)

**Context:** The top `#app-chrome` `.toolbar` was `nowrap` + `overflow: visible`, so TF/style controls clipped off a narrow window. Menu triggers repeated the active TF as a fat `1H ▾` chip. Operator asked for TradingView-like carets, tight gaps, full-control hover outline, and no visible horizontal scrollbar.

**Decision:** Inner `#toolbar-scroll` (`overflow-x: auto`, scrollbar hidden). SANDBOX stays outside the scroller. `#tf-current-btn` / `#price-style-current` are caret-only; active TF and style stay on favorite chips. Cluster `gap: 2px` (same as `.workspace-cols`). Caret 16×28; style favs 22×28; hover/open uses full border+fill. Open menus pin `position: fixed` from `getBoundingClientRect` and re-pin on scroll/resize. `priceSeries` / PRICE-SERIES-STYLE-1.1 unchanged.

**Rejected:** `overflow-x` on `.toolbar` itself — **Reason:** CSS overflow-x:auto forces overflow-y auto and clips absolute menus. Keeping the labeled current-TF chip — **Reason:** duplicates `.tf-btn.active`. Visible scrollbar — **Reason:** operator rejected. Restoring Candles/Bars/Line text — **Reason:** PRICE-SERIES-STYLE-1.1 freeze.

**Consequences:** Frozen `f8f5ef4`. Do not reopen TimeCamera, `#charts-stack` resize, or Chapter 2 MTF Period. Parked drawing/Star/research stay uncommitted.

---

## NAVIGATOR-RENDERING-SLOT-DECORATE-2 — overlay style/length from slot C.1 (Dec 2026)

**Context:** Navigator Rendering Across Slots V1. Eye/HHLL already used `args.slotId`. `decorateOverlay` and `filterNavigatorLinesByTerm` still loaded pane settings via `getContext()` (`live` → primary). Extra charts inherited primary `linesVisible` and Long/Medium/Short. Pack commit Step 1 is separate (`navigatorReadyPackPayload`).

**Decision:** Mapping, line filter, and decorate all take `state.slotId`. Pane Inputs/Style come from `dashboard_nav_settings_v1_{slot}_{pane}`. Prefs eye and Save as default / Default stay `MTF-NAV-MA-SLOT-SETTINGS-C1`. No compositor, no N3.1 math, no HTF overlay.

**Rejected:** Keep `getContext()` for overlay presentation — **Reason:** that is the leak. A second settings store — **Reason:** C.1 is the document. True freeze of this step — **Reason:** uncommitted; origin freeze waits for commit/push.

**Consequences:** Operator accepted Step 2. READY-EMPTY range clip, extra HISTORY / microscope pack, forming-tip coverage are Step 3. Do not reopen C.1 keys.

---

## TRENDLINE-NAVIGATOR-LIFECYCLE-1 — island lifecycle, demand-driven startup (Dec 2026)

**Context:** Primary Price Navigator overlay worked, but island load, TF replace, Ind OFF/ON, and boot still mixed engine lifecycle with `TRADING_TIMEFRAME` and BindMaster. Checkpoint `98a7b7c` had an unused `log` import. Operator verified browser behavior and accepted the indicator.

**Decision:** Keep `98a7b7c` as the Trendline island checkpoint (CloseBreak/PrevH-L, demand-driven pack, latest-pending schedule). Follow with `e8e6eb7` (import only) so that checkpoint family compiles. Admit Price engines only from `/api/navigator/demand` after chart history is installed; `SetNavigatorPanes` / `BindMaster` do not `SyncNavigatorWorkspace(TRADING_TIMEFRAME)`. Live ticks already no-op when `NavigatorDemandCount == 0`. There is no `decision`/`forecast`/`strategy` Navigator consumer today; a future trading reader uses the existing demand holders, not a new coordinator.

**Rejected:** Amending `98a7b7c` — **Reason:** preserve the original checkpoint. Eager TRADING_TIMEFRAME bootstrap — **Reason:** 3000-bar Execute at ChartOnly/Live boot with no browser. A fake Live demand holder — **Reason:** no caller (Rule 6). Pagination / REST-page engine work in this freeze — **Reason:** operator stop; later task if needed.

**Consequences:** Frozen at the docs-freeze SHA in NOW. Do not reopen except a real regression. Extra-chart overlay, Chapter 2 MTF Period, 1w/1M islands, N3.2, Historical V2 prefetch remain out. Parked drawing/Star/docs stay uncommitted.

---

## NAVIGATOR-SETTINGS-MENU-INTERACT-1 — Navigator settings cursor, tips, outside close (Dec 2026)

**Context:** Navigator settings used `.navigator-popup`, not `.indicator-settings-menu`. `i` used `cursor: help`. Tips never hid. Empty-row clicks on full-width labels (`Lengths`, `Term`) activated the nested `i` button. Operator verified tips after the label fix.

**Decision:** Default cursor on `.nav-info`; click-controlled tip with no native `title`. Extend existing `FloatingMenu` outside-click to `.navigator-popup` and confirm via the OK path (`commitPaneSettings` + presentation persist + `flushSettingsChanged`). Do not call `FloatingMenu.open` (Navigator keeps its own position/drag). Cancel only hides. Empty menu click hides an open tip only; `preventDefault` on labels whose first control is `.nav-info`.

**Rejected:** A new menu manager — **Reason:** RSX/Wozduh already use `FloatingMenu`. Routing Navigator through `FloatingMenu.open` — **Reason:** wrong positioning. Leaving `i` inside activating labels — **Reason:** empty-row click opened a tip.

**Consequences:** Frozen `201c61a`. Chapter 1 calc/legend/15m repair and Chapter 2 MTF Period selector are not this freeze.

---

## Project Memory & Documentation Lifecycle (Dec 2026)

**Context:** Agents re-read large docs, duplicated facts, and treated chat as memory. Cursor `state.vscdb` growth is local disk, not model context.

**Decision:** Repo is long-term memory. Lifecycle law in existing `jeweler-protocol.mdc` only (no extra always-on rule). Write keywords stay in the role rule. Disk procedure in `docs/AI_CONTEXT_AUDIT.md`. New chat still reads HANDOFF + NOW only.

**Rejected:** A fourth always-on `.mdc` — **Reason:** more always-injected tokens. Auto vacuum/GC of Cursor SQLite — **Reason:** operator-owned disk; new chat does not shrink the DB. Copying ARCHITECTURE into handoffs — **Reason:** two sources of truth.

**Consequences:** Docs/rules only. Not frozen. Do not touch Cursor databases without explicit operator approval.

---

## CHROME-ZOOM-STACK-OWNER-1 — chart height after Chrome window-mode (Dec 2026)

**Context:** Boot layout was correct. Clicking Chrome full-screen / reduced-view left the price chart in the upper half of the board with an empty region under the time axis. Three earlier repairs (orphan `removePane`, ResizeObserver on `#workspace-grid`, absolute osc/rsx wraps) moved the hole instead of filling the stack.

**Decision:** One size owner: `.charts-stack` client box → `chart.resize(w,h,true)`. Single-chart `window.resize` only `resizeSlot`s; it does not re-run workspace `applyLayout`. Single/max `gridAutoRows` is `auto`. Overlay Woz/RSX stay on stack row 1. Operator verified the empty region is gone.

**Rejected:** Treating the hole as an extra LWC pane — **Reason:** time axis sat above the empty region. Sizing from `#workspace-grid` — **Reason:** parent can be taller than the stack when auto-rows split. `100dvh` / `position:absolute` overlays — **Reason:** CSS crutches, not ownership.

**Consequences:** Frozen `be441bb`. Do not reopen except a real regression. Indicator Menu Chapter 1 is not this freeze.

---

## Native HTF missing prefix vs Navigator lasers (Dec 2026)

**Context:** Screenshots showed 12h starting Jul 2022, a 6h empty band, and long Navigator rays. SQLite 12h/2h never had pre-2022 rows; 6h is continuous in SQLite. Ensure HIT only checked the last open. `hasMore` was false at the archive head. Dense append could glue a last-N-from-now chunk onto a detached island.

**Decision:** Keep one history loader. On 2h–1d historical short HIT, Ensure the range ending at the previous bar of the archive head. `HasMore` is true until genesis. Refuse dense joins wider than 1.5 bars. Do not change Navigator math.

**Rejected:** Raising the 9000 cap — **Reason:** 6h hole is ~months, not a cap. Painting through empty time as if candles existed — **Reason:** hides missing facts.

**Consequences:** Frozen `dac164d`. Operator must pan left (or reload after backfill) on 12h/2h. 6h hole needs a running-chart re-check.

## Navigator native 2h–1d island (Dec 2026)

**Context:** Binance USD-M already lists 2h/4h/6h/8h/12h/1d as native kline intervals. `LoadRAMHistoryRange` already pages them. Navigator admission stopped at 1h, so those TFs stayed on Frame RAM + Frame gap rebuild.

**Decision:** Add the six IDs to `navigatorHistoricalBootstrapIDs`. Reuse Cap, NextBarOpen (fixed step), REST pages, 9000 island, live Update, range gap rebuild. Keep 1w/1M out until calendar-boundary audit.

**Rejected:** New HTF loader or provider socket — **Reason:** the native path already owns these bars. Admitting 1w/1M with the same step Cap — **Reason:** Monday/1st, not Unix epoch floor.

**Consequences:** Frozen `dac164d`. 3h remains derived. 3 extra-TF expansion cap now counts 2h–1d as native.

## Navigator 5s–45s derived island (Dec 2026)

**Context:** Chart already folded 1s→5s–45s. Navigator used Frame RAM and never received child-close ticks (`fanoutSparseSeconds` skipped `processNavigatorAfterTick`).

**Decision:** Same island as 1s, child series from `FoldSparseSecondParents`. No Cap on children. Live Update only on event-confirmed close. Parent 1s load may exceed 9000 rows; Execute stays ≤9000 children. Quiet buckets emit no child.

**Rejected:** REST/SQLite child store — **Reason:** no new market fact. Wall-clock Cap close — **Reason:** quiet forming would look closed. Putting 5s in `NavigatorUsesHistoricalBootstrap` — **Reason:** that loader is native klines.

**Consequences:** Frozen `967d4a6`. Record `aa8a009`. 24h micro prune still limits parent history.

## Navigator 1s historical island (Dec 2026)

**Context:** 1s chart already paged `micro_klines`; Navigator executed the live Frame ~9000 tip. Pack clipped to the FE island, so left-history had no lines. Native `LoadRAMHistoryRange` cannot see 1s.

**Decision:** Admit 1s via `NavigatorUsesPriceIsland`. Load `LoadMicroHistoryRange` only. Merge Frame as Final overlay. Exclude forming with `EligibleClosedNavigatorKlines`. Live-tip sparse seconds `Update` as the next hist bar. Gap rebuild uses the published micro island. 1s is outside the 3 native extra-TF cap.

**Rejected:** Adding 1s to `NavigatorUsesHistoricalBootstrap` — **Reason:** that loader is REST/`historical_klines`. Treating every missing second as `NeedNativeGroup` — **Reason:** rebuild storm. `CapKlineEndToLastClosed` on 1s — **Reason:** 5s REST grace.

**Consequences:** Frozen `5a65503`. 24h micro prune is unchanged and not a product guarantee. 5s–45s and 2h+ remain later.

## Historical Navigation V2 prefetch deferred (Dec 2026)

**Context:** Island freeze works on native 1m–1h except 10m/45m. Left-edge candle prefetch already exists; Navigator still Execute-after-merge. A V2 design would stage candles and an unpublished candidate, then switch once.

**Decision:** Do not implement V2. Keep the audit. Accept slower island load. Next Navigator work is reliability, Ind-menu ON/OFF (not running), and settings.

**Rejected:** Building V2.0 now — **Reason:** extra concurrency and identity races on a frozen path. Expanding 9000 retain — **Reason:** not the wait the operator asked to remove.

**Consequences:** Demand POST remains synchronous. Overlay can lag one prepend until Execute finishes. Empty-pack guard stays.

## Navigator rolling 9000-bar island window (Dec 2026)

**Context:** Bootstrap 3000 left chart islands up to 9000 without geometry. Accumulating every visited region toward 50k was rejected. A lifetime 9000-from-live cutoff was also rejected.

**Decision:** One active Execute/retain window follows the **loaded ColumnarStore island**, cap **9000 including warmup**. Replace on island change (coalesce prepends). Live `Update` iff the window’s last OpenTime is the Cap live tip. Bound live growth with `BoundHistWindow` (drop prefix + reindex), not per-candle Execute. Demand stays synchronous. GET pack-only.

**Rejected:** 50k retain — **Reason:** unbounded RAM. Lifetime 9000-from-live — **Reason:** deep-history islands would pack empty. Hist worker — **Reason:** operator wants delay visible on demand POST. Truncating `histTimes` without reindex — **Reason:** index poison.

**Consequences:** Frozen `757b725`. Left edge of a full 9000 island has ~`SwingLength+PivotRight+1` (default Long 62) bars of incomplete pivots. Slide is not Execute-identical at the discarded left. Lines whose pivots sit outside the island cannot appear. **10m** and **45m** are excluded. There is no Navigator settings menu.

## Navigator Historical Bootstrap V1 — native Price 1m–1h (Dec 2026)

**Context:** N3.1 bootstrapped Navigator from Frame closed RAM (~400). The chart loads up to 3000 historical candles independently, so geometry was missing on the left of native TFs. Design audit approved; operator authorized implement.

**Decision:** For catalog IDs `1m, 3m, 5m, 15m, 30m, 1h` only, bootstrap and gap-rebuild Price engines from `LoadRAMHistory(..., 3000)` merged with two Cap-closed Frame snapshots, then last 3000 closed bars. One load per `symbol|interval|Price` shared by demanded layers. After Execute, reconcile the tail with `Update` / ignore / `reconcileRequired`. Publish atomically. Live notify waits on existing `streamBusy`. N3.1 `NavigatorLivePrice` without the native context stays Frame-based (tests and excluded TFs). Failed native handoff does **not** fall back to Frame-only Execute.

**Rejected:** `interval <= 1h` — **Reason:** 2h is native and out of V1; use explicit IDs. Raising `FrameBootKlineLimit` — **Reason:** DAG boot cost. Per-layer `LoadRAMHistory` — **Reason:** triple I/O. Notify queue — **Reason:** two-snapshot handoff. Trimming `histTimes` — **Reason:** memory chapter later. N3.2 heal on correction — **Reason:** withhold only.

**Consequences:** Frozen `757b725`. 1s/derived/2h+/oscillators unchanged. Pack still island-clipped. Live growth after 3000 is bounded by `BoundHistWindow` (9000).

## Navigator Historical Bootstrap — Frame 400 stays; separate Execute series (Dec 2026)

**Context:** Live census: 1m engine 401 bars; 1s 9010 bars / pack 52 min; both `rebuilds=0`. Chart islands are deeper than the engine on 1m.

**Decision (design):** Keep `FrameBootKlineLimit=400`. Navigator bootstrap `Execute` on a Cap-closed series from existing `LoadRAMHistory` (native) or `micro_klines`∪RAM (1s), with a per-class `policyN`. Live path remains N3.1 `Update`. Gap rebuild uses that loader, not Frame RAM alone. Pack remains island clip.

**Rejected:** Raising Frame boot — **Reason:** live DAG cost, not Navigator’s job. FE store as engine input — **Reason:** viewport law. Unbounded 1s Execute / REST 1s kline — **Reason:** no aggTrade tape; 24h micro only. Second engine or Navigator kline DB — **Reason:** duplicate.

**Consequences:** Implemented for native Price 1m–1h as V1 (above). 1s / 4h–1d wall-time policy remain later.

## Navigator Visual V1.1.3 — do not fix bootstrap with paint (Dec 2026)

**Context:** After V1.1.2 crosshair, native TFs still showed ~400 bars of Navigator; 1s showed thousands but not yesterday despite chart candles. Screenshot: hole then overlay only on the right island.

**Decision:** Audit only. Census `InspectNavigatorCoverage` + pack log. Attribute native ~400 to `FrameBootKlineLimit` and 1s leftover cutoff to gap rebuild on Frame RAM, not the primitive. Do not raise caps or add FE history into the engine.

**Rejected:** Another renderer interpolation patch — **Reason:** pack test shows 800-bar engine is not clipped to 400. Bumping Frame boot to match `/api/history` — **Reason:** separate bootstrap/backfill chapter with epochs (not N3.1). Treating the dump as the wipe — **Reason:** N3.1 wipe is gap `Execute`, not price.

**Consequences:** Operator must read `[NavigatorCoverage] histFirst/histN/rebuilds` on 1s and one native TF.

## Navigator Visual V1.1.2 — native horz guide and pan-left coverage (Dec 2026)

**Context:** After V1.1.1 the operator still saw lines only on the last ~370–400 bars when panning, and the price horz guide only while dragging. The extra markers plugin was not the remaining crosshair cause.

**Decision:** Treat Scenario B (no geometry on loaded older bars) as the coverage question, not camera width. Force island pack on prepend/append. Restore native LWC horz tracking on the single chart: do not `setCrosshairPosition` onto the bottom-axis series; do not set `horzLine.visible` from hover maps.

**Rejected:** Custom horz primitive / CSS — **Reason:** native LWC must work. Raising `MAX_HEALTHY_VISIBLE_BARS` — **Reason:** does not distinguish A vs B. Another color `applyOptions` patch — **Reason:** already failed.

**Consequences:** Working tree. Operator must pan left and mouse-move without click. `__navigatorCoverageV111` is the live census.

## Navigator Visual V1.1.1 — coverage measurement and horz crosshair (Dec 2026)

**Context:** After V1.1, geometry still looked like ~400 bars and the primary horz cursor guide was still missing. Color restore was incomplete. Assuming `timesSec()[0]` is the full island without measuring was the V1 mistake class.

**Decision:** Measure ColumnarStore / island bounds / pack / mapper / primitive in code. Keep island projection. Allow pack commit when only the right edge moved; reject a later left edge. Pixel-fallback completed segments. Draw Navigator markers in `TrendlinePrimitive`; do not add a second LWC markers plugin on the price series. Do not raise history caps or change N3.1 rewrite.

**Rejected:** Custom horz-guide primitive — **Reason:** native LWC crosshair must work. Unbounded engine pack — **Reason:** N3.1 freeze. Raising `MAX_HEALTHY_VISIBLE_BARS` — **Reason:** that is camera width, not missing history.

**Consequences:** Working tree. Operator still reads `__navigatorCoverageV111` on a live chart and does V3 visual.

## Navigator Visual V1.1 — loaded-island pack and TF lifecycle (Dec 2026)

**Context:** V1 painted Price overlay but pack used TimeCamera bounds (rewriting ~visible-bar geometry) and TF GETs could finish out of order. Pan/zoom issued more GETs. Price horz crosshair lost SHARED_CROSSHAIR color on `applyHorzVisibility`.

**Decision:** FE-only. Pack the ColumnarStore island. GET only when that island (or TF) changes, including closed-bar tip. Reuse `projectionEpoch` + tf + symbol + bounds. Abort on TF handoff; clear overlay immediately; fetch Navigator after `replaceMonolith`. Restore horz line color in chrome apply. Do not change N3.1 pack Go.

**Rejected:** Unbounded pack of full engine history — **Reason:** would claim unloaded bars. Reopening clip-without-rewrite — **Reason:** frozen N3.1 tests. New generation manager — **Reason:** `projectionEpoch` exists. GET on every camera commit — **Reason:** primitive already interpolates.

**Consequences:** Working tree, not frozen. Operator visual is V3.

---

## Navigator Visual V1 — primary Price overlay (Dec 2026)

**Context:** N3.1 already packs Price geometry onto the live wire. `ChartCompositor` called `ChartAdapter.setNavigatorOverlay`, but boot `Object.assign` replaced that method with a noop. `TrendlinePrimitive` and LWC v5 `createSeriesMarkers` already exist.

**Decision:** Implement overlay apply on the Renaissance `ChartAdapter` only. One primitive per price-series lifecycle. Dedicated Navigator marker plugin (do not share Star `seriesMarkerSink`). Map canonical ms→sec without clipping to the first loaded candle. Always flush overlay so withheld/empty packs clear stale paint. Defer candle `barColors`.

**Rejected:** Restore `adapter.legacy.js` wholesale — **Reason:** three-chart adapter, dummy MTF series, store upserts. `filterNavigatorMarkersByHHLL` in V1 — **Reason:** default `hhll: None` paints zero markers. Port `applyNavigatorBarColors` — **Reason:** it mutated chart history. New renderer — **Reason:** primitive already interpolates off-screen endpoints.

**Consequences:** V1 is working-tree, not frozen. Operator visual (V3), menu/POST (V2), extra-chart overlay, RSX/Wozduh overlays remain later.

---

## Navigator N3.1 — live closed-bar Price integration (Dec 2026)

**Context:** Dashboard polling `Execute`d Navigator and replayed the DAG on every `/api/state?navigators=1`. N2.1 rolling-prefix `resolve` cannot survive a Frame/Hist ring. N3.0–N3.0.2 defined notify + pin + pack-only.

**Decision:** After `UpdateKlineTick`, Runtime delivers Cap-eligible committed Price bars to the existing market cache. Bootstrap `Execute` on Frame closed series. Live `Update` with `NextBarOpen` validation. Pin demanded identities (48 admission). REST packs only. Deferred timer at CloseTime+1ms. Epoch owned by cache, not Runtime.

**Rejected:** NavigatorEngine in `evalTick` — **Reason:** forming Snapshot/Restore isolation. Rolling `resolve` on live closes — **Reason:** N3.0.1. Growing Hist/LRU — **Reason:** postpones eviction/identity bugs. FE store as history — **Reason:** Jeweler viewport law. Oscillator live in the same slice without DAG-DEMAND — **Reason:** would feed NaNs.

**Consequences:** Operator **accepted**. Frozen `df752c4`. Price live notify, bootstrap, pin/admission 48, Cap timers (including symbol isolation), reconcile withhold, calculation-free REST, extra-chart TF demand, and primary viewport projection wiring are in. **Rejected Reason (freeze exclusions):** extra-chart overlay paint — engines are demanded, compositor has no per-slot Navigator result. Primary left-side trendline — not visually verified. RSX/Wozduh live, archive backfill, extra-chart rendering, N2/N2.1 changes — out of freeze. Cap identity is `symbol|interval|openTime` until a later MarketKey (venue/instrument/contract) chapter. **N3.2 unauthorized:** historical authority and healing only, when separately approved.

---

## Navigator N2.1 — retained one-bar Update (Dec 2026)

**Context:** N2 (`8169d0c`) reused a canonical result on an identical closed series but replayed `Execute` on a one-bar advance because cache identity included the full-series fingerprint.

**Decision:** Own one retained `NavigatorEngine` per layer stream (`symbol|interval|source|layer|spec|oscGen`). Same fingerprint: clone canonical, no Execute/Update. New series whose prefix fingerprint equals the retained fingerprint and length is N+1: existing `Update` once, then replace canonical. Any other change, missing/evicted engine, or failed Update index: `Execute`. Mutations of one stream (hit check → Update/Execute → publish) are serialized; identical fingerprints still single-flight. HTF uses the same rule on the strict-before eligible HTF slice; LTF bound is not a substitute for series prefix proof. Full-series fingerprint is unchanged and still scanned.

**Rejected:** Tip-only continuity — **Reason:** N2 identity law. Dropping the O(N) fingerprint — **Reason:** N2.1 avoids N-bar Navigator math, not identity work. Frame-owned engines — **Reason:** excluded. Second incremental implementation — **Reason:** `Update` already matches Execute.

**Consequences:** Operator accepted. Frozen `0c1013f`. O(N) fingerprint scan and DTO copies remain known limits. `streamBusy` is not a result cache: one in-flight gate per mutating stream, removed under the cache lock before waiters are released.

---

## Navigator N2 — closed-bar owner, per-layer cache, timestamped facts (Dec 2026)

**Context:** Each `/api/state` poll fully `Execute`d three layers plus a fourth Execute for bar/background, with an HTF fallback to unfiltered `GetKlines` when strict-before was empty. Oscillator charts must use the same Navigator as price. A tip fingerprint cannot see mid-series repairs.

**Decision:** Eligible closed bars via Cap `IsFormingCloseTime` before `NavigatorEngine.Execute`. One engine implementation, three independent layer caches keyed by symbol, source (Price/RSX/Wozduh), `RSXSettingsGeneration` for oscillators, layer spec digest, eligible-series FNV fingerprint (length + every bar OpenTime/High/Low/Close), closed tip, and HTF bound. Clip/pack per chart. Reuse Term-layer `TrendHistory` for visuals. CloseBreak facts only from `checkBullCloseBreak` / `checkBearCloseBreak` / confirmed time-hold. HTF: `GetKlines` only to fill the provider cache; calculation uses strict-before or nothing. A mid-series OpenTime-only repair must miss (shared fingerprint on LTF and HTF).

**Rejected:** Forming-bar Snapshot/Restore — **Reason:** N2 is closed-bar. Tip-only cache identity — **Reason:** mid-history heal would poison. Caching clipped DTOs — **Reason:** windows are presentation. HTF-on-RSX/Wozduh — **Reason:** remain empty. Frame-owned retained Update — **Reason:** N2.1. Painting new CloseBreak shapes — **Reason:** preserve overlay visuals; carry `confirmedAt` on the wire.

**Consequences:** Operator accepted. Frozen `5f9591e`. N2.1 remains a separate unauthorized chapter. Cross-window reuse holds only when requests share the same eligible closed series (`/api/state` klines). Hit-path full-series hashing and DTO copies are known limits, not N2 follow-on work. `NavigatorSeriesFingerprintForTest` follows existing `*ForTest` exports.

---

## MTF-5 — native pane maximize is stretch, not PaneLayout fullscreen (Dec 2026)

**Context:** Double-click after the LWC update always expanded price. Native panes live in one wrap, so `paneIdFromWrap` was always `price`. `toggleFullscreen('price')` then treated oscillators as non-participants and `removePane`d them. Extra slots never received LayoutController’s stack listener (`STACKS.live` only).

**Decision:** ChartAdapter owns native maximize per slot. Hit-test `pane.getHTMLElement()` (overlay `data-pane-host` fallback). Snapshot `getStretchFactor` (else height) before collapse; restore that snapshot. Membership hide ignores `fullscreenPaneId`. LayoutController does not call `toggleFullscreen` on `data-lwc-panes` stacks. No `fitContent`, no chart recreate.

**Rejected:** Reusing `PaneLayout.fullscreenPaneId` — **Reason:** M2-A maps non-participation to `removePane`, which drops geometry. `setHeight(0)` — **Reason:** same hide path banned in M2-A. Routing extra dblclick to PRIMARY — **Reason:** each slot has its own panes.

**Consequences:** Operator accepted. Frozen `e0630e7`. M2-E board maximize and M2-A Ind hide stay separate. Next **M3** persist.

---

## MTF-4 — slot-aware drawing interaction (Dec 2026)

**Context:** In multi-chart mode, extra `initSlot` called `bindDrawingPointerRouting` but that function always bound `#price-wrap`. Each extra duplicated primary listeners, so one click ran ARMED→PLACING then PLACING→commit with the same coordinates. Extra wraps never received events. `logicalPointFromClient` / hit-test / InteractionController used PRIMARY.

**Decision:** One routing implementation on `priceWrapForState(state)`. `logicalPointFromClient` / hit-test use that slot’s chart. InteractionController takes optional `slotId` (default primary). Pointer capture on the wrap for the gesture. Toolbar still arms PRIMARY; extra copies `armedType` on pointerdown unless the pointer already hit an existing drawing on an idle extra. One-drag: pointerup synthesizes the second create-down when `shouldCommitPlacing` is true — Trend/Fib: time, price, or logical moved; FRVP: finished time actually changed (price is not SSOT). Completing a place on any slot disarms PRIMARY. Delete/Esc use `_drawingFocusSlot`, not PRIMARY-only keydown. `drawing-controller.js` not modified. Operator accepted.

**Rejected:** A second drawing engine / draw-on-all — **Reason:** bags already exist. Finishing place inside DrawingController.onPointerUp — **Reason:** that file is parked Chapter 5 dirty; ChartAdapter can synthesize the existing second down. An FRVP-only fake event sequence — **Reason:** the first gate compared price; FRVP stores price 0. Extra-only key listeners — **Reason:** one document listener with focus slot is enough.

**Consequences:** Frozen `e9a483a`. Next **M3** persist. Chapter 5 sync stays uncommitted.

---

## MTF-UX-1 — single-chart board vs extra slots (Dec 2026)

**Context:** Boot wrapped `#charts-stack` in a primary `.chart-slot` even with no extras. Closing extras left a grid cell and a static `BTCUSDT 15m` label. 1-col G2 splitters stopped before the last row.

**Decision:** Multi-chart starts on `add()`. `exitBoard()` is the only exit (MTF button and last extra ×). It destroys extras, unwraps primary, resets cols/row heights, and fills `#workspace-grid` with `#charts-stack`. 1-col last row uses a right-edge grip at the **visible** midpoint of that slot (`setPointerCapture`; height from pointer delta, not the bottom edge). Between-row G2 splitters unchanged. Slot headers read `ChartSlot.symbol` / `ChartSlot.timeframe`. Cache `workspace.js?v=1.8.1-last-row-grip`. Operator accepted. Drawing tools (MTF-4) not in this chapter.

**Rejected:** MTF click also adding the first extra — **Reason:** `+ Chart` already enters. Bottom-edge last-row bar — **Reason:** it sits below the viewport once the last chart is taller than the screen.

**Consequences:** Frozen `d605e0b`. Next **MTF-4** drawing (per-slot pointer routing). M3 persist still later.

---

## MTF plot-demand routing — per MarketKey WS slots (Dec 2026)

**Context:** Multi-chart boards could not restore optional Wozduh lines. Primary alone worked. One WS `slots` list became `client.plotIDs` for every subscribed TF. `appendTick` allocated full-length sentinel columns from foreign plot ids. Hide then hydrate painted a stub on every factory sharing that store.

**Decision:** One socket. Plot demand is `slotsByTf` (union of factories **on that timeframe**). Go filters ticks with `FilterPlotMapExact` per TF. Ticks update existing plot columns only. Same-key hide keeps `unionRequestedPlotIdsForStore` over `demandSlotIds`. Extra-key REST fetch stays. Operator accepted hide→re-enable on the board.

**Rejected:** More checkbox/fetch-order patches — **Reason:** they treated tip-only columns as the disease. A global plot-id union as live demand — **Reason:** plot names are not MarketKeys.

**Consequences:** Step 4 extra-key fetch is accepted with this routing. Frozen `224a8b5`. Wozduh Save as default remains debt.

---

## MTF M2-E — maximize/restore is layout, not lifecycle (Dec 2026)

**Context:** Extra charts needed a TradingView-style expand. Destroying or remounting a slot to fill the board would drop cameras, plots, and live identity.

**Decision:** `Workspace.maximize` snapshots `cols` + `oneColRowHeights`, puts one existing `.chart-slot` on a single `minmax(0,1fr)` track, and `display:none`s the others. ChartAdapter / MarketStore / WS stay. Restore reapplies the snapshot and `resizeAll`. Header control is a square at the far right, immediately left of × (`margin-left: auto`). Same-slot click restores; another slot’s maximize keeps that snapshot. No `fitContent`. Cache `workspace.js?v=1.7.0-m2-e`. Operator accepted. Frozen `32ae2c5`.

**Rejected:** Overlay/`position:fixed` pane fullscreen — **Reason:** PANE-WORKSPACE-MAXIMIZE-1 already forbids z-index wars vs app chrome; this is the board, not a footer pane. Destroy/recreate on maximize — **Reason:** that is a data lifecycle, not a layout change.

**Consequences:** Next **M3** persist. Hidden LWC hosts may be 0×0 while maximized; `applyChartSize` already skips that, restore must resize every slot.

---

## MTF Step 1 — visibility-only viewport intent (Dec 2026)

**Context:** Extra (and primary) RSX Signals used `markDirty({ mode: 'full' })` with no viewport. Compositor treated unspecified viewport as FreshLive, replacing candles and stretching 1-col charts.

**Decision:** Visibility-only paint is compositor `mode: 'indicators'`. Unspecified `viewport` on `full` is preserve. `viewport: 'fresh'` stays for TF hydrate. Operator accepted: Signals no longer move the camera.

**Rejected:** Patching only the extra Signals checkbox — **Reason:** the same bug returns from any other vis-only `full` paint. Primary RSX vis used the same `full` path.

**Consequences:** Step 2 (TF replace / stale DDR) is next. M2-E stays blocked.

---

## LEGACY-CHART-TOGGLE-CLEANUP-V1 — dead presentation only (Sep 2026)

**Context:** The four-checkbox strip was already gone. A spike marker painter and boot fib/toggle shims still sat on a path with no live caller.

**Decision:** Delete the unreachable spike painter, FE spike annotation ingest, and `lastFibZones` / `renderFib` / `setToggleSeriesVisible` shims. Leave `market` detector, Frame fields, snapshot, and `ChartOscillator` wire bools.

**Rejected:** Deleting `DetectWozduxVolumeSpike*` — **Reason:** that is a dormant market fact, not product chrome.

**Consequences:** A later chapter may reintroduce Volume Spike as an explicit research fact. Do not restore the checkbox strip.

---

## STAR-MICROSCOPE-SHELL-V1 — one rail navigator (Sep 2026)

**Context:** Star Prev/Next lived twice. Style lived on the Lens form. A dead indicator checkbox strip sat under the timeframe bar.

**Decision:** The inspection rail header is the only Star navigator: direction dot, ordinal, walk length, Prev, Next, Clear. Display prefs sit in the existing style popover. The toolbar Star strip and `.indicator-bar` are gone.

**Rejected:** Keeping two navigators in sync — **Reason:** they already diverged. Wiring the legacy RSX/Volume/Spike/Fib checkboxes — **Reason:** they did not control live paint.

**Consequences:** Ordinal is position in the current Lens walk, not the global 1…8783 catalog. Volume-spike Frame/wire stubs stay until a later fact chapter.

---

## STAR-CHART-VISUAL-DISPLAY-V1 — Population Star4, bounded path (Sep 2026)

**Context:** Population used LWC arrows. SL/TP spanned the pane. Swing carried a debug label.

**Decision:** Draw Population glyphs on the research canvas with the Wozduh Star4 path. Display prefs live in `star-population-display-v1`. Path lines run from swing (or decision) to the last of 96 successor 15m bars. Selected Star stays yellow. Swing keeps the dot, not the number.

**Rejected:** `setMarkers` for Population Star4 — **Reason:** LWC has no four-pointed star. Reusing `wozduh_crossover_prefs` — **Reason:** that store is live Wozduh paint. 98-bar visual window — **Reason:** the frozen outcome window is 96.

**Consequences:** Layer show/hide besides Show Stars waits. Color menu is display only.

---

## NAVIGATOR-ISLAND-IDENTITY-1 rolled back (Dec 2026)

**Context:** `coversRequested` was false when histLast advanced past a stale `requestedTo`, or when a contained live pack was compared to a wider Execute window. The FE gate rejected valid geometry. Overlapping demand **unioned** pending bounds, so a 9000-bar live request never matched the published Sep–Dec window and Execute stormed.

**Decision:** Remove the identity pack/commit gate. Latest pending island replaces, it does not merge. Skip Execute when the request is contained in the published window or is a live-tip +1 bar. Do not commit an empty pack over a live overlay.

**Rejected:** Keeping `coversRequested` as a display gate — **Reason:** it compared the wrong pair of bounds and hid 110 valid clipped lines. Prefetch — **Reason:** still not proven.

**Consequences:** Frozen with island `757b725`. Island metadata is not on the wire. Diagnose coverage from `[NavigatorCoverage]` logs and pack line counts. Three layer calculations on one replacement are not three rebuilds.

---

## STAR-LENS-STARTUP-VISIBILITY-1 — no boot evaluate, Show off (Dec 2026)

**Context:** `StarLens.mount` called `evaluate()` after `fetchSources`, and Show defaulted on. Ordinary 15m chart load painted the full lens population (including custom yellow dots).

**Decision:** Boot loads sources/catalog only. `showStars` defaults false and is not persisted. `evaluate()` runs on lens form changes, histogram/coordinate picks, and the first Show-on with empty `last`. `StarResearchOverlay.refresh` never evaluates. Appearance stays in `star-population-display-v1`.

**Rejected:** Clearing localStorage to hide stars — **Reason:** that would wipe yellow-dot prefs. A new Run button — **Reason:** the lens form and Show already exist. Hiding the selected-star microscope with Show — **Reason:** that path is a deliberate star pick, not population boot paint.

**Consequences:** Frozen `aaa6d98`. Checking Show with no prior lens run evaluates once (explicit). Filter changes still evaluate while Show is off so the rail counts update without painting.

---



**Context:** Population marks had the right time and a fake Y, so they floated in a row. The rail was taller than the window and did not scroll.

**Decision:** Paint population members with the existing price-series markers on the decision candle. Up is green, down is red. The selected Star stays gold. The inspection rail is a bounded scroll pane.

**Rejected:** A fixed pixel Y — **Reason:** it is not a price. Shortening the lens form — **Reason:** the controls are the research surface.

**Consequences:** Color pickers for Star up/down can wait. Schema 3 filters wait.

---

## POPULATION-LENS-UI-V1 — workstation consumes the evaluator

**Context:** The typed evaluator is frozen. A person needs to cut a population on the chart without a second filter engine.

**Decision:** The inspection rail hosts Population/Lens. The browser posts clauses to `/api/research/star-lens/evaluate`. Membership, R states, missing counts, and self-excluded pictures come from `forecast/starlens`. Save writes a child after Certify. Viewport only recounts chart-view marks.

**Rejected:** Computing `hit1R` in JS — **Reason:** 47 rows would be misclassified. Recalculating pictures in the browser — **Reason:** self-exclusion already lives in the evaluator.

**Consequences:** Schema 3 filters and capture stay later. Histogram bin edges are display-only.

---

## POPULATION-LENS-CORE-V1 — typed lens, no chart

**Context:** A population is an immutable set of Stars. A person needs to cut it on certified outcome fields without treating `hit1R:false` as one meaning.

**Decision:** Freeze `forecast/starlens`. Clauses are typed. R is reached or not-reached only when the stored distance is present and positive. Missing is not zero. Pictures omit a field's own clause. Save writes a child. Replay must match the stored members. The outcome JSON stays outside this commit.

**Rejected:** A generic boolean filter — **Reason:** the 47 rows with no R also store hit flags false. Calculating R or missingness in the UI — **Reason:** the evaluator already owns those rules.

**Consequences:** The next chapter is a UI that calls this package. It does not recompute R state. Capture fields stay out. Schema 3 filters stay later.

---

## UI-INSPECTION-SHELL-V1 — the panel reads certified rows

**Context:** The path join is frozen and no region is named. A person needs to see one Star's state, relations, and path before any later inspection of the 191 views.

**Decision:** Freeze a right-hand inspection panel on the existing chart. One selected Star is the research object. The crosshair time is separate. The panel reads schema 3, the 49 stored relations, and the discovery path join. It does not replay indicators. Signed color is centered on zero. Levels use that coordinate's discovery rank. The browser paints a position the server already froze. Hue stops are a local display preference. Line squares read the chart's existing paint color. Path stays words and ATR numbers.

**Rejected:** Coloring the digits — **Reason:** the number has to stay readable. A track under every row — **Reason:** 191 readings become noise. Green and red for state dots — **Reason:** those colors already mean side. Ranking or combining coordinates in the panel — **Reason:** no region has been named.

**Consequences:** Do not recompute a relation or a slice in the browser. Do not let the crosshair clear the selected Star. The stop file the selector reads stays outside this commit. The research inspection of the 191 views is still not started.

---

## DISCOVERY-PROTOCOL-V1 — the path join comes before a named region

**Context:** Schema 3 and the 49 relations are frozen. The future path is a separate object: stop survival, full-window favorable excursion, and full-window adverse excursion. Overlapping Stars are a third object.

**Decision:** Freeze the join of all 8,783 Stars to those three facts. Measurement is 0.15 ATR, Williams k = 2, and a 96-bar window. `UNORDERED_BAR` stays its own class. 1R, 2R, and 3R are not path facts. The unconditional distribution and the Side split are the baselines. Each of the 191 coordinates is described with the same five discovery-period rank slices, chosen before the tables were read. No region is named. Join digest `72f653c3cbf51a22cd9c3ae2bc555e9535a845f709a696ee9d1bdab1977adb8b`. The outcome file that supplied the facts stays outside this commit. Its digest is `6a11ed6121ae16bb39de247afabb39c454d6985b751fc995410ba5b7cb0cfe62`.

**Rejected:** Naming the strongest-looking slice — **Reason:** that is a ranking of 191 pictures. A learner, a tree, or a bin-count search — **Reason:** no region has been named, so no model capacity has been declared. Using the 2026 Stars to choose a slice — **Reason:** those 921 Stars are in the join and out of the description. Turning an episode id into a coordinate — **Reason:** the 80 runs describe dependence. They are not a feature.

**Consequences:** Do not reopen this file to insert a region that was chosen by scanning the pictures. The next chapter is human inspection of the fixed views. It may name one single coordinate or one relation, using these slices, only when that view differs from both baselines and is not only Side. It does not add a cutoff, a combination, or a model. If no such view exists, that negative result is the chapter.

---

## RELATIVE-MATRIX-V1 — relations are arithmetic on the frozen row

**Context:** Schema 3 holds 142 raw numbers, including the causal daily bar. The research space also needs the adjacent gaps. Those gaps are subtractions, not new indicator series.

**Decision:** Freeze 49 named relations. The matrix reads `[]StarSnapshotV3` and writes identity, the schema-3 digest, and the relations with OK flags. It does not copy the 142 raw numbers. The research space is those 142 plus the 49. Sign is lower timeframe minus the next higher one. Pairs are 15m−1h, 1h−4h, and 4h−daily. Digest `8c08c2a643023ee04985d2e5fed6d1cbbf285a4148e216681088f4ec49c3ec8a`.

**Rejected:** A VWEMA OK field on the snapshot — **Reason:** schema 3 is frozen, and the observation is already Present plus a finite number. Using `ValuesOK` as the gate — **Reason:** that flag also requires the channel bounds. A 15m−4h column — **Reason:** it is the sum of the two neighbor gaps. Points per hour, ratios, and a learner — **Reason:** they are later questions, not part of the coordinate list.

**Consequences:** Do not add a relation to this file to chase a result. Do not walk the indicators again to recompute a gap. DISCOVERY-PROTOCOL-V1 is the following chapter and is frozen separately. It does not rank a feature or emit a trade.

---

## SCHEMA-3-DAILY-PROJECTION — daily is another walk, not another type of indicator

**Context:** The relative-state matrix needs a daily bar, and the Star path already replays any closed series through one Wozduh owner and one RSX owner. Schema 2 is frozen as the 15m / 1h / 4h row.

**Decision:** Freeze schema 3 as that row plus `D1` and `D1RSX`. `ExtractStarSnapshots` stays the three-walk function. The daily walk uses `replayStarSeries` and `readCausalTF` on `"1d"`. Visibility is the latest daily close at or before the Star's 15m close. The stored decision time remains the 15m open and is not the visibility test. Digest `934e2e0d584297b50f199cd102511f6ecfb93a034ce94d9b27d6046675d8eee7`. The schema-2 artifact stays byte-identical.

**Rejected:** A timeframe map or a new replay type — **Reason:** the generic walk already exists, and renaming `M15` / `H1` / `H4` would rewrite the frozen row. Daily TV, scores, or alignment — **Reason:** daily is context, not a second Star. Using the 15m open as the daily clock — **Reason:** the bar that closes with the day opens fifteen minutes earlier, and 1h / 4h already use the close. Rewriting `star_snapshot_v2.json` — **Reason:** its digest is the regression baseline. A loader change — **Reason:** bars still open at the cutoff were invisible, and the digest did not move when they were left out.

**Consequences:** Do not add `D1` to `StarSnapshot`. Do not reopen the daily walk to add a formula. Relative Matrix V1 is the next chapter and is not started. It may read 4h against daily. It does not change this projection.

---

## STAR-STATE-SNAPSHOT-V2 — the Star row keeps the lines the replay already computed

**Context:** The first static-state question was asked of a snapshot that stored the orange midline value and not its slope. The closed-bar replay already computed that slope's series, the RSI-close family, and higher-timeframe RSX, then dropped them.

**Decision:** Freeze schema 2 as a projection of those HistoryBus slots. Same Stars, same detector, same causal bar. Schema-1 fields keep their meaning. Digest `1d86391613f56ad82895d6d98e3f16673c2c3b8ff3e230cc74400c7ac36196cb`. Alignment, distance slope, and RSX-minus-signal on 1h and 4h stay research reads. The 15m RSX-minus-signal field stays as it was.

**Rejected:** A second Jurik or Wozduh pass — **Reason:** the walk already owns the series. Storing trend flags or a level such as 74.5 — **Reason:** those are hypotheses, not measurements. Overwriting the schema-1 artifact — **Reason:** the old digest names the narrow row. EMA12 acceleration, width acceleration, signal acceleration, and higher-timeframe TV — **Reason:** they were deferred on purpose.

**Consequences:** Do not reopen the projection to add a dropped slot unless a named question asks for it. Do not call `FeatureRuntime2` from the Star path. The outcome question is a later chapter.

---

## STAR-EXCURSION-TIMING-AUDIT-1 — the move is measured before a recipe

**Context:** The certified path proved a 16-bar read. Star is a medium-term intraday entry candidate. A hold, target, and stop need the shape of the move first.

**Decision:** Freeze the timing measurement on the snapshot window. One `BuildPricePath` read of 96 successor bars. Windows 16, 32, and 72 are prefixes. Digest `8ca97eed20854c0503630f4880dd675f323ccca0eb6a883071e191af8bc08bd1`. The paired ratio is the Star-level fact. The median Star has about half of its 24-hour favorable extreme by 4 hours, about 80% by 8 hours, and has printed it by 18 hours. Median adverse ATR matches median favorable ATR. No hold, target, or stop is chosen here.

**Rejected:** Treating 16 bars as the trading clock — **Reason:** that was the path certification budget. Treating a rising level-median as the typical Star's own added move — **Reason:** the tail can lift the level while the paired ratio stays 1. Encoding 72–96 as the hold — **Reason:** the center prints earlier; the late window is the tail.

**Consequences:** Do not reopen `StarSnapshot` or `BuildPricePath` to re-measure this. NEXT is **STAR-OUTCOME-RECIPE-AUDIT-1**: name one entry, one hold, and two distances. Do not implement them. Do not build a screen.

---

## STAR-PRICE-PATH-CERTIFICATION-1 — the path read matches the snapshot window

**Context:** `BuildPricePath` was green on a 16-Star smoke. The archive tip had already moved past the certified snapshot. A recipe needs one frozen path, not the moving tip.

**Decision:** Freeze the certification on the snapshot's BTCUSDT futures opens. 8783 Stars. Read length 16 is a copy budget. Path digest `40c84ed2c78df3de5ee72ce6ee50730f05b9c621e248559eacfac15a484c7672`. Unavailable ATR stays `ATROK` false with stored 0. A later recipe subtracts on this read. It does not rebuild `StarSnapshot` or `PricePath`.

**Rejected:** Recertifying because the live tip gained Stars — **Reason:** the digest belongs to the frozen window. Reading stored 0 as volatility — **Reason:** the flag is the measurement. Choosing a target from these paths — **Reason:** that is a later experiment.

**Consequences:** Do not reopen `BuildPricePath` or `StarSnapshot` for a recipe. NEXT is **STAR-OUTCOME-RECIPE-AUDIT-1**. That audit names the first descriptive measurement and does not emit a label.

---

## STAR-PRICE-PATH-1 — future price is a raw read, not a label

**Context:** The Star snapshot is a certified observation. Outcome still needs a future price path. The old labeler stamps a 15-minute HitAt, bakes ATR multiples, and uses horizon 72.

**Decision:** Freeze `PricePath` as successor 15-minute open/high/low, both entry prices, signed gap only when the fill exists, and ATR(14) through the Star bar. Horizon, distances, TP, and SL stay off the type. Minute ordering is a separate helper and is not called while building the path. A recipe, later, subtracts on this read.

**Rejected:** Signing the stored bars by one entry — **Reason:** that freezes the entry. Copying 1-minute bars onto the path — **Reason:** they are needed only for a both-touch. Baking horizon 72 — **Reason:** that is the old experiment. Inventing ATR when the Star prefix is flat — **Reason:** the true range is zero.

**Consequences:** NEXT is **STAR-PRICE-PATH-CERTIFICATION-1**. Do not reopen `StarSnapshot` or `BuildPricePath` for a strategy idea. Outcome recipes start after that certification.

---

## CHANNEL-SPLIT-FILLS-1 (Sep 2026)

**Context:** RSI close needed independent interior fill colors. First unpushed attempt painted pane-edge outer fills (pane top→upper, lower→pane bottom). User rejected that geometry. Volume then still advertised two identical edge stroke prefs.

**Decision:** Split fills at mid (`upperFillColor` = upper↔mid, `lowerFillColor` = mid↔lower). One `boundColor` owns both envelope strokes on RSI close and Volume EMA5 channel. Volume keeps whole-band `fillColor`. Fill models are XOR; stroke models are XOR. Style menu is presence-driven. Frozen at `a02aa98`.

**Rejected:**
- Pane-edge outer fills — **Reason:** washed the Wozduh pane; not the interior envelope.
- Twin Volume `upperColor`/`lowerColor` with copy-sync — **Reason:** one user concept; one field.

**Consequences:** Do not reopen outer fills, Volume dual-edge prefs, or mixed fill/stroke advertisements. No factory palette retune until asked.

---

## FALCON-REMOVE-1 (Sep 2026)

**Context:** After FRAME-UNWIRE-1, FalconEngine had no HTF, Live Evaluate, oracle, Frame, or FeatureTape owner. `market/falcon.go` was dead code in `market`.

**Decision:** Delete `falcon.go` and Falcon-only snapshot/name debris. Inline the Falcon-named tick trampoline into `evaluateTickLocked`. Do not extract DetectVolCross or Wozduh internals. Do not rename `ApplyBacktestRSXConfig`.

**Rejected:**
- Keep falcon.go as a dormant library — **Reason:** no consumer; Rule 6.
- Extract Falcon helpers into a compatibility package — **Reason:** canonical kernels already exist.
- Rename ApplyBacktestRSXConfig here — **Reason:** still a real pin/replay helper; name debt later.

**Consequences:** Falcon is absent from active Go. Next product chapter is WOZDUH-TRUTH-1, not more Falcon work.

---

## FALCON-FRAME-UNWIRE-1 (Sep 2026)

**Context:** After ORACLE-REPLACE-1, Falcon was unused as a twin but Frame still constructed FalconEngine and `ApplyBacktestRSXConfig` / `UpdateRSXScanConfig` still called Falcon `SetRSX*`. Canonical RSX lives on DAG (`RSXNode`) plus `rsxSettings` pin/replay.

**Decision:** Remove Frame Falcon ownership and Falcon config plumbing. Keep `ApplyBacktestRSXConfig` name and its pin/replay/DAG/facts behavior. Keep `falcon.go` until FALCON-REMOVE-1. Do not introduce an adapter.

**Rejected:**
- Rename `ApplyBacktestRSXConfig` in this chapter — **Reason:** name debt; behavior is still the research pin/replay helper.
- Delete `falcon.go` here — **Reason:** separate physical-deletion rollback boundary.
- Replace Falcon with a generic calculator interface — **Reason:** DAG already owns numbers.

**Consequences:** Production/research no longer construct or configure Falcon. FeatureTape still uses pin+replay. Next: FALCON-REMOVE-1 after freeze and push.

---

## FALCON-ORACLE-REPLACE-1 (Sep 2026)

**Context:** After LIVE-ORPHAN-STREAM-1, Falcon was unused on production ticks but tests still treated FalconEngine as the numerical twin for WozduhNode and RSX config.

**Decision:** Retarget valuable invariants onto WozduhNode, RSXNode, and detectVolCrossCode. Freeze a Wozduh bar-20 fixture from the canonical node. Delete FalconEngine-only tests, including same-length SetRSXLength (wrapper no-op; production replay rebuilds engines; JurikRSX.Reconfigure always clears). Do not unwire Frame.falcon or ApplyBacktestRSXConfig Falcon SetRSX*. Do not change production math.

**Rejected:**
- Keep Falcon as permanent Wozduh/RSX oracle — **Reason:** backwards; canonical owner must certify itself.
- Change JurikRSX.Reconfigure to no-op on same length in this chapter — **Reason:** production math/config semantics; not an oracle task.

**Consequences:** Tests no longer import NewFalconEngine. Falcon remains allocated scaffolding until FRAME-UNWIRE-1.

---

## FALCON-LIVE-ORPHAN-STREAM-1 (Sep 2026)

**Context:** FALCON-CONSUMER-MIGRATION-AUDIT-1. Live `Evaluate` fed unpublished flags, DataBus series, Frame ZigZag/fib/geometry, Falcon-fed VolatilityEngine, and DAG-vs-Falcon shadow logs. Chart/facts already DAG-owned. ChartOnly already skipped Evaluate.

**Decision:** Stop production-tick Falcon Evaluate. Delete the Live extra stream and Falcon shadow comparison. Drop Live-only Wozduh internal mask that existed solely for shadow reads. Keep Frame.falcon allocation, `ApplyBacktestRSXConfig`, FalconEngine tests, VolatilityEngine type, DAG ZigZagNode, navigator geometry.

**Rejected:**
- Migrate dead Live values onto DAG fields — **Reason:** no consumer.
- Delete Frame.falcon / rename ApplyBacktestRSXConfig — **Reason:** later oracle/unwire chapters.
- Merge with HTF-OSC-DEAD-1 — **Reason:** separate rollback boundary.

**Consequences:** Live and ChartOnly ticks share DAG+facts only. Falcon remains test/config scaffolding. Next: FALCON-ORACLE-REPLACE-1.

---

## FALCON-HTF-OSC-DEAD-1 (Sep 2026)

**Context:** FALCON-CONSUMER-MIGRATION-AUDIT-1. Isolated `evaluateHTFOscillators` ran `NewFalconEngine` over strictly-closed HTF candles and stored `HTFState.RSXValue` / `WozduhUp` / `WozduhDown`. Those fields had no production or research readers. Navigator geometry is `BuildHTFNavigatorLayer`. Research HTF RSX is `nativeRSXContext` (FeatureTape2), not this tracker.

**Decision:** Delete the dead HTF Falcon oscillator writer. Keep tracker lifecycle, prefetch, step-function closes, and navigator lines/markers. Do not migrate the floats to DAG. Do not touch Frame Falcon, `ApplyBacktestRSXConfig`, facts, chart, FeatureTape, Live orphan stream, Wozduh product, or TV leftovers.

**Rejected:**
- Migrate HTF oscillators to DAG first — **Reason:** no consumer; migrate would invent a path.
- Merge with Live Falcon orphan stream — **Reason:** HTF is writer-with-no-reader; Live has extra mutations and tests.
- Rename/split `ApplyBacktestRSXConfig` — **Reason:** still a real RSX pin + DAG replay bridge.

**Consequences:** Walk-forward MTF tracker is navigator-only. Falcon still exists on Live Frame. Next chapter is FALCON-LIVE-ORPHAN-STREAM-1.

---

## FRACTAL-MARKER-SSOT-1 (Sep 2026)

**Context:** MARKER-OWNERSHIP-AUDIT-1. Production fractal facts already live on `FractalFactsAt` → `IndicatorFactEvent` → `Frame.rsxFractalFacts`. `ScanRSXMarkers` / display-bar hit APIs had no production caller.

**Decision:** Delete unused fractal scanner entry points only. Keep `fractalHitAtPivot`, `FractalFactsAt`, and `RSXMarkerHit` (TV `scanRSXTVHits` still uses the type). Do not migrate facts. Do not touch projector, annotations, WS trade markers, navigator markers, or Falcon.

**Rejected:**
- Treat this as a fact/presentation ownership migration — **Reason:** already correct.
- Delete `RSXMarkerHit` with the fractal scanner — **Reason:** TV parity still needs it.
- Generic marker cleanup (BroadcastMarker, Frame.Annotations, tick.Marker) — **Reason:** separate families.

**Consequences:** FRACTAL-MARKER-SSOT-1 is unused-API debt, not duplicate live fact ownership.

---

## SCORE-WIRE-1 (Sep 2026)

**Context:** SCORE-WIRE-CONSUMER-AUDIT-1. After SOCKET-CLEAN-1, `ScoreDecision` / `ScoreFactor` / `ActionType` still sat on dashboard JSON as zeros with no producer and no frontend reader.

**Decision:** Delete the legacy score wire island (`decision/score_types.go`, telemetry helper, MarketState/tickPayload score fields). Keep DECISION-CONTRACT-1. Keep Brain3, FeatureTape, Falcon, Marker, Wozduh, history columnar, `ScoreComponents()`, volatility `LotModifier`/`SafeStopDist`, and adjacent header debris (`BrainStatus` / `AIStatus` / `FibZones` / `VolatilityRegime` / `ChartTrade.FactorsSnapshot`). Do not invent TradeIntent or ExecutionPolicy.

**Rejected:**
- Keep `longScore: 0` / `factors: {}` for compatibility — **Reason:** INTERNAL_ONLY_SAFE; zeros are not a contract.
- Rename `DirectionalIntent` → TradeIntent — **Reason:** research opinion ≠ order.
- Delete BrainStatus / FibZones / VolatilityRegime in this slice — **Reason:** adjacent debris; separate audits.

**Consequences:** Live DAG is `exchange → market → server/web`. Research is `forecast → decision → decisionresearch`. GET `/api/state` and WS ticks no longer emit score keys.

---

## SOCKET-CLEAN-1 (Sep 2026)

**Context:** SOCKET-CONSUMER-AUDIT-1. `execution/` had no importer. `ScoreEngine` was an empty struct. `ApplyDecision` is the real research contract. `ScoreDecision` still sits on dashboard JSON.

**Decision:** Delete `execution/` and `ScoreEngine` / `DefaultScoreEngine` / unused `ScoreDecision` methods. Keep `ApplyDecision`. Keep `ScoreDecision`/`ScoreFactor` until SCORE-WIRE-1. Keep `strategy/doc.go`. Do not rename `DirectionalIntent` → `TradeIntent`. Do not add ExecutionPolicy.

**Rejected:**
- Delete whole `decision/` — **Reason:** DECISION-CONTRACT-1 has research consumers.
- Delete ScoreDecision in this slice — **Reason:** wire/schema chapter.
- Replace execution with a placeholder interface — **Reason:** speculative socket.

**Consequences:** Import DAG is `exchange → market → decision`. Law: Decision contract ≠ Score engine ≠ Strategy Book ≠ ExecutionPolicy.

---

## QDRANT-REMOVE-1 (Sep 2026)

**Context:** `vector_db/` was a Falcon/Jurik 6-float Qdrant wrapper with no production, research, Brain3, FeatureTape, server, or startup consumer (`QDRANT-CONSUMER-AUDIT-1`). ADR-004 had kept it as a thin socket without an owner.

**Decision:** Delete `vector_db/` and `github.com/qdrant/go-client`. Do not replace with an analogue-memory socket. Park **ANALOGUE-MEMORY-RESEARCH-1** as an unproven research question (microscope first; derived neighbour facts into Brain3 only if causal OOF lift; choose retrieval infra only if scale requires it). Execution never queries similarity. Analogue memory is retrieval, not a second brain.

**Rejected:**
- Keep the package because vector search might be useful later — **Reason:** no consumer; Jeweler sockets-not-power-plants.
- Extract VectorizeCandles / ReportSnapshot — **Reason:** NOTHING_TO_EXTRACT; Falcon packing is obsolete.
- Place Qdrant as a veto immediately before orders — **Reason:** second decision engine; Strategy Book owns intent.
- Wire neighbour features into Brain3 now — **Reason:** unproven; look-ahead risk if the index is not as-of honest.

**Consequences:** One current learner (Brain3). Additional future learners, if any, are a separate architecture chapter — they are not this deleted Qdrant package. Git preserves the old implementation.

---

## INDEX-FOREST-1 (Sep 2026)

**Context:** Workspace ~2 GiB excl `.git`; ~6–8 MiB maintainable source. Large families were already gitignored but `.cursorignore` excluded only `.cursor/mcp.json`. Gitignored ≠ Cursor-ignored.

**Decision:** Hide exact venv, numeric-artifact, and runtime DB paths from agent indexing. Keep source, small reports, specs, `requirements.txt`, and `research/modelfit/testdata` visible. Do not ignore `research/` as a whole. Do not delete bytes.

**Rejected:** Broad `research/**` or `*.db` — **Reason:** hides Python/reports or future fixtures. Deleting venvs/tapes/OOF/`history.db` — **Reason:** existence ≠ index. Copying `research/brain3/*.txt` gitignore into `.cursorignore` — **Reason:** already too broad.

**Consequences:** `INDEX_FOREST_GREEN` `1b03f00`. Physical scratch and Brain3 gitignore breadth remain later chapters. `ARTIFACT-INDEX-AUDIT-1.txt` may stay untracked until a Git-policy decision. Qdrant consumer audit and removal followed as their own chapters.

---

## PRE-STRATEGY-CLEAN-1 slice 1 (Sep 2026)

**Context:** Falcon-era dashboard "Backtest" was historical chart + indicator snapshot packing (`BacktestEngine` / `RunStreamingReplay` / Falcon `Evaluate`), not a policy simulator. Brain3 answers a different question (learner science). Trade/PnL fields were empty sockets after Phase F.

**Decision:** Amputate the Backtest tab, Stats tab (backtest PnL theater), `/api/backtest/*`, and Falcon replay packing. Live chart + `/api/history` + `ReplayClosedBars` remain machine #1 (truth/fact replay). Policy simulator is not built until Strategy Book + ExecutionPolicy exist.

**Rejected:** Renovating `market/backtest.go` into the future simulator — **Reason:** second indicator universe. Keeping the tab as "history replay" under a Backtest label — **Reason:** conceptual debt. Extracting PnL kernels — **Reason:** empty after Phase F.

**Consequences:** Dashboard is Live-only. Falcon still allocated for Live mode / HTF (`FALCON-RETIREMENT-1`, later). `ApplyBacktestRSXConfig` kept as Frame RSX pin for research/`DumpFeatureTape` (name debt; do not rename until Falcon is unmixed). `#29` closed. SLICE-1-FINISH deleted orphan `/api/history/chunk` + `server.ChartPoint` (not `market.ChartPoint`) and dead FE Backtest CSS/LS/shims. `/api/stats` left for a later consumer audit. Chapter **GREEN / FROZEN** after SLICE-1-FINISH.

---

## TIMELINE-RECOVERY-STATE-1 (Sep 2026)

**Context:** NATIVE-GAP-RECONNECT-AUDIT-1: reported 3m/5m holes were present in SQLite/API/REST at audit time. Proven bug: FE waited for a `timeline_publishable` **edge** while Master already held publishable **state**. Browser reconnect entered HEALING; dense `gapDetected` did the same on an open socket. Watchdog showed `Reconnect stalled — Retry`.

**Decision:** Local distrust (`snapshotRequired`) starts recovery. Dashboard **reads** `IsTimelinePublishable()` as `timeline_state` (welcome once + `timeline_state_request`). Master false → HEALING; Master true + distrust → authoritative `loadDashboard`/`replaceMonolith` then LIVE. Browser reconnect is not timeline HEALING. TF subscribe does not echo state. Events never substitute for current state. Recovery is complete only after snapshot commit (`[FEGapRecovered]`). Master native heal stays closed.

**Rejected:** State-on-every-subscribe — **Reason:** TF change is not recovery (Y-scale observation trap). JS REST/gap fill — **Reason:** wrong owner. Reopen Master heal — **Reason:** no T0 proof of missing backend PK. New FE FSM states — **Reason:** `snapshotRequired` is a bit, not a third state.

**Consequences:** Live-certified 2026-09-16 16:26 +08 (Binance disconnect → Master reconcile → FE snapshot replace, `deltaSec: 0`, no stalled badge). Frozen. Do not reopen reconnect/timeline-recovery/native-gap repair except a real regression. Next research: WOZDUH-TRUTH-1. Artifact `research/history/TIMELINE-RECOVERY-STATE-1.txt`.

---

## SCALE-GESTURE-OWNERSHIP-1 (Sep 2026)

**Context:** First Y-axis stretch snapped on mouseup; Auto icon stayed lit during the drag; second stretch stuck. `paintCandles → applyAll()` was a competing writer and was removed, but the snap survived.

**Decision:** Command vs observation. Buttons / register / dblclick reset: prefs → `applyBinding` → LWC. Native axis drag/wheel: LWC → `syncPanePrefsFromChart` (prefs + UI only). Never echo `autoScale` back into LWC. Same law for price, RSX, Wozduh. Data paint must not write Y-scale mode.

**Rejected:** Drag-flag / pause `setData` — **Reason:** timing patch. Force Manual on mousedown/first-move — **Reason:** LWC already `autoScale=false` by mouseup; click-axis must not drop Auto. `manualRange` persistence — **Reason:** different product. Revert `applyAll` removal — **Reason:** paint still must not own scale.

**Consequences:** First-drag snap was `setPanePrefs` → `applyBinding` on first mouseup. Chapter frozen. Do not reopen ScaleController except a real regression.

---

**Context:** Step 1 showed two coherent Binance tapes on 16/20 futures 15m bars, plus 2 REST-only and 2 Vision-only (broken REST 15m parents). Live producer is REST `v`.

**Decision:** Canonical futures BaseVolume v1 = REST family, not REST-parent-always. Valid REST parent (v == complete REST 1m sum) owns. Invalid REST parent + 15 identity-valid REST 1m children → child sum owns. Vision is provenance. TradingView is not market ledger. Freeze `volume-truth:futures-base-v1` with content digests of BTCUSDT 15m/1h/4h. Future vendor revisions mint v2.

**Rejected:** Full parent OHLC vs 1m envelope on broken parents — **Reason:** those parents also have broken High/Low/Close; that gate quarantines the reconstruction the policy exists to allow. Interval identity: additive parent Close/High/Low; broken parent Open. Vision because internally consistent — **Reason:** different source family than live. TradingView as SSOT — **Reason:** product parity belongs in WOZDUH-TRUTH-1.

**Consequences:** VOLUME_SSOT_GREEN_V1. 20 assigned. 1m/3m/spot still quarantined. WOZDUH-TRUTH-1 may consume v1. Artifact `research/volume/VOLUME-SOURCE-ARBITRATION-1.txt`.

---

## VOLUME-SOURCE-ARBITRATION-1 step 1 (Sep 2026)

**Context:** Recovery restored known V/authority mismatches. Wozduh 15m was blocked on REST vs Vision. ClassCounts “27” mixed 7 spot; futures N=20.

**Decision (this step only):** Reconstruct those 20 bars from REST 1m and Vision 1m children. Do not pick SSOT, do not fetch TradingView, do not repair, do not start Wozduh.

**Rejected:** IIR gap around the 20 bars — **Reason:** small enough to investigate. REST-wins because live uses REST — **Reason:** premature before child reconstruction. Extending RECOVERY-1 — **Reason:** surgical chapter.

**Consequences:** 16/20 BOTH_INTERNALLY_CONSISTENT (two Binance histories). 2 REST-only, 2 Vision-only. Policy/TV is the next step. Artifact `research/volume/VOLUME-SOURCE-ARBITRATION-1.txt`.

---

## VOLUME-TRUTH-RECOVERY-1 (Sep 2026)

**Context:** VOLUME-INGEST-1 froze BaseVolume vs MicroTradeBaseVolume vs reserved V, found the WS `encoding/json` v/V trap, and blocked on unnamed MATCH_NONE. Recovery must restore known truth without guessing and without a merge-policy framework.

**Decision:** Canonical value over courtroom reconstruction. LIVE_V_COLLISION → final REST v. Deep rows → REST v and Vision v must agree and Open/Close identity must match, else SOURCE_CONFLICT. Closed native Volume ASSIGNS (Ingress equal-authority incoming; SQLite `excluded.volume`; `AssignCanonicalVolume` for exact PK). Forming 1s still sums Qty. No VolumeStatus column. No bot start/stop without the user.

**Rejected:** Repair 1663.097 from REST while Vision equals stored — **Reason:** SOURCE_CONFLICT. MAX as final converter — **Reason:** cannot lower. Generic authority framework / schema flags — **Reason:** no consumer. Mutate while producer unverified or bot holds the DB — **Reason:** operational law.

**Consequences:** Manifest ready; ledger unchanged. Verdict **VOLUME_TRUTH_BLOCKED_SOURCE_CONFLICT**. Wozduh 15m waits on 27 dual-source rows plus live recert. Artifact `research/volume/VOLUME-TRUTH-RECOVERY-1.txt`.

---

## VOLUME-INGEST-1 (Sep 2026)

**Context:** Stage 1 RSX audit once showed a 15m bar whose stored volume matched Binance taker-buy `V`. 1s builders were also suspected of storing `V`. Census was required before any ledger rewrite.

**Decision:** Freeze `Kline.Volume` as BaseVolume (Binance `v` / REST index 5 / Vision col 5) on native candles, and MicroTradeBaseVolume (sum of all aggTrade Qty) on 1s. Parse futures WS klines with a case-sensitive JSON map so `"v"` cannot bind `"V"`. Census the archive against REST `v/V/q/Q` before mutation. Repair only CASE B (contiguous TAKER_BUY_BASE with authoritative `v`). MATCH_NONE / quote / unexplained scale = HARD STOP, no MAX conversion.

**Rejected:** Treat 2026-09-06 as a poison start date — **Reason:** recheck stored=`v`. Repair MATCH_NONE by guessing or MAX — **Reason:** destroys forensics; MAX is not a type converter. Persist `V`/`q`/`Q` or order-flow features this chapter — **Reason:** no consumer. Use Vision zip instead of REST pages of 1000 — **Reason:** same `v` field. Classify 1s vs native 15m `v` as corruption — **Reason:** different contract.

**Consequences:** Verdict **VOLUME_TRUTH_BLOCKED_UNKNOWN_CORRUPTION**. Fixtures and WS parse shipped. `history.db` unchanged. Wozduh may not bind BaseVolume until GREEN. Artifact `research/volume/VOLUME-INGEST-1.txt`.

---

## BRAIN3-FOUNDATION-1 (Sep 2026)

**Context:** Brain V1/V2 are frozen prototypes. A MetaLabel CatBoost on SETUP-DATASET-1 must not become a Frankenstein (`setupMode`, UP=TP, width=64). Research must not re-certify CatBoost vendor internals before the hypothesis flies.

**Decision:** New `brain3` package (no V2 orchestration imports). Numerical portable CatBoost moved to `ml` (one implementation; V2 wraps it). Foundation loads SETUP-DATASET-1 + SETUP-VALIDATION-1, resolves four outer folds by exact compiled `At`, refuses holdout. Width invariant is `FeatureIndex < inputWidth`. Feature-65 fixture required. No fitter, no inner tail spec, no OOF artifacts.

**Rejected:** Transform CatBoostSpec1 in place — **Reason:** compatibility mode. Copy portable math — **Reason:** two walkers. Python fitter / inner 365d in this chapter — **Reason:** no consumer / that is MetaLabelSpec. Hash `get_all_params()` into Brain 3 — **Reason:** Brain 2 ceremony.

**Consequences:** HARD STOP. `BRAIN3-METALABEL-1` owns the first hypothesis. V2 runtime stays until a later delete chapter.

---

## BRAIN3-METALABEL-1 (Sep 2026)

**Context:** FOUNDATION-1 is frozen. The first scientific question is whether the 66 certified facts carry information about TP/STOP/TIMEOUT beyond outer-train class frequencies.

**Decision:** Bind `MetaLabelCatBoostSpec1` as hypothesis identity (depth 6, lr 0.03, L2 3, max 1000, inner span 35040, min inner 1000, H=72, smallest-N at min inner logloss, cap = HARD STOP). Harvest one `SplitCausalTail` into `ml`; V2 wraps. Outer membership is compiled validation At, never `At < val start`. Python fitter is numeric only. Official scores are portable Go logits. One 4-fold archive run. Causal prior is per-fold outer-train frequencies.

**Rejected:** Patch Brain 3 if Spec1 cannot compile — **Reason:** that would be Spec2. Shrink inner span / minTrain — **Reason:** hidden fallback. Hash `get_all_params()` into spec digest — **Reason:** vendor witness ≠ science. Quality/coverage curves, 2026, final model, SHAP, CatBoost grid — **Reason:** later chapters / other hypotheses. Second bit-identical archive run — **Reason:** Brain 2 overpaid before value was shown.

**Consequences:** GREEN. OOF content digest `72bb757ec8802e18f67c4bfaa24b89344766de7e4f9f80f2cfd6084b9b918d59`. HARD STOP. Next is SETUP-QUALITY-CURVE-1 read-only. Weak OOF would not reopen stop/H/+2R/wall.

---

## SETUP-QUALITY-CURVE-1 (Sep 2026)

**Context:** METALABEL-1 beat a causal prior on 3-class logloss. That does not prove P(TP_FIRST) orders tickets toward +2R and away from STOP.

**Decision:** Read-only analysis of the frozen OOF digest. Score = stable softmax P(TP_FIRST). Rank inside each fold (score desc, At asc). Coverage = ceil(c×N), 100% = N. Per-fold census is the claim; pooled concatenates selected rows. Report TIMEOUT in the main table. Global raw-P sort omitted. Descriptive verdict, including TIMEOUT_FILTER_RANKING when TP rises because TIMEOUT is filtered and STOP does not fall.

**Rejected:** Score shopping / calibration / PnL / coverage search / 2026 — **Reason:** this chapter only maps ranking. Force one of GPT’s four labels — **Reason:** they assumed STOP would fall with TP; that did not happen.

**Consequences:** HARD STOP. Result digest `beb5d25e1a83baa65fac2ab57ea793f11a2dd023ff231a6a8b1025358e45290d`. Verdict TIMEOUT_FILTER_RANKING. Do not reopen stop/H/+2R/wall. Do not treat this as a strategy scorer. Do not start CandidateSpec / second ignition on the assumption of BROAD_STABLE_RANKING.

---

## SETUP-PROBABILITY-DECOMPOSITION-1 (Sep 2026)

**Context:** P(TP) mixed resolution vs winner. Need to know if q already lives in the frozen logits.

**Decision:** Read-only factorization a=1−P(TIMEOUT), q=P(TP)/a. Fold-local coverage for a (all rows) and q (resolved-only primary). Binary logloss of q vs outer-train TP/(TP+STOP) prior on resolved val. Spearman ρ(a,q). No scalar collapse.

**Rejected:** Score shopping / binary CatBoost / TV-div ignition / opening 2026 — **Reason:** this chapter diagnoses the existing simplex. Treat tiny resolved-TP ticks as BROAD_Q — **Reason:** pooled q logloss loses to the causal resolved prior.

**Consequences:** a = STRONG_RESOLUTION_RANKING. q = FLAT_Q. Result digest `9c068648164d78e4b9fdbb26dbf84c469e0dadc7bde2ec7e4971880a7fd46c04`. Next was TP-STOP-INFORMATION-FORK-1 (audit + locked binary probe). HARD STOP.

---

## TP-STOP-INFORMATION-FORK-1 (Sep 2026)

**Context:** Flat 3-class q does not prove the 66 facts are empty on TP-vs-STOP. Need to separate an objective/readout gap from a practical fact gap.

**Decision:** Freeze `TPStopBinaryProbeSpec1` first (resolved-only, Logloss, Spec1 knobs, min 1000 resolved inner train). Preflight all four causal tails. Then a signed rank-biserial audit that cannot mutate the spec. Then one binary OOF vs outer-train resolved prior. Portable CatBoost gained binary margin+sigmoid as the first 2-class consumer.

**Rejected:** Audit-driven feature subsets / CatBoost grid / shrinking minTrain / 2026 / a*q / second ignition — **Reason:** would mix questions. Call OBJECTIVE_GAP from univariate same-sign counts — **Reason:** the probe owns the proof.

**Consequences:** Spec digest `888c103bfcaaa87897ba6274f52e2751f4e8264f091bf4d56f2aaf3e9882661f`. Binary OOF digest `e2a61f574c3b409100b6b20153b71ada2125e4d660827d9a9b654225f53b6a11`. Verdict **FACT_GAP_SUPPORTED**. Next is TP-STOP-FACT-GAP-1 (target-side structural room). HARD STOP.

---

## SETUP-DATASET-1 (Sep 2026)

**Context:** Model-eligible LONG 50-cross rows need FeatureSpec2 context plus two setup-local facts, without a second S0/stop engine and without opening 2026.

**Decision:** Dataset is an **exact join**. Copy STOP-2 `ROverATR15` and `AnchorAgeBars`. Exact FeatureTape2 `At` (sparse event lookup, not Brain-V2 tape/label lockstep). Bind frozen SETUP-VALIDATION-1 / DataSplitPolicy digests; `MaxCandidateAt < wall` is a hard assertion. Width 66. Outcome-blind DEV p10/p50/p90 for the two setup facts only. Integrity: owned `AnchorAgeBars` must equal `barAge(PivotAnchorAt, At, 15m)`.

**Rejected:** Recompute S0/stop/ATR in the dataset layer — **Reason:** second geometry owner. FeatureSpec3 — **Reason:** the 64 stay Spec2. Nearest/stale tape row — **Reason:** look-ahead / causality leak. Class-conditional setup-fact curves — **Reason:** informal feature selection. CandidateSpec / event union — **Reason:** one ignition. CatBoost this chapter — **Reason:** certify the matrix first.

**Consequences:** HARD STOP. Changing the global holdout default cannot mutate this artifact (wall+digests are embedded). Next chapter after review: METALABEL-CATBOOST-1 on these 66 columns, OOF 2022–2025 only.

---

## SETUP-VALIDATION-1 (Sep 2026)

**Context:** 50-cross is the first laboratory ignition. 2026 must stay a protected **model/strategy holdout** so the later book can be tested on history, not only live. The wall must be one adjustable policy, not a hardcoded forever year and not a 2027 sentinel.

**Decision:** `DataSplitPolicy` (`DefaultResearchHoldoutStartAt` = 2026-01-01 00:00 UTC, 15m grid). Same `CompileValidationPlan` seam. Span = 35040 bars (365d). **4 OOF folds (~2022–2025).** MinTrainRows = 1000 events. Holdout rows exist in the label file but OOF reports no holdout TP rates. Brain V2 `ResearchHoldoutStartAt()` aliases this constant.

**Rejected:** 2026 as OOF — **Reason:** would spend the only historical exam for the combined strategy. 2027 empty wall — **Reason:** not a real year in the archive. Per-signal research factories — **Reason:** shared risk/outcome; only ignition changes later. Candidate-union CatBoost this chapter — **Reason:** one consumer (50-cross) first.

**Consequences:** Frozen. Changing `DefaultResearchHoldoutStartAt` mints a **new** split/plan digest; old artifacts keep their embedded wall. SETUP-DATASET-1 next (DEV only). Holdout opens once for a frozen book.

---

## SETUP-TARGET-1 (Sep 2026)

**Context:** MOVE-POTENTIAL-1 showed +2R as the selective mature move (~27% LEVEL_FIRST LONG); +1R is the early push; +3R is tail. Unfiltered population is a hard meta-label question, not an obvious signal.

**Decision:** First durable setup identity is **LONG only**, success = **+2R before structural stop**, H=72, frozen STOP-2 geometry. SETUP-LABELSET-1 maps STOP-2 assignments (no second barrier walker) and MUST integer-match MOVE-POTENTIAL LONG +2R. FeatureSpec2 later; CatBoost later.

**Rejected:** +1R first — **Reason:** initial push, not “good setup.” +3R first — **Reason:** thinner positives. SHORT in v1 — **Reason:** visual review was LONG. New TargetSpec ATR family — **Reason:** barriers are explicit stop/+2R, not ±k ATR. FeatureSpec3 / CatBoost in this chapter — **Reason:** labels must MATCH first. Drop overlapping H=72 events — **Reason:** would smuggle execution concurrency into signal research.

**Consequences:** HARD STOP after MATCH + year table. SETUP-VALIDATION-1 uses market-time embargo, not MinTrainRows=35040.

---

## MOVE-POTENTIAL-1 (Sep 2026)

**Context:** STOP-2 is the working structural law. Need the natural R-space move of 50-cross before invalidation, without choosing a MetaLabel.

**Decision:** Report only: two MFE clocks, per-level LEVEL_FIRST / STOP_FIRST / TIMEOUT_NEITHER, time-to-MFE CDFs, optional P(2R|1R) / P(3R|2R). MFE_before_stop follows EvaluateBarriers stop time and 1m until stop-first. LONG/SHORT separate. No EV.

**Rejected:** Immediate +2R freeze — **Reason:** the ladder must earn the success definition. Strategy EV — **Reason:** no fees/timeout exit/partials. H change — **Reason:** this chapter is evidence, not a resize.

**Consequences:** HARD STOP after the report. SETUP-TARGET-1 only after review.

---

## STRUCTURAL-STOP-2 S0 (Sep 2026)

**Context:** STOP-1 RSX fractal was the wrong stop owner. Significance audit: trader chooses latest causal price k=2 (S0) almost everywhere; S1 only on rare washouts (25/26).

**Decision:** Invalidation wick = **latest causal OHLC Williams k=2** with `ConfirmedAt ≤` 50-cross. Execution stop = wick ± **0.15 × ATR14 15m at entry** (LONG subtract, SHORT add). RSX owns timing only. S1/prominence walk is deferred until statistics force a revisit.

**Rejected:** Always S1 / min-R-from-entry walk-back — **Reason:** distance-from-entry is not significance; rare misses accepted. Last opposite 50-cross episode — **Reason:** often too short. Prominence τ scan — **Reason:** optimization. Buffer 0.10 / 0.20 / 0.25 scan — **Reason:** visual pick of 0.15 on the same 30 charts, not hit-rate.

**Consequences:** Overlay `snapshot_s0.json`. SETUP-TARGET-1 / CatBoost still later. Next descriptive study is move potential in R-space.

---

## STRUCTURAL-STOP-1 (Sep 2026)

**Context:** Need a causal invalidation for 50-cross that matches visual structure, with H=72 kept.

**Decision:** Last confirmed `rsx_fractal_pivot` matching side; stop from AnchorAt OHLC Low/High. Research Jurik + default radius 2, not live settings. Overlay projects assignment JSON. Missing/inverted structure are statuses, not ATR fallbacks.

**Rejected:** `fact.AnchorPrice` as stop — **Reason:** that field is RSX-source (hlc3), not the wick. Age cap 65 — **Reason:** not in the trader rule. Live chart fractals as overlay source — **Reason:** radius/settings can differ from research.

**Consequences:** Human review decides if v0 is “the stop I mean.” No SETUP-TARGET-1 yet.

---

## CANDIDATE-GEOMETRY-1 (Sep 2026)

**Context:** Need event-conditional path description without minting a ticket identity.

**Decision:** Export `EvaluateBarriers` (existing firstPassage + 1m finer) as the second consumer of explicit prices. 1h risk unit is last-closed native ATR14 hold-last; skip if that bar's ATR is unusable. Zone-exit from adjacent Ready Tape2 RSX. Ignition = `present==1 && age==0`.

**Rejected:** Four exploratory TargetSpecs — **Reason:** TargetSpec ATR is primary 15m series; 1h ATR would be a lie. Second High/Low scanner — **Reason:** would desync LabelSet later. Auto `argmax(EV)` / class-balance accept — **Reason:** disguised optimizer.

**Consequences:** Geometry does not certify a target. SETUP-TARGET-1 is a later human freeze.

---

## SIGNAL-DIAGNOSTICS-C readout (Sep 2026)

**Context:** Need OOF ranking autopsy without claiming 2R quality or re-running DecisionResearch.

**Decision:** Rank by raw `D`. Publish `q` only as β=1 softmax (same order as `D`). Stability uses CatBoost OOF output folds, percentiles inside each fold. `du/dr` autopsy reuses Decision-Research-C fold-local projection. Fact baselines predeclared (RSX value/delta, TV present, 50-cross present) — binaries as present=1, not fake 1% tails.

**Rejected:** Causal-β `q` on a global D-tail — **Reason:** fold-local β would make `q` a different ranking than `D`. SHAP/UI — **Reason:** mixed/inverted bull tail is not worth explaining yet.

**Consequences:** MIXED is not eligibility. Meta-label events remain allowed even if every-bar D ranking is weak.

---

## DECISION-RESEARCH-C identity (Sep 2026)

**Context:** V1 `decision-validation-plan-v1` hashes `source.evidence_content_digest`. V1 `decision-research-v1` hashes `source.oof_forecast_evidence_content_digest`. This chapter has no global ForecastEvidence-C. V1 RankSpec `reference_population=all_rows_of_source_oof_logits_v1` would lie if fold-local train is the sample. V1 `ResearchDecisionValidationPlan` copies TargetH from H=24. `decisionresearch.Run` assumes one evidence array for all folds; nested trains overlap so one row cannot carry one β.

**Decision:** New formats `decision-validation-plan-c` (DV2C) and `decision-research-c` (DR2C). `ResearchDecisionValidationPlanC` + `CompileResearchDecisionValidationC` (H=72, span 8640). `BindResearchTarget` looks up the two frozen TargetSpec digests (not a model registry). Rank math reused; C-local RankSpec population `decision_fold_train_raw_logits`. Selector Go package unchanged; Python calls it once per fold. CalibrationSpec pin reused. Projection logic string `forecast-recipe:composition-v1` names the existing `project_forecast` laws, not a recipe file and not logistic ModelSpec.

**Rejected:**
- Write a fake global evidence JSONL to feed V1 generate_decision_research — **Reason:** semantic lie.
- Mutate `pinned_rank_spec()` population in place — **Reason:** would rewrite V1 identity.
- ProjectionEngine / Brain interface / generic provider — **Reason:** three functions + one extra plan binding.
- One `Run()` over a globally projected table — **Reason:** overlapping trains, conflicting β.

**Consequences:** NOT_ELIGIBLE is frozen. Do not rescue with a new β family, rank law, grid, or target. Do not start FINALIZATION-C.

---

## RESEARCH-SCALE-1 (Sep 2026)

**Context:** Full CatBoost on OOF-MATRIX-C is expensive (~one thermal-heavy qualification run). Repeating double full-history training for every indicator/parameter idea is not a research loop. GPT/Grok refinement: shorten the **research candidate population**, not blindly cut source history (IIR/state would cold-start). A real second consumer appears only when Brain V2 starts a hypothesis sweep (FeatureSpec3 / CatBoostSpec2 / new coin).

**Decision (law now; implementation when RESEARCH-WINDOW-1 triggers):**

1. **Scout ≠ qualification.** Scout may be PROMISING / NOT_PROMISING. Scout can never be ELIGIBLE_FOR_FINALIZATION.
2. **`ResearchWindow = (CandidateStartAt, CandidateEndAtExclusive)`.** It selects which rows enter validation/model/decision research. It does **not** reset FeatureSpec2 `IIRFromSourceStart`. Source/context start ≠ candidate start.
3. **Resolved timestamps are identity.** Phrases (“last 2 years”, “5-minute scout”) are not. Budget/quality-tier are planner inputs; the run binds explicit geometry (window, folds, spans, MaxIterations), never the budget string.
4. **Reuse certified X/y** when FeatureSpec+Target are unchanged: window the parent matrix rows + **new** ValidationPlan. No tape/label replay. New FeatureSpec: replay causal runtime from source start, **emit** only inside the window (plus Target H tail for labels).
5. **Run tiers:** smoke = fixtures; scout = 1 short-window run; full qualification = 1 full development run; **second identical full run only if ELIGIBLE** (determinism before freeze/finalization); MATCH = 0. Failed qualification does not pay Run B.
6. **Future ResearchPlanner** (RESEARCH-AUTOMATION-1) may use history length, TF, genesis/gaps, FeatureSpec demand, Target H, min rows, compute budget. It must **not** choose windows from outcomes or in-sample performance.
7. **Contiguous market-clock windows only.** No every-Nth-bar / random subsample. Spans/gaps/inner tail stay market-clock; MinTrainRows stays observation count.
8. **Holdout is spendable once.** After it is opened and a hypothesis changes because of it, that holdout is spent.
9. Scout policy (shorter window, fewer folds, smaller spans/MinTrain/MaxIterations) is an explicit **other** ModelSpec/ValidationPlan, not CatBoostSpec1 in disguise.
10. Do not refactor OOF-MATRIX-C for this. A scoped matrix with different rows/plan is a new honest ContentDigest.

**Rejected:**
- PreviewMode / FastMode that keeps frozen digests — **Reason:** identity lie.
- Slice source and restart IIR at scout start — **Reason:** changes FeatureSpec2 values.
- Always double-train full history — **Reason:** certification tool, not workflow.
- Random/strided row sampling — **Reason:** destroys causal time.
- Outcome-aware auto-split — **Reason:** splitter becomes an optimizer.
- ResearchPlanner / ExperimentHashUniverse now — **Reason:** next chapter is DECISION-RESEARCH-C on paid logits.
- Parallel folds to beat heat — **Reason:** worse thermals; pauses are execution, not Spec.

**Consequences:** Do not implement ResearchWindow in DECISION-RESEARCH-C. Trigger RESEARCH-WINDOW-1 before the next hypothesis sweep. CatBoostSpec1 / OOF-MATRIX-C stay frozen.

---

## CAUSAL-PROJECTION-1 (Sep 2026)

**Context:** CATBOOST-BRAIN-1 (`cecc5a3`) froze honest **model** OOF logits. V1 then fitted one global β and one global rank reference on all OOF rows, materialized `oof-forecast-evidence-v1`, and ran DecisionValidation folds on that table. ARCHITECTURE for OOF-FORECAST-EVIDENCE-1 recorded the honesty gap: model logits are OOF; projection is not OOF relative to decision val (val labels enter β; val/future D enter the rank sample). V1 treated decision folds as robustness/selection only and reserved holdout as first full-system eval. Brain V2 uses `eligible_for_finalization` as a real gate. Copying global projection would make that gate leak.

**Decision:** Projection is **Gate A of DECISION-RESEARCH-C**, not a separate FORECAST-PROJECTION-C chapter (no durable artifact, no independent consumer).

Canonical source is official `catboost-oof-logits-v1` (`At`, `Outcome`, `RawLogits[3]`). Native CatBoost door yields arrays for existing math. Never `read_oof_logits` / OL1C. Never `if catboost` inside `fit_temperature` / rank / `project_forecast`.

**Order:** compile **DecisionValidationPlan-C first** from logits `At[]` + existing decision-validation owner + TargetH=72 + declared decision span (V1 used 8640; do not silently switch to CatBoost’s 17568). Then, inside those frozen ranges, fold-local projection.

**Fit vs project (must not break selector ownership):**

V1 `decisionresearch` law is `train_select_one; validation_evaluate_selected_only` (`selectTrain` scores the 9×9 grid on **train**; `evaluateSelected` applies the winner on **val**). Therefore:

```
β, rankRef = fit_temperature / build_rank_reference on decision TRAIN only
trainEvidence = project_forecast(z_train, β, rankRef)
valEvidence   = project_forecast(z_val,   β, rankRef)
```

Then unchanged DecisionContract + 9×9: select on trainEvidence, evaluate on valEvidence. Do not choose the grid on val. Rank: `D = z_UP − z_DOWN`; val queries train-only reference.

No durable per-fold calibration/rank/evidence files. β may be reported inside the DecisionResearch result. Identity binds logits digest + plan digest + CalibrationSpec + RankSpec + projection logic version + DecisionContract + selector logic. No extra hash forest.

Do **not** publish global Calibration/Rank/Recipe/Evidence until ELIGIBLE (finalization consumer).

Reuse existing functions. No ProjectionEngine, RawModelEvidence, or Go softmax port in this chapter.

CatBoost **model** folds stay frozen; decision-train may pool OOF logits from several fold models. Class coverage `{0,1,2}` required on each decision-train slice.

**Rejected:**
- Separate FORECAST-PROJECTION-C with no durable product — **Reason:** complexity without a consumer; Gate A of DECISION-RESEARCH-C.
- Copy V1 global β/rank then “holdout will save us” — **Reason:** Brain V2 eligibility would be in-sample for projection.
- Two projection laws (global file + causal) — **Reason:** two truths.
- Project val only — **Reason:** would force 9×9 selection onto val and leak.
- Durable fold-0..3 projection artifacts — **Reason:** deterministically reproducible from parents; identity follows durable ownership.
- `ProjectionEngine` / `RawModelEvidence` / cross-fit framework — **Reason:** three existing functions; V1 logistic is not a second live family.
- Probability-difference rank — **Reason:** new hypothesis.
- Reopen V1 evidence/research artifacts — **Reason:** KEEP ≠ SUPPORT.

**Consequences:** Next implementation chapter is **DECISION-RESEARCH-C** on frozen CatBoost OOF logits (`cecc5a3`, 70264 rows). GREEN is ELIGIBLE or NOT_ELIGIBLE. Scout windows / short history are **RESEARCH-SCALE-1**, implemented only before the next hypothesis sweep — not inside this chapter. FINALIZATION only after ELIGIBLE.

---

## MODEL-IDENTITY-LAYERS-1 (Sep 2026)

**Context:** CATBOOST-BRAIN-1 (`cecc5a3`) is GREEN. Gate A pinned CatBoost 1.2.7 `get_all_params()` internals (`bayesian_matrix_reg`, `force_unit_auto_pair_weights`, `thread_count` constructor vs resolved None, float32 learning rate) into `CatBoostSpec1` because the chapter rule was “every model-affecting parameter is Spec identity.” The frozen result is deterministic. The struct mixed three different facts.

**Decision:** Do **not** reopen `cecc5a3` or change CatBoostSpec1 field layout / digest. Keep comments on the frozen struct as the layer map. Before a **second** model family, a second trainer environment, or a UI model editor, split conceptually:

- **ModelSpec** — intentional statistical hypothesis (loss, classes, depth, lr, L2, grow/bootstrap, inner-tail law).
- **ExecutionProfile** — deterministic trainer conditions that can change trees (thread_count, pinned CatBoost version, seed, CPU).
- **RunWitness** — `get_all_params()`, OS, Python/NumPy, resolved internals. Verify when they can alter canonical artifacts; do not automatically promote them to ModelSpec.

Canonical result identity binds matrix + ModelSpec + ExecutionProfile + resolved causal FitPlan. Certification (double full train) is for a new ModelSpec/environment. Everyday MATCH of an already-certified tuple is one run.

**Rejected:**
- Refactor CatBoostSpec1 into three types now — **Reason:** would change ContentDigest and void MATCH of frozen OOF logits; no production bug.
- Generic Brain / ModelPlugin bus now — **Reason:** still one model family; MODEL-SOCKET-1 trigger is the second consumer.
- Treat portable-catboost-v1 as a universal CatBoost runtime — **Reason:** recertify the converter on a new CatBoost major; do not magically support 2.x.

**Consequences:** Do not split CatBoostSpec1 in DECISION-RESEARCH-C. LightGBM or CatBoostSpec2 is the first legitimate consumer of the three-layer identity. Projection causality is **CAUSAL-PROJECTION-1**. Run-count policy is **RESEARCH-SCALE-1** (double CatBoost is certification after ELIGIBLE, not everyday research).

---

## Brain V2 vs historical V1 (Sep 2026)

**Context:** FEATURE-SPEC-2 (`0c54848`) is a new hypothesis package (H=72, U=L=2.0, signal 14, 64 features, CatBoost later). The four-column logistic world is frozen evidence. Production should not depend on it.

**Decision:** KEEP V1 ≠ SUPPORT V1. Quarantine V1 (buildable research artifacts). Production brain path is FeatureRuntime2 / tape-v2 / Target C / CatBoost. FEATURE-TAPE-2 dump accepts only `FeatureSpec2` + three native sources. Shared primitives (Jurik, RSTV, ATR, labels compiler, validation compiler, DecisionContract) are allowed; feature orchestration is not shared. Tape-2 ships runtime + artifact in one chapter; live host later feeds the same `UpdateClosed`. Do not reopen frozen `RSTVState` for Snapshot/Restore. SourceRangeDigest hashes causally consumed prefixes only.

**Rejected:**
- Delete/refactor V1 now — **Reason:** digest/test churn, zero product benefit.
- `FeatureEngine` V1/V2 interface or `plan.Version` on the live path — **Reason:** permanently contaminates Brain V2.
- Separate FEATURE-RUNTIME-2 chapter with no tape consumer — **Reason:** power plant.
- Jump Tape-2 → CatBoost — **Reason:** Target C needs LabelSet-C and ValidationPlan-C (TargetH=72).
- Universal FeatureRuntime for every future spec — **Reason:** god-engine; version assemblies, reuse primitives.
- Homemade HTF from 15m — **Reason:** second market truth.
- Snapshot framework / RSTV surgery in Tape-2 — **Reason:** closed-bar research; frozen owner.

**Consequences:** Full sequence and Tape-2 freeze live in `docs/OPEN_DEBTS.md` BRAIN-V2 ledger. LEGACY-V1-QUARANTINE-1 only if imports still leak after the live path exists. V2 success is not an ablation vs logistic unless separately predeclared.

---

## FUTURES_PERP research source range (Sep 2026)

**Context:** First analysis:v2 FeatureTape used `LoadContinuousContractFromDB` from spot genesis. FirstAt was 2017-10-20 while MarketKey was `FUTURES_PERP` and USD-M listing is 2019-09-08 (`BinanceFuturesGenesisMs`). Those early rows are chart continuous-contract **spot** bars (`BTCUSDT_SPOT` storage), not perpetual futures.

**Decision:** Research FeatureTape for `FUTURES_PERP` starts at `BinanceFuturesGenesisMs`. Chart GetWindow stitch remains unchanged.

**Rejected:**
- Training on stitched spot→futures under a `FUTURES_PERP` MarketKey — **Reason:** SPEC SameFamily forbids mixing contract types; SourceRangeDigest cannot repair a wrong market.
- New synthetic continuous MarketKey this chapter — **Reason:** no research requirement; keep first model on listed futures only.

**Consequences:** The 2017–listing stitch tape is historical/rejected. Regenerate from listing genesis. Do not open RESEARCH-DATASET-1 on the stitch artifact.

---

**Context:** Kill-check GREEN on `8e88844`. Primary walker unchanged; finer path is post-`DUAL_HIT` only.

**Decision:** Freeze LABEL-SET-1B as `8e88844`. Do not reopen tiling, SameFamily, `FinerTimeframe` identity, `FINER_*` reasons, v2 provenance, or HitAt granularity.

**Rejected:**
- Silently upgrading 15m→1m to 1s — **Reason:** TARGET-RESOLUTION-2; different TargetDigest.

**Consequences:** Next forecast chapter is model/training when asked. TARGET-RESOLUTION-2 stays deferred.

## LABEL-SET-1B pinned microscope (Sep 2026)

**Context:** Primary OHLC can prove both barriers were touched without encoding order. 15m history is deep; durable 1s history is ~24h.

**Decision:** One explicit `FinerTimeframe` on TargetSpec. Empty field is omitted from the identity payload so exclude_ambiguous TargetDigest stays byte-identical to 1A. Resolve uses one materialized same-family stream. Historical 15m research pins 1m. Successful finer order becomes normal UP/DOWN; `HitAt` stays the primary dual-hit bar.

**Rejected:**
- Duration ranking / `primaryMs % finerMs` — **Reason:** calendar intervals (1M) are not a millisecond lattice.
- 1s fallback when 1m is pinned — **Reason:** two observational laws under one TargetDigest.
- Second primary walker / LabelerV2 — **Reason:** 1A physics must stay frozen.
- Storing finer OpenTime in HitAt — **Reason:** one field, one timeline.
- Implementing 15m→1s now — **Reason:** TARGET-RESOLUTION-2; needs overlap measurement first.

**Consequences:** Changing FinerTimeframe is a new LabelSet. Do not upgrade 15m→1m in place.

## LABEL-SET-1A freeze (Sep 2026)

**Context:** Kill-check found silent IIR bridging of prefix/inter-candidate primary gaps.

**Decision:** Freeze LABEL-SET-1A as `690d0be` + `1433626`. ATR source through last candidate must be contiguous (`data.NextBarOpen`) or generation REFUSES. Future gaps after a candidate stay per-row `PRIMARY_GAP`. `ATRSeries` input stops at last candidate. `LabelSourceRangeDigest` still covers `[init | candidates | needed H tail]`. Inclusive consumed end is `i+H` (`bars[:i+H+1]`).

**Rejected:**
- Per-row `ATR_HISTORY_GAP` — **Reason:** would persist an artifact with invalid ATR provenance.
- Requiring the H tail to be globally contiguous — **Reason:** destroys valid hits before a later hole.
- ATRSourceRangeDigest — **Reason:** TargetDigest + LabelSourceRangeDigest already pin law + init history.

**Consequences:** Do not reopen LABEL-SET-1A. Next is LABEL-SET-1B when asked.

## LABEL-SET-1A causal labels (Sep 2026)

**Context:** ATR-TRUTH-1 is frozen. Labels must answer what happened after each FeatureTape `At` without recalculating features or ATR formulas.

**Decision:** Primary-TF first-passage only. `LabelLogicVersion` = `label:first-passage-primary-v1` is distinct from `TargetSpec.Logic` / `TargetDigest`. Continuity uses existing `data.NextBarOpen`. A missing primary bar before the outcome is known is `AMBIGUOUS` / `PRIMARY_GAP`. Caller ATR prefix is the actual IIR init (no invented history, no extra IncompleteInit class). `forecast` may import `data` for bar boundaries.

**Rejected:**
- Silent skip of missing future candles — **Reason:** can hide an earlier barrier touch.
- Physical slice isolation / segment trees / ATR dst-buffer API — **Reason:** no consumer; index law is the look-ahead control.
- Merging LabelLogicVersion into TargetSpec.Logic — **Reason:** question identity vs labeling semantics.
- Implementing finer dual-hit in 1A — **Reason:** LABEL-SET-1B.

**Consequences:** Changing TargetSpec relabels without rebuilding FeatureTape. 1B adds same-family finer history only.

## ATR-TRUTH-1 freeze (Sep 2026)

**Context:** Kill-check confirmed one `apply()` transition, TargetSpec owns `indicators.ATRSpec`, omitted vs explicit canonical ATR same digest, CalculateATR gone, OPEN_DEBTS ledger complete.

**Decision:** Freeze ATR-TRUTH-1 at `84124a0`. Do not reopen ATR unless a later consumer regression. Manual UpdateClosed field commit is a future footgun, not a current bug — fix only if a new live field is added.

**Rejected:**
- Silent `*a = candidate` after GREEN — **Reason:** no correctness bug; freeze stands.
- ATRSeries dst-buffer / zero-alloc in ATR-TRUTH-1 — **Reason:** no grid-search consumer yet.

**Consequences:** LABEL-SET-1A consumes frozen ATR. Read OPEN_DEBTS LABEL-SET-1A rows as the chapter contract.

## ATR-TRUTH-1 canon (Sep 2026)

**Context:** Multiple ATR formulas existed. LabelSet must not invent a fourth.

**Decision:** Crown existing streaming `indicators.ATR` as `atr:wilder-rma-first-tr-v1`. Strict `ATRSpec`. `forecast.TargetSpec` embeds that type. Delete unused `CalculateATR`. Leave `ATRValues` and `navigatorATR`.

**Rejected:**
- SMA-of-N / TV `ta.atr` as silent v1 — **Reason:** different identity (`atr:wilder-sma-seed-v2`).
- Changing `ATRValues` nil-when-short — **Reason:** Frame fractal filter contract.
- ATRSpecDigest / runtime map — **Reason:** no second consumer.

**Consequences:** LABEL-SET-1A consumes `UpdateClosed`/`ATRSeries` only. IIR provenance is documented; live reconstruction deferred.

## FEATURE-TAPE-1B freeze (Sep 2026)

**Context:** Storage kill-check confirmed length-prefixed canonical hashes, same Frame engine via `ApplyBacktestRSXConfig`, full ContentDigest coverage including explicit Ready, and single-writer overwrite contract.

**Decision:** Freeze FEATURE-TAPE-1B at `6715718`. Do not re-audit unless tape≠Fill, digest integrity fails, or concurrent writers become a real consumer.

**Rejected:**
- File locking / renameat2 / artifact lease — **Reason:** no concurrent-writer consumer; one writer per final path is enough.

**Consequences:** LABEL-SET-1 consumes FeatureTape; it must not recompute Jurik/TV.

## FEATURE-TAPE-1B file shape (Sep 2026)

**Context:** Per-row identity would bloat the tape. PlanDigest must not be oversold as the entire future join. A source-bar hash does not detect a corrupted feature value.

**Decision:** JSONL header/rows/footer. `PlanDigest` = feature-semantics identity only. `SourceRangeDigest` = consumed primary closed-bar range (not snapshot isolation, not `MarketDataSnapshotID`). `ContentDigest` = tape integrity. `RowCount` equals source bars. Caller owns the path.

**Rejected:**
- PlanDigest as the only future join key — **Reason:** LABEL-SET-1 needs MarketKey + overlapping range + At; label horizon/dual-hit sources may differ.
- Identity on every row / sidecar manifest / SnapshotManager — **Reason:** no consumer; pairing and machinery risk.
- Ready-only tape — **Reason:** cannot distinguish NotReady from a missing bar.
- Prefix-hydrate per row — **Reason:** O(N²).
- Hex-float encoding up front — **Reason:** prove stdlib JSON round-trip first.

**Consequences:** 1B is a dumb writer, two hashes, O(N) dump. Materialize a coherent `[]Kline` (or existing stable read) before writing. Dump API takes that slice; it does not page SQLite.

## FEATURE-TAPE-1A freeze (Sep 2026)

**Context:** Kill-check confirmed DAG birth uses the same demand union, one `rsxUnionLocked` owner, and `ConfirmedAt` ordering under existing TV writers.

**Decision:** Freeze FEATURE-TAPE-1A at `b88bcd2`. Do not re-audit 1A unless a regression falsifies hydrate≡live `At`/`Ready`/`Float64bits`.

**Rejected:**
- Extra identity commit for `DivLookback` — **Reason:** already in `b88bcd2`; ceremonial marker not required.

**Consequences:** FEATURE-TAPE-1B serializes 1A vectors only. No new feature math.

## FEATURE-TAPE-1A Fill host (Sep 2026)

**Context:** Forecast must not import market; Frame must not learn FeatureIDs; demand must not be a one-shot SetRSXDemand.

**Decision:** Evaluator lives in `market` (lowest closed-bar owner). `applied = client | internal | forecast`. AnalysisRecipe gains `DivLookback` so bind uses actual `EffectiveRSXSettings`.

**Rejected:**
- `featurebridge` package — **Reason:** no consumer, extra layer.
- Frame.TVBullAgeFeature() — **Reason:** leaks ML vocabulary into Frame.
- Epsilon float compare — **Reason:** hides dual-path truth.

**Consequences:** 1B may only serialize vectors. No RequiredHistoryBars yet.

## FORECAST-SPEC-1 freeze (Sep 2026)

**Context:** Kill-check found `FeaturePlan.RequiredHistory` overclaimed completeness; unused `Digest.IsZero` / filler interfaces had no consumer.

**Decision:** Freeze SPEC as `5afabfc` + `0ed000d`. Honest name `FeatureHistoryBars`; reserve `RequiredHistoryBars` for FEATURE-TAPE-1. Delete unused APIs. Stop auditing SPEC.

**Rejected:**
- Comment-only keep of `RequiredHistory` — **Reason:** future `if retained >= plan.RequiredHistory` would look correct and be wrong.
- Keep `FeaturePlanFiller` for later injection — **Reason:** no consumer; real Fill shape comes from real data flow.

**Consequences:** FEATURE-TAPE-1 starts with `Fill` + live/replay parity, not CSV/cache/Python.

## DAG-DEMAND-1 before ScoreNodes (Aug 2026)

**Context:** Wozduh demand is frozen. Unused 5s–45s Frames still run RSX, DAG ZigZag, and fact collectors. ScoreNodes would bury that CPU debt.

**Decision:** NEXT is DAG-DEMAND-1 (per-TF analytical sleep). Keep 1s + child **closed OHLCV**. Split MICRO-IDLE-1 (forming fanout) and require a measurement. ScoreNodes after. Same demand law as Wozduh; no IndicatorManager; no fake ScoreNode consumers.

**Rejected:**
- ScoreNodes first — **Reason:** leftover CPU is forgotten once strategy work starts.
- Merge forming-child idle into DAG-DEMAND — **Reason:** sparse reducer/tip is frozen; aggregation is cheap vs Jurik.
- Stop 5s–45s OHLCV reducers — **Reason:** cheap, makes TF switch ready without reconstructing bars from 1s.

**Consequences:** Implemented. ChartOnly unused Frames: 0 RSX/TV/Fractal/DAG-ZZ Updates. ScoreNodes later OR into the same mask. MICRO-IDLE-1 closed after measure.

## DAG-DEMAND-1 implementation (Aug 2026)

**Context:** GPT locked the chapter plus one extra law: one coherent RSX history per wake, and `facts` tri-state (omitted vs `[]`).

**Decision:** Compact `RSXWorkMask` on the Frame. WS `Facts *[]string`. Snapshot clients under `clientsMu`, then Frame lock (same as Wozduh). Closed-only rebuild; paint last rebuilt Cur when the tip is already closed (do not re-Update that bar).

**Rejected:**
- `len(facts)==0` means all — **Reason:** cannot distinguish omitted from explicit none.
- Second temporary Jurik for TV/Fractal/ZZ while Core is live — **Reason:** IIR near a discrete threshold can change pivot/ZZ class.
- Re-Update last closed bar after Install — **Reason:** double IIR vs warmup-from-birth.

**Consequences:** Frozen at `0837c77`. ScoreNodes OR into the same mask. MICRO-IDLE-1 measured and closed as unnecessary.

## MICRO-IDLE-1 closed without implementation (Aug 2026)

**Context:** After DAG-DEMAND-1, unused micro TFs are 1s → child OHLCV reducers → nothing analytical.

**Decision:** Do not implement forming-child idle. Measured residual ≈ 6µs per 1s parent for five unused children.

**Rejected:**
- Implement MICRO-IDLE because the debt existed — **Reason:** remaining cost is cheap OHLCV + skipped DAG Updates, not Jurik.

**Consequences:** Reducers / sparse tip stay frozen. NEXT is ScoreNodes.

## WOZDUH-ACTIVE-1B — persistent live Wozduh demand (Aug 2026)

**Context:** 1A masked history replay. Persistent Frames still ran `WozduhMaskAll` on every tick, including unused seconds TFs.

**Decision:** Per-Frame required mask = WS `plotIDs` union (nil/empty = all) OR proven internal mask. Sleep/wake under Frame lock after releasing `clientsMu`. Wake via temp node + explicit field install. No DAG-DEMAND framework.

**Rejected:**
- Global Wozduh mask — **Reason:** demand is per Frame/TF.
- Make `/api/state` or VolCross demand — **Reason:** not proven production consumers of persistent live Wozduh.
- Rewrite `chart_cache` `finiteOrZero` (NaN→0) as part of 1B — **Reason:** that helper is on `ReplayDAGKlines` / `ReplayClosedBars` (compute-all), not the sleeping live Frame. Live `/api/state` Plots already omit NaN. Live FE hydrates Wozduh from columnar + WS. Legacy JSON oscillators are observational / backtest-adjacent, not current chart truth.
- Async wake / forming catch-up — **Reason:** correctness over latency; existing Restore+current-tick law is enough.
- Generic atom/reflection installer — **Reason:** Wozduh fields are concrete.

**Consequences:** Frozen at `1b724ef`. ChartOnly unused Frames can be mask 0 (0 stream Updates). Live unused Frames keep 4 streams/update (VolBase×2 + Wt11 + Wt22). Always-on IIR older than `dagHistoryCap` is compared with `dagShadowEpsilon`, not bit-exact. Stop Wozduh chapters here. Next when asked: ScoreNodes.

## WOZDUH-ACTIVE-1A — masked history replay, compute-all default (Aug 2026)

**Context:** WIRE-1 already filtered packing. `/api/history` still replayed every Wozduh stream over the chunk.

**Decision:** Static plot→compute bitmask. `ReplayClosedBars` stays all bits. History opts into `ReplayClosedBarsMasked`. Empty `slots` still compute-all. Inactive output slots are NaN. Live Frame unchanged.

**Rejected:**
- Change default replay callers — **Reason:** Navigator, golden, shadow, ZZ tests stay compute-all.
- Live demand/union in this chapter — **Reason:** WOZDUH-ACTIVE-1B.
- Atom interfaces — **Reason:** bit-guard existing Update().

**Consequences:** Frozen at `2cd4ca4`. Zero mask means no Wozduh work, not all. Empty history `slots` stay compute-all. Do not reopen replay masking.

---

## WOZDUH-WIRE-1 — pack only subscribed Wozduh scalars (Aug 2026)

**Context:** Paint already skipped hidden Wozduh series. Projector still packed every Wozduh scalar on history and live ticks.

**Decision:** Derive subscription from existing visibility + mandatory `woz_vol_rsi_ema5`. Filter at the wire boundary per WS client `slots`. Enable hydrates the current store window before reveal. Do not change Wozduh math.

**Rejected:**
- Second Subscribe UI — **Reason:** visibility is the chart subscription.
- Global Frame/DAG subscription — **Reason:** one client must not change another client's wire or numerical truth.
- Compute sleeping in this chapter — **Reason:** WOZDUH-ACTIVE-1.
- Filter `/api/state` Plots in the same cut — **Reason:** live path is WS `slots`; HTTP snapshot stays unfiltered (legacy).

**Consequences:** Frozen at `0c2ecce`. VISIBLE → SUBSCRIBED → REQUIRED. REQUIRED still means all current Wozduh atoms on the live Frame. Do not reopen wire/pack.

---

## RSX-VISIBILITY-1 — facts exist independently of paint (Aug 2026)

**Context:** `div_method` (tv|fractal) and `show_pivots` encoded one-detector-at-a-time. TV fact production was gated on `div_method == tv`. Five factual families already existed.

**Decision:** Delete the selector and global pivot switch. Five frontend visibility booleans filter paint by `source`. TV facts always publish. Compact `visibilityMask` in the annotation paint key. No preference migration. No backend hide flags.

**Rejected:**
- Keep ignored `div_method` / compatibility alias — **Reason:** leftover selector ownership.
- Infer family from color/label/pattern — **Reason:** `source` is identity.
- Compute sleeping / wire skip / ScoreNodes in this chapter — **Reason:** presentation only.

**Consequences:** Frozen at `749912f`. TRUTH → FACTS → FE visibility filter → paint. Next when asked: WOZDUH-ACTIVE-1 (compute). Do not reopen this chapter.

---

## RSX-SIGNAL-3 — fractal classic classes, not hidden (Aug 2026)

**Context:** Fractal RSX used chart letters L/LL/S/SS/P. LL/SS mixed Class A and Class C. Product kept the fractal detector.

**Decision:** Publish `rsx_fractal_div` with `Pattern` `class_a`/`class_b`/`class_c` and `rsx_fractal_pivot` high/low. Carry `CheckClassicDivergence` class on the hit. Facts ignore `div_method`. Paint Class B as arrow-only; A/C keep class captions.

**Rejected:**
- Map LL/SS to `hidden` — **Reason:** this family is classic A/B/C, not ZigZag hidden.
- Reconstruct class from letters later — **Reason:** letters already collapsed A vs C.
- Gate facts on `div_method == fractal` — **Reason:** same law as `rsx_zz_div`.
- Rewrite as ZigZag/TV/generic divergence — **Reason:** product kept this detector.

**Consequences:** Frozen at `c856fef` (bounded confirm-bar `FractalFactsAt`). Menu / `div_method` deletion is RSX-VISIBILITY-1.

---

## FALCON-SCORE-CLEAN-1 — delete write-only divEngine scoring (Aug 2026)

**Context:** Live ran `AnalyzeWithRSX` into `Frame.divSignal` with the annotation discarded. ChartOnly never ran it. No decision/UI/fact consumer.

**Decision:** Delete `SmartDivergenceEngine` and `divSignal`. Keep `FalconEngine` numbers. Keep Frame ZigZag for fib/geometry. Delete Frame `orangeRsi` (scoring-only). Surgical delete in `divergence_rsx.go`.

**Rejected:**
- Delete `falcon.go` — **Reason:** HTF/backtest/Live numbers.
- Delete Frame ZigZag — **Reason:** still feeds geometry/fib.
- Park saucer/V-spike helpers — **Reason:** no consumer.

**Consequences:** Next kill-check is remaining Live strategy furniture (fib/geometry/DataBus), not ScoreNodes.

---

## SLOT-CLEAN-1 — compact four dead DAG slots (Aug 2026)

**Context:** After LEGACY-SCORE-CLEAN-1, `SlotDivScore` / `SlotDivState` / `SlotMicroDivScore` / `SlotTotalScore` were unused iota holes. HistoryBus still allocated four empty stripes.

**Decision:** Delete the four constants. Let later slots renumber. `Slot` is not on the wire (`json:"-"`). No aliases.

**Rejected:**
- Reserved `_` holes — **Reason:** fake architecture.
- Poison-slot LongScore test after the constant is gone — **Reason:** deleted concept.

**Consequences:** `SlotCount` drops by 4. Falcon scoring was deleted in FALCON-SCORE-CLEAN-1. Fractal facts later.

---

## LEGACY-SCORE-CLEAN-1 — delete DAG Micro/ScoreNode, do not park math (Aug 2026)

**Context:** After 2B, the only remaining DAG score chain was MicroPatternNode (Jurik saucer/V-spike → 15/20/35) → ScoreNode ×0.5 → unused `SlotTotalScore`. No operational consumer. A separate Live Falcon/`divEngine` micro path still exists.

**Decision:** Delete the DAG nodes and tests that locked scores. Leave slot iota holes. Do not publish `rsx_micro` facts. Do not park unused detector helpers on the DAG.

**Rejected:**
- Keep detectSaucer/V-spike as unregistered DAG helpers — **Reason:** no consumer.
- Deleting Falcon `AnalyzeMicro*` in the same patch — **Reason:** different oscillators, mixed with AnalyzeMacro.

**Consequences:** Next dedicated chapter was slot compaction (SLOT-CLEAN-1). Falcon/divEngine is a later audit.

---

## RSX-SIGNAL-2B — delete DivergenceNode, do not compact slots (Aug 2026)

**Context:** After 2A/2A.1, ZigZag meaning lived twice: truthful `rsx_zz_div` facts and a dead `DivergenceNode` → `SlotDivState`/`SlotDivScore` → unused `SlotTotalScore` path. Old L/S/LL/SS was unpublished. Production already forced `LongScore = 0`.

**Decision:** Delete the node and DivState presentation helpers. Drop `SlotDivScore` from ScoreNode weights. Keep ScoreNode for Micro. Leave middle slot iota holes. Retarget `ann_rsx_div.Slot` to `SlotJurikRSX` for pane ownership only. Projector/history skip non-scalar components, so Jurik values cannot be read as DivState.

**Rejected:**
- Adapter/no-op DivergenceNode wrapping facts — **Reason:** parallel meaning.
- Mapping L/S/LL/SS onto facts — **Reason:** 2A already owns truthful Pattern.
- Compacting slot iota in this chapter — **Reason:** renumbers later slots.
- Wiring `SlotTotalScore` into `LongScore` to keep an old test green — **Reason:** production does not do that.

**Consequences:** Frozen (`3f20255`). Micro → ScoreNode → unused TotalScore was deleted in LEGACY-SCORE-CLEAN-1.

---

## RSX-SIGNAL-2A.1 — collector + revision gate, not fingerprint (Aug 2026)

**Context:** 2A semantics were green. History ran a second DAG for ZZ facts. Live `_flushDelta` sliced annotations and called `setMarkers` every tick. Session `BarIndex` + `ValueAtBar` failed after `dagHistoryCap` wrap.

**Decision:** Tiny closed-bar `ZZDivFactCollector` (not DivergenceNode). Fuse ZZ collection into `ReplayClosedBars`. Annotation paint key is store revision + `show_pivots` + series identity. Do not fingerprint the marker list.

**Rejected:**
- Hashing times+labels every tick — **Reason:** O(n) work on idle LIVE.
- Sampling RSX inside ZigZagNode or retrofitting DivergenceNode — **Reason:** mixes 2A.1 with 2B.

**Consequences:** Frozen (`39d6f78`) with 2A. 2B deleted the unused DivState/score coupling.

---

## RSX-SIGNAL-2A — ZigZag facts, not SlotDivState (Aug 2026)

**Context:** TV facts are frozen. ZigZag `DivergenceNode` compared last two same-type swings vs RSX at the swing bar, but published a level (`SlotDivState`) plus score weights. `LL` was hidden bullish; `SS` was unused.

**Decision:** New `IndicatorFactEvent` family `rsx_zz_div` + `Pattern`. Emit once per new confirmed swing. Hidden bearish is a new truthful geometry, not `SS`. Do not put OpenTime on generic `SwingEvent`; resolve kline OpenTime at emit.

**Rejected:**
- Mapping LL/SS to Grade=strong — **Reason:** hidden ≠ strong; SS was dead.
- Reading `SlotDivScore` to classify — **Reason:** meaning, unproven weights.
- Changing ZigZag RSX sensitivity in this chapter — **Reason:** geometry ownership.

**Consequences:** Frozen (`39d6f78`). 2B deleted unused DivState/score coupling. Menu later.

---

## RSX-SIGNAL-1.1 — TV presentation + Pine TV pivots (Aug 2026)

**Context:** SIGNAL-1 published TV divergence with Bull/Bear captions and no Pine pivots. Users wanted arrows-only plus the real TV pivot plots, not fractal P.

**Decision:** Keep `rsx_tv_div` facts. Projector uses empty labels and saturated green/red. Add `rsx_tv_pivot` with Direction `high`/`low`, ConfirmedAt at the knowable bar, AnchorAt = OpenTime two bars back. Show Pivots filters paint only.

**Rejected:**
- Class A/C as “strong” TV divergence — **Reason:** not in Everget TV law.
- Fractal `P` as TV pivots — **Reason:** different family.
- Putting color or “Pivot” text on the event — **Reason:** presentation.

**Consequences:** Frozen (`b4ac2ae`). TV family closed. Do not start ZigZag (`rsx_zz_div`) from this chapter.

---

## RSX-SIGNAL-1 — TV divergence is a fact, not a trade (Aug 2026)

**Context:** Everget Pine alerts on `divbull` / `divbear` with one-bar confirm and `offset=-1`. Chart markers must not wait on ScoreFactor. Decision must not act at visual anchor time.

**Decision:** One event shape `IndicatorFactEvent`. v1 source `rsx_tv_div` only. Times are closed-bar OpenTime ms. Projector owns color/shape. Reuse existing TV rolling math; do not publish ZigZag `DivState` or fractal hits on this path.

**Rejected:**
- BUY/SELL / L/LL/S/SS as the published fact — **Reason:** meaning belongs to a later ScoreNode.
- Merging TV / fractal / ZigZag under one detector — **Reason:** different fact families.
- Using RAM indexes as event identity — **Reason:** not stable across trim/replay.

**Consequences:** Frozen this chapter. RSX-SIGNAL-2 may reuse the struct for `rsx_zz_div` without pretending it is TV.

---

## RSX-TRUTH-CLEAN-1 — RSX truth vs presentation vs meaning (Aug 2026)

**Context:** Slope-vs-50 hex/`rsxColor` lived in Go and on replay/tick/HTF payloads. A future ScoreNode could treat that visual heuristic as a trading factor. Presentation already belongs on the FE (`rsxStrokeColor`, 30/50/70 scale).

**Decision:** Backend RSX exposes numerical values and factual states only. Frontend owns paint. Future `decision` / ScoreNodes derive meaning explicitly from truth. Backtest later consumes the same truth + meaning — never a second RSX implementation.

Trusted ScoreNode inputs: RSX value, RSX signal value, HTF RSX numeric values, divergence facts, thresholds.

**Rejected:**
- `RSXMomentumState` / Pine OB/OS color in Go / semantic aliases — **Reason:** replaces one presentation SSOT with another.
- Keeping hollow chart-factory wrappers (`BuildRSXChart`, empty marker sockets) — **Reason:** archaeological code is still a fake SSOT.
- Purging generic `Marker` / annotation `Color` used by real divergence events — **Reason:** those are facts, not the old L/LL/S/SS factory.

**Consequences:** Frozen (`5f8a290`). For every candidate ScoreNode factor: is this a real fact from indicator truth, or old presentation/state debt? Do not reopen RSX truth to start ScoreNodes.

---

## SPARSE-ADR010-TIP-1 — sparse HTTP tip is append-only (Aug 2026)

**Context:** Native ADR-010 uses Cap + OVERWRITE. Sparse HTTP rebuild always Replays closed rows first, then overlaid Frame Cur via same-open OVERWRITE when `OpenTime` matched the last Replay bar. That rewrote finalized RSX/Jurik with live DAG Cur. Calendar `isFormingKline` is wrong for quiet 5s–45s.

**Decision:** Same truth model as ADR-010, not the native implementation. `projectSparseSecondFormingTip` is APPEND or NONE. Compare OpenTime ms (`replayClosedOpenMs`, `LastCommittedOpenTime`, forming last kline). Empty Replay + forming child still packs. WS still updates the forming row after seed.

**Rejected:**
- Copy Cap / `now <= CloseTime` onto 5s–45s — **Reason:** silence is legal.
- Native-style OVERWRITE on the sparse projector — **Reason:** after Replay every existing row is closed truth.
- FE RSX clamp / shared native-sparse helper / origin metadata — **Reason:** Rule 1 / Rule 6; isolation.

**Consequences:** Frozen (`a452cb5`). Do not touch `projectViewportFormingTip`, reducer close law, or RSX math from this chapter.

---

## SPARSE-LIVE-INGEST-1 — island identity owns 5s–45s WS ingest (Aug 2026)

**Context:** LIVE 5s–45s hydrate arrived with `windowMode=live`, TimeCamera LIVE, and `historyHasNewer=true` (1s source after last closed child while the current child is forming). `pushLiveTickDelta` treated `hasNewer` as a detach veto. WS ticks arrived; the store tip did not move until history interaction.

**Decision:** Consumer-only. 1s keeps the `historyHasNewer` ingest veto. 5s–45s (`isSparseSecondChart`) ingest iff `windowMode === 'live'`. `historyHasNewer` remains paging/source. TimeCamera remains paint-only. Producers and ISLAND-SLIDE `droppedNewest` → `windowMode=history` unchanged.

**Rejected:**
- Wall-clock / `2 * interval` ingest guard — **Reason:** sparse silence is legal; a quiet LIVE tail must accept the next trade.
- New `detachedHistoryIsland` flag — **Reason:** `windowMode` already is island identity.
- Auto right-page / re-arm / fake tick / camera nudge — **Reason:** crutches around the wrong consumer.
- Using TimeCamera HISTORY to veto ingest — **Reason:** MICRO-2C: pan-left on a LIVE island must still ingest off-screen.

**Consequences:** Frozen (`1b67400`). Do not touch `_maybePromoteLiveWindow` unless a later rejoin-after-right-fill regression is proven.

---

## HISTORY-IDLE-PUMP-1 — viewport history demand is human-owned (Aug 2026)

**Context:** Parked near an edge, `onAfterFlush` → `scheduleHistoryLoad()` re-armed from the current runway while scroll-arm stayed sticky. Infinite 3000-bar pages, WS/HTTP spam, rAF violations, last-price blink from island slide. Not a last-price or cursor bug.

**Decision:** Human movement owns one latest coalesced viewport intent (`cause: 'userNav'`). Paint/restore/range echo consume only. Consume scroll-arm when a viewport request starts so LWC echo cannot re-page. Drag re-arms on primary-button `pointermove` (hover does not). Consume pending with one `pickHistoryPrefetchEdge`. `sourceContinue` is not gated.

**Rejected:**
- UI clamps / skip paints to hide idle heat — **Reason:** Rule 1; owning layer is demand.
- One chunk per flick (drop Wave 2 pending) — **Reason:** starves fast travel.
- Dual LEFT then RIGHT pending fall-through — **Reason:** stale opposite aftershock.
- Treating `[Violation]` / last-price blink as the next chapter — **Reason:** idle pump was the cause; smoke closed it.

**Consequences:** Chapter frozen (`636ff55`). Do not “fix” cursor overlap or the last-price line unless a regression remains after idle traffic is gone.

---

## Chart freeze — stop camera/cap/RAF experiments (`CHART_FROZEN`)

**Context:** HISTORY/LEFT/RIGHT and Fix C–G are stable. Store 9k / visible 5k is an acceptable live experiment. Remaining tick `[Violation]` logs are LWC paint cost.

**Decision:** Freeze chart/camera/hydration. Keep 9k/5k/3k/25%. Live ingest full-rate. Patch 2 stays rolled back.

**Rejected:**
- Further cap / chunk / prefetch knobs — **Reason:** 15k/12k already A/B’d; 9k feels good; more knobs are not a freeze.
- Live-delta 250 ms throttle (Patch 2) — **Reason:** desyncs indicator paint from the tape; does not silence Chrome violations.
- Eager off-screen chunk LRU — **Reason:** fights prefetch, holes, tip-drop.
- Hiding `[Violation]` or WAL pragmas as “fixes” — **Reason:** hides evidence.

**Consequences:** Next work is prove-dead cleanup, then SQLite/WAL reader audit, then TF-switch same-X. Indicator LOD and ScoreNodes later. S6 not reopened here.

---

## HIST-0/1/2 — historical window acquire + typed empty (Aug 2026)

**Context:** Microscope `/api/history` 1m at 2023-01-03 returned HTTP 503 because SQLite 1m starts Nov 2023. Empty archive is not an outage. REST must not live in `LoadKlines`. Spot must not pad a post-genesis count.

**Decision:** `GetWindow` stays read-only. `/api/history` orchestrates read → `EnsureHistoryWindow` (futures era-local `FetchClosedRangePagesExact` + `PersistClosedBarsNow`) → reread. Empty → HTTP 200 `status=no_data`. Exchange fail → 502. SQLite fail → 500. Live `/api/state` and catch-up unchanged. Pre-futures REST is DATA-1 (no spot kline client yet).

**Rejected:**
- REST inside `data.LoadKlines` — **Reason:** storage must not become a network client.
- Mapping all empty results to 503 — **Reason:** looks like warming/outage.
- Full 1m `history_sync` before microscope works — **Reason:** years of bars for a ~3300-bar window.
- Changing HISTORY 150-bar zoom in this chapter — **Reason:** data first.

**Consequences:** HIST-3 smoke matrix and DATA-1 (15m hole, 1m archive min) are separate.

---

## SQLITE-2 — no autostart MCP on `history.db`

**Context:** SQLITE-1: `wal_checkpoint(TRUNCATE)` `busy` is concurrent GetWindow **or** a second process on the same file. Project MCP `sqlite-history` opened `history.db` for the whole Cursor session.

**Decision:** Default `.cursor/mcp.json` has no servers. Enable MCP only when the user asks or when SQLITE diagnosis requires it. Recipe in `.cursor/mcp.json.example`.

**Rejected:**
- Keep sqlite MCP always on for agent convenience — **Reason:** pins WAL; hides whether the bot itself leaks readers.
- WAL pragma / timeout “fixes” while MCP still autostarts — **Reason:** treats a second-process pin as an engine bug.

**Consequences:** Remaining WAL busy logs after MCP-off are in-process history GETs. Do not hide the log.

---

## SQLITE-2b — one SQLite connection (idle pool pins TRUNCATE)

**Context:** After SQLITE-2 (MCP off), WAL busy still logged every 5 minutes with `frames=checkpointed`. Go `sql.DB` default idle=2 plus `MaxOpenConns=CPU` left extra sqlite handles open after parallel boot.

**Decision:** `SetMaxOpenConns(1)` and `SetMaxIdleConns(1)` on `history.db`.

**Rejected:**
- WAL pragma / timeout changes — **Reason:** did not address the extra connections.
- Dropping the busy log — **Reason:** still valid for in-flight GetWindow or a second process.

**Consequences:** Frame boot SELECTs serialize. Occasional busy during `/api/history` is expected; constant 5-minute busy is not.

---

## ADR-001 — Authority instead of Revision / CandleSource FSM

**Context:** Multiple merge copies and volume drift (SQLite vs REST). Need one trust model for competing bar updates.

**Decision:** Ingress `Authority` levels (Estimated / Settled / Final). Higher Authority replaces wholly; equal Authority uses field heuristics (High/Low/Volume MAX, Close = incoming).

**Rejected:**
- Per-bar Revision counters — **Reason:** shotgun surgery; trust belongs in merge policy, not on every Kline field.
- Speculative candle-state FSMs — **Reason:** overengineering without a consumer (Rule 6).
- Per-exchange settlement registries — **Reason:** power plant; no second exchange consumer yet.

**Consequences:** One merge SSOT in `exchange/ingress.go`. Debt #19 closed. New bar producers must declare Authority, not fork merge logic.

---

## ADR-002 — Bar Source Seam

**Context:** Micro-candles and trade-synthesized bars polluted the ledger and chart path.

**Decision:** Only closed canonical `exchange.Kline` values enter the Ingress pipeline. How a producer aggregates (time / ticks / volume) is private. Forming ticks bypass Ingress.

**Rejected:**
- Re-synthesizing full rings on every request (old micro_candles) — **Reason:** expensive, non-canonical, hid holes.
- Silent hole-filling in the ledger — **Reason:** violates time honesty; a gap must stay a gap.

**Consequences:** Future `TickBarBuilder` (#44) plugs into the seam; tick TF menu entries remain sockets until then.

---

## ADR-003 — Boot: WebSocket first

**Context:** REST recovery before WS connect overwrote truth and raced with live ticks.

**Decision:** Boot FSM Connecting → Loading → Reconciling → Live. Buffer WS ticks first; one tick path `Runtime.routeTick` for live and replay.

**Rejected:**
- REST-as-truth during boot — **Reason:** REST lag loses to live WS Final Authority.
- Separate boot tick path in `main` — **Reason:** second pipeline; drift and missed invariants.

**Consequences:** Gap-fill/catch-up loops start only after Live.

---

## ADR-004 — Delete > Stub (Phase F)

**Context:** Legacy ScoreEngine / trade FSM / matrix / risk settings blocked a clean decision layer and confused AI/humans.

**Decision:** Delete dead strategy code. Keep thin sockets (`decision/score_types.go`, `falcon.go`). Default `ENGINE_MODE=ChartOnly`. *(Phase F also listed `vector_db/` and `execution/` as keeps; **QDRANT-REMOVE-1** and **SOCKET-CLEAN-1** later deleted those unused packages. **SCORE-WIRE-1** later deleted `score_types.go`.)*

**Rejected:**
- Rebranding legacy modules in place — **Reason:** keeps lie-names and dead paths; Delete > Deprecate.
- Keeping stub engines "just in case" — **Reason:** false sockets; no consumer, high confusion cost.

**Consequences:** New strategies must be written against contracts in `decision/`, not revived `strategy/` implementations.

---

## ADR-005 — Vocabulary and package split (Phase G)

**Context:** Names `Marker` / `MasterGeneral` / `Layer2` / `Analyst` lied about responsibilities and invited wrong imports.

**Decision:** `Frame` + `Runtime` in `market/`; contracts in `decision/`; `strategy/` = `doc.go` beacon. Live import DAG `exchange → market → server/web`. Research opinion `forecast → decision → decisionresearch` (SCORE-WIRE-1). `decision` still MUST NOT import `market`.

**Rejected:**
- Keeping types in `strategy/` with new names only — **Reason:** package boundary still wrong; museum code invites revival.
- Allowing `decision → market` imports — **Reason:** breaks one-way DAG; contracts must stay pure.

**Consequences:** FE may keep `json:"marker"` label field; Go type `Marker` is banned.

---

## ADR-006 — Snapshot / Restore on streaming engines

**Context:** Intra-bar ticks poisoned IIR / oscillator state and caused history/live cliffs.

**Decision:** O(1) Snapshot/Restore around open-bar evaluation; save only on close. Double-commit guard via `lastCommittedOpenTime` (Core 4.8).

**Rejected:**
- Frontend tip clamping — **Reason:** duct tape; hides engine poison (Rule 1).
- Warmup-depth-only fixes after continuity tests — **Reason:** disproved; wrong root cause class.

**Consequences:** Closed-bar tip identity → ADR-009. ZigZag/geometry may remain repaint-by-design if documented.

---

## ADR-007 — Documentation split (Core 6.0 / 6.1)

**Context:** `MEMORY.md` mixed constitution, architecture, changelog, and debts → attention dilution and token waste.

**Decision:** Always-on = Protocol + Role. On-demand = Architecture / Open Debts / History / Decisions. Controlled English. `MEMORY.md` is an index; README is the landing page. Core 6.1 adds checklist, identity, when-not-refactor — inside existing SSOT files only.

**Rejected:**
- Eight overlapping docs (Principles/Glossary/Checklist as separate volumes) — **Reason:** docs power plant; duplicates Protocol/Architecture.
- Keeping full Protocol duplicated inside MEMORY — **Reason:** two sources of truth.
- Loading History on every task — **Reason:** attention dilution.

**Consequences:** Update the owning SSOT file only; do not copy facts across docs.

---

## ADR-008 — Timeline Publish Gate (not HealingManager)

**Context:** After Binance WS offline, FE Self-Healing reloaded GetWindow before missing closed bars were in `Frame`. Backend gap threshold `> 2×interval` false-negatived a 1-bar hole; `publishable` fired too early. Chart painted (and F5 kept) a hole.

**Decision:** Thin mid-session publish gate on `Runtime` — not an FSM/Manager.
`WS Connected ≠ History Reconciled ≠ Timeline Publishable`. On reconnect: forced REST tip fetch for all chart TFs → contiguous@1bar (`ΔOpen > 1×interval`) → flush pending → broadcast `timeline_publishable`. FE buffers until that signal (P1 status poll deferred).

**Rejected:**
- `HealingManager` / ReconnectFSM / RecoveryCoordinator — **Reason:** sockets, not power plants (Rule 6); BootController already covers cold start.
- FE REST merge of klines — **Reason:** frontend ≠ history SSOT (Rule 1).
- `loadDashboard` on every gap/reconnect hoping archive is full — **Reason:** symptom fix; GetWindow was still gappy.

**Consequences:** Debt #81 closed. Gap-branch of #67 addressed by heal+replay. Closed-bar Boundary SSOT → ADR-009.

---

## ADR-009 — Closed-bar Boundary SSOT

**Context:** #67 tip cliff (History vs Live RSX Δ ≈ 0.8–2.7) survived Warmup / Replay / Snapshot / Live-continuation falsification. Real data-plane probe proved: `GetWindow(Now)` tip ≠ `GetWindow(CapKlineEnd)` tip; Cap-aligned path was bit-identical on OHLCV+RSX. Root cause was two definitions of "last closed bar."

**Decision:** Canonical last-closed open time is `data.CapKlineEndToLastClosed` (`KlineSettleGraceMs`). `GetWindow` resolves every end through `resolveClosedBarBoundary` — same law as Frame boot and REST fetch. Wall-clock `Now()` is not a closed-bar boundary.

**Rejected:**
- FE tip clamp / RSX morph — **Reason:** duct tape (Rule 1); math was already correct on identical OHLC.
- Bumping `FrameBootKlineLimit` / DAGInit depth — **Reason:** WarmupTrap disproved (Δ≈0).
- Separate Cap only for columnar, leave JSON history on Now — **Reason:** second boundary; SSOT violation repeats.

**Consequences:** RSX Tip SSOT is a *consequence* of Closed-bar Boundary SSOT, not a separate engine bug. Viewport forming tip → ADR-010.

---

## ADR-010 — Viewport Forming Tip (TradingView Model 2)

**Context:** Engine math (Replay ≡ Live on same OHLC) and Cap boundary (ADR-009) are proven. F5 tip “hook” remained because History REST painted Cap-closed only while the first WS tick appended the next open (`deltaSec=60`). TradingView’s visible series tip equals `currentOpen` (forming bar) — Tip Ownership Model 2, not RSX smoothing.

**Decision:** Keep **History** Cap-closed only (`dropFormingTip` + `ReplayDAGKlines`). **Viewport projection** may attach Frame’s current forming bar + `BuildTickJSON` live Cur plots after closed Replay (`projectViewportFormingTip`). Only on the live Cap edge; deep-history windows unchanged. First WS tick **overwrites** the same open time.

**Rejected:**
- FE morph / interpolation — **Reason:** duct tape (Rule 1).
- Feeding forming bars into `ReplayDAGKlines` — **Reason:** poisons closed History SSOT.
- ViewportBuilder Manager / new subsystem — **Reason:** power plant (Rule 6); one projection function on the existing columnar path.
- REST “becomes live” — **Reason:** projection combines two canonical sources (closed window + Frame snapshot); History stays pure.

**Consequences:** Tip Ownership = History closed XOR Replay; Viewport = History projection + optional current. Debt #67 product branch closed for F5 continuity; #68 scale bounds next.

---

## ADR-011 — Time Model: Fixed Duration vs Calendar Boundary

**Context:** `CapKlineEndToLastClosed` and REST `alignOpenTimeMs` used `(now/step)*step` for every TF. That matches Binance for fixed intervals (`1m`…`1d`) but is wrong for calendar intervals: Binance `1w` opens Monday 00:00 UTC; `1M` opens on the 1st. Epoch-week floors land on Thursday; `30d` months invent false CloseTimes and gap thresholds. `intervalSkipsKlineGapFill("1w"|"1M")` masked the debt by disabling heal (Phase A2 still pending).

**Decision:** Bar-boundary helpers in `data/` — `CurrentBarOpen`, `PreviousBarOpen`, `NextBarOpen`, `BarCloseTimeMs`. Cap = `PreviousBarOpen(CurrentBarOpen(settledNow))`. REST align floors via `CurrentBarOpen`. Fixed TFs remain step-floor (bit-identical). Calendar TFs use Monday / month-start UTC. No interface polymorphism (Binance-only; three behaviors in one switch).

**Rejected:**
- Removing `intervalSkipsKlineGapFill` in the same change — **Reason:** Phase A2; would mix boundary math with healing behavior.
- `BoundaryPolicy` interface / multi-exchange registry — **Reason:** power plant (Rule 6); three behaviors suffice.
- Reimplementing calendar snap in FE — **Reason:** prefer trusting server opens (A2 FE pass).

**Consequences:** Phase A1 lands the correct time model with skip still on. Phase A2 enables calendar-aware healing: catch-up/gap/reconcile use `NextBarOpen` / `BarStepsBetween`; `intervalSkipsKlineGapFill` removed. FE calendar snap deferred until runtime proves need. Expected: weekly archive can heal to Cap; Buffering loops driven by stale 1w tip should stop once catch-up runs.

---

## ADR-012 — Indicator Configuration Rule (RSX B0)

**Context:** Live RSX settings were owned by a poisoned FE path (localStorage → URL query → history reload → `pushRsxSettingsToServer: noop`). Engine Frames kept default `close` while TradingView uses HLC3. Patches would preserve dual ownership.

**Decision:** Indicator parameters are **engine state**. Browser is a control surface only.

- SSOT: `market.GetRSXSettings` / `ApplyRSXSettings` (compare-before-mutate, generation bump).
- Autosave: `rsx_settings.json` on change; `LoadRSXSettingsFromDisk` at process start.
- Default RSX `source = hlc3` (TV parity).
- Menu: collect form → `POST /api/settings/indicators` → apply + Frame replay → viewport rebuild. GET hydrates menu; localStorage is cache only (never authoritative).
- Long-term (docs only until Wozduh+#2): Registry → Config → DAG membership → Runtime → Projection. No IndicatorManager in B0.

**Rejected:**
- Repairing noop push / local-wins merge — **Reason:** dual SSOT (Rule 1 / 5).
- Building IndicatorRegistry/graph for one indicator — **Reason:** power plant (Rule 6); extract after Wozduh.

**Consequences:** Phase B0 enables TV source parity experiments. B1 = ChangeImpact + Viewport Contract (ADR-013/014). Remaining tip vs TV, if any = forming-bar Model 2 only.

---

## ADR-013 — Indicator Change Impact

**Context:** Live RSX settings apply called `SetRSXLength` / `SetRSXSignalLength` before deciding whether to replay. Those setters clear Jurik buffers. DivMethod-only changes therefore wiped runtime and skipped replay → Cur tip mutated permanently (TV↔Fractal↔TV did not restore).

**Decision:** Configuration changes are classified by **ChangeImpact** before any runtime mutation. Engine owns classification; browser never decides replay.

```
ProjectionOnly < AnnotationOnly < IndicatorReplay < GraphReplay
```

| Impact | Meaning | Examples (RSX B1) |
|--------|---------|-------------------|
| ProjectionOnly | Visual only | colors, visibility (FE) |
| AnnotationOnly | Derived overlays; Jurik untouched | DivMethod, pivot, lookback, deltas |
| IndicatorReplay | Walk-forward math; Set* then Replay in one transaction | Length, SignalLength, Source |
| GraphReplay | Reserved enum only | enable/disable / DAG membership (future) |

**Hard invariant:** Runtime may never be mutated unless the corresponding rebuild path executes in the same transaction.

```
// forbidden
SetLength(); if replay { Replay() }
// required
if IndicatorReplay { SetLength(); Replay() }
```

B1: only RSX implements `RSXImpactOfChange`. Wozduh/ATR later implement the same idea — no registry/platform in B1.

**Rejected:** Always-replay on any settings change — **Reason:** wasteful; AnnotationOnly must not touch Falcon. Building IndicatorRegistry — **Reason:** power plant (Rule 6).

**Consequences:** DivMethod flips preserve bit-identical RSX tip. Length/Source still cold-replay. POST `/api/settings/indicators` returns `impact` (`ChangeImpact.String()`). The browser packs/paints from that field; it does not classify replay. AnnotationOnly merges new annotations onto the existing times/OHLC island. IndicatorReplay keeps ADR-015 `applyProjection`. **Settings apply never changes `windowMode`:** HISTORY stays HISTORY, LIVE stays LIVE.

---

## RSX-CHART-ABC-AND-SETTINGS-1

**Context:** Operator accepted live Fractal A/B/C chart layers and RSX settings interaction, and refused Lens Div Fractal sign-off because population eval was too slow.

**Decision:** Freeze the chart + settings path. Do not freeze Lens Div Fractal A/B/C. Detector A→C→B and live facts stay. Lens lookup (`latestMatchingFractal` × `indexOfOpen`) is a later named chapter.

**Rejected:** Approving Lens Div Fractal with the current per-Star nested time scan — **Reason:** \(O(S \times F \times B)\); N does not bound that work. Replaying the detector per Star as the primary fix — **Reason:** HTTP cache already runs `FractalFacts` once. Shrinking the population or adding worker pools — **Reason:** wrong layer.

---

## LENS-DIV-FRACTAL-LOOKUP-1

**Context:** Operator accepted chart freeze `e93107e` but refused Lens Div Fractal until lookup cost was fixed. Indexed lists + research cache identity were implemented and operator-verified on the full population.

**Decision:** Freeze Lens Div Fractal A/B/C evaluation as delivered: prepare facts once; six confirmation-ordered lists; binary-search confirm index; per-Star newest `E ≤ T`; frozen age law; research settings fingerprint in `lensRSXCache`. Do not invent a kline version token.

**Rejected:** Per-bar 3D maps or worker pools — **Reason:** upper bound on six lists is sufficient. Falling back to an older event inside N — **Reason:** newest-event contract. Keying Lens cache by live chart settings — **Reason:** research settings remain SSOT. Content hash of SQLite bytes — **Reason:** no existing version token; span+market+settings is the smallest honest identity.

---

## ADR-014 — Viewport Contract

**Context:** B0 settings sync used `replaceMonolith` + `viewport: 'fresh'`, treating indicator apply as navigation and jumping the camera to the right edge.

**Decision:** Indicator settings are **projection events**, never navigation events.

Indicator apply may rebuild engine state, annotations, and plots. It **must never** change:

- visible range, zoom, scroll, timeframe, crosshair

Only pan, zoom, and timeframe selection may move the camera.

FE apply path: debounce 200ms → POST → soft `updatePlots` + `mode: 'indicators'`. Save / outside-click flush pending or close if already synced. AbortController + generation ignore stale responses.

**Rejected:** Full remount / `viewport: 'fresh'` on settings — **Reason:** wrong layer (navigation vs projection).

**Consequences:** Camera stays put across RSX edits. Soft plot reload merges with live tip via store `lastTimeSec`.

---

## ADR-015 — Projection Continuity (investigation)

**Context:** After B1, TipSSOT shows `DATA_PLANE_MATCH` while the chart tip still jumps on the first WS tick after soft settings apply. Architecture already has a single projector (`projectViewportFormingTip`, ADR-010). Suspected consumer seam: `updatePlots` truncates server-appended forming tip to store length.

**Decision (contract — prove before code fix):**

There is exactly one owner of the projected forming bar. History API and the realtime stream must expose the same forming state. A consumer may refresh/repaint without visible discontinuity if market data has not changed.

Corollaries:

- `projectViewportFormingTip` is the sole projector.
- Frontend applies projection; it never synthesizes Cur.
- Soft consumers must preserve the projection returned by the server.
- The first WS update after a history refresh must be idempotent if market state is unchanged.

**Probe (opt-in / dormant):** `[TipSSOT]` and `[ProjCont]` runtime spam default OFF.
Enable with `DEBUG_TIP_SSOT=1` / `DEBUG_PROJ_CONT=1` (server) or `localStorage DEBUG_PROJ_CONT=1` / `?debug_proj_cont=1` (FE).
Helpers retained for future indicator tip ownership investigations.

**B2.1 fix:** Soft settings path uses `ColumnarStore.applyProjection(snapshot)` (columnar response as ProjectionSnapshot). Atomic times+OHLC+plots. Never `updatePlots` for projected tips. Camera via capture/restore (ADR-014). Regression: `web/projection_apply_test.js`.

**B2.2 fix:** `projectViewportFormingTip` modes `none|append|overwrite`. Same-open Cap tip ← Frame OHLC + `BuildTickJSON` (no append). ADR-015 FE probe skips on new bar / timeline heal / long elapsed.

**Rejected:** FE “stick Cur” / duplicate Close — **Reason:** second ownership (Rule 5 / ADR-010). Smarter `updatePlots` forever — **Reason:** partial consume remains the root anti-pattern.

**Consequences:** Soft apply preserves N+1; same-open settings apply paints Frame Cur so first WS is idempotent when market unchanged. Debt **#86** closed.

---

## ADR-016 — Replay Lifecycle Ownership

**Context:** After ADR-015 (projection continuity), TipSSOT/`ProjCont` showed faithful projection (`lastRSX == frameCurRSX`) while the chart tip still jumped on the first WS tick after RSX settings `IndicatorReplay`. Audit proved: `replayStreamingLocked` evaluated the live forming tip with `isClosed=true` and `markTailCommittedLocked` pinned that open — then WS `isClosed=false` re-applied Jurik from a Save that already included the tip (double IIR pass). Cold boot was fine because closed history and forming were separated; settings replay collapsed them into one closed loop.

**Decision:** Frame runtime replay must reproduce the live candle lifecycle:

1. Split `a.klines` by Cap forming predicate (`data.IsFormingCloseTime` — same as `dropFormingTip` / `isFormingKline`).
2. Replay closed bars only with `isClosed=true`.
3. `markTailCommittedLocked(closed)` — commit last **closed** bar only.
4. If a forming tip exists: evaluate once with `isClosed=false`; **never** commit it.

History/Cap Replay remains closed-only (`dropFormingTip` + `ReplayDAGKlines`). This ADR owns **Frame runtime** replay only (`replayStreamingLocked` / `warmupStreaming` via shared `replayLifecycleLocked`).

**Invariant:** A forming candle must never become `lastCommittedOpenTime` during replay. Same open + same OHLC + `isClosed=false` after settings replay must be idempotent.

**Rejected:** Append `evaluate(forming,false)` after an all-closed loop — **Reason:** triple lifecycle / double Jurik. Patch `markTailCommitted` with last-bar exceptions — **Reason:** hides wrong caller contract. FE/projector heal of committed tip — **Reason:** wrong layer (ADR-015 already honest).

**Consequences:** Soft settings apply publishes live-forming Cur; first WS tick no longer cliffs. Debt **#87** closed. Regression: `market/replay_lifecycle_test.go`.

---

## ADR-017 — Timeline Publishability Contract

**Context:** After offline Binance reconnect, charts showed a one-bar hole (e.g. `14:03` then `14:05`). Probes proved: Cap+settle-grace REST ends at `14:03`; pending holds only `14:05`; `14:04` never existed in pending; ungated `applyTick` flush jumped the tip; `timeline_publishable` fired without post-flush continuity. FE painted the server `times[]` faithfully.

**Decision:** A timeline may become publishable only after **all** heal mutations produce one contiguous Frame series:

1. Cap REST (existing) → Cap-contiguous closed history.
2. **Heal closed-gap fill (Exact):** if pending tip open skips ≥1 closed open after Frame tip, `FetchClosedRangePagesExact` for `[NextBarOpen(tip), PreviousBarOpen(pendingTip)]` — **without** `CapKlineEndToLastClosed(now)`. Proof of settlement: WS already has the later tip. Merge via `LoadHistoricalKlines` (no synthesis).
3. Refuse flush while a pending tip jump remains.
4. Flush pending with `applyTick` (not `ingestTipGap` — avoids reconcile recursion).
5. Verify `framesSeriesContiguous` + pending empty → then `timeline_publishable`.

**Rejected:** Replace flush `applyTick` with `ingestTipGap` — **Reason:** re-enters Reconcile with same Cap, loops/hangs. FE gap glue / interpolated candles — **Reason:** wrong ownership. Cap-only fill for the missing bar — **Reason:** settle grace still excludes bars the live tip has already proven closed.

**Consequences:** Reconnect restores missing closed bars before live ticks attach. Debt **#88**. Regression: `market/timeline_heal_b3_test.go`. Buffering UX (double `timeline_healing`, 75s safety) remains a separate debt.

---

## ADR-018 — Timeline Recovery State (Frontend)

**Context:** After ADR-017 made reconnect data contiguous, UX still felt stuck: every `timeline_healing` re-entered `beginAwaitTimelineHeal`, reset a 75s timer, and forced a full-screen Buffering overlay. Transport, timeline publishability, and UI buffering were mixed in `boot.js`.

**Decision:** Frontend owns recovery presentation via a tiny state machine:

- States: `LIVE` | `HEALING` only.
- API: `enter(reason)`, `publishable()`, `isHealing()`.
- Hooks: `onEnter` (e.g. start tick buffer), `onRecovered` (e.g. `loadDashboard`) — recovery does not know “dashboard.”
- `enter` is idempotent: duplicates ignored; watchdog never reset.
- Watchdog starts once on first enter (default 25s); diagnostic only (stalled badge + Retry).
- UI: non-blocking `#timeline-sync-badge`; chart stays painted. Not `#orderflow-buffer`.
- Server stays dumb (`timeline_healing` / `timeline_publishable` only). No server recovery FSM.

**Ownership boundaries:**

| Owner | Owns |
|-------|------|
| WS | transport |
| TimelineRecovery | recovery lifecycle + sync badge + watchdog |
| Dashboard (`boot.js`) | viewport reload via `onRecovered` |
| Toolbar / hydrate | `#orderflow-buffer` for `__isDashboardLoading` only |

**Rejected:** Multi-state reconnect ladders; server UX FSM; restarting timers on duplicate healing; heal using full-screen Buffering overlay.

**Consequences:** Duplicate healing no longer extends wait. **TIMELINE-RECOVERY-STATE-1** amends: `timeline_publishable` / `timeline_state=true` with `snapshotRequired` means snapshot replace, not an immediate LIVE flip. Wire also sends current state (welcome + request). Debt **#89**. Module: `web/timeline-recovery.js`. Regression: `web/timeline_recovery_test.js` + `web/timeline_recovery_state_test.js`.

MICRO-2B: TimelineRecovery is **dense/native** recovery only. Sparse charts ignore Master heal/publishable (no enter, no `loadDashboard`). Browser reconnect uses Shot 10B + preserved VIEW. Do not teach TimelineRecovery about micro TFs.

---

## ADR-019 — PaneLayout (Footer Pane Membership)

**Context:** TradingView-style Ind footers need a single owner for which oscillator panes exist, their order, pixel heights, and fullscreen — before CSS Grid / drag / render-pause. Hardcoded Ind checkboxes and flex+static splitters would brick on HostID rename and explode with N footers.

**Decision (Phase 1 foundation):**

- FE `PaneLayout` is SSOT: `visible`, `order`, `footerHeights` (px only), `fullscreenPaneId`.
- Price is always present and is **not** a HostID; never store a price height (elastic `1fr` reserved for Phase 2 Grid).
- Init = Manifest HostIDs ∩ versioned `localStorage` (`dashboard_pane_layout`). Drop unknown hosts; append new; clear invalid fullscreen; version mismatch → defaults.
- Ind menu is dumb UI generated from catalog (no hardcoded RSX/Wozduh). Optional `renderOptions.paneTitle`; else short-id UPPER / Title case.
- Persist after every mutation. `subscribe` for Ind checkbox sync.

**Deferred (same ADR, later phases):** `ChartAdapter.setHostActive` + Store-snapshot resume. HostID→wrap map may move into Manifest when N footers grow (STACKS is fine today).

**Phase 2 (Grid apply):** `LayoutController` builds `grid-template-rows` (`minmax(120px,1fr)` + `4px` gutters + footer px). Dynamic splitters only between visible panes. Ind / legend eye → `PaneLayout.setVisible` / `toggle` → layout apply + LWC resize. Unknown HostIDs without a wrap are skipped (no brick).

**Phase 3 (height drag):** Splitter above footer `hostId` adjusts that footer's px only (drag down → shorter, drag up → taller). Price stays `1fr`. Mid-drag updates tracks only (no gutter rebuild). Chart resize coalesced to one `requestAnimationFrame`. `PaneLayout.setFooterHeight` persists. Stack budget keeps price ≥ 120px.

**Phase 4 (reorder):** Legend header drag → `PaneLayout.moveHostBefore` / `setOrder` only. Hidden hosts keep relative slots. Drop commits once (no DOM ordering SSOT). `fullscreenPaneId` unchanged by reorder.

**Phase 5 (fullscreen):** Dblclick empty LWC plot chrome → `toggleFullscreen(paneId)`. Ignore legends / scales / splitters / controls. Escape / second dblclick → `setFullscreen(null)`. LayoutController only toggles `.fullscreen-pane` from state; order/heights/visible untouched. One rAF resize after apply.

**PANE-WORKSPACE-MAXIMIZE-1 amendment (frozen `51272a9`):** Viewport-fixed `.fullscreen-pane` (100vw/100vh overlay) is deleted. `applyStack` expresses `fullscreenPaneId` as a single-track `#charts-stack` grid (`minmax(0, 1fr)`, one participating wrap, no splitters). Sibling suppression is layout-only — never `setVisible` / `visible[]`. Price is not special in maximize mode. Bottom-axis fullscreen override (ADR-023) unchanged.

**Rejected:** Weighted `fr` footers (squashes price); trusting localStorage without ∩ manifest; Ind HTML hardcodes; deep render pause in Phase 1; server layout FSM; static HTML splitters between fixed neighbors; DOM-owned fullscreen class without PaneLayout.

**Consequences:** Debt **#90**. Modules: `web/ui/pane-layout.js`, `web/ui/layout-controller.js`. Regressions: `web/pane_layout_test.js`, `web/layout_controller_test.js`. Instance: `window.paneLayout` after DDR mount.

---

## ADR-020 — HostID ScaleController + Chart Chrome Polish

**Context:** Auto/Log was a single global SSOT bound only to price. Footers inherited create-time `autoScale` then never re-armed. Time axis labels sat on the top price pane; Ruler was stubbed. Need HostID-generic scale ownership before more oscillators (ATR, MACD).

**Decision (Phase 1 — ScaleController foundation):**

- `ScaleController.register({ context, hostId, chart, host, allowLog, scaleGroup? })` — no hardcoded pane switch.
- Prefs per `hostId` in versioned `chart_scale_prefs_v3`; migrate v2 global → `price`. New hosts default Auto ON.
- `scaleGroup` dormant (default `hostId`) — no group apply yet.
- Price: `allowLog: true`. Footers: `allowLog: false` (Auto only).
- Manual Y-gesture updates **that** hostId only. PaneLayout visibility must not reset prefs.
- UI: `.scale-controls` with `data-scale-pane` / `data-allow-log`.
- **Persistence invariant:** prefs must be self-sufficient. Valid = Auto ON, or Auto OFF + `manualRange {min,max}`. Invalid Auto OFF (no range yet) is repaired to Auto ON via pure `repairScalePrefs` (preserve Log; dirty → one write). `manualRange` is a future socket — not written this phase.

**Deferred:** persist Manual Y range. HH:mm crosshair datetime polish → **closed (Debt #91 chrome)**. Bottom axis → **ADR-023**. Ruler → **ADR-025**.

**Rejected:** Global Auto/Log for all charts; Log on osc panes; group scale apply in P1; reviving legacy adapters.

**Consequences:** Debt **#91**. Module: `web/ui/scale-controller.js`. Regression: `web/scale_controller_test.js`.

---

## ADR-021 — Chart Interaction Ownership (TimeCamera)

**Context:** Footer pan/zoom broken; Active Driver Lite (`attachSlaveWheelProxy` + price-only sync) fragmented timeline ownership. Crosshair foreign-Y deferred to later phase.

**Decision (Phases 0–1):**

- **`TimeCamera`** sole originator of canonical `visibleLogicalRange` + `barSpacing` (+ optional `rightOffset`). Atomic `commit({ visibleRange, barSpacing, rightOffset, sourceHostId })` only — no piecemeal setters. Echo lock `isSyncing`.
- **ChartAdapter** subscribes all panes, proposes via `TimeCamera.proposeFromPane`, applies only via `applyCommittedCamera`. Public `setVisibleLogicalRange` / `commitTimeCamera` originate through `commit`.
- Footers: native LWC `handleScroll` / time wheel. **`attachSlaveWheelProxy` deleted.**
- No chart is semantic master; any HostID may propose.
- **ViewportManager** / **ScaleController** untouched in P0/P1 (capture-restore and Y scale). **Superseded for navigation ownership by ADR-028** (ViewportManager becomes translator only; TimeCamera owns VIEW).

**Deferred:** CrosshairController (P2) ✅, InteractionController (P3) → **ADR-024**. Navigation semantics → **ADR-028** / TF transition → **ADR-029**.

**Rejected:** Keeping wheel proxy; price-as-master sync; InteractionController in P0/P1.

**Consequences:** Debt **#49** closed for live path. Modules: `web/ui/time-camera.js`, `web/chart-core.js`. Regression: `web/time_camera_test.js`.

---

## ADR-022 — Oscillator Scale Contribution (Debt #68)

**Context:** RSX/Wozduh Auto fitted Y to visible samples (bounce). Forcing `setVisibleRange` / special-casing ScaleController was rejected (broke load; inverted Auto≡autoScale).

**Decision:**

- **ScaleController** stays Auto / Manual / Log only (`autoScale` true/false). No oscillator domains.
- Each **DDR component** may declare `renderOptions.scaleContribution`: `dynamic` | `bounded` | `ignore`.
- Tiny **`ScaleContribution.createAutoscaleProvider`** maps contribution → LWC `autoscaleInfoProvider`.
- **SeriesFactory** strips `scaleContribution` and attaches the provider — no hostId / primary heuristics.
- Ship only three types. No `symmetric` / `boundedFloor` until a real consumer.

**Wire:**

- `line_rsx` → `bounded(-5,105)`; `line_rsx_signal` → `ignore`.
- `woz_vol_rsi_ema5` → `bounded(-5,105)` (same series as historical `woz_slow`); other Wozduh lines → `ignore`.

**Rejected:** ScaleController range freeze; `hostId === "rsx"`; `isPrimaryLine`; parallel `INDICATORS_CONFIG`.

**Consequences:** Debt **#68** closed. Modules: `web/ui/scale-contribution.js`, `web/series-factory.js`, `ui_config/rsx_layout.go`, `ui_config/wozduh_layout.go`. Tests: `web/scale_contribution_test.js`, `ui_config/scale_contribution_test.go`.

**WOZDUH-PANE-AUTOSCALE-OWNER-1 amendment (frozen `1a409e9`):** Wozduh bounded `[-5,105]` is pane-owned on the Extreme Bands private host (`autoscaleInfoProvider` via `ScaleContribution.createAutoscaleProvider`). All DDR Wozduh plots including `woz_vol_rsi_ema5` are `ignore`. Plot visibility must not remove the pane Auto domain. No ScaleController / `setVisibleRange` / `hostId === "wozduh"` branch.

**RSX-PANE-AUTOSCALE-OWNER-1 amendment (frozen `01e2a7d`):** RSX bounded `[-5,105]` is pane-owned on the RsxScaleLines private host (same translator). All DDR RSX plots including `line_rsx` are `ignore`. Host seed is post-DDR `RsxScaleLines.refresh(tip)` so LWC 4.2.1 `firstValue()` is non-null before `autoscaleInfoProvider` is consulted. No primitive `autoscaleInfo()`, no history-length fake series, no RSX values copied onto chrome. ScaleController stays generic.

Pane Auto ownership: `candleSeries` → price; `RsxScaleLines` → RSX; `WozduhExtremeBands` → Wozduh.

---

## HYDRATION-OWNERSHIP-1 — canonical times[] plot hydrate (frozen `c254253`)

**Context:** Cold chart load could shift all Wozduh lines vs TradingView; TF reload healed. Visibility enable refetched columns and `ColumnarStore.updatePlots` pasted by array index onto a store whose left edge was older than the response window.

**Decision:**

- Resolve prefs / `requestedPlotIds` (mount DDR) **before** the authoritative `/api/history`.
- Already-hydrated plots: visibility is show/hide only — no second history window.
- Missing plots later: `fetchPlotColumns` + `updatePlots(plots, times)` keyed by OpenTime.
- Fetch vs skip is `_plotsReadyForRender` / `_storeHasBars`, not `CROSSHAIR_ANCHORS`.

**Rejected:** Timers / TF auto-reload / `setData` healing; index paste when lengths match; using crosshair-anchor status as a hydration exemption; mixing Slice B (chrome host) into this chapter.

**Consequences:** Modules `web/boot.js`, `web/columnar-store.js`, `web/series-factory.js`, `web/ui/settings-renderer.js`. Tests: `web/hydration_ownership_test.js`. Artifact: `research/cleanup/HYDRATION-OWNERSHIP-1.txt`.

---

## CROSSHAIR-PANE-HOST-1 — pane chrome hosts oscillator native crosshair (frozen `87fd5a8`)

**Context:** Native oscillator crosshair used DDR plots `line_rsx` and `woz_vol_rsi_ema5` as LWC series anchors, so those IDs were structurally special (`CROSSHAIR_ANCHORS` forced `needsLwcData` while hidden).

**Decision:**

- LWC 4.2.1 accepts `setCrosshairPosition(paneY, historicalTime, chromeHost)` when the host has only its existing one-point seed; series identity is the pane, time is the chart time-scale.
- ChartAdapter-facing `applyCrosshairTime` on `RsxScaleLines` and `WozduhExtremeBands` (private host, same socket as TimelineDecoration). Y is pane mid / `HOST_VALUE` 50, not an indicator lookup.
- Price pane remains `candleSeries`. ADR-026 `{ logical, time? }` unchanged.
- `line_rsx` and `woz_vol_rsi_ema5` have the same hydration/demand rules as other DDR plots.

**Rejected:** History-length fake chrome series; copying RSX/EMA5 into chrome; public host getter; mixing hydration reopen or RSX Auto move into this chapter.

**Consequences:** Modules `web/chart-core.js`, `web/series-factory.js`, `web/rsx-scale-lines.js`, `web/wozduh-extreme-bands.js`. Tests: `web/crosshair_pane_host_test.js` plus inverted owner/wire/hidden-skip. Artifact: `research/cleanup/CROSSHAIR-PANE-HOST-1.txt`.

---

## STAR-CONTRACT-AUDIT-1 — Star is a new clock; RSX context comes from the same replay

**Context:** The Star vocabulary is coherent and does not belong on the frozen RSX tape. `ReplayClosedBars` already writes Wozduh slots and `SlotJurikRSX` / `SlotJurikSignal`. `FeatureRuntime2` computes Jurik again for the frozen tape.

**Decision:** Freeze the Star contract. One closed-bar replay per timeframe is the Star source. TV facts, when requested, fold that replayed RSX column. Do not call `FeatureRuntime2` from Star research. Do not dedup `FeatureRuntime2` in this chapter. **RSX-COMPUTE-DEDUP-AUDIT** is the gate before the next RSX research-engine use. Entry, invalidation, target, and horizon stay unbound.

**Rejected:** Adding Star columns to FeatureSpec2 — **Reason:** different clock. Using `FeatureRuntime2` as the Star RSX source — **Reason:** second Jurik. Choosing TP/SL now — **Reason:** that defines the opportunity outcome. Removing ZigZag from the replay — **Reason:** it is already on the walk and is not a Star field.

**Consequences:** NEXT is **STAR-SNAPSHOT-DATAFLOW-AUDIT-1**. Frozen Brain3 artifacts stay frozen. Live DAG RSX is unchanged.

---

## WOZDUH-TIME-INDEX-PIN-1 — force canonical VIEW after oscillator setData

**Context:** After WOZDUH-X-AND-CAMERA-LEAK-1, Wozduh still filled the full pane width while price/RSX kept history-left + future-empty. Cause: DDR/`_flushIndicators` `setData` lets LWC fit Wozduh; TimeCamera skips apply when VIEW is unchanged.

**Decision:** After the last oscillator write in full, prepend, and indicators flushes, ChartAdapter reads TimeCamera canonical VIEW and writes `setVisibleLogicalRange` + spacing/offset to every pane (`pinLiveTimeView` → `applyCommittedCamera`). F2 prepend decoration runs under `_liveUpdating` then pins. Do not use `TimeCamera.commit` for this pin.

**Rejected:** Pixel-nudge / RangeProposal; fake Extreme Bands history; retune 5000/9000/3000; delay `userNav`; loosen preserve; reopen RSX chrome or `CROSSHAIR_ANCHORS`.

**Consequences:** Caps and HISTORY-ZOOM-OUT-EDGE-1 stay parked. NEXT remains **ATOMIC-VOCAB-AUDIT-1**.

---

## WOZDUH-X-AND-CAMERA-LEAK-1 — Extreme Bands is not historical X; LWC is not history demand

**Context:** After CROSSHAIR-PANE-HOST-1, Wozduh’s dashed cursor was time-offset vs price/RSX (one-point Extreme Bands host). History zoom-out teleported: LWC range echo / Wozduh `setData` looked like a human pan. Live proof: preserve blocked Wozduh `{from: -2942}`. Remaining full-zoom-out vibration is store vs VIEW geometry (`HISTORY-ZOOM-OUT-EDGE-1`).

**Decision:**

- Wozduh cursor **X** = market time on `TimelineDecoration` (mapper, not time owner). Extreme Bands = Auto + Y only.
- `proposeFromPane` while preserve is open is observation; Boot wheel/pointer releases preserve. Do not consume the txn on the first pane echo.
- History `userNav` only from TimeCamera **user** VIEW commit. System restore / LWC echo must not note a page.
- RSX crosshair/host path stays the control. Caps 5000/9000/3000/25% unchanged.

**Rejected:** Pixel-nudge cursor; fake Extreme Bands history; restore `CROSSHAIR_ANCHORS`; delay `userNav` until wheel idle; RangeProposal framework; retune caps in this chapter.

**Consequences:** Strategy resume is **ATOMIC-VOCAB-AUDIT-1**. Zoom-out wall experiments wait on **HISTORY-ZOOM-OUT-EDGE-1**.

---

## CHART-RENDERING-FAMILY-1 — live indicator paint closed (frozen after `01e2a7d`)

**Context:** After RSX pane Auto moved to chrome, GPT proposed a follow-on annotation/host chapter because `setMarkers` still uses `getSeries('line_rsx')`.

**Decision:** Close chart rendering. Live RSX/Wozduh/price paint is accepted. Native markers stay on `line_rsx` as the LWC paint socket. Fact ownership stays `IndicatorFactEvent` → `wire.Annotation` (`Time`/`Pane`/`Source`). Do not start `RSX-ANNOTATION-OWNERSHIP-AUDIT-1` or `RSX-ANNOTATION-PANE-HOST-1` unless a real visual regression appears.

**Rejected:** Treating hide-stroke-hides-markers as a must-fix leak; chrome-host `setMarkers`; history-length fake marker series; copying RSX values onto chrome; broadening a marker inventory across all indicators.

**Consequences:** Do not reopen scale / crosshair / hydration / channel fills / pane maximize for taste. Palette retune only when asked. Strategy resume is **ATOMIC-VOCAB-AUDIT-1** (not annotation-host, not DATA-1B).

---

## WOZDUH-CROSSOVER-PAINT-1 — presentation-only closed-bar A×B dots (frozen)

**Context:** Research needed a microscope for four Wozduh line pairs. VolCross had been deleted as a slot/fact. Attaching LWC markers to DDR series B hid dots under later strokes.

**Decision:** Detect in Go on closed numeric atoms (Pine equality edge). Pack sparse `wozduhCrossovers`. Paint with one overlay host (Y = B, z above all Wozduh strokes, autoscale ignore). Demand is a union into existing Wozduh plot IDs. Factory in `ui_config`; sparse prefs; gear for shape/size/outline.

**Rejected:**
- Restore `woz_vol_cross` / facts / tape / FeatureSpec / `IndicatorFactEvent` — **Reason:** paint ≠ fact.
- JS pixel/visual inference — **Reason:** numeric truth owns the edge.
- Four fake DDR series or markers on series B — **Reason:** z-order and autoscale lies.
- Generic marker/event/demand framework — **Reason:** Rule 6; one local overlay.
- Channel-menu / line-style revival — **Reason:** cancelled chapter.

**Consequences:** Do not reopen Wozduh numeric math, hydration architecture, autoscale, or crosshair for dots. NEXT remains **ATOMIC-VOCAB-AUDIT-1**.

---

## WOZDUH-FAMILY-EYE-1 — visual-family mute on existing visibility (frozen)

**Context:** Operator wanted two Wozduh visual families in settings without collapsing lines into one master checkbox.

**Decision:** Eye left of each channel name snapshots then writes `false` through existing `setSeriesVisible` / visibility prefs; restore uses the sparse mute snapshot or factory `defaultVisible`. Eye state is derived from member checkboxes. Channel Boundary/Middle/Fill stay paint fields behind the gear. Menu order is presentation-only (RSI close family, then Volume RSI EMA5 family).

**Rejected:**
- Family-master checkbox / `groupVisible` AND with per-line hidden — **Reason:** second visibility SSOT.
- Group demand or fake series — **Reason:** current Wozduh demand plus crossover union already owns needed plots.
- CSS-only hide — **Reason:** checkboxes and demand must follow the live prefs map.

**Consequences:** Do not reopen crossover overlay architecture, hydration, autoscale, or channel math. NEXT remains **ATOMIC-VOCAB-AUDIT-1**.

---

## PRICE-SERIES-STYLE-1.1 — candles/bars/line as one priceSeries (frozen)

**Context:** Toolbar Candles/Bars/Line buttons were CSS-only (`setChartType` noop). Reload was a #69A emergency hammer on the chrome. Operator needed TF-like favorites and Line color/width.

**Decision:** One `priceSeries` presentation of the existing OHLC window. `PriceStyleController` owns current style, toolbar favorites, and sparse Line paint. Style swap is remove/add/`setData` of the painted window. Line color/width is `applyOptions` only. Reload leaves the toolbar; `reloadDashboard()` / `/api/cache/clear` stay ops/debug.

**Rejected:**
- Three hidden series + visibility toggle — **Reason:** competing price owners.
- Favorites only inside the popup — **Reason:** defeats stars.
- Wozduh color prefs for Line — **Reason:** wrong host.
- User-facing Reload replacement — **Reason:** recovery already has owners.

**Consequences:** Hollow/area/HA may join this catalog later. Renko/Kagi stay a bar-source chapter. NEXT remains **ATOMIC-VOCAB-AUDIT-1**.

---

## ADR-023 — Single Bottom Timeline Axis + Footer Layout Cleanup

**Context:** After ADR-021 (TimeCamera) and ADR-022 (scale contribution), time labels still lived only on the price pane while every footer reserved blank LWC time-scale height. That wasted vertical space and looked like “gaps,” not a CSS bug.

**Decision:**

- **One timeline, one visible bottom axis.** PaneLayout declares the owner via `resolveBottomTimeAxisHostId(state)` (fullscreen → else last visible footer in `order` → else `price`).
- **LayoutController** allocates stack geometry and marks `data-bottom-time-axis`; calls `ChartAdapter.setBottomTimeAxis(owner)`.
- **ChartAdapter** only mirrors: `timeScale.visible` / labels on for the owner, **off** for all other panes (reclaim strip height). No `hostId === "wozduh"` branching.
- **TimeCamera / Crosshair / ScaleController / ScaleContribution** unchanged for axis *ownership*. Crosshair **time label rendering** on that owner is clarified in **ADR-027 amendment** (sync owns semantics; axis owner renders).

**Keep:** 4px pane splitters (resize chrome). They are not phantom axis gaps.

**Rejected:** Negative margins / CSS overlap; blank-but-visible slave axes; hardcoding Wozduh as axis owner; deleting gutters.

**Consequences:** Closes ADR-020 deferred `getBottomPane` + `setBottomAxis` for the live stack. Modules: `pane-layout.js`, `layout-controller.js`, `chart-core.js`. Tests: `pane_layout_test.js`, `bottom_time_axis_test.js`.

---

## ADR-021 Phase 2 — CrosshairController

**Context:** Syncing crosshair with `setCrosshairPosition` onto price while hovering footers painted a horizontal line in the price domain (foreign UX).

**Decision:**

- **`CrosshairController`** owns only `hoveredHostId` + V/H policy. **Never** mutates timeline / TimeCamera state.
- **Hover ownership (refinement):** `hoveredHostId` is set **only** from browser pointer events on PaneLayout wrappers (`data-pane-host`). Never from `subscribeCrosshairMove` / synthetic LWC. LWC events are observational; browser pointer is authoritative.
- Semantic API: `setHovered(hostId)`, `syncTime({ sourceHostId, time })` — no chart/series/param.
- Hovered pane: vert + horz. Peers: vert time-sync with **target-local** Y; horz hidden (re-asserted after peer sync).
- ChartAdapter is the only LWC talker.

**Deferred:** (none for interaction stack — ADR-024 completes P3). Ruler / datetime chrome are separate ADRs.

**Consequences:** Module `web/ui/crosshair-controller.js`. Regression: `web/crosshair_controller_test.js`.

---

## ADR-024 — InteractionController (Complete ADR-021 P3)

**Context:** TimeCamera and CrosshairController worked, but ChartAdapter still routed LWC events into them directly — adapter + interaction router in one module.

**Decision:**

- **`InteractionController`** owns interaction routing only: `onPointerEnter` / `onPointerLeave` / `onRangeChanged` / `onCrosshairMove` / `dispose`.
- **ChartAdapter** keeps LWC subscriptions, DOM leave resolution, and LWC→semantic extraction; forwards to InteractionController. System/compositor `TimeCamera.commit` paths stay on ChartAdapter (not user interaction).
- **TimeCamera / CrosshairController / ScaleController** unchanged. ScaleController Y-hit remains on LayoutController until a second consumer needs IC to filter it (Rule 6 — no unused socket).
- No event bus, no PointerDispatcher, no generic framework.

**Invariant:** InteractionController accepts **only semantic interaction events**. Translation from DOM / LWC / browser-specific objects is the **exclusive** responsibility of ChartAdapter. Never `onCrosshairMove(hostId, lwcParam)`.

**Pipeline:**

```
Browser / LWC events
        │
        ▼
ChartAdapter          ← translates (DOM/LWC → semantic)
        │
        ▼
InteractionController ← routes only
        │
 ┌──────┼──────────────┬─────────────┐
 ▼      ▼              ▼             ▼
TimeCamera  CrosshairController  RulerController (ADR-025)
```

ChartAdapter translates. InteractionController routes. Controllers own behavior.

**Rejected:** Moving LWC apply hooks into IC; inventing ScaleController routing without a consumer; behavioral changes; EventBus / PointerDispatcher / InteractionContext / MouseService; merging TimeCamera or Crosshair into IC.

**Consequences:** Completes ADR-021. Module: `web/ui/interaction-controller.js`. Tests: `web/interaction_controller_test.js`. Next UI feature (Ruler) plugs into IC.

---

## ADR-027 — Display Timeline / Decoration Plane (repaired)

**Context:** ADR-026 synced peer crosshair lines in empty space via `logical`, but the LWC time scale still ended at the last real candle — no bottom ticks and no native crosshair time label in the future strip (`rightOffset` / logical past last bar).

**Fundamental invariant:**

> The `candleSeries` always contains only real market candles.  
> Decoration never enters the market-data plane.

**Decision (final — Decoration Plane):**

Two planes, one composer:

| Plane | Owns | Must not |
|-------|------|----------|
| **Market Plane** | `ColumnarStore`, DDR, `candleSeries`, forming-tip `update()` | Hold future whitespace; invent display times |
| **Decoration Plane** | `DisplayTimeline` (pure future time math), `TimelineDecoration` (sealed LWC whitespace series) | Touch store/DDR/OHLC; expose series getters; call `update()` |

- **`DisplayTimeline`** — pure future bar-open times (fixed step + UTC week/month, aligned with `data.NextBarOpen`). No LWC, no store.
- **`TimelineDecoration`** — sealed LWC owner: `attach` / `refresh` / `dispose` / `applyCrosshairTime`. Private series (`__timeline_decoration__`, `autoscaleInfoProvider: () => null`). No `getSeries`, no market `update()`.
- **`ChartAdapter`** — composer only: `setData(real)` / `update(tip)` on candles; builds decoration payload from tip + TimeCamera; fans `TimelineDecoration` across live panes (TimeCamera logical alignment + ADR-023 axis owner). Never invents business math.
- CrosshairController / TimeCamera / ScaleController / PaneLayout ownership unchanged.

**ADR-027 amendment — bottom-axis time label:**

The bottom-axis time label is **not** owned by the hovered pane.  
`CrosshairController` owns synchronized semantic position `{ logical, time? }`.  
Rendering of the label is always delegated to the configured bottom-axis owner (PaneLayout → ChartAdapter `setBottomTimeAxis` → LWC `timeScale.visible` on that pane only).  
ChartAdapter private crosshair apply re-asserts the native label on that renderer after peer sync / horz policy — translation, not a new owner.

**Why candle+whitespace mixing was rejected (tip invariant):**

An early attempt appended DisplayTimeline whitespace onto `candleSeries` so LWC’s time-scale union would extend. That made `last item !== forming tip`: LWC `update(tip)` then failed (`Cannot update oldest data`) because the series tip was decoration, not the live candle. Mixing decoration into the market series also poisoned the tip SSOT and invited store/DDR confusion.

**Why TimelineDecoration fixes the conflict:**

Decoration is a separate invisible series on each pane. LWC unions times for axis/crosshair chrome; `candleSeries` remains real-only so `update(tip)` stays O(1) and honest. Market plane and decoration plane never share a series.

**Rejected:**

- `setData(real + whitespace)` / merge onto `candleSeries` — **Reason:** breaks tip `update()` invariant; decoration enters market plane.
- Fabricating time inside CrosshairController — **Reason:** ADR-026; sync must not invent timestamps.
- Custom DOM bottom axis / second label painter — **Reason:** LWC axis owner is the renderer; duplicate chrome.
- Storing future bars in ColumnarStore / DDR / engine — **Reason:** display-only; not market truth.
- New controllers for decoration or bottom label — **Reason:** ChartAdapter composition + existing owners suffice.

**Group B — encapsulated translation (not architectural debt):**

| Detail | Owner | Note |
|--------|-------|------|
| HTML `.peer-crosshair-guide` | ChartAdapter | When `time` is null; ADR-026 logical guide |
| Mid-visible-price Y for peer `setCrosshairPosition` | ChartAdapter | Local Y only; whitespace has no series value |
| Private decoration series + legend title filter | TimelineDecoration / legend chrome | LWC needs a series handle; not market data |
| `applyCrosshairTime` seam | TimelineDecoration | Positions native label without exposing series |

Future LWC Primitive API may replace HTML guide / mid-Y; do not chase now.

**Future ADR candidates (real debt only):**

- Global ChartAdapter destroy lifecycle (`_disposers` not guaranteed on every teardown path).
- Primitive migration for peer crosshair guide (replace HTML translation).
- Any remaining true duplicate ownership found in Phase 4 audit — not speculative modules.

**Consequences:** Modules: `web/ui/display-timeline.js`, `web/ui/timeline-decoration.js`, `web/chart-core.js`. Tests: `web/display_timeline_test.js`, `web/timeline_decoration_test.js`, crosshair/bottom-axis contracts. Phase 2 approved; Phase 4 ownership burn audits against this freeze.

---

## ADR-026 — Crosshair Empty-Space Sync

**Context:** Peer vertical crosshairs synced only via `param.time`. In empty/future space LWC sets `time` undefined while still providing `logical`, so peers were cleared while the hovered pane kept a native line.

**Decision:**

- Semantic payload: `{ logical, time? }` — **logical is primary**; time is optional metadata.
- **Never fabricate/extrapolate timestamps.**
- CrosshairController clears peers only when `logical` is missing — not when `time` is null.
- Hovered pane stays native LWC.
- ChartAdapter single entry `renderPeerCrosshair` / internal `applyPeerCrosshair`: `time` → `setCrosshairPosition` (local Y); else → logical guide (`logicalToCoordinate`, DOM `.peer-crosshair-guide` behind the adapter socket).
- No `CrosshairState` store; no foreign Y; TimeCamera / Scale / PaneLayout / Ruler unchanged.

**Rejected:** Fake time for `setCrosshairPosition`; HTML as a public API; controller-owned Y; second sync socket beside native apply.

**Consequences:** Modules: `crosshair-controller.js`, `interaction-controller.js`, `chart-core.js`. Tests: `crosshair_controller_test.js`, `interaction_controller_test.js`.

---

## ADR-025 — TradingView-style Ruler (complete)

**Context:** Phase 1 foundation used drag-release + time-required points + infinite H/V guides (looked like a blue cross). Empty/future space failed when `coordinateToTime` returned null.

**Decision (final):**

- **Anchors:** `{ logical, price, time? }` only — never screen `x/y`. ChartAdapter re-projects via `logicalToCoordinate` / `priceToCoordinate` on every render (pan/zoom/resize safe).
- **Two-click FSM:** `idle → armed → placing → finished`. 1st click = A, move = preview, 2nd click = B. `pointerUp` does **not** finish. `onCancel` (Esc / right-click) → `armed` (tool stays on).
- **Bars:** `abs(logicalB − logicalA)` only — never Δtime / TF (weekend/gap safe).
- **`RulerMetrics`:** pure numbers (`deltaPrice`, `%`, `bars`, `duration`, `ticks`). ChartAdapter owns tooltip HTML lifecycle.
- **Render:** finite rectangle (shade border) only — no infinite guides. Crosshair remains the infinite primitive.
- **Empty space:** `coordinateToLogical` + price-scale `y` required; `time` optional.

**Pipeline:** `ChartAdapter → InteractionController → RulerController → RulerMetrics → ChartAdapter(render)`.

**Rejected:** DrawingManager / EventBus; pixels in controller; bars from elapsed time; requiring `time`; DOM in RulerController; Volume line in Phase 1 tooltip.

**Consequences:** Debt **#91** ruler product slice closed for Measure v1. Modules: `ruler-controller.js`, `ruler-metrics.js`, IC, `chart-core.js`. Tests: `web/ruler_controller_test.js`.

---

## ADR-028 — TimeCamera Navigation Ownership (VIEW)

**Context:** Time Domain Audit showed the TF-switch “jump left / full empty” symptom is not a rendering bug. Navigation state is fragmented across ViewportManager pin/intent/restore, direct LWC `applyOptions` / `scrollToPosition`, range-only TimeCamera commits, and a wrong live-edge predicate that treats large future overhang as “pinned.” ADR-021 made TimeCamera the canonical range writer on paper; it did not yet make **navigation** (what the human is looking at) a first-class concept with one owner.

**Amends:** ADR-021 (ViewportManager may own capture-restore policy → demoted to translator). Does not change Crosshair (026), Decoration (027), or PaneLayout (023).

**Decision:**

### Laws (permanent)

1. **TimeframeController never decides where the camera goes. TimeCamera always decides.**
2. **Navigation never depends on timeframe density.** No `if (tf === '1D')` (or any TF) branches in navigation. Preserve meaning (time), not bar density.
3. **One camera write path only:** Application → TimeCamera → ChartAdapter **CameraCommit** → LWC. No second writers.

### What TimeCamera owns

Navigation semantics only — split SSOT:

| Piece | Fields | Meaning |
|-------|--------|---------|
| **ViewIntent** | `LIVE` \| `HISTORY` (future socket: `REPLAY`) | Why the user is looking |
| **ViewGeometry** | `centerTime`, `visibleBars`, `barSpacing`, `rightPadding` | What they see |

Derived LWC fields `{ visibleRange, barSpacing, rightOffset }` are outputs of CameraCommit — not competing SSOTs.

### What TimeCamera does **not** own

- Market data / bar indexing / `nearestLogicalForTime`
- Timeframe duration math for lookup
- Rendering / LWC calls
- Crosshair, decoration, layout, scale prefs

### Lifecycle

```
capture   → from latest committed camera state only (never mid-apply / inertia half-state)
propose   → navigation semantics (intent + geometry); may request a time→logical resolve
commit    → atomic CameraCommit via ChartAdapter
```

**Propose ≠ blind restore.** When exact `centerTime` has no bar, data resolves nearest logical; TimeCamera proposes valid geometry — it does not insist on an impossible restore.

### Data lookup boundary (mandatory)

```
TimeCamera requests centerTime
        │
        ▼
Data layer / ChartCompositor  →  nearestLogicalForTime(times, centerTime)
        │
        ▼
TimeCamera receives resolved logical
        │
        ▼
CameraCommit
```

TimeCamera never searches candles and never asks “what logical index is this?” of the store itself.

### CameraCommit (one transaction)

ChartAdapter applies navigation as **one** CameraCommit `{ visibleRange, barSpacing, rightOffset }` (rightOffset derived from tip + `rightPadding` when LIVE). The rest of the app must never treat separate `setBarSpacing` / `setVisibleLogicalRange` / `scrollToPosition` as public navigation operations. Internally LWC may need multiple calls; the application sees exactly one commit.

### ViewportManager

Translator / capture helper only. Must not own LIVE/HISTORY policy, must not clamp/sticky-decide TF navigation, must not write LWC camera directly (`applyOptions` spacing/offset, `scrollToPosition`). Phase D migrates; this ADR freezes the target.

**Rejected:**

- `NavigationManager` / new controllers / event buses
- TF-owned camera / density branches
- Preserving bare logical index across TF
- Unbounded `rightPadding` as market truth
- TimeCamera performing store/bar search
- Second camera write paths (including ViewportManager direct LWC)

**Consequences:** Constitution updated. Implementation = Phase D1 (shadow) → D2 (cutover) after ADR-029. Runtime unchanged until then. Offenders to retire: `isPinnedRight` false sticky, unbounded sticky offset, VM direct LWC writers, non-atomic range-only commits.

---

## ADR-029 — Timeframe Transition Protocol

**Context:** ADR-028 freezes navigation ownership. TF switching still needs an explicit protocol so LIVE sticky-edge and HISTORY center-anchor behave like TradingView without TF-specific code. Depends on ADR-028; does not invent a second owner.

**Decision:**

### Pipeline

```
TF click
  → TimeCamera.capture()                 # from latest committed state only
  → TimeframeController sets currentTf   # TF id only — no camera
  → prepareLiveTfHandoff + loadDashboard
  → paint new market data
  → DataResolve(centerTime → nearest logical) or tip logical if LIVE
  → TimeCamera.propose(ViewIntent + ViewGeometry + resolved logical)
  → ChartAdapter CameraCommit (atomic)
```

TimeframeController never chooses LIVE vs HISTORY, never sets range/offset/spacing.

### ViewIntent classification (hysteresis)

Let `tip` = last real logical index, `to` = committed visible `to`, `overhang = to - tip`, `SLACK = 1.5`.

- **LIVE** if `overhang >= -SLACK` (tip on screen or within slack left; future/right padding allowed).
- **HISTORY** if `to < tip - SLACK` (user clearly pulled tip off the right).

Do not treat large positive overhang alone as a reason to invent density-specific behavior — clamp handles void.

### LIVE propose

- Stick to **new** series tip (`to = newTip + pad`).
- Keep captured `visibleBars`, `barSpacing`, and `rightPadding` in **bars** (same pixel X if spacing unchanged).
- Window width: same `clampVisibleLogicalWidth` as wheel zoom (`MAX_VISIBLE_BARS` / 5000). Not 50–400. Not pad-50.
- Poison spacing only (&lt; min) → healthy 6. `from < 0` is not poison.
- Missing/invalid capture → Fresh LIVE. Valid LIVE seed → no layout-defer FreshLive.

### HISTORY propose

- Preserve `centerTime` (screen-center meaning).
- DataResolve → nearest logical on the **new** series.
- Center geometry on that logical; keep `visibleBars` / `barSpacing` (poison-sanitized).
- **Never** jump to live tip.
- User TF change + valid prior VIEW: same preserve as LIVE (`visibleBars` + `barSpacing`). Initial HISTORY fetch is sized to that VIEW; **the same limit** is used for `endTime` and the fetch (island stays centered). Invalid / no prior HISTORY geometry → 150 bars / spacing 6. Scroll chunk stays 3000. Caps: `MAX_VISIBLE` 5000 (camera), `MAX_STORE` 9000 (storage).

### Error / poison

| Case | Action |
|------|--------|
| Null / failed capture | Fresh LIVE: healthy spacing, `rightPadding: 0` |
| No bar for `centerTime` | Nearest logical (data layer) |
| Empty series | Fresh LIVE / no-op until data exists |
| Accordion / crushed spacing | LIVE and HISTORY: spacing &lt; min → 6; width cap `MAX_VISIBLE_BARS`. Invalid/no prior HISTORY geometry → 150/6 fallback (not a TF-switch reset). |

### Explicit non-goals

- No TF-specific branches
- No Crosshair / Decoration / PaneLayout redesign
- No TimeCamera bar indexing
- No `fitContent` / `scrollToRealTime` on the live TF path

**Rejected:** Left-edge anchor; preserving logical index across TF; Sticky Live Edge without overhang clamp; ViewportManager owning transition policy; blind `restore()` that cannot propose nearest.

**Consequences:** Protocol ready for Phase D1/D2. Modules affected at implement time: `time-camera.js`, `viewport-manager.js` (demote), `timeframe-controller.js` / `boot.js` / `chart-compositor.js` (wire propose after paint), `chart-core.js` (CameraCommit). Tests: intent classification, clamp, nearest-bar helper (outside TimeCamera), TF contract (single write path).

---

## ADR-030 — Timestamp units without magnitude inference (#83)

**Context:** `ts < 1e12` guessed seconds vs milliseconds. Pre-2001 Unix **ms** (`730944000000`) is still `< 1e12`, so the heuristic multiplied it into year ~25132. Dual domains (Go ms vs LWC sec vs camera ms) are real and must stay explicit.

**Decision:** One unit per layer; convert only with named primitives (`ChartTimeSec`, `secToMs`, `msToChartSec`). Never inspect magnitude. Keep camera geometry in milliseconds.

**Rejected:**
- A new threshold (e.g. `1e11`) — **Reason:** same class of landmine.
- Collapsing camera keys to seconds — **Reason:** geometry/search already keyed in ms; F5b/F5c are explicit crossings.
- Sweeping inactive `app.legacy.js` / comments in the same pass — **Reason:** not on the live data path.

**Consequences:** Debt #83 closed (`TS_CONTRACT_CLEAN`). Do not reopen for leftover comments. Chart/camera layout and SQLite remain frozen.

---

## ADR-031 — Native Binance timeframe catalog + persistence class

**Context:** Live Frames and WS kline streams were a copied 10-TF list. The UI advertised `2h` and `2m` as if they were live Binance intervals. `2m` is not sold by USD-M klines. Derived / seconds / ticks were menu sockets with no builder. Persisting every TF equally would duplicate 1m into SQLite.

**Decision:** One static catalog in `exchange/timeframe_catalog.go`. Project-supported native USD-M klines:

`1m 3m 5m 15m 30m 1h 2h 4h 6h 8h 12h 1d 1w 1M`

Binance also sells `3d`. This project does **not** support it: epoch-floor 3d is not Binance’s 3d grid (phase offset + historical realignments). Re-add only with a Binance-observed 3d boundary chapter.

Live chart also includes derived views `2m←1m`, `10m←5m`, `45m←15m`, `3h←1h` (TF-B) and live `1s` from aggTrade (MICRO-1): RAM Frame, no SQLite, no REST. Persistence:

```text
NATIVE_BINANCE  → durable historical_klines (Binance authority)
DERIVED timebars → reconstructable view; no SQLite source of truth
1s (aggTrade)   → micro_klines (24h, sparse, same PersistenceQueue; not historical_klines / archive_gaps)
                 + bounded RAM (9000) hydrated from latest micro rows on boot
SECONDS 5s–45s / TICKS → catalog placeholders until derived from 1s / tick bars
```

WS kline subscriptions stay native-only. Combined WS also carries `@aggTrade` for the 1s builder only. Live-chart allow-list = native ∪ `{2m,10m,45m,3h,1s}`. Forming derived updates replace the same parent bucket; child close requires distinct closed parents.

Tick contract: **1 tick = 1 `aggTrade` event** (tick bars not implemented).

**Rejected:**
- Persist derived 2m / 10m / 45m / 3h — **Reason:** no new market information; reconstruct from parent.
- Persist seconds/ticks in `historical_klines` — **Reason:** 60× 1m (and worse); RAM rings later.
- Timeframe registry / service / lazy Frame factory — **Reason:** deletes duplicated lists; does not own runtime.
- Enabling tick bars and 5s–45s in this slice — **Reason:** 1s is the primitive; others derive after it is proven.
- Injecting synthetic child `WsTick` into `routeTick` — **Reason:** would trip native tip-gap REST on a non-exchange interval.
- Keeping native `3d` on the generic fixed-duration grid — **Reason:** Binance 3d is not Unix-epoch floor (live phase + 2019/2023 seams); unused TF poisoned Master timeline health.

**Consequences:** Native `2h 6h 8h 12h` boot and subscribe like other natives. `3d` is out of the catalog (no Frame, no WS, no menu). Live-chart allow-list = native ∪ `{2m,10m,45m,3h,1s}`. `EnsureHistoryWindow` / `historical_klines` / heal / archive stay native-only. Closed 1s persists to `micro_klines` via the same PersistenceQueue (MICRO-2A); it never writes `archive_gaps` or participates in Master continuity. Derived `/api/history` folds the parent window. Camera unchanged.

MICRO-1.1: FE live gap heal (`appendTick` 1.5× interval → `fe_gapDetected`) runs only when `requiresDenseTimeContinuity(tf)` is true (native + derived). Seconds/ticks never treat a skipped timestamp as a data hole. Do not special-case `"1s"`.

---

