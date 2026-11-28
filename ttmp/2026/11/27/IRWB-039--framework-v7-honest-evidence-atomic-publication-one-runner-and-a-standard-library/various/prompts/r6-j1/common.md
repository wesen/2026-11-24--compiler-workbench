You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-074). Your step is one of them.

Your ticket is <ID>. This is a **research lane**, in one session of up to five hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-074--round-6-finish-the-justification-chain-symbolic-selection-check-meaning-check-cases-once-and-split-k-and-fma-under-the-derived-error-bound/design-doc/01-intern-guide-checking-instruction-selection-the-meaning-check-s-cost-split-k-and-fma-contraction.md` explains the system and this round (round 6), including your lane; the earlier guides and reports it points to explain the rest. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started.

This is a research lane with two cells working independently on the same brief; the coordinator compares them. Keep **existing pipelines, options and baselines unchanged**: new behaviour goes behind a new option, pass or pipeline. Your report states the question, the design, the measurements (with the commands that produced them), what held and what did not, and what you would do next.

## Your task: J1, translation validation of instruction selection
Round 5 (IRWB-071-B, merged; `src/typed/backend/mach.ts`, `equations.ts`, `mach-interp.ts`, `steps.ts`) made each backend step a checked transformation. Coalescing, allocation and encoding are checked exactly on every run; **selection is checked only by sampling** (`rv32.mach-agrees`, against the evaluator through the machine-IR interpreter) and a bug is located to a statement, not an instruction.

**The question:** can selection be validated exactly per run, by symbolic evaluation per block (translation validation, Necula), and how much does it cost?
- Evaluate each `typed.blocks` block and the machine code selected for it symbolically into terms over the same inputs (the block's live-in values and memory), and compare them up to the RV32 bit-vector semantics: normalize both with the term library (`src/stdlib/term`) and the decision procedures round 5 added (`src/typed/rules/decide.ts`: polynomial normal forms over Z/2^32, shift congruence), with memory as a sequence of loads and stores.
- Where the comparison cannot decide (a construct the normal forms do not cover), say so: the result is *inconclusive*, and the sampled check stays as the fallback for that block. Report the share of blocks decided.
- A bug is located to the first instruction whose term differs.
- **Normal forms over terms:** `polynomial` in `decide.ts` reads rule patterns (`Pat | Tpl`), not arbitrary terms, so you need a term-generic version (domain-independent parts in `src/stdlib/term`).
- **Range facts are premises:** selection drops division-by-zero and overflow tests where value ranges prove them unnecessary, so the check is exact *relative to those facts*: record them as the check's premises (which analysis, which fact), not as silent assumptions.

**Acceptance:** images byte-identical; round 5's selection plants (inverted branch, `add` selected as `sub`, and others you add) rejected exactly and located to an instruction; the share of corpus blocks decided; the cost against selection and against the sampled check (round 5: the sampled check costs 13.5× `compileImage`). **Decision point:** if fewer than half the corpus blocks can be decided, report which constructs block it and keep the sampled check as the default.

## Acceptance (all of these, checked on your last commit)
- **Your evidence:** the plant table (bug, located instruction); the decided-share table; the cost table; the design note.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them: images are byte-identical.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/typed/backend/` (new modules for the symbolic check; `steps.ts` to plug it in), `src/typed/rules/decide.ts` (additions), `src/stdlib/term/` (additions only, domain-independent), and tests. Not `src/framework/`, `src/typed/evaluate.ts`, `src/typed/analyses.ts` or `src/tensor/`.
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
