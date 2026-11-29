---
Title: Diary
Ticket: IRWB-089-B
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: Chronological design, implementation and verification evidence for IRWB-089-B.
LastUpdated: 2026-11-28T20:02:36.460693991-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Inspect the adoption boundaries

I read the intern guide, the phase design, and the wave-one reports. The rules and backend form two
implementation cells. The ordinary runner and the chain expose different contexts to the selection check.

### Prompt Context

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-083). Your step is one of them.
>
> Your ticket is IRWB-089-B. This is a **framework adoption lane with two cells**, in one session of up to four hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-083--consolidation-phase-1-evidence-in-the-framework-1a-the-library-moves-beside-it-4a-rewrite-driver-4b-scc-and-one-call-graph-4c-error-bound-4d-solver-statuses-then-adoption-1b-1c-1d/design-doc/01-intern-guide-evidence-in-the-framework-and-the-library-moves-of-phase-1.md` explains phase 1 of the consolidation round, including your lane (sections 1-3 and your lane's section); the round's design is `ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md`. Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file. **`src/stdlib/index.ts` is shared** by the library lanes: add your export lines only in your directory's block (term, graph, num), and have your new tests import your module's path directly (`dist/stdlib/<dir>/<module>.js`), not the barrel; the coordinator resolves the barrel at merge.
>
> **What wave 1 merged** (read its reports in `ttmp/2026/11/28/IRWB-084-*`, `IRWB-085-A-*`, `IRWB-086-*`, `IRWB-087-B-*`): 1A made evidence the framework's own (`src/framework/check/`, `passes/outcome.ts`: `Outcome`, `orThrow`, `applyOutcome`; `ObligationEvidence.check` for every obligation; `DifferentialEvidence extends Evidence`; `CheckResult.verdict`; `toCheckResult`, `verdictOf`; the runner's `Application` carries `facts`); 4A' added `rewriteBottomUp` in `stdlib/term/rewrite.ts` and exported Tix's `exprSig`; 4B added SCC in `stdlib/graph` and one call graph in `typed/parts.ts`; 4C moved the error bound to `stdlib/num/error-bound.ts` with a `FloatFormat`.
>
> ## Your task: lane 1B, Typed adopts evidence (guide section 8.1; design 7.2)
> Typed has its own vocabularies for verdicts and strengths. This lane replaces them with the framework's `Evidence`, so that every Typed check says what it established and how strongly. Behaviour, images and every published revision stay unchanged.
>
> 1. **The rule verifier** (`typed/rules/verify.ts`):
>    - `MethodResult`'s verdicts `'pass' | 'fail' | 'n/a'` (`:59`) become `Verdict`.
>    - Its five-valued `Strength` (`:74`) maps onto the three strengths (D2): `reduced-width+argument` is `proved` with the width argument as a **premise**. State the whole mapping in your design note.
>    - `verifyAlgebraRule` (`decide.ts`) is a hand-written `firstDecided`: make it one.
>    - **The recorded evidence tables** (`typed/rules/evidence.json`, `evidence-algebra.json`) are **not regenerated** (the verifier takes over an hour). Read old records through the mapping, and keep the fingerprint tests passing unchanged.
> 2. **The backend's validators** report `proved`: `rv32.equations` and `rv32.decodes` (`typed/backend/steps.ts`), as function obligations whose evidence says so.
> 3. **J1's sampled fallback** repeats `firstDisagreement`'s loop (`steps.ts`, about `:1016`). Replace it with `byParts(firstDecided(symbolic, sampled))` over blocks, as the spike's `symbolicSelection` does (`typed/backend/chain.ts`). If the runner's `Application.facts` reach the check, drop the `selectedWith` `WeakMap` (`steps.ts`, about `:684`). If they do not, say why.
> 4. **The tallies:** `Program.check` (`typed/program.ts`) and `mutate.ts`'s `compareOn` use the differential's evidence and its `counts` instead of their own counts.
> 5. **Report:** each vocabulary you removed (name, file, its replacement); line and export counts before and after.
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your evidence:** tests that each Typed check reports the right verdict and strength (a proof, a sampled pass, a counterexample, an inconclusive case); the strength mapping; the rule-record fingerprint tests unchanged; the design note.
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. This step must not change them.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `src/typed/rules/verify.ts`, `src/typed/rules/decide.ts`, `src/typed/program.ts`, `src/typed/mutate.ts`, `src/typed/backend/steps.ts`, `src/typed/backend/chain.ts`, and new tests. Not `src/framework/` (if the framework is missing something you need, stop and report it), `src/tensor/`, `src/workbench/` or the evidence JSON files.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-089-B:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.

The requested outcome is framework evidence in Typed while preserving compiler outputs.

### What I did

Read the intern guide sections 1–3 and 8.1, design sections 4.3 and 7.2, and wave-one reports.
Created IRWB-089-B and its three documents with docmgr. Read the six source files and their callers.

### Why

The adapter boundary determines whether the side table can be dropped, and the rule-record readers
determine whether the storage vocabulary can be removed under the six-file scope.

### What worked

The date-based ticket template created the requested path. Node reports v24.18.0.
`npm ci --offline --ignore-scripts` and `npm run build` succeeded in this worktree.

### What didn't work

`npm ci --offline` failed during esbuild's install hook with
`Error: spawnSync /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/c1w2-1b-sm-irwb-089-b/node_modules/esbuild/bin/esbuild EPERM`. Skipping install hooks sufficed for TypeScript.

### What I learned

The runner collects facts and the ordinary function adapter passes a smaller EnsuresContext to its
callback. Record loaders, the listing, and edit diagnostics depend on the old rule types.

### What was tricky

The rules' stored evidence is also presentation input. Reader edits need scope approval. The chain
can consume facts already, so it should share the selection algorithm without a second cache.

### What warrants a second pair of eyes

The boundaries of the old application and record interfaces, especially early failed validator paths.

### Code review instructions

Start with functionSteps and EnsuresContext, then inspect the two JSON loaders, the identities table,
and the listing before reviewing the design's read-time mapping.

## Step 2 — Record the design and starting surface

I wrote the evidence mapping and picked one selection check shared by the ordinary runner and the
chain. I measured the starting source surface at 88c1a88 before editing it.

### Prompt Context

See step 1. The design note must be committed before code changes.

### What I did

Wrote the design note and ran scripts/01-count-surface.mjs with the six scoped files.
Added tasks for the two cells and validation with docmgr.

### Why

Recording the method and premises preserves distinctions that disappear from the ordered strength
scale. A reproducible source count gives the report a common denominator.

### What worked

The script counted 459 framework exports and 42,506 aggregate lines in framework, Typed and Tix.
Typed had 790 exported names. Per-file results are in the final report.

### What didn't work

No failures at this step.

### What I learned

The mutation tool's early witness option needs a prefix of actual cases, and the program check still
needs to present agreeing traps and the diagnostic payload.

### What was tricky

The ordinary runner's function adapter reconstructs evidence from a CheckResult. It can report
exact method strength but does not pass through structured check parts or actual analysis facts.

### What warrants a second pair of eyes

How the stepped backend treats an inconclusive fallback while maintaining publication semantics.

### Code review instructions

Review the design alternatives and the count script against the framework diagnostic before looking
at the adoption patch.

## Step 3 — Commit the design first

The design and initial source measurement are recorded in 9cc794d before the implementation.

### Prompt Context

See step 1. The commit sequence is part of the acceptance criteria.

### What I did

Staged the ticket and committed it with the required prefix.

### Why

Reviewers can compare implementation choices against a design fixed before the edits.

### What worked

The escalated git command committed the design on the current worktree branch.

### What didn't work

`git add "$lane"` and `git commit -m 'IRWB-089-B: design Typed evidence adoption'` initially failed
with `fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/c1w2-1b-sm-irwb-089-b/index.lock': Read-only file system`.

### What I learned

This linked worktree needs escalation for index writes.

### What was tricky

The writable worktree covers source files, while the index resides in the main repository's git data.

### What warrants a second pair of eyes

The first commit should contain the ticket only.

### Code review instructions

Inspect 9cc794d to check the design and initial measurement.

## Step 4 — Compose J1 and give static validators exact evidence

I removed the duplicate J1 algorithm from the spike and put the shared check beside the original
selection validator. Static proof evidence now covers early mismatches as well as a full validation.

### Prompt Context

See step 1, obligations and J1.

### What I did

Used byParts and firstDecided, read the existing sampled selection semantics, and reused the first
differential counterexample for localization. The chain supplies Application.facts and the stepped
path supplies the facts associated with selection's output.

### Why

The two entry points check the same blocks, so the same validation and per-function sampling can
serve both. Static proof strength must apply to metadata rejection as well as equations or words.

### What worked

The existing plant tests still blame the expected instruction in both stepped and validated paths.
The proof test sees holds/proved in both obligations and fails/proved from early static mismatches.

### What didn't work

`npm run check` initially failed with
`src/typed/backend/steps.ts(730,33): error TS2558: Expected 1 type arguments, but got 3.`
I let differentialSpec infer the port types from its invariant.

### What I learned

The ordinary function adapter retains the detailed CheckResult payload and reconstructs its own
Evidence. The chain reads the full structured evidence directly.

### What was tricky

The old ordinary symbolic gate accepted a fallback when all its sampled outcomes were skipped
for limits. Passing unknown directly to the runner changes that publication behavior.

### What warrants a second pair of eyes

The ordinary function adapter and the reporting of partial coverage without overstating a sample.

### Code review instructions

Read selectionEvidence and its backendSteps and backendChain callers, then run select-symbolic
and evidence-adoption.

## Step 5 — Replace application and mutation counts

Program.check now derives each row from a differential. compareOn submits its evaluated prefix
and retains the mutation tool's distinct divergence classification.

### Prompt Context

See step 1, tally adoption.

### What I did

Kept per-function comparison options and diagnostic payloads. Used framework counts for agreement,
disagreement and inconclusive cases, and aggregated function evidence with all. compareOn records
compact comparisons so it can stop at a witness without holding per-case memory images.

### Why

The callers' reports and stopping behavior carry information beyond differential agreement. The
differential understands the shared counts, and the callers retain their additional information.

### What worked

`npm run check` passed after the two tally changes. New tests exercise a mixed program row, an
empty comparison, a failed mutation and an evaluated prefix.

### What didn't work

No tally-specific build or test failures.

### What I learned

The synchronous differential consumes a complete array. An early-stop mutation campaign must
decide its evaluated prefix before the tally.

### What was tricky

A subject timeout with a quick baseline is a mutation divergence and still an inconclusive
differential case. A baseline timeout never executes the subject in compareOn.

### What warrants a second pair of eyes

The witness order and the difference between total offered cases and the evidence's evaluated count.

### Code review instructions

Read compareOn's early break, then its use of the framework counts. Review Program.check against
tests/typed/program.test.mjs and the new tally tests.

## Step 6 — Adopt framework verdicts and strengths in the live rule checker

The existing verifier campaigns still run, but the selected method determines evidence strength
and provenance. The algebra checker tries its proof fallbacks with firstDecided.

### Prompt Context

See step 1, rules. The fingerprint assertions remain tied to the unchanged rule bytes and records.

### What I did

Mapped frozen records at the verifier boundary and exposed typed live evidence with the method
verdict, proof premises and any witness. Updated live-verifier assertions for the vocabulary
change and tested the five recorded strengths and all three method verdicts.

### Why

The long campaigns are unnecessary when decoding a recorded result, and a single algebraic
decision establishes the claim.

### What worked

The focused escalated test run passed 55 tests with the fingerprint checks intact.

### What didn't work

`npm run check` initially rejected the combined record with
`Types of property 'witness' are incompatible. Type 'unknown' is not assignable to type 'Counterexample | undefined'.`
The method helper now leaves the witness to the verifier and the algebra combination discards
the generic witness slot after the failing base case exits.

### What I learned

The conventional test invocation without escalation reported passing files and omitted their
internal test results. `--test-isolation=none` on the new file showed all six tests, and the
escalated ordinary command reported all tests from the six targeted files.

### What was tricky

The checked-in readers import both the old strongest-label type and the recorded shape.
Those consumers are outside the listed implementation files.

### What warrants a second pair of eyes

The read-time scheme covers proof, exhaustive, reduced-width, sampled and evaluator-construction
evidence, including which facts the reduced-width transfer assumes.

### Code review instructions

Start with readRuleEvidence and ruleMethodEvidence, then verifyAlgebraRule and the rule assertions
that exercise the new runtime shape.

## Step 7 — Preserve publication for the open J1 fallback

The production symbolic gate still accepts the all-limit and empty-campaign cases it used to
publish. Its evidence identifies policy-based acceptance and retains the sampled observation as
unknown. The chain's semantic check still exposes unknown directly.

### Prompt Context

See step 1. Publication and revision preservation apply alongside truthful inconclusive evidence.

### What I did

Split the existing gate policy from the evidence about block meaning. Factored the selection
differential spec so the default contract uses its original identity and checks a positive count,
while direct sampling can tally an empty campaign. Pinned the sha-chacha image revision against
the ordinary symbolic lowering with and without samples.

### Why

Returning unknown directly from the ordinary gate would refuse an output previously published.
Keeping the old result as sampled agreement would ascribe evidence to a campaign with no
observations. Declared policy acceptance exposes the reason it is allowed and the actual counts.

### What worked

The focused test saw two inconclusive cases per fallback function at limit zero. With an empty
sample, the ordinary gate reported holds/declared, exposed the unknown/sampled observation, and
published the same image revision as with two cases. The mutation divergence test reported a
classified divergence and an unknown differential observation.

### What didn't work

The earlier default runner command concealed test-level counts under the sandbox. The numbered
suite script uses ordinary isolation with escalation and prints the test totals.

### What I learned

Settings that omit all cases exercise the same preservation rule as step limits. The sampled
contract validates its generator's count, while direct workbench campaigns already accept empty
case arrays.

### What was tricky

The policy applies only in the ordinary symbolic gate. The chain's checker and default sampled
contract keep their existing treatment of unknown.

### What warrants a second pair of eyes

Whether the coordinator prefers promotion of the incomplete observation to an undecided ordinary
application in a later policy change.

### Code review instructions

Review selectionGate and the new J1 test, then run the baseline oracle and check both obligations
for the resulting revision.

## Step 8 — Commit the implementation

I committed the six scoped source files and their test changes after a clean build and six focused
adoption tests.

### Prompt Context

See step 1. The code commit is 4bf401f, “IRWB-089-B: adopt framework evidence in Typed checks”.

### What I did

Ran `npm run build` and `node --test --test-isolation=none tests/typed/evidence-adoption.test.mjs`
on the final source edits, then staged the scoped sources, four test files, and the ticket updates.

### Why

A source commit gives the wider verification an exact revision to check.

### What worked

The generated JavaScript built, the six adoption tests passed, and the escalated index write
committed the work.

### What didn't work

No failures at this step.

### What I learned

The two full source revisions tested so far agree with the baseline oracle. The detailed test
counts use the escalated Node process so the parent receives the child reports.

### What was tricky

Only the report and ticket metadata still need changes after this code revision.

### What warrants a second pair of eyes

The early-stop classification and the boundary between J1 policy evidence and the actual observation.

### Code review instructions

Review the source diff for 4bf401f, then run the adoption tests after rebuilding.

## Step 9 — Check the baseline oracle and source surface

The committed implementation produces the same oracle projection. Framework exports stay at 459
and the scoped source domains contain 42,683 lines.

### Prompt Context

See step 1, acceptance and the requested line and export census.

### What I did

Ran the read-only `02-baselines.mjs check` from the named IRWB-039 ticket against the compiled
source, ran `npm run check`, and checked formatting of the six source files and the new test.
Ran the numbered count script on the six implementation files and the three source domains.

### Why

The oracle checks corpus images, instruction and edit counts, CUDA source, and tensor revisions.
The census measures the adoption against the initial worktree state.

### What worked

The oracle printed `no differences` from its main.json. It printed the timing note
`inline on attention 0.562 -> 1.036 ms per application`. TypeScript and the scoped Prettier check
were clean. Typed grew by 177 lines and four named exports.

### What didn't work

No failures at this step.

### What I learned

The old selectedWith path has an additional boundary. prepareCross calls createIRArtifact on the
selection's plain output, and immutable canonicalizes it. The value seen by the function check can
therefore use the old factsFor recomputation path.

### What was tricky

The baseline projections certify specific corpus outcomes. The extra empty-sample J1 test checks
the off-baseline publication behavior directly.

### What warrants a second pair of eyes

The framework census counts named declarations per file and excludes wildcard re-exports. The
report uses the same convention for all three domains.

### Code review instructions

Run scripts/01-count-surface.mjs and compare the report tables. Inspect prepareCross, functionSteps,
and the selection gate together to trace fact and evidence flow.

## Step 10 — Verify the non-GPU suites and file the report

The complete suite run passed with the existing skips and one framework TODO. The report ties
the resulting evidence to the implementation commit and identifies the archive-scope follow-up.

### Prompt Context

See step 1, acceptance and report.

### What I did

Ran `bash ttmp/2026/11/28/IRWB-089-B--typed-adopts-framework-evidence/scripts/02-non-gpu-suites.sh`
with normal Node process isolation. Validated report metadata and staged only ticket files for
the final report commit.

### Why

The five suite totals cover both Typed behavior and compatibility with the rest of the workbench.
The final ticket records the separate constraints on ordinary runner facts and archive consumer scope.

### What worked

Typed reported 256 passes, framework 239, workbench 31, standard library 93 and Tix 95.
Every suite reported zero failures.

### What didn't work

The framework's pre-existing TODO in `tests/framework/c0-laws.test.mjs:249` printed
`AssertionError [ERR_ASSERTION]: The expression evaluated to a falsy value:`
for `assert.ok(exportedNames() <= 269)`. Node counts it as a TODO, which is the end-of-phase-five
target. The framework count is 459 on both ends of this lane.

### What I learned

The acceptance suites confirm live evidence and leave the archive fingerprint checks and the
baseline projections intact.

### What was tricky

The sequential isolated suite reports only the totals, so the long Typed suite appeared quiet
even while its observed child process advanced through the files.

### What warrants a second pair of eyes

The report's archive follow-up still requires the loader and display files to be within scope.

### Code review instructions

Use the report's acceptance table and the source measurements. Compare the report commit with
4bf401f to confirm the tested inputs are the same.
