# Navigator N3.0.1 — Live Stream and History Continuity Contract Audit

**Status:** audit only. No implementation. N3.1 is not authorized.

**Baseline (verified 2026-12-04):**

| Item | Value |
|------|--------|
| Branch | `2026-07-06-puvo` |
| HEAD | `7d5b515` (matches origin) |
| N2 | `5f9591e` (ancestor) |
| N2.1 | `0c1013f` (ancestor) |
| Prior chapter | `docs/NAVIGATOR_N3_0_AUDIT.md` (untracked; not edited here) |

Parked working-tree changes were left untouched. This file is the only authorized write.

Legend: **Fact** = source. **Contract** = proposed N3.1/N3.2 behavior (not implemented). **Open** = decision still required.

---

## 1. NavigatorEngine retention (verified)

Owner: `market/trendline_navigator.go`. Cache caller: `market/navigator_cache.go` `resolve`.

### 1.1 Update index and append

**Fact.** `Update` (`848–896`):

```
if index != len(e.histHigh) { return }
```

Wrong index is a **silent no-op**. It does not error, ignore-as-duplicate, or rebuild.

On success it **appends** `histHigh`, `histLow`, `histClose`, `histTimes`, then pivot buffers, then `TrendHistory`. `CompletedLines` / `Markers` grow when pivots complete or lines deactivate (`appendCompletedLine`, `deactivateActive`). They are not truncated on Frame/Hist eviction — the engine never reads Frame or HistoryBus.

Local `n := index` is the bar **already in hist after append? No:** append happens first, then `n := index` which equals **pre-append length** (the new bar’s index). Pivot logic uses that index into `histHigh` (legal: `histHigh[n]` is the new bar). Next call must pass `index == len(histHigh)` after the append, i.e. previous index + 1.

### 1.2 Pivot buffers vs accumulated history

| Store | Bound | Role |
|-------|--------|------|
| `HighBuf` / `LowBuf` / `CloseBuf` | `SwingLength + PivotRight + 1` (`pushPivotBuffers` `898–910`) | Pivot confirmation window only |
| `histHigh/Low/Close/Times` | **Unbounded** since last `resetRun` | Calculation series + timestamps |
| `CompletedLines`, `Markers`, `TrendHistory` | **Unbounded** since last `resetRun` | Canonical geometry / facts |
| `Active`, `PendingBreakout` | One pending/active line | Live tip |

**Fact.** HistoryBus `dagHistoryCap = 1024` and Frame `LiveKlineRAMCap = 3000` do not shrink these slices. Rolling input is a **caller** problem (`resolve` prefix fingerprint), not an engine ring.

### 1.3 GetResultDTO

**Fact.** `GetResultDTO` (`913–928`) emits every `CompletedLines` entry plus the active line if `IsActive`, and every `Markers` entry. `lineToDTO` sets `Time1`/`Time2` from `histTimes[X1]`/`histTimes[X2]` (`991–1008`). `PendingBreakout` is **not** a separate DTO line unless it is still `Active`.

**Fact.** `canonicalFromEngine` also copies `TrendHistory` and the `barTimes` argument (`navigator_cache.go` `93–100`). Live notify must pass **engine** times (or the same append-only series), not a sliding Frame tail, if DTO times are to stay consistent with `histTimes`.

### 1.4 What resets retained state

| Operation | Effect |
|-----------|--------|
| `Execute` | `resetRun()` then `Update` 0..n-1 (`832–844`) |
| `resetRun` | Nils hist, lines, markers, trend, pivot bufs, pending (`1087–1103`) |
| `storeStreamLocked` LRU delete | Drops `*NavigatorEngine` and `navigatorCanonical` (`211–227`) |
| Wrong `Update` index | No mutation |
| Settings / new stream key | New engine; old key remains until LRU |

**Fact.** There is no trim-oldest-hist API. Long-lived Update **is** O(bars since bootstrap) RAM, including 1s if that identity were demanded.

**Correction vs a casual reading of N3.0:** the 1024-bar figure is HistoryBus, not `NavigatorEngine`. N2.1 rolling-prefix `Execute` is `resolve` feeding `highs[:st.n]` of a **new sliding slice** (`navigator_cache.go` `147–154`).

---

## 2. Live notification contract (proposed; not implemented)

N3.1 must **not** call `resolve(streamKey, fullSeriesFP, rollingHighs, …)` on each close. That path is what breaks after ring fill.

**Contract.** After `Frame.UpdateKlineTick` returns and a close is Cap-eligible (see N3.0), Runtime notifies the existing cache owner with: identity, epoch, OpenTime, source H/L/C (price from kline; RSX/Wozduh from Hist lookback 1), not a window.

`Update` index **must** be `len(engine.histHigh)` (equivalently last applied `n`). **Do not** pass Frame `barIndex` (that index includes forming and RAM-trim).

| Incoming event | Contract |
|----------------|----------|
| Next expected OpenTime (strictly after last applied, expected step for that interval) | `Update(h,l,c,openTime, len(histHigh))` once; then refresh `navigatorCanonical` from `GetResultDTO` |
| Same OpenTime, identical source OHLC (or osc value) as last applied | Ignore; no `Update` |
| Same OpenTime, different OHLC/osc | **Invalidate epoch** → rebuild. Not a live mutate. N3.2 / Authority+Grace. Jeweler: closed bars are immutable on the ordinary path |
| OpenTime &lt; last applied | Ignore live; heal is N3.2 |
| Gap / unexpected next OpenTime | Rebuild from **server-owned demanded closed series** |
| New epoch (demand init, digest/oscGen, heal) | `Execute` on that series once; replace retain |
| Repeated notify of an already applied close | Ignore (exactly-once). Calling `Update` with the next index and the **same** bar would **append a duplicate bar** — silent `Update` is not a duplicate filter |

**Fact.** Duplicate detection cannot be “call Update and rely on index”: a buggy caller that increments index will accept a duplicate OpenTime as a new bar. Progress must compare **OpenTime (and values)** to `histTimes[n-1]` / last hist OHLC **before** `Update`.

**Fact.** `Update` does not know interval or “next OpenTime”. Expected-step checks belong in the notify owner (Runtime + market Navigator), using the TF interval and last `histTimes`.

**Do not** add a closed-bar mutation API in N3.1.

---

## 3. Identity, epoch, last applied

### 3.1 Stream identity — **Fact**

`navigatorStreamKey` (`navigator_cache.go` `302–303`):

`symbol|interval|source|layer|digest|oscGen`

| Field | Source |
|-------|--------|
| symbol | `navigatorLayerIdentity.Symbol` (REST/build path) |
| interval | Chart TF or HTF **period** (HTF layers use period as interval; not `HTFBound`) |
| source | `Price` / `RSX` / `Wozduh` |
| layer | `long` / `medium` / `short` |
| digest | `navigatorLayerSpecDigest` (len, style, trend type, momentum, hold) |
| oscGen | `RSXSettingsGeneration()` for RSX/Wozduh; **0** for Price (`navigatorOscGeneration`) |

**Fact.** `navigatorLayerIdentity.HTFBound` is **not** in the key. `navigatorRetain.fp` / `n` are series proof for `resolve`, not identity.

Identical enabled panes (same symbol, TF, source, layer spec, oscGen) **already share** one key. Two chart windows on the same TF reuse the stream **if** they hit the same process cache — there is no per-window key.

### 3.2 Stream epoch — **undefined as a field**

**Fact.** `navigatorRetain.gen` (`navigator_cache.go` `45`, incremented in `storeStreamLocked` `216`) is the **in-flight CAS** used so waiters do not apply a stale `Update` (`177`). It is **not** bootstrap/heal/settings epoch. **Do not rename or overload it.**

Current implicit “new calculation life”:

- New stream key (settings digest, oscGen, TF, source)
- `Execute` after prefix miss
- LRU replace
- `Execute` always starts `resetRun`

**Contract (not implemented):** a separate epoch id on the retain record, bumped on bootstrap, digest/oscGen (already a new identity), demand-first-init, and heal rebuild. Live `Update` is forbidden across epoch.

### 3.3 Last applied close — **Fact** (implicit)

After a successful `Update`/`Execute`: `n = len(histHigh)`; last OpenTime = `histTimes[n-1]`; last values = `histHigh/Low/Close[n-1]`. Cache also stores `st.n` and `st.fp` for the **last resolve series**, which is the rolling-window lie.

**Contract:** persist last applied **OpenTime + source values + n** on the retain record (or read from engine). Exactly-once = OpenTime compare, **not** `len(rollingSlice)` and **not** “latest timestamp in Frame tail” alone (repair can change tail without being the next step).

---

## 4. LRU, pinning, demand (fact vs proposed policy)

### 4.1 Today

**Fact.** `navigatorCacheMax = 48`. Every insert of a **new** key may `delete(c.streams, order[0])` (`storeStreamLocked` `221–225`). `touchLocked` on hit/update. **No pin bit. No demand refcount.** An active 15m Price long stream can be evicted if 48 other keys were used more recently (extra TFs, HTF periods, settings churn, oscGen bump leaving ghosts).

**Fact.** Eviction drops engine + canonical DTO. Accumulated geometry is gone. Next `Execute` uses whatever series the **caller** supplies (today: REST tail ≤ 3000). Coverage can shrink silently.

**Fact.** Workspace Navigator demand is **not** a per-TF refcount:

- `DashboardServer.liveNavigators` is a **global** pane map (price/rsx/wozduh settings), default price-only (`webserver.go` `911–935`, `navigator_defaults.go`).
- POST `/api/settings/navigators` replaces that map and `SetNavigatorPanes` (MTF tracker only).
- `/api/state?navigators=1` computes for the **requested TF** using that global map.
- WS `extraTFs` is **plot** demand (`recomputeAnalyticalDemand`), not Navigator.
- FE hydrates Navigator on `loadDashboard` for `window.currentTf` only (`boot.js`). Extra-chart TF Navigator is not a separate demand SSOT in this audit’s JS grep (only that one `navigatorsOnly` fetch).

**Missing ownership (Open):** who increments “active demand” for identity `(symbol, interval, source, …)`? Global panes × whichever TF is currently fetched is not a pin table. Extra charts can show Navigator overlays from compositor without a documented per-TF enable flag.

### 4.2 Proposed policy (not implemented)

- **Pin** identities with demand &gt; 0; they must not LRU-evict.
- **Unpin** when demand hits 0; ordinary LRU may drop them.
- **Admission:** keep 48. If pinned count would exceed 48, **reject/limit new demand**; never steal another pinned stream.
- **Re-demand after eviction:** new epoch `Execute` on **current server closed series**. Shorter coverage is honest. No second persistent Navigator history.

**Inference.** Pinning is a small extension of `navigatorLayerCache` plus a demand owner. It does not need MarketStore. It **does** need a real demand table N3.0 said was unresolved (enabled panes × requested TFs).

---

## 5. Coverage and memory ownership

| Store | Bound | Navigator role |
|-------|--------|----------------|
| Frame klines | 3000 native / 9000 1s | Server candle truth; bootstrap input; **not** engine hist |
| HistoryBus | 1024 committed | Live RSX/Wozduh **values** for Update; forming not in Hist |
| `NavigatorEngine` | Unbounded since epoch | Geometry + hist arrays |
| FE ColumnarStore | 9000 / 3000 pages | Presentation island; **not** authority |

**Fact.** While the engine lives, completed lines with timestamps older than Frame/Hist tails still exist in `CompletedLines`/`histTimes`.

**Fact.** Engine RAM grows with bars since bootstrap. 15m is cheap; demanded 1s is not. Keep unused second TFs at zero demand.

Deeper archive coverage = later **server backfill + new epoch**, not this chapter.

---

## 6. Clip vs viewport (verified)

**Fact.** After cache `resolve`, `buildNavigatorResultIdentified` **always** clips to the **klines argument** (`449–453`) — the REST/calculation series, **not** TimeCamera / FE visible range.

**Fact.** `ClipNavigatorLinesToChartWindow` / `clipNavigatorLineToWindow` (`481–527`):

- Drop if `t2 < minMs` or `t1 > maxMs` (no intersection).
- If `t1 < minMs`, interpolate Y at `minMs` and set `Time1 = minMs` (test `TestClipNavigatorLinesToChartWindow`: line `500k–1500k` against window start `1_000_000` is **kept**).
- Fully-before lines dropped; clip **does not invent** lines that were never in the DTO.
- `Time1/Time2 <= 0`: line kept unclipped (`512–514`).

**Fact.** Viewport pan/zoom does not call `BuildAllNavigators`. Overlay is whatever last `/api/state` packed. Moving the camera does not recalculate Navigator **unless** the dashboard rehydrates (`loadDashboard`).

**Right-side-only (evidence-based):** paint island can be **wider/older** than the kline slice used to **calculate and clip** (`GetKlinesTail` ≤ 3000 vs store 9000). Geometry only exists for bars `Execute`/`Update` saw. Clip cannot reconstruct left-island lines. That is coverage vs presentation, not a 1024 renderer and not missing intersection math.

**Contract nuance:** N3.1 pack-only should expose **canonical unclipped** (or clip only to the server demanded series). Clipping to the **visible** range is presentation; doing it today against the calculation tail **hides** engine lines that start before that tail even when the engine still holds them — another reason not to feed a sliding 3000-bar slice into clip after a long-lived Update.

---

## 7. Oscillator bootstrap vs live Hist

**Fact.** Live Hist `SlotJurikRSX` / `SlotWozduhVolRsiEma5` fill only on **closed** `TickUpdate` (`core/runner.go` `79–93`). Forming stays on `Cur`. Navigator Cap + closed tail avoids forming if the notify uses Hist lookback 1 **after** that close (same lock as N3.0 join).

**Fact.** Slots are demand-gated: `wozduhInternalMask() == 0`; RSX `ApplyActive` follows plot demand. No plot → NaN pushed. REST `ExtractDAGNavigatorSeries` still `ReplayDAGKlines` compute-all (N3.0).

**Fact.** Osc stream identity includes `oscGen`. `ApplyRSXSettings` rebuilds Frame DAG (`replayStreamingLocked`); Navigator cache does not drop the old oscGen key until LRU.

**Contract.**

- Enable RSX/Wozduh **Navigator** panes ⇒ OR those bits into Frame DAG-DEMAND on **that TF** (existing demand sockets; not a second DAG).
- Do **not** auto-enable unused oscillators.
- Bootstrap epoch: existing `ReplayDAGKlines` / `ExtractDAGNavigatorSeries` **once** on the server closed series (same kline timestamps as Price Execute).
- Live: Hist lookback 1 for that close; `Update` on the osc stream with the **same OpenTime** as Price. One generation: do not keep a REST replay series and a Hist series as two identities.
- Hist length 1024 vs engine n &gt; 1024: live Update only needs the **new** value, not the ring prefix. Bootstrap still cannot be longer than the oscillator series available at Execute time (Frame closed ∩ replay/Hist).
- HTF-on-oscillator remains empty (`mergeHTFNavigatorLayers`).

Price live Update does not need Hist.

---

## 8. Answers (required)

1. **Does the engine retain geometry across rolling Frame/Hist windows?** **Yes**, until `Execute`/`resetRun`/LRU. Pivot bufs are bounded; hist and `CompletedLines` are not.

2. **Can notify use `Update` without rolling `resolve` prefix?** **Yes, as a new call path.** Existing `resolve` cannot. N3.1 must add notify-that-Updates, not pass a sliding slice into `resolve`.

3. **Next expected close?** Last `histTimes[n-1]` + TF interval (owner-side), and `index == len(histHigh)`. Not Frame `barIndex`, not Hist `Count()`.

4. **Duplicate vs correction?** Compare OpenTime and values to last applied **before** `Update`. Same both → ignore. Same OpenTime, different values → new epoch / N3.2, never live mutate.

5. **Identity vs epoch vs last applied?** Key as today; epoch **new** (not `gen`); last applied = engine `histTimes[n-1]` + n. Keep three fields.

6. **Pin + 48?** Demand refcount + pin flag; admission reject; no capacity bump in N3.1. **Demand table does not exist yet.**

7. **Evict then re-demand?** New epoch Execute on current server closed series; shorter history is honest.

8. **Hist for osc live Update?** **Yes if** DAG-DEMAND has the slot on and Hist advanced for that close. Otherwise NaN/`Update` on garbage. Bootstrap replay once per epoch.

9. **Clip lines starting before window?** **Yes** for intersection with the **clip kline set**. That set is the calculation/REST tail today, not the FE viewport.

10. **Before N3.1:** demand/pin owner; notify API bypassing `resolve`; Cap vs `isClosed`; osc demand OR; bootstrap window = Frame closed series (length); pack unclipped canonical vs clip-to-tail; do not start N3.2 mutate path.

---

## 9. N3.1 readiness

| Item | Ready? |
|------|--------|
| Engine `Update` as live primitive | Yes (existing) |
| Fingerprint-on-rolling-slice as live path | **No — must stop using it for ordinary closes** |
| Duplicate/correction table | Contract only |
| Epoch field | Not present (`gen` is CAS) |
| Pin/admission | Not present; demand SSOT incomplete |
| REST pack-only | Blocked until notify + cache are live |
| Oscillator live | Blocked on DAG-DEMAND join |
| Viewport-independent calc | Already true if dashboard does not rehydrate; clip still tied to calc klines |

**N3.1 is not authorized by this document.** Smallest N3.1 after approval: Runtime closed-bar notify → pin demanded identities → `Update`/`Execute` on existing engines → REST reads canonical facts. No MarketStore, no second Hist, no `evalTick` engine, no LRU 48 change, no persistent 5k history.

---

## 10. Corrections to the N3.0.1 brief

- **Silent `Update` on bad index is not an ignore-duplicate implementation.** Duplicates must be filtered on OpenTime **before** `Update`.
- **`GetResultDTO` does not emit `PendingBreakout` as its own line.**
- **Clip is not the visible viewport.** It is the kline slice passed into `buildNavigatorResultIdentified`. Long-lived engines plus clip-to-tail can still hide left-side canonical lines.
- **Global navigator panes ≠ per-TF pin demand.** Extra-chart plot `extraTFs` is the wrong socket.
- **`canonicalFromEngine` `barTimes` argument** must stay aligned with engine `histTimes` on notify; passing a sliding Frame tail into DTO construction would desynchronize times vs line indices.

Unresolved for product approval: bootstrap series length (Frame tail vs later archive), and the exact demand owner (enabled panes × which TFs).
