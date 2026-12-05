# Navigator Historical Bootstrap — Source and Coverage Design Audit

**Status:** V1 native Price 1m–1h **implemented in working tree** (not frozen). N3.1 pack/live Update unchanged for excluded TFs and for `NavigatorLivePrice` without native context. Frame boot 400 unchanged. N3.2 unauthorized.

**Census (BTCUSDT, 2026-12-05 11:16 +08), rebuilds=0 both TFs:**

| | 1m | 1s |
|--|----|----|
| frameBoot | 400 | 400 |
| histN | **401** | **9010** |
| histFirst | 04:35 | 08:43:52 |
| packFrom | Dec 3 09:16 (chart island) | 10:24:32 (chart island) |
| packEarliest | 05:20 (first **line**, after pivots) | 10:24:32 (= packFrom) |
| Verdict | Engine never saw Dec 3–4. **Case A.** | Engine ~2.5h; pack = **loaded 1s island ~3000 bars (~52 min)**. Yesterday never in engine. |

`packEarliest` on 1m later than `histFirst` is pivot warmup, not a pack bug. `rebuilds=0` means this snapshot is **boot depth**, not a gap wipe (the 11:02 1m TransportDiag hole did not rebuild this stream).

---

## Verdict

Three coverage planes, three honest bounds:

1. **Chart** — `GetWindow` / ColumnarStore. Native: SQLite `historical_klines` ∪ REST. 1s: `micro_klines` (24h, sparse) ∪ RAM. FE chunk **3000**.
2. **Engine** — `Execute` then `Update`. Today: **Frame closed RAM** (native boot **400**, cap 3000; 1s cap **9000**). `histTimes` can outlive Frame **only until** a rebuild `Execute`s Frame again.
3. **Pack** — clip canonical copy to FE island `[fromMs,toMs]`. Correct. 1s pack is narrower than the engine because the **store** only holds ~3000 1s bars, not because TimeCamera is 400.

Do **not** raise `FrameBootKlineLimit`. That number is live DAG/RSX/Wozduh boot, not Navigator’s calculation window.

Do **not** feed ColumnarStore into the engine (Jeweler: FE is a viewport).

Do **not** add a second NavigatorEngine or a Navigator SQLite ring.

---

## Existing sources (reuse, no new pipeline)

| TF class | Chart `/api/history` | Usable from `market/` without importing `server` |
|----------|----------------------|--------------------------------------------------|
| Native 1m…1d, 1w, 1M | `GetWindow` → SQLite ∪ Frame overlay ∪ Ensure/REST | **`LoadRAMHistory(rest, symbol, interval, n)`** — already SQLite ∪ `FetchClosedRangePages` ∪ `MergeKlineSeries`. Same Ingress merge. Pass **Navigator `n`**, not `FrameBootKlineLimit`. |
| Derived 2m/10m/… | Fold parent window | Parent native series, then existing assemble. Out of first native-only bootstrap slice. |
| **1s** | `LoadMicroKlinesBeforeEnd` ∪ RAM. **No REST 1s kline. No Ensure. No `archive_gaps`.** Durable ≤ **24h**, sparse. | `data.LoadMicroKlinesBeforeEnd` + Frame RAM. **Yesterday is possible only if `micro_klines` still holds it.** Not Binance historical aggTrade tape. |

Import DAG stays `exchange → market`. Dashboard `GetWindow` stays the HTTP owner. Navigator bootstrap calls **data/exchange helpers**, not HTTP.

---

## Intended socket (when a chapter is authorized)

One function, one consumer (first pin / new epoch), not a parallel live path:

```
LoadNavigatorBootstrapSeries(symbol, interval, policyN) []Kline  // Cap-closed only
Execute once → new epoch → existing live Update
```

Implementation of the loader:

- Native: `LoadRAMHistory(..., policyN)` (exists).
- 1s: micro_klines ∪ RAM, **clip to policyN**, never REST 1s kline.

Gap / reconnect rebuild **must use the same loader**, not `Frame.ClosedNavigatorKlines()` alone. Today a gap would throw away a deep Execute and snap back to Frame 400–3000. That is the real continuity hole. Frame stays the live tick owner; it is not the historical series owner.

Pack stays island-bounded. After a deeper engine, scrolling 1s left prepends the store → new `fromMs` → pack shows older lines **if they exist in canonical**.

---

## Coverage policy (economic, per class)

| Class | Reasonable first policy | Not |
|-------|-------------------------|-----|
| Native 1m–1h | **3000** closed bars (align with Frame RAM cap and one history chunk). 1m ≈ 2.1 days — covers the Dec 3 island in the census. | Unlimited. Not 400. |
| Native 4h–1d | 3000 is years of 1d — **cap by wall time** (e.g. 90d) or still 3000 bars, whichever is cheaper. | |
| 1s | **min(micro archive, 9000)** ≈ 2.5h. Matches current engine RAM and Execute cost. | 86400-bar overnight Execute. No invented aggTrade history. |
| Sparse 5s–45s | Later; parent 1s policy. | |

`Execute` of 3000 native bars is already timed in-repo. `histN=9010` on 1s shows the live cap is slightly leaky; do not “fix” that inside bootstrap.

---

## What would be crutches (rejected)

- Raising Frame boot to 3000 “so Navigator sees more” — poisons every indicator’s startup cost.
- Packing unbounded / skipping island clip — draws onto unloaded chart times.
- Keeping yesterday’s geometry across a gap without re-Execute on an **authoritative** series — look-ahead / poison.
- HTTP `/api/history` from `market` — DAG break.
- Second cache of klines inside Navigator — duplicate of SQLite/micro.

---

## Authorization

N3.1 freeze: archive backfill is **not** N3.1. This design is a **new** chapter after operator accept. Do not implement here. Do not start N3.2 heal.

**Implement order if accepted:** native Price only, policy 3000, rebuild uses the same loader, 1s policy documented as micro∪RAM ≤9000, census `[NavigatorCoverage]` before/after.

---

## V1 implement gate (native Price 1m–1h) — **implemented (working tree)**

Operator 2026-12-05: authorized implement. Code in `market/navigator_bootstrap.go`, Runtime `SyncNavigatorWorkspace` / `notifyNavigatorPrice`, tests `market/navigator_bootstrap_v1_test.go`.

**Catalog (not `interval <= 1h`):** `exchange` native IDs **1m, 3m, 5m, 15m, 30m, 1h** only. **2h is native and out.** 4h–1d / 1w / 1M: existing Frame bootstrap. Derived and 1s/sparse: out.

**policyN:** server const `NavigatorBootstrapNativeBars = 3000`. After merge, **trim to last 3000 Cap-closed bars** (never 3000 history + 400 Frame).

**One I/O per group:** one `LoadRAMHistory` per `symbol|interval|Price`; Long/Medium/Short `Execute` share that series (read-only). Do not fetch three times.

**Handoff (no notify queue):**

1. Historical I/O off Frame/Runtime/global-cache locks.  
2. Frame snapshot 1 (Cap-closed copy).  
3. `MergeKlineSeries` + Cap + last 3000 + `Execute` candidate.  
4. Frame snapshot 2.  
5. Tail: consecutive `NextBarOpen` → `Update`; same OpenTime+values → ignore; same OpenTime+changed values → `reconcileRequired` (no closed mutate); gap/multi → **same loader+merge+Execute**, new epoch.  
6. Publish engine+epoch atomically.

**Serialize with live notify:** existing per-stream `streamBusy`. A notify during bootstrap **waits and retries** on the published engine. Never drop.

**Gap rebuild:** identical loader, merge, 3000 cap, new epoch. Never `Frame.ClosedNavigatorKlines()` alone.

**Native 1m–1h vs no-trade:** USD-M native klines are **dense**. A missing `NextBarOpen` step is a discontinuity, not a valid empty bucket. Do not treat 1s sparse holes as this class.

**Memory (measured, synthetic Execute, not trimmed):** hist arrays = 4×n×8 B (`histHigh/Low/Close/Times`). 3k: 120 KiB arrays, Execute ~0.17–2 ms; 10k: 400 KiB, ~0.5–7 ms; 50k: 2.0 MiB, ~3–37 ms (race slower). Three layers at 3k: 360 KiB hist arrays, independent engines, shared input. `MaxLineBars` did not truncate `histTimes`. Heap deltas are noisy after GC.

**Exit (unit):** Runtime native sync `histN` follows loaded history, not Frame 20/400. Live process `[NavigatorCoverage]` not recaptured in this chapter — operator should confirm `histN≈3000` and `histFirst` vs chart island after restart.

**Never:** pack GET bootstrap; client policyN; Frame boot change; N3.2.

**Exit:** `[NavigatorCoverage]` BTCUSDT 1h-or-1m: Frame boot 400; `histN` ~3000; `histFirst` in the chart island; gap path still ~3000.
