You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-093). Your step is one of them.

Your ticket is <ID>. This is a **deletion lane with two cells**, in one session of up to three hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/29/IRWB-093--consolidation-cleanup-shrink-the-framework-now-old-pass-spelling-labs-only-surface-dead-exports-duplicate-names-without-waiting-for-phases-2-4/design-doc/01-design-shrinking-the-framework-before-phases-2-4.md` is this cleanup's design (read sections 1-3 and your lane's part of section 4), with the census in its ticket's `various/`; the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md`. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file. **Protected:** `src/framework/strategy/chain.ts`, `src/framework/relation.ts`, `src/framework/check/*` and `src/framework/passes/outcome.ts` are phase 2's inputs: do not delete from them or remove their exports.

## Your task: lane K1, delete the old pass spelling (design section 4, K1)
Delete `PassSpec`, `PassLike`, `asTransformation`, `definePass`, `applyPass`, `applyNativePassSync` and `gatedBy`, and port their users to `transformation` and `applyTransformation`/`applyTransformationSync`:
- **One source caller:** `src/tensor/index.ts:76`, `tixAlgorithm(pass: PassLike<Module>)`.
- **Two tools:** `tools/mutation-score.mjs` and `tools/mutation-score-candela.mjs`. Their output must stay identical: show it on a sample before and after.
- **Tests:** about 107 mentions in 27 files (`definePass` 19 in 5 files, `applyPass` 59 in 14, `applyNativePassSync` 29 in 8). Rewrite each mention, keeping what the test asserts.

`define-pass.ts`'s `publishAccepted` and `Held` stay, because the runner uses them. The bridge (`passes/bridge.ts`) takes a `Transformation` instead of a `PassLike`. If a test exercises behaviour that only the old spelling has, say so and keep it working under the new spelling. If that is impossible, stop and report.

## Acceptance (all of these, checked on your last commit)
- **Your evidence:** exported names in `src/framework` before and after (`node --test tests/framework/c0-laws.test.mjs` reports it); lines of `src/framework` before and after; for your files, the census's "nobody" count before and after (re-run the ticket's `scripts/01-census.mjs` into your own ticket); every changed test listed with what changed (names, imports and call shapes only, never what it asserts).
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/framework/passes/define-pass.ts`, `transformation.ts` (the old spelling only), `index.ts`, `bridge.ts` (the parameter type only); `src/tensor/index.ts` (`tixAlgorithm` only); the two tools (the call sites only); the test files that mention the old names (those mentions only). Not `src/framework/contracts/`, `strategy/`, `core/`, `ir/` or `dataflow/`.
- **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
- **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
- **Commits:** commit on your current branch with messages starting `<ID>:`, as you go, so that your last commit always holds working code. Do not push.
- **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
- **Outside your worktree,** use nothing.

## Final message
- the ticket and report paths;
- what you changed, file by file, in one line each;
- the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
- anything you left out or believe is wrong in the brief;
- the last commit hash.
