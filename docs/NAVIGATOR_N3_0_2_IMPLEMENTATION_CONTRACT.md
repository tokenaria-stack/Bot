# Navigator N3.0.2 — Live Integration Implementation Contract

**Status:** binding contract. No implementation. N3.1 is not authorized.

**Baseline:** branch `2026-07-06-puvo`, HEAD `7d5b515`. Evidence: `docs/NAVIGATOR_N3_0_AUDIT.md`, `docs/NAVIGATOR_N3_0_1_CONTRACT_AUDIT.md`. Those audits are not repeated here.

N2 / N2.1 remain frozen. This document does not change them.

---

## Frozen decisions

1. **Bootstrap** from Frame’s closed series for the stream’s timeframe. Bound = that Frame’s current closed RAM (native 3000 / 1s 9000). Record actual `n` and first/last OpenTime. No larger ring, no Navigator history store, no FE store, no Hist-1024 as Price limit. `Execute` once; engine then retains geometry past Frame/Hist eviction. Archive backfill is **not** N3.1.

2. **Demand** = enabled Navigator instances × timeframe. Shared identity ⇒ one stream. Hide-pane ≠ drop demand while enabled. Unused TFs stay zero. Oscillator panes OR into existing DAG-DEMAND on that TF. `extraTFs` is not Navigator demand.

3. **Identity** remains `symbol|interval|source|layer|digest|oscGen`. Layers and sources are separate streams. Budget **48 unique identities**. Pin demand &gt; 0. LRU only unpinned. Admission reject if pinned would exceed 48. No capacity increase. Re-demand after eviction = new epoch, honest shorter coverage.

4. **Epoch** is a new field, not `navigatorRetain.gen` (CAS stays). **Last applied** = engine `histTimes[n-1]` and `n`.

5. **Notify** only when `lastCommittedOpenTime` advanced **and** Cap treats that bar closed, after `UpdateKlineTick` returns (Hist already committed). Not inside `evalTick`. Not `resolve(rolling slice)` on ordinary closes.

6. **REST** pack-only: read canonical DTO, clip by requested time bounds. No ExtractDAG / ReplayDAG / Execute / Update on ordinary poll. No bootstrap on GET. No invented left-side lines.

---

## Notification payload (conceptual)

N3.1 names/types are implementation. Semantics are frozen:

| Field | Meaning |
|-------|---------|
| identity | Existing stream key parts |
| epoch | Bootstrap/reset generation of the **target** retain record |
| openTime | Committed bar OpenTime (ms) |
| source | Price / RSX / Wozduh |
| values | Price: High, Low, Close. Osc: Hist slot value for that close |
| oscGen | `RSXSettingsGeneration` for osc streams; 0 for Price |
| valid | Source value present and finite; false ⇒ do not `Update` that stream |

Runtime may fan out one closed bar to several identities (layers × enabled sources) with the **same** OpenTime. Each stream validates independently. Missing RSX does not block Price.

**Expected next OpenTime:** `data.NextBarOpen(lastApplied, interval)` (`data/bar_boundary.go`). Covers fixed steps, week, and `1M`. Do not hardcode `+60000`.

**Expected Update index:** `n == len(engine.histHigh)` after last applied. Compare OpenTime/values **before** `Update`. Wrong-index `Update` is not an ignore path.

---

## Validation table

| Condition | Action |
|-----------|--------|
| Next OpenTime == `NextBarOpen(last, interval)`, epoch matches, `valid` | `Update` once; refresh canonical DTO from engine |
| Same OpenTime, same values | Ignore |
| Same OpenTime, different values | Invalidate epoch; **N3.2** (no live mutate) |
| OpenTime &lt; last applied | Ignore live |
| Gap / not `NextBarOpen` | Rebuild: `Execute` on current Frame closed series, new epoch |
| Notification epoch ≠ retain epoch | Ignore (stale) |
| New epoch / empty retain / first demand | Bootstrap `Execute` |
| Osc `valid == false` | Skip that osc stream only |

Fingerprint `resolve` remains for bootstrap/rebuild series proof, not the live notify path.

---

## Ownership

| Owner | Owns |
|-------|------|
| Frame | Klines, `lastCommittedOpenTime`, DAG/Hist |
| Runtime | When both commit and Cap hold; notify; demand admit/release coordination |
| market Navigator cache/owner | Engines, epoch, pin, admission, canonical geometry/facts, `Execute`/`Update` |
| Server/REST | Read + time-clip pack |
| Frontend | Viewport, paint |

No second MarketStore, Hist, DAG, engine, or WS.

**N3.1 implementation labels (not new architecture):**

- **Demand table** does not exist today (`liveNavigators` is process-global panes). N3.1 adds refcount keyed by **stream identity**, incremented from enabled panes × TFs that actually host an enabled Navigator instance. Exact FE/workspace hook is N3.1 wiring.
- **`/api/state` has no Navigator `fromMs`/`toMs` today** (`endTime` is unused on that path). N3.1 pack clip bounds: request `fromMs`/`toMs` **or** OpenTime span of candles already used for that chart pack. Either is projection-only; neither changes epoch. Prefer explicit ms bounds if the wire must clip independently of OHLC payload.
- Cap and commit disagree: **hold notify** until both true; do not Cap-ignore a committed bar forever (clock) and do not `Update` while Cap says forming.

---

## REST projection

- Clip with existing intersection semantics (`clipNavigatorLineToWindow`): keep lines that overlap `[fromMs, toMs]`; interpolate at the bound; do not fabricate geometry.
- Original `Time1`/`Time2` on the canonical record stay in the owner; packed overlay may use clipped copies.
- Viewport change may re-GET pack. It must not `Execute`, change identity, or widen bootstrap.

---

## Oscillator continuity

Enabled RSX/Wozduh pane ⇒ DAG-DEMAND on that TF (existing `SetRSXDemand` / `SetWozduhDemand` sockets). Bootstrap: existing `ReplayDAGKlines` / extract **once** for that epoch’s closed kline list; `oscGen` recorded. Live: Hist lookback 1 after the same close. One OpenTime sequence. No Price substitute. No auto-enable. HTF-on-oscillator empty.

Price may ship first in N3.1 if osc demand join is deferred **inside the same chapter only as a slice**, not as a permanent Price-only architecture.

---

## N3.1 scope

In:

1. Bootstrap demanded streams from Frame closed series.
2. Pin admitted identities; reject over 48 pinned.
3. Runtime notify after commit ∧ Cap.
4. Live `Update` per table.
5. Rebuild only on gap/epoch.
6. Ordinary REST pack-only (stop ExtractDAG on `navigators=1`).
7. Price first-class immediately; RSX/Wozduh same contract, gated by pane demand.

Out: N3.2 heal/mutate-closed; archive backfill; Star Lens; strategies; new pipeline; LRU 48 change; `evalTick` engine; unrelated refactors.

---

## Corrections to the prompt

- Expected-step helper is already `NextBarOpen`, not a new clock.
- Three layers = up to three identities per source per TF; admission math must use that.
- Clip-to-calculation-tail is a **pack bug** relative to this contract; N3.1 must stop clipping only to `GetKlinesTail` used for former ExtractDAG.
- Stale notify vs replaced epoch must be dropped (payload epoch), or a late `Update` can hit the wrong engine even with correct OpenTime.

N3.1 requires a separate explicit authorization.
