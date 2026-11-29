---
Title: Strategy handler results
Ticket: IRWB-096
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: analysis
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/strategy/interpreter.ts
      Note: Dispatch, generator handlers and registration
    - Path: repo://src/framework/strategy/ir.ts
      Note: Node and extension types
    - Path: repo://src/framework/strategy/validation.ts
      Note: Schema validation and extension checks
    - Path: repo://ttmp/2026/11/28/IRWB-096--strategy-interpreter-handlers/scripts/04-acceptance.sh
      Note: Reproducible CPU acceptance
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T10:52:36.591268736-05:00
WhatFor: ""
WhenToUse: ""
---

# Strategy handler results

The interpreter dispatches through one typed generator per kind. The original strategy and driver suites passed all 43 tests at the extraction commit, c7c7ebf. The subsequent deletion removed conditional, forEach and scope, including their builders, validator paths, child traversal and tests specific to the removed operations. All 19 unused IR type exports are gone.

Three operations still ship in the framework. Moving verify and checkpoint requires changing existing imports in src/labs/lab.ts and src/labs/conformance/03-strategy-contracts.ts. Deleting parallel requires removing its case label from the plan renderer in src/workbench/workbench.ts. These paths fall outside the lane's file list. The read-only workbench source established a consumer that the builder census could not detect. See the diary for the compiler diagnostic.

## Execution and extension semantics

The table consumes validated version-1 plans. The visit wrapper creates records, enforces budgets, binds outputs and handles errors. Generator delegation preserves the existing suspension points. A handler's evaluation, algorithm calls, skip records and evidence use the current invocation. In chooseBest, evaluation can use a candidate as the current value.

An extension augments StrategyLeafNodes and calls registerStrategyLeaf with the same kind, its accepted fields, a validation callback and a generator. Registration applies to a loaded module instance. Duplicate names are rejected. Leaf nodes have no children, so the normal traversal, edit and serialization functions work without new cases. A parallel interpreter or editor would duplicate existing framework behavior. The ticket probe exercised installation and rejection of malformed input, a round trip, insertion and execution through both drivers. The real lab-built leaves currently have preinstalled schemas and handlers.

## Size

The starting revision is 5d0b369 and the measured implementation is 6ea45f5. The starting full census output is in ticket commit 809eb64. The checked-in various/02-census.json and 03-census-report.md are the rerun.

| Measure | Before | After | Change |
|---|---:|---:|---:|
| Exported framework names, c0-laws | 459 | 443 | −16 |
| Physical TypeScript lines in src/framework | 13,181 | 13,029 | −152 |
| All tracked lines in src/framework, including Markdown | 13,693 | 13,541 | −152 |
| Owned defining symbols with empty census users | 23 | 5 | −18 |
| Of these, defined in strategy/ir.ts | 19 | 0 | −19 |
| Built-in strategy kinds | 13 | 10 | −3 |

The five remaining census rows are in interpreter.ts. They are executeSteps, StrategyCancelled, StrategyFault, StrategyRejected and the new registerStrategyLeaf. The census scans src, tests and tools. The ticket's extension probe lies outside those roots. The C0 probe counts export declarations and explicit re-exports per file, while the census resolves defining symbols.

### Handler lengths

Inclusive physical lines start with the case label or method declaration and end with the last AST token. A zero denotes a deleted arm. The original switch had 13 labels, although the brief says 19.

| Function or arm | Before | After |
|---|---:|---:|
| executeSteps | 737 | 369 |
| apply | 9 | 3 |
| sequence | 14 | 14 |
| parallel | 16 | 9 |
| fork | 47 | 45 |
| chooseBest | 114 | 104 |
| conditional | 21 | 0 |
| repeatUntilStable | 40 | 32 |
| forEach | 38 | 0 |
| require | 13 | 11 |
| verify | 28 | 23 |
| checkpoint | 4 | 4 |
| attempt | 20 | 14 |
| scope | 4 | 0 |

For the original, pipe `git show 5d0b369:src/framework/strategy/interpreter.ts` into `node <ticket>/scripts/03-lengths.mjs --stdin`. For the current sources run the same script without arguments.

## Changed files

| File | Change |
|---|---|
| src/framework/strategy/interpreter.ts | Typed handler table, visit-bound operations and registration of extension handlers. |
| src/framework/strategy/ir.ts | Removed dead exports and deleted node shapes. Added the open leaf node map. |
| src/framework/strategy/builders.ts | Deleted conditional, forEach and scope constructors. |
| src/framework/strategy/validation.ts | Removed three kinds and the forEach binding context. Added leaf schemas and common validator hooks. |
| src/framework/strategy/editing.ts | Removed deleted composite slots from walking, rewriting and diffing. |
| src/framework/strategy/index.ts | Selected the validation exports so the internal schema installer stays out of the barrel. |
| tests/framework/strategy.test.mjs | Removed the deleted-kind tests and changed the mixed plan fixtures as listed below. |
| tests/framework/one-runner.test.mjs | Changed the strategy driver parity fixture to build its pair with parallel and sequence. |

### Every changed test

In strategy.test.mjs the shared registry lost the positive predicate and items selector fixtures.

| Test, abbreviated where long | Change |
|---|---|
| all 13 node kinds execute in a nested serializable plan | Renamed to “all 10 node kinds”. Used attempt for the skipped alternative, unwrapped the scope, removed the forEach fixture and its item records. Updated the count to cover the complete surviving set. |
| forEach selectors, item/index refs, empty sets and bounds are explicit | Deleted with forEach. |
| require leaves current unchanged, analysis binding is lexical, and scopes do not leak | Used a nested sequence for the lexical boundary. |
| malformed predicate, invariant and algorithm undefined results are fatal | Removed the conditional-only malformed predicate fixture and its check. Renamed the test to name the surviving cases. |
| validation rejects illegal iteration/item references, ambiguous selectors, bounds and duplicate candidate names | Removed the forEach-only selector and item/index cases. Renamed the test for the remaining cases. |
| walk/find cover every child position and immutable edits preserve unrelated nodes | Replaced scope with a sequence, retaining the IDs used for traversal and edits. |
| insertion can wrap a required child and edits reject dangling bindings, duplicate ids and invalid removal | Used the required body of repeatUntilStable. |
| node budget includes skipped subtrees and bounds trace allocation during repeated branches | Used the skipped fallback of a successful attempt. |
| walk visitor and find predicate expose typed traversal context without modifying the plan | Replaced the enclosing scope with a sequence. |
| one-runner.test.mjs — executeSync runs the interpreter that execute runs, in order, and stops at an asynchronous algorithm | Removed the selector fixture and built the pair with parallel branches containing one and two increments. All driver, trace and result comparisons retain their original expectations. |

## Ticket evidence

The numbered scripts reproduce the census, the historical mechanical extraction, AST lengths, CPU gates and the independent TypeScript extension probe. Run the historical extraction only on the starting revision. The reference diary records the design commit, extraction checkpoint, deleted-kind checkpoint and final source commit. Full test output is in various/*.tap.

## Later

- Transfer the verify and checkpoint registrations and builders to a labs module when the imports at src/labs/lab.ts:32 and src/labs/conformance/03-strategy-contracts.ts:22,33 can move with them.
- Delete parallel when the renderer label at src/workbench/workbench.ts:797 can be removed in the same change.
- The strategy README still documents the removed kinds. It is outside the lane's file list.

## Acceptance

npm run check, npm run build and node tools/build-site.mjs succeeded. The site contains 50 projects and 17 chapters. The six changed framework sources pass the repository's Prettier check. The coordinator's baseline command in check mode printed **no differences**. Its per-application timing is informational and excluded from the oracle. The targeted strategy and one-runner files passed 42 tests on the retained surface.

| Suite | Pass | Fail | Skip | TODO |
|---|---:|---:|---:|---:|
| Typed | 263 | 0 | 2 | 0 |
| Framework | 245 | 0 | 0 | 1 |
| Workbench | 34 | 0 | 1 | 0 |
| Standard library | 93 | 0 | 0 | 0 |
| Tensor, CPU files | 101 | 0 | 0 | 0 |
| Labs | 67 | 0 | 0 | 0 |
| **Total** | **803** | **0** | **3** | **1** |

The three skips are opt-in Candela tests. The existing framework TODO is the phase-5 cap of 269 exported names. Each directory ran with process isolation and a single active test file. The acceptance script accepts an optional receipt directory for an independent repeat.
