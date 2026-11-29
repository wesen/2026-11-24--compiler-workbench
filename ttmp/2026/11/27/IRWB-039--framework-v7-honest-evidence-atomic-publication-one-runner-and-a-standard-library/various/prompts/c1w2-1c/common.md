You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-083). Your step is one of them.

Your ticket is <ID>. This is a **domain adoption lane with two cells**, in one session of up to three hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-083--consolidation-phase-1-evidence-in-the-framework-1a-the-library-moves-beside-it-4a-rewrite-driver-4b-scc-and-one-call-graph-4c-error-bound-4d-solver-statuses-then-adoption-1b-1c-1d/design-doc/01-intern-guide-evidence-in-the-framework-and-the-library-moves-of-phase-1.md` explains phase 1 of the consolidation round, including your lane (sections 1-3 and your lane's section); the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md`. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file. **`src/stdlib/index.ts` is shared** by the library lanes: add your export lines only in your directory's block (term, graph, num), and have your new tests import your module's path directly (`dist/stdlib/<dir>/<module>.js`), not the barrel; the coordinator resolves the barrel at merge.

**What wave 1 merged** (read its reports in `ttmp/2026/11/28/IRWB-084-*`, `IRWB-085-A-*`, `IRWB-086-*`, `IRWB-087-B-*`): 1A made evidence the framework's own (`src/framework/check/`, `passes/outcome.ts`: `Outcome`, `orThrow`, `applyOutcome`; `ObligationEvidence.check` for every obligation; `DifferentialEvidence extends Evidence`; `CheckResult.verdict`; `toCheckResult`, `verdictOf`; the runner's `Application` carries `facts`); 4A' added `rewriteBottomUp` in `stdlib/term/rewrite.ts` and exported Tix's `exprSig`; 4B added SCC in `stdlib/graph` and one call graph in `typed/parts.ts`; 4C moved the error bound to `stdlib/num/error-bound.ts` with a `FloatFormat`.

## Your task: lane 1C, Tix adopts evidence, with D5 (guide section 8.2; design 7.2 and D5)
1. **The meaning gate** (`tensor/contract.ts`) returns `Evidence`:
   - An inconclusive element is `unknown`. Today it counts as agreeing (`contract.ts`, about `:144`, where only `'differ'` rejects).
   - A program with no conclusive case is `unknown` under the `running` rule (**D5**). A transformation whose check is `unknown` is not published, so published revisions do not change.
   - The test that pins today's rejection is `tests/tensor/tolerance.test.mjs:132-142`, the all-NaN program `(sum)/(x-x)`. Update it to the new verdict, and name every other test you change, with the before and after of each assertion.
   - The ill-conditioned F15 test (`:103-120`) need not change under `running`. Confirm it.
2. **The GPU check** (`tensor/cuda-contract.ts`, about `:402`): a check that cannot run ("CUDA evidence unavailable") is `undecided`, not a rejection.
3. **`optimizeTix`** (`tensor/index.ts`) returns each step's evidence next to today's `{ pass, accepted, changed }`.
4. **`tixMeaning`** (`tensor/passes.ts:197-205`), if its result type changes.

There is no GPU in this round. Test the GPU check's `undecided` path with a check runner that fails to run, not with the machine.

## Acceptance (all of these, checked on your last commit)
- **Your evidence:** tests of the gate's verdicts (agree, differ, inconclusive element, no conclusive case) under both rules; the GPU check's `undecided` path; `optimizeTix`'s evidence; the list of changed tests; published revisions unchanged (the baselines).
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/tensor/contract.ts`, `src/tensor/cuda-contract.ts`, `src/tensor/index.ts`, `src/tensor/passes.ts` (`tixMeaning` only), `tests/tensor/tolerance.test.mjs` (as item 1 says), and new tests. Not `src/framework/`, `src/typed/` or any other tensor file.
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
