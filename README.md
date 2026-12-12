# Trading Bot

Institutional **streaming-first** market analysis engine for **Binance USDⓈ-M Futures**.

- NOT a TradingView clone
- NOT a retail signal bot
- NOT an indicator dump

Primary goal: deterministic market state (`market.Frame` / `Runtime`).  
Go data plane + DAG indicators + DDR Lightweight Charts.  
Default: `ENGINE_MODE=ChartOnly`.

## Read order

**Humans:** this page, then [`docs/NOW.md`](docs/NOW.md).
**New agent chat:** [`docs/AGENT_HANDOFF.md`](docs/AGENT_HANDOFF.md), then [`docs/NOW.md`](docs/NOW.md).

| File | Owns |
|------|------|
| [`.cursor/rules/jeweler-protocol.mdc`](.cursor/rules/jeweler-protocol.mdc) | Engineering law (always-on in Cursor) |
| [`docs/NOW.md`](docs/NOW.md) | Current status / NEXT / parked |
| [`docs/OPEN_DEBTS.md`](docs/OPEN_DEBTS.md) | Named debt register |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | How the system is built |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Why (on demand) |
| [`docs/HISTORY.md`](docs/HISTORY.md) | Closed chapters (on demand) |
| [`MEMORY.md`](MEMORY.md) | Index only |
| [`AGENTS.md`](AGENTS.md) | Portable pointers (not a second protocol) |
| [`docs/AI_CONTEXT_AUDIT.md`](docs/AI_CONTEXT_AUDIT.md) | Context-load policy; Cursor disk monitoring |

## Quick start

```bash
cp .env.example .env   # Futures keys
go build ./...
go test ./market/ ./server/ ./server/wire/ ./core/ ./indicators/ -count=1 -skip GoldenAudit
go run .               # dashboard :8080
```

## Package layout

```
exchange/     transport + Ingress (Authority, merge)
data/         SQLite + PersistenceQueue
market/       Frame, Runtime, streaming/snapshot, Boot
decision/     DECISION-CONTRACT-1 (research opinion; not live wire)
indicators/   streaming math (no go-talib)
core/         DAG runner + nodes
server/       HTTP/WS projection
web/          DDR charts (boot.js)
strategy/     doc.go beacon only
```

**Live import DAG:** `exchange → market → server/web`  
**Research opinion:** `forecast → decision → decisionresearch`

## Status

Do not treat this paragraph as NEXT. **Authoritative NOW:** [`docs/NOW.md`](docs/NOW.md).

Core 5.0 data plane and Core 6 docs OS are in (`4c320fb`). Chart camera/hydration family is frozen. Chrome window-mode chart height is frozen (`CHROME-ZOOM-STACK-OWNER-1`). Navigator island lifecycle is frozen (`TRENDLINE-NAVIGATOR-LIFECYCLE-1`). Tool dock freeze is `TOOL-DOCK-SHELL-V1` (`a69b54a`); closed-at-boot is accepted, not a second freeze. Indicator Menu Chapter 1 is **not** a freeze tag; 15m tests are in `98a7b7c`; RSX global-settings notice is in `5bed839`. Do not start Chapter 2 (MTF Period selector) unless the operator asks.
