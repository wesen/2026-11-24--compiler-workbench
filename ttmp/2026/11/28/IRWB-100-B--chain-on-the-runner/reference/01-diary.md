---
Title: Diary
Ticket: IRWB-100-B
Status: active
Topics:
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T15:17:22.069018105-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Locate the lane inputs and create the ticket

The checkout starts at `2b32508`. I created the dated ticket and installed the lockfile dependencies. The exact guide path is absent, as is the entire IRWB-099 ticket directory. The specified test definitions and benchmark probe are in that missing directory.

### Prompt Context

User prompt (verbatim)

````text
You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-099). Your step is one of them.

Your ticket is IRWB-100-B. This is a **runner refactor and framework design lane, with two cells**, in one session of up to five hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/29/IRWB-099--consolidation-phase-2-relations-and-composition-2a-relation-seq-modes-certificate-2b-typed-backend-on-seq-2c-tix-chain-2d-typed-pipelines-2e-decision/design-doc/01-phase-2-intern-guide-relations-seq-and-the-certificate-and-the-four-adoptions.md` is phase 2's intern guide: read sections 1-3, section 9 (file ownership), section 10 (findings) and your lane's section in full; its probes are in `ttmp/2026/11/29/IRWB-099--consolidation-phase-2-relations-and-composition-2a-relation-seq-modes-certificate-2b-typed-backend-on-seq-2c-tix-chain-2d-typed-pipelines-2e-decision/scripts/`; the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md` (sections 4 and 13.1). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-099 ticket (the guide and its probes; you may run the probes).

## Your task: lane 2A, the chain on the runner (guide section 4)
The chain in `src/framework/strategy/chain.ts` is a second runner: it calls the runner in owed mode and re-implements ensures, publication and a faked record, so it never runs `preserves` claims or an application's added obligations, and on a Typed pass it records `holds/declared` where the runner records `sampled` and `proved` (guide probe 02). Make it a loop over the real runner's phases, as guide section 4.2 (a)-(h) proposes. The coordinator's decisions on the guide's decision points (4.7):
- **2A-1:** the chain stays in `strategy/chain.ts`, on phases of the runner split out of `runApplication` (`passes/transformation.ts`); `runApplication` stays their composition and every existing caller is unchanged. Do not touch the plan interpreter or `strategy/builders.ts`.
- **2A-2:** the chain's outcome is the runner's `Outcome` plus `certificate`; callers read `result.artifact` (rename the call sites; no compatibility getter).
- **2A-3:** keep the name `attemptStep`; it takes `tolerate`, and its default is `['ineligible']`, so a tolerated rejection happens only when the caller asks (this keeps the mode law: probe 05's planted coalescing bug must be rejected in both modes by default).
- **2A-4:** fused mode makes an intermediate stage's artifact and completes a step's correspondence lazily, on first read; no check changes its signature.
- **2A-5, the cost gate:** with guide probe 01's pairing (copy it into your ticket and run at least 5 rounds, interleaved), fused against `lowerImageValidated` and stepwise against `lowerImageStepped`, each at or under **1.05× by geometric mean** over the 50 projects. Report every project; flag any over 1.5×. Profile chess-search's end-to-end check first (guide 4.2 (f)).

Also in scope: relations accepted as objects with the string spelling kept (4.2 (e)), `origin`, `facts`, `correspondence` and `claimed` in `EnsuresContext` (finding 18), `RunContext.pending` (finding 11), `composeCertificate` and `Certificate.chain` (4.2 (g)), and an `ensures` that answers `Evidence` keeping its premises (4.2 (h), finding 17).

**Delete (finding 23, an acceptance item):** the chain's `make`, `checkAll`, `publish` and faked record; its own `Outcome`, `Status` and `RevisionRef`; `functionCheck`, `differentialCheck` and `fromEnsures` in `check/application.ts`. Without these deletions the exported-name count rises, and the design's stop rule fails.

**Your tests first:** write the guide's nine statements (section 4.5, items 1-9) as tests in a new `tests/framework/c2-chain.test.mjs`, marked `todo` and failing for the stated reason, in a commit before the implementation; then make them pass and remove the `todo`. Item 3 uses probe 05's plant.

## Acceptance (all of these, checked on your last commit)
- **Your tests:** `tests/framework/c2-chain.test.mjs`, the nine items, passing; the tests the guide lists in 4.5 as pinning today's behaviour still pass unchanged except call shapes (`result.artifact`).
- **The cost gate** (2A-5), with the table in your report.
- **The name count** at or below 384, with the deletions above.
- **Your numbers:** exported names in `src/framework` before and after (`node --test tests/framework/c0-laws.test.mjs` prints it; 384 at `p2-base`), and lines of `src/framework` + `src/typed` + `src/tensor` before and after (42,220 at `p2-base`). Every changed test listed with what changed and why.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. The runner split changes `runApplication`, which every baselined pass application goes through: run the check after the split and again after the lazy stages.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/framework/strategy/chain.ts`, `strategy/index.ts`, `passes/transformation.ts`, `passes/define-pass.ts` (the prepare and publish helpers), `passes/outcome.ts`, `check/application.ts`, `relation.ts`; the import lines of `src/typed/backend/chain.ts` and `src/tensor/chain.ts`; tests: the new `c2-chain.test.mjs`, and call shapes in `c0-laws.test.mjs`, `tests/typed/backend-chain.test.mjs`, `tests/tensor/chain.test.mjs`. Not `strategy/builders.ts`, `strategy/interpreter.ts`, `ir/correspondence.ts`, `passes/index.ts`, `contracts/`, or other files in `src/typed` and `src/tensor`.
- **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
- **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
- **Commits:** commit on your current branch with messages starting `IRWB-100-B:`, as you go, so that your last commit always holds working code. Do not push.
- **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
- **Outside your worktree,** use nothing.

## Final message
- the ticket and report paths;
- what you changed, file by file, in one line each;
- the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
- anything you left out or believe is wrong in the brief;
- the last commit hash.
````

### What I did

Checked the exact guide path, listed the dated directory, searched for the ticket and phase-2 filenames, and read the available round design. Created the ticket using `docmgr ticket create-ticket --ticket IRWB-100-B --title 'Chain on the runner' --topics framework --path-template '2026/11/28/{{TICKET}}--{{SLUG}}'`. Requested the named guide and probes.

### Why

The guide defines the tests that must precede implementation. Its probe supplies the performance pairing, and its planted bug supplies test 3.

### What worked

Docmgr created the ticket under November 28. Node reported `v24.18.0`. The combined TypeScript line count was 42,220. The escalated offline npm install added the six locked packages.

### What didn't work

- `test -f` on the exact guide path exited 1 with no output. `git ls-files '*IRWB-099*'` returned no paths.
- `npm ci --offline --no-audit --no-fund` reported `Error: spawnSync …/node_modules/esbuild/bin/esbuild EPERM` during esbuild's installation probe. The same command succeeded with sandbox escalation.

### What I learned

The round design confirms the phase-0 runner duplication and the chess-search profiling target. The phase-2 guide supplies the lane-specific details still needed here.

### What was tricky

The guide, red tests, and implementation have a specified order. Ticket setup and baseline measurements can proceed independently.

### What warrants a second pair of eyes

Check that the supplied guide belongs to the same phase-2 round and includes both probes 01 and 05.

### Code review instructions

Check the starting checkout with `git log -1 --oneline` and the guide path in the quoted brief.

## Step 2 — Verify the starting compiler and framework surface

The locked dependencies build on Node 24. The framework test confirms 384 exported declarations at the starting revision.

### Prompt Context

See Step 1. The brief requests starting and final counts plus a clean TypeScript check.

### What I did

Ran `npm run build` and `node --test tests/framework/c0-laws.test.mjs` in the current worktree. Started the read-only baseline comparison and the scoped CPU suites.

### Why

Starting measurements give the later runner split a known comparison point and can run while the guide is missing.

### What worked

The build exited 0. The law test exited 0 with 10 passing, zero failed, and one pre-existing TODO. It printed `exported names in src/framework: 384`.

### What didn't work

- The existing phase-5 TODO reports the expected assertion failure `assert.ok(exportedNames() <= 269)`. This lane's separate gate is 384.
- A first attempt to enumerate the CPU suites in zsh failed with `zsh:1: no matches found: tests/tensor/*.test.mjs~tests/tensor/*-gpu.test.mjs`. The command stopped before running Node. Enabling `setopt extendedglob` made the exclusion glob usable.

### What I learned

The starting checkout matches the two size figures in the brief.

### What was tricky

Node reports diagnostics for failing TODOs alongside an overall zero-failure exit. The phase-5 TODO is distinct from the nine requested lane tests.

### What warrants a second pair of eyes

Verify that final counts use the same TypeScript source paths and the same framework declaration count.

### Code review instructions

Locate the count in `tests/framework/c0-laws.test.mjs` and rerun it after `npm run build`.

## Step 3 — Verify the starting corpus against the checked-in oracle

The starting tree reproduces the checked-in Typed and Tix baselines. TypeScript's no-emit check also passed.

### Prompt Context

See Step 1. The read-only corpus baseline is the oracle for both implementation checkpoints.

### What I did

Ran `npm run check` and `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` on the built starting tree.

### Why

A difference before the lane's changes would need to be diagnosed separately from one introduced by the runner split.

### What worked

Both commands exited 0. The baseline output began `no differences from` and named the checked-in `various/baselines/main.json`. The informational line was `timing: inline on attention 0.562 -> 4.251 ms per application`.

### What didn't work

No failures observed in these commands.

### What I learned

The oracle is usable in this worktree. Its informational inline timing is a different measurement from phase 2's paired Typed backend benchmark.

### What was tricky

The oracle uses the built output, so the checkpoint comparison must always follow a new build.

### What warrants a second pair of eyes

Keep the oracle and its results read-only at both implementation checkpoints.

### Code review instructions

Run the oracle in check mode and verify that the baseline files are absent from the lane diff.

## Step 4 — Complete the starting CPU suite run

The five requested CPU suites completed on the starting tree. The run reported 725 passes, zero failures, three skips and one TODO across 729 tests.

### Prompt Context

See Step 1. The named CPU suites and GPU exclusions apply to the lane.

### What I did

In zsh, ran the following after the build:

```zsh
setopt extendedglob
tests=(tests/typed/*.test.mjs tests/framework/*.test.mjs tests/workbench/*.test.mjs tests/stdlib/*.test.mjs tests/tensor/*.test.mjs~tests/tensor/*-gpu.test.mjs)
node --test --test-reporter=spec "${tests[@]}"
```

### Why

This establishes the starting test status for the lane and captures any existing skips or TODOs.

### What worked

The process exited 0. The three skips are the existing opt-in Candela tests. The only TODO is the existing phase-5 export target.

### What didn't work

No unexpected failures. The phase-5 TODO printed the assertion in Step 2.

### What I learned

All enabled CPU tests passed before implementation.

### What was tricky

The suite ran for about 265 seconds, including the Candela CPU checks. Its run completed before the ticket checkpoint.

### What warrants a second pair of eyes

Separate the starting suite result from the future implementation run when assessing acceptance.

### Code review instructions

Read the starting validation table in the report and use the same file selection at the implementation checkpoint.

## Step 5 — Prepare the documentation checkpoint

The guide was still absent after starting validation. This checkpoint records the dependency, the starting measurements, and the open lane tasks.

### Prompt Context

See Step 1. Commits are local to this worktree's branch and use the IRWB-100-B prefix.

### What I did

Prepared the ticket index, task list, changelog, diary and starting validation report for a documentation-only commit.

### Why

A checked-in checkpoint preserves the starting evidence while keeping the requested design and failing-test order intact once the guide arrives.

### What worked

Docmgr created the dated workspace and report. The index links the diary and report.

### What didn't work

`git ls-files '*IRWB-099*'` still returned no paths. The guide, probe 01 and probe 05 remain unavailable here.

### What I learned

The implementation acceptance gates remain open. The starting baseline and CPU validation are complete.

### What was tricky

A phase-0 design and its tests provide context. The exact phase-2 cases, findings and benchmark pairing must come from the named guide and probes.

### What warrants a second pair of eyes

Confirm the source, tests and coordinator oracles are absent from this documentation commit's changed paths.

### Code review instructions

Run `git show --stat HEAD` and follow the links in the ticket index.

The sandboxed `git add` failed with `fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/p2-a-sm-irwb-100-b/index.lock': Read-only file system`. The retry requests access to write this worktree's Git index.

## Step 6 — Resume on the restored guide

The restored guide settles the missing scope and provides the cost and planted-fault probes. The earlier commit contained the starting report and diary, but no separate design note.

### Prompt Context
See Step 1 and the continuation naming base 3879b3f.

### What I did
Read the lane, its ownership and findings, and the round design. Wrote the runner-phase design note and copied probe 01.

### Why
The phases and comparable benchmark must be agreed in the repository before changing code.

### What worked
Node reports v24.18.0. Docmgr located the existing dated ticket, diary and starting report.

### What didn't work
`cat ttmp/2026/11/28/IRWB-100-B*/design-doc/*.md` reported `no matches found`. Added the requested design note.

### What I learned
The symbolic backend prototype explicitly overrides its sampled check. The cost pairing requires preserving that selection.

### What was tricky
A lazy view must survive the contexts constructed for eligibility and prepare without being evaluated by object spread.

### What warrants a second pair of eyes
Review the attempt boundary and publication ownership for abandoned generators.

### Code review instructions
Read the design note before reviewing the red tests and implementation commits.

## Step 7 — Profile chess-search and establish the nine failing tests

The CPU profile attributes the chain's overhead to correspondence construction and intermediate preparation. The nine guide statements now have executable witnesses.

### Prompt Context
See Step 1, guide 4.2(f), guide 4.5 and the continuation.

### What I did
Profiled the original implementation with the copied pairing on chess-search. Added the nine TODO tests, including the bytecode-vm instance of probe 05.

### Why
This establishes a performance diagnosis and verifies the fixtures fail before implementation.

### What worked
The profiled pair was 3,570 ms fused and 2,594 ms validated, or 1.376×. Across the profiled warmup and measured invocations, the chain spent 627 sampled ms inside the spanning contract's covered correspondence function. The chain's manager verification subtree had 1,929 sampled ms, versus 2,229 in the single-application configurations. This four-configuration capture cannot isolate the two image checks, but identifies real wrapper work rather than an emulator regression. Node 24's `--test-isolation=none` ran all nine tests and reported nine TODO failures.

### What didn't work
`git add` repeated Step 5's read-only index.lock error until escalated. `tmux -S /tmp/irwb100b.tmux new-session …` failed with `Operation not permitted` under the sandbox and ran with escalation. The default isolated test reporter only printed the file-level result for a file of all TODOs. In process the visible failures include accepted instead of rejected, declared instead of sampled, an owed check running, the unsupported object relation, the missing origin, missing evidence handling, missing certificate composition, and a missing runner result.

### What I learned
The Tix test explicitly pins the mode boundary for a tolerated check failure. It will specify its old tolerance when the chain's default changes.

### What was tricky
The profile compares four configurations. Its manager subtotal includes selection's sampled check and its spanning subtotal includes building coverage, which the earlier headline did not isolate.

### What warrants a second pair of eyes
Check that the planted coalescing fixture asserts it actually strikes and that the pending fixture changes twice.

### Code review instructions
Run `node --test --test-isolation=none tests/framework/c2-chain.test.mjs` at this checkpoint. Read the profile summary with `node $ticket/scripts/02-profile-check.mjs /tmp/irwb100b-before.cpuprofile`.
