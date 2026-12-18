You are an implementation agent. Your git worktree is /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/v7-p3-fa-irwb-052 (branch v7-p3-fa/irwb-052). Run every command in it (start every command with `cd /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/v7-p3-fa-irwb-052 && `), and change files only there. The task follows. Your final message is the one it specifies.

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

Your ticket is IRWB-052. This is a **migration: the chosen design applied to the whole codebase**, in one session of up to four hours. Create your ticket with docmgr under `ttmp/2026/11/27/`, keep a short diary, and end with a short report in the ticket.

## Your task: one pass runner for every pass (phase 3 migration)
Your branch already contains the winning phase 3 spike (IRWB-051-C, three commits on top of the base). Read its design and report first: `ttmp/2026/11/27/IRWB-051-C--one-pass-runner-with-two-drivers-and-a-transformation-type-phase-3-spike/design-doc/01-one-runner-two-drivers-design.md` and `ttmp/2026/11/27/IRWB-051-C--one-pass-runner-with-two-drivers-and-a-transformation-type-phase-3-spike/reference/02-report.md`. It added `src/framework/contracts/steps.ts` (a step yields what it would `await`; `driveSync` refuses a promise, `driveAsync` awaits it), turned the analysis manager's `analyse` and `preserve` into generators driven by both drivers (`analyseSync`, `preserveSync`), and added `src/framework/passes/transformation.ts` (the `Transformation` type with `relation`, `eligible`, `prepare`, `obligations`, and the runner `runTransformation` with `applyTransformation` and `applyTransformationSync`). Two passes use it: Tix `inline` and Typed `strength`. Two other spikes reached the same design independently, so the design is settled; your job is to finish it and move everything onto it.

1. **Contracts as steps.** `verifyTransformation` (`src/framework/contracts/analysis-manager.ts`, with `deferCommit`) always returns a promise, so under the synchronous driver a contract obligation is refused and the spike passes the meaning check as a plain function, unrecorded. Convert the contract path to steps (about 13 `await`s), so the synchronous driver records contract executions and facts in the manager exactly as the asynchronous one does, under F33's acceptance boundary (nothing is committed or published before every obligation passes).
2. **A synchronous strategy driver.** Convert the strategy interpreter (`src/framework/strategy/interpreter.ts`, about 27 `await`s) to steps with both drivers. Then make `optimizeTix` (`src/tensor/passes.ts`) run its pass list as a strategy plan under the synchronous driver, with the same revisions as today.
3. **Every pass on the runner.** Move every Typed pass (`src/typed/passes.ts`, built by `definePass`) and every Tix pass (`src/tensor/passes.ts`) onto the transformation type. Delete the synchronous runner's restriction (in `applyNativePassSync`, which refuses `needs`, `preserves` and contracts). Leave one runner: `applyPass` and `applyNativePassSync` are either removed with their callers migrated or reduced to wrappers of a few lines over `runTransformation`; say which and why.
4. **One encoding of the Tix meaning gate.** The spike added `tixMeaning` next to the invariant and contract that `tixAlgorithm` builds (F27); they are the same gate. Keep one.
5. **The cleanup rule.** The synchronous driver abandons a run with `return()`, which runs `finally` but not `catch`; put every cleanup the runner and the manager need in `finally`, and add a test that a rejected synchronous application leaves the manager and the store as the asynchronous one does.

Not in this step (phase 4): derivations, `decide` and plans for fusion and scheduling, Tix → CUDA as a cross-IR transformation, a tolerance bound as data, and the hand-written scheduling rule in `src/tensor/strategy.ts` (leave it working as it is).

Measure, with the spike's script (`ttmp/2026/11/27/IRWB-051-C--one-pass-runner-with-two-drivers-and-a-transformation-type-phase-3-spike/scripts/04-revisions-and-timings.mjs`, copied into your ticket and extended), milliseconds per application for Tix `inline` on `corpus/tensor/attention` and Typed `strength`, before (the base, `v7-p2`) and after, in the same session; the machine is loaded, so report medians and ranges.

## Acceptance (all of these, checked on your last commit)
- **Your tests** in `tests/framework/`: the cleanup test above; the synchronous driver records a contract execution; `optimizeTix` as a plan under the synchronous driver gives the same revision as today on every corpus program. The spike's `tests/framework/transformation-drivers.test.mjs` still passes.
- **Existing tests** pass unchanged, except tests that assert the restriction you delete or an API you remove; list each such change.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them: every image, instruction count, edit record, CUDA source and Tix revision is byte-identical.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files (there is no GPU here): other agents share this machine. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/framework/` (passes, contracts, strategy, and their callers), `src/typed/passes.ts` and other Typed callers of the runners, `src/tensor/passes.ts`, `src/tensor/contract.ts`, `src/tensor/index.ts`, `src/workbench/` callers, and tests. Not `src/stdlib/` or `src/framework/dataflow/` (another step moves the solver now), and not the CUDA lowering (`src/tensor/cuda-*.ts`, `src/tensor/schedule.ts`; another step works there).
- **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
- **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
- **Commits:** commit on your current branch with messages starting `IRWB-052:`, as you go, so that your last commit always holds working code. Do not push.
- **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
- **Outside your worktree,** use nothing.

## Final message
- the ticket and report paths;
- what you changed, file by file, in one line each;
- the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
- anything you left out or believe is wrong in the brief;
- the last commit hash.
