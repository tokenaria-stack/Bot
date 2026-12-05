# Navigator Historical Coverage Expansion V1 — Performance and Memory Contract

**Status:** design only. Not authorized to implement. N3.2 unauthorized.

**Baseline:** branch `2026-07-06-puvo`, HEAD `f140965`. Historical Bootstrap V1 is in the working tree.

**Priority constraint:** expand coverage without making the terminal slower. Timeframe switch, candle paint, and camera restore must not wait on Navigator `Execute` or historical I/O.

---

## 1. What is already true (do not redesign)

| Plane | Owner | Role |
|-------|--------|------|
| Live RAM / DAG | Frame | Boot 400, native cap 3000, ticks. Unchanged. |
| Historical facts | `LoadRAMHistory` + `MergeKlineSeries` | SQLite ∪ REST. No HTTP from `market`. |
| Calculation | `NavigatorEngine` per identity | Append `Update`. Backward coverage = `Execute` candidate. |
| Viewport | ColumnarStore | `MAX_STORE_BARS = 9000`, chunk 3000. Not calculation facts. |
| REST GET | `PackLiveNavigators` | Clip only. No Execute. |

Bootstrap V1 already: catalog `1m, 3m, 5m, 15m, 30m, 1h`; `policyN=3000`; one load per `symbol|interval|Price`; two-snapshot handoff; `sourceOps` + `streamBusy`; gap uses the same loader.

**Measured (synthetic Execute, Bootstrap V1 mem test, labelled):** hist arrays ≈ `n × 32` B/engine; three layers ≈ `n × 96` B before geometry. 3k Execute ~0.2–2 ms CPU; 10k ~0.5–7 ms; 50k ~3–37 ms. **I/O dominates** wall time, not Execute. No live TF-switch traces were captured in this pass.

---

## 2. Why TF switch is already slower (root cause)

Verified in current Bootstrap V1 wiring — not a guess:

1. `boot.js` TF hydrate **`await syncWorkspaceNavigatorDemand()` before `fetchColumnarHistory`**.
2. Demand POST **`await`s `Runtime.SyncNavigatorWorkspace`**.
3. `SyncNavigatorWorkspace` **synchronously** runs `LoadRAMHistory(..., 3000)` + three-layer `Execute` for native catalog TFs.
4. Extra workspace TFs are demanded **sequentially** in the same `await` loop.

So timeframe readiness currently waits on Navigator historical I/O and Execute **and then** waits on chart history. Expansion must not add a third wait on that path. Bootstrap V1 should also leave that path (same chapter’s performance contract, even if expansion is the feature).

`subscribeWorkspaceTfs` fires demand without awaiting; the hydrate path is the one that blocks.

---

## 3. Recommended policy (for operator accept)

| Knob | Recommended | Why |
|------|-------------|-----|
| Default bootstrap | **3000** closed bars | Unchanged V1. |
| Coverage identity | **`coverageFromMs`** on group `symbol\|interval\|Price` | Time floor, not bar count, not camera. |
| Catalog | Same six IDs | Not `interval<=1h`. 2h out. |
| Hard cap per stream | **`NavigatorMaxCoverageBars = 9000`** | Matches `MAX_STORE_BARS`. Covering the island does not need 20k/50k. |
| Max expanded native TFs / symbol | **3** | Primary + two extras of the catalog. Further demanded catalog TFs stay at bootstrap 3000 (partial vs island). |
| Process-wide hist jobs | **1 worker** | Bootstrap / expand / gap-rebuild `Execute` serialized. Live `Update` stays on the notify path. |
| Demand POST | Pin **sync**; I/O+Execute **async** | HTTP returns after admission, not after 3000 Execute. |
| Expansion withhold | **Do not withhold** old geometry | Expansion is a superset. Clearing overlay during scroll is a UX regression. Gap rebuild still withholds (continuity invalid). |

50k remains a measurement point only, not a product cap.

---

## 4. Ownership

**`coverageFromMs`** lives on the Navigator **source group** (`symbol|interval|Price`), beside existing `sourceOps`. One value for Long/Medium/Short. Not on Frame, not on FE, not per layer.

**Demand POST** (`POST /api/navigator/demand`) is the only coverage intake:

```json
{ "tf": "1m", "hold": true, "coverageFromMs": 1730000000000 }
```

- `coverageFromMs` optional. Omit / `<=0` = no expansion request (bootstrap 3000 if engines missing).
- FE sends **ColumnarStore first loaded time** (`timesSec[0]` in ms), after `replaceMonolith` / successful prepend. Never camera `fromMs`. Never OHLC.
- `hold:false` releases the holder; group floor is dropped when demand for that interval hits 0.
- After process restart, RAM floor is gone; next hold+`coverageFromMs` restores the request.

**Monotonic floor:** store `min(existing, incoming)` while the group is demanded. Zoom/pan must not send a later `coverageFromMs` that shrinks coverage. If a buggy client sends a later time, **ignore it**.

**No-op:** engines exist AND requested floor `>=` granted `histFirst` (or `>=` stored `coverageFromMs` after budget clip) AND not a gap/settings rebuild → return without load.

GET `/api/state?navigators=1` stays pack-only. Do not infer expansion from pack `fromMs` (that would Execute on the poll).

---

## 5. Loader

Reuse `LoadRAMHistory(rest, symbol, interval, n)` + `MergeKlineSeries`. No second merge.

`n = min(NavigatorMaxCoverageBars, barsFrom(coverageFromMs, lastClosedTip, interval))`, at least 3000 when bootstrapping.

If the requested floor is older than `n` bars, **grant the last `n` closed bars** (live tip kept, left clipped). Report requested vs granted `histFirst`.

Same two-snapshot handoff as Bootstrap V1. Cap-closed only. Frame Final overlays history Settled.

`LoadRAMHistory` today takes **bar count**, not `fromMs`. Computing `n` from the floor is the approved mapping. Do not add HTTP in `market`. Do not feed ColumnarStore.

---

## 6. Coalescing (one in-flight op per source group)

Extend existing `sourceOps`; do not add a scheduler framework.

State on the group:

- `targetFromMs` — earliest requested floor (atomic min).
- `inFlight` — current `sourceOps` wait group.
- `retargets` — count of floor moves during this flight (cap **2**).

Lifecycle:

1. Demand with earlier floor: `targetFromMs = min(target, req)`.
2. If no in-flight hist job: enqueue **one** job on the process worker (bootstrap if no engines, else expand).
3. If in-flight: **join** — do not start a second load. Waiters block only **inside Navigator**, never inside the TF-switch HTTP handler (handler already returned).
4. **Before Execute**, read `targetFromMs` and load `n` for that floor.
5. If `targetFromMs` moved earlier **during Execute** and `retargets < 2`: discard unpublished candidates, load once more for the new floor, Execute again.
6. If still moving after 2 retargets: **publish** the last valid candidate, then enqueue **one** follow-up job (not nested). This kills an endless prepend loop.
7. Failed load / empty series: keep the published engine if any; set coverage status `partial` / `unavailable`; log requested vs granted. Do not Frame-only 400 Execute on native V1 TFs.
8. Waiters on `sourceOps` wake after publish and see new epoch + `InspectNavigatorCoverage`.

Three prepends (3k→6k→9k) ⇒ **one** (or at most two) Execute covering the oldest floor at publish time.

---

## 7. Bootstrap vs expansion vs gap (priorities)

Same worker, different priority. Proposed order:

1. **Gap rebuild** — continuity. Uses remembered `coverageFromMs`, budget `n`, new epoch, **withhold** until publish.
2. **Initial bootstrap 3000** — first overlay. Missing engines only. New epoch 1. **Do not withhold** (nothing to show yet).
3. **Expansion** — `coverageFromMs` earlier than `histFirst`. New epoch. **Keep serving previous geometry** until atomic publish.

Live closed-bar `Update` does **not** go through the worker. If `streamBusy` is held by a hist job, notify **waits and retries** (existing N3.1/V1 rule). Duplicate ignore; consecutive Update once; same-OpenTime change → `reconcileRequired`.

Settings change: rebuild **affected layer(s)** with the **group floor** and budget, not bootstrap 3000. Still one shared load for remaining demanded layers if more than one layer is live.

---

## 8. Non-blocking chart path (required)

**Server**

- `handleNavigatorDemand`: `NavigatorSyncHolder` (admission) then `200`. Enqueue hist job. Do not call blocking `LoadRAMHistory`/`Execute` on the HTTP goroutine.
- Admission 409 still sync (pin budget 48 identities).
- Pack GET never waits on the worker.

**Frontend (this chapter, when authorized)**

- TF hydrate: **start** demand POST without waiting for Execute; **do not** `await syncWorkspaceNavigatorDemand()` before `fetchColumnarHistory`.
- After island commit (`replaceMonolith` / prepend), POST demand with `coverageFromMs`.
- Pan/zoom: pack only (existing V1.1).
- Overlay may appear 3000-deep first, then jump to granted coverage on new epoch (stale pack already rejected by epoch).

**Concurrency**

- One hist worker. No per-TF Execute goroutine storm.
- `streamBusy` still serializes mutation of a stream.
- Worker must not hold Frame/Runtime/global cache locks during I/O.

This is not “async therefore fast.” Chart critical path is **admission + candle GET**. Navigator I/O is **off** that path and **rate-limited** to one hist job.

---

## 9. Memory (estimates, not new benches)

Four hist arrays ≈ `n × 32` B/engine. Three layers ≈ `n × 96` B. Geometry extra (V1 synthetic series often ~0 lines; live geometry is more).

| n | 1 TF, 3 layers hist | 2 TFs | 3 TFs (proposed max expanded) |
|---|---------------------|-------|-------------------------------|
| 3,000 | 0.29 MB | 0.58 MB | 0.86 MB |
| 9,000 (proposed cap) | 0.86 MB | 1.7 MB | **2.6 MB** |
| 10,000 | 0.96 MB | 1.9 MB | 2.9 MB |
| 20,000 | 1.9 MB | 3.8 MB | 5.8 MB |
| 50,000 | 4.8 MB | 9.6 MB | 14.4 MB |

`navigatorCacheMax = 48` is **identity** admission, not RAM. 48 × 50k × 3 layers would be tens of MB of hist arrays plus geometry — **not** allowed by this contract.

**At cap:** last `NavigatorMaxCoverageBars` closed bars; preserve tip; no silent `histTimes` trim below that window; no deleted geometry pretending to exist further left; `[NavigatorCoverage]` logs `requestedFromMs`, `histFirst`, `histN`, `partial=1`.

If history sources cannot reach the floor: grant what exists; `partial=1`.

If a fourth catalog TF is demanded: it **bootstraps 3000 only** until an expanded slot is free (release of another TF). Do not evict another TF’s expanded arrays to steal the slot without an explicit later chapter.

---

## 10. Answers (required list)

1. **Owner:** Navigator source group in `market` cache, not Frame.
2. **Layers:** one group floor; one load; three engines.
3. **POST:** optional `coverageFromMs` on existing demand; FE island start only.
4. **Coalesce:** min-floor + join in-flight + ≤2 retargets + one follow-up job.
5. **Chart:** demand HTTP returns after pin; FE must not await Execute before candles; one hist worker.
6. **Live:** `streamBusy` wait/retry; two-snapshot tail Update; no notify queue.
7. **Gap:** remembered floor + budget `n` + same loader; not 3000 unless floor never expanded.
8. **Bounds:** 9000 bars/stream; 3 expanded catalog TFs/symbol; 1 hist worker; 48 remains identity pin.
9. **Over budget:** clip left, keep tip, observable partial coverage.
10. **Repeat island:** no-op if requested floor not earlier than granted `histFirst`.

---

## 11. Failure modes

| Event | Behavior |
|-------|----------|
| REST hole, SQLite short | Merge what exists; partial. |
| Handoff gap during expand | Retry same job ≤2; else keep old engine, log fail (expansion). Gap-notify path withholds and rebuilds. |
| Correction same OpenTime | `reconcileRequired`; no closed mutate; pack withholds that stream. |
| Worker backlog | Queue one job per group (coalesce); extra POSTs only min the floor. |
| Non-catalog TF | Ignore `coverageFromMs`; Frame bootstrap as today. |

---

## 12. Test plan (when authorized)

- Demand POST returns before Execute (timeout/hook).
- TF hydrate no longer awaits hist I/O (FE test on `boot.js` order: history fetch not gated on demand completion).
- Three rapid `coverageFromMs` → one (or two) `LoadRAMHistory`.
- Pan/zoom / same `fromMs` → zero loads.
- Gap after expand → `histN` stays granted N, not 3000.
- 2h/1s ignore expansion field.
- Budget clip: request older than 9000 bars → `histN=9000`, tip = last closed, `partial`.
- Fourth catalog TF stays 3000.
- Race: live Update vs expansion wait/retry, no double count.
- Pack GET Execute/Update counters stay 0.
- N2 / N2.1 / N3.1 / Bootstrap V1 regressions.

---

## 13. Implementation order (after a separate authorize)

1. Split demand: pin sync, hist job async (fixes current 3000 TF-switch stall). Keep overlay at 3000.
2. Group `coverageFromMs` + no-op + coalesce + worker.
3. FE: stop awaiting demand before candles; send island `coverageFromMs` after store commit / prepend.
4. Gap/settings use floor.
5. Admission 9000 / 3-TF + coverage log fields.
6. Stop. No N3.2, no 1s, no oscillators, no Visual V2.

---

## 14. Exclusions

No Frame/HistoryBus change. No second engine/cache/DAG. No pack-GET Execute. No client OHLC. No silent hist trim. No 1s/derived/2h+/RSX/Wozduh. No N3.2 heal. No unbounded goroutines.

---

## 15. Operator decisions still open

1. **`NavigatorMaxCoverageBars = 9000`** vs 10000 (slack above store) vs 3000-only extras.
2. **Max expanded TFs = 3** vs primary-only in first expand slice.
3. **Move Bootstrap V1 I/O off the demand HTTP / TF `await` in the same implement chapter** (recommended: yes — otherwise expansion cannot meet the speed requirement).
4. **Hist worker = 1** vs 1 per symbol.
5. Whether settings POST may stay blocking (today it calls `SyncNavigatorWorkspace`); recommend same async job.

Unresolved without live traces: exact milliseconds of current TF-switch vs `LoadRAMHistory(3000)`. Implement chapter must log those four clocks (demand HTTP, hist I/O, Execute, first pack) rather than inventing numbers.
