# MEMORY — Documentation Index

**Index only (Core 6.1).** Not an architecture or rules SSOT.  
Prefer [`README.md`](README.md) as the entry point.

**Agents:** maintain SSOTs after meaningful work. **save** / **accepted** / **freeze**
are shortcuts, not required. Role rule owns routing. Index only here.

## Read order

Default (always / start here):

1. `.cursor/rules/jeweler-protocol.mdc` — laws
2. `.cursor/rules/senior-quant-architect.mdc` — role + memory routing
3. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — current system
4. [`docs/OPEN_DEBTS.md`](docs/OPEN_DEBTS.md) — NEXT / backlog
5. This file — snapshot pointers only

On request / only when the task needs them:

- [`docs/DECISIONS.md`](docs/DECISIONS.md) — why a choice exists
- [`docs/HISTORY.md`](docs/HISTORY.md) — completed phases
- [`docs/WORKING_SET_CONTRACT.md`](docs/WORKING_SET_CONTRACT.md) — VIEW ↔ store ↔ paint law
- [`docs/CACHE_LIFETIME_CONTRACT.md`](docs/CACHE_LIFETIME_CONTRACT.md) — lifetime law
- Other closed `WORKING_SET_*` / `TRACK_B_*` / acceptance/evidence files — [`docs/archive/`](docs/archive/) (not default reading)

## Snapshot

| Item | Value |
|------|-------|
| Data plane | Core 5.0 Phases A–G ✅ |
| Docs | Core 6.0/6.1 + **#69A/69C** + **#80/#81 Timeline Publish Gate** ✅ |
| Default mode | `ENGINE_MODE=ChartOnly` |
| Packages | `market/` (state), `decision/` (research opinion), `strategy/` = beacon |
| Import DAG | live `exchange → market → server/web`; research `forecast → decision → decisionresearch` |
| Timestamp | **#83 PASS** — tag `TS_CONTRACT_CLEAN` (Go A–D+E2, FE F2/F3/F5a–F5f) |
| Chart | **Frozen** — `CHART_FROZEN` + HISTORY-IDLE-PUMP-1 ✅ + **WOZDUH-X-AND-CAMERA-LEAK-1** + **WOZDUH-TIME-INDEX-PIN-1** accepted. **HISTORY-ZOOM-OUT-EDGE-1 parked.** **PRICE-SERIES-STYLE-1.1** `71c929b`. |
| Chapter close | Frozen only after commit and push, with local HEAD equal to origin. The order lives in the role rule. |
| NEXT | **Navigator N3.1 ✅ frozen `df752c4`.** N2.1 `0c1013f`, N2 `8169d0c`. **N3.2 unauthorized.** **Navigator historical island + Visual V1 frozen `757b725`.** Native 1m/3m/5m/15m/30m/1h. **10m/45m excluded.** **STAR-LENS-STARTUP-VISIBILITY-1 frozen `aaa6d98`.** **Historical Navigation V2 deferred** (`docs/NAVIGATOR_HISTORICAL_V2_PREFETCH_AUDIT.md`). **Navigator 1s historical island frozen `5a65503`.** **5s–45s derived island frozen `967d4a6`.** **2h–1d native island + HTF archive prefix frozen `dac164d`.** **CHROME-ZOOM-STACK-OWNER-1 frozen (SHA after push).** **Indicator Menu Chapter 1 + 15m overlay/eye/settings remain in working tree (not frozen).** **NEXT: Chapter 2 MTF Period selector; extra-chart overlay; 1w/1M audit.** **N3.2 unauthorized.** No 1s/N3.2/V2 auto-start. Gate `docs/NAVIGATOR_HISTORICAL_BOOTSTRAP_AUDIT.md`. Outstanding: extra-chart overlay; RSX/Wozduh live. Oscillator live not wired. **M3** persist. **MTF-5 frozen `e0630e7`.** **MTF-4 frozen `e9a483a`.** MTF-UX-1 frozen `d605e0b`. M2-E frozen `32ae2c5`. Step 4 frozen `224a8b5`. Step 3 overlay `e4ce3f5`. Primary candle gaps `d90fe4d`. Step 2 extra stale series + primary TF replace remain in working tree. Step 1 `0e0c4b2`. M2-A `f8c4f0a`. M4 `9dfd93f`. **TOOL-DOCK-SHELL-V1 frozen `a69b54a`.** **TOP-TOOLBAR-CLEANUP-V1 frozen `c3d8493`.** **POPULATION-OVERLAY-PERFORMANCE-V1 frozen `18609b1`.** **RESPONSIVE-HISTOGRAM-V2 frozen `1399186`.** Discovery join `72f653c3cbf51a22cd9c3ae2bc555e9535a845f709a696ee9d1bdab1977adb8b` stays empty of named regions. Matrix digest `8c08c2a643023ee04985d2e5fed6d1cbbf285a4148e216681088f4ec49c3ec8a`. Schema 3 stays `934e2e0d584297b50f199cd102511f6ecfb93a034ce94d9b27d6046675d8eee7`. Excursion timing frozen (digest `8ca97eed20854c0503630f4880dd675f323ccca0eb6a883071e191af8bc08bd1`). Certified **PricePath** `1317724`. **RSX-COMPUTE-DEDUP-AUDIT** before the next RSX research-engine use. Chart polish parked. DATA-1B is ledger. TP-STOP-FACT-GAP-1 stays on the Brain-3 ledger. |
| RSX | **RSX-TV-ONE-BRAIN-1 frozen** `4688160`. **MARKET-RSX-PARITY-1 closed.** **FEATURE-TAPE-RSX-REGEN-1 closed.** **RESEARCH-DATASET-1 frozen** `f311203`. **VALIDATION-PLAN-1 frozen** `0737c59`. **OOF-MATRIX-1 frozen** `d749042`. **MODEL-FIT-1 frozen** `0d60270`+`29cb928`. **CALIBRATION-1 frozen** `4c8c08e`+`b550613`. **RANK-1 frozen** `cc49528`. **RECIPE-FREEZE-1 frozen** `c2d278a`. **FINAL-MODEL-FIT-1 frozen** `9cb03f5`. **FORECAST-BUNDLE-1 frozen** `a9e1228`. **OOF-FORECAST-EVIDENCE-1 frozen** `124f273`. **DECISION-VALIDATION-PLAN-1 frozen** `a0da055`. **DECISION-CONTRACT-1 frozen** `b7a76b4`. **DECISION-RESEARCH-1 frozen** `789ddcd`. Do not reopen RSX unless regression. |
| Wozduh | **WOZDUH-WIRE-1 / ACTIVE-1A / ACTIVE-1B frozen.** **WOZDUH-NUMERIC-NAMES-1** `4cb5bdc`. **WOZDUH-VOLCROSS-REMOVE-1** `b7202ab`. **WOZDUH-COLOR-OVERRIDES-1** `1c7ae3d`. **WOZDUH-STYLE-SECTION-1** `b55b64f`. **CHANNEL-SPLIT-FILLS-1** `a02aa98`. **WOZDUH-PANE-AUTOSCALE-OWNER-1** `1a409e9`. **HYDRATION-OWNERSHIP-1** `c254253`. **CROSSHAIR-PANE-HOST-1** `87fd5a8`. **RSX-PANE-AUTOSCALE-OWNER-1** `01e2a7d`. **WOZDUH-CROSSOVER-PAINT-1 frozen** `a3cab92`. **WOZDUH-FAMILY-EYE-1 frozen** `b9ae83b`. |

Update the owning SSOT file — do not duplicate content here.
