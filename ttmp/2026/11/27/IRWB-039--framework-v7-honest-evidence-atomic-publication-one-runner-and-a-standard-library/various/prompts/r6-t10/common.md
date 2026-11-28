You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-074). Your step is one of them.

Your ticket is <ID>. This is a **research lane on the GPU**, in one session of up to five hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-074--round-6-finish-the-justification-chain-symbolic-selection-check-meaning-check-cases-once-and-split-k-and-fma-under-the-derived-error-bound/design-doc/01-intern-guide-checking-instruction-selection-the-meaning-check-s-cost-split-k-and-fma-contraction.md` explains the system and this round (round 6), including your lane; the earlier guides and reports it points to explain the rest. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started.

This is a research lane with two cells working independently on the same brief; the coordinator compares them. Keep **existing pipelines, options and baselines unchanged**: new behaviour goes behind a new option, pass or pipeline. Your report states the question, the design, the measurements (with the commands that produced them), what held and what did not, and what you would do next. **The GPU** (an NVIDIA GB10 on a remote machine, reached by `tools/cuda-remote.mjs` over ssh) is shared with one other lane this round. Correctness runs may overlap; **every timing run must use `--timed`**, which holds an exclusive lock on the GPU for the run. Keep runs short, and do not run the whole GPU suite more than you need to.

## Your task: T10, split-K and parallel reductions (BACKLOG T10)
`split-sum` (`src/tensor/passes.ts`) reassociates a sum explicitly, checked under tolerance; since round 5 the tolerance can be the **derived bound** (`src/tensor/error-bound.ts`, `meaningGate(origin, relation, { rule: 'running' })` in `src/tensor/contract.ts`). A split-K GEMM is a split-sum program lowered with one block per partial sum; a warp-parallel tree reduction is a nested split.

**The split model (read before designing):** the split width is now **per extent** (`width` on `blocks`/`tail` extents, `extentWidth` in `src/tensor/model.ts`, checked by `ir.ts`; the default is still 4, so existing programs are unchanged; `tests/tensor/split-width.test.mjs`). `split-sum`'s guard accepts only a sum over one whole `dim` axis, so splits do not nest today, and `contractionForm` (`cuda-contraction.ts`) refuses split programs, so a split matmul falls back to scalar code. Write your `split-k` pass (any width, nested splits for tree reductions) **in its own module** under `src/tensor/`, not in `passes.ts`. The FMA lane changes one line of `cuda-contraction.ts` (the accumulation, `acc[i][j] = __fadd_rn(acc[i][j], __fmul_rn(a[i], b[j]))`, about line 264); leave that line to it.

**The question:** can the lowering choose block- and warp-level parallel reductions from the split structure alone, stay **exact against the split program**, and how much do attention's skinny GEMMs (1024×64×1024) and the row reductions gain?
- Lower split programs (through the schedule IR, `src/tensor/schedule.ts`, `strategy.ts`, `cuda-source.ts`, `cuda-contraction.ts`) to split-K and warp-shuffle or shared-memory tree reductions.
- The lowering is checked **exact** against the split program (the existing `tensor.cuda-meaning`); the split is checked against the origin under the derived bound.
- Behind an option or a new strategy entry: today's lowering and its CUDA source stay as they are.

**Measure:** GPU time (`--timed`, T6's harness and the timing protocol) on the skinny GEMMs and on the row reductions (softmax, layernorm where present) against today's kernels and cuBLAS; whether both relations hold on every corpus program.

## Acceptance (all of these, checked on your last commit)
- **Your evidence:** the timing table (kernel, today, yours, cuBLAS where it applies); both relations hold on the corpus; the design note.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them: CUDA source of the existing lowering is byte-identical.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/tensor/schedule.ts`, `src/tensor/strategy.ts`, `src/tensor/cuda-contraction.ts`, new reduction-lowering modules under `src/tensor/`, `src/tensor/cuda-source.ts` (the reduction emission only), and tests. Not `src/tensor/passes.ts`, `evaluate.ts`, `error-bound.ts`, `ir.ts` or `model.ts` (the FMA lane adds an operation there now; the per-extent split width you need is already there), the accumulation line of `cuda-contraction.ts` (the FMA lane), `src/framework/` or `src/typed/`.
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
