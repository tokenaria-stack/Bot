# Agent handoff

Start here in a **new** conversation.

## First read (mandatory)

1. This file (`docs/AGENT_HANDOFF.md`).
2. `docs/NOW.md`.
3. Stop. Understand current state before opening anything else.

Do **not** read `MEMORY.md` at startup. It is an optional index, not a handoff.

Laws are already injected (jeweler protocol). Identify the user’s task. Open **only** matching sections. Do not reread HANDOFF/NOW for a later task in the same chat.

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
| Strategy Lab specs | `docs/strategy-lab/` (task-only) |
| Human landing | `README.md` |
| Optional index | `MEMORY.md` |
| Context-load policy + Cursor disk | `docs/AI_CONTEXT_AUDIT.md` |

One fact, one file. Link; do not copy. Chat is not long-term memory.

## Strategy Lab

Do not repeat Compare audits. Do not redesign completed Compare UI. Do not reopen Aligned-4 or Compare V1–V1.2 without a demonstrated defect. Retired Compare-list sync is `STRATEGY-LAB-COMPARE-RETIRED-LIST-1`.

Pointer: `docs/NOW.md` (status) and `docs/strategy-lab/` (product/data/event specs, including frozen `STUDY-V0-A.md`, `RESEARCH-ARCHITECTURE-V1.md`, `STUDY-DEFINITION-GEOMETRY-V1.md`, `STUDY-DEFINITION-V4.md`, V4-B runner, and V3 orange-midline reviews). V0-B, **STRATEGY-LAB-STUDY-GEOMETRY-V1** (spec), **STRATEGY-LAB-STUDY-GEOMETRY-V1-READ-1**, **STRATEGY-LAB-STUDY-GEOMETRY-V1-PAINT-1**, **STRATEGY-LAB-STUDY-GEOMETRY-V1-D1-H4-DESC-1**, **STRATEGY-LAB-STUDY-V3**, **STRATEGY-LAB-STUDY-V4** (spec), and **STRATEGY-LAB-STUDY-V4-B** (runner) are frozen. Do not treat residual RSX v4 or geometry.v1 facts as Lens. Do not start M15.ChanMid − H1RSX latest-attached, V0-C, or Findings unless the operator names that chapter.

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

**STRATEGY-BUILDER-CONTRACTS-V1** is frozen as specification `624289b` (`docs/strategy-lab/STRATEGY-BUILDER-CONTRACTS-V1.md`). Audit evidence: `docs/strategy-lab/STRATEGY-BUILDER-ARCHITECTURE-AND-CONTRACTS-AUDIT-1.md`. Next named chapter: Microscope frozen evaluation-definition transport. Do not start Strategy Builder implementation until named.

Backtester V1 Go stack frozen: `starbacktest.Run` (includes capital sizing + `holdBars`; do not reopen except defect), `Project`, `Inspect`. Capital sizing freeze: `BACKTESTER-V1-CAPITAL-SIZING-AND-TIME-EXIT-IMPLEMENTATION-1` (`docs/strategy-lab/BACKTESTER-V1-CAPITAL-SIZING-AND-TIME-EXIT-SPEC.md`). Workspace spec frozen: `docs/strategy-lab/BACKTESTER-V1-UI-FOUNDATION-SPEC.md`. Adapter POST frozen: `BACKTESTER-V1-ADAPTER-IMPLEMENTATION-1`. Inspect GET + pins frozen: `BACKTESTER-V1-INSPECTION-AND-PIN-LIFECYCLE-1`. Chart/journal presentation frozen: `BACKTESTER-V1-CHART-AND-JOURNAL-PRESENTATION-1`. Star Microscope Backtester nav + Inspect polish frozen: `STAR-MICROSCOPE-BACKTESTER-TRADE-NAVIGATION-AND-INSPECTION-POLISH-1` (includes visual/PnL polish and Lens Indigo–Slate headers). Chart default visible width frozen: `CHART-DEFAULT-VISIBLE-BARS-300-1` (`HEALTHY_VISIBLE_BARS` = 300).

Lens Cross50: `STAR-LENS-RSX-CROSS50-1`. Lens Fast/Medium Dwell is a maximum: `STAR-LENS-RSX-EXTREME-MEDIUM-SEMANTICS-AND-INPUT-FIX-1`. Lens Fast/Steps stay in custom groups: `LENS-EVENT-CLAUSE-GROUP-PRESERVATION-FIX-1`. Lens Fast/Steps spec: `STAR-LENS-RSX-CRITICAL-ZONE-EXIT-V1` (exact Dwell superseded). Steps Break V2: `STAR-LENS-RSX-EXTREME-STEPS-BREAK-V2` (`docs/strategy-lab/STAR-LENS-RSX-EXTREME-STEPS-BREAK-V2.md`). Research process spec: `STRATEGY-LAB-STUDY-V0-A` — orange midline study contract (`docs/strategy-lab/STUDY-V0-A.md`). Evidence architecture: `STRATEGY-LAB-RESEARCH-ARCHITECTURE-V1` (`docs/strategy-lab/RESEARCH-ARCHITECTURE-V1.md`). Runner: `STRATEGY-LAB-STUDY-V0-B` frozen. Geometry (Discovery orange × RSX): `STRATEGY-LAB-STUDY-GEOMETRY-V1` spec; `STRATEGY-LAB-STUDY-GEOMETRY-V1-READ-1` interpretation; `STRATEGY-LAB-STUDY-GEOMETRY-V1-PAINT-1` matrix; `STRATEGY-LAB-STUDY-GEOMETRY-V1-D1-H4-DESC-1` D1/H4 descriptive stack; M15×H1 latest-attached not started. Interaction engine + orange-midline V3 reviews: `STRATEGY-LAB-STUDY-V3` frozen. Conditional parent: `STRATEGY-LAB-STUDY-V4` spec; `STRATEGY-LAB-STUDY-V4-B` runner (`STUDY-V4-IMPLEMENTATION.md`). Residual RSX v4 JSON is not Lens. V0-C and Findings not authorized. Research chrome: `STRATEGY-LAB-COMPARE-RETIRED-LIST-1` — Compare drops retired snapshots; `STRATEGY-LAB-CHAPTER-C1.1` / `STRATEGY-LAB-CHAPTER-C1` — Star Lens label explainer; `STRATEGY-LAB-CHAPTER-B2` — 1R distance %; `STRATEGY-LAB-CHAPTER-B1.1` / `STRATEGY-LAB-CHAPTER-B1` — Target/Outcome presets and Advanced fold; `STRATEGY-LAB-COMPARE-BASED-PARENT-1` — Compare children of BASED; `STRATEGY-LAB-CHAPTER-A` — MFE/MAE percent points + saved-child restore; `STAR-MICROSCOPE-CHAPTER-1` — Microscope ordinal + All conditions. Compact rows: `STAR-MICROSCOPE-CONDITION-INSPECTION-POLISH-1`. Population picker: `STAR-RESEARCH-WORKSPACE-V1-POP-STAGE-3`. Stages 1–2 and D1 BUILD remain frozen. Navigator: `EXTRA-NAVIGATOR-LOW-TF-MICROSCOPE-B`. Status: `docs/NOW.md`. Do not start D2, 0.5%-before-stop data, or Follow Star unless the operator asks.

## Working state

- Inspect `git status` and the diff of files **this task** changed. Large dirty/untracked tree: parked Navigator Overlay Lifecycle V1 and other pre-existing work. **STRATEGY-LAB-STUDY-V4-B** is frozen.
- Preserve all dirty and untracked files. Do not stash, reset, clean, checkout, commit, or push unless the user asks.
- **NAVIGATOR OVERLAY LIFECYCLE V1** is parked, not complete. Do not mix it into Strategy Lab.
- Minimum tests for the assigned task only. Do not run the full suite unless the operator asks. `go test ./server/` currently fails to compile on parked overlay `buildNavigatorOnlyState` — do not “fix” that unless the task is overlay.

## Progress

After a meaningful milestone: verify tests and git; write the owning SSOT (`save` / `accepted` / `freeze` in the role rule). Label implemented / tested / accepted / frozen honestly. Do not enlarge `MEMORY.md`. Do not paste ARCHITECTURE/DECISIONS/HISTORY into this file.

End of a chapter: remaining work + next authorized task in `docs/NOW.md`. Start a fresh chat when this session is too long; that does not shrink Cursor storage (`docs/AI_CONTEXT_AUDIT.md`).

## First-message template

```
Read docs/AGENT_HANDOFF.md then docs/NOW.md. Do not read MEMORY.md at startup.
English only. Aligned-4 and Compare V1–V1.2 are accepted; do not reopen without a defect.
Overlay lifecycle stays parked. Preserve dirty files. No browser/MCP. No full suite. No commit/push unless I ask.
```
