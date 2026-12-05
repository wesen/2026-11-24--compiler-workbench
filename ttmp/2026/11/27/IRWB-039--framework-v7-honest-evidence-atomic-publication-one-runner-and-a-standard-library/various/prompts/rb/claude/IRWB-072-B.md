You are an implementation agent. Your git worktree is /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/r5-rb-fa-irwb-072-b (branch r5-rb-fa/irwb-072-b). Run every command in it (start every command with `cd /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/r5-rb-fa-irwb-072-b && `), and change files only there. The task follows. Your final message is the one it specifies.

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

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-059). Your step is one of them.

Your ticket is IRWB-072-B. This is a **research lane**, in one session of up to five hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-068--after-v7-adopt-the-runtime-for-incremental-checking-f44-checked-lowering-by-default-f43-and-research-round-5-checked-backend-steps-an-e-graph-tolerance-calibration/design-doc/01-intern-guide-incremental-checking-checked-lowering-a-checked-backend-equality-saturation-and-tolerance-calibration.md` explains the system and this round (after v7: F44, F43 and research round 5), including your lane; the earlier guides and the v7 report it points to explain the rest. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket.

This is a research lane with two cells (Opus and Fable) working independently on the same brief; the coordinator compares them. Keep **existing pipelines, options and baselines unchanged**: new behaviour goes into a new pipeline or option. Your report states the question, the design, the measurements (with the commands that produced them), what held and what did not, and what you would do next.

## Your task: R-B, an e-graph over value trees with verified rules (BACKLOG A1)
Typed's rewrite rules (`src/typed/rules/`: `simplify`, `fold`, `identities`; their evidence in `verify.ts`; matching through `src/stdlib/term` since IRWB-060) are applied greedily, one rule at a time, so the result depends on the order and a locally worse step that enables a better one is never taken.

**The question:** does equality saturation (an e-graph with congruence closure; egg, Willsey et al.; Tate et al.) over Typed's value trees, with the verified rules, and extraction by an RV32 cost model, beat today's simplify and fold on executed instructions? And what share of the value edits can carry proofs?
- The e-graph and saturation: in the library (`src/stdlib/term/` or a new `src/stdlib/egraph/`) only if it gets a second client (Tix's expression signature `exprSig` could be one), per the library's admission rule; otherwise in `src/typed/egraph.ts`, written domain-independently so it can move later. Effectful or trapping values (`hasEffect`, `isPure` in `src/typed/analyses.ts`) are opaque leaves: an e-graph assumes referential transparency.
- A Typed pass that builds an e-graph per value tree, saturates with the verified rule tables (with a budget), and extracts by a cost model of the RV32 lowering; its edits and derivations recorded as usual (each extracted rewrite cites its rules).
- **A new pipeline** (for example `O2+egraph`, and one on `speed`): existing pipelines unchanged.
- **Proofs without downloaded code:** no z3 or other downloaded solver. The 70 rules' recorded evidence is 16 proof, 6 exhaustive, 8 reduced-width plus argument and 40 by construction (none only sampled; BACKLOG A1 is out of date). Use it, or write a small decision procedure where a new rule needs one; report the share of value edits backed by each kind of evidence.

**Measure:** executed instructions (seed 7/10 and held-out 1103/20, as the corpus measurements do) against O2 and `speed`; compile time; the share of value edits by evidence kind. **Decision point:** if extraction does not beat simplify and fold, report why (which rules, which shapes).

## Acceptance (all of these, checked on your last commit)
- **Your evidence:** the instruction table against O2 and `speed`; compile time; the evidence-kind table; the meaning checks pass on every corpus project under the new pipeline.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them: the new pipeline is not among r0, O2 and `speed`.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/stdlib/term/` or a new `src/stdlib/egraph/`, `src/stdlib/index.ts`, a new `src/typed/egraph.ts` (or similar), additions only to the pass registry and the pipeline table (`src/typed/passes.ts`, `src/typed/strategy.ts` or wherever `PIPELINES` lives), `src/typed/rules/` (additions for proofs), and tests. Not `src/typed/backend/`, `src/typed/analyses.ts`, `program.ts`, `project.ts`, `src/framework/` or `src/tensor/`.
- **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
- **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
- **Commits:** commit on your current branch with messages starting `IRWB-072-B:`, as you go, so that your last commit always holds working code. Do not push.
- **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
- **Outside your worktree,** use nothing.

## Final message
- the ticket and report paths;
- what you changed, file by file, in one line each;
- the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
- anything you left out or believe is wrong in the brief;
- the last commit hash.
