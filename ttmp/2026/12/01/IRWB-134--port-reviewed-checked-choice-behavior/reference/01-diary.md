---
Title: Diary
Ticket: IRWB-134
Status: active
Topics:
    - framework
    - strategy
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T08:15:54.819751571-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1. Read the guide, review and donor

I compared the reviewed changes with the merged runner before choosing where to port each one. The merged implementation already has a single fused publication and can transfer held records without rerunning an alternative.

### Prompt Context

The authored task follows.

````markdown
You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-122 (T7)). Your step is one of them.

Your ticket is IRWB-134. This is a **framework port lane**, in one session of up to three hours. Create your ticket with docmgr under `ttmp/2026/12/01/`. **Read the intern guide first:** `ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/design-doc/01-t7-intern-guide-autotuning-by-measured-cost.md` is T7's intern guide (autotuning Tix schedules by measured GPU cost; `choose`, `bind` and measured evidence in the framework): read sections 1–3, section 6 for the design your lane builds, section 7 (lanes, ownership, waves) and section 8 (findings) in full; the decisions T7-1–T7-10 of its section 7.10 are taken as recommended there, with T7-4 (a): no per-kernel timing this round, and the interface reconciled with IRWB-123 (the coordinator's diary, `ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/reference/01-diary.md` step 2); its probes are in `ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/scripts/` (run the CPU ones if useful; do not edit them). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-122 and IRWB-123 tickets (their guides and probes). **A new domain must not change Typed's or Tix's behaviour:** the baselines must print `no differences`.

## Your task: lane 7B-P, port the reviewed parts of IRWB-131-A into the merged `choose` (IRWB-131-B)
**Wave 2 has merged:** lane 7B from cell IRWB-131-B (`choose`, `bind`, `ChoiceRecord`, `Certificate.choices`, `strategy/choose.ts`; its ticket `ttmp/2026/12/01/IRWB-131-B--*`), chosen by a blind review over IRWB-131-A (`ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/scripts/review-7b/90-review.md`); Q-E1 (IRWB-133: `src/query/physical.ts`, `execute.ts`, `lower.ts` with the planners `naive` and `rule`); Q-D (IRWB-132: `src/query/rules.ts`, `passes.ts`, `rules-verify.ts`). Read the reports of the lanes your work touches. **Wave 3a runs two lanes** (7B-P, Q-E2), which share no file except `src/framework/index.ts`. The review (`ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/scripts/review-7b/90-review.md`; its probes `02-probes.mjs` and the cross-run tests `03-*`, `04-*` in the same directory) recommends six ports from IRWB-131-A's branch (`r7-7b-op/irwb-131-a`, commit f215a59; read it with `git show f215a59:<path>`; its ticket is on that branch) into the merged code. Do exactly these, each with the review's test brought along:
1. **Fused prefix discharge** (review defect Y2, probe D6): port `discharge()` and its call in `runChain`'s `choose` branch, so the prefix is checked and a refusal stops the run before any alternative runs or is measured. Keep the records held and do not publish at the `choose` (do **not** port `lastPrepared.publish(held)` or its `Publication`: that is IRWB-131-A's defect X1, which breaks fused atomicity). Bring IRWB-131-A's L7 tail.
2. **Pending with a refused incumbent** (Y1, D5): port the `usable`/`owed`/`pending` logic of IRWB-131-A's `runChoose` into `runChoice`: run every alternative and continue from the first that has a result. Bring the pending test.
3. **Names** (Y4): `namesOf` (distinct, nonempty) in `choose()` and `runChoice`. Bring the drivers tail.
4. **Exact margin** (Y3): the margin handling of IRWB-131-A's exact branch in `decide`, passing `margin` to `compareExact`; the L6 test with margin 0.
5. **The record** (Y5): `ChoiceRecord.incumbent` is the first *accepted* alternative; each refused entry keeps `refused` (phase and id). Bring the refusals test with its three orders.
6. **API** (Y6): `bind` takes `Omit<StepOptions, 'params'>`; `strategy/index.ts` exports `decide` and `rank`.
Also bring IRWB-131-A's tests the review lists as already passing (L5 both cost kinds, sampled L7 record equality, the input-dependent `Proposer`, `bind` inside an alternative, the store head and loser assertions). **And one coordinator decision:** a sampled `choose` is allowed under `runSync` when `ctx.pending` is set (nothing is measured; a printer like Tix's `cudaSource` runs such a term); add a test. Fix Y7 (losers' records rolled back twice) if the port does not already. Rerun the review's `02-probes.mjs` against your `dist/` and report each probe's result.

## Acceptance (all of these, checked on your last commit)
- **Your tests:** `tests/framework/c7-choose.test.mjs` with the ported tests; every other test unchanged.
- **Your numbers:** framework declarations and the public barrel's size (`node --test tests/framework/c0-laws.test.mjs` prints both) and lines of `src/query` (and of any framework file you touch), before and after. Every test you add listed with what it checks.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. No existing term contains a `choose`: the baselines cannot move. Run the check at the end.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, `tests/labs/*.test.mjs`, `tests/query/*.test.mjs` (once it exists), and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/framework/strategy/chain.ts`, `src/framework/strategy/choose.ts`, `src/framework/strategy/index.ts`, `tests/framework/c7-choose.test.mjs`. Not any other file.
- **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
- **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
- **Commits:** commit on your current branch with messages starting `IRWB-134:`, as you go, so that your last commit always holds working code. Do not push.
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

Read T7 guide sections 1–3 and 6–8, coordinator diary step 2, the blind review and lane reports. Used `git show f215a59:<path>` to inspect the donor. Created the ticket using `docmgr ticket create-ticket` with an explicit date path and scaffolded the diary, design and report with `docmgr doc add`.

### Why

The coordinator selected the recipient's atomic publication and the donor's prefix discharge independently. The design needs to preserve both.

### What worked

Node reported v24.18.0. Docmgr created the requested ticket under 2026/12/01. Git resolved the donor by the named commit.

### What didn't work

The initial `ls -ld node_modules dist` confirmed both were missing with `No such file or directory`. The dependency installation is recorded in step 2.

### What I learned

The reconciliation requires refusal evidence, the selected relation and the decided parameter. The new coordinator decision allows a sampled term under explicit pending.

### What was tricky

The donor ends fused segments at a choice. The recipient can drain work at the same point using its existing held records and compare-and-swap guard.

### What warrants a second pair of eyes

Check the chosen implementation against the review's “Keep from Y” list.

### Code review instructions

Read the [design note](../design-doc/01-reviewed-choose-ports.md) with the blind review's section 5.

## Step 2. Measure the untouched tree

I established baseline sizes and verified the local compiler before editing source.

### Prompt Context

See step 1.

### What I did

Ran `npm ci --offline`, retried with `--ignore-scripts`, ran `npm run build`, and ran the isolated and in-process c0 test commands. Counted source lines with `wc -l`.

### Why

The final census must use the same measures as the starting tree. An in-process Node test run exposes the census when child-process output is swallowed by the sandbox.

### What worked

`npm ci --offline --ignore-scripts` installed six cached packages. `npm run build` succeeded. `node --test --test-isolation=none tests/framework/c0-laws.test.mjs` reported 12 passes, 393 framework declarations and 193 public barrel names. Query has 4,862 TypeScript lines and 5,140 lines including its checked-in JSON. Strategy chain, choose and index have 944, 98 and 9 lines. The public barrel has 305 lines.

### What didn't work

`npm ci --offline` failed in esbuild's install script with `Error: spawnSync .../node_modules/esbuild/bin/esbuild EPERM`. The default `node --test tests/framework/c0-laws.test.mjs` emitted only the file wrapper result in the sandbox, so its output did not expose the inner test count or diagnostics.

### What I learned

The lockfile installs from the local cache. The Node 24 in-process test flag works here, including the vendor-backed c0 laws.

### What was tricky

The sandbox spawn diagnostic carries output even with EPERM. The in-process census gives a direct check that the tests actually executed.

### What warrants a second pair of eyes

Compare the final census with the current merge base's 193 names, rather than the older lane report's 192.

### Code review instructions

Run the c0 command above and count the tracked query and framework source lines.

## Step 3. Commit the port design before implementation

I recorded the discharge boundary, ownership of rollback and exact comparison baseline in a short design note.

### Prompt Context

See step 1.

### What I did

Prepared a ticket-only commit containing the design and the original census.

### Why

The review calls for a narrow port and separately identifies the donor's atomicity failure.

### What worked

The plan reuses framework publications and the existing exact comparison.

### What didn't work

No additional failures in this step.

### What I learned

The exact margin needs a fixed baseline across challengers. A running baseline could reject the lowest qualifying alternative.

### What was tricky

A branch needs the flat list of records for commit and the originating publication for rollback.

### What warrants a second pair of eyes

Check ordering of the held records and guards through several choices in a fused chain.

### Code review instructions

Inspect this commit for ticket files only.
