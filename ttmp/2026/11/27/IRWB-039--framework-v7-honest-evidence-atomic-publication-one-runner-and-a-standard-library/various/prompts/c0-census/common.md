You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-079). Your step is one of them.

Your ticket is <ID>. This is a **measurement lane (no source changes)**, in one session of up to two hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md` is the design of this consolidation round: read sections 1-4 and 7, and the section your lane names. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file.

## Your task: lane 0B, the usage census (design doc sections 3.4 and 7.2)
The design's inventory counted uses of the framework's exports by **word matches** (its probe `scripts/01-export-usage.mjs` in the IRWB-079 ticket), which over-counts. Phases 1 to 5 delete or move code by these counts, so they must be exact. Measure by **imports**, with the TypeScript parser (`typescript` is in `node_modules`), not by text search:

1. **Every exported name of `src/framework/**` and `src/stdlib/**`:** the files that import it (directly, or through a re-export such as `framework/contracts/index.ts`), grouped by area: `src/framework` (other modules), `src/stdlib`, `src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `src/conformance`, `tests/`, `tools/`. A name imported only by tests or only by labs is its own category.
2. **Strategy plan node kinds** (`src/framework/strategy/ir.ts`): which kinds any plan built outside `src/framework/` uses (`src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `tests/`), by the builders called and the literal `kind:` values.
3. **The v6 contract layer** (`src/framework/contracts/`): for each definition category (transformation, invariant, property, analysis, effect, objective, resource) and for `beginTransformation` and the transaction path, its users by area.
4. **The runtime** (`src/framework/core/runtime.ts`): which features (policies, hooks, extensions, `why`, `history`, `alternatives`, `explainCache`, `compare`) are used outside the framework.
5. **Compare** your counts with the design's: section 3.4's "262 of 404 names mentioned by neither domain" and the "six unused node kinds" of section 4.6, and say where they differ.

Write the tables into your report, and the raw data as JSON in your ticket. Your scripts must be re-runnable: the coordinator will run them again at the end of the round.

## Acceptance (all of these, checked on your last commit)
- **Your evidence:** the five tables; the raw JSON; the comparison with the design; your scripts.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This lane changes no source, so they cannot change.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** your ticket only (`ttmp/2026/11/28/IRWB-080-*/`). Nothing under `src/`, `tests/`, `tools/` or `BACKLOG.md`.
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
