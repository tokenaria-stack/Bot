# Navigator Visual V1.1.3 — Historical Coverage and Rebuild Boundary Audit

**Status:** read-only audit + inspect/log census. Not frozen. N3.1 pack JSON, Frame caps, `MaxLineBars`, and the renderer were not changed.

**Operator 2026-12-05:** Price horz crosshair restored (V1.1.2). Navigator still missing on older loaded candles for native TFs (~last 400). Seconds TF draws thousands of bars (as it should) but still stops around ~08:00 today; yesterday’s candles are on the chart. Screenshot shows a **hole** in the series, then Navigator only on the right-hand island.

This document does **not** claim a live process `histTimes` count until `[NavigatorCoverage]` is read from the **server** stdout. Browser `[TransportDiag] tip handoff` is a different clock.

## Operator browser logs (2026-12-05 ~11:11 +08) — interpreted, not histTimes

Values are unix **seconds** (chart `timesSec`), not Navigator ms.

| TF | historyTipOpen | firstAcceptedTick | delta | Wall clock (+08) |
|----|----------------|-------------------|-------|------------------|
| 1s | 1796439779 | 1796439780 | 1s | 11:02:59 → 11:03:00 |
| 1m | 1796439660 | 1796439780 | 120s | 11:01:00 → 11:03:00 |

**1s:** next expected OpenTime is +1s. Handoff is continuous. That only says the **FE** 1s island met the first live tick. It does **not** say Navigator processed yesterday.

**1m:** expected next OpenTime is `1796439720` (11:02:00). That bar is absent before the first accepted tick. On the **chart ingest** path this is a two-minute hole at ~11:02, not the overnight 7h / ~08:00 story. If Runtime also saw `OpenTime != NextBarOpen(last, "1m")`, N3.1 **rebuilds** and replaces engine geometry with **current Frame RAM** (boot class 400, cap 3000). TransportDiag does not prove that rebuild ran; `rebuilds` on `[NavigatorCoverage]` does.

Do not treat this 120s live-handoff hole as the same event as “geometry from 08:00, chart has yesterday.” Those can both be true: overnight/reconnect (or 1s Frame never having yesterday) plus a later 1m skip at 11:02.

## Corrections (GPT table)

| Claim | Fact |
|-------|------|
| 1s **initial Frame boot** = 9000 | **False.** `FrameBootKlineLimit = 400` for every TF that uses `LoadRAMHistory`. **9000 is RAM capacity** (`MicroKlineRAMCap`), filled by live 1s after the Frame exists. |
| Native boot 400 vs 1s boot 9000 | Native process boot: 400 (`main.go` parallel `NativeBinanceIDs()`). 1s is **not** in that native boot list (`TFClassSeconds`, `LiveAggTrade`, `Persist: false`). 1s Frame is created on demand; it has **no SQLite yesterday**. Chart yesterday on 1s is `/api/history`. Navigator yesterday on 1s would require a backfill chapter. |
| REST empty-sqlite fallback | `historyKlinesLimit = 1000`, not 400. Only if SQLite returned nothing. |
| Browser 3000 candles = Navigator 3000 | **False.** Already the audit. |
| TransportDiag gap = Navigator rebuild | **Maybe**, not measured. Need server `rebuilds` + `histFirst`. |

9000 × 1s ≈ 2.5 hours. That still fits “from ~08:00” if the 1s engine started or rebuilt mid-morning, **without** boot being 9000.

## Still missing (do not change code)

Same symbol, **server** lines after a pack (process stdout, not DevTools):

`[NavigatorCoverage] … frameBoot=400 histN= histFirst= histLast= rebuilds= packFrom= packTo= packLines= packEarliest= packLatest=`

on **1s** and **1m**. Case A = `histFirst` ~400 bars back or ~08:00 → bootstrap/backfill chapter later. Case B = `histFirst` yesterday but `packEarliest` today → pack/algorithm, not backfill.

No renderer, cap, HistoryBus, or N3.2 work until those two lines exist.

## Two histories (verified)

| History | Owner | How it grows | Typical depth |
|---------|--------|----------------|---------------|
| Chart | FE `ColumnarStore` via `/api/history` chunks (`HISTORY_CHUNK_LIMIT` 3000) | User pan/zoom prepend | Can include yesterday while Frame does not |
| Navigator | `NavigatorEngine.histTimes` | Bootstrap `Execute(Frame.ClosedNavigatorKlines())`, then live `Update`, or **gap `Execute` on current Frame RAM** | Native boot **400**; RAM cap 3000. 1s RAM cap **9000** |

N3.1 contract: bootstrap bound = Frame’s current closed RAM. Archive backfill is **not** N3.1. FE store is not a Navigator source.

`FrameBootKlineLimit = 400` (`market/live_kline.go`, `main.go` `LoadRAMHistory`). This is the native ~400 **calculation** floor at process start — not TimeCamera, not the primitive.

## Why seconds look “thousands” and still miss yesterday

1s Frame cap is 9000. After reconnect, live 1s bars fill quickly, so geometry can span thousands of bars from the **rebuild/boot start** (operator: ~08:00) to now.

Yesterday on the chart is the **history GET** path. Gap rebuild does `Execute` on **current Frame closed series** and **replaces** canonical geometry. Prior yesterday histTimes do not survive (`TestV113_GapRebuildReplacesYesterdayGeometry`).

A 10% dump does not, by itself, wipe lines. A **discontinuity** (`OpenTime != NextBarOpen(last, interval)`) does.

## Four-way interpretation (this audit)

| Finding (what to read) | Meaning | Not the next step |
|------------------------|---------|-------------------|
| Store has yesterday; `[NavigatorCoverage] histFirst` ≈ 08:00 / last 400 Frame bars | Engine never calculated yesterday (boot 400 or gap rebuild) | Do not stretch the primitive |
| Frame closed first = yesterday; `histFirst` = 08:00 | Rebuild/bootstrap after gap | Inspect reconnect / `NavigatorRebuildCount` |
| `histN` covers yesterday; canonical earliest does not | Algorithm / `MaxLineBars` 5000 (not 400) | Do not raise Frame |
| Canonical earliest is yesterday; pack earliest is not | Pack `fromMs` or FE map | Already largely ruled out when island `fromMs` = store first |

**Pack test:** with 800 engine bars and island `[first,last]`, packed earliest is **not** confined to the last 400 (`TestV113_PackDoesNotCreate400WhenEngineHasMore`). Frontend was the wrong layer for the remaining cutoff.

## Live census (no REST DTO change)

On each Price pack the process logs:

`[NavigatorCoverage] SYMBOL TF frameBoot=400 histN=… histFirst=… histLast=… rebuilds=… packFrom=… packTo=… packLines=… packEarliest=… packLatest=…`

Compare `histFirst` (ms) to the first ColumnarStore time and to ~08:00. `rebuilds > 0` supports the gap hypothesis.

Go inspect (tests / REPL, not the wire): `market.InspectNavigatorCoverage(symbol, interval)`.

FE still has `window.__navigatorCoverageV111` for store vs pack.

## What this chapter did not do

- No Frame / HistoryBus / `MaxLineBars` increase
- No N3.1 bootstrap/rebuild semantics change
- No new history manager
- No renderer change
- No V2 / N3.2 / extra-chart / oscillator live

**Later (separate, if census confirms):** controlled server-side historical bootstrap/backfill with epochs — not a FE clip undo. That is **not** authorized here.

## Tests

`go test ./market -run TestV113_`
