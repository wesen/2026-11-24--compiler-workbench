---
Title: 'Design note: evidence in the framework'
Ticket: IRWB-084
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Lane 1A design note: the corrected evidence laws stated and tested, the differential tally as Evidence with counts, every obligation recorded as Evidence in the result, runApplication returning an Outcome with runTransformation as orThrow over it, and a v6 contract discharged as a Check through one shared contract step and the publication handle."
LastUpdated: 2026-11-28T18:26:50.660528382-05:00
WhatFor: "Reviewing lane 1A of IRWB-083 before and after its code changes."
WhenToUse: "Before reading the 1A diff; when 1B, 1C or 2A build on the runner's Outcome or evidence."
---

# Design note: evidence in the framework (lane 1A)

Written before any code change, at `8bf72fc` (c1-base). Sources: the IRWB-083 intern guide (sections 2-4), the
IRWB-079 design (4.3, 4.5, 13.1, 13.2), and the code they cite, read again here.

## 1. Supported input domain

Every transformation today's runner accepts: same-IR (`transformation({ ir, adapter, ... })`, the earlier
spellings through `asTransformation`) and cross-IR (`{ from, to }`), under both drivers, with or without a manager,
store, `pending`, `auditPreservation` and `options.ensures`. Obligations of the three forms of guide 2.2: an
`EnsuresCheck` returning a `CheckResult` (hand-written or built from `runDifferential`), a differential invariant
inside a v6 contract, and a v6 contract. At most one contract per application (unchanged). Nothing outside this
domain gets new behaviour.

## 2. What changes, part by part

### 2.1 The laws (`check/evidence.ts`, doc comments and tests only)

The code of `all` already implements design 13.1's table; only its test is missing. `firstDecided`'s comment gains
the corrected law:

- the graded order on evidence: `e ⊑ e'` iff `e` is `unknown`, or both are decided and `e.strength < e'.strength`,
  or they are equal in verdict and strength (`unknown ⊑ x/sampled ⊑ y/proved`, any verdicts x, y);
- the precondition: each check decides only at one strength, the checks are listed in non-increasing strength,
  and two checks of equal strength never decide differently;
- the law: replacing each check by one whose answer lies above it in `⊑` (with the precondition kept) gives a
  result above the old one. Proof sketch: improving a check of fixed strength can only turn `unknown` into a
  decision, so the first deciding index can only move earlier, to a check of greater strength (strictly above) or of
  equal strength (the same verdict, by the precondition).

`tests/framework/c1-evidence.test.mjs` checks the `unknown` and `fails` rows of `all` over all strength pairs, and
the monotonicity law by enumerating every list of up to three checks that meets the precondition and every
improvement of it; and the two counterexamples that show the precondition is needed (weakest first; two sampled
checks that disagree).

**Simplest alternative:** assert the precondition at run time (a declared `strength` on `Check`, decision 1A-7).
Not done: no client needs the assertion yet, and it adds a field to an interface three modules import.

### 2.2 `CheckResult.verdict`, and the differential's tally as `Evidence`

- `contracts/types.ts`: `CheckResult` gains an optional `verdict?: Verdict` (type-only import from `check/`).
- `check/evidence.ts`: `toCheckResult(e)` (`{ ok: verdict === 'holds', verdict, reason, evidence: detail ?? e }`)
  and `verdictOf(r)` (`r.verdict`, else today's inference: `ok`, else `unknown` for an inconclusive tally, else
  `fails`). I name it `toCheckResult`, not the guide's `checkResult`, because `analysis-manager.ts:214` already has a
  module-local `checkResult`, and the round is removing duplicate names, not adding them.
- `contracts/differential.ts`: `DifferentialEvidence extends Evidence`. `tally` adds `claim` (the spec's id),
  `verdict` (from `status`), `strength: 'sampled'` (decision 1A-4), `premises: []`, `counts` (unit `case`), `witness`
  (the first counterexample, when one exists) and `reason` (today's reason text, byte for byte, in all three
  statuses). The invariant's `result` becomes `toCheckResult(tally)`, so `ok` is derived from the verdict and the
  reason is the same string as today. Every legacy field stays, so every reader the guide lists (4.2) is unchanged.
- `fromDifferential` keeps its signature and takes the tally's own fields (it no longer computes them).
  `fromCheckResult` uses `verdictOf`.

**Simplest alternative:** leave the tally alone and convert at each consumer (`fromDifferential`). That is today's
state; it keeps two shapes and leaves "inconclusive means unknown" a convention each consumer must know.

**Fact ids.** A property fact's id fingerprints its checker's `CheckResult` (`analysis-manager.ts:1058-1064`). The
only property in `src/` is in `labs/contracts.ts`, and its checker is not a differential, so I expect no fact id to
change. Probe 01 (`scripts/01-manager-records.mjs`, output at base in `01-manager-records.base.out.txt`) records
fact and analysis ids on four Typed projects after `O2` and on the labs contract; it is run again after the change.

### 2.3 Every obligation recorded (correction 4; decision 1A-1 option b)

The record lives in the application's own result, not in the manager (`analysis-manager.ts` is not this lane's):

- `ObligationEvidence` gains `check: Evidence` for every entry: requires, ensures (function or contract), and owed
  (`declared(id, 'unknown', 'owed: <reason>')`). `evidence` and `status: 'pending'` stay as they are.
- `TransformationResult` gains `evidence: Evidence`: `all(t.id, ...)` over the ensures evidence and the preservation
  evidence. With no part it is `declared(t.id, 'holds', 'no obligation: the producer declares it')`, as the chain
  does (`strategy/chain.ts:247`), not `all()`'s unit `holds/proved`, which would claim a proof nobody made. Unchanged:
  `declared(t.id, 'holds', 'unchanged')`.
- Requires evidence is recorded per obligation but is not a part of `result.evidence`: a requires check is a
  condition of applicability on the input, not a claim about the candidate. (Including it would make every
  application with a hand-written requires check `sampled` at best, by F34's default.)
- Preservation evidence: `preserves:<analysis>`, `holds`; recomputed and compared, `proved`, method `recompute`
  (equal canonical values: a decision for this pair, 1A-5); transferred, the strength `strengthOfMethod` gives the
  transfer's evidence method, method `transfer`. A claim skipped because the fact is absent contributes nothing.

### 2.4 `Outcome` as a value (decision point: one body, no duplication)

`runApplication(t, before, options): Steps<Outcome>` is today's `runTransformation` body with each refusal returned
instead of thrown, and `runTransformation` becomes one line: `return orThrow(yield* runApplication(t, before,
options))`. So the generator is not duplicated; the old entry point is `orThrow` over the new one. `chain.ts`'s call
(`:195-205`, `pending`, catching `'illegal'`) still sees the same throw.

`passes/outcome.ts` (types and `orThrow` only, to keep the import graph acyclic: `transformation.ts` imports it):

```ts
type Outcome<S, Out = S> =
  | { status: 'accepted' | 'unchanged'; result: TransformationResult<S, Out>; evidence: Evidence; obligations }
  | { status: 'ineligible'; reason: string; evidence: Evidence; obligations; error: PassError }
  | { status: 'rejected'; candidate: Artifact<Out>; evidence: Evidence; obligations; error: PassError }
  | { status: 'undecided'; candidate: Artifact<Out>; evidence: Evidence; obligations;
      result?: TransformationResult<S, Out>; error?: PassError };   // result when owed (pending), else error
function orThrow(o): TransformationResult   // the result, or throws o.error: the very PassError of today
```

`obligations` is every obligation that ran, the failing one included, so a rejection is recorded too (correction 4
again: today a rejected function check is recorded nowhere). New drivers in `transformation.ts`: `applyOutcome`
(async) and `applyOutcomeSync` (1A-3: not `run`, which is the chain's). Decision 1A-2 option (i): this `Outcome` and
`strategy/chain.ts`'s are two exported types for one phase; each doc comment says so, and neither barrel exports both.

The mapping (guide 4.3, table of exits):

| Exit | Outcome | Evidence |
|---|---|---|
| a requires check or `eligible` refuses | `ineligible`, error `PassError('illegal', same message)` | `declared(t.id, 'unknown', reason)` |
| no operations, same revision | `unchanged` | `declared(t.id, 'holds', 'unchanged')` |
| `pending` | `undecided` with `result` (today's) | `all` over the owed ensures; with none, `declared(t.id, 'unknown', 'owed: …')` |
| a contract rejected | `rejected` if its evidence `fails`, `undecided` if `unknown` | the contract check's |
| a function check `ok: false` | `rejected` if `fails`, `undecided` if `unknown` | `fromCheckResult`'s |
| `preserveViolated` | `rejected` | `preserves:<id>`, `fails`, `proved`, method `recompute` |
| `undeclaredWrite`, `badResult`, a store refusal, a contract fault before verification began | thrown, as today | — |

Every non-accepted outcome is produced inside the same `try`/`finally` as today's throw, with the same rollback
reason (`Pass <id> rejected: <error message>`), so the manager's records and the store are what they are today.
The `error` is built exactly as today's (code, message, `evidence`, `cause`).

**Simplest alternative:** a second generator that returns outcomes, beside the throwing one. It would copy 280
lines of lifecycle; the wrapper costs one line.

### 2.5 The publication handle: a v6 contract discharged as a `Check`

The runner builds one `Application` after `prepare` (before, candidate, origin `inputs.origin ?? before`, the
relation `relationOf(t.relation, <output IR id>)`, the correspondence, params, inputs, the `needs` facts, the manager,
`cross`, `ports`, a fresh `Publication`). Each ensures then runs through one of two shared step functions in
`check/application.ts`, which the `Check` constructors also use, so there is one path per job:

- `contractSteps(def, app, options)`: the port restriction (moved out of both copies, `transformation.ts:510-522` and
  `application.ts:236-250`, into this one place), `verifyTransformationSteps` with `deferCommit`, the prepared
  execution held by `app.publication`, and on rejection the execution found by `invocationId` (1A-6: keep the
  lookup). It returns `{ evidence, prepared?, error? }`; `contractCheck(def).run` returns its `evidence`, the runner
  also uses `prepared` (`result.contract` and `obligations[i].evidence` are read by `typed/program.ts:308` and tests)
  and `error` (today's `PassError.cause`).
- `functionSteps(e, app)`: calls the `EnsuresCheck` with today's context and returns `{ result, evidence }`;
  `functionCheck(e).run` returns `evidence`, the runner keeps `result` (today's `result.contract` when there is no
  contract, and today's error's reason and evidence).

`publishAccepted` takes a `Held` (`{ commit(): void; rollback(reason?): void }`) instead of a
`PreparedTransformation`. A `PreparedTransformation` still fits (the chain passes one, `strategy/chain.ts:276-280`,
and it keeps `discardEvidence`'s "skip if already accepted" rule); the runner passes its `Publication` when it holds
a contract, and nothing otherwise (so `store.publish` sees no `acceptance` where it sees none today). `Publication`
gains a read-only `prepared` list. The cleanup in `finally` rolls the publication back, as it rolls the contract
back today.

**`invocationId`: the one record that changes.** To tell a rejected contract (`fails`) from an undecided one (an
all-inconclusive differential, `unknown`), the runner must read the rejected execution's checks, which only
`manager.snapshot()` shows, so the runner's contract executions now carry an `invocationId`. Two choices keep the
change small: the id is numbered per manager (a `WeakMap`), not globally as in the spike, so two runs on fresh
managers record equal executions (`tests/framework/one-runner.test.mjs:266` compares them); and the snapshot is read
only on a rejection. Execution ids (`contract-N`) do not change. **Alternatives:** classify every contract rejection
as `rejected` (then an all-inconclusive Typed meaning check would be `rejected`, against the guide's mapping); take
a snapshot before each verification to find the new execution without an id (a deep copy of every record on every
application); change `verifyTransformationSteps` to return the rejected execution (1A-6, `analysis-manager.ts`, not
this lane's file).

## 3. What I leave out

- No consumer reads `Outcome` (1D), no domain changes its evidence (1B, 1C), the chain keeps its own `Outcome` and
  fake publication (2A).
- No runtime assertion of `firstDecided`'s precondition (1A-7).
- The differential's `fails` stays `sampled` (1A-4).
- `PreservationOutcome` gains no evidence field (`define-pass.ts` beyond the three named items is not mine);
  preservation evidence is in `result.evidence.parts`.

## 4. Later

- A manager record per obligation, keyed by the application (1A-1 option a), with 3B.
- `verifyTransformationSteps` returning the rejected execution, removing the `invocationId` lookup (3B).
- Lifting one contract per application (the publication could hold several).
