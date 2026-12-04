# Navigator N3.0 — Live Closed-Bar Integration Audit

**Status:** audit only. No implementation. N3.1 is not authorized.

**Baseline (verified 2026-12-04):**

| Item | Value |
|------|--------|
| Branch | `2026-07-06-puvo` |
| HEAD / origin | `7d5b515` (`Record Navigator N2.1 freeze hash 0c1013f.`) |
| N2 freeze | `5f9591e` (ancestor of HEAD) |
| N2.1 freeze | `0c1013f` (ancestor of HEAD) |
| Freeze record | `7d5b515` |

Parked working-tree changes (Star, drawing-sync, Step 2, MCP rule, and related tests) were left untouched. This file is the only authorized write.

Legend: **Fact** = source-backed. **Inference** = reasonable from source, not proven by a live run. **Open** = product or N3.1 decision.

---

## 1. Verified data flows

### 1.1 Live path (ticks → Frame → HistoryBus)

**Fact.** Canonical live ingest is not `TickLiveCh`. It is:

`Runtime.routeTick` (`market/runtime.go`) → `applyTick` → `Frame.UpdateKlineTick` (`market/frame.go`) → `evalTick` → `evaluateTickLocked` (`market/streaming.go`) → `runDAGShadowLocked` (`market/dag_shadow.go`) → `DAGRunner.TickUpdate` (`core/runner.go`).

After `UpdateKlineTick` returns, `applyTick` fires `onKlineBar` (dashboard `RouteChartTick` with `frame.DAGTickFrame()` = **current** `bus.Cur`, including forming) then `UpdateIndicators()` which is an empty method (`frame.go`). Derived TFs fan out via `fanoutDerived`.

**Fact.** `TickLiveCh` / `Runtime.Run` / `handleLiveTick` / `syncMTFState` are a **separate** ChartOnly-frozen loop. Nothing in the repo **sends** to `TickLiveCh`. Default `ENGINE_MODE` is ChartOnly (`market/engine_mode.go`); `main.go` does not start `Runtime.Run`. `SeedClosedBarTelemetry` calls `syncMTFState` **once** after boot. Live HTF navigator refresh via `WalkForwardMTFTracker.Update` is therefore not on the tick path in ChartOnly. Debt #37 already notes `TickLiveCh` frozen.

**Fact — forming vs close.**

- WS `tick.IsClosed` is Binance `k.x`. It is passed into `UpdateKlineTick` unchanged.
- Forming updates overwrite the last kline when `OpenTime` matches and call `evalTick(..., isClosed=false)`.
- `DAGRunner.TickUpdate`: Restore → node `Update` on `Cur`. **If `!isClosed`, return.** No `SaveState`, no `Hist.PushFrame`, no `Advance`. Forming values live only on `Cur`.
- On `isClosed=true`: SaveState, `Hist.PushFrame(cur)`, `Hist.Advance()`. That is when HistoryBus gains the bar.

**Fact — when `lastCommittedOpenTime` changes** (`UpdateKlineTick`):

1. First bar, `isClosed`.
2. Same `OpenTime` overwrite, `isClosed`.
3. New `OpenTime` greater than last: if the previous bar was **not** already `lastCommittedOpenTime`, Frame **implicitly** `evalTick(last, true)` and sets `lastCommittedOpenTime = last.OpenTime` **before** appending the new bar. Then it evaluates the new bar with the incoming `isClosed`.
4. New bar `isClosed` also advances `lastCommittedOpenTime` to the new open.

Out-of-order earlier `OpenTime` is dropped.

**Fact.** Frame fills missing `CloseTime` at ingest: if `CloseTime <= 0` and `OpenTime > 0`, `data.BarCloseTimeMs(OpenTime, timeframe)` (`UpdateKlineTick`). CloseTime==0 after that is rare on native frames with a known interval.

**Safe Navigator consumption point (fact + inference).** After `UpdateKlineTick` returns **and** `lastCommittedOpenTime` advanced (explicit `k.x` or implicit previous-bar commit), that closed kline is in `a.klines` and the corresponding DAG slot values are already in `bus.Hist` (same lock, `evaluateTickLocked` runs before the function returns). `onKlineBar` is later; Navigator must not wait on it. Do **not** put `NavigatorEngine` inside `evalTick`.

**Correction vs a naive “routeTick → HistoryBus slots” story:** HistoryBus is updated inside `UpdateKlineTick`, not by `TickLiveCh`. A future closed-bar notify belongs on `Runtime.applyTick` (or a sibling after `UpdateKlineTick` when commit happened), not in `Run()`.

### 1.2 REST path (`/api/state` → N2.1)

**Fact.** Dashboard Navigator fetch: `web/boot.js` `loadDashboard` → `API.fetchLiveState({ navigatorsOnly: true })` → `GET /api/state?navigators=1&limit=0` (`web/api.js`).

Call chain (`server/webserver.go`):

1. `navigators=1` forces `candleLimit=0`, `tailPoll=false`.
2. `buildMarketState` → `buildNavigatorOnlyState`.
3. `displayLimit <= 0` → `defaultStateCandleLimit` (**3000**).
4. `loadLiveKlinesFromRAM(spec, 3000)` → `want = 3000 + IndicatorWarmupBars(300)` then **capped** at `LiveKlineRAMCap` (**3000**) → `Frame.GetKlinesTail(want)`.
5. `historyWarmupTrim(got=3000, requested=3000, warmup=300)` returns **0** because `got < requested+warmup`. The advertised 300-bar warmup **does not drop** bars on a full RAM tail.
6. `market.ExtractDAGNavigatorSeries(klines, GetRSXSettings())` → `ReplayDAGKlines` → `ReplayClosedBars` → `TickUpdate(..., isClosed=true)` on **every** kline including a forming tip.
7. `buildNavigatorsFromSeries` → `BuildAllNavigators` → N2.1 `navCache.resolve`.

**Fact.** Lightweight `/api/state` tail polls (`limit ≤ 20`) skip Navigator. `navigators=1` is **not** a tail poll.

**Fact.** `GetKlinesTail` copies the last N klines **including a forming tip**. It does **not** use `lastCommittedOpenTime`. Forming exclusion happens later in `EligibleClosedNavigatorKlines`.

**Fact — repeated DAG extract.** Every `navigators=1` request re-runs `ExtractDAGNavigatorSeries` on the current tail. There is no “closed series unchanged → skip extract” gate. N2.1 may **hit** the layer cache (same fingerprint) but the **oscillator series is still fully replayed** (OPEN_DEBTS #64). `loadDashboard` runs on boot, TF change, return-to-live, and related hydrations — not on every WS tick. **Inference:** operators who reload or switch TF re-pay the full extract; ordinary live ticks do not hit this path. There is no other JS `navigatorsOnly` caller besides `boot.js` + `api.js`.

**Fact.** Full (non-tail, non-navigatorsOnly) `/api/state` with `candleLimit > 20` also ExtractDAG + BuildAllNavigators. Chart metadata polls that stay at tail size skip it.

---

## 2. Closed-bar boundary and alignment

Owners:

| Mechanism | Owner | Predicate |
|-----------|--------|-----------|
| Exchange finalize | Binance `k.x` / `tick.IsClosed` | WS fact |
| Frame commit / Hist | `lastCommittedOpenTime` | `isClosed` or implicit previous-bar commit |
| Replay / Cap split | `splitLiveTail` | `data.IsFormingCloseTime` |
| Navigator Cap | `EligibleClosedNavigatorKlines` | same Cap |
| Demand closed tail | `closedKlinesTailLocked` | drop last if `OpenTime != lastCommittedOpenTime` |

**Fact.** Cap (`data/bar_lifecycle.go`): forming iff `CloseTime > 0 && nowMs <= CloseTime`. **CloseTime == 0 is closed.** Do not change that convention.

**They do not always agree.**

1. **isClosed vs Cap.** Frame can commit on `k.x` while `now <= CloseTime` (exchange closed a few ms early). Navigator Cap would still drop that last bar until `now > CloseTime`. Conversely Frame can keep a bar uncommitted (`isClosed=false`) after Cap would treat it closed (`now > CloseTime`) until the next open triggers implicit commit.
2. **`closedKlinesTailLocked` vs Cap.** Drops forming by **commit pointer**, not Cap. A committed last bar with future CloseTime stays in the demand tail; Navigator would still drop it.
3. **`splitLiveTail` vs lastCommitted.** Warmup/replay uses Cap; live ingest uses `isClosed`. ADR-016 documents this as the intended live lifecycle; Navigator N2 independently uses Cap on whatever series it is given.
4. **REST extract vs Cap.** `ReplayDAGKlines` treats the forming tip as **closed** for RSX/Wozduh, then `closedNavigatorInputs` drops the last kline and `alignOscToKlines` trims osc to the Cap-closed length. Oscillator **identity** for N2.1 is the trimmed closed series, but extract **computed** one extra closed tick. Wasteful, not a Cap disagreement after trim.

**Authoritative closed-bar boundary for Navigator** remains N2 Cap on the series handed to `BuildAllNavigators`. Frame’s authoritative **commit** boundary for HistoryBus is `lastCommittedOpenTime` / `isClosed`.

**N3.1 implication (inference).** A live notify must build the series the same way N2.1 already does: take Frame klines (prefer `closedKlinesTailLocked` so Hist and price share commit), then **still** run `EligibleClosedNavigatorKlines` so Cap identity is unchanged. If Cap drops the last committed bar, wait until Cap agrees (or notify again when `now > CloseTime`). Do not feed Hist’s newest bar as Navigator-eligible while Cap says forming.

---

## 3. HistoryBus: SlotJurikRSX and SlotWozduhVolRsiEma5

**Fact.** Live DAG: `initDAGShadowLocked` → `newDAGRunnerMasked(dagHistoryCap=1024, ...)`. `Hist` is `core.HistoryBus` on that bus. Access today: unexported `Frame.dagHistoryLocked()` (`market/rsx_tv_facts.go`). `ExtractDAGNavigatorSeries` does **not** read live Hist; it allocates a **new** runner via `ReplayDAGKlines`.

**Fact.** Slots used by Navigator (`market/dag_navigator_series.go`): `core.SlotJurikRSX`, `core.SlotWozduhVolRsiEma5`. Oldest-first via `hist.Get(slot, lookback)` with lookback 1 = newest **committed**.

**Fact.** Hist **does not** contain the forming tip. `Count()` is committed DAG closes, ring cap 1024. After cap fill, oldest committed values are evicted; Frame klines can still hold 3000 (`LiveKlineRAMCap`) / 9000 (`MicroKlineRAMCap` on 1s).

**Fact.** 1:1 alignment with **all** Frame klines is false. Alignment is 1:1 with the **newest `min(Hist.Count, closed-klines)`** bars **if** every closed ingest Advanced once (true on the live `isClosed` / implicit-commit path). Older klines have no Hist. There are **no timestamps** on Hist; OpenTime alignment must use the closed kline tail of the same length.

**Fact — demand-gated values.**

- `wozduhInternalMask()` returns **0**. Live Wozduh runs only for WS plot demand (`SetWozduhDemand`). `WozduhBitVolRsiEma5` off → `SlotWozduhVolRsiEma5` is not written; `PushFrame` copies `Cur` (NaN/stale).
- RSX: `ApplyActive(NeedRSXCore)` from DAG-DEMAND. Inactive node writes NaN to Cur, then Hist. ChartOnly `rsxInternalMask()` is 0 unless strategies.
- REST `ReplayDAGKlines` uses **compute-all** Wozduh and an active RSX node. Live Hist ≠ REST extract when plots are off.

**Fact.** After a closed `TickUpdate`, if the node was **active** for that slot, the new close is in Hist before `UpdateKlineTick` returns. If the node was inactive, Hist still advances a frame of NaNs. Navigator notification would “see” a bar without a usable oscillator.

**Missing capability (not a second pipeline):**

1. **Length:** live Hist cannot supply a 3000-bar oscillator series. Canonical live window is at most **1024** committed bars (power-of-two ring).
2. **Demand:** live Hist does not guarantee RSX/Wozduh values unless plot (or a future Navigator) demand is on.
3. **Export:** no public Frame API copies closed slot series; `dagHistoryLocked` is internal. N3.1 needs a thin reader (copy oldest-first for `Count()`), not a new HistoryBus.
4. **Timestamps / generation:** Hist has no OpenTime, no `RSXSettingsGeneration`. Osc identity already uses `navigatorOscGeneration` from global `RSXSettingsGeneration()` (`trendline_navigator.go`). Settings apply still rebuilds the live DAG separately.

**Smallest existing consumption path:** closed kline tail (`closedKlinesTailLocked` / Cap) + `histSlotSeriesOldestFirst(dagHistoryLocked(), slot, n)` with `n = hist.Count()`, then `closedNavigatorInputs` / `BuildAllNavigators` / existing N2.1 resolver. Do **not** call `ReplayDAGKlines` on the live notify.

Price Navigator does not need Hist at all (OHLC from klines).

---

## 4. Timeframe demand and Navigator settings

**Fact.** DAG-DEMAND (`recomputeAnalyticalDemand`) is **WS plot** demand: `SetRSXDemand` / `SetWozduhDemand` on the Frame for that `tfID`. Unused TFs with no client plots keep RSX inactive and Wozduh mask 0. It is **not** Navigator demand.

**Fact.** Navigator settings live on `DashboardServer.liveNavigators` (`getLiveNavigatorPanes` / POST `/api/settings/navigators`). Defaults: **price pane only**, Long/Med/Short 60/30/10, no HTF `Periods` (`market/navigator_defaults.go`). `BindMaster` / POST sync to `Runtime.SetNavigatorPanes` (MTF tracker only).

**Fact.** Settings **can** change while the stream runs (POST). That changes pane enablement, lengths, momentum, and `Periods`. It does **not** register DAG-DEMAND. N2.1 stream keys change via `navigatorLayerSpecDigest` / `oscGen`.

**Fact.** REST Navigator is computed for the **requested chart TF** (`spec.ID` / Binance interval Frame), not for every native TF. Boot Frames: all `NativeBinanceIDs()` (1m…1M) plus derived + live seconds (`AttachLiveSecondFrames`). Polling 1s–45s Navigator happens only if the dashboard hydrates that TF. There is **no** always-on 15m Navigator compute today.

**Open — who owns future live Navigator demand.**

Do not choose in this audit:

- **A.** Enabled dashboard panes on the visible TF(s) only (matches current REST).
- **B.** Always-on trading TF (e.g. 15m) regardless of panes.
- **C.** Union of extra-chart panes.

**Preserve:** zero DAG compute on unused TFs. If N3.1 notifies every native close, that would **create** Navigator demand the dashboard never had. If N3.1 notifies only TFs with enabled Navigator panes, unused 1s–45s stay at zero **if** those panes stay off.

**Inference.** Live oscillator Navigator requires **or-ing Navigator pane sources into Frame RSX/Wozduh demand** on that TF. That is a real consumer of DAG-DEMAND, not a second indicator pipeline. Product must say whether Price-only live is enough for N3.1.

---

## 5. HTF provider lifecycle

**Fact.** REST Navigator HTF (`loadNavigatorHTFData` in `trendline_navigator.go`): for price pane `Periods` only; skip same interval; `htf.GetKlines(symbol, period, startMs)` fills/refreshes cache from SQLite (`exchange/htf_provider.go`); then `GetCandlesStrictlyBefore(symbol, period, maxTimeSec)` with `maxTimeSec` from last **eligible closed** chart bar (`CloseTime/1000` or `OpenTime/1000`); then Cap + clip to chart `startMs`; `PinKlines`. Empty strict-before → no HTF facts (N2). `GetCandlesStrictlyBefore` does **not** load DB; missing cache → nil.

**Fact.** HTF CloseTime==0: provider synthesizes close from interval for the **strict-before filter only**; raw klines keep CloseTime 0. Cap still treats 0 as closed.

**Fact.** Live tracker (`WalkForwardMTFTracker`): built only if `CollectWalkForwardMTFPeriods` is non-empty (price `Periods`). `Prefetch` = `GetKlines` + `PinKlines`. `Update` uses `GetCandlesStrictlyBefore` then `BuildHTFNavigatorLayer` (N2.1, price source, **empty oscGen**). In ChartOnly this Update is **not** per closed LTF bar (see §1.1). Default panes have **no Periods** → tracker is nil.

**Fact.** HTF-on-RSX/Wozduh remains empty (`mergeHTFNavigatorLayers` / `buildHTFNavigatorLayerIdentified`). Do not add in N3.0/N3.1.

**N3.1 (inference).** A closed-bar notify that calls existing `BuildAllNavigators` reuses REST HTF fill (`GetKlines` then strict-before). That preserves strict-before without the tracker. Tracker is a **parallel** HTF geometry publisher onto `Frame.mtfStates` for scoring/UI, not the N2.1 cache owner. Do not treat tracker state as Navigator SSOT.

**Open.** Whether `GetKlines` on every LTF close is acceptable (SQLite) vs refresh HTF cache only when HTF close crossed. Existing REST already `GetKlines`s per dashboard Navigator request.

---

## 6. N2.1 identity vs REST window vs Frame history

**Fact.** N2.1 stream key: `symbol|interval|source|layer|digest|oscGen` (`navigator_cache.go`). Fingerprint: FNV of **n + every bar’s OpenTime + H/L/C** of the series **passed into** `resolve`. Prefix-continuity: same key + exact one-bar prefix of that series → `Update`; otherwise `Execute`.

**Fact.** REST series is `GetKlinesTail` up to 3000 (including forming), then Cap drop, warmup trim usually 0. It is **not** Frame’s full in-RAM series when Frame is longer (1s cap 9000). It is **not** SQLite history. Boot Frame starts at `FrameBootKlineLimit` 400 then grows to RAM cap.

**Fact.** Same N2.1 key with a **different window** (3000 vs 1024 vs 400) is a different fingerprint and length → **Execute**, not Update. Sliding the left edge (trim, cap eviction, heal) that is not a single right append also Execute. N2.1 will not “reuse retained state” across window policy changes.

**Inference.** Live notify **must pick a stable window** and REST must **pack that same canonical series** (clip for the chart after cache). If REST keeps fingerprinting a 3000-bar extract while live retains 1024, every poll Execute-misses the live stream (or worse, a 3000-bar Execute evicts the 1024 stream under LRU).

**Do not** treat Frame full history and REST tail as interchangeable. **Do not** weaken full-series identity.

**Open.** Canonical live window length: Hist 1024 vs keep REST 3000 via continued extract (defeats N3.1) vs grow DAG Hist (new capacity — out of N3.0; would be a separate debt, not a second bus).

---

## 7. Cache cardinality (LRU 48)

**Fact.** Global `navigatorCacheMax = 48` streams. Evict LRU on insert of a new key. Dimensions: symbol (process is one), interval, source (Price/RSX/Wozduh), layer (long/medium/short), spec digest (len/style/trend/momentum/hold), oscGen (0 for price; `RSXSettingsGeneration` for osc). HTF layers use **interval = HTF period**, source Price, oscGen 0.

**Concrete counts (default panes, one chart TF, no HTF Periods):** 3 streams (price long/med/short). Comfortable.

**If all three sources enabled on one TF:** 9 streams.

**If N extra HTF periods on price, three layers each:** +3N. Example: 4 HTF TFs → 12 HTF + 3 LTF price = 15.

**If live notify runs every native TF with default price-only:** 14 native × 3 layers = **42** streams. Plus derived/seconds if included. **48 is tight:** one settings digest change or HTF period set, or a second symbol (not current), evicts cold TFs. 1s–45s + native would exceed 48 immediately.

**Settings POST** that changes digest creates **new** keys; old keys remain until LRU eviction (stale engines). oscGen bump on RSX apply creates new osc keys.

**Do not** change cache ownership or 48 in N3.1. Demand policy (§4) is the eviction control: notifying unused TFs is what fills the LRU.

---

## 8. Proposed N3.1 join point (design, not implemented)

Intended split is **feasible with adjustments**, not as a drop-in of “read Hist for the REST 3000-bar series”.

| Layer | Role |
|-------|------|
| Frame | Authoritative klines + existing DAG/Hist. No NavigatorEngine in `evalTick`. Snapshot/Restore unchanged. |
| Runtime | After `UpdateKlineTick`, if a **Navigator-eligible** close occurred (commit **and** Cap), notify existing market owner for **demanded** TFs only. |
| market Navigator | `EligibleClosedNavigatorKlines` + aligned RSX/Wozduh from **live Hist** (or empty if pane is price-only) → existing `BuildAllNavigators` / N2.1 `resolve`. |
| server/REST | Read canonical DTOs; clip/pack. **Do not** `ExtractDAGNavigatorSeries` on ordinary `navigators=1` once a canonical snapshot exists. |

**Smallest necessary adjustments (still N3.1, not done):**

1. Notify from `applyTick` after Hist commit — **not** `evalTick`, **not** `TickLiveCh` (dead in ChartOnly).
2. Canonical series window = Cap-closed prefix of length `min(closedKlines, Hist.Count)` for osc panes; price-only may use Cap-closed klines up to RAM cap **but then fingerprint ≠ osc series** — keep **one** window for all sources in a BuildAll call (today REST already shares one kline slice). Practical cap: **1024** unless Hist grows.
3. Export a Hist tail reader; do not ReplayDAG.
4. Join Navigator pane enablement into DAG-DEMAND on that TF, or accept Price-only live facts.
5. Cap vs `k.x`: notify when Cap-eligible, possibly deferred from exchange close.
6. REST packs cache; stop per-poll extract (that **is** the N3.1 win). Heal/rebuild remains a later chapter (N3.2).

**Feasible without a new data owner:** yes, if N3.1 uses the existing Frame Hist + existing N2.1 cache as canonical facts. **Not** feasible without a new owner if the requirement is “identical 3000-bar REST extract on every poll” **and** “no ReplayDAG”. Those conflict until Hist cap or accepted shorter identity.

---

## 9. Blockers, questions, approval

### Confirmed blockers / limits (facts)

| ID | Item |
|----|------|
| B1 | Live Hist cap **1024** vs REST tail **3000** → different N2.1 identity if mixed. |
| B2 | Oscillator Hist values **demand-gated**; REST extract is compute-all. |
| B3 | No exported Hist series reader. |
| B4 | `TickLiveCh` / `Run` is not a live join point under ChartOnly. |
| B5 | Cap vs `isClosed` / `lastCommittedOpenTime` can disagree on the last bar. |
| B6 | LRU 48 vs all-TF notify. |
| B7 | `ReplayDAGKlines` on REST still treats forming as closed before Cap trim. |

### Unresolved questions (product / N3.1)

| ID | Question |
|----|----------|
| Q1 | Live Navigator demand owner: visible panes vs always-on trading TF vs extra charts? |
| Q2 | Canonical window: accept 1024, or authorize DAG Hist growth (separate from N2.1 LRU)? |
| Q3 | N3.1 Price-only first, oscillator panes after demand OR? |
| Q4 | Defer notify until Cap, or use Frame commit and live with Cap drop (no-op Build)? |
| Q5 | HTF: rely on `BuildAllNavigators` `GetKlines` per notify vs tracker (tracker is not ChartOnly-live today)? |

### Decisions requiring approval before N3.1

1. Join point: **`Runtime.applyTick` after closed Hist commit**, existing `BuildAllNavigators` / N2.1, REST pack-only.
2. Demand policy (Q1) — **must not** notify unused 1s–45s by default.
3. Window policy (Q2) — **must not** fingerprint two different lengths for the same stream.
4. Oscillator live Hist requires DAG-DEMAND extension (Q3).
5. No NavigatorEngine in Frame.evalTick. No second DAG/Hist/cache. No HTF-on-oscillator. No CloseTime==0 change.

---

## Corrections relative to a simpler N3 brief

- Live chain is `routeTick` → `applyTick` → `UpdateKlineTick`; **not** `TickLiveCh`. ChartOnly never runs `Runtime.Run`.
- `UpdateIndicators` is a no-op; DAG **is** the live indicator owner inside `evalTick`.
- DAG-DEMAND is **plots**, not Navigator. Default live Navigator is **price-only**.
- REST `navigators=1` always ExtractDAG; N2.1 hit does not skip extract. Polling is hydration-driven, not per tick.
- Warmup 300 is **not** applied on a 3000-bar RAM tail (`historyWarmupTrim`).
- Walk-forward HTF tracker is not the REST/N2.1 HTF path and is not per-tick in ChartOnly.
- Implicit previous-bar commit is a second Hist-advance path besides `k.x`.
- Growing DAG Hist or LRU is **not** required to start N3.1 if the canonical window and TF demand stay small.

N3.1 must not start until this audit is reviewed and explicitly approved.
