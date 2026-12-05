You are an implementation agent. Your git worktree is /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/k-k2-op-irwb-095 (branch k-k2-op/irwb-095). Run every command in it (start every command with `cd /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/k-k2-op-irwb-095 && `), and change files only there. The task follows. Your final message is the one it specifies.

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

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-093). Your step is one of them.

Your ticket is IRWB-095. This is a **deletion lane with a decision point**, in one session of up to four hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/29/IRWB-093--consolidation-cleanup-shrink-the-framework-now-old-pass-spelling-labs-only-surface-dead-exports-duplicate-names-without-waiting-for-phases-2-4/design-doc/01-design-shrinking-the-framework-before-phases-2-4.md` is this cleanup's design (read sections 1-3 and your lane's part of section 4), with the census in its ticket's `various/`; the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md`. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file. **Protected:** `src/framework/strategy/chain.ts`, `src/framework/relation.ts`, `src/framework/check/*` and `src/framework/passes/outcome.ts` are phase 2's inputs: do not delete from them or remove their exports.

## Your task: lane K2, the labs-only contract surface out of the framework (design section 4, K2; decision D7)
Effects (`defineEffect`, `EffectDefinition`, `MemoryResources`, `ResourcePort`), objectives (`defineObjective`, `ObjectiveDefinition`, `evaluateObjective`) and the v6 transaction path have no domain user. The transaction path is `beginTransformation`, `beginFrom` (362 lines), `verifySteps` (162) and `TransformationTransaction`, in `src/framework/contracts/analysis-manager.ts`. Their users, by `grep`:
- `beginTransformation`: `src/labs/lab.ts`, `src/labs/conformance/03-strategy-contracts.ts`, `tests/framework/contracts.test.mjs`.
- `verifyTransformation`: `src/labs/lab.ts` and five test files.
- Effects and objectives: `src/labs/` and two framework tests.

The runner discharges contracts through `verifyTransformationSteps` and the publication handle (lane 1A), not through the transaction path. Confirm this before deleting.

1. **Move the surface out of the framework:** either into `src/labs/` with its users, or by porting labs' uses to the framework's current API (the runner, `contractCheck`) and deleting it. Properties and facts stay (D7).
2. **The tidy-up:** remove the `export`, or the name itself, of every `contracts/types.ts` and `definitions.ts` name that becomes unused, confirmed by `tsc`.
3. **Decision point:** if labs' experiments depend on the transaction path in a way the runner cannot express, keep the path, move only effects and objectives, and report exactly what blocked it.

Report `analysis-manager.ts`'s line count before and after. With the transaction path gone, it becomes the input to split S2 (IRWB-079 §12), which is not this lane's.

## Acceptance (all of these, checked on your last commit)
- **Your evidence:** exported names in `src/framework` before and after (`node --test tests/framework/c0-laws.test.mjs` reports it); lines of `src/framework` before and after; for your files, the census's "nobody" count before and after (re-run the ticket's `scripts/01-census.mjs` into your own ticket); every changed test listed with what changed (names, imports and call shapes only, never what it asserts).
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/framework/contracts/analysis-manager.ts`, `definitions.ts`, `types.ts`, `effects.ts`, `index.ts`; `src/labs/*`; the tests that use the moved names (those uses only); `tests/labs/`. Not `contracts/differential.ts` or `src/framework/passes/`, `strategy/`, `core/`, `ir/`, `dataflow/`, `check/`.
- **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
- **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
- **Commits:** commit on your current branch with messages starting `IRWB-095:`, as you go, so that your last commit always holds working code. Do not push.
- **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
- **Outside your worktree,** use nothing.

## Final message
- the ticket and report paths;
- what you changed, file by file, in one line each;
- the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
- anything you left out or believe is wrong in the brief;
- the last commit hash.
