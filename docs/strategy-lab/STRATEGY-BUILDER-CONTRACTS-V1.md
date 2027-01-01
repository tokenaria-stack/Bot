# STRATEGY-BUILDER-CONTRACTS-V1

Accepted architecture and product contracts for Strategy Builder.

**Status:** operator accepted / frozen as specification. Implementation is not authorized until a named chapter. Do not reopen except a real spec defect.

**Evidence:** `docs/strategy-lab/STRATEGY-BUILDER-ARCHITECTURE-AND-CONTRACTS-AUDIT-1.md`. That audit remains the historical record of current architecture. This document does not replace it.

**Does not amend:** frozen Backtester V1 specs, Lens event laws, or `Run` / `Project` / `Inspect`. Those files stay unchanged. Where this contract supersedes a former product rule, the supersession is recorded here.

---

## 1. Purpose

Convert the audit findings and the accepted product decisions into explicit contracts for later implementation.

This document does not repeat the audit. It does not authorize Go, JavaScript, HTTP, layout, or Microscope work.

---

## 2. Accepted architecture

Four responsibilities:

| Owner | Job |
|---|---|
| **Lens** | Research and population exploration. |
| **Strategy Builder** | Entry and Exit composition. |
| **Backtester** | Simulation and execution. |
| **Microscope** | Explanation and inspection. |

Laws:

- Go owns condition semantics and evaluation.
- The frontend constructs and paints rule trees. It does not implement condition semantics.
- The existing recursive All/Any engine is retained.
- No second evaluator, no second condition catalogue, no Lens replacement, no Backtester V1 rewrite.
- Strategy Builder must not become a new god object inside `star-lens-panel.js`.
- Lens, Strategy Builder, Backtester, and Microscope may share definitions, prepared facts, and the Go evaluator. They do not share one owner.

### Go `Expr` must change

The recursive evaluation engine, All/Any logic, three-valued combination, and existing leaf semantics remain.

The `Expr` data model must change where required to support:

- Stable group and condition-instance IDs.
- Repeated instances of the same condition definition.
- Identity preservation through serialization, Evaluate, Explain, and Backtester snapshots.
- Independent editing of repeated instances.

This is an identity and validation extension. It is not a new group engine.

Current Go `Expr` has no ID field and rejects duplicate leaves. Those two facts must change. Leaf math must not.

---

## 3. Ten accepted product decisions

1. Strategy Builder becomes the dedicated Entry/Exit composer. This supersedes the former V1 product rule that Lens is the only condition editor (`BACKTESTER-V1-UI-FOUNDATION-SPEC.md` §3).
2. Empty groups are allowed during Strategy Builder editing and marked incomplete. They are invalid for Strategy Builder evaluation and Run.
3. A named universe selector is included now. It reuses the existing Lens named parent/universe system, including BASED cuts and saved snapshots.
4. Live population preview evaluates Entry only.
5. Microscope must visibly represent Unavailable as a state distinct from No.
6. Repeated condition instances are supported before additional generic operators such as Equal, Within Range, Increased, and Crossed.
7. Conditional exit execution comes after the editor and layout chapters.
8. The Lens checkbox catalogue remains available and gains usage counts for the selected strategy.
9. Price Behavior Explorer is a later, separate presentation chapter.
10. Keep the complete `nodes[].Pass` lists in Evaluate responses for V1. Do not optimize this payload prematurely.

Decision 5 applies to the future hierarchical Microscope tree. The transport correction in sequence step 2 does not by itself ship that tree. Until that later chapter, current compact Microscope presentation stays, except that Explain must receive the frozen evaluation definition.

---

## 4. Ownership after this contract

| Concern | Owner |
|---|---|
| Condition definitions and leaf semantics | Go `forecast/starlens` |
| Recursive All/Any evaluation | Go `Expr` engine |
| Research catalogue, populations, Compare | Lens |
| Entry/Exit composition | Strategy Builder |
| Named universe selection | Existing Lens parent/universe system, reused by Strategy Builder |
| Live Entry preview | Go Evaluate of the Entry tree against the selected universe |
| Membership freeze, fills, SL, TP, hold, ledger | Backtester V1 |
| Explanation of a selected candidate or trade | Microscope, from Go outcomes of the frozen definition |

Lens remains independently useful. Strategy Builder does not absorb Compare, population lineage, or research pictures.

Backtester Run consumes a validated Entry definition and the selected named universe. It does not become the condition editor.

---

## 5. Contract A — Empty groups and validation

Two contexts. Do not merge them.

### 5.1 Lens research

The existing empty Lens root remains valid research pass-through.

With no research filters, the parent population passes through unchanged.

Do not change this behavior to accommodate Strategy Builder.

### 5.2 Strategy Builder

Draft empty groups are permitted while editing.

- Empty groups are visibly marked incomplete.
- An incomplete Entry tree is not a valid strategy.
- An incomplete Entry tree must not report the parent universe as a qualifying strategy population.
- An empty Entry root must never admit the entire universe.
- Preview reports the draft as invalid/incomplete. It does not present a misleading qualifying count.
- Backtester Run is blocked until Entry is valid.
- Go owns authoritative validation.
- Frontend validation may give immediate feedback. It does not replace Go validation.

The same recursive `Expr` infrastructure may be reused. The validation context must be explicit: Lens research versus Strategy Builder Entry.

---

## 6. Contract B — Universe, candidate type, and trigger

Keep these three concepts separate.

| Concept | Meaning | V1 |
|---|---|---|
| **Universe** | Named set of candidates to evaluate | Existing Lens named parent: BASED cuts and saved snapshots |
| **Candidate type** | What one candidate represents | Star |
| **Trigger** | How a qualifying candidate becomes a Backtester entry | Star trigger |

Rules:

- Reuse the existing Lens named parent selector. Do not build a parallel universe system.
- Rule-tree contracts use candidate / universe / instance language.
- Do not bake `StarRef` into the rule-tree model.
- Do not replace the existing V1 trigger adapter.
- A later candidate type or trigger type is a later chapter. It must not rewrite the fill engine.

Qualifying-candidate count is the number of candidates in the selected universe that pass Entry. It is not a trade count.

---

## 7. Contract C — Condition definitions and instances

**Condition definition**

- Reusable condition kind and its typed configuration schema.
- Belongs to the existing Go condition catalogue.

**Condition instance**

- One independent use of a definition in a specific rule tree.
- Has a stable unique ID.
- Owns its local configuration as required by that definition.

Configuration is typed by condition kind. It is not one generic operator record forced onto every condition.

- A continuous comparison may carry a comparator and bound, for example Greater than.
- An event condition such as Div Fractal A carries its own event parameters and event-age semantics. It does not need a generic `operator` field.
- `operator`, `operands`, `timeframe`, and `parameters` appear only when that definition’s schema uses them.

Identity laws:

- Repeated instances of the same definition are legal.
- Each instance can have independent settings.
- Duplicate creates a new instance ID.
- Move/reorder preserves the instance ID.
- Editing one instance cannot alter another.
- Group nodes also have stable IDs.
- Serialization preserves IDs through Evaluate, Explain, save, and Backtester snapshots.
- Go `Expr` must carry the identity required to distinguish instances.
- Go must no longer reject repeated leaves solely because their condition definitions are identical.
- Node counts and explanations bind to instance IDs. Tree paths such as `r.0.1` are not identity.

Caching keys off reusable computational facts and the settings that change math. It does not key blindly off instance IDs.

Identical instances may reuse prepared facts. Independent instances remain independently editable.

The Lens catalogue remains a definition browser. It is not the only place a condition instance can be created.

Lens usage counts show how many instances of a definition are used in the selected strategy. That count is composition metadata, not checkbox state.

### Operators in this version

V1 Strategy Builder exposes the operators and parameters that current Go conditions already support.

Additional generic operators such as Equal, Within Range, Increased, Decreased, Crossed, Crossed Up, and Crossed Down are later work. They are not required to ship repeated instances.

Operator menus, when built, are typed by condition category. A condition must not be offered an operator its Go kind does not support.

No ordered temporal sequence engine in this version. Nested All/Any is Boolean composition. Event-age remains “happened within N of the candidate,” not a multi-stage chain.

---

## 8. Contract D — Rule tree and editor operations

A rule tree is recursive:

- Group node: stable ID, `all` or `any`, children.
- Condition instance node: stable ID, definition, and that definition’s typed local configuration.
- Groups may contain groups and conditions.

Editor operations:

| Operation | Identity | Preview |
|---|---|---|
| Add condition or group | New ID | Invalidate if Entry meaning changes |
| Delete | Remove that ID | Invalidate |
| Duplicate | New ID, copied settings | Invalidate |
| Move / reorder | Keep ID | Rebind counts; re-Evaluate if membership meaning can change |
| Change group operator | Keep group ID | Invalidate |
| Change instance settings | Keep ID | Invalidate |
| Expand / collapse | Keep IDs | No Evaluate |

Drag-and-drop moves instances and groups. Drop-to-group-as-Any is not the only grouping gesture.

Invalid drafts stay visible and fail closed on Strategy Builder Evaluate and Run.

---

## 9. Contract E — Live Entry population preview

Preview measures qualifying candidates in the selected named universe that pass the Entry tree.

It does not measure final trades.

Entry is the only tree used for preview in V1. Exit is not previewed as membership.

Reuse the existing Go Evaluate path, node counts, prepared facts, and research cache.

Semantic edits update preview immediately:

- Add, remove, duplicate, or move a condition or group when meaning changes.
- Change operator, parameter, timeframe, or All/Any.
- Change the selected named universe.

Presentation-only changes do not Evaluate:

- Expand/collapse.
- Open/close dropdown.
- Layout switch.
- Selection styling.

Expansion reveals already-current node counts.

Keep the full `nodes[].Pass` payload for V1.

Do not create a second JS evaluator. Do not invent an incremental computation engine without measured evidence.

The UI distinguishes:

- Valid tree with zero qualifying candidates.
- Valid tree with a small qualifying population.
- Invalid/incomplete draft with no valid population result.

Do not confuse qualifying-candidate count with Backtester trade count. Period, occupancy, SL, TP, hold, and later conditional exits can change trades.

An incomplete Entry draft must not be sent through Lens empty-root pass-through and then painted as a strategy population.

---

## 10. Contract F — Frozen explanation source

Microscope explains the exact definition that produced the selected result.

Two sources:

| Inspection | Frozen source |
|---|---|
| Lens research inspection | Last successful Evaluate snapshot |
| Backtester trade inspection | That run’s frozen evaluation definition |

A frozen evaluation definition is the complete context that produced the result. The rule tree alone is not enough.

At minimum it identifies:

- Selected universe identity and revision/snapshot, not only its display name.
- Exact Entry expression.
- Condition-instance configuration.
- Candidate type and trigger context.
- Applicable contract/schema version.
- The research-data boundary already identified by existing provenance, where that provenance exists.

A universe name is display metadata. It is not historical identity. A saved or BASED universe may later resolve to a different candidate population under the same name. Reproducibility uses the existing population ID, parent ID, and provenance digests where available.

This contract does not require a new snapshot system. Reuse existing identities and versioning. Do not assume that a name alone guarantees historical reproducibility.

Known current limitation, unchanged by this contract: Lens RSX research cache identity has no kline content-version. In-place repair under the same identity can reuse RAM until restart. A later named chapter may address that. Step 2 must not invent a new data-version system.

Rules:

- Never explain the current live editor draft when inspecting an older result.
- After a draft edit, the painted evaluation or run stays associated with its previous frozen definition.
- A new successful Evaluate updates the Lens snapshot.
- A new successful Backtester Run creates a new frozen run definition.
- Go Explain receives that frozen evaluation definition, including the exact expression and, later, the instance IDs.
- Explain may re-evaluate one candidate in Go using that same frozen definition.
- Explain must not flatten nested groups into AND.
- JavaScript must not independently calculate condition outcomes.
- Sending the same expression against a different universe or later draft configuration is not a valid explanation of the original result.

The immediate prerequisite is correct transport of the frozen evaluation definition. The hierarchical Microscope presentation comes later.

Current Microscope already re-Explains one candidate. That remains allowed only when Explain uses the same frozen definition that Evaluate or the run used.

Current Backtester packs already store Lens `source`, `parentId`, clauses, and expression. Future snapshots must keep that completeness and add the revision, candidate/trigger context, and schema version required above. Historical runs keep the definition they were created with. Display names may be stored for presentation. They are not the frozen identity.

### Outcome vocabulary

The future hierarchical inspection tree distinguishes:

- Yes
- No
- Unavailable

Not Evaluated may be introduced only if a later evaluator supports short-circuiting.

Current Go evaluation evaluates every child. Preserve that behavior for this contract.

Unavailable is never painted as No. In the new tree it is never silently hidden.

Population Evaluate need not retain a full per-candidate trace for the whole universe. Inspection of one candidate uses Go Explain of the frozen tree.

---

## 11. Contract G — Entry, Exit, and execution

Strategy Builder has two independently visible fields:

- Entry Conditions
- Exit Conditions

**Entry**

- Validated.
- Evaluated for live population preview.
- Determines V1 Backtester candidate membership.

**Exit**

- Can be composed and saved.
- Is not used in V1 population preview.
- Is not executed in V1.
- Visibly shows its inactive execution state.

Risk and execution exits remain separate:

- Stop Loss
- Take Profit
- Holding-period exit
- Position sizing and other execution settings

Do not reinterpret these as Boolean conditions.

### Exit snapshot and versioning

Saved strategies and Backtester run snapshots record:

- Exit definition
- Exit execution status
- Applicable contract/schema version

V1 conditional Exit execution status is explicit and inactive.

Existing runs retain their original SL, TP, and hold behavior.

A later conditional-exit implementation applies only to runs created under that later contract/version. Historical run interpretation never changes silently.

Do not implement conditional exits in the contracts, identity, editor, or layout chapters.

Backtester V1 remains:

- Adapter freezes membership, then `Run`.
- Fill loop does not Evaluate clauses.
- Ledger is the performance source of truth.
- `Run`, `Project`, and `Inspect` stay frozen until a named execution chapter.

---

## 12. Contract H — Lens and Any-of pictures

Keep the Lens checkbox catalogue after Strategy Builder exists.

Add usage counts for the selected strategy.

Lens remains a separate research environment.

The existing Any-of picture flattening is a known separate defect:

- Pictures currently AND the flattened clause list.
- Keeping `nodes[].Pass` does not fix picture membership.
- Document and schedule this correction independently.
- Do not mix it into condition identity work.

---

## 13. Contract I — Layout

Two views are accepted. Both are presentations of the same panels and state.

**Mode A — Stacked**

- Charts above.
- Backtester below.
- Entry and Exit fields visible simultaneously below the Backtester statistics/visualization area.
- Lens remains independently accessible.

**Mode B — Columns**

- Charts on the left.
- Backtester in the middle.
- Lens on the right.

The view toggle belongs in the Backtester header and replaces the old Charts button.

Both modes use the same panel instances and preserve:

- Strategy draft
- Lens state
- Selected run
- Selected candidate/trade
- Chart state

Switching layouts must not Evaluate or Run.

Price Behavior Explorer is deferred to a later presentation chapter.

---

## 14. Frozen existing behavior

Preserve:

- Event-age law: `0 ≤ T−E ≤ N`.
- Fast/Medium max-dwell semantics.
- Steps V2 membership.
- Cross50 semantics.
- Div Fractal newest matching event and no older-event fallback.
- Group preservation for Fast/Steps parameter edits.
- Existing prepared research facts and cache semantics unless a named change is approved.
- Lens empty-root research pass-through.
- Current three-valued All/Any combination.
- Membership rule: only Pass qualifies; Unavailable does not qualify.
- Viewport does not shrink membership.
- Discovery/holdout split and holdout wall.
- Backtester V1 frozen membership and execution behavior.
- `Run`, `Project`, and `Inspect` frozen semantics.
- Current SL, TP, and hold behavior.
- Ledger as the Backtester source of truth.
- Go as owner of evaluation and PnL semantics.
- Star as the V1 trigger. Fill engine stays trigger-shaped.
- No `execution/` package. `decision` stays off this path.

Identity and validation changes must not quietly alter leaf semantics.

Current frozen Microscope trade navigation and Backtester presentation stay until a named later chapter changes condition-tree inspection.

---

## 15. Accepted implementation sequence

1. **Strategy Builder Contracts V1** — this document. Accepted / frozen as specification.
2. **Microscope expression transport correction** — Explain uses the exact frozen evaluation definition, including universe and Entry expression. Hierarchical rendering waits. Next named implementation chapter when the operator starts it.
3. **Condition identity and validation** — stable IDs, repeated instances, serialization, Strategy Builder incomplete Entry handling. Preserve Lens empty-root behavior.
4. **Strategy Builder UI** — Entry/Exit composition, recursive groups, drag-and-drop, repeated instances, named universe, live Entry preview.
5. **Two layouts** — shared panel instances, stacked and column modes.
6. **Lens and Microscope integration** — usage counts and hierarchical Yes/No/Unavailable tree. Any-of picture correction remains separately scoped.
7. **Conditional exits** — separate execution chapter after editor and layout.

This freeze does not authorize implementation. Step 2 starts only when the operator names that chapter.

Step 2 may ship before instance IDs exist. It must still send the frozen evaluation definition: selected universe plus the exact Entry expression. After step 3, that same transport also carries IDs and instance configuration.

---

## 16. Out of scope for V1 contracts implementation

- New generic operators.
- Ordered event sequences.
- Conditional exit execution.
- Non-Star candidate types or triggers.
- Price Behavior Explorer.
- Any-of picture correction, except as a separately named defect.
- Payload reduction of `nodes[].Pass`.
- Replacement or redesign of the recursive `Expr` evaluation engine. Changes to the `Expr` data model, identity, serialization, repeated-leaf validation, and context-specific validation are explicitly in scope.
- Rewrite of Lens research behavior or Backtester V1 fills.

---

## 17. Document control

- Audit evidence: `STRATEGY-BUILDER-ARCHITECTURE-AND-CONTRACTS-AUDIT-1.md`.
- This file is the frozen target contract.
- Frozen Backtester and Lens specs are not edited by this chapter.
- Implementation requires a named chapter. The next named implementation chapter is Microscope frozen-definition transport.
