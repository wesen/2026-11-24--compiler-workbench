You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
- **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
- **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).

Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-074). Your step is one of them.

Your ticket is <ID>. This is a **performance fix with a target**, in one session of up to four hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-074--round-6-finish-the-justification-chain-symbolic-selection-check-meaning-check-cases-once-and-split-k-and-fma-under-the-derived-error-bound/design-doc/01-intern-guide-checking-instruction-selection-the-meaning-check-s-cost-split-k-and-fma-contraction.md` explains the system and this round (round 6), including your lane; the earlier guides and reports it points to explain the rest. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started.

## Your task: J2, the meaning check's cost (BACKLOG F45 and F46)
Round 5 (IRWB-069, merged) keyed Typed's analyses by function part through the core runtime, so an edit recomputes only the edited function's analyses (8–146× less per edit). But E1 (checking one edit, IRWB-066's benchmark; IRWB-069's copy in its ticket's `scripts/`) barely moved, because the meaning check dominates: `src/framework/contracts/differential.ts` `prepare` regenerates and digests every case of the program on every check (56% of the meaning check in a profile; 18–22 s of CPU per edit on Candela).

**What already exists (guide section on J2):** verdicts are replayed per call closure since IRWB-004. What grows with the program is `prepare` regenerating and digesting every case on each *reuse*, to check the reuse key (`differential.ts`, the `REUSE.get(key)` branch, about lines 233–236). Checking that once per key may give most of the factor on its own, so **do item 1, measure E1, then do item 3 only if E1 is still far from the target**, and report which item gave what.

1. **Cases once per revision:** generate and digest a program's cases once, keyed by what they depend on (the inputs' fingerprints), and reuse them across checks; compute the digest by parts or incrementally.
2. **F46:** the gated Candela 100-case check (`IRWB_CANDELA=1 node --test tests/typed/candela.test.mjs`) throws `RangeError: Invalid string length` in `caseDigest` (it fails at the base too; IRWB-069's `scripts/21-candela-100-case-check.mjs` reproduces it). Fix the digest so it does not build one giant string.
3. **The meaning check by call closure:** with F44's `separable` analyses (`analysis-manager.ts`), make the Typed meaning check separable by call closure, so an edit re-checks only the functions whose closure contains the edited function.
4. **Measure E1 again** on the real path, before and after: the target is the factor IRWB-066's prototype showed (Candela 684 against 18,454 ms per edit).

## Acceptance (all of these, checked on your last commit)
- **Your evidence:** E1 before and after on chess and Candela; the Candela 100-case check passing; tests that an edit re-checks only its closure and that the cached cases equal regenerated ones.
- **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them.
- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
- `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.

## Repository facts
- **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
- **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
- **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
- **Scope:** `src/framework/contracts/differential.ts`, `src/framework/contracts/analysis-manager.ts`, `src/framework/core/` (only if the cache needs it), `src/typed/evaluate.ts` and `src/typed/cases-strong.ts` (case generation only), the Typed meaning-check definition, and tests. Not `src/typed/backend/`, `src/typed/rules/` or `src/tensor/`.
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
