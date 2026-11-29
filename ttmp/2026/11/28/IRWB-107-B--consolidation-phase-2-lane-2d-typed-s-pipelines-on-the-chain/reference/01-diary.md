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
