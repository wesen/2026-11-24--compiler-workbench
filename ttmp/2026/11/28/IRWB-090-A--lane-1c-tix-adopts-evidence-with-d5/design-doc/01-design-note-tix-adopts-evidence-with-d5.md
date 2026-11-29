---
Title: '01-design note: Tix adopts evidence, with D5'
Ticket: IRWB-090-A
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
    - Path: repo://src/tensor/contract.ts
      Note: the meaning gate; gains D5 verdicts (inconclusive element, no conclusive case)
    - Path: repo://src/tensor/cuda-contract.ts
      Note: the GPU check; a check that cannot run becomes undecided
    - Path: repo://src/tensor/index.ts
      Note: optimizeTix returns each step's evidence; runCudaUnit's undecided message
    - Path: repo://src/tensor/passes.ts
      Note: tixMeaning; its result type does not change (the gate's CheckResult carries the verdict)
    - Path: repo://tests/tensor/tolerance.test.mjs
      Note: the pinned all-NaN test moves to the new verdict
    - Path: repo://tests/tensor/passes.test.mjs
      Note: three steps deepEquals gain the evidence field
    - Path: repo://src/framework/check/evidence.ts
      Note: the framework's Evidence, Verdict, counts (IRWB-084, read-only here)
    - Path: repo://src/framework/contracts/differential.ts
      Note: the differential's Decided and inconclusive hook (read-only here)
ExternalSources: []
Summary: "Design note for lane 1C of IRWB-083: Tix's meaning gate answers with evidence (an inconclusive element is unknown, a program with no conclusive case is unknown under the running rule, D5), the GPU check that cannot run is undecided instead of a rejection, and optimizeTix returns each step's evidence beside { pass, accepted, changed }. Published revisions do not change: unknown does not publish, exactly as rejection does not today."
LastUpdated: 2026-11-28T21:05:00-05:00
WhatFor: Reviewing the D5 change before it lands; checking which behaviours are meant to change and which pinned tests move; resuming the lane.
WhenToUse: Before reviewing or merging IRWB-090-A; when a later lane (1D, 2C) asks why the gate's CheckResult carries a verdict or how the case-level inconclusiveness is computed.
---

# Design note: Tix adopts evidence, with D5

Lane 1C of IRWB-083 (guide section 8.2; design 7.2 lane 1C and decision D5). Wave 1 (IRWB-084) gave the
framework `Verdict`/`Evidence` (`src/framework/check/evidence.ts`), a `CheckResult.verdict` whose `ok` is
`verdict === 'holds'`, a differential tally that is itself an `Evidence`, and a runner that answers `undecided`
when an obligation's verdict is `unknown` (`passes/outcome.ts`). This lane makes Tix's own checks speak those
three values. No framework file changes.

## 1. Goal and the input domain

Tix has two checks that collapse "could not decide" into "no":

- the meaning gate (`src/tensor/contract.ts`): under the `running` rule an element with an infinite bound (or a
  non-finite reference the candidate does not match) is `inconclusive`, and the comparison counts it as
  agreeing, since only `differ` rejects (`compare`, about `:144`); a function whose no case has a conclusive
  element is rejected before the differential runs (`'No conclusive case'`, about `:180`);
- the GPU check (`src/tensor/cuda-contract.ts`, the `check` closure at about `:402`): everything that is not a
  manager postcondition failure is returned as one flat rejection, `'CUDA evidence unavailable: <message>'`, a
  GPU counterexample and a dead transport indistinguishable in shape.

D5 (design 7.2, recommended and adopted by this round) makes the undecided answers honest: they become
`unknown`, the application is `undecided`, and — because neither publishes — **the published revisions do not
change**. `optimizeTix` (`src/tensor/index.ts`) currently drops the evidence of its steps and keeps only
`{ pass, accepted, changed }` (and a reason when refused); it returns each step's evidence.

**Input domain, stated explicitly.** The gate is invoked on Tix modules (origin, before, candidate artifacts of
`tensor.tix`) with a relation `exact | tolerance` and a rule `fixed | running`; the GPU check on a Tix artifact, a
function name and an optional supplied CUDA unit, with a batch executor that may fail. Nothing else is in scope.
Behaviour outside it (a candidate of another IR, a rule string that is neither `fixed` nor `running`) is
unchanged from today and unspecified beyond what today's code does.

**What is out of scope.** No framework file (`check/`, `contracts/differential.ts`, `passes/`) is edited; the
runner already maps an `unknown` verdict to `undecided` and `orThrow` still throws today's `PassError`, so no
existing caller changes behaviour on the decided paths. The `fixed` rule's arithmetic is untouched. The GPU
itself is not used in this round; the undecided path is tested with a check runner that fails to run. Consumers
reading `Outcome` instead of matching `PassError` codes is lane 1D; the chain's certificate is 2A; T10/T11
declaring `within` bounds is 2C.

## 2. What changes, item by item

### 2.1 The meaning gate (`src/tensor/contract.ts`)

The gate's answer stays a `CheckResult` — `applyNativePassSync`'s gate argument (`tests/tensor/passes.test.mjs`,
`tests/framework/r3-defects.test.mjs:171`, `tests/framework/transformation-drivers.test.mjs:62`) is a function
returning `CheckResult`, and those files are not this lane's — but the result now carries the three-valued
verdict, which is the `toCheckResult` view of an `Evidence`:

- **the differential path** returns `{ ok: tally.verdict === 'holds', verdict: tally.verdict, reason:
  counterexamples[0]?.reason, evidence: tally }` — the tally is already an `Evidence` (IRWB-084), so `ok` is
  derived, not independently computed, and the reason stays the first counterexample's (a tool and
  `optimizeTix`'s step reason read it; the tally's own summary reason must not leak into the `CheckResult`);
- **'No conclusive case' (D5)** returns `{ ok: false, verdict: 'unknown', reason, evidence }` where `evidence` is
  a hand-built `Evidence`: claim `tensor.meaning.<relation>[.running]`, verdict `unknown`, strength `sampled`
  (the cases were generated and examined), method `coverage`, and `counts { unit: 'case', holds: 0, fails: 0,
  unknown: <cases> }` plus the same numbers as `agree`/`disagree`/`inconclusive` so the framework's
  `fromCheckResult` lifts them as counts. The runner then answers `undecided` and `orThrow` throws today's
  `PassError('contractRejected')` with the same reason — callers that catch see the same error, callers that
  ask (`applyOutcomeSync`) see the status;
- **'No comparable case'** stays a decided rejection `{ ok: false, reason }` (no verdict, read as `fails`). It is
  rule-independent — a function whose shapes cannot be sampled at all — and the brief reclassifies only the
  running rule's conclusive-case guard. Same for 'Function signatures differ'.

**An inconclusive element is unknown (D5, case level).** A case is the conjunction of its element verdicts, and
the conjunction is Kleene's: one `differ` makes the case a disagreement; with no `differ`, one `inconclusive`
element makes the case inconclusive instead of agreeing. The framework's differential already has a per-case
three-valued verdict (`Decided`, `contracts/differential.ts`), and the spec's `inconclusive` hook is where a
case that the comparison cannot decide is marked — the gate uses it, under the `running` rule only:

- `run('subject', …)` stashes the candidate's buffer per case (a `WeakMap<Sample, BufferValue>`; a
  `WeakMap<BufferValue, Sample>` maps each reference to its case — references are fresh objects per case);
- the hook, called with the reference, scans the pair elementwise: a `differ` anywhere returns `false`, so
  `compare` runs and reports the counterexample (a `fails` absorbs); otherwise an `inconclusive` element
  returns `true` and the case is tallied `inconclusive`; a shape or length mismatch returns `false` so
  `compare` rejects it as today.

The tally then counts those cases in `inconclusive` where today they are counted in `agree`. A shape mismatch
or a bound-less reference (the `fixed` rule computes no bounds) answers `false`, so only the `running` rule
changes. The vacuously-agreeing empty-extent cases are unchanged (they agree today and after).

**Consequence, stated honestly.** For every constructible program the case-level rule changes the *counts* of
the evidence, not the verdict: a program whose cases all contain an inconclusive element while some case has a
conclusive element cannot be built deterministically (the signed and positive streams never produce the exact
zeros or the near-overflow values an inconclusive element needs, and a structurally infinite bound makes every
element inconclusive, so the conclusive-case guard fires first). The verdict-level `unknown` of D5 is reached
through the conclusive-case guard, which runs before the differential.

### 2.2 The GPU check (`src/tensor/cuda-contract.ts`)

The `check` closure's refused answers gain a `status`:

- `{ accepted: false, …, status: 'rejected' }` — the manager decided against the unit: a `ContractError` of any
  code (a postcondition with a GPU counterexample, a correspondence the unit's manifest does not satisfy). The
  postcondition branch keeps today's dig for the first counterexample and its reason text;
- `{ accepted: false, …, status: 'undecided' }` — the check could not run: `'CUDA evidence unavailable:
  <message>'` (no GPU, a transport failure, a fault), exactly the message today, now marked as undecided
  instead of a rejection.

The accepted answer stays `{ accepted: true, relation }` with no extra fields (three `deepEqual`s in
`tests/tensor/cuda.test.mjs` and the gpu suites pin that shape). `checkLowering`'s declared return type
(`src/tensor/index.ts`) gains the status field; `runCudaUnit` still refuses to run an undecided unit (it is not
published either) but says so: `'rejected the CUDA unit'` stays for a decided rejection (pinned by
`tests/tensor/run-checked-gpu.test.mjs:37`), and an undecided check throws `'could not decide the CUDA unit'`.

### 2.3 `optimizeTix` (`src/tensor/index.ts`)

Each step gains `evidence`. An accepted step (changed or not) carries the application's evidence — the `all`
over its obligations, which the runner puts on `TransformationResult.evidence` — captured through the bridge's
`onResult` callback, which `tixAlgorithm` now passes through; a sequential plan completes records in the order
its applications finish, so a queue of results matches the succeeded records. A refused step carries the
failing check's own record (`record.error.evidence`, the gate's `CheckResult.evidence`): the differential tally
(a `fails` with counterexamples, an `unknown` from the conclusive-case guard). A fault that is not a check
outcome has no evidence and the field is absent, as today's `reason` falls back to the error's message. The
asymmetry — the accepted step's evidence is the combined `all`, the refused step's the refusing record — is
forced by the strategy bridge, which keeps the `PassError` and not the outcome; noted in the doc comment.

### 2.4 `tixMeaning` (`src/tensor/passes.ts`)

Its result type does not change: it returns the gate's `CheckResult`, which now carries the verdict, and the
runner does the classification. Only the doc comment gains a line saying the gate's answer is three-valued.

## 3. Decisions, each with the simplest alternative

1. **The gate returns a `CheckResult` with `verdict`, not an `Evidence`.** Alternative: return `Evidence` and
   let `tixMeaning` convert with `toCheckResult`. Rejected: `applyNativePassSync`'s gate argument must be a
   `CheckResult` function, and three test files outside this lane's scope call `meaningGate` that way; the
   `CheckResult` *is* the evidence's today-compatible view (`verdictOf` reads it), so nothing is lost.
2. **Case-level inconclusiveness through the differential's `inconclusive` hook.** Alternatives: (a) post-process
   the tally in the gate — duplicates `tally`'s counting and re-evaluates cases; (b) a `decide` hook —
   `runDifferential` (the synchronous path the gate uses) does not consult `decide`, only `runDifferentialAsync`
   does, and the gate must stay synchronous (`optimizeTix` runs under `executeSync`); (c) count inconclusive
   cases as agreeing forever — that is today's behaviour, which D5 removes. The hook is the framework's own
   "a case the comparison cannot decide" point, and the fails-absorbs rule is implemented inside it (a `differ`
   defers to `compare`), which the hook's call order allows (`decideCase` runs both sides before it).
3. **The conclusive-case guard stays a guard and its failure is `unknown`.** Alternative: drop the guard and
   let the differential decide — rejected: without the guard the all-NaN program's identical `Inf`/`NaN` elements
   agree vacuously and the candidate would be *published*; the guard is what makes "no coverage" not-"accept",
   and D5 only changes its answer from rejection to unknown. Its evidence is hand-built (the framework has no
   constructor for a coverage refusal); simplest alternative, `declared(claim, 'unknown', reason)`, loses the
   case counts, which `optimizeTix`'s step evidence reports.
4. **'No comparable case' stays a rejection.** The brief names only the running rule's conclusive case; the
   comparable-case guard is rule-independent and pinned by `passes.test.mjs`'s coverage test through
   `optimizeTix`'s `accepted: false`. Changing it too would be a second behaviour change nobody asked for.
5. **The GPU check classifies by the cause: `ContractError` → `rejected`, anything else → `undecided`.**
   Simplest alternative: keep today's exact two branches and relabel the unavailable branch (making a
   correspondence failure — a decided "the manifest does not cover the statements" — `undecided` too).
   Rejected: the brief's own words are "a check that *cannot run*"; the manager's decided failures are not
   that. The one pinned test on the boundary (`cuda.test.mjs`'s `/missing/`) checks the message only and passes
   either way.
6. **`optimizeTix` captures accepted-step evidence through `onResult`, as a queue.** Alternatives: re-run the
   gate per step (doubles the gate's cost and is not the application's own evidence); read the plan's records
   (they hold only the bridge's `{ pass, changed, edits, revision }` data, no obligation evidence); run the
   passes by `applyOutcomeSync` individually (abandons the strategy plan and its `tolerate` semantics, which
   the round keeps until 2D). The queue is three lines and matches the sequence's completion order.
7. **A refused step's evidence is the refusing check's record.** The bridge keeps the `PassError` (whose
   `evidence` is the gate's `CheckResult.evidence`) and not the outcome, so the combined `all` is not reachable
   for refused steps without a framework edit (the bridge is 1A's file). Documented in the step's type.

## 4. Tests

New: `tests/tensor/evidence.test.mjs` —

- the gate's verdicts on small programs: **agree** (a legal split, fixed and running: `verdict: 'holds'`,
  outcome `accepted`), **differ** (a mutant, fixed and running: `verdict: 'fails'`, outcome `rejected`,
  counterexample present), **inconclusive element** (running: the tally counts the cases with an inconclusive
  element in `inconclusive` where today they counted as `agree`; fixed: no inconclusive concept), **no
  conclusive case** (running: `verdict: 'unknown'`, application `undecided`, not published, today's driver still
  throws the same error; fixed: the same program is a decided rejection, 'No comparable case');
- `optimizeTix`'s evidence: an accepted step `holds`, an unchanged step `holds` (declared), a rejected step
  `fails` with the counterexample as detail, the all-NaN program's step `unknown`;
- the GPU check with a failing runner: `status: 'undecided'` and the 'CUDA evidence unavailable' reason; a
  counterexample runner: `status: 'rejected'`.

Changed (named here, before and after in the report): `tests/tensor/tolerance.test.mjs:132-142` — the all-NaN
assertion moves from "throws with 'No conclusive case'" to the undecided outcome; `tests/tensor/passes.test.mjs`
— the three `deepEqual`s on `optimizeTix`'s steps include the evidence. `tests/tensor/tolerance.test.mjs`'s F15
test (`:103-120`) is confirmed unchanged under `running`: its elements are conclusive (finite reference, finite
bound), so its acceptance and its decided rejection are the same under D5.

## 5. Acceptance

The lane's brief: the suites (`tests/{typed,framework,workbench,stdlib,tensor}` minus gpu, one file at a time),
`npm run check`, the baselines (`02-baselines.mjs check` prints `no differences` — the gate under the `fixed`
rule, which is what the baselines run, changes no arithmetic, and the running rule's new verdicts do not
publish), and `tools/build-site.mjs` if `src/framework`, `src/stdlib` or `src/workbench` changed (they do not).
