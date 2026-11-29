# Diary — IRWB-107-B, lane 2D

## Step 1 — orientation, reading, and the design note

**Prompt Context.** "Your ticket is IRWB-107-B. This is a **domain adoption lane with the phase's largest
baseline exposure, with two cells** … Your task: lane 2D, Typed's pipelines on the chain (guide section 7)."
The task in full: replace Typed's four pipeline loops (`runPipeline` in `typed/project.ts`, `Program.pipeline`
in `typed/program.ts`, `runPasses` in `typed/sccp.ts`, the workbench's `pipeline` method in
`src/workbench/programs.ts:694-748`) with one term builder (`pipelineTerm`) and one runner (the merged chain),
add `RunContext.onStep(report)` as the one framework addition, read the meaning check's count from the step's
evidence, delete `typed/strategy.ts` and the four `lyingAboutPreservation` copies, move the loops in the
order `runPipeline`, `Program.pipeline`, `runPasses`, the workbench's — running the baselines check after
each and committing — and keep a diary; design note before code, committed first.

**What I did.** Created the ticket with docmgr (it landed under `ttmp/2026/11/29/`; the brief asks for
`ttmp/2026/11/28/`, so I moved it — docmgr's `ticket list` finds it at the new path). Read the intern guide
(sections 1–3, 9, 10, and section 7 in full), the round design's sections 4 and 13.1, the merged chain
(`src/framework/strategy/chain.ts`, all of it), the four loops, `typed/passes.ts` (`typedPass`,
`optimizationContract`, `PASSES` frozen), `prepareApplication`/`dischargeChecks` in
`framework/passes/transformation.ts`, `framework/passes/outcome.ts`, the outcome-consumers tests (typed and
workbench), `program.test.mjs`'s `check === '40/40'` pin, `ssa.test.mjs`'s `runPasses` use, the tools that
call `runPipeline` (`candela-o2.mjs` reads `start` and `steps[].result.artifact`; `audit-preservation.mjs`
reads `steps[].changed/result.artifact`; `parity.mjs` reads `artifact/steps`), IRWB-100-B's report and
IRWB-104's report. Verified the starting state: `npm run build` clean; `c0-laws` prints 384 exported names,
10 pass, 1 todo (the surface target); 42,358 lines in framework+typed+tensor; the baselines check prints
`no differences`. Wrote the design note (`design-doc/01-lane-2d-design.md`) and committed it first.

**Why.** The brief requires the design note before code, and the loop-by-loop commit order with a baselines
check after each; reading the merged chain first mattered because it differs from the guide's proposal
(the guide was written against `p2-base`, before IRWB-100-B/IRWB-104: `attemptStep` now takes
`tolerate`/`refusedBy`, `Outcome.refused` exists, `step` takes `also`, `EnsuresContext` has
`origin`/`facts`/`correspondence`/`claimed`).

**What worked.** The chain's item-10 test in `c2-chain.test.mjs` pins exactly the tolerance shape this lane
needs (`tolerate: ['rejected','undecided'], refusedBy: ['ensures']`): a tolerated meaning refusal is skipped
and a false preservation claim rejects in both modes. So the four loops' refusal behaviour is already a
tested chain capability; the lane is plumbing plus deletion.

**What didn't work.** docmgr put the ticket under `ttmp/2026/11/29/` (its `{{YYYY}}/{{MM}}/{{DD}}` template
uses today's date) where the brief says `ttmp/2026/11/28/`; fixed by `mv`.

**What I learned.**
- The only non-tolerated refusals a Typed pipeline can meet are `ineligible` (outside `tolerate`) and a
  `preserves` refusal (outside `refusedBy`), so a chain outcome without `result` maps exactly to today's
  two throws — no `lyingAboutPreservation` test is needed anywhere.
- The meaning check's obligation record is `{ phase: 'ensures', id: 'typed.optimization', check: <the
  differential's Evidence, method 'sampled', counts {holds, fails, unknown}> }`, so finding 24's dig
  replacement is `obligations.find(c => c.phase === 'ensures' && c.check.method === 'sampled')`.
- `PASSES` is frozen, so `runPipeline` (which resolves by name) cannot meet `ineligible` or a preservation
  lie; those refusals are pinned at the framework level (c2-chain items 1 and 10), and the per-loop tests
  cover what each loop can reach.
- `Program.pipeline` already handles `enabled` (skipped steps); only `check: false` forced the workbench to
  keep its own loop, so the workbench's loop collapses into `Program.pipeline` with two new options
  (`check`, `resolve`).

**What was tricky.** The workbench test forces its own loop with `enabled: {}` (truthy), so the delegation
must keep the `enabled` plumbing even when nothing is disabled. `runPasses`'s rejected-message truncation
(`slice(0, 300)`) differs from `Program.pipeline`'s (`split('\n')[0]`); I keep the delegating form and accept
the first-line truncation (documented in the design note; no test pins the old slice).

**What warrants a second pair of eyes.** The `onStep` timing boundary: prepare + discharge, publication
excluded. Today's per-application `ms` (in `applyWithOutcome`) includes publication; nothing baselines or
asserts `ms`, but if a later lane wants publication inside the step time, the callback signature is the
place to change.

**Code review instructions.** Read the design note, then the four diffs in commit order; for each, the
only behavioural surface is the loop's step records and throws, which the outcome-consumers tests pin.

## Step 2 — `RunContext.onStep` in the chain, and `runPipeline` on the chain

**What I did.** Added `onStep?: (report: StepReport, ms: number) => void` to `RunContext`
(`src/framework/strategy/chain.ts`): called in `check()`, where the one `StepReport` per step is already
built, in term order in both modes; `ms` is the step's prepare plus discharge time (`prepareMs` recorded
around `prepareApplication`, the rest around `discharge`), publication excluded. Then rewrote
`runPipeline` (`src/typed/project.ts`) as one `run(pipelineTerm(...), start ?? origin, { manager, origin,
onStep })`: `pipelineTerm(names, { contract, resolve })` is `seq` of
`attemptStep(step(pass, { also: [contract] }), { tolerate: ['rejected', 'undecided'], refusedBy: ['ensures'] })`;
`onStep` builds each `PipelineStep` from the step's outcome (result or error message), tracking the current
artifact for a rejected step's `rev`; an outcome with no result throws `o.error`.

**Why.** The chain already had every refusal behaviour the loop encoded by hand; the callback is the one
addition `Program.pipeline` needs to record its revisions in order.

**What worked.** All ten test files that call `runPipeline` passed on the first build:
passes 7/7, regex-nfa 2/2, candela 3/3, f32 5/5, project-meta 4/4, meaning-memo 6/6, analyses-by-part 3/3,
parallel 2/2, audit 1/1, outcome-consumers 3/3 — with no test edits at all. The baselines check printed
`no differences`.

**What didn't work.** Prettier flagged the new `runPipeline` (import grouping); `prettier --write` fixed it.

**What I learned.** `StepReport`'s `outcome` narrows with `'result' in report.outcome`, so the callback needs
no casting; and since the term has exactly one step per name, the next report's pass name is
`names[steps.length]` — no bookkeeping beyond the step array itself.

**What was tricky.** The rejected step's `rev` is the *current* artifact's rev (the last accepted one), not
the refused candidate's; the closure tracks `cur` exactly as the loop did.

**What warrants a second pair of eyes.** Nothing in this move beyond the `onStep` timing boundary already
noted in step 1.

**Code review instructions.** `git show 1876619` — `chain.ts` is the callback and two clock reads;
`project.ts` is the term, the callback, and the throw. Commit `f957d60` is the design note.

## Step 3 — `Program.pipeline` on the chain

**What I did.** Replaced the `applyWithOutcome`-per-pass loop in `Program.pipeline`
(`src/typed/program.ts`) with one chain run: the enabled names resolve up front (new `resolve` option;
default `resolvePass`), the contract is built exactly as `applyWithOutcome` builds it (new `check` option for
the workbench's `checkEach: false`), and `onStep` records each step and pushes each revision exactly as
`applyWithOutcome` does. Changed `applyWithOutcome`'s meaning-count dig (guide finding 24) from the contract's
execution record to the application's own `Outcome.obligations` (`gateTally`). Deleted the loop's
`lyingAboutPreservation` copy.

**Why.** The census and the image hashes the baselines record come from `Program.pipeline`; this is the move
with the largest exposure, and it went second as the brief orders.

**What worked.** The revisions, step records and `check === '40/40'` came out identical; the baselines check
printed `no differences`, and every typed test that calls `pipeline` passed unedited.

**What didn't work.** My first `gateTally` filtered `obligations.find(c => ... c.check.method === 'sampled')`
and every changed step got `check: null`. Probe `01-obligation-shape.mjs`/`02-tally-shape.mjs` showed why: the
contract's obligation carries an `Evidence` with `method: 'contract'`, whose *parts* (one per contract ensures)
carry the differential's `counts` (`typed.meaning-kept`, method `ensures:checked-sampled`, holds 80/fails 0).
`gateTally` now reads the first `ensures` obligation's `counts` or its first part's — the same numbers the
execution-record dig found, in every configuration that exists (the gate is the application's one sampled
ensures).

**What I learned.** The old dig read `execution.checks[0].evidence`, an untyped bag; the obligation record has
the same tally one `parts` hop away, so finding 24 is a one-line dig, not a redesign.

**What was tricky.** The revision `pass` is the Typed name (`fold`), not the transformation id
(`typed.fold`): the zip `passes[i++]` keeps the pre-resolved `TypedPass` for `typed.name`, exactly as
`applyWithOutcome` had the pass in hand.

**What warrants a second pair of eyes.** `gateTally` takes the first `ensures` obligation with counts; if a
later contract has two sampled ensures, today's dig would also have read only the first — preserved, but worth
knowing.

**Code review instructions.** `git show 957dc4f` — `pipeline`, `recordApplied` (then inline), `gateTally`, and
the `applyWithOutcome` dig.

## Step 4 — `runPasses` delegates; `typed/strategy.ts` deleted

**What I did.** `runPasses` (`src/typed/sccp.ts`) became one call of
`program.pipeline(list, { resolve: passNamed })`, mapping the steps back to `{ pass }` / `{ pass, rejected }`;
its host interface narrowed from "anything with `applyWithOutcome`" to `Program` (every caller passes one).
Deleted `src/typed/strategy.ts` (61 lines, no caller in `src/`; the workbench's plan form is its own, tested in
`tests/typed/strategies.test.mjs`) and its test, `tests/typed/passes.test.mjs` P2.6 (decision 2D-1).

**Why.** The brief's order (`runPipeline`, `Program.pipeline`, `runPasses`, the workbench's) with a baselines
check after each; 2D-1 is the lane's named deletion.

**What worked.** `ssa.test.mjs` 7/7 and `outcome-consumers.test.mjs` 3/3 unedited; the baselines check printed
`no differences` after each commit.

**What didn't work.** One deliberate message change: a `runPasses` rejected record now carries
`Program.pipeline`'s truncation (the error's first line) where it carried `message.slice(0, 300)`; no test pins
the old slice, and the first line carries the disagreement count. I also had to delete the stale
`dist/typed/strategy.js` by hand so the deleted module could not be imported before the rebuild.

**What I learned.** `typeClass` was still used elsewhere in `sccp.ts` — removing it with the `TypedBlocks`
import broke the first build.

**What was tricky.** Nothing beyond the import cull.

**What warrants a second pair of eyes.** Nothing.

**Code review instructions.** `git show 5a4bdf7` (runPasses), `git show d451828` (the deletion).

## Step 5 — the workbench's loop goes

**What I did.** The workbench's `pipeline` method (`src/workbench/programs.ts`) now always calls
`s.pipeline(...)` with `{ count, check: checkEach, enabled }`; its own loop (which existed for
`checkEach: false` and for switched-off steps) is deleted, with its `lyingAboutPreservation` copy. Pass names
are still validated up front by `passKey` (the workbench's `unknownPass` with did-you-mean), so the error
behaviour of both paths is unchanged.

**Why.** `Program.pipeline` gained `check` and `enabled` handling in step 3, so the workbench loop had no
remaining reason to exist.

**What worked.** Probe `03-workbench-unchecked.mjs`: the unchecked path records today's step shapes
(`kinds`, `ms`, no `check`), disabled steps sit in place, a checked run records a gate rejection; the whole
workbench suite passed, including the outcome-consumers test that forces the `enabled: {}` path.

**What didn't work.** Nothing.

**What I learned.** The workbench's mutate key (`label|keys|checkEach|keyOf(opts)`) never encoded which inner
loop ran, so replay keys are unchanged by the delegation.

**What was tricky.** Nothing.

**What warrants a second pair of eyes.** Nothing.

**Code review instructions.** `git show ef3bb22`.

## Step 6 — the lane's tests, and the numbers pulled back down

**What I did.** Wrote the lane's tests: `tests/typed/pipeline-chain.test.mjs` (one test per loop on its
reachable refusals) and `tests/framework/c2-chain.test.mjs` item 12 (`onStep` once per step, in order, in both
modes, with the certificate's own report objects and a non-negative `ms`, including on a step the run then
refuses). Updated the two outcome-consumers headers that described the loops. Then measured the numbers and
found `program.ts` had grown: the `onStep` recording duplicated `applyWithOutcome`'s. Extracted
`Program.recordApplied` (the revision push and today's step record) shared by both, and compacted the
skipped-step merge to a `map`.

**Why.** The brief makes the numbers an acceptance item and the lane "a deletion lane as much as an adoption".

**What worked.** All tests pass: the per-loop file 4/4, c2-chain 12/12; every suite in the acceptance list is
green; baselines `no differences`; `npm run check` clean; `node tools/build-site.mjs` builds.

**What didn't work.**
- The undecided-gate test idea `count: 0` throws (`Differential check needs a positive case count`); a
  one-statement `limit` makes every case inconclusive instead (`runPipeline` takes `limit`), and the gate then
  refuses undecided ("no decided case among 80") — recorded and skipped, as a rejection is.
- My first item-12 test expected a tolerated `rejected` step in fused mode too; fused tolerates only
  `ineligible` (the later steps were prepared on the refused step's output), so fused refused. The test now
  uses the refusal each mode tolerates.
- A workbench preservation-lie test is unreachable: the workbench handle cannot prime its kernel's analysis
  manager, so no fact is cached on the input and the claim is unchecked — as before the lane. Dropped, and
  noted in the test file's header.

**What I learned.** The measured count (`src/framework` + `src/typed` + `src/tensor`) was 42,374 after the
moves — 16 lines *up* from the lane base — because `Program.pipeline`'s `onStep` had duplicated the revision
recording; after `recordApplied` the lane is 42,352 (−6 on the counted measure; −33 in `src/` overall, the
workbench's −27 not being counted). The guide's −190 to −140 estimate assumed the loops were bigger than they
are (two of the four collapse into one-line delegations) and that the step records would be thinner; the
records' fidelity is what costs the lines.

**What was tricky.** The `ApplyResult` interface has no index signature, so the `built` array is `unknown[]`
and `runPasses` casts each step once.

**What warrants a second pair of eyes.** The −6 line result against the guide's −190 to −140: read the report's
numbers section before accepting the lane as done.

**Code review instructions.** `git show 75707b9` — the two test files, the headers, `recordApplied`.
