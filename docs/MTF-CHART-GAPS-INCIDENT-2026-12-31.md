# MTF-CHART-GAPS-INCIDENT-2026-12-31

Diagnostic record only. Not a spec. Not a freeze. Do not reopen **EXCHANGE-CONNECTION-RECOVERY-1** or ADR-017 from this file except a real regression plus new evidence.

## Outcome

| | |
|--|--|
| When | 2026-12-31, bot up from ~02:47; gaps noticed ~05:00–10:00 +08 |
| Symptom | Visual holes on **3m, 5m, 30m** (screenshot also **15m**). **1m** looked continuous |
| F5 | Did **not** clear gaps (operator, morning / before reload) |
| Later | Live `/api/history` at **17:27** and **20:16** +08: all five TFs contiguous (05:00–10:00 covered) |
| Reload | Bot restart restored complete charts |
| Status | **Operationally closed.** Root cause **unproven** |

Raw log: `diagnostics/2026-12-31-mtf-gap-retrospective-audit/terminal-20261231-0418-1106.log`  
Live witness: `diagnostics/2026-12-31-mtf-gap-live-history-witness/` (`endTimeMs=1798709245682`)

## Log (04:18–11:06)

- Combined WS: all native klines + `aggTrade`.
- **04:19:26** `gap-fill BTCUSDT 1m` REST timeout; **04:19:37** reconcile attempt 1/8 failed; **04:19:51** publishable.
- **12** disconnect → `Timeline Reconcile` → publishable. **0** `ingest tip gap`. **34** dial TLS rejects (`internetbaik.telkomsel.com` ≠ `fstream.binance.com`); later Dial succeeded. Do not disable TLS verify.
- **08:03:03** publishable. **08:03–10:00:** no unpublish, no reconcile, no tip-gap, no REST **error**. Next drop **10:00:18**.
- `[Master] gap-fill` = Fetch **error only**. Successful forced REST and 5m skip-if-healthy are **silent**. Missing `gap-fill` ≠ “REST did not run.”
- `HealProbe` logs **work TF 1m only**. It is not the gate.
- AggTrade counters are not kline-delivery proof.

Each `Timeline publishable` (including 08:03:03) means **every native Frame in RAM** passed `framesTimelineHealthy` then flush + `framesSeriesContiguous`. It does **not** certify `GetWindow` or the browser store.

## Architecture (do not re-audit unless contradicted)

**`timelinePublishable`** gates live `routeTick` / `onKlineBar` and WS `timeline_healing` / `timeline_publishable` / `timeline_state`. **`GetWindow` / `/api/history` do not read it.**

Reconnect: forced REST all native TFs → `framesTimelineHealthy` (internal + Cap tail) → Exact pending fill → flush → `framesSeriesContiguous` → publishable. Any REST **error** blocks **that** attempt.

After publishable: 5m `ReconcileAllKlineGaps` logs REST errors and **does not** flip the flag; success does **not** emit another `timeline_publishable`. Silent HTF (no later kline) does not `ingestTipGap`. **Stale-true flag** is a **separate** weakness — **not** shown as this incident’s 08:03–10:00 mechanism (no fill/error logged there).

## Proven vs not

| Claim | |
|--|--|
| Unstable path to Binance (resets, TLS mismatch, 04:19 REST timeout) | Observed |
| Reconnect gate is all-native RAM, not 1m-only | Source + 12 publishable cycles |
| Flag can go stale after publish | Source |
| Failed HTF REST / tip-gap in 08:03–10:00 | **Not in log** |
| Klines arrived on every TF 08:03–10:00 | **Unproven** |
| 08:45 F5 pack `times[]` | **Not captured** — cannot reconstruct |
| Where the holes lived (RAM vs SQLite∪RAM pack vs FE store) | **Unproven** |
| Stale flag caused the gaps | **Not established** |
| Reload restored charts | Operator |

If F5 was **after** 08:03 and used live `GetWindow`, RAM overlay should have covered overnight 15m (inside 3000-bar tip). Remaining explanations: F5 did not take that pack, or the pack still had a hole **then**. HAR missing.

## If it happens again

1. Do **not** restart first. Keep process + `history.db`.
2. Note which TFs are gapped.
3. Save **unfiltered** stdout.
4. **HAR of first F5 while gaps remain.** Live `endTime` only (not a morning cursor — that can Ensure/REST and poison evidence). Keep `/api/history` URL + `times[]`.
5. If `times[]` gapped → pack/RAM. If `times[]` complete and chart still blank → FE adoption.

Do not replay this architecture pass unless new evidence contradicts the table above. Do not diagnose with historical `endTime`.

## Separate follow-up (not this incident)

Periodic REST after publishable does not re-evaluate all-native health or emit a snapshot edge. Future chapter only if named. Do not fold into reconnect-gate or a new Ensure.
