You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-059). Your step is one of them.

Your ticket is <ID>. This is a **framework use, measured**, in one session of up to three hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-068--after-v7-adopt-the-runtime-for-incremental-checking-f44-checked-lowering-by-default-f43-and-research-round-5-checked-backend-steps-an-e-graph-tolerance-calibration/design-doc/01-intern-guide-incremental-checking-checked-lowering-a-checked-backend-equality-saturation-and-tolerance-calibration.md` explains the system and this round (after v7: F44, F43 and research round 5), including your lane; the earlier guides and the v7 report it points to explain the rest. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket.

## Your task: F43, the checked lowering on default paths
Since IRWB-061 both lowerings are cross-IR transformations on the runner, but their default entry points are *pending* applications: `lowerToImage` (`src/typed/backend/compile.ts`) records `rv32.image-agrees` as owed and `cudaSource()` (`src/tensor/index.ts`) records `tensor.cuda-meaning` as owed. `lowerImageChecked` exists and is tested, but nothing in `src/` calls it. The user approved running the check by default.

1. **Measure the cost** of `lowerImageChecked` against `lowerToImage` per corpus project at r0, O2 and `speed`.
2. **Choose the default paths** where the check runs, from the measurement. The callers of `lowerToImage` are `src/workbench/programs.ts` (around line 453), `src/workbench/candela.ts` (around 157), `tools/reference-check.mjs` (around 17; its `--o2` mode already checks with 100 cases by another route: unify it) and `tools/candela-render.mjs` (around 57); `src/typed/program.ts` and `project.ts` do not lower to images. The research tools `src/typed/attribute.ts`, `missed.ts` and `strategies.ts` also call it; leave them pending and say why in their record (other lanes own nearby files). `runTixCuda` (`src/tensor/index.ts`) runs on the GPU anyway and can check what it runs. Where the check is too slow for an interactive path, keep it pending there and say so. The guide's probe (`scripts/01-checked-lowering-cost.mjs` in the IRWB-068 ticket) measured, once on a loaded machine, 6.4 → 8.0 ms (first-steps) up to 342 → 737 ms (chess-search) after O2.
3. **Record it:** a checked lowering publishes its evidence; a path that stays pending says why in its record.

## Acceptance (all of these, checked on your last commit)
- **Your evidence:** the cost table; a planted wrong image (as in IRWB-061's test) is caught on each default path you switched; the paths left pending and why.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`): other agents share this machine. You may run the `*-gpu.test.mjs` files (see Scope). Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/workbench/`, `tools/`, `src/tensor/index.ts`, and tests. Not `src/typed/backend/` (another lane restructures it now; call its exported functions only), `src/typed/attribute.ts`, `missed.ts`, `strategies.ts`, `src/framework/`, `src/typed/analyses.ts`, `passes.ts` or `src/tensor/contract.ts`. **You are the only agent allowed to run the `*-gpu.test.mjs` tests this round** (the GPU is remote, through `tools/cuda-remote.mjs`); run one GPU job at a time.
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
