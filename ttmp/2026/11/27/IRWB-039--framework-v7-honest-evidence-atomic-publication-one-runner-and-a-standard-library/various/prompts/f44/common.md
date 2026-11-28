You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-059). Your step is one of them.

Your ticket is <ID>. This is a **framework change measured by a benchmark**, in one session of up to five hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-068--after-v7-adopt-the-runtime-for-incremental-checking-f44-checked-lowering-by-default-f43-and-research-round-5-checked-backend-steps-an-e-graph-tolerance-calibration/design-doc/01-intern-guide-incremental-checking-checked-lowering-a-checked-backend-equality-saturation-and-tolerance-calibration.md` explains the system and this round (after v7: F44, F43 and research round 5), including your lane; the earlier guides and the v7 report it points to explain the rest. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket.

## Your task: F44, adopt the core runtime for incremental checking
The user approved it after IRWB-066's E1 benchmark (ticket `ttmp/2026/11/28/IRWB-066--*`): with the runtime's queries keyed by function part, checking one edit took 138, 201 and 223 ms on chess at 29, 40 and 50 functions, against 390, 493 and 817 ms today, and 684 against 18,454 ms on full Candela. IRWB-066 had moved the runtime (`runtime.ts`, `query.ts`, `records.ts`) into `src/labs/`, reading R3's gate as absolute cost; the relative reading (the advantage grows with size) is the one adopted.

1. **Back into the core:** move the runtime from `src/labs/` to `src/framework/core/` (with its tests), keeping the labs and conformance code working.
2. **On the real checking path:** the analysis manager (`src/framework/contracts/analysis-manager.ts`) answers per-function analyses through queries keyed by function part (content-addressed), with early cutoff, so an edit to one function re-checks only what depends on it. Typed's per-function analyses (`src/typed/analyses.ts`) are the first client.
3. **Measure:** re-run E1 on the real path (copy IRWB-066's benchmark into your ticket and point it at the default path), cost per edit against program size, before and after; and the corpus compile time under O2 and `speed` before and after (it must not get slower by more than the run-to-run spread).

## Acceptance (all of these, checked on your last commit)
- **Your evidence:** E1 on the real path, before and after; corpus compile times; tests that an edit to one function does not recompute another function's analyses, and that a change that does affect another function does.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/framework/core/`, `src/framework/contracts/analysis-manager.ts`, `src/labs/` (the runtime files and their imports), `src/typed/analyses.ts`, the runtime's tests, and your benchmark. Not `src/typed/backend/`, `src/typed/program.ts`, `project.ts`, `src/typed/passes.ts`, `src/typed/rules/`, `src/stdlib/`, `src/workbench/` or `src/tensor/`: other lanes change those now.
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
