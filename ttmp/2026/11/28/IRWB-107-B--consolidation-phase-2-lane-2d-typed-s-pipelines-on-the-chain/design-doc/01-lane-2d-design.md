---
Title: 'Lane 2D design: Typed's pipelines on the chain'
Ticket: IRWB-107-B
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/strategy/chain.ts
      Note: RunContext.onStep, the one framework addition
    - Path: repo://src/typed/project.ts
      Note: pipelineTerm and runPipeline on the chain
    - Path: repo://src/typed/program.ts
      Note: Program.pipeline on the chain, the count read from the step's obligations
    - Path: repo://src/typed/sccp.ts
      Note: runPasses delegates to Program.pipeline
    - Path: repo://src/workbench/programs.ts
      Note: the workbench pipeline method delegates to Program.pipeline
ExternalSources: []
Summary: "One term builder (pipelineTerm) and one runner (the merged chain) replace Typed's four pipeline loops (runPipeline, Program.pipeline, runPasses, the workbench's), each loop keeping its signature and step records but reading them from RunContext.onStep; typed/strategy.ts and the four lyingAboutPreservation copies are deleted; the meaning check's count is read from the step's obligations, not the contract's execution record."
LastUpdated: 2026-11-29T22:10:00-05:00
WhatFor: "Implementing and reviewing lane 2D of IRWB-099 phase 2."
WhenToUse: "Before changing the four loops, or when reviewing the diff."
---

# Lane 2D design: Typed's pipelines on the chain

Base: `717f183` (wave 1 merged: the chain on the runner's phases, IRWB-100-B + IRWB-104 port; 2E and 2C-1 in).
Guide: IRWB-099 intern guide section 7 (2D), findings 4, 5, 6, 24. The code is authoritative where the
guide's proposal differs; the merged chain already has `also`, `tolerate`/`refusedBy`, `Outcome.refused` and
`EnsuresContext` with `origin`/`facts`/`correspondence`/`claimed`.

## Input domain

The four loops as they exist at the base: `runPipeline` (project.ts, over artifacts), `Program.pipeline`
(program.ts, over the revision timeline), `runPasses` (sccp.ts, over a host's `applyWithOutcome`),
the workbench's `pipeline` method (programs.ts:694-748, its own loop when `checkEach` is false or steps are
switched off). Each runs a named list of `PASSES` (or, for `Program.pipeline`, any name
`resolvePass` knows, including `USER_PASSES`; for `runPasses`, `SSA_PIPELINES`/`passNamed`), each pass
under `optimizationContract` against the origin, and each has its own copy of the refusal test
`lyingAboutPreservation`. This lane changes nothing about which programs, pipelines or passes those callers
accept; a pass name that resolves today resolves the same way after.

## The design

**(a) `pipelineTerm`** — one term builder, in `src/typed/project.ts` (beside `runPipeline`; program.ts
already imports from project.ts, so no new import cycles):

```ts
export function pipelineTerm(
  names: readonly string[],
  o: { contract?: TransformationDefinition<any, any>; resolve: (name: string) => TypedPass },
): SeqTerm {
  return seq(
    ...names.map(n =>
      attemptStep(step(o.resolve(n), o.contract ? { also: [o.contract] } : {}), {
        tolerate: ['rejected', 'undecided'],
        refusedBy: ['ensures'],
      })),
  );
}
```

A rejected or undecided meaning check (an `ensures` refusal) is tolerated and the pass skipped, as today's
loops record-and-continue; `ineligible` is outside `tolerate`, and a refusal whose phase is `preserves` is
outside `refusedBy`, so both end the run — and since those two are the only non-tolerated refusals, a caller
that gets an outcome with no `result` throws `outcome.error`, which is today's `illegal`/`preserveViolated`
error byte for byte. The four `lyingAboutPreservation` copies go: the `refusedBy` filter does their work.

**(b) `RunContext.onStep(report, ms)`** — the one framework addition, in `src/framework/strategy/chain.ts`.
`check()` already builds one `StepReport` per step, in term order, in both modes; `onStep` is called there,
immediately after the report is recorded, with the report and the step's milliseconds (the sum of its
prepare and discharge phases; publication is not counted — nothing reads per-step `ms` against a baseline, and
today's per-application `ms` counted publication only as a store-less bookkeeping step). Each step of a run
triggers exactly one call, in order, in both modes and on both drivers, whatever the step's status. The
alternative — replaying `certificate.steps` after the run — was rejected (guide decision 2D-2): it loses
per-step timing and records revisions only after the whole pipeline ran, so a mid-pipeline throw would leave
`Program`'s timeline missing the passes that did publish.

**(c) `runPipeline`** keeps its signature and `PipelineStep` exactly (the tools `candela-o2.mjs`,
`audit-preservation.mjs`, `parity.mjs` read `artifact`, `steps[].changed/rev/rejected/result`). It builds
the contract as today, runs the chain stepwise on `options.start ?? origin` with
`{ manager, origin, onStep }`, and builds its `PipelineStep`s in `onStep` from the step's `outcome`:
`result` for accepted/unchanged (today's five fields), `error.message` for a tolerated refusal. The current
artifact's `rev` is tracked in the closure. An outcome with no `result` (ineligible or a preservation lie)
throws `outcome.error`, as today.

**(d) `Program.pipeline`** keeps its result shape and gains two options: `check` (default true; the
workbench's `checkEach: false` path needs it) and `resolve` (a name-to-pass resolver; `runPasses` needs it
for `passNamed`). It resolves the enabled names up front (so an unknown pass fails before any pass runs —
today it fails when the loop reaches it; no test pins the late failure), builds the contract exactly as
`applyWithOutcome` does, and runs the chain on `this.head` with `{ manager: this.manager, origin: this.origin,
onStep }`. `onStep` records each step exactly as `applyWithOutcome` does: a changed step pushes one revision
(`ms` from the callback, `report.edits`, `report.fns`, `correspondence`, `derivation`, `assumptions` read at
callback time) and answers today's step record with the `check` field read from the step's evidence; an
unchanged step answers today's unchanged record; a tolerated refusal answers today's rejected record with
`error.message.split('\n')[0]`. A disabled name answers `{ pass, skipped: true }` and consumes no report, so
the reports zip onto the enabled names in order. The one deliberate change inside `applyWithOutcome` itself:
the meaning check's count is read from the application's own `Outcome.obligations` (the obligation with
phase `ensures` and `check.method === 'sampled'`, its `counts`), not from the contract's execution record —
guide finding 24. `applyWithOutcome` stays for single-pass `apply`.

**(e) `runPasses`** — its loop goes. It becomes a thin call of `program.pipeline(list, { resolve: passNamed })`
(guide 7.1's sketch), mapping the pipeline's steps back to its own `{ pass }` / `{ pass, rejected }` records.
Its host interface narrows from "anything with `applyWithOutcome`" to `Program`; every caller (tests only)
passes a real `Program`. One deliberate message change: a rejected step's `rejected` field is the first line
of the error (`Program.pipeline`'s truncation) where it was `message.slice(0, 300)`; no test pins the old
truncation, and the first line carries the disagreement count the old slice was cut from.

**(f) The workbench's `pipeline` method** — its own loop goes. It keeps its validation (pipeline names,
`didYouMean`, the object form, the `mutate` key) and always calls
`s.pipeline(names-or-name, { count, check: checkEach, ...(opts.enabled ? { enabled } : {}) })`, relabelling
the result as today. The unchecked path now runs the same chain with no contract; a preservation lie still
throws (preservation claims run with or without the gate, as today). An unknown pass name in the unchecked
path now fails with `Program`'s `unknownPass` error instead of the workbench's `didYouMean` form — the
checked path already did; no test pins the difference.

**(g) Deletions.** `src/typed/strategy.ts` (61 lines, no caller in `src/`; the workbench's plan form is
`workbench.ts:657`'s own, from `typed/strategies.ts`, tested in `tests/typed/strategies.test.mjs`) and its
test, `tests/typed/passes.test.mjs:104-118` (P2.6). The four `lyingAboutPreservation` copies. `runPasses`'
loop. The workbench's loop. The execution-record dig in `applyWithOutcome`.

**Decision 2D-3 (a `Program` timeline certificate): not built.** It is not free: `Program.revisions` is
undoable and checkout-able, so a per-run certificate composed with `composeCertificate` would have to be
invalidated on `undo`/`checkout`, and nothing reads it. One line in the report's Later list instead.

## Baseline exposure and order

The largest of the phase (guide 7.3): the census is read from `p.revisions` after `Program.pipeline`, and
the image hashes and instruction counts are of the artifact the pipeline ends at. The chain calls the
analysis manager through `prepareApplication`/`discharge` — the runner's own phases with the same options
each loop passed (`manager`, `origin`, no store, no `outputId`, no params) — so the per-pass sequence of
`analyseSteps`/`preserveSteps` calls is the loop's. The moves are committed one at a time in the guide's
order — `runPipeline`, then `Program.pipeline`, then `runPasses`, then the workbench's — with the baselines
check after each, its output in the commit message. Any difference means the chain called the manager
differently; it is found and fixed, never re-recorded.

## Tests

- `tests/framework/c2-chain.test.mjs` gains one test (item 12): `onStep` is called once per step, in order,
  in both modes, with the same reports as `certificate.steps` and a non-negative `ms`.
- `tests/typed/outcome-consumers.test.mjs` keeps its three consumers' assertions (they are this lane's
  refusal pin) and its comments are updated where they describe the loops' own refusal tests.
- New per-loop refusal tests (in `tests/typed/pipeline-chain.test.mjs`): for each loop, its reachable
  refusal behaviour is unchanged through the chain — a meaning rejection recorded and skipped
  (`div-to-shift`), a meaning undecided recorded and skipped (`count: 0` decides no case), a false
  preservation claim thrown (`preserveViolated`, a planted lying pass where the loop accepts pass objects),
  `ineligible` thrown where reachable. `runPipeline` resolves only frozen `PASSES`, so its unreachable
  refusals (ineligible, a preservation lie) are pinned at the framework level by c2-chain's items 1 and 10.
- Every existing test that calls `runPipeline`, `Program.pipeline`, `runPasses` or the workbench's `pipeline`
  must pass with only call shapes changed; the `check === '40/40'` pin in `program.test.mjs` and the step
  shapes in the outcome-consumers tests are the parity oracle.

## Numbers

Framework exported names: unchanged (384 at base; `onStep` is a field of an existing interface, no new
export). Lines (framework + typed + tensor): 42,358 at base; this lane deletes `typed/strategy.ts` (61),
three loops and their refusal tests (about 110), the execution-record dig and the workbench loop, against
`pipelineTerm` (about 12) and the wrappers — a net deletion.
