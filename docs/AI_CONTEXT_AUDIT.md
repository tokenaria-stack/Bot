# AI context audit

**Not billed usage.** Figures are `chars/4` (labelled ~tok). Cursor bills from Rules + Conversation + MCP + Skills, not from “file exists on disk.”

Measured in this checkout. Re-run the table if files move.

## Instruction sources (Cursor)

| Path | Load | Role |
|------|------|------|
| `.cursor/rules/jeweler-protocol.mdc` | **Always** (`alwaysApply`) | Engineering law |
| `.cursor/rules/senior-quant-architect.mdc` | **Always** | English, memory routing, load policy |
| `.cursor/rules/mcp-on-request.mdc` | **Always** | Browser/MCP opt-in |
| `AGENTS.md` | Cursor Agent + other agent CLIs | Pointers only; not a second protocol |
| Cursor user rules | Account, not this repo | git commit/PR protocol |
| MCP tool schemas | If MCP servers are enabled | Keep `mcp.json` empty |
| Skills | When a skill matches | Not project-autostart |

`docs/*.md` is **not** auto-injected. It costs tokens only when an agent **reads** it (or a tool dumps it).

## Size snapshot (chars/4 = ~tok, not billed)

| Path | Before ~tok | After ~tok | Load |
|------|-------------|------------|------|
| jeweler-protocol.mdc | 2583 | 3261 | always (lifecycle added) |
| senior-quant-architect.mdc | 1444 | 658 | always |
| mcp-on-request.mdc | 225 | 214 | always |
| **Always-on sum** | **4252** | **4133** | |
| AGENTS.md | — | 231 | if Cursor injects it |
| AGENT_HANDOFF.md | — | 746 | new chat read |
| MEMORY.md | 1296 | 218 | on demand |
| README.md | 479 | 561 | humans |
| NOW.md | — | 824 | new chat read |
| OPEN_DEBTS.md | 13848 | (register) | search named debt; not start-of-chat |
| ARCHITECTURE.md | 24324 | 24363 | task only |
| DECISIONS.md | 46241 | 46264 | task only |
| HISTORY.md | 25783 | 25796 | task only |

Obedient **new chat conversation read** (policy, not automatic):

- Before: role rule said read ARCHITECTURE (~24k ~tok) + often OPEN_DEBTS (~14k).
- After: HANDOFF + `docs/NOW.md` only. Architecture and OPEN_DEBTS not by default.

Recompute:

```bash
python3 -c "
from pathlib import Path
for rel in [
  '.cursor/rules/jeweler-protocol.mdc',
  '.cursor/rules/senior-quant-architect.mdc',
  '.cursor/rules/mcp-on-request.mdc',
  'AGENTS.md','docs/AGENT_HANDOFF.md','docs/NOW.md']:
    t=Path(rel).read_text(); print(rel, len(t), 'chars', len(t)//4, '~tok')
"
```

## Policy

**New chat:** `AGENT_HANDOFF.md` + `docs/NOW.md`. Do not read ARCHITECTURE (~24k ~tok), DECISIONS (~46k), HISTORY (~26k), or `OPEN_DEBTS.md` (~14k register) unless the task names them.

**New task in the same chat:** do not reread HANDOFF or NOW. Search the owning file.

The previous always-on **role rule told agents to read ARCHITECTURE at start**. That was the main avoidable conversation load (~24k ~tok per obedient new chat), not the 4k always-on rules.

## Manual Cursor check

Cursor Settings → agent context / Context Usage:

1. Rules (always-on `.mdc` + descriptions).
2. Whether `AGENTS.md` appears in Rules.
3. Conversation: first-turn file reads.
4. MCP: should be near-zero with empty `mcpServers`.

Do not claim API-dollar savings from this file.

File size on disk is **not** tokens in the model. Cursor `state.vscdb` growth is a **local disk** issue, not RAM and not billed context.

## Cursor storage monitoring (operator-approved only)

**SSOT for this procedure.** Laws: jeweler-protocol storage NEVER list. Do not add background scripts.

Typical path (macOS): `~/Library/Application Support/Cursor/User/globalStorage/state.vscdb`

Weekly, or after a large chat dump:

1. Record `state.vscdb` bytes and free disk (`df -h` on the volume).
2. If this is a new or reset database, store that size as the **baseline** (date + bytes) here or in operator notes — not in `NOW.md`.
3. Compare to the last measurement. Investigate a jump **before** the disk is critical (copies, WAL, leftover archives).
4. Recommend maintenance only with evidence. Do **not** vacuum, compact, GC, delete chats, or delete Cursor files unless the operator explicitly approves that step.

A new conversation does not shrink this database. Never reclaim Cursor disk by deleting project or git files.

## Baseline

| Date | `state.vscdb` bytes | Notes |
|------|---------------------|--------|
| (none yet) | — | Record on first operator-approved measurement |
