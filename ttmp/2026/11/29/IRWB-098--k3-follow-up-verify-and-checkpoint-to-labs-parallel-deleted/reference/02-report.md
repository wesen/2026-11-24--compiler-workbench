---
Title: Report
Ticket: IRWB-098
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "verify and checkpoint moved to src/labs/strategy-leaves.ts as registered leaves with no framework change; parallel deleted; strategy README rewritten; exported names 388 -> 384."
LastUpdated: 2026-11-29T11:59:58.187742992-05:00
WhatFor: ""
WhenToUse: ""
---

# Report

This ticket finishes lane K3's "Later" list (IRWB-096). `verify` and `checkpoint` now live in `src/labs/strategy-leaves.ts` and install through the framework's extension point. `parallel` is gone. The strategy README describes the seven built-in kinds and the extension point. The base is `k-merged` (df6aeba). The code commit is 58e8326.

## Decisions

| Kind | Decision | Why |
|---|---|---|
| `verify` | Moved to labs | A leaf (`invariant`, `code`, `args`, `input`, no child slot). Its handler needs only `current`, `evaluate`, `call` and `evidence`. `registerStrategyLeaf` hosts it with no framework change. |
| `checkpoint` | Moved to labs | A leaf (`name`, `data`). Same reasoning. |
| `parallel` | Deleted | Nothing outside tests builds it. The tests that used it now drive the same `group` scheduler through `fork`. |

The kind names and plan JSON are unchanged. A plan containing `verify` or `checkpoint` validates only in a process that has imported `src/labs/strategy-leaves.ts`. `lab.ts`, `conformance/03-strategy-contracts.ts` and `src/labs/index.ts` all import it.

## What changed, by file

| File | Change |
|---|---|
| `src/labs/strategy-leaves.ts` | New. Augments `StrategyLeafNodes` with `VerifyNode` and `CheckpointNode`. Exports `verify`, `checkpoint` and `Verification`. Registers both kinds (schema and generator handler) with `registerStrategyLeaf` when imported. The code is K3's handlers and schemas, moved. |
| `src/labs/lab.ts` | `checkpoint` comes from `./strategy-leaves.js`. |
| `src/labs/conformance/03-strategy-contracts.ts` | `checkpoint` and `verify` come from `../strategy-leaves.js`. |
| `src/labs/index.ts` | Re-exports `./strategy-leaves.js`. |
| `src/framework/strategy/ir.ts` | Removed `ParallelNode`, `VerifyNode`, `CheckpointNode` and the exported `Verification`. `StrategyLeafNodes` is empty and its comment points at the labs module. `ParallelNode` is gone from `StrategyNode`. |
| `src/framework/strategy/interpreter.ts` | Removed the `parallel`, `verify` and `checkpoint` handlers and the `Verification` import. Doc comment updated. |
| `src/framework/strategy/validation.ts` | Removed `parallel`'s field list and arm and the two preinstalled leaf schemas. |
| `src/framework/strategy/builders.ts` | Removed the `parallel`, `verify` and `checkpoint` builders. |
| `src/framework/strategy/editing.ts` | Removed `parallel` from `childNodes`, `mapChildren`, `remove` and `localFields`. |
| `src/framework/strategy/README.md` | Seven kinds, a new "Extension leaf kinds" section, and no more `parallel`, `conditional`, `forEach`, `scope`, `ref('item')`/`ref('index')` or `maxItems`. The example uses `require`. It points at the real plan builders instead of the nonexistent `src/strategy-examples/`. |
| `src/workbench/workbench.ts` | `explainPlan`: removed `case 'parallel':` and the dead `'then', 'else'` slots of the deleted `conditional`. Prettier re-joined the shortened line. |
| `tests/labs/strategy-leaves.test.mjs` | New. The three tests moved from the framework file. |
| `tests/framework/strategy.test.mjs` | See below. |
| `tests/framework/one-runner.test.mjs` | See below. |

## Every changed test

### Moved to `tests/labs/strategy-leaves.test.mjs`

All three import `S` from `dist/framework/strategy/index.js` and `L` from `dist/labs/strategy-leaves.js`. They use the same `registry()`, `plan` and `run` helpers, copied.

| Before (tests/framework/strategy.test.mjs) | After (tests/labs/strategy-leaves.test.mjs) |
|---|---|
| `all 10 node kinds execute in a nested serializable plan with bindings and observations`. The plan includes `S.checkpoint('observe', …)`, `S.verify('check', …)` and `S.parallel('independent', [left, right])`. It asserts that the distinct executed kinds number `10`. | `all 9 node kinds, with the labs leaves, execute in a nested serializable plan with bindings and observations`. It uses `L.checkpoint` and `L.verify`, and the `parallel('independent', …)` step is removed because the kind no longer exists. The kind count is `9`: seven built-in kinds plus the two labs leaves. All other assertions are unchanged: round trip, `succeeded`, payload `winner`, observe evidence `6`, `never` skipped, `fixed` stable, winner `good` and `reject` rejected. Without the parallel step, chooseBest's input is `7` instead of `[7, 8]`; its branches ignore the input. |
| `verify false records proof evidence and verification failure is recoverable` | Same name and assertions; `S.verify` became `L.verify`. |
| `malformed invariant and algorithm undefined results are fatal` | Same name and assertions; `S.verify` became `L.verify`. The undefined-result half moved with it so that the test stays whole. |

### Rewritten in `tests/framework/strategy.test.mjs` (parallel scaffolding to fork)

The shared `registry()` gains `values`, a transform defined as `(_c, v) => v.candidates.map(c => c.value)`. It turns a fork's candidate set back into the ordered array that `parallel` returned. Every assertion in these tests is textually unchanged.

| Test | Before | After |
|---|---|---|
| `global algorithm concurrency stays bounded across nested groups and ordering follows source, not completion` | `parallel('all', [parallel('p<i>', [3 waits], {concurrency:3}) ×4], {concurrency:4})` | `sequence('root', fork('all', [{name:'p<i>', strategy: sequence('p<i>', fork('f<i>', [3 waits as named branches], {concurrency:3}), apply('v<i>', values))} ×4], {concurrency:4}), apply('values', values))`. It still asserts `peak === 2`, the value `[[0,1,2],[3,4,5],[6,7,8],[9,10,11]]` and `active === 0`. |
| `parallel failure drains started siblings and never schedules queued work` | `parallel('all', [bug, slow, queue], {concurrency:2})` | Renamed to `fork failure drains started siblings and never schedules queued work`. Uses `fork('all', [{name:'bug',…}, {name:'slow',…}, {name:'queue',…}], {concurrency:2})`. Same assertions. |
| `cancellation releases queued semaphore callers without deadlocks` | `parallel('parallel', 8 × apply stop)` | `fork('all', 8 × {name:'n<i>', strategy: apply stop})`. Same assertions (`cancelled`, `calls === 1`, nothing left running). |
| `a parallel rejection cannot hide a simultaneously failing implementation behind attempt fallback` | `attempt(parallel('both', [rejected, bug], {concurrency:2}), fallback)` | Renamed to `a fork rejection cannot hide …`. Uses `attempt(fork('both', [{name:'rejected',…}, {name:'bug',…}], {concurrency:2}), fallback)`. Same assertions (`failed`, `/Implementation bug/`, fallback skipped). The rejection now becomes a candidate inside the fork instead of reaching `group` as an error. |
| `cancellation between acquired permits and algorithm starts avoids starting subsequent algorithms` | `parallel('all', 5 × apply stop-immediate)` | `fork('all', 5 × named branches)`. Same assertions. |

### Rewritten in `tests/framework/strategy.test.mjs` (checkpoint scaffolding to apply)

| Test | Before | After |
|---|---|---|
| `require leaves current unchanged, analysis binding is lexical, and scopes do not leak` | The binding reader outside the scope is `S.checkpoint('read', 'invalid', S.binding('local'))`. | `S.apply('read', A('constant'), {args: S.binding('local')})`. It still asserts `unbound-reference`. |
| `walk/find cover every child position and immutable edits preserve unrelated nodes` | Inserts `S.checkpoint('pre', 'Before')` and `S.checkpoint('post', 'After')`. | Inserts `S.apply('pre', A('identity'))` and `S.apply('post', A('identity'))`. Same walk orders, `find`, `remove` and `diff` assertions. |
| `insertion can wrap a required child and edits reject dangling bindings, duplicate ids and invalid removal` | Inserts `S.checkpoint('before', 'Before')`. The dangling-binding reader is `S.checkpoint('read', 'sum', S.binding('s'))`. | Inserts `S.apply('before', A('identity'))`. The reader is `S.apply('read', A('constant'), {args: S.binding('s')})`. Same assertions. |
| `node budget includes skipped subtrees and bounds trace allocation during repeated branches` | 100 × `S.checkpoint('skipped-<i>', 'Never')` | 100 × `S.apply('skipped-<i>', A('identity'))`. Still `step-budget` with 150 records. |
| `walk visitor and find predicate expose typed traversal context without modifying the plan` | Sibling leaf `S.checkpoint('outside', 'note')` | `S.apply('outside', A('identity'))`. Same visit list. `find(apply at depth 2)` is still `inside`, because `outside` is at depth 1. |

### `tests/framework/one-runner.test.mjs`

| Test | Before | After |
|---|---|---|
| `executeSync runs the interpreter that execute runs, in order, and stops at an asynchronous algorithm` | `parallel('pair', [first, second])`, then `parallel('par', [p1 length, p2 total])` | `fork('pair', [{name:'first',…}, {name:'second',…}])`, `apply('pair-values', values)`, `fork('par', [{name:'p1',…}, {name:'p2',…}])`, `apply('par-values', values)`. The registry gains `values`. All expectations are unchanged: `succeeded`, sync value equals async value equals `[2, 13]`, equal record shapes and event streams, the more-workers value, and the asynchronous-algorithm error and value. |

No test was deleted outright, and no assertion was removed or loosened. The one literal that changed is the kind count, from 10 to 9.

## Exported names and size

`node <ticket>/scripts/02-names-at.mjs k-merged HEAD` applies c0-laws' rule to the git blobs:

| Measure | k-merged | IRWB-098 | Change |
|---|---:|---:|---:|
| Exported names in `src/framework` (c0-laws rule) | 388 | 384 | −4 (`parallel`, `verify`, `checkpoint`, `Verification`) |
| TypeScript lines in `src/framework` | 12,294 | 12,199 | −95 |
| Names in `strategy/builders.ts` | 17 | 14 | −3 |
| Names in `strategy/ir.ts` | 28 | 27 | −1 |
| Built-in strategy kinds | 10 | 7 | −3 (2 moved, 1 deleted) |

`tests/framework/c0-laws.test.mjs` prints `exported names in src/framework: 384` after the change and `388` at k-merged. Both are in the receipts' `summary.txt`.

## Acceptance

`bash <ticket>/scripts/01-acceptance.sh` ran on 58e8326, with receipts in `various/acceptance/`. The same script ran on a detached `k-merged` checkout, with receipts in `various/before/`. Each suite is `node --test` over `tests/<dir>/*.test.mjs`, excluding `*-gpu.test.mjs`.

| Gate | k-merged | IRWB-098 (58e8326) |
|---|---|---|
| `npm run check` | exit 0 | exit 0 |
| `npm run build` | exit 0 | exit 0 |
| `node tools/build-site.mjs` | exit 0 | exit 0 (50 projects, 17 chapters) |
| `02-baselines.mjs check` | `no differences` | `no differences` |
| typed | 263 pass, 0 fail, 2 skip (of 265) | 263 pass, 0 fail, 2 skip (of 265) |
| framework | 237 pass, 0 fail, 1 todo (of 238) | 234 pass, 0 fail, 1 todo (of 235) |
| workbench | 34 pass, 0 fail, 1 skip (of 35) | 34 pass, 0 fail, 1 skip (of 35) |
| tensor (CPU files) | 101 pass, 0 fail (of 101) | 101 pass, 0 fail (of 101) |
| stdlib | 93 pass, 0 fail (of 93) | 93 pass, 0 fail (of 93) |
| labs | 70 pass, 0 fail (of 70) | 73 pass, 0 fail (of 73) |
| **Total** | **798 pass of 802** | **798 pass of 802** |
| c0-laws exported names | 388 | 384 |

The framework suite has 3 fewer tests and labs has 3 more: those are the three moved tests. The skips are the opt-in Candela tests. The todo is the existing phase-5 surface target, `not ok 14 … # TODO`. The baselines timing line is informational and is not part of the oracle. Prettier passes on every changed source. The targeted files (`strategy`, `one-runner`, `strategy-leaves`) pass 42 of 42.

## What I left out, and why

- **`group`'s fatal-over-rejection selection** (`interpreter.ts`, `group`). Only `fork` calls `group` now, and fork turns rejections into candidates, so this selection is unreachable from built-in kinds. It is correct and general, and changing it is beyond the task. Phase 2's runner work can simplify it.
- **The `predicate` and `selector` algorithm kinds** in `AlgorithmKind` and `AlgorithmRegistry.register`. They are registry roles, not plan node kinds. No built-in node calls them since `conditional` and `forEach` went, but an extension leaf could. Removing them changes the registry's contract, which is another question.
- **Tests that check the moved leaves' own validation codes** (`checkpoint-name`, `rejection-code`). No such tests existed before, and I did not add new tests beyond the move.
- **Namespacing the lab kinds** (for example `labs.verify`). Rejected: it would change plan JSON and trace records for no gain.
