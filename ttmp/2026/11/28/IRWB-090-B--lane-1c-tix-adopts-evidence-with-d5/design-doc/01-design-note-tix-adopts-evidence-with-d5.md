---
Title: 'Design note: Tix adopts evidence, with D5'
Ticket: IRWB-090-B
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
    - tensor
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: src/tensor/contract.ts
      Note: the meaning gate returns evidence; an inconclusive element is unknown; no conclusive case is unknown under running
    - Path: src/tensor/cuda-contract.ts
      Note: a check that cannot run is undecided, not a rejection
    - Path: src/tensor/index.ts
      Note: optimizeTix returns each step's evidence; a run of an undecided unit says so
    - Path: tests/tensor/tolerance.test.mjs
      Note: the all-NaN program's rejection becomes an undecided outcome
ExternalSources: []
Summary: "Lane 1C of the IRWB-083 phase 1 consolidation (guide 8.2, design 7.2 and D5): the Tix meaning gate answers with the framework's Evidence, an element with no running bound decides nothing (Kleene conjunction over a case's elements through the differential's inconclusive hook), a program with no conclusive case under the running rule is unknown, a GPU check that cannot run is undecided, and optimizeTix reports each step's evidence beside pass/accepted/changed. Measured: the corpus has no inconclusive element under running (0 of 29,820 in 780 cases), so no published revision changes."
LastUpdated: 2026-11-28T20:05:00.000000000-05:00
WhatFor: "Reviewing lane 1C before the code; then as the record of which decision each line of the diff implements."
WhenToUse: "Before reading the IRWB-090-B diff; when a later lane (1D, 2C) asks why a Tix check is undecided, or why the gate's counts are in cases and not elements."
---

# Design note: Tix adopts evidence, with D5

Lane 1C of IRWB-083 (guide section 8.2; design section 7.2 and decision D5), from wave 1's merge (`88c1a88`): 1A's
`Evidence`, `Outcome` and `toCheckResult` are in the framework, and 4A′ exported Tix's `exprSig` and put the rewrite
driver in `src/stdlib/term`. This note is written before any code changes and is committed first.

## 1. What this lane is for, and its input domain

Tix has one obligation on every pass: the *meaning gate* (`tensor/contract.ts`), a differential check that compares
the candidate with a reference on generated cases. It answers `CheckResult { ok }` today, so "an element had no
error bound" and "the candidate is refuted" are the same answer. This lane makes the gate answer with the
framework's three-valued `Evidence`, and makes the two Tix checks and the driver around them honest about what they
established:

1. the gate returns `Evidence`: an inconclusive element is `unknown`, and a program with no conclusive case under
   the `running` rule is `unknown` (design D5);
2. the GPU check (`tensor/cuda-contract.ts`) reports a check that cannot run as `undecided`, not as a rejection;
3. `optimizeTix` (`tensor/index.ts`) returns each step's evidence beside today's `{ pass, accepted, changed }`;
4. `tixMeaning` (`tensor/passes.ts`), only if its result type changes.

**Input domain.** Every Tix program the corpus holds and every program the Tix tests write; the three relations the
gate is used with (`exact`, `tolerance` under the `fixed` rule, `tolerance` under the `running` rule); the GPU check
with any runner, including one that fails to run. Nothing outside that surface is specified: the gate's behaviour on
a program whose functions differ in signature, or on a function for which the case generator finds no case, is
today's behaviour, restated in section 3.5, not a new rule.

**What must not change.** The published revisions (the baselines record `optimizeTix`'s revisions and every CUDA
source hash), every existing reason text a consumer matches, and the shape of the *accepted* GPU check result (four
GPU test files compare it with `deepEqual`).

## 2. The measurement this lane rests on

Under `running`, the gate compares whole tensors: `runtime`'s `compare` (about `:144`) rejects only on a `differ`
element, so an element with no bound counts as agreeing. Before deciding what an inconclusive element should do, I
measured how many there are. Probe `scripts/01-element-verdicts.mjs` (6 corpus programs × 5 pass sequences, the
gate's own cases and reference, `running`):

```text
programs 30, cases 780, elements 29,820, inconclusive elements 0, cases with one 0
flips to unknown under D5: none
```

So on the corpus the element rule changes no verdict at all, and the baselines cannot move because of it. It matters
for programs whose bound is infinite somewhere — the `running` rule's whole point — and there the corpus is silent,
which is why the lane needs a constructed program (section 4).

## 3. Decisions

Each decision names the simplest alternative that would serve the goal and says why it was not taken.

### 3.1 D-1: an inconclusive element makes its *case* unknown, through the differential's `inconclusive` hook

The comparison is per element and the case is the unit the differential counts. The framework's `CaseComparison`
is two-valued (`{ ok, reason }`); its three-valued path is the spec's `inconclusive(outcome)` hook, which the
differential consults before `compare` (`contracts/differential.ts`, `decideCase`).

So the candidate's evaluation returns the output *and* its element verdicts:

```ts
interface Judged extends BufferValue {
  readonly judged: { agree: number; inconclusive: number; differ: number;
                     first?: { at: number; expected: number; got: number; allowed: number };
                     undecided: boolean };   // no element differs and some element has no claim
}
```

`undecided` is Kleene conjunction over the case's elements: `fails` absorbs, `holds` only if every element holds,
`unknown` otherwise. The hook is consulted before `compare`, so `undecided` must be false whenever some element
differs or the shapes differ; then a differ is still a rejection and a shape difference is still `compare`'s.

Alternatives. (a) *Leave an inconclusive element agreeing* — today, and the thing this lane exists to change.
(b) *Any inconclusive element anywhere makes the whole check unknown* — simpler (no hook, one flag), but it
contradicts the differential's own semantics (an inconclusive case is counted and never a verdict; a check with one
decided case is decided) and it would report a tally saying `agree: 3` beside an evidence saying `unknown`.
(c) *A second, element-granular differential* — a parallel comparison path, against the brief's one path per job.

The per-element loop runs once, where the candidate is evaluated; `compare` reads the record it produced instead of
recomputing it, so one predicate (`runningVerdict`) still decides what an element is.

### 3.2 D-2: the gate's evidence *is* the differential's tally

`runDifferential` already returns a `DifferentialEvidence`, which since 1A *is* an `Evidence`: claim, verdict,
strength, case counts, witness, reason. The gate spreads it once to give the reason a caller can act on (the first
counterexample's coordinate, today's text) and returns `toCheckResult(evidence)`. Because the tally has no `detail`,
`toCheckResult` puts it in the result's `evidence` field, so every existing reader — `e.evidence.disagree`,
`e.evidence.counterexamples[0].reason` in two tests and in `optimizeTix`, `optimizeTix`'s step reason — reads what it
read before. `CheckResult.ok` stays the derived view `verdict === 'holds'`.

Alternatives. (a) *Return the tally as the `evidence` field directly and nothing else* — then the gate has no
verdict, which is the problem. (b) *Build a fresh `Evidence` with `all`/`byParts` over the functions* — a second
combination of the same cases beside the differential's own tally, and the two could disagree.

### 3.3 D-3: the counts stay in cases; element counts are Later

Design 4.3 says the running bound's `counts` are in *elements*. The differential counts cases, and the elements of a
case are not visible to it. Reporting element counts needs the differential (or its spec) to expose counts finer
than its case tally, which is `src/framework/contracts/differential.ts` — outside this lane's files. The evidence
therefore carries `counts: { unit: 'case', … }`, the tally's own, and the element verdicts are visible only through
their effect on each case's verdict. Listed under Later.

### 3.4 D-4: under `running`, "no conclusive case" is `unknown`; under `fixed`, "no comparable case" stays a rejection

The gate has two coverage pre-checks per function, before the differential runs: no case with every extent nonempty
("No comparable case"), and under `running`, no case with an element that has both a finite value and a finite bound
("No conclusive case"). The second means the check established nothing about a whole program, which D5 makes
`unknown`. The first is a property of the generated case set for any rule, and the brief changes only the running
one; it keeps today's rejection (`fails`).

The simplest alternative is to make both `unknown`, by the framework's own rule that a check with no decided case is
unknown (1A's tally). It is not taken because the brief names the running rule, and because the two are distinguishable
claims: "no case reaches this function" is a deficiency of the checking setup, "no case decides this function" is a
limit of the bound. Both leave the revision unpublished either way.

### 3.5 The verdicts the gate can answer, after this lane

| Situation | Verdict | Where it is decided |
|---|---|---|
| function signatures differ | `fails`, strength `proved`, method `signature` | gate, before any case |
| no case with every extent nonempty | `fails`, strength `sampled`, reason `No comparable case for f` | gate pre-check (unchanged) |
| `running`, no case with a finite value and a finite bound | `unknown`, strength `sampled`, reason `No conclusive case for f` | gate pre-check (**changed by D5**) |
| some case differs | `fails` (the tally's), reason = first counterexample | the differential |
| every decided case agrees | `holds`, reason = the tally's (`n/m sampled cases agree (k inconclusive)`) | the differential |
| no case decides (all inconclusive) | `unknown`, reason = the tally's | the differential (**changed by D-1**) |

`fails` keeps the strength `sampled` that 1A chose for every differential (decision 1A-4). Design 4.3 argues a
`fails` under the `running` rule is `proved`, because its bound holds for every evaluation order; that needs a
soundness field on the differential spec (`src/framework/`), which 1A-4 hands to this lane but this lane's scope
excludes. Left under Later with that reason.

### 3.6 D-5: the GPU check's result is a union whose *accepted* branch keeps today's shape

`checkCudaLowering`'s result is read by `runCudaUnit`, by `checkLowering`, by `split-lowering.ts` and by eleven test
sites; four GPU test files compare the accepted result with `deepEqual` against `{ accepted: true, relation: 'exact' }`.
So the accepted branch does not grow a field, and the non-accepted branch says which of the two things happened:

```ts
type CudaCheck =
  | { accepted: true; relation: 'exact' | 'tolerance' }
  | { accepted: false; relation: 'exact' | 'tolerance'; reason: string;
      /** `rejected`: the GPU refuted the unit; `undecided`: the check could not run (no CUDA evidence). */
      status: 'rejected' | 'undecided'; evidence?: Evidence };
```

The distinction stays where it is read today, from the error's cause: a `ContractError` with code `postcondition`
is a refutation; anything else is a check that could not run. That is a domain reading a fault the framework
records as `fails` ("a check that threw before recording itself still rejects the contract", `check/application.ts`);
formalizing it is 1D's job (it owns this file's dug-out verdicts). `runCudaUnit` keeps throwing for both, and its
message says which: a unit that could not be checked is not a unit that was rejected.

### 3.7 D-6: `optimizeTix` reports each step's evidence; `accepted` keeps meaning "published"

The steps come from a strategy plan whose pass records do not carry evidence. Both of the runner's records do:

- a published step's evidence is the application's own `TransformationResult.evidence` (the `all` over its
  obligations), taken through `passAlgorithm`'s `onResult`, the framework's channel for a host that keeps pass
  results;
- an unpublished step's evidence is the failing obligation's record, which the plan keeps in the `PassError` it
  recorded (`record.error.evidence`, the payload `toCheckResult` produced).

Both are reported as `all(stepClaim, part)` — the same shape for both, so every step's evidence names the step.

```ts
interface TixStep {
  pass: string; accepted: boolean; changed: boolean;
  reason?: string;            // unchanged: the first counterexample, or the recorded error's message
  evidence?: Evidence;        // the step's claim: `holds` published, `fails` refuted, `unknown` undecided
}
```

`accepted` keeps today's meaning ("the revision was published"), so a step whose check is `unknown` has
`accepted: false` and an evidence whose verdict is `unknown`. The rejected/undecided distinction is read from the
verdict, the framework's vocabulary. The alternative — a `status: 'accepted' | 'rejected' | 'undecided'` field —
adds a second vocabulary beside `Evidence` for the same fact, and 1D replaces both with `Outcome`'s status; the
evidence is the field that survives.

### 3.8 D-7: `tixMeaning` does not change

`meaningGate(...)` returns an `EnsuresCheck`'s check function, whose result type is `CheckResult`, which now carries
`verdict`. So item 4 of the brief resolves to no change, and `src/tensor/passes.ts` — 4A′'s file — is not touched.

## 4. The case the lane needs and the corpus does not have

Every element of every corpus case is conclusive under `running` (section 2), so the new rule needs a program whose
bound is infinite at some elements while the check is otherwise clean. A product whose intermediate leaves binary32's
finite range does it:

```tix
fn f(x:f32[8]):f32[8] { p[i] = x[i]*1e38; y[i] = p[i]*1e38; return y; }
```

The reference values are finite (1e76 in binary64), the bound is `Infinity` (`claim` in `stdlib/num/error-bound.ts`
refuses a claim the result may overflow), so those elements are inconclusive and none differs. Probe
`scripts/02-gate-verdicts.mjs` measured this program **before** the change: 15 cases, 8 agreeing elements, 37
inconclusive, 0 differing, 12 of 15 cases with an inconclusive element, and the gate's verdict `ok: true`
(`status: agree`). With a shape symbol the zero-extent cases agree vacuously and keep the check `holds`; the shape
`f32[8]` has no zero-extent case, which is why the test uses it.

## 5. Files

| File | Change |
|---|---|
| `src/tensor/contract.ts` | `Judged`, `judged()`, the `inconclusive` hook, `compare` reads the record; the gate builds `Evidence` and returns `toCheckResult`; the "no conclusive case" pre-check says `unknown` |
| `src/tensor/cuda-contract.ts` | `CudaCheck` union; the check returns `status` and the evidence on the non-accepted branch |
| `src/tensor/index.ts` | `checkLowering`'s type; `runCudaUnit`'s message for an undecided unit; `TixStep.evidence` and how it is collected |
| `tests/tensor/tolerance.test.mjs` | the all-NaN program's rejection becomes an undecided outcome (section 7) |
| `tests/tensor/evidence.test.mjs` (new) | the gate's four verdicts under both rules, the GPU `undecided` path, `optimizeTix`'s evidence, the unpublished revision |
| `tests/tensor/passes.test.mjs` | three `deepEqual`s on `optimizeTix`'s steps, which now carry `evidence` |

Not touched: `src/framework/`, `src/typed/`, `src/tensor/passes.ts`, every other tensor file. Probes:
`scripts/01-element-verdicts.mjs`, `scripts/02-gate-verdicts.mjs` with their before/after outputs.

## 6. Acceptance

- The gate's verdicts: agree, differ, an inconclusive element, no conclusive case — under `fixed` and `running`.
- The GPU check's `undecided` path, with a runner that fails (never the machine).
- `optimizeTix`'s evidence on a published and an unpublished step.
- The changed tests, named with before and after, in the report.
- Published revisions unchanged: `02-baselines.mjs check` prints `no differences`.
- Suites, `npm run check`, `node tools/build-site.mjs`.

## 7. Which tests this lane changes, and why

| Test | Before | After |
|---|---|---|
| `tolerance.test.mjs` `non-finite references…` | `assert.throws(() => checked(never, splitPass, 'tolerance', 'running'), /No conclusive case for f/)` | the outcome is `undecided` with verdict `unknown` and the same reason; the throwing driver still throws (no exporter changes) |
| `passes.test.mjs` `one genuine split candidate…` | `deepEqual(result.steps, [{pass, accepted, changed}, …])` | the same three fields projected out of each step, plus the shape of a step |
| `passes.test.mjs` `passes compose across calls…` | `deepEqual(later.steps, [{ pass: 'inline', accepted: true, changed: true }])` | as above |
| `passes.test.mjs` `a rejected optimization step…` | `deepEqual(result.steps, [{pass, accepted, changed, reason}])` | as above, with `reason` kept |

Each keeps every field it asserted; none is weakened. The new test file asserts the added `evidence` field.

## 8. Left out, and Later

- **Element counts** in the gate's evidence (design 4.3, D-3): needs the differential to report counts finer than
  its case tally — `contracts/differential.ts`, which this lane may not edit.
- **`proved` for a `fails` under `running`** (design 4.3, decision 1A-4): needs a soundness field on
  `DifferentialSpec`, same file, same reason.
- **"No comparable case" as `unknown`** (D-4): consistent with the framework's reading of a check with no decided
  case, but the brief names only the running rule.
- **`runCudaUnit` returning an `undecided` lowering status** rather than throwing: the round has no GPU, so that
  path cannot be tested here; 1D owns the consumer.
- **Tix's own `Verdict`** (`contract.ts:32`, `agree | differ | inconclusive`) stays: it is the element-level
  vocabulary `runningVerdict` answers in, and deleting it is the deletion phase's (design 4.3 "What this replaces").
- **2C** (the Tix chain on `seq`) builds on `optimizeTix`'s evidence and replaces `accepted` with the certificate.
