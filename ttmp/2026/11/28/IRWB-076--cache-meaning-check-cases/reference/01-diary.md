---
Title: Diary
Ticket: IRWB-076
Status: active
Topics:
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:01:54.565359176-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Inspect the checking path and freeze the baseline

The round guide identifies case generation and digesting on reuse as the dominant work. The existing third-call key-honesty test makes a global verify-once switch inappropriate.

- Prompt Context — original task quoted below.

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-074). Your step is one of them.
>
> Your ticket is IRWB-076. This is a **performance fix with a target**, in one session of up to four hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-074--round-6-finish-the-justification-chain-symbolic-selection-check-meaning-check-cases-once-and-split-k-and-fma-under-the-derived-error-bound/design-doc/01-intern-guide-checking-instruction-selection-the-meaning-check-s-cost-split-k-and-fma-contraction.md` explains the system and this round (round 6), including your lane; the earlier guides and reports it points to explain the rest. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started.
>
> ## Your task: J2, the meaning check's cost (BACKLOG F45 and F46)
> Round 5 (IRWB-069, merged) keyed Typed's analyses by function part through the core runtime, so an edit recomputes only the edited function's analyses (8–146× less per edit). But E1 (checking one edit, IRWB-066's benchmark; IRWB-069's copy in its ticket's `scripts/`) barely moved, because the meaning check dominates: `src/framework/contracts/differential.ts` `prepare` regenerates and digests every case of the program on every check (56% of the meaning check in a profile; 18–22 s of CPU per edit on Candela).
>
> **What already exists (guide section on J2):** verdicts are replayed per call closure since IRWB-004. What grows with the program is `prepare` regenerating and digesting every case on each *reuse*, to check the reuse key (`differential.ts`, the `REUSE.get(key)` branch, about lines 233–236). Checking that once per key may give most of the factor on its own, so **do item 1, measure E1, then do item 3 only if E1 is still far from the target**, and report which item gave what.
>
> 1. **Cases once per revision:** generate and digest a program's cases once, keyed by what they depend on (the inputs' fingerprints), and reuse them across checks; compute the digest by parts or incrementally.
> 2. **F46:** the gated Candela 100-case check (`IRWB_CANDELA=1 node --test tests/typed/candela.test.mjs`) throws `RangeError: Invalid string length` in `caseDigest` (it fails at the base too; IRWB-069's `scripts/21-candela-100-case-check.mjs` reproduces it). Fix the digest so it does not build one giant string.
> 3. **The meaning check by call closure:** with F44's `separable` analyses (`analysis-manager.ts`), make the Typed meaning check separable by call closure, so an edit re-checks only the functions whose closure contains the edited function.
> 4. **Measure E1 again** on the real path, before and after: the target is the factor IRWB-066's prototype showed (Candela 684 against 18,454 ms per edit).
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your evidence:** E1 before and after on chess and Candela; the Candela 100-case check passing; tests that an edit re-checks only its closure and that the cached cases equal regenerated ones.
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `src/framework/contracts/differential.ts`, `src/framework/contracts/analysis-manager.ts`, `src/framework/core/` (only if the cache needs it), `src/typed/evaluate.ts` and `src/typed/cases-strong.ts` (case generation only), the Typed meaning-check definition, and tests. Not `src/typed/backend/`, `src/typed/rules/` or `src/tensor/`.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-076:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.

- What I did — Read the guide, prepare, meaningKept, key-contract tests and E1. Created this ticket with docmgr and saved the unmodified build from 0a6f5d6 in out/base/dist.
- Why — Both benchmark arms must execute the same edit stream in this worktree.
- What worked — Node v24.18.0 and npm run build succeeded.
- What didn't work — npm ci --offline failed with “spawnSync .../node_modules/esbuild/bin/esbuild EPERM”. Escalated offline install succeeded.
- What I learned — verdict keys already incorporate the candidate call closure.
- What was tricky — the public version is pinned by tests and cannot substitute for a full configuration fingerprint.
- What warrants a second pair of eyes — case-generator dependencies and externally mutable parameters.
- Code review instructions — compare the design to prepare and tests/framework/ext-e5.test.mjs.

## Step 2 — Implement the declared dependency and bounded digest

The design landed at 186ef38. Typed now opts in to case reuse using the origin and a SHA-256 of the canonical configuration. The ordinary baseline-key path continues to audit generated content.

- Prompt Context — Step 1, F45 and F46.
- What I did — Added caseInputsKey to the differential spec, composed the LRU key as a JSON tuple, and hashed tagged cases independently. Snapshotted Typed inputs on definition creation and passed that configuration to workers.
- Why — Mutable caller-owned arrays could otherwise alter later generations. Sharing the prepare path covers workers and local checks.
- What worked — The Node structuredClone probe returned true for independent nested arrays. npm run build passed. Paired E1 started on separate builds, using seed 7 for the prototype comparison.
- What didn't work — Initial git add failed with “index.lock': Read-only file system”; escalated git add and commit succeeded. The sandboxed tmux socket probe returned “Operation not permitted”; a ticket-specific escalated socket worked.
- What I learned — The version of meaningKept is pinned. The internal cache can carry a stronger configuration fingerprint without changing it.
- What was tricky — The digest must preserve case order, constructor names, byte offsets, and signed zeros.
- What warrants a second pair of eyes — Each case is encoded in memory. Peak temporary string size depends on the largest individual case.
- Code review instructions — Inspect the generic fallback and the sync and async call sites of prepare.

## Step 3 — Exercise actual case contents and invalidation

A test changes sq in the three-function calls project and records the exact worklist at the executor hook.

- Prompt Context — Step 1, closure and regenerated-case acceptance.
- What I did — Compared every cached case with a fresh generation, mutated caller-owned range data, counted generator invocations, and checked the second worklist against sq and energy in original order.
- Why — A total count alone could pass with the wrong roots or reordered cases.
- What worked — The targeted node test command exited zero. The new test uses the normal local evaluator after observing the worklist.
- What didn't work — No test assertion failed.
- What I learned — clamp shares a caller with sq and still supplies an independent replay control.
- What was tricky — Avoid a previously warmed entry by assigning the instrumented spec its own ID.
- What warrants a second pair of eyes — Check the fixture still has all three roots.
- Code review instructions — Read the final test in tests/typed/meaning-memo.test.mjs against corpus/projects/calls/main.typed.

## Step 4 — Compare paired edits and decide the closure question

The initial implementation commit was f0338fb. On Candela, mean E1 fell from 35.56 s to 1.04 s on this shared machine. The two optimized meaning checks took 598 and 681 ms. All six analyses and verdict tallies agreed between arms on every edit.

- Prompt Context — Step 1, measure before deciding item 3.
- What I did — Ran IRWB-069’s real-path benchmark at seed 7 with two successive edits, alternating execution order, on chess at 29/40/50 functions and Candela at 332.
- Why — The requested target is a factor of about 27. The observed factor exceeds it.
- What worked — Existing IRWB-004 subjectKey isolated execution to affected closures. The baseline oracle reported no differences, TypeScript checked, and the site built.
- What didn't work — Absolute E1 remained above the prototype’s 684 ms. The three analyses alone took 373–422 ms in the optimized arm.
- What I learned — Skipping case preparation suffices for the factor; a new separable invariant would not remove the measured analysis cost.
- What was tricky — The parallel validation jobs and other tenants affect absolute wall time. Use paired comparisons and retain raw CPU and wall times.
- What warrants a second pair of eyes — The benchmark tests two sites in one function per project. It does not estimate the cost of editing a highly shared function.
- Code review instructions — Inspect reference/e1.jsonl and add a3Ms to meaningMs for E1.

## Step 5 — Distinguish floating-point generator configurations

While reviewing the configuration snapshot I found the pre-existing definition interner equated positive and negative zero. It also equated every nonfinite f32 value.

- Prompt Context — Step 1, fingerprint every generator input.
- What I did — Extended the sorted JSON key with the ordered positions and representations of special numbers only when present. Added a regression for five f32 configurations.
- Why — Distinct input bit patterns require distinct case sets, including on a cold lookup of the definition itself.
- What worked — Ordinary configurations follow the same JSON encoding used by the pinned contract versions.
- What didn't work — JSON.stringify by itself expresses -0 as 0 and all nonfinite numbers as null.
- What I learned — A cryptographic hash cannot recover distinctions already erased by serialization.
- What was tricky — Keep existing public versions and array order for the corpus.
- What warrants a second pair of eyes — This key covers the specified plain parameter records and arrays.
- Code review instructions — Read configurationKey with the pinned-version and f32 regression tests.

## Step 6 — Verify dependency changes invalidate all retained results

The generic regression changes only the case input key and makes the same candidate disagree on the new sample. It then returns to the old sample.

- Prompt Context — Step 1, keyed reuse across checks.
- What I did — Added a framework test for A/A/B/A dependencies and ran the framework and Typed targeted tests with test isolation disabled so Node prints each assertion group.
- Why — The key partitions both the cases and the verdicts including pending worker batches.
- What worked — All 13 targeted tests passed. The separate pinned-version and mutation run passed all 16 tests, including overlapping Typed memo tests. The first gated Candela run finished with all three tests passing.
- What didn't work — Running scripts/03-summarize.mjs during the suites correctly stopped with “missing pass summary for chess-search.test.mjs”.
- What I learned — Partial TAP files should never count as successful runs.
- What was tricky — The first gated run loaded the earlier binary before the special-number change. Repeat the gate on the final binary.
- What warrants a second pair of eyes — The framework test detects accidental sharing of either baseline outcomes or subject verdicts.
- Code review instructions — Look for the forced disagreement on sample 2 and the generation count of two.

## Step 7 — Repeat E1 on the final implementation

Commit 40a7aa2 contains the last source and test changes. Repeating the benchmark after the f32 change confirmed the decision to keep the existing verdict machinery.

- Prompt Context — Step 1, final-build evidence.
- What I did — Rebuilt both the compiler and site, checked types, reran the unmodified oracle and paired the final build against the saved baseline. Repeated early suite files whose processes could have loaded the earlier binary.
- Why — Shared-machine timings fluctuate; facts, verdicts and the measured ratio should reproduce.
- What worked — Final Candela E1 averaged 47,195.4 to 1,332.8 ms (35.41×). The oracle printed “no differences from” its main.json. The site build reported 50 projects and 17 chapters.
- What didn't work — The absolute times from the first run did not reproduce; both arms slowed. Both runs exceeded the requested speedup ratio.
- What I learned — The measured ratio on chess is smaller because its case preparation has a smaller share of E1.
- What was tricky — Comparisons must pair arms from the same run. Crossing before and after numbers from different runs would conflate load with the change.
- What warrants a second pair of eyes — Both runs use seed 7 to match the default; they do not measure variation across input seeds.
- Code review instructions — Compare e1-final.jsonl with the decision-point log and the formula in scripts/03-summarize.mjs.

## Step 8 — Repair the framework import boundary

The framework suite rejected the direct import of the hash implementation. The core data interface already uses precisely that function internally.

- Prompt Context — Step 1, framework suites and scoped core changes.
- What I did — Re-exported sha256Parts from core/data and imported it there alongside fingerprint. Preserved the layering assertion. Renamed the previous timing log e1-repeat.jsonl to keep all measurements independently reproducible.
- Why — Contracts depend on core data operations through their public layer. An exception to the layer policy would allow unnecessary dependencies.
- What worked — The re-export resolves to the same existing function. No hash algorithm changed.
- What didn't work — node --test tests/framework/layering.test.mjs reported “framework/contracts/differential.ts imports framework/core/sha256.js”.
- What I learned — The module boundary is enforced on source imports, separately from tsc.
- What was tricky — The previous step’s “last source” assessment was superseded by this suite failure.
- What warrants a second pair of eyes — Confirm core/data exposes only the multipart operation needed by the digest.
- Code review instructions — Inspect the single added export and rerun the original layering test.

## Step 9 — Verify the committed implementation and publish receipts

The final run at e76f8e8 checked all requested paths. The concluding commit changes ticket documentation and timings only.

- Prompt Context — Step 1, acceptance and final report.
- What I did — Ran the full list of 98 CPU test files, the enabled Candela test, compiler build and type check, site build, read-only baseline oracle and the paired E1 benchmark. Checked every suite log's modification time against the final source change.
- Why — A previous suite log contained the failed import test. Freshness and complete TAP trailers distinguish the final receipts.
- What worked — 630 passed, zero failed, three ordinarily gated skips. The enabled Candela file passed 3/3. The 16 targeted tests passed. The oracle reported no differences. The final Candela edit speedup was 36.44×.
- What didn't work — No final validation failed. A premature summary during the final run produced “missing pass summary for language.test.mjs”; rerunning after completion counted all 98 files.
- What I learned — The digest fixes a cold failure while the dependency declaration removes the dominant warm cost. The layout correction did not change the hash function; the import identity probe returned true.
- What was tricky — CPU and wall times differ on this shared host. The report keeps all three raw paired runs.
- What warrants a second pair of eyes — Sampled results refer to seed 7 and the specified edits. The full E1 measurement still includes analyses outside this ticket’s scope.
- Code review instructions — Start with reference/02-report.md and scripts/03-summarize.mjs; inspect the source and the three new regression cases before comparing the raw timings.
