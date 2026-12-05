---
Title: Diary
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
Summary: ""
LastUpdated: 2026-11-29T11:59:57.415449473-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

IRWB-098 finishes what lane K3 (IRWB-096) could not: verify and checkpoint move to `src/labs`, and parallel is deleted. Steps are chronological. Commands run from the worktree root.

## Step 1: Put the worktree on k-merged, install, build and read the background

The brief says the worktree was created from `research/r5` at tag `k-merged` (df6aeba). It was actually on 15b327f, a README commit on `main` that is not an ancestor of `k-merged`. The tree was clean and the branch belongs to this worktree, so I moved the branch with `git reset --hard k-merged`. Then `npm ci` and `npm run build` both exited 0.

### Prompt Context
**User prompt (verbatim):** The task came from the coordinating agent, not from the user directly. Its task section, verbatim: "1. **Move `verify` and `checkpoint` out of the framework into `src/labs`.** Their builders, node shapes, validation schemas and handlers go into a labs module that registers them through the framework's extension point (`registerStrategyLeaf` and the open leaf node map), the way the design intends extension kinds to work. Port the imports at `src/labs/lab.ts` and `src/labs/conformance/03-strategy-contracts.ts`. If either kind is not a leaf (has children) and the extension point cannot host it without a framework change, stop and decide: either make the smallest domain-independent extension to the framework's extension point, or leave that kind in the framework. Record the decision and why in the design note. 2. **Delete `parallel`** from the framework, with its builder, validation and tests that exist only for it, and remove its case label from the plan renderer at `src/workbench/workbench.ts` (around line 797). If a test uses `parallel` only as scaffolding for something else (for example `tests/framework/one-runner.test.mjs`'s driver parity fixture), rewrite the fixture with the kinds that remain and keep every original expectation. 3. **Update `src/framework/strategy/README.md`** (and any other doc in `src/` that documents the removed kinds `conditional`, `forEach`, `scope`, `parallel`) so it describes what exists."
**Assistant interpretation:** Finish K3's three "Later" items, keep the oracle and every suite green, report each changed test and the exported-name count.
**Inferred user intent:** Shrink the framework's strategy surface to what domains use and leave lab-only kinds on the extension point, so that the extension point is shown to work for real kinds.
**Commit (code):** none in this step.

### What I did
- `git rev-parse k-merged` gave df6aeba; `git merge-base --is-ancestor HEAD k-merged` failed (HEAD 15b327f is not an ancestor). Ran `git reset --hard k-merged` on this worktree's own branch.
- `npm ci` (exit 0) and `npm run build` (exit 0).
- Read the cleanup design (IRWB-093, sections 2 and K3), K3's results ("Later") and dispatch design, and `src/framework/strategy/{ir,interpreter,validation,builders,editing,index}.ts`.

### Why
- The brief and all its line references (workbench.ts:797, lab.ts:32) are for k-merged.

### What worked
- After the reset, `src/workbench/workbench.ts:797` is `case 'parallel':` and `src/labs/lab.ts:32` is `checkpoint,`, as the brief says.

### What didn't work
- The worktree did not start at the stated base (see above). Recovered with the reset; nothing had been changed yet.

### What I learned
- K3 had already registered verify and checkpoint through `registerLeafSchema` and the optional leaf part of the handler table. They were extension leaves in all but location.

### What was tricky to build
- N/A.

### What warrants a second pair of eyes
- That resetting the worktree branch to k-merged is what the coordinator intended. The brief says it is the base.

### What should be done in the future
- N/A.

### Code review instructions
- `git log --oneline -1 k-merged` and the first IRWB-098 commit's parent should both be df6aeba.

### Technical details
- Node 22, TypeScript 5.9.3 (from package.json).

## Step 2: Decide where each kind goes

Both moved kinds are leaves. `VerifyNode` has `invariant`, `code`, `args`, `input`. `CheckpointNode` has `name`, `data`. Neither has a child slot, and `childNodes` already returned `[]` for them. Their handlers use only `current`, `evaluate`, `call` and `evidence`, which are the four members `registerStrategyLeaf` gives an extension handler. So the extension point hosts both kinds unchanged, and no framework change is needed. Parallel has no builder outside tests, and its only non-test reference is the renderer label, so it is deleted.

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Assistant interpretation:** Make the leaf-or-not check the brief asks for and record it.
**Inferred user intent:** Avoid growing the framework to host lab kinds.
**Commit (code):** none in this step.

### What I did
- Grepped `src tests tools` for `verify`, `checkpoint`, `parallel` and `Verification` uses. Builders: only `src/labs/lab.ts` (checkpoint) and `src/labs/conformance/03-strategy-contracts.ts` (verify, checkpoint). `parallel`: `tests/framework/strategy.test.mjs` (6 tests), `tests/framework/one-runner.test.mjs` (1 fixture) and the renderer label. `Verification`: only the interpreter.
- Checked `site-src/` and `tools/`. Neither builds or renders these kinds. Nothing under `src/workbench`, `src/typed`, `src/tensor` or `src/stdlib` imports `src/labs`.
- Wrote the design note `design-doc/01-strategy-leaves-in-labs-and-parallel-deleted.md`.

### Why
- The kind names stay `verify` and `checkpoint`, so plans and recorded traces (`records[].kind`) keep the same JSON.

### What worked
- The decision needs no framework change.

### What didn't work
- No failures observed.

### What I learned
- The renderer's default arm also walked `then` and `else`, the slots of the deleted `conditional`. They are dead, so they are removed together with the parallel label.

### What was tricky to build
- N/A.

### What warrants a second pair of eyes
- With parallel gone, `fork` turns rejections into candidates before they reach `group`. That makes `group`'s fatal-over-rejection selection unreachable from any built-in kind. I kept it. It is correct, and simplifying it is not this ticket's job.

### What should be done in the future
- Phase 2 may simplify `group`'s error selection and decide whether the `predicate` and `selector` algorithm kinds still earn their place.

### Code review instructions
- Read the design note's "Decisions".

### Technical details
- Extension signature: `registerStrategyLeaf(kind, { fields, validate(node, path, { algorithm, issue, template }) }, function* (node, { current, evaluate, call, evidence }) { ... })`.

## Step 3: A before receipt that measured the wrong tree, and the name count from git instead

I wrote `scripts/01-acceptance.sh`. It runs every gate even after a failure and writes `summary.txt` with exit codes and TAP totals. I started it in the background on k-merged as a "before" receipt, then began editing `src/` and `tests/` while it ran, once its check and build steps had finished. That was a mistake. The c0-laws test reads `src/framework` directly, and the suites read the test files when they start. So the receipt measured a mixture.

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Assistant interpretation:** Record the name count before and after.
**Inferred user intent:** A trustworthy before/after number.
**Commit (code):** none in this step.

### What I did
- `bash <ticket>/scripts/01-acceptance.sh <ticket>/various/before` in the background.
- Its summary showed the contamination:
  ```
  labs exit=1 tests=71 pass=70 fail=1 skipped=0 todo=0
  exported names in src/framework: 384
  ```
  384 is the count after my source edits, not k-merged's 388. The one labs failure is the new `tests/labs/strategy-leaves.test.mjs` importing `dist/labs/strategy-leaves.js`, which did not exist in the old `dist/`. The baselines step had run on the unedited build and printed `no differences`, but the rest of the receipt cannot be trusted.
- Deleted `various/before/` so that no one mistakes it for evidence.
- Wrote `scripts/02-names-at.mjs`. It applies c0-laws' `exportedNames` rule to the blobs at a git revision. `node <ticket>/scripts/02-names-at.mjs k-merged` gives `k-merged: exported names 388, TypeScript lines 12294`, which matches the brief's 388.

### Why
- Counting from git blobs cannot be disturbed by the working tree.

### What worked
- The script reproduces 388 at k-merged.

### What didn't work
- The background before receipt, for the reason above. Exact evidence: `exported names in src/framework: 384` and `labs exit=1 ... fail=1` in `various/before/summary.txt` (deleted).

### What I learned
- Do not edit the tree while a receipt that reads sources is running. Step 7 takes a clean before receipt from a detached k-merged checkout.

### What was tricky to build
- N/A.

### What warrants a second pair of eyes
- N/A.

### What should be done in the future
- N/A.

### Code review instructions
- `node ttmp/2026/11/29/IRWB-098--*/scripts/02-names-at.mjs k-merged HEAD`.

### Technical details
- The script counts unique names per file, with the same two regexes as `tests/framework/c0-laws.test.mjs`.

## Step 4: Move the leaves, delete parallel, update the README

The framework loses `ParallelNode`, `VerifyNode`, `CheckpointNode` and `Verification` in `ir.ts`. `StrategyLeafNodes` is now an empty interface whose comment points at the labs module. The interpreter loses the three handlers. Validation loses `parallel`'s field list and arm and the two preinstalled leaf schemas. The builders lose `parallel`, `verify` and `checkpoint`. Editing loses `parallel` from `childNodes`, `mapChildren`, `remove` and `localFields`. `src/labs/strategy-leaves.ts` now holds the two node shapes (by module augmentation), `Verification`, both builders, both schemas and both handlers, registered at import. `npm run check` was clean on the first try.

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Assistant interpretation:** Items 1 to 3 of the task.
**Inferred user intent:** see Step 1.
**Commit (code):** 58e8326 (with Step 5).

### What I did
- Edited `src/framework/strategy/{ir,interpreter,validation,builders,editing}.ts` as above, and the interpreter's doc comment ("Parallelism is bounded async scheduling" became "A fork's branches use bounded async scheduling").
- New `src/labs/strategy-leaves.ts`. Ported `src/labs/lab.ts` (checkpoint) and `src/labs/conformance/03-strategy-contracts.ts` (verify, checkpoint) to import from it. `src/labs/index.ts` re-exports it.
- `src/workbench/workbench.ts` `explainPlan`: removed `case 'parallel':` and the dead `'then', 'else'` slots.
- `src/framework/strategy/README.md`: seven kinds, a new "Extension leaf kinds" section (contract plus the two labs leaves), and the removed references to `parallel`, `forEach`, `conditional`, `scope`, `ref('item')`/`ref('index')` and `maxItems`. The example now uses `require`, not `checkpoint`. The pointer to the nonexistent `src/strategy-examples/` now names the real plan builders.
- `npm run check`: exit 0, no output after the header.

### Why
- Leaving the kind names unchanged keeps plan JSON and trace records identical, so the IR lab's recorded executions read the same.

### What worked
- Type-check is clean. The module augmentation in labs is visible to the whole program, and the framework's `Omit<Handlers, LeafKind>` table still type-checks.

### What didn't work
- No failures observed.

### What I learned
- No other `src/**/*.md` mentions the removed kinds. `src/labs/README.md:174`'s "scope" is about the constraint solver.

### What was tricky to build
- Registration is a module side effect. `lab.ts` and `index.ts` both import the module, which is fine because ESM evaluates it once per process. A second evaluation would throw `Strategy kind verify already registered`, by design.

### What warrants a second pair of eyes
- A process that deserializes a lab plan with `verify` or `checkpoint` without importing `src/labs` now fails validation with `node-kind`. I found no such caller.

### What should be done in the future
- N/A.

### Code review instructions
- Start at `src/labs/strategy-leaves.ts` and `git diff k-merged -- src/framework/strategy`.

### Technical details
- `StrategyNode = StrategyLeafNodes[keyof StrategyLeafNodes] | ApplyNode | SequenceNode | ForkNode | ChooseNode | RepeatNode | RequireNode | AttemptNode`.

## Step 5: Move and rewrite tests, format, commit

Three framework tests whose subject is a moved kind moved to `tests/labs/strategy-leaves.test.mjs`. The changes are only `S.verify`/`S.checkpoint` to `L.verify`/`L.checkpoint`, plus one change the deletion forces in the all-kinds test (below). The other five parallel-using tests in that file, and the one-runner parity fixture, used parallel as scaffolding for the shared `group` scheduler: concurrency bounds, failure drain, queued-permit cancellation, fatal-over-rejection and permit-start cancellation. They now build the same shapes with `fork`, and a `values` transform turns a candidate set back into ordered values, so every assertion is unchanged. Framework tests that used `checkpoint` as a filler leaf or binding reader now use `apply` leaves. The targeted run passed 42 of 42.

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Assistant interpretation:** Tests move with their kinds; scaffolding is rewritten with surviving kinds; nothing is weakened.
**Inferred user intent:** The test suite keeps the same coverage on the same behaviour.
**Commit (code):** 58e8326 — "IRWB-098: verify and checkpoint move to src/labs/strategy-leaves.ts as registered leaves; parallel deleted"

### What I did
- `tests/framework/strategy.test.mjs`: moved 3 tests out, added `values` to the shared registry, rewrote 5 parallel tests with fork, and replaced checkpoint filler in 5 tests. Each one is in the report with before and after.
- `tests/framework/one-runner.test.mjs`: `pair` and `par` are forks, each followed by an `apply` of `values`. The expectations `[2, 13]`, equal record shapes, equal event streams and the more-workers value are unchanged.
- `node --test --test-reporter=spec tests/framework/strategy.test.mjs tests/framework/one-runner.test.mjs tests/labs/strategy-leaves.test.mjs`: exit 0, `tests 42`, `pass 42`.
- `npx prettier --check` over the changed sources flagged `src/workbench/workbench.ts`. `npx prettier src/workbench/workbench.ts | diff` showed that only my shortened `for (const c of ['body', 'fallback'] ...)` line wanted joining. Ran `npx prettier --write` on that file; all changed sources then pass.

### Why
- `fork` uses the same `group` (workers, permits, drain, skip, error selection) that parallel used, so these tests still test that scheduler.

### What worked
- 42/42, the same file-level count K3 reported for strategy plus one-runner. There are now 39 in those two framework files and 3 in the new labs file.

### What didn't work
- Prettier formatting on `src/workbench/workbench.ts`, as above. Fixed.

### What I learned
- In the fatal-over-rejection test, the rejection now never reaches `group`, because fork records it as a candidate. The assertions (status failed, the implementation-bug message, fallback skipped) still hold and still mean that a rejected sibling cannot get the attempt fallback to run.

### What was tricky to build
- Fork branches need unique names and the nested concurrency test needs unique node IDs. Inner forks are `f${i}`, wrapping sequences `p${i}`, and the values steps `v${i}`.

### What warrants a second pair of eyes
- The all-kinds test's kind count went from 10 to 9 because the plan lost its parallel step. That is the only assertion whose literal changed.

### What should be done in the future
- N/A.

### Code review instructions
- `git diff k-merged -- tests` and `node --test tests/framework/strategy.test.mjs tests/framework/one-runner.test.mjs tests/labs/strategy-leaves.test.mjs` after `npm run build`.

### Technical details
- `values`: `(_c, set) => set.candidates.map(c => c.value)`.

## Step 6: Full acceptance on the code commit

I ran `bash <ticket>/scripts/01-acceptance.sh` on 58e8326 in the background and left the tree alone until it finished. Every gate exited 0, the oracle printed `no differences`, and c0-laws printed 384.

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Assistant interpretation:** The acceptance list in the brief.
**Inferred user intent:** Evidence that the change keeps every behaviour the oracle and suites check.
**Commit (code):** 58e8326. The receipts are in 02ca080.

### What I did
- `bash ttmp/2026/11/29/IRWB-098--*/scripts/01-acceptance.sh` with receipts in `various/acceptance/`.

### Why
- The brief's acceptance list.

### What worked
- `summary.txt`: check, build, site and baselines all exit 0. typed 263/265 (2 skip), framework 234/235 (1 todo), workbench 34/35 (1 skip), tensor 101/101, stdlib 93/93, labs 73/73. `exported names in src/framework: 384`. `baselines.log` line 1: `no differences from …/various/baselines/main.json`.

### What didn't work
- No failures. The only `not ok` is the existing TODO: `not ok 14 - the framework surface is a third smaller than at the round start (404 names by probe 01) # TODO IRWB-079 target, checked at the end of phase 5`.

### What I learned
- N/A.

### What was tricky to build
- N/A.

### What warrants a second pair of eyes
- N/A.

### What should be done in the future
- N/A.

### Code review instructions
- `cat ttmp/2026/11/29/IRWB-098--*/various/acceptance/summary.txt`.

### Technical details
- Site: `dist/site built in 312 ms: … 50 projects, 17 chapters`.

## Step 7: A clean before receipt from a detached k-merged checkout

To replace the contaminated receipt from Step 3, I committed everything, copied the acceptance script to the scratchpad and ran `git checkout --detach k-merged`. I ran the script there with its receipts in the scratchpad, then checked out the worktree branch again, rebuilt and copied the receipts into `various/before/`. k-merged gives 388 names, 238 framework tests and 70 labs tests. After the change it is 384, 235 and 73. The total stays 802 tests, with 798 passing in both receipts.

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Assistant interpretation:** The name count before and after, and a fair suite comparison.
**Inferred user intent:** see Step 3.
**Commit (code):** none; the receipts are committed with this diary step.

### What I did
- `git checkout -q --detach k-merged`, then `bash <scratchpad>/01-acceptance.sh <scratchpad>/before` in the background. I waited for it with a monitor on `summary.txt`.
- `git checkout -q worktree-agent-a190fe1c8a97fca50`, then `npm run build` (exit 0) and the targeted strategy, one-runner and strategy-leaves files again: 42 of 42.

### Why
- c0-laws and the suites read the working tree, so a before number needs the before tree.

### What worked
- Before: check, build, site and baselines exit 0 (`no differences`). typed 263/265, framework 237/238, workbench 34/35, tensor 101/101, stdlib 93/93, labs 70/70. `exported names in src/framework: 388`.

### What didn't work
- My first foreground wait loop (`for … read -t 2 < /dev/zero …`) was moved to the background by the harness and later reported `failed with exit code 1`. It was only a wait. The receipt itself completed with exit 0. A `timeout 170 bash -c "until grep …"` wait worked.

### What I learned
- Checking out a tag in the worktree removes the ticket's tracked files until the branch is checked out again, so the script has to run from a copy.

### What was tricky to build
- N/A.

### What warrants a second pair of eyes
- N/A.

### What should be done in the future
- N/A.

### Code review instructions
- `diff ttmp/2026/11/29/IRWB-098--*/various/before/summary.txt ttmp/2026/11/29/IRWB-098--*/various/acceptance/summary.txt`.

### Technical details
- Before and after differ only in the framework and labs test counts, by the three moved tests, plus the name count and the informational timing line.
