---
Title: 'Design note: two Checks in the framework'
Ticket: IRWB-116-A
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - src/framework/contracts/differential.ts
    - src/framework/check/application.ts
    - src/framework/ir/correspondence.ts
    - src/framework/contracts/analysis-manager.ts
    - src/framework/passes/transformation.ts
    - tests/framework/c5-obligations.test.mjs
ExternalSources: []
Summary: "Lane 5E-1 design note, written before any code change at p5-base (5e4df2e): differentialCheck in contracts/differential.ts over the invariant's own steps; onUnavailable 'unknown' in differentialSteps (a rejected decide promise leaves its cases undecided and memoizes nothing); coverage(req) in check/application.ts over correspondenceFailure, the manager's correspondence validation moved into ir/correspondence.ts with structural parameter types; tallyOf depth first; Ensures widened by one line; decision 5E-7 settled by a test and probe 02."
LastUpdated: 2026-11-30T17:30:00-05:00
WhatFor: "Reviewing lane 5E-1 of IRWB-113 before and after its code changes; the forms 5E-2 copies at five sites."
WhenToUse: "Before reading the 5E-1 diff; when 5E-2 replaces a paired contract with differentialCheck and coverage."
---

# Design note: two `Check`s in the framework (lane 5E-1)

Written before any code change, at `p5-base` (`5e4df2e`). Sources: the IRWB-113 phase 5 guide (sections 1-2, 7,
9, 10), the IRWB-079 design (4.3, 4.5, 13.1, 14), and the code they cite, read again here.

## 1. Supported input domain

- **`differentialCheck`**: any `DifferentialInvariant` made by `differential(spec)` in this realm (so that
  `differentialSpec` finds its spec), and a `bind` that maps the check's context to the invariant's port values.
  The context is normally the runner's `Application`; nothing in the check reads it except through `bind`.
- **`onUnavailable`**: a spec with a `decide` hook whose returned promise may reject. A `decide` that *throws
  synchronously*, returns the wrong number of verdicts, or a fault in `cases`, `run`, `compare`, `inconclusive`,
  `baselineKey`, `subjectKey` is outside the option's domain and throws as today.
- **`coverage`**: an application whose `before` and `candidate` are artifacts of IR types with (optionally)
  `entities`, and a correspondence (the application's, or the option's). The requirement vocabulary is the v6
  one: `id`, `relation`, `coverage` (`partial | nonempty | source | target | both`), and the two IR types.
- **`tallyOf`**: any `Evidence` or `undefined`.
- **`correspondenceFailure`**: what the manager's private `validateCorrespondence` accepts today.

## 2. What is built

### 2.1 `differentialCheck(invariant, bind, { claim })` (contracts/differential.ts)

```ts
export interface DifferentialCheck<A> extends Check<A> {
  readonly invariant: DifferentialInvariant<any>;
}
export function differentialCheck<P extends Ports, A = Application<any, any>>(
  invariant: DifferentialInvariant<P>,
  bind: (ctx: A) => PortValues<P>,
  options?: { readonly claim?: string },
): DifferentialCheck<A>;
```

`id` is the claim (default `invariant.id`), `version` the invariant's. `run` drives the same generator the
invariant's `check` drives, `differentialSteps(spec, bind(ctx), seed, maxCounterexamples, { onUnavailable:
'unknown' })`, with `drive` (a value when nothing asked for a promise, else a promise), so the cases, the `REUSE`
keys, the verdict memo, `IN_FLIGHT` and the `decide` hook are the invariant's by construction: there is no second
implementation. The evidence is `fromDifferential(claim, tally)`: claim, verdict, strength `sampled`, method
`sampled`, counts, witness, the reason when it did not hold, and `detail` the tally (whose own `claim` and
`invariant` stay the invariant's id, decision 5E-4).

*Simplest alternative:* evidence assembled inline in `differential.ts`, so `contracts/` does not import
`check/application.ts` (which imports `passes/define-pass.ts`). It would duplicate `fromDifferential`, which a
domain (`typed/backend/steps.ts:762`) already uses for the same job. Chosen: import `fromDifferential`. The import
graph has no runtime cycle through it (`check/application.ts` reaches `contracts/` only through type imports), but
it makes `contracts/differential.ts` depend on the `passes/` level at runtime; listed for review (section 6). The
cleaner home of `fromDifferential` is `differential.ts`; moving it is outside this lane's scope and is a "Later".

### 2.2 `onUnavailable: 'unknown'` (differentialSteps)

`differentialSteps` takes an optional fifth argument `{ onUnavailable?: 'throw' | 'unknown' }`, default `'throw'`
(today's behaviour; the invariant path and `runDifferentialAsync` do not set it). With `'unknown'`, only the wait on
the `decide` promise (or on a batch already in flight) is guarded:

- the cases it held (`todo`) are **undecided**: they are not counted as `inconclusive` (which means a side ran and
  hit a limit), they are counted in a new optional tally field `undecided` and in `counts.unknown`;
- **nothing is memoized**: no verdict of `todo` enters `reuse.verdicts`; `STATS.delegated` is not incremented;
  the in-flight entry is removed as today (`finally`);
- the tally: `status` is `disagree` if a case decided before (a replayed verdict) disagrees, else `inconclusive`;
  `verdict` is `fails` in the first case (a counterexample is a proof of failure, Kleene: `fails ∧ unknown =
  fails`), else `unknown`; for `unknown` the `reason` is the error's message.

The fields `undecided` appears only when non-zero, so every tally made today is unchanged byte for byte (the
`meaning-memo` and `parallel` tests compare tallies by `deepEqual`).

*Simplest alternative:* count the held cases as `inconclusive`. That needs no new field, but makes "the executor
could not run" indistinguishable from "both sides ran and one hit a step limit", which the workbench prints as
"N inconclusive", and it loses `total = agree + disagree + inconclusive` as a meaning. Rejected for one optional
field.

*Why not unknown even when a replayed case disagrees:* the brief says "the verdict is `unknown` with the error as
reason"; in the domain this is about (the CUDA check), a replay of a disagreeing verdict needs the same subject key
for a case already decided, so the executor ran once on it. Answering `unknown` there would drop a proof of
failure the check holds. This is a narrowing of the brief's sentence to the case it describes (no case decided
before); stated in the report.

### 2.3 `correspondenceFailure` (ir/correspondence.ts) and the manager

The body of `AnalysisManager.validateCorrespondence` (`analysis-manager.ts:1244-1329`) moves verbatim into
`ir/correspondence.ts` as

```ts
export function correspondenceFailure(
  record: CorrespondenceRecord, from: Artifact, to: Artifact,
  types: { readonly source: EntityType; readonly target: EntityType }, coverage?: Coverage,
): string | undefined;
```

with every `throw new ContractError('correspondence', m)` replaced by `return m`, in the same order. What still
throws stays a throw (a fault, not a refusal): `canonical(record)`, an IR type's `entities`, `diffGraphs`. The
manager's private method keeps its name and signature, and becomes `const m = correspondenceFailure(...); if (m)
throw new ContractError('correspondence', m)`, so its two callers (`:1119`, `:1601`) are untouched and its errors
are the same objects with the same messages.

`ir/` imports nothing from `contracts/` today. The parameter types are therefore structural, declared in
`ir/correspondence.ts`: `CorrespondenceRecord` (`id`, `relation`, `from`/`to` revision refs, the two optional entity
lists, the optional `entities` entries) and `EntityType` (`id`, `version`, optional `entities(value)`); the v6
`Correspondence` and `IRType` are assignable to them. *Simplest alternative:* import the v6 types into `ir/`,
which inverts the layering for two type names. Rejected.

### 2.4 `coverage(req)` (check/application.ts)

```ts
export interface CoverageRequirement {
  readonly id: string; readonly relation?: string; readonly coverage?: Coverage;   // default 'nonempty', as v6
  readonly from: IRType<any>; readonly to: IRType<any>;
  readonly correspondence?: (app: Application<any, any>) => EntityCorrespondence;
}
export function coverage(req: CoverageRequirement): Check<Application<any, any>>;
```

`run(app)` builds the record exactly as `contractSteps` builds it for a requirement
(`semanticCorrespondence(c, req.id, req.relation, universe)`, the universe being the two types' declared entities
when `app.cross`, as at `check/application.ts:212-226`), and calls `correspondenceFailure(record, app.before,
app.candidate, { source: req.from, target: req.to }, req.coverage ?? 'nonempty')`. Evidence: claim `req.id`,
verdict `fails` with the failure as `reason` or `holds`, strength `proved` (the check decides the claim for this
pair of artifacts exactly), method `coverage`, `detail` the record. On the same application the record is the
manager's recorded `correspondence` check evidence (tested).

The manager also compares the record's relation with the requirement's (`:1604-1605`); in `coverage` the record is
built from `req.relation`, so that comparison cannot fail and is not repeated. Defaults: `relation` as
`semanticCorrespondence`'s, `coverage` as the v6 requirement's (`nonempty`).

### 2.5 `tallyOf(evidence)` (check/application.ts)

The first `DifferentialEvidence` found, depth first: `evidence.detail` when it is a tally (`typeof agree ===
'number'`, the test both domain copies use), else `tallyOf` of each part in order. The domain copies
(`workbench/checked.ts:41-46`, `tensor/cuda-contract.ts:302-308`) are not ported (5E-2).

### 2.6 `Ensures` (passes/transformation.ts:128)

`EnsuresCheck<S, P, Out> | TransformationDefinition<any, any> | Check<Application<any, any>>`. `dischargeChecks`
already discharges a `Check` (`'run' in e`). One line; `ApplicationCheck` (`:314`) becomes equal to `Ensures` and
is left for 5B-2, who owns the file next.

## 3. Decision 5E-7 (port validation): measured

Probe `scripts/02-malformed-candidate.mjs` (at p5-base): a cross-IR toy whose `prepare` returns a value its target
IR's validator rejects.

| Path | What happens | Obligations run |
|---|---|---|
| `applyOutcome`, `applyOutcomeSync` | throws `Error: Invalid stack code` (`createIRArtifact` runs the adapter's `validate`) | 0 |
| one-step chain, stepwise | throws, the same | 0 |
| one-step chain, fused (lazy candidate) | the obligations run on the unvalidated value, then publication materializes the artifact and throws | 1 |

So a malformed candidate is never published without a contract's port validation, in any mode; in fused mode a
check may first see an unvalidated value. The five domain adapters' `validate` is their IR type's validator
(`typed/ir.ts:295`/`:572`, `backend/mach.ts`, `backend/image.ts`, `tensor/cuda-contract.ts:83`). Recommendation:
5E-7 (a), dropped. The test in `c5-obligations` pins the first three rows and the fused row's "never published".

## 4. Tests (todo first, then passing): `tests/framework/c5-obligations.test.mjs`

1. a differential check decides as its invariant on the same ports (the same tally, and the same refusal through
   the runner): a toy spec (agreeing and disagreeing), and Typed's `meaningKept` on a corpus project (an O2
   candidate and the deliberately wrong `div-to-shift`), against `optimizationContract` on the same application;
2. a coverage check refuses an empty mapping under `nonempty` and accepts it under `partial`; its record equals
   the manager's recorded correspondence for the same requirement, and its refusal reason is the manager's message;
3. an executor whose promise rejects: the check is `unknown` with the error's message, the application is
   `undecided`, nothing is memoized (a second run hands `decide` every case again; `delegated` stays 0); without the
   option (the invariant) it still rejects; a fault in `cases` or `compare` still throws;
4. `tallyOf` finds a tally at depth (detail, a part, a part of a part), and returns `undefined` when there is none;
5. 5E-7: a malformed candidate is refused before or at publication on every path (section 3).

## 5. What is not built (Later)

- Moving `fromDifferential` into `differential.ts` (removes the `contracts` → `check/application` import).
- Porting the two domain `tallyOf` copies, `byCause`, and the five paired contracts (5E-2).
- `differential()` returning a check directly (design 4.5): the invariant form stays for tools and workers.

## 6. For a second pair of eyes

- The `contracts/differential.ts` → `check/application.ts` runtime import (2.1).
- The `fails` verdict for a replayed disagreement under `onUnavailable` (2.2).
- `correspondenceFailure`'s structural types (2.3).

## 7. Addendum after the implementation (not part of the note as first committed)

- The structural types of 2.3 and `CoverageRequirement` of 2.4 are module-local (not exported): callers pass object
  literals, and the declaration emit keeps a module-local interface. The lane adds five declarations, as the guide
  estimated: `differentialCheck`, `DifferentialCheck`, `coverage`, `tallyOf`, `correspondenceFailure`.
- **Every coverage value is vacuous on runner-built records** (probe `scripts/03-empty-mapping.mjs`, output beside
  it). The runner completes a producer's correspondence over both entity lists (an unmapped entity gets a `removed`
  or `inserted` entry), so every listed entity appears in some entry: `checkCoverage`'s `empty` ("no entry names an
  entity") and its `source`/`target` ("some listed entity is in no entry") cannot hold. With the producer's empty
  list, all five values accept, in the manager and in the coverage check alike; with a supplied correspondence of
  no entries, `partial` accepts and the other four refuse with the manager's messages. This narrows guide 2.8 and
  finding 13: on the runner's path, what a requirement still checks is the exact revisions and the entity lists
  against the IR types' `entities` (an entity the type declares but the adapter does not project, or the reverse),
  and, on one IR type, that no entry deletes or inserts a surviving entity. Coverage bites only on a correspondence
  supplied through the option (a spanning check's), or one built outside the runner.
