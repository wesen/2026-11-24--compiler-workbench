---
Title: Backend term design note
Ticket: IRWB-105
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/typed/backend/chain.ts
      Note: the term's module (backendTerm, the two lowerings, StepRejected)
    - Path: repo://src/typed/backend/steps.ts
      Note: the step functions, validators and four transformations
    - Path: repo://src/framework/ir/correspondence.ts
      Note: traceBack and correspondencePairs
ExternalSources: []
Summary: "Lane 2B: lowerImageStepped and lowerImageValidated as the stepwise and fused modes of one term, backendTerm; StepRejected from the outcome and certificate; the validators answer Evidence; J1 reads facts from its context; traceBack and correspondencePairs into the framework."
LastUpdated: 2026-11-29T17:00:00-05:00
WhatFor: "Reviewing IRWB-105 before and after the code change."
WhenToUse: "When reading src/typed/backend/chain.ts or the changed backend tests."
---

# Backend term design note

Written before the code change, at `p2w2-base` (717f183). Guide: IRWB-099 design-doc 01, section 5. The chain API is
the merged one (`src/framework/strategy/chain.ts`), which this lane does not change.

## Input domain

`typed.blocks` artifacts the backend lowers (the corpus, before and after the pipelines), with any
`BackendOptionsInput`, any `ImageCheckParams`, and `StepFunctions` replaced by the test plants. Nothing else is
specified.

## The term

```ts
backendTerm({ options, check, fns, selection: 'sampled' | 'symbolic' | 'elimination', endToEnd, id })
  = seq(step(select, sel), attemptStep(step(coalesce)), step(allocate), step(encode, { outputId: id }))
    [ spanning rv32.image-agrees on (blocks, image), with the covers correspondence ]
```

Every step's relation is `exact('typed.run', 'input')` and its params `{ options }`. `selection` picks selection's
obligation: `'sampled'` (the transformation's `rv32.mach-agrees` contract), `'symbolic'` (its
`rv32.select-symbolic`), or `'elimination'` (`obligations: []`: no check of its own, so a spanning failure blames
selection). `attemptStep` keeps the default tolerance (`ineligible` only): a refused coalescing rejects the run in
both modes, which is today's behaviour of both lowerings (probe 05 of IRWB-099; c2-chain item 3).

- `lowerImageStepped(blocks, options, opts)` = `run(backendTerm({ selection: opts.selection ?? 'sampled', ... }),
  blocks, { mode: 'stepwise', manager, store })`; `validate: false` is `pending: { reason }` with no store (a
  pending run refuses a store, as today's code dropped it). Returns the image, the certificate's correspondence
  (composed on first read, as today), the steps that made a stage (`{ id, result }`, ineligible coalescing left
  out, as today), the certificate's `chain`, and now the `certificate`.
- `lowerImageValidated(blocks, options, opts)` = `run(backendTerm({ selection: opts.selection === 'symbolic' ?
  'symbolic' : 'elimination', endToEnd: opts.endToEnd !== false, ... }), blocks, { mode: 'fused', ... })`. Returns
  the image, the covers correspondence (as today: canonical-equal to `imageCorrespondence`, pinned by
  `backend-steps`), `result` (the chain's) and now the `certificate`.

## `StepRejected` from the outcome

A non-accepted outcome (no `result`): `ineligible` rethrows its error, as today. Otherwise:

- **step**: the step report whose status is `rejected` or `undecided`; when none (the spanning check refused), the
  wrapper's blame: `rv32.end-to-end` for the stepped lowering, `rv32.select` (by elimination) for the validated one,
  as today.
- **check**: `refused.id`; when the refusing obligation is a v6 contract (evidence method `contract`), the claim of
  its failing part, which is the invariant's id: `rv32.mach-agrees`, `rv32.image-agrees` (probe 01 (b)). These are
  today's names in every case the tests pin.
- **problems**: that obligation's `check.detail.problems` (the validators' and J1's records). When selection is
  blamed and there are none (sampled selection, or elimination), the first disagreeing case is located on the
  selected stage the outcome already holds (`candidate` of the refused report, or `result.artifact` of the accepted
  select report in fused mode).
- **traces**: `traceBack` over `certificate.chain.slice(0, k)`, `k` the refused step's position among the kept
  steps (the steps before it, in either mode; a spanning refusal blamed on selection: none); the covers when the
  trace finds nothing, and selection's covers added, as today's `rejected`.

So both modes name the same step and trace through the same correspondences, where today the validated lowering
traced through none.

## Smaller changes

- The validators' `ensures` in `backendSteps` return `equationsEvidence`, `encodingEvidence` and
  `symbolicSelection(check).run(ctx)`: their premises reach the record and the certificate (probe 01 (a): the
  chain's certificate has 3 premises at the base, the equation and decoding premises are missing).
- `rv32.select-symbolic` reads `ctx.facts` (`EnsuresContext.facts`, 2A); `selectedWith` and `factsFor` are deleted,
  and so is the prototype's `onApplication` adapter.
- `traceBack` and `correspondencePairs` move to `src/framework/ir/correspondence.ts` (domain-independent: an inverse
  trace through a chain, and the pairs of a correspondence), re-exported by the backend barrel. +2 framework names.
- Deleted from `steps.ts`: both hand compositions, `rejected`, `Refused`, `endToEnd`/`endToEnds` (the fifth
  application), `locateRejectedSelection`, `firstDisagreement`, the `failed` tagging.

## Decisions and their simplest alternatives

1. **Module.** The term, both lowerings and `StepRejected` live in `chain.ts` (the term's module); `steps.ts` keeps
   the steps and validators. Simplest alternative: everything in `steps.ts` (the guide's sketch). Rejected because
   `steps.ts` then mixes two layers in 1,200 lines and `chain.ts` already is the term's module; the lowerings are
   rewritten anyway, so the move costs no extra diff.
2. **Selection by elimination as `obligations: []`.** Simplest alternative: give the validated lowering selection's
   sampled check. Rejected: that changes what `lowerImageValidated` checks and costs (probe 01's pairing).
   Consequence: the select step's evidence is `declared`, so the certificate's strength is `declared` although the
   spanning check established the end-to-end claim. Reported, not designed around (Later).
3. **Locate on the outcome's candidate,** not by re-selecting (`locateRejectedSelection`). The brief says the
   location "still re-runs locateRejectedSelection"; re-selecting gives the same code (the step functions are
   deterministic, and a plant strikes the same function again), so the outcome's candidate is used and the helper
   deleted. Alternative kept in mind if a reviewer prefers today's code: three lines.
4. **The end-to-end check in the stepped lowering is the spanning check,** not a fifth application. The test that
   pinned "a fifth application" (`backend-steps.test.mjs`, endToEnd) then reads the spanning evidence from the
   certificate. Simplest alternative: synthesize a fifth `steps` entry from the chain's result; rejected as a faked
   record, which 2A removed from the chain itself.
5. **The validated lowering's correspondence** is the covers correspondence over the chain's endpoint entity lists
   (the spanning check's, shared). Alternative: the certificate's composed correspondence: the same pairs, but other
   entries, and `backend-steps` pins canonical equality.

## Tests (todo first)

In `tests/typed/backend-chain.test.mjs`: the coalescing plant rejected in both modes (`backendTerm` and both
lowerings); `StepRejected` from both lowerings names the same step and traces to the same statements, every plant;
`lowerImageValidated(..., { selection: 'symbolic' })`'s certificate lists the range-fact premises on `div-checks`,
and the equation and decoding premises.

## Later

- A spanning check that discharges a step's claim (selection by elimination) so the certificate's strength is the
  spanning check's, not `declared`: a framework concept the chain lacks.

## As built (amendment after the code change)

One departure from decision 5: the validated lowering returns `imageCorrespondence(blocks, image)`, computed when
first read, instead of sharing the spanning check's covers construction. It is the correspondence the pinned test
compares with, it needs no helper shared between the term and the wrapper, and it costs nothing unless read. The
spanning check keeps its own construction over the chain's endpoint entity lists (no projection recomputed), which
is on the measured path.
