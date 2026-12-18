You are an implementation agent in a comparison of agent configurations. Your git worktree is /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/v7-spike-fa-irwb-051-c (branch v7-spike-fa/irwb-051-c). Run every command in it (start every command with `cd /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/v7-spike-fa-irwb-051-c && `), and change files only there. The task follows. Your final message is the one it specifies.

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

Your ticket is IRWB-051-C. This is a **design spike: a prototype to judge, not to merge**, in one session of up to three hours. Create your ticket with docmgr under `ttmp/2026/11/27/`, keep a short diary, and end with a short report in the ticket.

## Your task: one pass runner with two drivers, and a transformation type (phase 3 spike)
Read first: the design doc's "Phase 3" section; the R3 synthesis (`ttmp/2026/11/26/IRWB-019--tensor-programs-on-the-v6-framework-and-a-codex-model-comparison-on-the-same-tasks/various/r3-synthesis/index.html`, sections K1, K3, K5 and "The v7 lifecycle, merged", and `verification.md`); `src/framework/passes/define-pass.ts` (both runners, `applyPass` and `applyNativePassSync`, the `legal` check, and the acceptance boundary added by F33); `src/framework/passes/bridge.ts`; `src/framework/contracts/analysis-manager.ts` (`analyse`, `verifyTransformation` with `deferCommit`).

Today there are two pass runners with different powers: `applyNativePassSync` refuses `needs`, `preserves` and contracts, because the analysis manager is asynchronous; `applyPass` supports them. Tix uses the first and therefore cannot use framework analyses; the strategy interpreter is asynchronous, so a synchronous caller (Tix's `optimizeTix`, its scheduling rule in `src/tensor/strategy.ts`) cannot run a plan.

Build a prototype that answers one question with measurements: **can one runner, written once, serve both, with a synchronous and an asynchronous driver, and can the synchronous driver answer analysis requests through the analysis manager's cache and records (an `analyseSync` for pure analyses), or does that duplicate the manager's logic so much that one pass specification with two thin runners is better?**

1. A runner written once, for example as a generator that yields its effects (analysis requests, the meaning gate or contract, publication) to a driver. R3 reviewer D's prototype of this shape is quoted in the synthesis under K5 (`scripts/04-one-runner-two-drivers.mjs` there): it bypasses the manager, which is the part this spike must settle.
2. A transformation type that declares its relation (exact or within a tolerance), its eligibility (today's `legal`), its preparation and its obligations (requires, ensures, preserves).
3. Port two passes onto it: Tix `inline` (`src/tensor/passes.ts`) and one Typed pass that declares `needs` and `preserves` (for example `licm` or `bce` in `src/typed/passes.ts`). Run each under both drivers.
4. Measure: identical revisions from both drivers and from today's runners on the corpus (the baselines script compares revisions); milliseconds per application under each driver against today's (Tix inline on `corpus/tensor/attention` runs in about 0.6 ms today); the size of `analyseSync` and how much of `analyse` it duplicates.

Write the design first, commit it, then the prototype. Keep every existing runner and caller working: this branch is judged, then one implementer migrates the codebase on the chosen design.

## Acceptance (all of these, checked on your last commit)
- **Your evidence:** the two ported passes give the same revisions under both drivers and under today's runners (a test in `tests/framework/`); the measurements above, in your report, with the commands that produced them; a recommendation (one runner with two drivers, or one specification with two thin runners) with the measurement that decides it.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. Your prototype must not change them.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files (there is no GPU here): other agents share this machine. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/framework/passes/`, `src/framework/contracts/`, `src/framework/strategy/` where a driver needs it, the two ported passes in `src/tensor/` and `src/typed/`, and tests. Do not migrate any other pass.
- **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
- **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
- **Commits:** commit on your current branch with messages starting `IRWB-051-C:`, as you go, so that your last commit always holds working code. Do not push.
- **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
- **Outside your worktree,** use nothing.

## Final message
- the ticket and report paths;
- what you changed, file by file, in one line each;
- the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
- anything you left out or believe is wrong in the brief;
- the last commit hash.
