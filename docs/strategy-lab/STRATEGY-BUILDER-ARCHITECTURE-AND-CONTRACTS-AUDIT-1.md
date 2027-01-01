# STRATEGY-BUILDER-ARCHITECTURE-AND-CONTRACTS-AUDIT-1

Read-only architecture audit and proposed contracts for Strategy Lab composition.

**Status:** operator accepted as historical evidence. Not a frozen contract. The accepted target contract is `STRATEGY-BUILDER-CONTRACTS-V1.md`. No implementation authorized.

**Mode:** read-only. No source changes. No tests required.

**Operator correction applied:** population counts are **qualifying candidates of a named universe**, not Stars as the only identity. Star is the current V1 candidate type.

---

## 1. Executive conclusion

The current architecture can support a visual Strategy Builder **without a second condition engine**, but it cannot support the target product by restyling Lens.

Proven reusable core:

- Go `starlens.Expr` is a real recursive All/Any tree.
- `EvaluateExprSource` evaluates that tree and returns per-node population counts.
- Lens already POSTs `clauses` + `expression` and paints live node counts.
- Backtester Run already consumes the same evaluate payload, then freezes membership.
- `starbacktest.Run` already refuses to Evaluate Lens. The fill loop consumes frozen members.

Proven structural conflicts with the target:

- Condition identity is **definition uniqueness**, not independent instances. Go rejects duplicate leaves. Lens catalog checkboxes are one-per-definition. JS `leafKey` collapses RSX events by `kind + interval`.
- There is no Entry tree and Exit tree. Entry is Lens membership. Exit is SL / TP / `holdBars`.
- Microscope currently explains a **flat clause list**. `getEvaluatedDefinition()` stores `expression` and then omits it, so Explain falls back to `ExprFromClauses` (flat AND). Nested Any-of membership and Microscope explanation can disagree.
- Layout is a right-column Backtester overlay, not stacked charts-over-tester. There is no Price Behavior Explorer.
- The live research path is Star-universe-centric (`StarRef`, Universe 8783, `Run([]StarRef)`). The frozen Backtester contract already reserved a replaceable Trigger socket. Rule-tree contracts must not bake Star into composition.

Most important architectural decision:

**One typed recursive rule tree. Many consumers. Go owns semantics. Frontend owns composition and paint. Lens remains research. Backtester remains execution. Microscope inspects evaluator outcomes.**

Do not start by rewriting Lens, the group engine, or `starbacktest.Run`.

---

## 2. Current architecture and proven data flow

### 2.1 Ownership today

| Concern | Owner | Evidence |
|---|---|---|
| Condition semantics | Go `forecast/starlens` | `clause.go`, `expr.go`, `expr_eval.go`, `explain.go` |
| Population draft + All conditions UI | `web/ui/star-lens-panel.js` | `draftClauses`, `draftExpr`, catalog checkboxes |
| Evaluate HTTP | `POST /api/research/star-lens/evaluate` | `server/star_lens_api.go` `handleStarLensEvaluate` |
| Explain HTTP | `POST /api/research/star-lens/explain` | `handleStarLensExplain` |
| Backtest membership | `server/backtest.Execute` → `liveEvaluatePass` | same `EvaluateExprSource` |
| Fill / SL / TP / hold | `starbacktest.Run` | does not Evaluate Lens |
| Microscope condition paint | `star-inspection-panel.js` + `star-inspection-conditions.js` | Explain JSON only |
| Terminal columns | CSS overlay | `#backtester` right column; Lens/Microscope in `#star-inspection` |

Frozen UI spec `BACKTESTER-V1-UI-FOUNDATION-SPEC.md` currently says Lens is the only condition editor. That is current accepted V1 product law. The Strategy Builder direction would supersede it only after operator acceptance.

### 2.2 Data flow

```
Catalog checkbox / group edit
  → star-lens-panel.js draftExpr + draftClauses
  → POST /evaluate { source, clauses, expression }
  → requestExpr → EvaluateExprSource
  → JSON { population, lensPass, pass, nodes, pictures }
  → Lens paints Kept / node counts / pair union

Backtester Run
  → getDraftPayload() { source, clauses, expression }
  → POST /api/research/backtests
  → liveEvaluatePass → EvaluateExprSource
  → period filter on DecisionAt
  → starbacktest.Run(frozen []StarRef)
  → Project / Inspect

Microscope
  → getEvaluatedDefinition() { source, clauses }   // expression omitted
  → POST /explain { clauses, expression: null }
  → requestExpr → ExprFromClauses (flat AND)
  → ExplainExpr → flat ClauseView[]
  → compact All conditions rows
```

### 2.3 Candidate identity today

Current Lens and Backtester V1 evaluate **Star rows**:

- Parent universe is a Star population (`source`, default `all`).
- Membership identity is `StarRef{Index, DecisionAt, Side}`.
- Backtester V1 trigger type is `"star"`.
- Frozen contract: Star is a **temporary V1 trigger**. Later trigger types must emit the same identity / side / knownAt / signalPrice shape. The fill engine consumes triggers, not Lens.

The rule tree is already candidate-agnostic in form (`Clause` + `Expr`). The **evaluator and universe** are Star-specific. Contracts below use **candidate** and **universe**. Star remains the V1 adapter.

---

## 3. Findings by audit area

Evidence table:

| Area | Current implementation | Status | Evidence | Required change |
|---|---|---|---|---|
| Recursive All/Any groups | Go `Expr` + JS `draftExpr` | EXISTS | `expr.go`; `EvaluateExprSource`; nested UI | Keep tree; stop flattening at consumer edges |
| Group operators preserved | `all_of` / `any_of` survive evaluate/save | EXISTS | evaluate/save POST `expression` | None for Boolean groups |
| Empty groups | Root empty allowed; nested empty rejected | EXISTS | `expr.validate`; `TestEmptyNestedGroupRejected` | Draft UI may keep empty groups; evaluate must stay fail-closed or explicitly pass-empty |
| Duplicate condition instances | Go rejects duplicate leaf JSON | CONFLICT | `validateUniqueLeaves` → `duplicate condition` | Allow independent instances with distinct IDs |
| Catalog uniqueness | One checkbox per coordinate / event TF | CONFLICT | `checkCoordinate` returns if `fieldDraftCount > 0` | Catalog stays definition picker; instances live in the tree |
| JS event identity | `leafKey` = `kind:interval` for RSX events | CONFLICT | `star-lens-panel.js` `leafKey` | Instance identity ≠ definition key |
| JS node `id` | Ephemeral `n1`, `n2`… | PARTIAL | `ensureExprIds`; Go `Expr` has no `id` | Persist stable instance IDs through Go JSON |
| Continuous operators | `>`, `>=`, `<`, `<=` | PARTIAL | `clause.go` Cmp* | Add typed operators only per condition category |
| Equal / range / increased / crossed as generic operators | Absent as generic operators | MISSING | no CmpEQ / range / delta ops | New typed kinds or operators; do not fake them in JS |
| Event conditions | Typed happened-within-N events | EXISTS | Fast/Med/Steps/Cross50/Div A/B/C | Keep event-age `0 ≤ T−E ≤ N` |
| Temporal sequences | Not present | MISSING | Boolean tree only | Out of this phase |
| Group short-circuit | `evalNode` walks every child | EXISTS as full eval | `expr_eval.go` | Keep full eval for traces unless a later contract adds Not evaluated |
| Unavailable vs fail | Explain keeps `unavailable`; `holds` treats missing as fail | PARTIAL | `explain.go`; `holdContinuous` | Membership law stays; inspection must not paint Unavailable as No |
| Lens live counts | Semantic edits re-Evaluate; fold does not | EXISTS | `evaluate` / `scheduleEvaluate`; fold only `paintDraftList` | Reuse for Strategy Builder preview |
| Node counts | `nodes[]` keyed by path `r.0.1` | EXISTS | evaluate JSON `nodes` | Bind counts to instance IDs, not only path |
| Pictures under Any-of | `pictureBase` ANDs flattened clauses | CONFLICT | `EvaluateExprSource` → `pictureBase` → `filter` | Pictures must follow tree membership, or be labeled as flat-AND |
| Lens vs Strategy Builder | All conditions is both research and composition | CONFLICT | Lens owns draft; Backtester Run reads Lens draft | Split composition UI; share evaluator |
| Entry / Exit trees | One membership expression | MISSING | Backtester Request has one `expression` | Separate Entry and conditional Exit inputs |
| Risk exits | SL / TP / `holdBars` | EXISTS | Backtester settings; frozen Run | Keep as execution rules, not Boolean leaves |
| Conditional exits | Absent | MISSING | no exit expression | New input; do not change frozen fill semantics until a named chapter |
| Microscope tree | Flat All conditions list | MISSING | `conditionsHtml` maps `explain.clauses` | Hierarchical Yes/No/Unavailable tree |
| Microscope uses last Evaluate definition | Clauses from last Evaluate | PARTIAL | `getEvaluatedDefinition` | Must also return `expression` |
| Microscope recalculation | Re-Explain one candidate | PARTIAL | Explain POST on inspect | Allowed if same Go evaluator + same frozen tree; JS must not recompute |
| Hide unavailable | Frozen polish hides unavailable rows | CONFLICT with target tree | `visibleItems` filters `unavailable` | Target tree must show Unavailable |
| Drag-and-drop | Leaves only; groups not draggable | PARTIAL | `draggable` on leaves; drop onto other parent groups as Any-of | Groups and instances must move; drop semantics must be explicit |
| Layout columns | Charts + Backtester column + Lens/Microscope dock | PARTIAL | `#backtester` CSS; screenshot 6 | Keep as Mode B |
| Stacked layout | Absent | MISSING | no stacked workspace | Mode A from same panels |
| Charts button | Closes Backtester | EXISTS | `data-act="close"` label Charts | Replace with layout toggle |
| Price Behavior Explorer | Absent | MISSING | no such UI | Later presentation chapter |
| Star-only population language | Current V1 universe is Stars | PARTIAL | `StarRef`, Universe 8783 | Contracts use candidate/universe; Star is V1 adapter |
| Trigger socket | Reserved | EXISTS | `BACKTESTER-V1-CONTRACT.md` §4; `starbacktest.Trigger` | Later non-Star triggers plug here |

### 3.1 Group composition

**Proven**

- `Expr` is recursive: leaf (`clause`) or group (`op` + `children`).
- No depth cap in Go.
- Evaluate, save, and Backtester POST carry `expression`.
- `requestExpr` keeps the tree when `expression` is present. If absent, it builds flat AND from `clauses`.
- Empty root is valid and passes the parent. Empty nested group is an error.
- JS `normalizeExpr` unwraps a non-root group with one child and drops empty nested groups.
- JS `unwrapVisual` hides single-child wrappers in paint. Evaluation still sees the stored tree after normalize.
- `evalNode` does **not** short-circuit. Every child is evaluated.
- Three-valued combine: All fails on any fail; All unavailable if no fail and any unavailable; Any passes on any pass.

**Inference**

Arbitrary Boolean nesting is already real in Go. The UI is nested, but identity, uniqueness, Microscope, and pictures are not fully tree-native.

**Flattening that still happens**

- `Expr.Flatten()` for RSX/coordinate requirements and picture bases.
- Microscope Explain currently flattens because expression is omitted.
- `starlens` package comment still says a lens is a temporary AND of clauses. That comment is stale versus `Expr`.

### 3.2 Condition identity and reuse

**Proven**

- Current Lens conditions are **definitions selected into a tree**, not independent instances.
- Go uniqueness key is the full marshaled `Clause` JSON.
- Two identical clauses in different groups are rejected.
- Two Fast clauses on the same TF with different `N` would be distinct in Go JSON, but JS `leafKey` is `kind:interval`, so reconcile keeps one.
- Catalog continuous check is one clause per field.
- JS assigns `id` for selection/DnD. Go `Expr` has no ID field, so transport drops it. Evaluation identity is path `r.0.1`.
- Move preserves the JS node object until normalize/repaint. Path identity changes when siblings move.
- Duplicate editor operation does not exist.

**Required**

- Definition = kind + typed parameters schema.
- Instance = stable ID + definition + local settings + place in a tree.
- Duplicate creates a new ID. Move keeps the ID. Edit of one instance does not rewrite another.
- Prepared facts stay keyed by definition/fact identity, not by instance ID.

### 3.3 Operators and typed configuration

**Proven**

- Continuous clauses already carry a typed comparator and bound.
- Event clauses carry interval, N, dwell, search, and Steps V2 knobs. They are not generic “Crossed Up” operators on an arbitrary series.
- Cross50 is a typed event: actual 50-line cross, latest match, event-age window.
- UI comparator editor exists for continuous coordinates (`data-coord-cmp`).
- There is no generic operator menu of the TrendSpider kind.

**Contract implication**

Operator menus must be generated from condition category. A Cross50 event must not offer Greater than. A continuous field must not offer Crossed Up unless a later typed crossing condition exists.

Current continuous set is incomplete versus the target examples: no Equal, no Within range. Those are new Go semantics, not UI labels.

### 3.4 Lens population calculations

**Proven pipeline**

1. `loadLens()` once: outcome rows + frozen coordinates.
2. Parent members resolved from `source`.
3. `EvaluateExprSource` walks every parent candidate.
4. Per candidate, leaf cache key is marshaled clause JSON. Identical clauses on the same candidate reuse the verdict.
5. `collectPass` rewalks the tree with that cache to fill node membership.
6. `pictureBase` builds self-excluded bases by AND-filtering flattened clauses.
7. HTTP returns counts, pass refs, **and** per-node `Pass` lists.
8. RSX events reuse `lensRSX` series cache. Identity: market, certified span, TF, research RSX fingerprint. No kline content-version.

**What is cached**

- Outcome table in process RAM.
- Closed RSX / fractal prep per certified series.
- Per-candidate leaf verdicts during one EvaluateExpr call.

**What is not cached**

- No membership-result cache across Evaluate POSTs.
- Each semantic edit POSTs a full parent walk.

**Triggers**

- Semantic edits call `evaluate()` or `scheduleEvaluate()` (40 ms).
- Group fold only toggles `exprOpen` and repaints. Counts come from `state.last.nodes`.
- Viewport pan updates chart-view count only. Membership stays.

**Bottlenecks proven from code, not invented**

- Full parent walk on every semantic edit.
- Evaluate JSON includes `pass` and every node's `Pass` list.
- `collectPass` is a second tree walk, mitigated by the per-candidate leaf cache.
- Picture bases re-filter flattened clauses.

No evidence that current Lens Evaluate is too slow for the existing Star universe after Div Fractal lookup freeze. Do not invent a new incremental engine until a measured bottleneck appears.

**Reuse for Strategy Builder**

Yes, for population preview: POST the same EvaluateExpr with the Entry tree (and later a named universe). Do not write a JS evaluator. Do not create a second catalog.

Repeated instances with identical settings should share prepared facts and per-candidate leaf verdicts. Distinct settings are distinct facts.

### 3.5 Backtester integration

**Proven**

- Backtester does not own a condition editor. Run reads Lens `getDraftPayload()`.
- Adapter Evaluate is the same `EvaluateExprSource`.
- `Run` receives frozen `[]StarRef`. Fill loop does not Evaluate clauses.
- Exits today: stop, target R, optional `holdBars`. These are execution rules.
- There is no conditional Exit tree.
- Frozen law: do not change `Run` / `Project` / `Inspect` except a real defect.

**Smallest future boundary**

```
Backtester Request
  universe / source
  entryExpression
  exitExpression?          // conditional exits, later chapter
  risk/execution settings  // SL, TP, hold, sizing, fees
```

V1 can keep posting the current Lens/Strategy draft as Entry membership. Conditional exits are a later named chapter because they change when a trade closes.

### 3.6 Microscope inspection

**Proven**

- Inspect loads Star inspection JSON plus Explain.
- Explain is a **new Go evaluation of one candidate**, not a stored Evaluate trace.
- `ExplainExpr` returns root verdict + **flattened** `ClauseView` list. Group nodes are not in the Explain payload.
- UI paints a flat All conditions list with PASS/FAIL color. Unavailable rows are hidden.
- Tip text still says membership requires all conditions.
- `state.evaluated` stores `expression`, but `getEvaluatedDefinition()` returns only `source`, `parentId`, `clauses`.
- `fetchExplain` sends `expression: def.expression || null`, which is therefore always null.
- `requestExpr(nil, clauses)` becomes flat AND.

**Consequence**

For a nested Any-of draft, Lens/Backtester membership can pass a candidate that Microscope explains as failing the flattened AND. That is a current inspection defect relative to nested groups, independent of the future Strategy Builder.

**Trace retention**

Storing a full per-candidate tree for every Evaluate of ~8783 Stars is unnecessary for population preview. Node counts already exist.

Lowest-cost reliable inspection:

1. Freeze the evaluated tree with the last Evaluate / last Run.
2. On inspect, Go Explain that **same tree** for one candidate and return node outcomes keyed by instance ID.
3. Microscope paints that payload. No JS rule engine.
4. Optional later: Run pack may store entry/exit traces for traded candidates only.

Do not store Not evaluated unless evaluation starts short-circuiting. Current engine evaluates every child, so inspection can show Yes / No / Unavailable for every node.

### 3.7 Layout integration

**Proven**

- Charts live in `#workspace-grid`.
- Backtester is an absolute right column (`--bt-width`), left of the tool dock and Lens/Microscope rail.
- Charts button closes Backtester and restores ordinary charts.
- Panel state lives in JS modules (`StarLens`, `Backtester`, `StarInspection`), not in the column CSS.

**Inference**

Stacked and column modes can share the same panel instances if layout only changes hosts and splitters. Switching layout must not remount Lens, reset the draft, or POST a new backtest.

Stacked mode must keep Lens independently reachable. Strategy Builder is not a replacement for Lens research.

---

## 4. Reusable existing components

| Component | Reuse |
|---|---|
| `starlens.Clause` kinds and validators | Condition definitions |
| `starlens.Expr` / `EvaluateExprSource` / `CombineVerdict` | Boolean composition and population membership |
| Event-age `0 ≤ T−E ≤ N` | Event instance semantics |
| `lensRSX` + fractal prep | Prepared facts |
| Lens catalog metadata | Searchable definition catalogue |
| Lens DnD / group / All-Any select | Interaction seed, not the final editor |
| Evaluate `nodes[]` counts | Live population preview |
| Backtester adapter Evaluate → freeze members → Run | Execution boundary |
| Trigger socket | Future non-Star entries |
| Microscope Explain path | Inspection, after it receives the real tree and group outcomes |
| Existing dock + Backtester column | Mode B |

---

## 5. Proven gaps and risks

1. **Definition uniqueness blocks repeated instances.** This is the hard engine conflict.
2. **Microscope drops the expression.** Nested groups are already unsafe to inspect.
3. **Pictures AND the flattened clause list.** Any-of Lens histograms can describe the wrong set.
4. **Path identity is unstable.** Counts keyed only by `r.0.1` break after reorder unless rebound.
5. **Star-centric adapters.** Fine for V1. Wrong as the composition contract.
6. **Conditional exits do not exist.** Do not overload `holdBars` or Lens outcome clauses as strategy exits.
7. **Frozen “Lens is the only editor”** conflicts with a dedicated Strategy Builder. Needs explicit product acceptance.
8. **Frozen Microscope hide-unavailable** conflicts with a Yes/No/Unavailable tree.
9. **God-object risk:** putting Entry, Exit, Lens research, population preview, and Microscope into `star-lens-panel.js`.
10. **Second evaluator risk:** painting TrendSpider-like rows in JS and computing pass/fail in the browser.
11. **Live preview vs Run:** qualifying-candidate count is not trade count. Occupancy, period, SL/TP, and later conditional exits change trades.
12. **Expand/collapse must stay presentation-only.** Current Lens already does this. Do not “improve” it into a re-Evaluate.

---

## 6. Proposed contracts A–H

These are proposals. They are not accepted until the operator says so.

Language rule: **candidate**, **universe**, **instance**. Star is the current V1 candidate.

### Contract A — Rule tree

```
RuleNode
  id            stable instance/group id
  kind          group | condition

Group
  op            all | any
  children      RuleNode[]

ConditionInstance
  definitionId
  timeframe?
  operator
  operands
  parameters
```

- Recursive JSON. Groups may contain groups.
- Empty nested groups are draft-legal and evaluate-illegal, or evaluate as explicit fail. Pick one at acceptance. Current Go: nested empty is illegal; empty root passes.
- Missing/unavailable child uses current three-valued combine.
- Serialization must round-trip IDs. Go must stop dropping instance identity.
- Duplicate definition leaves are legal when IDs differ.

### Contract B — Condition definition and instance

- **Definition:** reusable typed kind (Div Fractal A, continuous field, Cross50, …) plus allowed operators and parameter schema.
- **Instance:** one use in one tree, with its own ID and settings.
- Prepared facts key off definition + market span + TF + settings that change math. Two instances with identical settings share facts.
- Lens catalog remains a definition browser. Checking a box may add **one** instance; it must not be the only way to place a second instance.
- Lens may show `Used ×N` for the selected strategy. That count is composition metadata, not a checkbox state.

### Contract C — Evaluation semantics

- Go evaluates the tree recursively.
- Preserve current three-valued All/Any rules unless a later accepted change says otherwise.
- Preserve event-age, Fast/Medium max-dwell, Steps V2, Cross50, Div Fractal lookup.
- Membership: only `pass` holds. Unavailable does not hold. Explain still reports unavailable separately.
- Default: evaluate every child so traces are complete. If short-circuit is added later, skipped children are `not_evaluated`, never `no`.
- No ordered sequence engine in this version.
- Population Evaluate and single-candidate Explain must use the same tree and the same leaf semantics.

### Contract D — Population preview

- Measured set: candidates in the named universe/parent that pass the preview tree.
- Label: qualifying candidates. Not trades.
- Semantic edits invalidate preview: add/remove/duplicate/move if meaning or membership changes, operator, parameter, TF, All↔Any.
- Presentation does not invalidate: expand/collapse, open/close dropdown, layout switch, selection chrome.
- Expand reveals already-current node counts.
- Reuse `EvaluateExpr` and prepared facts. Identical instance settings share leaf work.
- Zero / small counts stay visible before Run.
- Strategy Builder preview may call the same Evaluate endpoint. It must not invent a second population engine.
- Universe is an input. V1 universe remains the current Star parent until a later trigger chapter.

### Contract E — Microscope evaluation trace

- Inspection payload is Go-produced for one candidate:
  - tree of groups and instances
  - each node: `yes` / `no` / `unavailable` / `not_evaluated`
  - group result and which children decided it
- Map by instance ID.
- Microscope paints the trace. It does not recompute operators.
- A fresh Explain of the frozen tree for one candidate is allowed. A different tree, flattened AND, or JS reimplementation is not.
- Unavailable is visible. It is not No.
- Population Evaluate need not retain every candidate’s full trace.
- Run inspection may later attach entry/exit traces for the selected trade.

### Contract F — Backtester boundary

- Entry rule tree produces candidate membership / triggers.
- Conditional Exit rule tree, when added, is a separate input.
- SL, TP, hold, sizing, fees, concurrency remain execution/risk inputs.
- `Run` stays the fill owner. Adapter may change how members/triggers are produced. Frozen fill semantics stay until a named execution chapter.
- Pack stores the frozen entry definition (and later exit definition) used for that run.
- Microscope trade view reads ledger + stored traces / Explain of the frozen trees.

### Contract G — Editor operations

| Operation | Identity | Preview |
|---|---|---|
| Add condition/group | New ID | Invalidate |
| Delete | Remove that ID | Invalidate |
| Duplicate | New ID, copied settings | Invalidate |
| Move / reorder | Keep ID | Invalidate if membership meaning can change; at minimum rebind counts |
| Change group op | Keep group ID | Invalidate |
| Change instance settings | Keep ID | Invalidate |
| Expand/collapse | Keep IDs | No Evaluate |

Drag-and-drop moves instances and groups. Drop-to-group-as-Any must not be the only grouping gesture. Invalid drafts stay visible and fail closed on Evaluate/Run.

### Contract H — Layout boundary

- Mode A stacked: charts above; Backtester below; Entry and Exit editors visible together.
- Mode B columns: charts | Backtester | Lens, as now.
- One Lens instance, one Backtester instance, one Microscope instance.
- Layout toggle lives on the Backtester header, replacing Charts.
- Switch preserves draft, selected run, selected candidate/trade, chart camera.
- Switch does not Evaluate and does not Run.
- Lens research remains available in both modes.

---

## 7. Current behavior that must remain unchanged

Until a named chapter supersedes them:

- Event-age `0 ≤ T−E ≤ N`.
- Fast/Medium Dwell is a maximum. Steps V2 membership. Cross50 latest matching cross. Div Fractal newest `E ≤ T`, no older-event fallback.
- Group preservation for Fast/Steps parameter edits.
- Evaluate membership: only pass holds. Viewport does not shrink membership.
- Discovery/holdout split. Holdout wall.
- Backtester V1: Lens/adapter supplies frozen members; `Run` does not Evaluate; 15m execution; SL/TP/`holdBars`; ledger SSOT; JS does not recompute PnL.
- Star remains the V1 trigger. Fill engine stays trigger-shaped.
- `decision` stays off this path. No `execution/` package.
- Frozen Microscope trade navigation and Backtester presentation, except where a later accepted chapter explicitly changes condition-tree inspection.

---

## 8. Open decisions requiring product approval

1. Accept Strategy Builder as a new owner of Entry/Exit composition, superseding “Lens is the only condition editor.”
2. Empty nested groups: keep current reject, or allow draft empties that fail closed on Run.
3. Population preview universe: current Star parent only for V1, or a named universe selector now.
4. Whether Strategy Builder live preview uses Entry tree only, or Entry plus conditional Exit. Exit preview is not trade count.
5. Microscope unavailable rows: keep current hide, or show Unavailable in the new tree.
6. Whether first implementation allows repeated instances before generic operators (Equal, range, Increased, Crossed).
7. Conditional Exit chapter timing versus layout/editor chapter.
8. Whether Lens checkbox catalog remains, with usage counts, after the builder exists.
9. Price Behavior Explorer: later presentation, not part of the rule-tree foundation.
10. Whether Evaluate JSON should stop shipping every node's full `Pass` list on preview, and send counts plus root pass only.

---

## 9. Recommended implementation phases and dependencies

No phase starts until this audit and the contracts are accepted.

1. **Contracts freeze.** Accept A–H, including candidate/universe language and Microscope expression fix as a prerequisite defect if nested groups remain in production.
2. **Identity + tree transport.** Stable IDs, allow repeated instances, Explain/Evaluate/Backtester all carry the same tree. Smallest engine change. Preserve event semantics.
3. **Strategy Builder UI.** Entry and Exit editors, typed operators, DnD, frames. Population preview via existing Evaluate. No Run rewrite.
4. **Layout modes.** Shared panels, stacked and columns, header toggle. No Evaluate on switch.
5. **Lens / Microscope integration.** Usage counts; hierarchical Yes/No/Unavailable tree from Go traces.
6. **Later, separately:** conditional exits; non-Star triggers; Price Behavior Explorer; ordered sequences only after a concrete use case.

Do not begin with a Lens rewrite, a new group engine, or a `Run` change.

---

## 10. Corrections to the pre-audit design notes

These notes were directionally right and incomplete against the code.

| Note | Audit correction |
|---|---|
| Population count = Stars | Current V1 universe is Stars. Contracts must say qualifying candidates of a named universe. |
| Architecture may already be sufficient | Recursive Boolean groups exist. Instance identity, Microscope tree transport, Exit trees, and Star-only adapters do not. |
| Microscope must not recalculate | Current Microscope already re-Explains one Star. That is acceptable if it uses the frozen tree. The defect is that it currently does **not** receive the tree. |
| Short-circuit unknown | Proven: current `evalNode` evaluates every child. |
| Expand should refresh stats | Current fold already shows last node counts and does not Evaluate. Keep that. |
| Nested groups enable long chains | Nested All/Any is Boolean only. Event-age is “happened within N of the candidate,” not an ordered multi-stage chain. |
| Lens live stats can be reused | Yes, EvaluateExpr + node counts. Pictures under Any-of currently AND flattened clauses and must not be reused blindly. |
| Shared panels for two layouts | Feasible. Current layout is overlay columns, not a general layout manager. |
| Conditional exits vs risk exits | Agreed, and currently only risk/time exits exist. |

---

## 11. Inspected files

Grouped by responsibility. Additional files were opened only to prove a call path.

**Group model / evaluation**

- `forecast/starlens/expr.go`
- `forecast/starlens/expr_eval.go`
- `forecast/starlens/expr_test.go`
- `forecast/starlens/clause.go`
- `forecast/starlens/eval.go`
- `forecast/starlens/explain.go`
- `forecast/starlens/doc.go`
- `forecast/starlens/population.go`
- `forecast/starlens/catalog.go`

**Lens UI / population**

- `web/ui/star-lens-panel.js`
- `server/star_lens_api.go`
- `server/star_lens_rsx.go`

**Backtester**

- `web/ui/backtester.js`
- `server/backtest/pipeline.go`
- `server/backtest_api.go`
- `starbacktest/engine.go`
- `starbacktest/ledger.go`
- `docs/strategy-lab/BACKTESTER-V1-CONTRACT.md`
- `docs/strategy-lab/BACKTESTER-V1-UI-FOUNDATION-SPEC.md`

**Microscope**

- `web/ui/star-inspection-panel.js`
- `web/ui/star-inspection-conditions.js`

**Layout**

- `web/style.css` (`#backtester`, dock padding)
- `web/ui/tool-dock.js`
- `web/index.html` (script/dock hosts)

**Prepared facts (dependency of Evaluate)**

- `forecast/starlens/rsx_div_fractal.go` (prep hook only)
- `forecast/starlens/rsx_source.go`

No repository-wide architecture review. No indicator survey. No test run.
