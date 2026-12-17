# Agent handoff

Start here in a **new** conversation. Do not load architecture, decisions, or history in full unless the task needs them.

## What this is

Institutional streaming-first market analysis for Binance USD-M futures. Primary goal: deterministic `market.Frame` / `Runtime`. Trading opinion is `decision/` and is not on the live wire.

## Authoritative files

| Subject | SSOT |
|---------|------|
| Engineering law | `.cursor/rules/jeweler-protocol.mdc` |
| English, memory, freeze keywords | `.cursor/rules/senior-quant-architect.mdc` |
| Browser / MCP | `.cursor/rules/mcp-on-request.mdc` |
| Portable pointers | `AGENTS.md` |
| **NOW / NEXT / frozen / parked / dirty** | `docs/NOW.md` |
| Named debts | `docs/OPEN_DEBTS.md` (search; not a start-of-chat read) |
| How the system is built | `docs/ARCHITECTURE.md` |
| Why a choice exists | `docs/DECISIONS.md` |
| Closed chapters | `docs/HISTORY.md` |
| Human landing | `README.md` |
| Index | `MEMORY.md` |
| Context-load policy + Cursor disk | `docs/AI_CONTEXT_AUDIT.md` |

One fact, one file. Link; do not copy. Chat is not long-term memory.

## Mandatory new-chat read

1. This file.
2. `docs/NOW.md`.
3. Laws are already injected (jeweler protocol). Do not re-read it unless you need a specific invariant.

Then stop. Identify the user’s task. Open **only** matching sections. Do not reread this file or `NOW.md` for a later task in the same chat.

## Read only when the task needs it

| Task | Open |
|------|------|
| Named debt / freeze catalog line | `OPEN_DEBTS.md` (search the id; not the whole file) |
| Import DAG, Frame, live path, pane size | Relevant `ARCHITECTURE.md` section |
| “Why not X?” / rejected approach | `DECISIONS.md` heading search |
| Old freeze SHA / what shipped | `HISTORY.md` heading search |
| Indicator math | Owning package + tests, not this folder |
| New overlay / MTF indicator, calc lifecycle, settings, legend, history, paint | `docs/INDICATOR_RULES.md` (section J = slot contract; not a new-chat read) |

## Frozen tip

`EXTRA-NAVIGATOR-LOW-TF-MICROSCOPE-B` is the current freeze. Extra microscope HISTORY on native 1m/3m/5m uses series-covered islands only; coverage demand does not live-tip bootstrap. `EXTRA-RIGHT-APPEND-V1` stays frozen. Extra right-append at the 9000-bar cap preserves a valid extra viewport across oldest-prune eviction. `EXTRA-RIGHT-PAGING-V1` stays frozen (overlap is not EOF). `STAR-SYNC-SLOT-LOCAL-UI-1` stays frozen. `STAR-SYNC-EXTRA-HISTORY-1`, `STAR-SYNC-TO-STAR-2B`, `WOZDUH-RSX-DEFAULT-SETTINGS-V1`, `EXCHANGE-CONNECTION-RECOVERY-1`, `WOZDUH-CROSSOVER-HOST-ISOLATION-1`, `WORKSPACE-ROSTER-P1`, `MTF-LEGEND-COLLAPSE-D`, `MTF-NAV-MA-SLOT-SETTINGS-C1`, `MTF-RULER-EVERY-CHART-A`, `WOZDUH-STAR-INTERACTION-2A`, `DRAWING-OBJECT-SETTINGS-V1`, `DRAWING-CHAPTER-5-V1`, `WEEKEND-RANGE-1`, `MOON-PHASES-1`, `BB-BANDS-1`, and `MA-LINES-1` stay frozen. Status and limits: `docs/NOW.md` and `docs/OPEN_DEBTS.md`. Do not start Follow Star unless the operator asks. Extra-chart Navigator, MA, and SVP are accepted in `MTF-EXTRA-INDICATORS-B`.

## Working state

- `git status` and the diff of the files this task changed. Do not reread the cleanup archive or the debt register unless the task depends on them.
- HEAD is the tip. A freeze SHA (e.g. `be441bb`) may be an ancestor of HEAD.
- Dirty and untracked files are unfinished or parked unless `docs/NOW.md` / the freeze catalog says frozen **and** that path is committed.
- Parked research stays dirty. **NEXT** is overlay lifecycle (`docs/NOW.md`; dirty, not committed). Extra History Paging V1 and Extra Slot Microscope V1 are accepted, not freezes. Extra Navigator low-TF microscope B, Extra Right Append V1, Extra Right Paging V1, and Workspace Nav Lifecycle 1 are frozen.
- Do not stash, reset, clean, checkout, commit, or push unless the user asks.

## Progress

After a meaningful milestone: verify tests and git; write the owning SSOT (`save` / `accepted` / `freeze` in the role rule). Label implemented / tested / accepted / frozen honestly. Do not enlarge `MEMORY.md`. Do not paste ARCHITECTURE/DECISIONS/HISTORY into this file.

End of a chapter: remaining work + next authorized task in `docs/NOW.md`. Start a fresh chat when this session is too long; that does not shrink Cursor storage (see `docs/AI_CONTEXT_AUDIT.md`).

## First-message template

```
Read docs/AGENT_HANDOFF.md and docs/NOW.md.
English only. Do not start Chapter 2 / MTF Period selector.
Do not touch Star or research. Do not stash or reset dirty files. Drawing Chapter 5 and object-settings V1 are frozen.
No browser/MCP. No commit/push unless I ask.
```
