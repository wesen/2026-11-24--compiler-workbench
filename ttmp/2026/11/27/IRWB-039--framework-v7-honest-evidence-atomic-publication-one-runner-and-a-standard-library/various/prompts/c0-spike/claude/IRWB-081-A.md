You are an implementation agent. Your git worktree is /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/c0-spike-op-irwb-081-a (branch c0-spike-op/irwb-081-a). Run every command in it (start every command with `cd /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/c0-spike-op-irwb-081-a && `), and change files only there. The task follows. Your final message is the one it specifies.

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

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-079). Your step is one of them.

Your ticket is IRWB-081-A. This is a **research spike with three cells**, in one session of up to four hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md` is the design of this consolidation round: read sections 1-4 and 7, and the section your lane names. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file.

## Your task: lane 0C, the spike on the core's types (design doc sections 4 and 7.2)
The design proposes six concepts: Artifact, Query, Check, Relation, Transformation, Strategy (section 4.1). This spike tries the three new parts on two real chains before anything is migrated: **evidence** (`Verdict`, `Strength`, `Evidence`, `all`, `firstDecided`, `byParts`, section 4.3), **relations with an anchor** (`Relation`, `composeRelation`, section 4.4), and **`seq` with a certificate in two modes** (`run`, `seq`, `attempt`, `stepwise` and `fused`, section 4.6). Three cells work independently on this brief; the coordinator compares them, and the winner's prototype is the start of lanes 1A and 2A.

1. **Prototype the types additively:** new modules `src/framework/check/` and `src/framework/relation.ts`, and the strategy additions in a new file under `src/framework/strategy/`, re-exported from its `index.ts`. Existing code keeps working unchanged; you change no existing behaviour and delete nothing.
2. **Port two chains onto them**, beside today's code:
   - Tix: `inline ; split-sum ; lower-cuda` on `corpus/tensor/mlp`, with the lowering **left owed** (there is no GPU in this round): its certificate names the origin, its relation is `within` at the origin, its evidence is `unknown` with an owed reason.
   - Typed: the four backend steps (`src/typed/backend/steps.ts`) as one term, `backendChain(options)` exported from `src/typed/backend/index.ts`, run in both modes. `stepwise` must give the image of `lowerImageStepped`, and `fused` that of `lowerImageValidated`; both the same composed correspondence pairs and the same evidence. **J1's symbolic selection check** (`selection: 'symbolic'`, round 6) is `byParts` over blocks with `firstDecided(symbolic, sampled)`.
3. **The question to settle with evidence:** can a function check, a differential and a v6 contract definition all be one `Check` without losing what the analysis manager records today (executions, their checks, the correspondence requirement)? Show it on the chains, or show where it breaks.
4. **The law tests** in `tests/framework/c0-laws.test.mjs` (lane 0A) are written as `todo` against the sketch's names (section 4.7). Remove the `todo` option from each test your prototype satisfies. You may adapt **names and import paths** in them, and nothing else; list every change in your report. A law you think is wrong: leave its test as `todo` and argue it in the report.
5. **Measure the cost:** `stepwise` against `lowerImageStepped` and `fused` against `lowerImageValidated`, on every corpus project at r0. The gate is within 5% of today's time; report medians and the method.

**Report:** the API as built, with how it differs from section 4.7 and why; which laws hold, which tests you flipped and every change you made to them; the answer to item 3; the cost table; what lanes 1A and 2A should take from your prototype and what they should not.

## Acceptance (all of these, checked on your last commit)
- **Your evidence:** the flipped law tests passing; the two chains in tests of your own; the cost table; the design note; the answer to item 3.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them: everything is additive, and images, CUDA source and revisions are byte-identical.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** new files under `src/framework/check/`, `src/framework/relation.ts`, a new file under `src/framework/strategy/` and its `index.ts` re-export lines, `src/typed/backend/chain.ts` (new) and `src/typed/backend/index.ts` (export lines), a new Tix chain module under `src/tensor/` if you need one, `tests/framework/c0-laws.test.mjs` (only as item 4 allows), and new tests. Not existing behaviour anywhere: no edits to `analysis-manager.ts`, `transformation.ts`, `differential.ts`, `steps.ts` or any other existing source file beyond the re-export lines.
- **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
- **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
- **Commits:** commit on your current branch with messages starting `IRWB-081-A:`, as you go, so that your last commit always holds working code. Do not push.
- **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
- **Outside your worktree,** use nothing.

## Final message
- the ticket and report paths;
- what you changed, file by file, in one line each;
- the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
- anything you left out or believe is wrong in the brief;
- the last commit hash.
