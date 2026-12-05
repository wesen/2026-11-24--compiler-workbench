---
Title: 'Design note: part-keyed analysis queries on the core runtime'
Ticket: IRWB-069
Status: active
Topics:
    - framework
    - verification
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "F44: the analysis manager answers separable analyses through the core runtime: one query per part keyed by the part's fingerprint, one combining query, early cutoff. Supported domain, decisions with their simplest alternatives, what is left out."
LastUpdated: 2026-11-28T09:48:44.69732062-05:00
WhatFor: ""
WhenToUse: ""
---

# Design note: part-keyed analysis queries on the core runtime

The brief asked for this note before any code. I did not keep that order: I tried the design in code first
(the first attempt, parts as restricted artifacts, failed on a fact about `typed.blocks` that only running it
showed; diary step 6), and wrote the note when the second design ran and was tested (after diary step 10). It
records the design as built and the alternatives it was chosen against. The bounds, the cost work and the
measurements that followed are in the diary and the report.

## Goal

When a pass changes one function of an n-function program, the analysis manager recomputes that function's
facts and reuses the other n − 1, through the core runtime's dependency tracking. Every value, record shape and
baseline stays as it is.

## What exists (measured at the base commit, 49603e2)

- The manager keys an `AnalysisRecord` by the subject's id and revision. A new revision misses every record.
- Typed's six analyses each compute all functions in one `run`. On chess-search (50 functions), one edit costs
  the six about 575 ms of manager time (script 03, 40 edits, a loaded machine): ranges 295, reaching 133,
  liveness 111, cfg 26, dominators 5, loops 6. The three dataflow analyses also project the whole program's
  entity graph (`openIR`) on every request before solving.
- The runtime (`Compiler`) tracks, per task, the inputs it read (by fingerprint) and the tasks it required (by
  the revision of their output, a content hash), and reuses a cached output when none changed. It is
  asynchronous only; the checking path is synchronous (`analyseSync`, `applyTransformationSync`).

## Supported input domain

A **separable** analysis: no declared effects, and a synchronous analysis of one part that is a function of the
part's content and the parameters. Typed's six analyses are in it: each reads one function's records (a `call`
value is an opaque operand to all six; none reads `counters`, `frontEnd`, `program` or `rev`). An analysis outside
the domain is not declared separable and is answered as today.

## Design

```
analyse(definition, subject)                      record lookup by revision, as today
  └ miss, definition.separable:
      parts = partition.parts(subject)            [{ name, fingerprint, content }]
      runtime inputs  part:<partition>/<kind>/<artifact id>/<name> = fingerprint
      runtime query   <analysis>/<scope>          requires the part queries, combine(results)
        └ query       <analysis>/<scope>/<name>   reads its input, part(content, params)
      record for this revision from the combined value, as today
```

1. **`separable(definition, { partition, part, combine })`** (`analysis-manager.ts`). `run` stays the definition
   of the analysis; the law `run(subject) = combine(parts.map(p => [p.name, part(p.content)]))` is tested.
2. **Two generic runtime passes**, registered once per manager: `contracts.analysis.part` and
   `contracts.analysis.whole`. Their task parameters name the analysis (id, version); the pass looks it up in the
   manager's registry.
3. **Inputs are fingerprints, named by partition, IR type, artifact id and part.** One revision after another of
   one artifact changes the inputs of the edited parts only. The runtime keeps several cache entries per task
   (its "historical variants"), so going back to an earlier revision, or alternating origin and candidate, hits.
4. **Early cutoff at the combining query.** Its recorded dependencies are the part outputs' revisions. A part
   query that reran and gave an equal value has an equal revision, so the combining query is a hit and the
   manager's new record holds the earlier value object (no combine, no validation walk, cached hash).
5. **A synchronous path in the runtime**, written once with the asynchronous one: `execute` becomes a generator
   over `core/steps.ts` (`executeSteps`), driven by `driveAsync` for `require` and by `driveSync` for the new
   `requireSync`, `runSync` and `ctx.requireNow`.
6. **Typed** (`analyses.ts`): `functionsPartition` over `partsOf`, fingerprint `partHash`, content a store that
   holds the one function (built from the part's records, so a part analysis cannot read another function by
   construction). `byFunction` and `regionsByFunction` declare the six analyses.

## Decisions, each against the simplest alternative

| Decision | Simplest alternative | Why not |
|---|---|---|
| Answer through the runtime's queries | A `Map<analysis + part hash, value>` in the manager (a memo table, about 20 lines) | It would give the per-part reuse. It has no dependency records, no explanation of a miss, no early cutoff of dependents, and it is the second implementation of what the runtime does. The user's decision (F44) is to adopt the runtime. Its measured overhead is in the report. |
| Named queries with the fingerprint as a tracked input | Content-addressed task ids (`<analysis>/<part hash>`) with no input | Then no dependency ever changes: there is nothing for the runtime to track, the combining query never matches a predecessor, and early cutoff cannot happen. E1 measured the named form. |
| `part(content)` given by the analysis | The analysis's own `run` on the subject restricted to one part (first attempt) | A one-function `typed.blocks` value is not a valid program: validation type-checks calls against their callees (`call of an unknown function chessStartSearch`), and the dataflow `run` validates and projects its subject. See diary step 6. |
| A generator-based synchronous path (`executeSteps`) | A second, synchronous copy of `execute` | Two copies of 400 lines of cache validation. `core/steps.ts` exists for this ("code written once for a synchronous and an asynchronous caller"). |
| The combining step is a runtime query | The manager requires the part queries and combines them itself | Every new revision would rebuild, validate and hash the combined value. As a query it is skipped when no part's value changed, and the skip is a recorded cache hit. |
| A per-region solve exported by `dataflow()` (`solveRegion`) | Solve in `typed/analyses.ts` with `solve` and the spec | That would copy the framework's encoding of a solution into a domain. `solveArtifact` now calls `solveRegion` per region, so there is one encoding. (One file outside the brief's scope list; see the report.) |
| Bounds: `maxRuns`, cache capacity 16,384 | The runtime's defaults (all history, 2,048 entries) | One request is one run of n + 1 invocations; a pipeline on Candela would retain about 10^5 invocation records per compile. 2,048 entries do not hold two revisions of Candela's 1,998 part results. Both numbers are derived in `analysis-manager.ts`. |

## Not changed

Record keys and ids, `hasAnalysis`, `preserve` (transfer) and `invalidate` are per revision as before. An
invalidated record is recomputed from the part queries: they are functions of content and no transfer writes
them. The meaning check is not touched (out of the brief's scope; it already reuses outcomes per closure key).

## Left out, and why

- **Per-closure meaning queries** (the guide's proposal, part 3): `src/typed/evaluate.ts` and
  `contracts/differential.ts` are outside the brief's scope; the report gives the meaning check's share of E1.
- **Dependencies between part queries** (dominators requiring cfg): `ContractContext.analysis` is asynchronous,
  so no analysis on the synchronous path can request another. It needs a synchronous request on the context.
- **Asynchronous or effectful separable analyses**: no client.

## Later

- A synchronous `ctx.analysis` so that a part query can require another analysis's part query (early cutoff
  between analyses: an edit that keeps a function's CFG would skip its dominators).
- The meaning check as closure-keyed queries on the same runtime (a partition by call closure is already
  expressible: `tests/framework/separable-analysis.test.mjs`).
- A second client of `separable` outside Typed (today its other user is the framework test's toy IR).
- A bound on the runtime's inputs (they grow with the artifacts a manager has seen).
