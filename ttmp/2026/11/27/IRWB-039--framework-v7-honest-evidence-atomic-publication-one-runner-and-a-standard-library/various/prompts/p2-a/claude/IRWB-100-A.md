You are an implementation agent. Your git worktree is /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-op-irwb-100-a (branch p2-a-op/irwb-100-a, from tag p2-base). Run every command in it (start every command with `cd /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p2-a-op-irwb-100-a && `), and change files only there. The task follows. Your final message is the one it specifies.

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

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-099). Your step is one of them.

Your ticket is IRWB-100-A. This is a **runner refactor and framework design lane, with two cells**, in one session of up to five hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/29/IRWB-099--consolidation-phase-2-relations-and-composition-2a-relation-seq-modes-certificate-2b-typed-backend-on-seq-2c-tix-chain-2d-typed-pipelines-2e-decision/design-doc/01-phase-2-intern-guide-relations-seq-and-the-certificate-and-the-four-adoptions.md` is phase 2's intern guide: read sections 1-3, section 9 (file ownership), section 10 (findings) and your lane's section in full; its probes are in `ttmp/2026/11/29/IRWB-099--consolidation-phase-2-relations-and-composition-2a-relation-seq-modes-certificate-2b-typed-backend-on-seq-2c-tix-chain-2d-typed-pipelines-2e-decision/scripts/`; the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md` (sections 4 and 13.1). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-099 ticket (the guide and its probes; you may run the probes).

## Your task: lane 2A, the chain on the runner (guide section 4)
The chain in `src/framework/strategy/chain.ts` is a second runner: it calls the runner in owed mode and re-implements ensures, publication and a faked record, so it never runs `preserves` claims or an application's added obligations, and on a Typed pass it records `holds/declared` where the runner records `sampled` and `proved` (guide probe 02). Make it a loop over the real runner's phases, as guide section 4.2 (a)-(h) proposes. The coordinator's decisions on the guide's decision points (4.7):
- **2A-1:** the chain stays in `strategy/chain.ts`, on phases of the runner split out of `runApplication` (`passes/transformation.ts`); `runApplication` stays their composition and every existing caller is unchanged. Do not touch the plan interpreter or `strategy/builders.ts`.
- **2A-2:** the chain's outcome is the runner's `Outcome` plus `certificate`; callers read `result.artifact` (rename the call sites; no compatibility getter).
- **2A-3:** keep the name `attemptStep`; it takes `tolerate`, and its default is `['ineligible']`, so a tolerated rejection happens only when the caller asks (this keeps the mode law: probe 05's planted coalescing bug must be rejected in both modes by default).
- **2A-4:** fused mode makes an intermediate stage's artifact and completes a step's correspondence lazily, on first read; no check changes its signature.
- **2A-5, the cost gate:** with guide probe 01's pairing (copy it into your ticket and run at least 5 rounds, interleaved), fused against `lowerImageValidated` and stepwise against `lowerImageStepped`, each at or under **1.05× by geometric mean** over the 50 projects. Report every project; flag any over 1.5×. Profile chess-search's end-to-end check first (guide 4.2 (f)).

Also in scope: relations accepted as objects with the string spelling kept (4.2 (e)), `origin`, `facts`, `correspondence` and `claimed` in `EnsuresContext` (finding 18), `RunContext.pending` (finding 11), `composeCertificate` and `Certificate.chain` (4.2 (g)), and an `ensures` that answers `Evidence` keeping its premises (4.2 (h), finding 17).

**Delete (finding 23, an acceptance item):** the chain's `make`, `checkAll`, `publish` and faked record; its own `Outcome`, `Status` and `RevisionRef`; `functionCheck`, `differentialCheck` and `fromEnsures` in `check/application.ts`. Without these deletions the exported-name count rises, and the design's stop rule fails.

**Your tests first:** write the guide's nine statements (section 4.5, items 1-9) as tests in a new `tests/framework/c2-chain.test.mjs`, marked `todo` and failing for the stated reason, in a commit before the implementation; then make them pass and remove the `todo`. Item 3 uses probe 05's plant.

## Acceptance (all of these, checked on your last commit)
- **Your tests:** `tests/framework/c2-chain.test.mjs`, the nine items, passing; the tests the guide lists in 4.5 as pinning today's behaviour still pass unchanged except call shapes (`result.artifact`).
- **The cost gate** (2A-5), with the table in your report.
- **The name count** at or below 384, with the deletions above.
- **Your numbers:** exported names in `src/framework` before and after (`node --test tests/framework/c0-laws.test.mjs` prints it; 384 at `p2-base`), and lines of `src/framework` + `src/typed` + `src/tensor` before and after (42,220 at `p2-base`). Every changed test listed with what changed and why.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. The runner split changes `runApplication`, which every baselined pass application goes through: run the check after the split and again after the lazy stages.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/framework/strategy/chain.ts`, `strategy/index.ts`, `passes/transformation.ts`, `passes/define-pass.ts` (the prepare and publish helpers), `passes/outcome.ts`, `check/application.ts`, `relation.ts`; the import lines of `src/typed/backend/chain.ts` and `src/tensor/chain.ts`; tests: the new `c2-chain.test.mjs`, and call shapes in `c0-laws.test.mjs`, `tests/typed/backend-chain.test.mjs`, `tests/tensor/chain.test.mjs`. Not `strategy/builders.ts`, `strategy/interpreter.ts`, `ir/correspondence.ts`, `passes/index.ts`, `contracts/`, or other files in `src/typed` and `src/tensor`.
- **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
- **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
- **Commits:** commit on your current branch with messages starting `IRWB-100-A:`, as you go, so that your last commit always holds working code. Do not push.
- **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
- **Outside your worktree,** use nothing.

## Final message
- the ticket and report paths;
- what you changed, file by file, in one line each;
- the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
- anything you left out or believe is wrong in the brief;
- the last commit hash.
