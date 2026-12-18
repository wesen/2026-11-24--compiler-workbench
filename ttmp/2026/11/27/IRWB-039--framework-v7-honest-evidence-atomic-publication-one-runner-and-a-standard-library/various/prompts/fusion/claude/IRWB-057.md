You are an implementation agent. Your git worktree is /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/v7-fusion-fa-irwb-057 (branch v7-fusion-fa/irwb-057). Run every command in it (start every command with `cd /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/v7-fusion-fa-irwb-057 && `), and change files only there. The task follows. Your final message is the one it specifies.

## Standing instructions
When writing a design, specification or plan (as opposed to changing code now):
- State the supported input domain explicitly and specify behaviour only within it. Do not add status codes, error precedence or guarantees about state on failure for inputs outside it unless the user asks for them.
- For each significant decision, name the simplest alternative that would serve the goal and say why it was chosen or why it falls short. In design documents, decision records and reviews, comparing alternatives is requested; contrastive phrasing is allowed for that purpose.
- Covering every part of a request means addressing each requested item, not maximizing its depth. Where the brief invites new approaches, try at least one, measure it, and report what it gave, including a negative result. Keep everything else no larger than the goal needs, and list what you left out and why.
- Describe only what you build in this session, including new IRs, passes and framework changes the task needs. Work that depends on features you do not build gets one line each in a "Later" list.
- If a small piece of infrastructure is missing, propose the change instead of designing around it.
When you build or change a compiler, its IRs or its passes:
- Use the framework's concepts wherever they exist: analyses defined as framework analyses and declared as a pass's needs, edits through the IR layer's transactions with correspondence, rewrites through its patterns and schedules, pipelines through strategy plans. Before writing machinery inside a domain, look for the framework concept that does the job.
- If you build machinery inside a domain that duplicates a framework concept, or that the framework should provide, say so in your report: what it is, which concept it duplicates or which is missing, and why you built it there.
- When the framework lacks a concept, prefer adding it to the framework, domain-independently, stated in its standard theory (lattices and fixpoints, dependence analysis, rewriting, translation validation), with the second use it would have.
When the brief specifies a language, grammar or API:
- Accept everything the brief fixes; that surface is not yours to narrow. Cover it with the simplest method that works. Where full generality would need machinery no example uses (for example solving for a shape name that appears only inside an affine dimension), reject that case with an ordinary error and list the general case under "Later".
- Rely on the assumptions the brief states about inputs (for example "inputs are finite"). Do not specify checks, encodings or rules for inputs that violate them.
- Specify an error only by where it is detected and what its message says. Do not define error classes, codes, precedence or recovery beyond those the brief names.
- Build one path for each job. Do not plan a second implementation of the same job (a synchronous and an asynchronous checker, a fast and a reference verifier) unless the brief requires both.
- Justify every numeric threshold (a tolerance, a case count, a block size) by an error argument or a measurement, not by a round number.
In all tasks: before relying on a language, library, loader or tool feature you have not seen work in this repository, run a minimal probe and state the result.
Work only from the files in your worktree (and any outside repository your task names). Do not read other git branches, other worktrees, or other agents' tickets.

## The task
You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`). Your step is one of them.

Your ticket is IRWB-057. This is a **framework concept applied to a domain**, in one session of up to four hours. Create your ticket with docmgr under `ttmp/2026/11/27/`, keep a short diary, and end with a short report in the ticket.

## Your task: fusion and scheduling as decide, eligible, prepare (phase 4, concept K6)
Since phase 3, every Typed and Tix pass is a `Transformation` (`src/framework/passes/transformation.ts`: `relation`, `eligible`, `prepare`, `obligations`) run by one runner, `runTransformation`, under a synchronous or an asynchronous driver (`src/framework/contracts/steps.ts`); the strategy interpreter has `execute` and `executeSync`.

Read first: the R3 synthesis (`ttmp/2026/11/26/IRWB-019--tensor-programs-on-the-v6-framework-and-a-codex-model-comparison-on-the-same-tasks/various/r3-synthesis/index.html`), section **K6 · Decisions as data** and the worked defect "5 · The extent-17 reduction-order counterexample", and the migration step "Fusion as decide, eligible, prepare".

K6 splits a transformation that makes a choice into three parts: an **untrusted `decide`** that returns a plan (a serializable value: which statements to fuse, which loop order and tiling to use); a **small `eligible(plan)`** that decides whether that plan is legal on this IR; and **`prepare`**, which applies it. Only `eligible` must be trusted, so it should be small and grounded in standard theory: here, the affine library's dependence distance vectors (`src/stdlib/affine/`) and the legality of loop reordering and strip-mining over them.

Today:
- **Fusion** (`src/tensor/fusion.ts`, `planFusion` with `joinDepth`, now on the library's distance vectors) decides and applies in one step.
- **Scheduling** (`src/tensor/schedule.ts`, T6's checked scheduling passes with a `legal` precondition, and its output validator `orderViolation` around line 298) and the hand-written scheduling rule in `src/tensor/strategy.ts` (`lowerSchedule`).
- The CUDA runtime finds the fused/unfused gate names with a regex over the emitted source (`src/tensor/cuda-runtime.ts`, around line 142).

1. **Fusion** as decide/eligible/prepare: the plan is the grouping; `eligible` checks it with the distance vectors.
2. **Scheduling** the same way: the plan is the loop order, tiling and bindings of each kernel variant; `eligible` replaces both the per-pass `legal` checks and `orderViolation`. The extent-17 counterexample must be rejected: T6's `orderViolation` simulates three extent vectors (11, 1 and 0, all below the strip-mining factor 16) and accepts a variant whose reduction order differs from the source's at extent 17, which changes f32 results (reviewer B's probe, copied to `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/various/reference-probes/r3-b-05-reduction-order.mjs`; it shows the variant, the order and the two sums; adapt it into a test in `tests/tensor/`).
3. **The hand-written rule** in `src/tensor/strategy.ts` becomes a strategy plan run under `executeSync`.
4. **A manifest** of the emitted kernels and gates, produced with the CUDA source, drives the runtime's gate names; delete the regex.

**Decision point:** if fusion and scheduling need different `eligible` signatures (they cannot share one plan-checking interface without contortion), say so with the two signatures and keep them separate: that withdraws K6's unification for this pair.

## Acceptance (all of these, checked on your last commit)
- **Your tests:** the extent-17 variant is rejected by `eligible`; fusion and scheduling plans round-trip through serialization; `eligible` accepts every plan the corpus produces today.
- **The GPU suite** `tests/tensor/*-gpu.test.mjs` passes at the end.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them: CUDA source is byte-identical for every Tix program.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`): other agents share this machine. You may run the `*-gpu.test.mjs` files (the GPU is remote, reached through `tools/cuda-remote.mjs`); you are the only agent using it, so run one GPU job at a time. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/tensor/fusion.ts`, `src/tensor/schedule.ts`, `src/tensor/strategy.ts`, `src/tensor/cuda-*.ts`, `src/stdlib/affine/` (additions only), and tests. Not `src/tensor/passes.ts`, `src/tensor/index.ts`, `src/framework/`, or `src/typed/`: other steps change those now.
- **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
- **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
- **Commits:** commit on your current branch with messages starting `IRWB-057:`, as you go, so that your last commit always holds working code. Do not push.
- **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
- **Outside your worktree,** use nothing.

## Final message
- the ticket and report paths;
- what you changed, file by file, in one line each;
- the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
- anything you left out or believe is wrong in the brief;
- the last commit hash.
