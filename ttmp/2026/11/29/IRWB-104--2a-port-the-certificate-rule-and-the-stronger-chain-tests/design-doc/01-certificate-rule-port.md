---
Title: Certificate rule port
Ticket: IRWB-104
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Port IRWB-100-A's certificate composition rule, its nine chain tests and two small items onto the merged IRWB-100-B chain."
LastUpdated: 2026-11-29T16:25:08.936411612-05:00
WhatFor: "What changes in strategy/chain.ts and the c2 tests, and why"
WhenToUse: "Reviewing IRWB-104"
---

# Certificate rule port

## Problem

The merged chain (IRWB-100-B, "X") composes two certificates only when `a.result` is `b.origin`
(`chain.ts:163-165`). `origin` is the anchor of a `within` relation, not where a run started. A Tix run
with `{ origin: program.origin }` has `origin` fixed at the program's origin for every run, so composing the
inline run with the split-sum run fails (X returns `undefined` where `seq` gives a `within` relation). Lane
2C-2 needs exactly that composition. X also nests the composed evidence (`all('chain', a.evidence,
b.evidence)`) where `seq`'s evidence is flat over the steps.

X's nine tests in `tests/framework/c2-chain.test.mjs` are weaker than the other cell's (IRWB-100-A, "Y"),
and `RunContext.pending` silently drops a store where the runner throws.

## Design

**`Certificate.input`.** A certificate records where its run started (`input`) beside what `within` claims
are anchored at (`origin`). `runChain` sets it from the input it was given.

**`composeCertificate(a, b)`** is defined when:

1. `b.input` equals `a.result ?? a.input` (b starts where a ended; the brief's and Y's rule), and
2. if `b.relation` is a `within` relation, `b.origin` equals `a.origin` (a bound about another anchor does
   not compose into a bound about a's anchor).

The composed certificate has `origin = a.origin`, `input = a.input`, the relation composed as before
(an empty side contributes nothing), `steps` and `chain` concatenated, the correspondence composed when
first read, and evidence `all('chain', ...parts(a), ...parts(b))`, where `parts(e)` is the parts of a chain
certificate's own `all('chain', ...)` evidence (and `[e]` for anything else). Because a chain's evidence is
`all('chain', ...stepEvidence)` and `all` is associative on its parts, the flat form is exactly what `seq`
gives.

**`result`.** Y writes `b.result ?? a.result`. That reports a's result when b refused, which `seq(a, b)` does
not: a `seq` whose second step refuses has no result. I keep the law: the composed result is `b.result`
when both certificates have one, and absent otherwise. This is the one place I deviate from Y's code; it
changes nothing the law test can see on accepted runs.

**`pending` with a store throws**, as the runner does (`transformation.ts:387-391`):
`PassError('badResult', 'A pending chain publishes nothing; give it no store')`. X's silent drop goes.

**Optional items, both small, both done:** `Outcome.refused.phase` gains `'eligible'`, set (with the
transformation's id) when `eligible` refuses; the reason string and every other field are unchanged. And
`chain.ts` gets back a module header saying what the module is and how the modes differ.

## Tests

Y's nine tests replace X's, adapted to X's API (which they already fit: seven pass on X unchanged).
Additions:

- item 8 states the law with and without an explicit origin: with one on Tix's `mlp` (Y's), without one
  on two exact toy steps (X's old case, whose second run's origin is its own input), and checks that the
  composed evidence's parts equal `seq`'s part for part;
- a tenth test for `attemptStep(..., { refusedBy })`: with `tolerate: ['rejected', 'undecided']` and
  `refusedBy: ['ensures']`, a rejected and an undecided meaning check are skipped stepwise, while a false
  preservation claim still rejects with `refused.phase === 'preserves'`; without `refusedBy` the same
  preservation refusal is tolerated, so the filter is what stops it;
- an `eligible` refusal carries `refused: { phase: 'eligible', id }`.

## Out of scope

The runner's phases, the chain's mode logic, the plan interpreter, `builders.ts`, and files outside
`src/framework/strategy/`, `src/framework/passes/` and `tests/framework/`.
