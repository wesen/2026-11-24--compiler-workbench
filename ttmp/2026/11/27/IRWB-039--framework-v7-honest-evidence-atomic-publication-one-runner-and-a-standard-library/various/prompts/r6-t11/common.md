You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-074). Your step is one of them.

Your ticket is <ID>. This is a **research lane on the GPU**, in one session of up to five hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-074--round-6-finish-the-justification-chain-symbolic-selection-check-meaning-check-cases-once-and-split-k-and-fma-under-the-derived-error-bound/design-doc/01-intern-guide-checking-instruction-selection-the-meaning-check-s-cost-split-k-and-fma-contraction.md` explains the system and this round (round 6), including your lane; the earlier guides and reports it points to explain the rest. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started.

This is a research lane with two cells working independently on the same brief; the coordinator compares them. Keep **existing pipelines, options and baselines unchanged**: new behaviour goes behind a new option, pass or pipeline. Your report states the question, the design, the measurements (with the commands that produced them), what held and what did not, and what you would do next. **The GPU** (an NVIDIA GB10 on a remote machine, reached by `tools/cuda-remote.mjs` over ssh) is shared with one other lane this round. Correctness runs may overlap; **every timing run must use `--timed`**, which holds an exclusive lock on the GPU for the run. Keep runs short, and do not run the whole GPU suite more than you need to.

## Your task: T11, checked FMA contraction (BACKLOG T11)
A fused multiply-add rounds once where the f32 meaning rounds twice, so it changes results; it halves the instruction count of a multiply-add and is the last factor of about 2 between an exact kernel and cuBLAS on large matrices (T6).

1. **An `fma` operation** in Tix's IR and model (`src/tensor/ir.ts`, `model.ts`) with an **exact f32 meaning** in the evaluator (`src/tensor/evaluate.ts`): the product of two f32 values is exact in double, but adding a third rounds to double and then to f32, which can round twice; use an error-free transformation (TwoSum/TwoProduct, Dekker and Knuth) or a correct-rounding argument, and test it against exhaustive or adversarial cases.
2. **A `contract` pass** (`src/tensor/passes.ts`, a new pass) that marks multiply-add pairs as fused, checked against the origin under the derived bound. **The GEMM case has no `+` node:** in `sum(k) a[i,k] * b[k,j]` the addition is implicit in `reduce`, so contraction there is a *fused accumulation* (a marking of the reduction, or an equivalent form you design), not only an `fma` op for explicit `a*b + c`.
3. **The bound:** first settle, by a test, whether today's bound already admits FMA evaluations against the origin. The guide (section 8.3) argues it does, because the rounding model allows a product to round with zero error, which is what an FMA does; IRWB-073-B's report (section 6) says a rule is needed. An **FMA rule** in `src/tensor/error-bound.ts` (one rounding instead of two) is still needed to bound programs that *contain* `fma`.
4. **The lowering** emits `__fmaf_rn` exactly where marked, so it stays **exact against the contracted program**: the `fma` emission and the `sum` fold in `src/tensor/cuda-source.ts`, and the GEMM accumulation line in `src/tensor/cuda-contraction.ts` (`acc[i][j] = __fadd_rn(acc[i][j], __fmul_rn(a[i], b[j]))`, about line 264; the split-K lane owns the rest of that file).
5. Behind the new pass: existing pipelines and CUDA stay as they are.

**Measure:** TFLOP/s on T6's kernels with and without contraction (`--timed`); error against f64 and against the uncontracted f32 meaning; the derived bound's tightness on the contracted programs.

## Acceptance (all of these, checked on your last commit)
- **Your evidence:** the exactness tests of the f32 `fma` meaning; the timing table; the error table; both relations hold on the corpus; the design note.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them: existing pipelines and CUDA source are byte-identical.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/tensor/ir.ts`, `src/tensor/model.ts` (the `fma` operation), `src/tensor/evaluate.ts`, `src/tensor/error-bound.ts`, `src/tensor/passes.ts` (the new pass), `src/tensor/cuda-source.ts` (the `fma` emission and the `sum` fold only), `src/tensor/cuda-contraction.ts` (the accumulation line only), and tests. Not `src/tensor/schedule.ts`, `strategy.ts` or the rest of `cuda-contraction.ts` (the split-K lane changes those now), `src/framework/` or `src/typed/`.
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
