You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-083). Your step is one of them.

Your ticket is <ID>. This is a **framework lane**, in one session of up to four hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-083--consolidation-phase-1-evidence-in-the-framework-1a-the-library-moves-beside-it-4a-rewrite-driver-4b-scc-and-one-call-graph-4c-error-bound-4d-solver-statuses-then-adoption-1b-1c-1d/design-doc/01-intern-guide-evidence-in-the-framework-and-the-library-moves-of-phase-1.md` explains phase 1 of the consolidation round, including your lane (sections 1-3 and your lane's section); the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md`. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file. **`src/stdlib/index.ts` is shared** by the library lanes: add your export lines only in your directory's block (term, graph, num), and have your new tests import your module's path directly (`dist/stdlib/<dir>/<module>.js`), not the barrel; the coordinator resolves the barrel at merge.

## Your task: lane 1A, evidence in the framework (guide section 4; design 4.3, 4.5, 13.1, 13.2)
Phase 0's spike (IRWB-081-A) merged prototype types in `src/framework/check/` and showed that a function check, a differential and a v6 contract can all be one `Check`, with a publication handle. This lane makes that the framework's own evidence path, beside today's, with existing behaviour unchanged.

1. **Evidence:** `Verdict`, `Strength`, `Evidence`, `all`, `firstDecided` and `byParts` in `src/framework/check/`, with **the laws as phase 0 corrected them** (design 13.1, guide 2.6):
   - `all` on `fails` takes the strength of the **strongest** failing part. Add the missing test: `c0-laws.test.mjs` checks only the `holds` row (guide finding 6).
   - `firstDecided` is monotone under the order in which a lower-strength verdict lies below a higher one. State it, and test it.
2. **The differential returns `Evidence` with `counts`** (unit `case`). `CheckResult.ok` is derived from the verdict and keeps its shape. A property fact's id fingerprints its `CheckResult` (`analysis-manager.ts:1058-1064`): say in your report which fact ids change, if any.
3. **The runner records evidence for every obligation,** function obligations included (13.1, correction 4: a bare differential is recorded nowhere today).
4. **`Outcome` as a value:** a new generator beside `runTransformation` returns `Outcome` (`accepted | unchanged | ineligible | rejected | undecided`). **`runTransformation` keeps throwing,** because `strategy/chain.ts:195-205` calls it and catches `PassError('illegal')`. The existing drivers go through `orThrow`, so every caller behaves as today.
5. **The publication handle:** spike A's `contractCheck` and `Publication` become the runner's way to discharge a v6 contract as a `Check`. A contract's deferred execution commits at the one publication point and rolls back on any other exit.

**Rules:**
- Rename nothing in `check/`: `typed/backend/chain.ts:19-20`, `strategy/chain.ts:38-39` and the law tests import it.
- Do not add `check/` to the `contracts/` or `strategy/` barrels. `Check`, `Evidence` and `Relation` each exist twice (guide 4.6).
- **Decision point:** if the `Outcome` generator would duplicate most of `runTransformation`, factor the shared steps and say how in your design note.

## Acceptance (all of these, checked on your last commit)
- **Your evidence:** `tests/framework/c1-evidence.test.mjs` (the corrected laws, evidence recorded for each obligation form, `Outcome` per status, `orThrow` equal to today's behaviour); the law tests still passing; the design note.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/framework/check/*`; `src/framework/contracts/differential.ts` (result types, `tally`, the invariant's `result`); `src/framework/contracts/types.ts` (`CheckResult` only); `src/framework/passes/transformation.ts`; `src/framework/passes/define-pass.ts` (`publishAccepted`, `PassResult`, `discardEvidence` only); new `src/framework/passes/outcome.ts` or a file under `check/`; new tests. Not `src/framework/strategy/`, `analysis-manager.ts`, `typed/backend/chain.ts`, `tensor/chain.ts`, any domain file or `src/stdlib/`. If you find you need one, stop and report.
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
