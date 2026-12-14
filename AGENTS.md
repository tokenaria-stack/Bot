# Agents

Portable pointers only. **Laws** live in `.cursor/rules/jeweler-protocol.mdc` (Cursor always-on). Do not copy that file here.

- Identity: streaming-first market analysis engine (`market.Frame` / `Runtime`). Not a TradingView clone.
- New chat: read `docs/AGENT_HANDOFF.md`, then `docs/NOW.md`. Nothing else unless the task requires it.
- Status / NEXT: `docs/NOW.md`. Named debts: `docs/OPEN_DEBTS.md` (search, do not ingest).
- Architecture: `docs/ARCHITECTURE.md` (sections for the task, not the whole file by default).
- New overlay / MTF indicator: `docs/INDICATOR_RULES.md` once (not a new-chat read).
- Why: `docs/DECISIONS.md`. Chronology: `docs/HISTORY.md`. Index: `MEMORY.md`.
- English in user chat. No commit/push, no git reset/stash, no browser/MCP unless the user asks. No Task/subagents or other-model consult unless the operator asks (`.cursor/rules/subagent-policy.mdc`).
- Preserve dirty working-tree files (drawing, Star, research).
- Do not delete Cursor chats or touch Cursor SQLite without explicit operator approval. Disk monitoring: `docs/AI_CONTEXT_AUDIT.md`.
