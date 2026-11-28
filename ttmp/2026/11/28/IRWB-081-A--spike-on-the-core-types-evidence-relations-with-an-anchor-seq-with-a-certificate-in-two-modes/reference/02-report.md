---
Title: 'Report: IRWB-081-A, the spike on the core types (Opus cell)'
Ticket: IRWB-081-A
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
Summary: "Evidence, relations with an anchor and seq in two modes, prototyped additively and run on the Tix chain (lowering owed) and Typed's four backend steps; nine law tests flipped; a function check, a differential and a v6 contract are one Check without losing the manager's records; stepwise passes the cost gate, fused does not (stage artifacts), with the cause measured."
LastUpdated: 2026-11-28T00:00:00-05:00
WhatFor: "Comparing the three 0C cells, and starting lanes 1A and 2A."
WhenToUse: "When choosing the spike's winner, or writing the briefs of 1A and 2A."
---

# Report: IRWB-081-A, the spike on the core types

## 1. Result in five lines

- The prototype is additive: four framework files (`check/evidence.ts`, `check/application.ts`, `relation.ts`,
  `strategy/chain.ts`), two domain files (`typed/backend/chain.ts`, `tensor/chain.ts`), export lines only elsewhere.
  The baselines check prints `no differences`.
- All nine `todo` law tests of lane 0A pass and are flipped; the changes to them are names and import paths only
  (section 3).
- Question 3: **yes, with one addition to the check's context** — a publication handle that holds a v6 contract's
  prepared execution until the one publication point. The manager then records exactly what it records today, in
  both modes; a differential run directly as a `Check` is recorded nowhere in the manager (section 4).
- Cost: **stepwise passes** the 5% gate (no slower than `lowerImageStepped` by any measure); **fused fails** it
  against `lowerImageValidated` with the same checks (CPU time: sum 1.42, geometric mean 1.25), because fused makes
  every stage an artifact with a completed correspondence and `lowerImageValidated` keeps stages as plain values.
- What 1A and 2A should take and not take is section 6.

## 2. The API as built, and how it differs from section 4.7

```ts
// src/framework/check/evidence.ts
type Verdict = 'holds' | 'fails' | 'unknown';
type Strength = 'proved' | 'sampled' | 'declared';
interface Evidence { claim; verdict; strength; method; premises; counts?; witness?; parts?; reason?; detail? }
interface Check<Ctx> { id; version; run(ctx: Ctx): Evidence | Promise<Evidence> }
function all(claim: string, ...parts: Evidence[]): Evidence;
function firstDecided<Ctx>(id: string, ...checks: Check<Ctx>[]): Check<Ctx>;
function byParts<Ctx, P>(id: string, parts: (ctx: Ctx) => readonly P[], check: Check<readonly [Ctx, P]>, unit: string): Check<Ctx>;
function declared(claim: string, verdict: Verdict, reason?: string): Evidence;
function strengthOfMethod(method: string | undefined): Strength;      // today's method / Assurance strings → Strength

// src/framework/check/application.ts
interface Application<In, Out> { step; before; candidate; origin; relation; spelling; correspondence; params;
                                 inputs; facts; manager?; cross; ports(); publication; chain? }
class Publication { hold(prepared); commit(); rollback(reason) }
function functionCheck(e: EnsuresCheck, strength?): Check<Application>;
function differentialCheck(spec | invariant, ports: (app) => PortValues): Check<Application>;
function contractCheck(def: TransformationDefinition, { bind?, correspondence? }): Check<Application>;
function fromEnsures(t, e): Check<Application>;                       // picks one of the two above
function fromCheckResult(claim, r: CheckResult, strength?): Evidence;
function fromDifferential(claim, e: DifferentialEvidence): Evidence;

// src/framework/relation.ts
type Relation = { kind: 'exact'; observe; anchor: 'input' | 'origin' } | { kind: 'within'; observe; anchor: 'origin'; bound };
const exact: (observe, anchor = 'input') => Relation;   const within: (observe, bound) => Relation;
function composeRelation(soFar: Relation, step: Relation): Relation | undefined;
function relationOf(spelling: 'exact' | 'tolerance', observe, bound?): Relation;

// src/framework/strategy/chain.ts (re-exported from strategy/index.ts)
function step(t: Transformation | CrossTransformation, { relation?, observe?, obligations?, params?, external?, outputId? }): StepTerm;
function seq(...terms: (Term | Transformation)[]): SeqTerm;
function attemptStep(t: StepTerm | Transformation): AttemptTerm;
function spanning(term: SeqTerm, ...checks: Check<Application>[]): SeqTerm;
function run(term, input, { origin?, manager?, store?, mode?: 'stepwise' | 'fused', owed?, params?, inputs? }): Promise<Outcome>;
function runSync(term, input, context): Outcome;
type Outcome = { status: 'accepted' | 'unchanged'; artifact; evidence; certificate }
             | { status: 'ineligible'; reason; evidence; certificate }
             | { status: 'rejected'; evidence; certificate }
             | { status: 'undecided'; evidence; candidate?; certificate };
interface Certificate { origin; result?; relation: Relation | undefined; evidence; correspondence (composed on read); steps: { id; status; evidence }[] }

// domains
backendChain({ options?, check?, fns?, selection?: 'sampled' | 'symbolic', endToEnd? }): SeqTerm   // typed/backend
symbolicSelection(check?): Check<Application>        // J1: byParts('rv32.select', blocks, firstDecided(symbolic, sampled), 'block')
inlineStep, splitStep, lowerStep, TIX_OBSERVATION    // tensor/chain.ts
```

Differences from section 4.7, each with its reason:

| 4.7 | Built | Why |
|---|---|---|
| `attempt` | `attemptStep` | `strategy/builders.ts` already exports `attempt` (a plan node). Re-exporting a second `attempt` from `strategy/index.ts` is an ambiguity; renaming the old one is not additive. Lane 2A, which replaces the plan builders, can take the name back. |
| `Check.run(ctx)` | same, and the application context has `publication` | The v6 contract's record must be committed at publication, not when the check answers (decision 1 of the design note; section 4). |
| `Application { before, candidate, origin, relation, correspondence, params }` | adds `facts`, `inputs`, `spelling`, `manager`, `cross`, `ports`, `publication`, `chain` | `facts`: round 6's finding "checks need declared inputs" (J1's `WeakMap` is gone in the chain). `inputs` and `spelling`: today's `EnsuresCheck`s read them; they go when the checks are rewritten (1B, 1C). `ports` and `cross`: a v6 contract is bound by its step's own `bind`. `chain`: a spanning check may build a cheaper equal correspondence from the steps' entity lists (section 5). |
| `Evidence` | adds `detail` | The producing check's own record (a differential tally, a validator's `problems`), so nothing a consumer reads today is dropped. |
| `all` strength "min of the strengths of the parts that decided the verdict" | min for `holds` and `unknown`; **max of the failing parts for `fails`** | One proved counterexample refutes a conjunction whatever the other failing parts say. Both readings satisfy every 0A law (unit, associativity, commutativity, idempotence); the tests do not distinguish them. |
| `firstDecided` none decided: "unknown" | unknown, with the last check's strength, the union of premises and every reason | The reasons are what a report prints for an undecided block. |
| `byParts` | as sketched; the parts function is given the context | J1's parts are the block outcomes of one `validateSelection` of the selected code. |
| `differential(spec): Check` | `differentialCheck(spec, ports)` beside today's `differential` | Additive. A check with no decided case is `unknown`, where today's `CheckResult` says `ok: false`. |
| `run(..., { owed })` owes "the obligation" | owes the obligations of steps declared `external` (e.g. `'gpu'`) | `owed` on every step would owe Tix's two meaning gates too; the law test wants them checked. |
| `orElse`, `repeat`, `choose`, `bind`, `decision`, `minStrength` | not built | Not needed by the two chains (Later). |
| `run(transformation)` | accepted: a bare transformation is lifted by `step(t)` with `relationOf(t.relation, outputIR)` | Convenience; a chain whose relation must compose declares its steps (the observation is the domain's). |
| a `seq` "carries" the chain's claim | `spanning(seq, check)` adds checks on the chain's input and result | Typed's `rv32.image-agrees` spans four steps whose observations are checked by different executors; it is a chain-level obligation, not a step. |

## 3. Laws, and the tests flipped

All nine `todo` tests in `tests/framework/c0-laws.test.mjs` pass and were flipped. The tenth `todo` (the surface
target of phase 5) is not the spike's and stays. Every change to the file:

1. Removed the line `{ todo: TODO },` (or the inline `{ todo: TODO }, ` argument) from the nine tests; the `TODO`
   constant is left in place.
2. In "a Tix chain with the lowering owed ...": `const { run, seq, attempt } = await strategy();` became
   `const { run, seq, attemptStep } = await strategy();` (name).
3. Same test: the two imports of `inlinePass, splitPass` from `dist/tensor/passes.js` and `cudaLowering` from
   `dist/tensor/cuda-contract.js` became one import of `inlineStep, splitStep, lowerStep` from
   `dist/tensor/chain.js` (import path and names).
4. Same test: `seq(attempt(inlinePass), attempt(splitPass), cudaLowering)` became
   `seq(attemptStep(inlineStep), attemptStep(splitStep), lowerStep)` (the names of 2 and 3).

Nothing else changed (`git diff e2741f5 -- tests/framework/c0-laws.test.mjs`: 6 insertions, 13 deletions).

| Law | Holds | Test |
|---|---|---|
| `all` is Kleene conjunction, unit holds/proved, fails absorbs, premises union | yes | flipped |
| `all` takes the weakest strength of parts that decided (holds) | yes | flipped |
| `all` associative, commutative, idempotent | yes | flipped |
| `firstDecided` stops at the first decision, in order | yes | flipped |
| `byParts` counts the decided share | yes | flipped |
| `composeRelation` five rows, undefined across observations | yes | flipped |
| `composeRelation` associative where defined | yes | flipped |
| Tix certificate: origin, `within` at the origin, owed unknown | yes | flipped |
| Typed: one term, same artifact, pairs and evidence in both modes | yes | flipped |
| stepwise and fused agree | **only where every step that runs is accepted** | `tests/tensor/chain.test.mjs` shows the boundary: an attempted step whose check fails is skipped stepwise and rejects the fused run, because fused made the later steps on its output. Section 4.6's law should state this domain. |

No law was found wrong. One is under-stated: 4.6's "both give the same output artifact" holds for accepted chains;
the law test only exercises that case, which is right.

## 4. Question 3: one `Check` for a function check, a differential and a v6 contract

**Answer: yes on both chains, provided the check's context carries a publication handle; and the manager keeps
recording a differential only when it is wrapped in a contract.**

What the chains show (`tests/typed/backend-chain.test.mjs`, "question 3"):

- Every obligation of the four backend steps runs as a `Check<Application>`: `rv32.select`'s v6 contract
  (`contractCheck`), `rv32.equations` and `rv32.decodes` (`functionCheck`), and, with `endToEnd`, the lowering's v6
  contract `typed.lower-rv32` as a spanning check. Tix's two meaning gates are `functionCheck`s over a differential.
- **The manager's records are identical to `lowerImageStepped`'s, in both modes, with and without the end-to-end
  check**: for every execution the contract id and version, the status (`accepted`), every recorded check (phase,
  definition, verdict, assurance), and every correspondence requirement (id, relation, number of entity pairs). The
  correspondence requirement is checked against the step's own correspondence (select: program → mach), with the
  runner's restriction to the ports' declared entities.
- **Fused records what `lowerImageValidated` could not**: `rv32.select`'s contract on the selected stage beside
  `typed.lower-rv32`. Today's runner allows one contract per application and binds it to the application's own
  ports and correspondence, so `lowerImageValidated` drops selection's check and finds selection "by elimination".
  In fused mode every planted bug is now rejected by the step that made it, selection by its own check.
- **Rejections keep the record and leave nothing prepared**: on every plant, in both modes, no execution is left
  `prepared`; in fused mode none is `accepted` (nothing was published); stepwise keeps selection's `accepted` record
  when the rejected step is a later one, as today.

What it takes (the parts that do not fit `run(ctx): Evidence` alone):

1. **A publication handle.** `contractCheck` verifies with `deferCommit` and gives the prepared execution to
   `ctx.publication.hold(...)`; the runner commits all held records inside the store's atomic publication
   (`publishAccepted`'s `acceptance`), or rolls them back. Putting a commit handle into `Evidence` would not work:
   `all` copies evidence.
2. **The step's own ports and correspondence in the context** (`Application.ports`, `.correspondence`, `.cross`).
3. **The rejected execution.** On a contract failure the manager throws `ContractError` without the execution; the
   prototype passes an `invocationId` and finds the execution in `manager.snapshot()`. Lane 1A should make
   `verifyTransformationSteps` return the rejected execution (or a verdict) instead.
4. **Strength from `Assurance`.** The manager's `CheckEvidence` has `assurance`, mapped by `strengthOfMethod`. The
   mapping is exact for `proof`, `checked-exact`, `checked-sampled` and `declared`; bare `checked` maps to `sampled`
   (F34).

Where it breaks: **a differential run directly** (`differentialCheck`) is recorded nowhere in the manager. On the
chains this loses nothing against today: J1's sampled fallback was a hand loop with no record before, and is now
the `rv32.mach-agrees` differential per function (with its counts in the evidence). But a lane that unwraps a
v6 contract into a bare differential loses the manager's execution record. The choice for 1A: either the runner
records every obligation's `Evidence` itself (a new record in the manager, keyed by the application), or the
certificate is the record and the manager's executions are kept only for contracts. The spike does not decide it.

## 5. Cost

**Method.** Probe `scripts/03-cost.mjs`: every corpus project at r0 (`Program.fromProject(...).artifact()`, default
backend options and check parameters), each configuration with a fresh `AnalysisManager`. Per project one warm-up
run of every configuration (which also asserts that the paired images are equal and every chain run is accepted),
then N rounds; each round runs every configuration once in an order rotated by the round, after a forced GC.
Medians per configuration, of wall time and (second run) of the process's CPU time (`process.cpuUsage`, user +
system). Over the corpus: the ratio of the summed medians (dominated by chess-search) and the geometric mean of the
per-project ratios (every project alike). Node 24.18, 8 cores, a machine shared with other agents (load average 4
to 6). Two full runs: run A, five rounds, wall time, before the fix below (`various/03-cost-table.md`, raw
`03-cost.json`); run B, three rounds, wall and CPU time, after it (`various/03c-cost-table-{wall,cpu}.md`, raw
`03c-cost.json`). A three-round re-run of the fused rows alone (`03b-*`) is not used: chess-search's
`lowerImageValidated` moved from 1583 to 4931 ms under it, i.e. the machine's load changed mid-run.

| Pair (today → chain) | Checks on both sides | A: wall, sum / geomean | B: wall, sum / geomean | B: CPU, sum / geomean |
|---|---|---:|---:|---:|
| `lowerImageStepped` → stepwise | the same: mach-agrees, equations, decodes | 0.759 / 0.756 | 0.853 / 0.787 | **0.897 / 0.893** |
| `lowerImageValidated({ selection: 'symbolic' })` → fused, symbolic + end to end | the same: select-symbolic with its fallback, equations, decodes, image-agrees | 1.629 / 1.422 | 1.670 / 1.370 | **1.419 / 1.254** |
| `lowerImageValidated()` → fused (default chain) | not the same: the chain runs mach-agrees, today image-agrees | 1.166 / 0.863 | 1.089 / 0.969 | 1.232 / 1.130 |
| `lowerImageValidated()` → fused + end to end | the chain runs mach-agrees **and** image-agrees | 1.918 / 1.098 | 1.777 / 1.311 | 1.899 / 1.435 |

**Stepwise passes the gate.** It does the same work as `lowerImageStepped`, and every measure has it at or below
today's time. Under the CPU profiler on sha-chacha (probe `scripts/04-profile-fused.mjs`, 8 runs each) the two
total 12.97 s and 12.81 s, so I claim "no slower", not the 10-24% speed-up the tables show; I cannot attribute
that to the code.

**Fused fails the gate** against `lowerImageValidated` with the same checks: 25 to 42% slower by every measure.
The profile (sha-chacha, 8 runs each, inclusive time) says where: `prepareCross` 2286 ms against 1303,
`createIRArtifact` 1461 against 813, `makeCorrespondence` 1642 against a share of `prepareCross`, while the checks
cost the same (`verifyTransformationSteps` 879 against 875 ms). Fused makes each machine stage an artifact
(validated, deep-frozen, hashed) and completes its correspondence, because each step runs through today's runner as
a pending application; `lowerImageValidated` calls the step functions on plain values and builds one
correspondence (`coverEntries`). The fix belongs to the runner, not to `seq`: (a) complete a step's correspondence
when first read (only a contract's requirement reads it; equations and decodes do not), and (b) in fused mode give
the checks the stages as values and make an artifact only when a check asks for one. Both are lane 2A changes to
`transformation.ts`, which the spike may not edit.

**One approach tried, measured, mostly negative.** The spanning end-to-end check first built its correspondence by
projecting the program and the image again (`openIR`); it now takes the entity lists the first and last steps'
correspondences already hold (`Application.chain`). The end-to-end check still costs more in the chain than in
`lowerImageValidated`: on chess-search (run B, CPU) fused + end to end is 7400 ms against fused's 3645, i.e. 3.75 s
for `rv32.image-agrees`, while `lowerImageValidated` runs everything including that check in 2501 ms. Not
attributed; my unverified guess is GC pressure from the four stages and their correspondences held live while the
emulator runs (chess-search has 14,267 pairs). This is the first thing 2A should profile.

## 6. What lanes 1A and 2A should take, and what not

Take:

- `check/evidence.ts` whole: the types, `all` (with the `fails` strength rule argued in section 2), `firstDecided`,
  `byParts`, `strengthOfMethod`. They are 184 lines with no dependency but `core/steps.ts`.
- `relation.ts` whole, and the rule that the domain declares the observation (`TIX_OBSERVATION`, `TYPED_RUN`).
- `Application` with `facts`, the step's own `ports` and `correspondence`, and `Publication`; `contractCheck` as the
  one way a v6 contract becomes an obligation; the counts of a contract are its one counted condition's.
- The two modes as one runner over one prepare path and one check path, differing only in when they publish; the
  certificate with the correspondence composed on read (composition is 60% of chess-search's stepped lowering).
- `spanning` for a check whose claim no step's observation establishes.
- J1 as `byParts(firstDecided(symbolic, sampled))`, with the sampled part as the differential restricted to the
  block's function.

Do not take:

- Making candidates through today's runner with `pending` and re-reading the needs from the manager in `make`:
  right for a spike, wrong for 2A. The runner should hand its facts and its (lazy) correspondence to the checks.
- `contractCheck`'s copy of the runner's port restriction of the correspondence requirement, and its
  `invocationId` lookup in `snapshot()`.
- The two `WeakMap`s in `symbolicSelection` (one validation and one sampled run per function and application): they
  are per-application memos, i.e. queries (phase 3).
- `external` as a string flag on a step. It is enough for "the GPU is absent", but a check's input specification as
  data (finding 3.4.5) is the general form.
- `fused` as built, until the runner's candidates are cheap (section 5).

## 7. Machinery that duplicates a framework concept (reported per the standing instructions)

| Where | What | Duplicates or misses | Why here |
|---|---|---|---|
| `check/application.ts` `contractCheck` | the correspondence requirement restricted to the ports' declared entities | the runner's own lines in `runTransformation` | the runner may not be edited; 1A makes the runner call `contractCheck` |
| `strategy/chain.ts` `publish` | head and generation of a publication | the runner's computation of the same | same |
| `strategy/chain.ts` `make` | facts re-read from the manager | the runner's `needs` | the pending result does not return them |
| `typed/backend/chain.ts` `symbolicSelection` | two per-application `WeakMap` memos | queries (phase 3) | no steps-bodied query exists yet (lane 3A) |

## 8. Later

- `orElse`, `repeat`, `choose`, `bind`, `decision`; `attempt` of a sequence; `minStrength`.
- Preservation claims (`preserves`) in either mode; no step of the two chains declares one.
- The `fails` strength asymmetry of section 4.3 (a counterexample proves failure only where the comparison is
  sound): the prototype gives a failing differential `sampled`; it needs the comparison to declare its soundness.
- The split step's bound as a parameter (`tix.running/binary32` under `toleranceRule: 'running'`); the prototype
  declares the default rule's bound.
- Recording a direct differential's evidence in the manager (section 4).
- A fused mode that recovers stepwise when an attempted step's check fails.

## 9. Left out, and what I think is wrong in the brief

- The Tix chain runs only with the lowering owed (no GPU, as the brief says); the lowering's own check is not
  exercised through `contractCheck` by any test of mine. It is the same code path as `rv32.select`'s contract.
- The brief pairs "fused against `lowerImageValidated`". With the chain's default term the two run different checks
  (the chain checks selection with `rv32.mach-agrees`; `lowerImageValidated` does not check selection and runs
  `rv32.image-agrees`), so the gate is measured on the symbolic + end-to-end pair, where both run the same checks,
  and the other two pairings are given for reference.
- The 0A Typed law test compares fused with stepwise and stepwise with today's stepped lowering, but not fused with
  `lowerImageValidated`; `tests/typed/backend-chain.test.mjs` adds that comparison.
