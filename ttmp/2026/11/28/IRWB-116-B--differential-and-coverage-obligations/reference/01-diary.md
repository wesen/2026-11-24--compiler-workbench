---
Title: Diary
Ticket: IRWB-116-B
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
LastUpdated: 2026-11-30T17:01:13.545540545-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary


## Step 1. Scope, measurements and design

The guide identifies two different statements about a candidate. One compares observable behavior on cases. The other checks a finite correspondence exactly. Both already have a place in the runner.

### Prompt Context

User task, quoted from the brief:

> Your task: lane 5E-1, two `Check`s in the framework (guide section 7.2)
>
> Phase 5 deletes the five paired v6 contracts that only wrap a differential (5E-2, wave 2). This lane adds what replaces them, beside the old forms, changing no domain file:
>
> 1. **`differentialCheck(invariant, bind, { claim })`** in `src/framework/contracts/differential.ts`: a `Check<Application>` that runs the invariant's differential steps on the bound ports (the same cases, reuse keys, verdict memo and `decide` hook), answers the differential's `Evidence`, and keeps the invariant reachable (`.invariant`, for `machAgrees` and the worker pool). Its claim defaults to the invariant's id; 5E-2 will pass the paired contract's id (decision 5E-4).
> 2. **`onUnavailable: 'unknown'`** in `differentialSteps`: when `decide`'s promise rejects (an executor that could not run), the cases it held are undecided, nothing is memoized, and the verdict is `unknown` with the error as reason (decision 5E-5 (a); design section 4.3). A fault in `cases`, `run` or `compare` still throws. The invariant path keeps today's behaviour unless the option is set.
> 3. **`coverage(req)`** in `src/framework/check/application.ts`: a check on the application's correspondence that refuses as the manager's correspondence requirement does today. Move the manager's validation (`analysis-manager.ts:1244-1329`) into `src/framework/ir/correspondence.ts` as `correspondenceFailure(...)`, returning a reason instead of throwing, and call it from both the manager and the check, so they cannot drift.
> 4. **`tallyOf(evidence)`** in `check/application.ts`: the one place that finds a differential's tally in evidence (its `detail`, else its parts', depth first). Do not port the two domain copies yet (5E-2 does).
> 5. **`Ensures`** (`passes/transformation.ts:128`) widens to admit a `Check<Application>`, which `dischargeChecks` already accepts (finding 22). This one line is your only edit in `transformation.ts`.
> Do not rename `fromCheckResult` (5D's, wave 3). Decide 5E-7 (port validation) with a test: show whether a malformed candidate is refused elsewhere (`createIRArtifact` runs the adapter's `validate`); if not, say so in your report.
> **Your tests first** (as `todo` in a commit before the implementation, then passing), in a new `tests/framework/c5-obligations.test.mjs`: a differential check decides as its invariant on the same ports (same tally), on a Typed meaning check and a toy; a coverage check refuses an empty mapping under `nonempty` and accepts it under `partial`, and its record equals what the manager records for the same requirement; an executor that rejects makes the check `unknown`, an application `undecided`, and memoizes nothing; `tallyOf` finds a tally at depth.

### What I did

Read the guide and round design, traced the generator, manager validation, application projection and evidence conversion, then created this ticket with docmgr. Added the counting probe and the design note.

### Why

The binder needs the invariant’s actual spec and the correspondence check needs the same projection as contractSteps. Both decisions affect adoption in wave 2.

### What worked

Node v24.18.0, docmgr ticket create with a fixed path template and npm run build all worked. At 5e4df2e the probe measured 373 declarations, 378 old names, no barrel and 42,142 lines.

### What didn't work

`ls node_modules` gave `ls: cannot access 'node_modules': No such file or directory`. `npm ci --offline --no-audit --no-fund` hit `spawnSync …/node_modules/esbuild/bin/esbuild EPERM`. The same offline command with escalation installed six packages. Two discovery globs produced `zsh:1: no matches found: src/typed/ir/adapter*.ts` and `zsh:1: no matches found: src/typed/adapter*`. Repeating with `rg` over both domain directories located the actual adapters.

### What I learned

Typed blocks, machine and image adapters reference the same named validators as their IR types.

### What was tricky

A shared executor promise can have a check and an invariant as concurrent consumers. Rejection handling must be local to each waiter.

### What warrants a second pair of eyes

The coverage sketch always filters the record. The manager filters only for cross-IR applications.

### Code review instructions

Inspect contractSteps, differentialSteps and the design note. Reproduce the counts with scripts/01-measures.mjs.

## Step 2. Commit the executable obligations as todos

The seven test bodies are in place before implementation. Two domain adapters already catch the malformed candidates.

### Prompt Context

See step 1, tests first and decision 5E-7.

### What I did

Wrote the new suite against compiled entry points. It exercises real runner, manager and adapter paths, plus synchronous and asynchronous toy checks.

### Why

Testing record equality via the manager exercises its projection independently of the new check.

### What worked

`node --test --test-isolation=none --test-reporter=tap tests/framework/c5-obligations.test.mjs` reported 7 todos. Both adapter assertions already succeeded. Design checkpoint 12f1824.

### What didn't work

Pending bodies reported `C.differentialCheck is not a function`. The default sandbox test invocation summarized one file instead of its seven tests. Per-file runs without test isolation give verifiable counts. `cat tests/framework/differential.test.mjs` gave `No such file or directory` and `ls tests/framework/*diff*` gave `zsh:1: no matches found: tests/framework/*diff*`.

### What I learned

Dropping redundant artifact validation is justified for the exercised Typed and CUDA candidates.

### What was tricky

The empty mapping test filters an adapter metadata entity before comparing records.

### What warrants a second pair of eyes

Check the runner sees the obligation through ensures, including its claim and undecided status.

### Code review instructions

Read tests/framework/c5-obligations.test.mjs. The executor retry must send both original indices again.

## Step 3. Reuse the differential and correspondence validators

Implemented the two application checks and exposed tally discovery through the check directory barrel. The runner already had the required discharge path.

### Prompt Context

See step 1 and the todo checkpoint 8c9983c.

### What I did

Added an application binding beside differentialSpec; used the same differentialSteps, drive and fromDifferential. Extracted semantic validation with type-only imports into correspondence.ts. Added depth-first tally discovery and widened only the Ensures declaration.

### Why

Reusing the existing verdict memo preserves worker batching. Using the same semantic validator preserves the manager’s error messages for transfer and contract verification.

### What worked

The initial implementation built. Six of seven assertions groups passed on the first run against fresh dist. The new coverage and manager records agreed, and the Typed check refused the planted wrong shift.

### What didn't work

`node --test --test-isolation=none --test-reporter=tap tests/framework/c5-obligations.test.mjs` overlapped an unfinished build once, reporting `C.differentialCheck is not a function` and `checks.coverage is not a function` against old dist. After build completion the executor test reported `[badResult] Pass typed.div-to-shift needs an analysis manager`. Supplied a manager for the pass's own requirements; the targeted run passed all seven.

### What I learned

The contract-record test can observe the real manager via contractCheck and its held publication. Both APIs thus exercise the actual projection and validation.

### What was tricky

The catch encloses only the yielded promise. The wrong result count and a synchronously throwing executor are implementation faults.

### What warrants a second pair of eyes

Review the early return before the verdict write, and confirm the finally releases the same in-flight promise.

### Code review instructions

Compare analysis-manager.ts’s removed method body with correspondenceFailure and inspect its remaining call wrapper.

## Step 4. Measure a partially cached, shared rejection

Exercised the case where an invariant and a check await one outstanding index. A retry delegated only that index.

### Prompt Context

See step 1, executor unavailability and memoization.

### What I did

Added scripts/03-shared-batch.mjs. Warmed two verdicts, changed only the second key, started both consumers, rejected their shared executor promise, then recovered. Kept the original invariant’s construction-time defaults in its execution path.

### Why

A cold-cache retry alone cannot show whether an unavailable check loses the count of previously known cases or silently changes a concurrent invariant's behavior.

### What worked

The probe observed counts of one hold and one unknown, overall unknown, invariant rejection and batches [[0,1],[1],[1]]. The new entry points require four exported declarations. scripts/01-measures.mjs gives 377 new-rule and 382 old-rule names.

### What didn't work

`tmux -L irwb116b new-session -d -s probe 'true'` gave `error connecting to /tmp/tmux-1000/irwb116b (Operation not permitted)`. Escalated the scoped tmux commands for the suites and the oracle.

### What I learned

The shared promise can stay raw. Each generator applies the availability policy at its own yield.

### What was tricky

Retaining the legacy seed and counterexample capture avoids moving the time at which the original invariant reads those parameters.

### What warrants a second pair of eyes

A warm case remains part of the tally even though this run's batch is unavailable.

### Code review instructions

Run scripts/03-shared-batch.mjs against the built tree. The final assertion checks all three dispatched batches.

## Step 5. Verify the declaration surface and commit the implementation

Compiled a consumer of the public directory declarations. A Typed meaning check retains the Typed invariant ports and fits the widened Ensures union alongside coverage.

### Prompt Context

See step 1, Ensures and the upcoming domain adoption.

### What I did

Added a compile-only consumer using the generated declarations and wrapped the final CPU acceptance commands in scripts/05-acceptance.sh. Formatted the five source files and new test.

### Why

An mjs test cannot catch loss of port types or rejection of a Check by the TypeScript signature. Application.origin has type Artifact<unknown>, so a Typed binding must supply its same-IR knowledge.

### What worked

The consumer type-checked with strict NodeNext settings. The site built, all edited files passed Prettier and npm run check was clean. The initial corpus run printed no differences.

### What didn't work

The first type probe used `import { BlocksIR, type TypedBlocks } from '../../../../../../dist/typed/ir.js'`. `./node_modules/.bin/tsc --strict --noEmit --skipLibCheck --module nodenext <ticket>/scripts/04-check-types.ts` reported `TS2459: Module '"../../../../../../dist/typed/ir.js"' declares 'TypedBlocks' locally, but it is not exported.` Corrected the import to typed/model.js. A targeted test invocation before tsc finished also read the old dist and reported `checks.coverage is not a function`; the run after the build resolved the stale output.

### What I learned

The invariant intersection in the return type preserves P without adding a separately named public interface.

### What was tricky

Prettier wraps the one changed Ensures declaration onto four lines. All other lines in transformation.ts match the starting file.

### What warrants a second pair of eyes

The assertion in the consumer concerns the origin's domain type. The generic Application itself allows a cross-IR origin.

### Code review instructions

Build, then compile scripts/04-check-types.ts using the command above. The final acceptance script runs the same command and leaves a TAP file per CPU test file.

## Step 6. Commit the checked implementation and run the final acceptance build

Implementation commit abcceb0 contains the five framework edits and promotes the seven todos to passing tests. The acceptance script rebuilds before running the unchanged oracle and all requested CPU files.

### Prompt Context

See step 1, last-commit acceptance and commit discipline.

### What I did

Reviewed the diff, staged only lane-owned files, ran git diff --cached --check and committed. Ran a final build and strict consumer check against generated declarations, followed by the corpus oracle and suite enumeration.

### Why

Compiling a consumer against dist also tests the public declaration shape. The final build includes the construction-time default handling.

### What worked

The final oracle printed `no differences`. npm run build, npm run check, node tools/build-site.mjs and the corrected TypeScript probe succeeded. The site bundle reports 50 projects, 17 chapters and 149 source files.

### What didn't work

The consumer's original import failed with `error TS2459: Module '"../../../../../../dist/typed/ir.js"' declares 'TypedBlocks' locally, but it is not exported.` Switched its type import to typed/model.js. The first sandboxed git add and git commit returned `fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/p5-e1-am-irwb-116-b/index.lock': Read-only file system`. Repeating the exact scoped operations with escalation worked.

### What I learned

Typed's model owns the native data shape. Application checks can retain it in the obligation and its exposed invariant.

### What was tricky

Some CPU files spawn child processes, and the suite's own opt-in skips and todo must be counted separately from passes.

### What warrants a second pair of eyes

Cross-check the test file count against repository discovery with the GPU suffix excluded.

### Code review instructions

Inspect commit abcceb0 and run scripts/05-acceptance.sh. The final summary is derived from each file's TAP footer.

## Step 7. Verify final acceptance and hand off for blind review

All 120 requested CPU files completed, including the seven new tests. The report records per-suite counts, both name measures, line counts, the unchanged corpus results and the port-validation decision.

### Prompt Context

See step 1, acceptance and final report.

### What I did

Checked every final TAP footer against the files enumerated under the five suite directories, updated the report and ticket task, and verified the private tmux server exited.

### Why

Summing only discovered logs could miss a whole test file. The summary starts from the requested file list and requires a footer for each.

### What worked

772 total tests. Of those, 768 passed, zero failed, zero were cancelled, three were skipped by existing opt-in gates and one was already a todo. The final corpus check printed `no differences`. The new suite passed 7/7.

### What didn't work

No acceptance failures. After completion `tmux -L irwb116b list-sessions` reported `no server running on /tmp/tmux-1000/irwb116b`, confirming cleanup.

### What I learned

The old name count from c0-laws agrees with the ticket probe at 382. The four new declarations leave the barrel absent and take the combined line count to 42,248.

### What was tricky

Inherited skips and the dropped count target need separate reporting to avoid overstating coverage.

### What warrants a second pair of eyes

Wave 2 should bind the same domain artifacts, retain historical claims where keyed, and use the manager’s cross-IR entity projection policy for coverage.

### Code review instructions

Read reference/02-implementation-and-acceptance-report.md and various/cpu-summary.tsv. Compare starting revision 5e4df2e to the final commit for file ownership, then run scripts/05-acceptance.sh and scripts/06-summarize.mjs to reproduce.
