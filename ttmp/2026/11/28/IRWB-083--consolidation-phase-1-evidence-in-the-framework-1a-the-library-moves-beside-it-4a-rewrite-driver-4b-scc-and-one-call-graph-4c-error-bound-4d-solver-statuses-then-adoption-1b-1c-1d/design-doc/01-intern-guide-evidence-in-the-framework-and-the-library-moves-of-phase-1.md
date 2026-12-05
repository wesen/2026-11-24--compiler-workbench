---
Title: 'Intern guide: evidence in the framework and the library moves of phase 1'
Ticket: IRWB-083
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
Summary: "Intern guide to phase 1 of the IRWB-079 consolidation round, written against research/r5 at e85d23b. It explains evidence (a three-valued verdict, a strength, the Evidence record and its three combinators under the corrected laws of design 13.1), how the runner should record it for every obligation and return an Outcome, and the four library moves that run beside it: a children-first rewrite driver in stdlib/term, Tarjan SCC and one call graph, the error bound with a format parameter, and solver statuses. Each wave 1 lane gets its problem, theory, today's code by line, a proposed design, acceptance, decision points and owned files. The later waves (1B, 1C, 1D, 3A) are covered for planning. The findings that change lane scopes are collected in section 9."
LastUpdated: 2026-11-28T17:53:47.798312669-05:00
WhatFor: "Briefing and reviewing the wave 1 lanes of IRWB-083 (1A, 4A′, 4B, 4C, 4D), and planning waves 2 and 3."
WhenToUse: "Before writing or launching a phase 1 lane brief; when a cell asks what a term means or which files it owns; when merging the wave 1 lanes and resolving the one file they share."
---

# Intern guide: evidence in the framework and the library moves of phase 1

This guide was written against branch `research/r5` at commit `e85d23b`; every line reference was read there. **Exists** marks what the code does today, **proposal** a design for a lane to build, test or reject, and **not verified** a claim that rests on a document or a search (section 10). Two probes, in this ticket's `scripts/` with their output, were run against the built `dist/` of that commit. "The design" is IRWB-079's design doc (`ttmp/2026/11/28/IRWB-079--*/design-doc/01-*.md`). This guide does not repeat it: it lets an agent that owns one phase 1 lane learn the concepts it needs, find the code it will change, and see where its files end.

## 1. What phase 1 is for

The IR Workbench is a compiler framework in TypeScript with two compilers built on it. **Typed** is a small statically typed language compiled to 32-bit RISC-V. **Tix** is an index-notation tensor language compiled to CUDA. The framework's promise is that every compilation step is *checked*: a transformation produces a candidate, the framework runs its *obligations* (checks comparing the candidate with what the step consumed), and publishes the candidate only if they hold.

Phase 0 of the consolidation round found that the framework cannot say what a check established. A check answers `CheckResult { ok: boolean }` (`src/framework/contracts/types.ts:26-30`), so "could not decide" and "found a counterexample" are the same answer, `ok: false`. Nothing records *how strong* a `holds` is (a proof, or forty sampled cases), and nothing combines two checks. A rejection is an exception (`PassError('contractRejected')`), and consumers search the analysis manager's records afterwards to find out why. Phase 0's spike (IRWB-081-A, merged) built prototype types for all of this beside the existing code, and showed on two real chains that they work.

Phase 1 moves the evidence part of that prototype into the framework proper and has the domains adopt it. Beside it run four library moves (design section 6.2). They take general algorithms that sit inside a domain and put them into `src/stdlib/`. They do not depend on evidence; they run in phase 1 because their files are disjoint from 1A's and, except for the library's barrel, from each other.

```mermaid
flowchart LR
  subgraph W1["Wave 1 (now)"]
    A1["1A evidence in the framework<br/>check/, differential.ts, transformation.ts"]
    A4["4A′ rewrite driver<br/>stdlib/term, tensor/passes.ts, split-k.ts"]
    B4["4B SCC and one call graph<br/>stdlib/graph, typed/backend/frequency.ts, typed/parts.ts …"]
    C4["4C error bound<br/>stdlib/num, tensor/error-bound.ts"]
    D4["4D solver statuses<br/>stdlib/flow, typed/sccp.ts …"]
  end
  subgraph W2["Wave 2"]
    B1["1B Typed adopts"]
    C1["1C Tix adopts (D5)"]
    R3["3A runtime additions, renames"]
  end
  subgraph W3["Wave 3"]
    D1["1D consumers read Outcome"]
  end
  A1 --> B1
  A1 --> C1
  B4 --> B1
  A4 --> C1
  B1 --> D1
  C1 --> D1
  D4 --> D1
```

The arrows from 4B, 4A′ and 4D into wave 2 and 3 are file dependencies, not concept dependencies: 1B edits `typed/mutate.ts` after 4B, 1C may edit `tensor/passes.ts` after 4A′, and 1D edits `typed/sccp.ts` after 4D (section 8).

## 2. The concepts, in the order they depend on each other

### 2.1 One application, traced

Phase 1 is about what happens when one transformation is applied. Take Tix's `split-sum` on the corpus program `mlp`: `splitPass = pass('split-sum', 'tolerance', split)` (`src/tensor/passes.ts:267`), where `pass` (`:206-218`) makes a same-IR transformation whose one obligation is `tixMeaning`, the Tix meaning gate (`:197-205`).

The runner is `runTransformation` (`src/framework/passes/transformation.ts:312-604`), written once as a generator of steps and driven by `applyTransformation` (asynchronous, `:607-623`) or `applyTransformationSync` (`:626-642`). Its lifecycle, as its header says (`:20-21`), is: needs, requires, eligible, prepare, unchanged?, writes, ensures, preserves, publish. `prepare` returns the candidate together with its *correspondence*: which entities of the output stand for which entities of the input (`ir/correspondence.ts`). Checks and later steps read it to relate the two revisions.

```mermaid
sequenceDiagram
  participant C as caller
  participant R as runTransformation
  participant M as analysis manager
  participant O as obligation (ensures)
  participant S as IR store
  C->>R: split-sum, mlp r1, inputs { origin }
  R->>M: needs (none for split-sum)
  R->>R: requires, eligible: refusal throws PassError('illegal')
  R->>R: prepare: candidate r2 and its correspondence
  R->>R: writes: undeclared change throws 'undeclaredWrite'
  R->>O: tixMeaning.check({ before, candidate, relation, params, inputs })
  O-->>R: CheckResult { ok, reason, evidence: DifferentialEvidence }
  alt ok is true
    R->>S: publishAccepted (the one publication point)
    R-->>C: TransformationResult
  else ok is false
    R-->>C: throw PassError('contractRejected', reason, evidence)
  end
```

The obligation is a *differential check*: it generates cases, runs the origin and the candidate on each, and compares results. Its tally is a `DifferentialEvidence` (`src/framework/contracts/differential.ts:92-102`):

```ts
{ method: 'sampled', invariant: 'tensor.meaning.tolerance', seed: 20, total: 24,
  agree: 24, disagree: 0, inconclusive: 0, status: 'agree', counterexamples: [] }
```

(The numbers are illustrative; the shape is the code's.) Notice that `status` already has three values, and that the `CheckResult` around it collapses them to two: `ok: evidence.status === 'agree'` (`differential.ts:117-126`). The third survives only inside an untyped `evidence` field, where each consumer must know to look.

### 2.2 An obligation has three forms today

An `ensures` obligation is one of three things (exists):

- **A function check**, an `EnsuresCheck` (`transformation.ts:96-99`), returning a `CheckResult`. Tix's `tixMeaning` and Typed's `rv32.equations` are of this form. The runner pushes its `evidence` into the result's `obligations` list on success (`:542`) and into the `PassError` on failure (`:541`). The analysis manager records nothing.
- **A differential**, reached today only through the other two forms: a function check calls `runDifferential` (Tix, `tensor/contract.ts:202`), or a v6 contract wraps it as an invariant.
- **A v6 contract**, a `TransformationDefinition` (`contracts/types.ts:135-151`) that the analysis manager verifies with `verifyTransformationSteps`. The manager records an *execution*: its checks, each with an `Assurance` (the manager's older strength vocabulary, `'declared' | 'checked' | 'checked-sampled' | 'checked-exact' | 'transferred' | 'proof'`, `contracts/types.ts:169-175`), and the *correspondence requirement*, a check that the step's map from output entities to input entities covers what the contract demands. The runner defers that record's commit to its one publication point (`transformation.ts:501-537`, `:574`), so no record outlives an unpublished candidate. One application may carry at most one contract (`:335-337`).

### 2.3 Verdict: three values

The fix starts with the answer of a check (exists in `src/framework/check/evidence.ts:17`):

```ts
type Verdict = 'holds' | 'fails' | 'unknown';
```

`unknown` means the check did not decide: every case hit a step limit, an expression was outside a decision procedure, an error bound was infinite, a GPU was unreachable, or the obligation was left owed. This is Kleene's strong three-valued logic (Kleene, *Introduction to Metamathematics*, 1952, §64), where the third value is read as "not computed". Conjunction in it is the familiar table: `fails` absorbs, `holds ∧ x = x`, and `unknown ∧ unknown = unknown`.

### 2.4 Strength: how the verdict was reached

A `holds` from a proof and a `holds` from forty samples are different claims. Strength is a totally ordered scale (`evidence.ts:19`):

```ts
type Strength = 'proved' | 'sampled' | 'declared';   // proved > sampled > declared
```

`proved` means the claim holds for every input in its stated domain: a decision procedure, an exhaustive enumeration and a translation validator give it, the last for the one input and output pair it checked (Pnueli, Siegel, Singerman, TACAS 1998; Necula, PLDI 2000). `sampled` means it held on every decided generated case; `declared`, that nobody checked. The method (`'exact'`, `'symbolic'`, `'sampled'`) stays a string beside the strength. `strengthOfMethod` (`evidence.ts:62-76`) maps today's method and `Assurance` strings onto the scale, defaulting to `sampled`: a method not known to be exact never counts as proved (BACKLOG F34).

### 2.5 Evidence and its three combinators

One record carries a check's answer (exists, `evidence.ts:27-46`):

```ts
interface Evidence {
  claim: string; verdict: Verdict; strength: Strength; method: string;
  premises: readonly string[];                    // facts the verdict rests on
  counts?: { unit: string; holds: number; fails: number; unknown: number };
  witness?: unknown; parts?: readonly Evidence[]; reason?: string;
  detail?: unknown;                               // the producing check's own record, unchanged
}
interface Check<Ctx> { id: string; version: string; run(ctx: Ctx): Evidence | Promise<Evidence> }
```

The differential of section 2.1, as evidence, is `{ claim: 'tensor.meaning.tolerance', verdict: 'holds', strength: 'sampled', method: 'sampled', premises: [], counts: { unit: 'case', holds: 24, fails: 0, unknown: 0 } }`. The `counts` field is the decided share; its unit is cases here, blocks for Typed's per-block selection check, elements for a running error bound.

Three functions combine evidence. They are the whole of "verdict strength" as an interface:

- `all(claim, ...parts)` (`evidence.ts:87-107`): every claim must hold. A transformation's obligations, and a chain's steps, are combined with it.
- `firstDecided(id, ...checks)` (`:114-141`): checks of *one* claim, run in order until one decides. J1's "try the symbolic proof, fall back to samples" is its first client.
- `byParts(id, parts, check, unit)` (`:147-172`): one claim per part (function, block, case), conjoined with `all`, with the decided share as `counts`.

### 2.6 The laws, as phase 0 corrected them

Phase 0 found two of the design's laws (4.3) wrong (design 13.1, corrections 1 and 2), and the vault report on phase 0 added a precondition to one (its §5.1). These are the laws 1A must state and test:

**`all`.** The verdict is Kleene conjunction: associative, commutative, idempotent, unit `holds/proved`, `fails` absorbing. The strength depends on the verdict:

| Verdict of `all` | Its strength | Why |
|---|---|---|
| `holds` | the weakest over all parts | a chain of three proofs and one sampled step is a sampled chain |
| `unknown` | the weakest over the `unknown` parts | the undecided part limits what is known |
| `fails` | the **strongest** over the `fails` parts | one proved counterexample refutes a conjunction, whatever the other failing parts say |

The third row is correction 2; the design said "the minimum" for all three. The prototype implements the table (`evidence.ts:91-96`), but the law test checks only the first row (`tests/framework/c0-laws.test.mjs:58-65`).

**`firstDecided`.** It is associative with unit "a check that always answers `unknown`", and not commutative: the order states the author's preference, strongest first. The design called it monotone in the plain information order, where `unknown` lies below both decisions and they are incomparable. That is false (correction 1): an undecided proof followed by a sampled `holds` gives `holds/sampled`; improve the proof to find a counterexample and the result is `fails/proved`. A decided verdict changed. That is intended, since a sampled `holds` is not knowledge, and the law holds over a graded order in which lower strength lies below higher whatever the verdict:

```text
unknown  ⊑  x/sampled  ⊑  y/proved          for any verdicts x and y
```

The vault report adds the precondition under which even this holds: the checks are listed in non-increasing order of strength, and two checks of equal strength never decide differently. Two sampled checks over different case sets can violate it.

**`byParts`.** It is `all` over the parts with `counts`; its laws are those of `all`. One question is open (vault report §9): a block decided by samples drawn for its whole function is counted as a decided block, though the samples may never reach it.

### 2.7 Outcome: an application's result as a value

The last concept is the value a runner returns. The spike built it for chains (exists, `src/framework/strategy/chain.ts:143-162`):

| Status | Meaning | Today |
|---|---|---|
| `accepted` | the candidate is published; evidence `holds` | a `TransformationResult` |
| `unchanged` | the identity: nothing to publish | a result with `changed: false` |
| `ineligible` | `requires` or `eligible` said no; nothing was prepared | `PassError('illegal')` |
| `rejected` | an obligation's verdict is `fails` | `PassError('contractRejected')` |
| `undecided` | an obligation's verdict is `unknown`, an owed check included | `PassError('contractRejected')`, or a `pending` result (an application run with `options.pending`, which makes the candidate, runs no `ensures` and publishes nothing, `transformation.ts:284-289`) |

A thrown error is then a fault: a bug in a pass, a bad parameter, a stale store head. The single application has no `Outcome` yet. That is lane 1A's.

## 3. Rules for every lane

### 3.1 The discipline

Every lane follows the round's three moves (design 7.1): **add** the new form beside the old, **adopt** it in each domain with one disjoint file set per lane, **delete** the old form once no caller is left. Wave 1 lanes add and, where the lane is a library move, adopt in the files they own. Nothing is deleted from the framework's public surface in phase 1 except the copied code a library move replaces. The coordinator writes each lane's own tests first, as `todo` tests of the correct behaviour, and the lane flips them; the tests this guide lists per lane are the minimum those should cover.

### 3.2 Acceptance, common to all lanes

```sh
npm run build
node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check      # must print: no differences
for d in framework stdlib workbench tensor typed labs; do
  for f in tests/$d/*.test.mjs; do case $f in *-gpu.test.mjs) continue;; esac
    node --test "$f" || echo "FAIL $f"; done; done                     # one file at a time
npm run check
node tools/build-site.mjs
```

Run it under `bash` (under zsh an unquoted file list is one word; three phase 0 cells hit this). The baselines record image hashes, instruction counts, edit records per pass, CUDA source hashes and `optimizeTix` revisions (`02-baselines.mjs:6-12`), not evidence. Each lane also reports two numbers: the exported names of `src/framework` (the diagnostic of `tests/framework/c0-laws.test.mjs:243-247`) and the lines of `src/framework` + `src/typed` + `src/tensor` (42,244 at `e85d23b`, counted with `find src/framework src/typed src/tensor -name '*.ts' | xargs cat | wc -l`).

Probes go in the lane's own ticket `scripts/`, numbered. No lane edits the IRWB-039 baselines, the IRWB-079 design, this ticket, or anything under `.claude/worktrees/`.

### 3.3 Who owns what in wave 1

| Lane | Owns (edits) | Creates |
|---|---|---|
| 1A | `src/framework/check/*`; `src/framework/contracts/differential.ts`; `src/framework/contracts/types.ts` (`CheckResult` only); `src/framework/passes/transformation.ts`; `src/framework/passes/define-pass.ts` (`publishAccepted`, `PassResult`, `discardEvidence` only) | `src/framework/passes/outcome.ts` (or a file under `check/`); `tests/framework/c1-evidence.test.mjs` |
| 4A′ | `src/tensor/passes.ts`; `src/tensor/split-k.ts` | `src/stdlib/term/rewrite.ts`; `tests/stdlib/rewrite.test.mjs` |
| 4B | `src/typed/backend/frequency.ts`; `src/typed/parts.ts`; `src/typed/inline.ts`; `src/typed/passes.ts` (`dfe` only); `src/typed/mutate.ts` (`callGraph`, `affected`, `closure` only) | `src/stdlib/graph/scc.ts`; `tests/stdlib/scc.test.mjs` |
| 4C | `src/tensor/error-bound.ts` | `src/stdlib/num/error-bound.ts`; `tests/stdlib/error-bound.test.mjs` |
| 4D | `src/stdlib/flow/solve.ts`; `src/stdlib/flow/solve-for.ts`; `src/stdlib/flow/liveness.ts`; `src/typed/backend/equations.ts`; `src/framework/dataflow/analysis.ts`; `src/typed/sccp.ts` | `tests/stdlib/solve-status.test.mjs` |
| **shared** | `src/stdlib/index.ts`: 4A′, 4B, 4C and 4D each add export lines | — |

Three entries differ from the design's lane table (7.2) and are findings (section 9): 1A needs `contracts/types.ts` and `define-pass.ts`; 4D needs `framework/dataflow/analysis.ts`, `stdlib/flow/liveness.ts` and `typed/backend/equations.ts`; and the four library lanes collide in `src/stdlib/index.ts`.

**The one collision.** `src/stdlib/index.ts` (111 lines) is the library's barrel, and the library's tests import from it (`tests/stdlib/*.test.mjs`). Every library lane that adds a module will want an export line and a line in the "What exists now" comment (`:11-27`). The recommendation: each lane adds its lines in its own directory's block (term, graph, num, flow), its new test file imports the module path directly (as `tests/typed/select-symbolic.test.mjs:27` imports `dist/stdlib/term/poly.js`), and the coordinator resolves the barrel at merge, a textual conflict of a few lines each. Two near-collisions are not: `src/typed/passes.ts` (4B) and `src/tensor/passes.ts` (4A′) are different files, and `src/typed/mutate.ts` is 4B's in wave 1 and 1B's in wave 2.

No wave 1 lane edits `src/framework/strategy/`, `src/framework/contracts/analysis-manager.ts`, `src/tensor/evaluate.ts`, `src/tensor/contract.ts` or any workbench file. A lane that finds it needs one stops and reports.

## 4. Lane 1A: evidence in the framework

### 4.1 The problem

The prototype's types exist and are tested, but nothing in the framework's own runner uses them. The runner still returns `CheckResult`-shaped evidence as `unknown` (`ObligationEvidence { phase, id, evidence: unknown, status? }`, `transformation.ts:294-300`), still throws for every way an application can fail to be accepted, and still runs a v6 contract through code that the spike had to copy into `contractCheck` (`check/application.ts:236-250` repeats `transformation.ts:510-522`). The spike's report lists that copy and three others as machinery duplicating the runner (`IRWB-081-A/reference/02-report.md` §7). 1A makes the runner the owner of evidence, so that 1B and 1C can adopt it and 2A can build chains on it.

### 4.2 Today's code, by line

| What | Where | Note |
|---|---|---|
| `Verdict`, `Strength`, `Evidence`, `Check`; `all`, `firstDecided`, `byParts`, `declared` | `check/evidence.ts:17-51`, `:87-184` | keep |
| `Publication`; `Application` | `check/application.ts:54-68`; `:71-96` | keep; `facts` (`:87`) answers round 6's "checks need declared inputs" |
| `fromCheckResult`, `fromDifferential` | `:106-143` | the inconclusive test (`:110`) reads `evidence.status` |
| `functionCheck`, `differentialCheck`, `contractCheck`, `fromEnsures` | `:146-296` | `contractCheck` copies the runner's port restriction (`:236-250`) and finds a rejected execution by `invocationId` in `manager.snapshot()` (`:251-273`) |
| `CheckResult` | `contracts/types.ts:26-30` | `{ ok, reason?, evidence? }` |
| `differential()`; `Decided`, `DifferentialEvidence`; `assuranceOf` | `contracts/differential.ts:108-144`; `:87-102`; `:418-423` | `ok` at `:118`; the reason texts (`:119-124`) are matched by a tool |
| The runner's ensures loop; preservation | `transformation.ts:501-544`; `:546-573` | contract `:502-537`, function check `:538-543`, `preserveViolated` `:568-571` |
| Publication and cleanup | `:574`, `:579-590` | the `finally` matters: a synchronous driver abandons a run with `return()` |
| `PassError`; `publishAccepted` | `passes/define-pass.ts:48-63`; `:331-356` | `publishAccepted` takes a `PreparedTransformation`, which the chain fakes (`strategy/chain.ts:276-280`) |

Three facts about callers constrain the design. `TransformationResult.obligations` has no reader in `src/`, but tests read `obligations[0].evidence.validator`, `assuranceOf(obligations[0].evidence)` and `obligations[0].status === 'pending'` (`tests/typed/backend-steps.test.mjs:102-106`, `tests/typed/lowering.test.mjs:71`, `:190`). `DifferentialEvidence`'s fields are read directly by the workbench (`workbench/checked.ts:78-90`), Tix (`tensor/index.ts:64-69`, `cuda-contract.ts:395-399`), Typed (`typed/program.ts:310-320`) and four tools (`tools/parity.mjs:27-28`, `reference-check.mjs:26-35`, `candela-image.mjs:148`, `candela-render.mjs:74`); a fifth matches its reason text (`tools/mutation-score.mjs:107`). And `strategy/chain.ts` calls `runTransformation` with `pending` and catches `PassError('illegal')` (`chain.ts:195-205`), so the generator's throwing behaviour is part of its contract until 2A rewrites the chain.

### 4.3 Design (proposal)

The proposal has five parts. Each keeps today's behaviour for today's callers and adds the new form beside it.

**1. Keep `check/evidence.ts` as built, and add the missing law tests**: the `unknown` and `fails` rows of section 2.6's table, and `firstDecided`'s monotonicity over the graded order under the strongest-first precondition, which its doc comment (`evidence.ts:109-113`) should state.

**2. `CheckResult.ok` derived from a verdict.** `CheckResult` gains an optional field, and the framework's own producers set it:

```ts
// contracts/types.ts (proposal)
interface CheckResult { readonly ok: boolean; readonly verdict?: Verdict; readonly reason?: string; readonly evidence?: unknown }
// check/ (proposal)
function checkResult(e: Evidence): CheckResult;   // { ok: e.verdict === 'holds', verdict: e.verdict, reason: e.reason, evidence: e.detail ?? e }
function verdictOf(r: CheckResult): Verdict;      // r.verdict, else today's inference (fromCheckResult, application.ts:110)
```

The framework's own producers (the differential's `result`, `differential.ts:117-126`) use `checkResult`, so `ok` is `verdict === 'holds'` by construction. A domain's hand-written `CheckResult` stays valid, and `verdictOf` reads it as today.

**3. `differential` returns `Evidence` with `counts`.** The tally becomes an `Evidence` that keeps every legacy field, so every reader of section 4.2 is unchanged:

```ts
// contracts/differential.ts (proposal)
interface DifferentialEvidence extends Evidence {
  readonly method: 'sampled'; readonly invariant: string; readonly seed: number; readonly total: number;
  readonly agree: number; readonly disagree: number; readonly inconclusive: number;
  readonly status: 'agree' | 'disagree' | 'inconclusive';
  readonly counterexamples: readonly { readonly case: unknown; readonly reason: string }[];
}
// tally (differential.ts:288-323) adds: claim = spec.id, verdict from status, strength 'sampled',
// premises [], counts { unit: 'case', holds: agree, fails: disagree, unknown: inconclusive },
// witness = counterexamples[0] when disagree, reason = today's reason text
```

`fromDifferential` (`application.ts:126-143`) then has nothing left to compute. The reason texts stay byte for byte, because a tool matches them.

**4. The runner records every obligation's evidence.** This is correction 4 of design 13.1: a differential run as a bare `Check` is recorded nowhere in the analysis manager, and neither is a function obligation today. There are two places the record could live (vault report §5.4):

- (a) a new record in the manager, keyed by the application;
- (b) the application's own result: every `ObligationEvidence` gains `check: Evidence`, and the result gains `evidence: Evidence`, the `all` over its obligations. The manager keeps recording executions only for v6 contracts.

The recommendation is (b). It stays in 1A's files, while (a) needs `analysis-manager.ts`, which phase 3 (3B, S2) restructures. It loses nothing, since the manager records nothing for function obligations now. And it keeps what phase 0's B and C cells showed a bare differential lacks: a v6 execution *enforces* the correspondence requirement (vault §5.4), and under (b) contracts stay contracts. Today's `evidence` field and `status: 'pending'` stay, so the tests that read them pass unchanged.

**5. An `Outcome` per application, with `orThrow`.** The runner's internal generator returns a value where it throws today. The two existing drivers keep their signatures by throwing the same error from the value:

```ts
// passes/outcome.ts (proposal; names provisional)
type Outcome<S, Out = S> =
  | { status: 'accepted' | 'unchanged'; result: TransformationResult<S, Out>; evidence: Evidence }
  | { status: 'ineligible'; reason: string; evidence: Evidence; error: PassError }
  | { status: 'rejected'; candidate: Artifact<Out>; evidence: Evidence; error: PassError }
  | { status: 'undecided'; candidate: Artifact<Out>; evidence: Evidence;
      result?: TransformationResult<S, Out>; error?: PassError };      // result present when owed (pending)
function orThrow<S, Out>(o: Outcome<S, Out>): TransformationResult<S, Out>;
// passes/transformation.ts (proposal)
function* runApplication(t, before, options): Steps<Outcome<…>>;     // the runner, as values
function* runTransformation(t, before, options) { return orThrow(yield* runApplication(t, before, options)); }
function applyOutcome(t, before, options): Promise<Outcome<…>>;      // new drivers
function applyOutcomeSync(t, before, options): Outcome<…>;
```

`orThrow` rethrows the exact `PassError` of today (code, message, `evidence`, `cause`), because callers read all four (`tensor/cuda-contract.ts:391` reads `thrown.cause`; tests match messages); carrying the error in the outcome makes that exact. The mapping from today's exits:

| Today's exit (`transformation.ts`) | Outcome | Evidence |
|---|---|---|
| `refuse` in requires or eligible, `'illegal'` (`:370-384`) | `ineligible` | `declared(id, 'unknown', reason)` |
| no operations, or same revision (`:437-440`, `:452-453`) | `unchanged` | `declared(id, 'holds', 'unchanged')` |
| `pending` (`:462-478`) | `undecided`, with `result` | each ensures `unknown/declared`, reason `owed: <reason>` |
| contract rejected (`:525-536`) | `rejected` or `undecided` by the contract's evidence | `contractCheck`'s evidence |
| function check `ok: false` (`:539-541`) | `rejected` if its verdict is `fails`, `undecided` if `unknown` | `fromCheckResult` |
| `preserveViolated` (`:568-571`) | `rejected` | claim `preserves:<analysis>`, `fails`, strength a decision point |
| `undeclaredWrite`, `badResult`, a store refusal | still thrown: faults | — |

Note the fifth row: an all-inconclusive differential is `undecided` as a value, and `orThrow` still throws `contractRejected` for it, exactly as today. Changing what callers *do* with `undecided` is 1C's and 1D's work, not 1A's.

**The publication handle, so a v6 contract is a `Check`.** The runner builds one `Application` per application, the way the spike's chain builds one per step (`strategy/chain.ts:213-232`): `before`, `candidate`, `origin` (today `inputs.origin`), the relation normalized by `relationOf(t.relation, observe)` (`relation.ts:49-55`), the correspondence, `params`, `inputs`, the `needs` facts it already computed (`transformation.ts:361-367`), the manager, `cross`, `ports` and a fresh `Publication`. Every obligation, of either form, then runs as a `Check` on it. The contract path (`:502-537`) becomes `contractCheck(e).run(app)`. `publishAccepted` (`define-pass.ts:331-356`) then takes the publication (anything with `commit()` and `rollback(reason)`) instead of a `PreparedTransformation`, which removes the fake one in `strategy/chain.ts:276-280` once 2A uses it. The port restriction moves out of `contractCheck` into one helper both use. Keep the one-contract-per-application rule (`:335-337`) in phase 1: the publication could hold several, but lifting the limit is a behaviour change no lane has asked for.

### 4.4 Acceptance

- The common acceptance of section 3.2, with the baselines unchanged and every existing test passing unedited.
- `tests/framework/c0-laws.test.mjs` passes unchanged (its nine law tests import `dist/framework/check/index.js`, `relation.js` and `strategy/index.js`; none of these names may change).
- `tests/typed/backend-chain.test.mjs` and `tests/tensor/chain.test.mjs` (the spike's) pass unchanged.
- New tests: the three strength rows of `all`; `firstDecided` monotone over the graded order under the precondition; each of the five statuses from `applyOutcome` on a toy same-IR transformation; `orThrow` throwing an error equal in code, message, `evidence` and `cause` to `applyTransformation`'s on every non-accepted case; a function obligation's `Evidence` in `obligations` and `result.evidence`; a differential's `counts` in unit `case`.

### 4.5 Decision points

| # | Question | Options | Recommendation |
|---|---|---|---|
| 1A-1 | Where an obligation's record lives (correction 4) | (a) the manager; (b) the result | (b) in phase 1; (a) with 3B, if the certificate turns out not to be enough |
| 1A-2 | Where `Outcome` lives, and the chain's | (i) `passes/outcome.ts`, and chain.ts keeps its own until 2A; (ii) 1A also redefines chain.ts's `Outcome` as the application's plus `certificate` | (i): no other wave 1 lane touches `strategy/`, so (ii) is safe, but 2A rewrites `chain.ts` anyway. Accept two exported `Outcome` types for one phase and say so in both doc comments |
| 1A-3 | Names of the new drivers | `applyOutcome`/`applyOutcomeSync`; or reuse `run` | not `run`: it is the chain's (`strategy/chain.ts:447`); the design's `run` for both is 5B's |
| 1A-4 | Strength of a differential's `fails` | always `sampled`; or `proved` when the comparison declares itself sound | `sampled` in phase 1 (no behaviour change); a spec field for soundness is 1C's, for the `running` rule |
| 1A-5 | Strength of preservation evidence | recompute-and-compare `proved`; a transfer by its rule's method | as stated; it is reported, never gates |
| 1A-6 | `verifyTransformationSteps` returning the rejected execution (spike report §4, item 3) | do it now (edits `analysis-manager.ts`); keep `contractCheck`'s `invocationId` lookup | keep the lookup; leave the manager to 3B |
| 1A-7 | A declared strength on `Check` so `firstDecided` can assert strongest-first | add `strength?: Strength` to `Check`; or document only | document only; add it when a client needs the assertion |

### 4.6 Files

Owned: `src/framework/check/evidence.ts`, `application.ts`, `index.ts`; `src/framework/contracts/differential.ts` (result types, `tally`, the invariant's `result`); `src/framework/contracts/types.ts` (`CheckResult` only); `src/framework/passes/transformation.ts`; `src/framework/passes/define-pass.ts` (`publishAccepted`, `PassResult`, `discardEvidence`). New: `src/framework/passes/outcome.ts`, `tests/framework/c1-evidence.test.mjs`. Not to be touched: `strategy/`, `analysis-manager.ts`, `typed/backend/chain.ts`, `tensor/chain.ts`. Two of these import `check/` (`typed/backend/chain.ts:19-20`, `strategy/chain.ts:38-39`), so 1A renames nothing in it.

Three names 1A works with already exist twice in the framework. `Check` is also a value in `contracts/definitions.ts:300` (a `ValueType<CheckResult>`, re-exported by `contracts/index.ts`). `Evidence` is also an interface in `strategy/ir.ts:186` (a plan node's `{ label, data }`). `Relation` is both the string `'exact' | 'tolerance'` of `transformation.ts:71` and the object of `relation.ts:17-19`, so the runner imports the second under an alias. No barrel re-exports both of a pair, so nothing fails to compile; 1A must not add `check/` to the `contracts/` or `strategy/` barrels.

One side effect to expect: a property fact's id is a fingerprint that includes the property check's `CheckResult` (`analysis-manager.ts:1058-1064`). A `CheckResult` built by `checkResult` carries `verdict`, so a fact whose result comes from a framework constructor gets a new id. Fact ids are not in the baselines.

## 5. Lane 4A′: a rewrite driver in `stdlib/term`

### 5.1 The problem

`stdlib/term/terms.ts` rewrites one node: it reads a term through a `Signature` (`:25-40`), finds the first matching rule (`firstMatch`, `:94-109`), and builds a template's replacement (`instantiate`, `:127-140`). It has no driver that rewrites *everywhere in a term*, so Tix writes that loop four times, each as a `mapExpr` callback:

| Copy | Where | Rules | Right-hand side |
|---|---|---|---|
| `rewriteWith` (split-sum) | `src/tensor/passes.ts:104-111` | one, with a guard | a function |
| `inline`'s substitution | `:176-182` | one per producer, no guard | a function |
| `contractExpr` | `:310-317` | three | a template or a function |
| `split` (split-k, split-max) | `src/tensor/split-k.ts:106-131`, loop at `:116-122` | one, with a guard; counts sites and detects nested splits | a function |

`mapExpr` (`src/tensor/model.ts:53-57`) rewrites an operation's arguments and a reduction's body first, then applies the callback once to the node.

The fourth copy needs the Tix term signature `exprSig`, which `passes.ts:37-60` does not export, so `split-k.ts:38-61` holds a copy. The copy is not identical: `passes.ts:43` names a fused sum `reduce:sum:fused` (T11's change, so that rules over `reduce:sum` leave the fused mark alone), and `split-k.ts:45` still names it `reduce:sum`.

### 5.2 The theory

Rewriting with a strategy separates *which rule* from *where and how often* (Visser, Benaissa, Tolmach, ICFP 1998). The four loops implement one strategy, Stratego's `bottomup(try(s))` with `s` = "the first rule of the table that matches here": children before parents, the rules tried once per node, and a rewrite's output not revisited. It is not `innermost`, which revisits results until no rule applies. The driver must say which it is, because a rule whose output matches its own pattern loops under `innermost` and not under `bottomup`. Split-sum's output contains a new `reduce:sum`; only its guard (the extent must be `dim`) would stop `innermost` from splitting it again.

A concrete instance, with the contract rules (`passes.ts:288-308`) on `a*b + c*d`. The children `a*b` and `c*d` are visited first, and no rule's root is `*`. Then the `+` node: the first rule, `+(*(x, y), z)`, matches with `x = a`, `y = b`, `z = c*d`, so the result is `fma(a, b, c*d)`. The second rule (`+(z, *(x, y))`) also matches, but `firstMatch` takes the table's first. The driver must keep that order. No baseline runs `contract`, which is in no default pipeline (`passes.ts:321-324`), so `tests/tensor/fma.test.mjs` is what pins its output.

### 5.3 Design (proposal)

```ts
// src/stdlib/term/rewrite.ts (proposal)
export interface Rebuild<T> {
  /** `t` with its children replaced, in `sig.args` order; the domain's constructor. */
  withArgs(t: T, args: readonly T[]): T;
}
export interface RewriteOptions<T, G, C> {
  readonly holds?: (g: G, b: Bindings<T>, t: T) => boolean;   // default: every guard holds
  readonly build?: Build<T, C, T>;                             // needed when a rule's rhs is a template
  readonly onRewrite?: (m: RuleMatch<T, G, C>, from: T, to: T) => void;   // split-k counts its sites
}
/** Children first, then the first matching rule once at the node; a rewritten node is not revisited. */
export function rewriteBottomUp<T, G, C>(
  sig: Signature<T>, rebuild: Rebuild<T>, index: RuleIndex<G, C, T>, t: T, options?: RewriteOptions<T, G, C>,
): T;
```

`withArgs` is an argument, not a `Signature` method, because the module says building is a callback, not a signature method (`terms.ts:9-11`). For Tix it is two lines: an `op` takes new `args`, a `reduce` its one child as `body`, anything else is a leaf. `exprSig` and that `Rebuild` are exported from `src/tensor/passes.ts`, which `split-k.ts` already imports (`:30`). Each call site shrinks to a rule index and one call; `split-k`'s site count becomes an `onRewrite` counter, and its nested-split detection (`:119-120`), which reads nodes that did *not* match, becomes a `visit` over the input.

**The fused sums: what adopting the shared signature changes.** Probe `scripts/02-split-k-after-contract.mjs` applies `contract` and then `split-k` (width 4) to three corpus programs:

```text
{"program":"matmul","contracted":{"sums":1,"fused":1,"split":0},"splitChanged":true,"afterSplit":{"sums":2,"fused":0,"split":2}}
{"program":"mlp","contracted":{"sums":2,"fused":2,"split":0},"splitChanged":true,"afterSplit":{"sums":4,"fused":0,"split":4}}
{"program":"attention","contracted":{"sums":3,"fused":2,"split":0},"splitChanged":true,"afterSplit":{"sums":6,"fused":0,"split":6}}
```

Today `split-k` splits a fused sum and silently drops the mark: its signature does not see it, and its right-hand side builds a fresh `reduce` (`split-k.ts:91-101`). The running-rule gate accepts the result. With the exported `exprSig`, `split-k` would not match a fused sum at all. No baseline or test applies `split-k` after `contract`, so both pass acceptance, and a refactor lane must not choose silently (decision 4A-1).

### 5.4 What of design 6.2's 4A remains

Design 6.2's 4A row moved polynomial normal forms out of `typed/rules/decide.ts`. J1 did it: `src/stdlib/term/poly.ts` reads any term through a `Signature`, with `decide.ts` as one client (`:20-27`, `polynomial` at `:61-74`) and the RV32 selection validator as the second (`typed/backend/symbolic.ts:35`). The shift-amount congruence (`decide.ts:108-126`) reads Typed's rule shape and uses `polyModulo`; it is the verifier's method, not library code. Nothing is left to move. One leftover falls to 4A′: `poly.ts` is neither exported from `src/stdlib/index.ts` nor named in its "What exists now" comment (`:11-27`).

### 5.5 Acceptance

- The common acceptance. The baselines record CUDA sources and `optimizeTix` revisions for `['inline']` and `['inline', 'split-sum']`, which exercise two of the four loops; `tests/tensor/fma.test.mjs` and `tests/tensor/split-k.test.mjs` exercise the other two.
- `tests/stdlib/rewrite.test.mjs`: the driver on a toy signature (children first; the first rule wins; a rewritten node is not revisited; a template right-hand side without `build` is refused); `tests/stdlib/layering.test.mjs` still passes (the new module imports only `term/`).
- The four loops are gone from `src/tensor/`, and `split-k.ts` has no copy of the signature.

### 5.6 Decision points

| # | Question | Options | Recommendation |
|---|---|---|---|
| 4A-1 | `split-k` on a fused sum | (a) keep today's behaviour exactly: `split-k` also matches `reduce:sum:fused` and drops the mark; (b) adopt the shared signature: `split-k` leaves fused sums alone; (c) split and keep the mark on the inner sum | (a) in this lane, with a test pinning it and a line in the report; (b) or (c) is a semantic choice for the T10/T11 follow-up in 2C |
| 4A-2 | Whether the driver keeps node identity when no child changed | rebuild only on change; or always, as `mapExpr` does | rebuild only on change: artifacts are hashed by content, so the output's revision is the same either way |
| 4A-3 | Where `exprSig` lives | export from `passes.ts`; or a new `tensor/terms.ts` | `passes.ts`: `split-k.ts` already imports `tixMeaning` from it |

### 5.7 Files

Owned: `src/tensor/passes.ts`, `src/tensor/split-k.ts`. New: `src/stdlib/term/rewrite.ts`, `tests/stdlib/rewrite.test.mjs`. Shared: export lines in `src/stdlib/index.ts`. The library's admission rule (`stdlib/index.ts:4-5`) asks for two clients; here they are two modules of one domain, the reading the library already accepted for liveness (design 6.1). Typed's rule visitor (`typed/rules/compile.ts`) runs inside Typed's transaction and allocates ids, so it is not a client of this driver.

## 6. Lane 4B: SCC and one call graph

### 6.1 The problem

Two kinds of graph code are copied in Typed. Block frequencies (`src/typed/backend/frequency.ts`) carry their own Tarjan SCC (`components`, `:53-103`) and their own reverse postorder (`:131-152`). And the *call graph*, which function calls which, is computed four times:

| Copy | Where | How it finds callees |
|---|---|---|
| `cyclic` (inline) | `src/typed/inline.ts:91-122` | walks each statement's value trees (`stmtValues`: `value`, `cond`, `addr`) through `args` |
| `dfe`'s `callees` | `src/typed/passes.ts:978-994` | the same walk, written out |
| `callGraph` | `src/typed/mutate.ts:415-436` | the same walk |
| `calleesOf` | `src/typed/parts.ts:121-131` | scans every value record of a function part, cached per part |

Around them sit four reachability walks: `dfe`'s from its roots (`passes.ts:995-998`), `mutate.ts`'s `affected` (callers, transitively, `:442-455`) and `closure` (`:648-656`), and `parts.ts`'s `closureOf` (`:138-151`). Inline also counts call sites with the same tree walk (`inline.ts:440-450`), a fifth copy the design does not count. Inline's `cyclic` runs, for each function, a search from its callees for a way back: quadratic, and exactly "its strongly connected component is a cycle".

### 6.2 The theory

A strongly connected component is a maximal set of nodes each reachable from every other. Tarjan's algorithm (SIAM J. Computing 1(2), 1972) finds all of them in one depth-first search, in linear time, emitting a component when its root's low-link equals its index. A component is a *cycle* when it has more than one node or a self-edge, and that flag is what both clients need: frequencies to tell "stays in the loop" from "leaves it" (SCCs, not natural loops, because a rotated loop can be irreducible, `frequency.ts:12`), and inline to refuse callees in a call-graph cycle.

### 6.3 Is one call graph the same graph?

The three walks start from statements, while `calleesOf` scans every value record, so they could differ if a function held a `call` value no statement reaches. Probe `scripts/01-call-graphs.mjs` compares `mutate.ts`'s `callGraph` (which equals the other two walks line for line) with `calleesOf` per function, on all 50 corpus projects at r0 and after every pass of the `O2` and `speed` pipelines (applied without the meaning check):

```text
O2:    850 program states (r0, then after each pass), 2295 function graphs, 0 differences
speed: 1350 program states, 3645 function graphs, 0 differences
```

On the corpus the four copies agree, so the cheaper definition, "the callees of `f` are the names in `f`'s `call` value records", can be the one. The probe does not prove that no pass leaves an orphan value; the baselines are the guard.

### 6.4 Design (proposal)

```ts
// src/stdlib/graph/scc.ts (proposal)
export interface Components<N> {
  readonly component: ReadonlyMap<N, number>;   // component index per node, in Tarjan's completion order
  readonly members: readonly (readonly N[])[];
  readonly cyclic: readonly boolean[];           // more than one node, or a self-edge
}
/** Over every node (not only those reachable from an entry), roots taken in `nodes` order. */
export function stronglyConnected<N>(graph: Pick<Digraph<N>, 'nodes' | 'succ'>): Components<N>;
```

The input is the library's `Digraph` without `entry` (`stdlib/graph/digraph.ts:10-16`): SCC covers the whole graph, and frequencies start it from every block (`frequency.ts:62`). The iterative `components` moves as it is.

In `typed/parts.ts`, one call graph (domain code, since it reads Typed's `call` values):

```ts
export function callGraph(v: TypedBlocks): ReadonlyMap<string, readonly string[]>;   // from calleesOf, in fnOrder
```

Clients, with what each becomes:

- `frequency.ts`: `stronglyConnected` for the cycle test, and `depthFirst(...).rpo` (`stdlib/graph/orders.ts:26-48`) for its reverse postorder: the same explicit-stack walk in the same successor order. Frequencies decide block layout (`select.ts:785`) and coalescing (`steps.ts:139`, `variants.ts:38`), so the baselines' image hashes check this move.
- `inline.ts`: `cyclic` becomes the cycle flags of `stronglyConnected` over `callGraph(before.value)`; its `Store` is made from `before.value` (`inline.ts:429-432`).
- `passes.ts` `dfe`: `callGraph(before.value)` and one reachability walk.
- `mutate.ts`: `callGraph(st)` keeps its exported signature, because `affected` and `closure` take a `Store` and tools call them (`tools/mutation-classify.mjs:71`, `tools/mutation-score-candela.mjs:151`). Its body reads the same definition from the store's value records.

### 6.5 Acceptance

- The common acceptance, with special attention to the baselines' image hashes (frequencies) and the tests that call these functions, `tests/typed/mutate.test.mjs` and `tests/typed/meaning-memo.test.mjs`.
- `tests/stdlib/scc.test.mjs`: components and cycle flags on small graphs, including a self-loop, an unreachable cycle, and an irreducible loop; the result equals the old `components` on every corpus function's block graph (a test or a probe).
- One definition of "callees of a function" in `parts.ts`; the three tree walks are gone.

### 6.6 Decision points

| # | Question | Options | Recommendation |
|---|---|---|---|
| 4B-1 | Inline's call-site counter (`inline.ts:440-450`) | fold into the value scan; leave | leave unless a probe shows equal counts: the probe compared sets, not multiplicities |
| 4B-2 | A reachability function in `stdlib/graph` for the four walks | `reachableFrom(roots, succ)`; leave the loops | add it only if two of the four become one-liners with it; reachability is a named algorithm, so it passes the admission rule |
| 4B-3 | `mutate.ts`'s `Store` variant of the call graph | read value records of the store; or require a frozen value | read the store's records. `ValueRec.fn` (`model.ts:168-173`) holds the function's record id, not its name; `partsOf` maps one to the other through `fns[name].id` (`parts.ts:60-62`), and a store variant must do the same through `st.fns` |

### 6.7 Files

Owned: `src/typed/backend/frequency.ts`, `src/typed/parts.ts`, `src/typed/inline.ts`, `src/typed/passes.ts` (`dfe` only), `src/typed/mutate.ts` (the three call-graph functions only). New: `src/stdlib/graph/scc.ts`, `tests/stdlib/scc.test.mjs`. Shared: export lines in `src/stdlib/index.ts`. `typed/mutate.ts` is also in 1B's set (wave 2), so 1B starts from 4B's merge.

## 7. Lanes 4C and 4D

### 7.1 Lane 4C: the error bound

**The problem.** `src/tensor/error-bound.ts` (115 lines) gives, for an expression's value in higher precision, a number `e` such that every binary32 evaluation of it is within `e`. Its header calls it "a candidate for src/stdlib/num once a second client exists" (`:12`); its one import is the type `Op` (`:14`); T11 added `fmaBound` and `fusedSumBound` (`:86-115`). D4 (a working default, design 13) counts round 7's tensor-core lane, which needs the rules for another format, as the second client.

**The theory.** The model is Higham's (*Accuracy and Stability of Numerical Algorithms*, 2nd ed., 2002, §2.2): `fl(x op y) = (x op y)(1 + δ) + η` with `|δ| ≤ u`, `|η| ≤ η_min`, and `η = 0` for addition and subtraction. Each rule bounds the propagated error exactly and adds one rounding; a sum of `n` terms in any order is within `γ(n−1)` times the sum of magnitudes, `γ(k) = ku/(1−ku)` (§4.2, eq. 4.4). An infinite bound means "no claim". The format enters in exactly four places: the unit roundoff `u`, the absolute error of a subnormal result `η`, the largest finite value (the overflow test in `claim`, `:28-30`), and the rounding of a constant to the format (`constantBound`, `:36-38`, which calls `Math.fround`).

**Today's code.** `U`, `ETA`, `FLT_MAX` at `:22-25`; `claim` and `rounded` at `:28-34`; `constantBound` `:36-38`; `opBound` `:40-74`; `sumBound` `:80-85`; `fmaBound` `:91-101`; `fusedSumBound` `:109-115`. The tree walk that calls them is `scalar` in `src/tensor/evaluate.ts:81-171`, run per element by the statement loop at `:172` (calls at `:85`, `:88`, `:112`, `:123`, `:160-167`). Tests import `U`, `ETA`, `constantBound`, `opBound`, `sumBound`, `fmaBound` and `fusedSumBound` from `dist/tensor/error-bound.js` (`tests/tensor/tolerance.test.mjs:9`, `tests/tensor/fma.test.mjs:11`). The exact binary32 `fma` is already in `src/stdlib/num/fma.ts`, exported from the barrel (`stdlib/index.ts:47`), so the design's "`fma` into `stdlib/num/binary32.ts`" is done.

**Design (proposal).**

```ts
// src/stdlib/num/error-bound.ts (proposal)
export interface FloatFormat {
  readonly u: number;               // unit roundoff
  readonly eta: number;             // the rounding error of a result in the subnormal range
  readonly max: number;             // the largest finite value
  round(x: number): number;         // x rounded to the format (binary32: Math.fround)
}
export const BINARY32: FloatFormat;  // { u: 2**-24, eta: 2**-150, max: (2 - 2**-23) * 2**127, round: Math.fround }
export type BoundOp = '+' | '-' | '*' | '/' | 'neg' | 'max' | 'min' | 'exp' | 'log' | 'sqrt' | 'tanh';
export function constantBound(f: FloatFormat, c: number): number;
export function opBound(f: FloatFormat, op: BoundOp, a: number, ea: number, b: number, eb: number, y: number): number;
export function sumBound(f: FloatFormat, n: number, magnitudes: number, errors: number): number;
export function fmaBound(f: FloatFormat, a, ea, b, eb, c, ec, y): number;
export function fusedSumBound(f: FloatFormat, n: number, magnitudes: number, errors: number): number;
```

`src/tensor/error-bound.ts` stays, as a binding of the library to Tix's checking format. It keeps every name the tests import, with the same values and signatures:

```ts
// src/tensor/error-bound.ts (proposal)
export const U = 2 ** -24 * (1 + 2 ** -26);        // widened: see the comment kept from :16-21
export const ETA = 2 ** -150, FLT_MAX = (2 - 2 ** -23) * 2 ** 127;
const CHECKING: FloatFormat = { u: U, eta: ETA, max: FLT_MAX, round: Math.fround };
export const opBound = (op: Exclude<Op, 'fma'>, a, ea, b, eb, y) => lib.opBound(CHECKING, op, a, ea, b, eb, y);
// ... constantBound, sumBound, fmaBound, fusedSumBound likewise
```

Then `evaluate.ts` does not change ("the tree walk stays"), which keeps 4C out of a file 1C and 2C will want.

This corrects the design's sketch twice. `{ u, eta, max }` is not enough, because `constantBound` rounds a constant to the format, so the format needs `round`. And the checker's `U` is not binary32's unit roundoff: it is widened by `2^-26` because the reference is binary64, the target's `exp`, `log` and `tanh` are within one ulp, and the bound is computed in binary64 (`:16-21`). Those are properties of Tix's checking setup, so the library's `BINARY32` holds the plain `2^-24` and Tix passes its widened value.

**Acceptance.** The common acceptance; `tests/tensor/tolerance.test.mjs` and `fma.test.mjs` unchanged; `tests/stdlib/error-bound.test.mjs` shows the library under Tix's format returns the old functions' doubles on generated operands (`Object.is`), and `BINARY32` differs from that format only in `u`; `tests/stdlib/layering.test.mjs` passes.

**Decision points.** 4C-1: a library helper for the widening, or Tix's format written by hand with its comment (recommended). 4C-2: the per-product propagation inline in `evaluate.ts:142` (`opBound`'s `*` rule before rounding) as a library function: not in this lane, since it edits `evaluate.ts`. 4C-3: the binding adds a call level to a per-element path; report a timing of `tests/tensor/tolerance.test.mjs` before and after.

**Files.** Owned: `src/tensor/error-bound.ts`. New: `src/stdlib/num/error-bound.ts`, `tests/stdlib/error-bound.test.mjs`. Shared: export lines in `src/stdlib/index.ts`.

### 7.2 Lane 4D: solver statuses

**The problem.** The library's two fixpoint solvers report an unfinished run differently. `solve` (`src/stdlib/flow/solve.ts:78-169`), the worklist solver over a flow graph, throws `DataflowError('noFixpoint')` when it exceeds its iteration or round limit (`:140-141`, `:151-152`). `solveFor` (`solve-for.ts:31-80`), the demand-driven solver SCCP uses, returns `status: 'exhausted'` when its budget runs out (`:51`, `:56`). The design reads both as the same `unknown` (4.3) and asks both to return a status.

**The premise, checked.** The design says SCCP ignores `solveFor`'s status (`typed/sccp.ts:152`). It does, but there it cannot be `exhausted`: SCCP passes `{ evaluations: Infinity }` (`sccp.ts:152`) over a finite-height flat lattice, so the solver always reaches `stable`. Reading it is an assertion, not a fix. The real behavioural surface is `solve`'s throw, and no test exercises it: the tests check `noWidening` and `badGraph` (`tests/stdlib/solve.test.mjs:105-106`, `:163-168`; `tests/framework/ext-e4.test.mjs:89`) and never `noFixpoint`.

**Today's callers of `solve`.** `src/framework/dataflow/analysis.ts:122-132` (every analysis written with `dataflow(...)`: Typed's liveness, reaching definitions and ranges, `typed/analyses.ts:365`, `:422`, `:579`), `src/stdlib/flow/liveness.ts:89`, `src/typed/backend/equations.ts:463-476` (the register-allocation validator, with `maxIterations: 100 * blocks.length + 1000`), and two test files. `framework/dataflow/solver.ts` is a re-export shim and needs no edit. The workbench maps the code `noFixpoint` to a hint (`workbench/base.ts:183`), so the code's name must survive.

**Design (proposal).**

```ts
// src/stdlib/flow/solve.ts (proposal)
export type SolveStatus = 'stable' | 'exhausted';       // solve-for.ts imports it
export interface Solution<V> { ...; readonly status: SolveStatus; readonly reason?: string }
export function solve<V>(graph: FlowGraph, options: SolveOptions<V>): Solution<V>;   // exhaustion is a value
/** The solution if stable; else DataflowError('noFixpoint', reason), today's behaviour for a caller that needs it. */
export function stable<V>(s: Solution<V>): Solution<V>;
```

`noWidening` and `badGraph` stay thrown: they are faults in the caller's input, not a run that did not decide. The three in-repository callers wrap their call in `stable(...)`, so a non-converging analysis still fails loudly and is never recorded as a fact. That matters most in `dataflow/analysis.ts`: a partial solution recorded as an analysis would be an unsound fact. SCCP reads `solution.status` and throws if it is ever `exhausted`, with a comment saying why it cannot be.

**Acceptance.** The common acceptance; `tests/stdlib/solve-status.test.mjs` on a graph with a loop and a `maxIterations` (or `maxRounds`) below what it needs, for both strategies: `solve` returns `exhausted` with partial facts, and `stable` throws `DataflowError` with code `noFixpoint` and today's message.

**Decision points.** 4D-1: whether `solve` returns a status by default (the design) or keeps throwing and takes an option to return one; recommendation, return by default, since there are three callers and all are in this lane. 4D-2: whether `solveFor`'s `Solution` (exported from the barrel as `LocalSolution`, `stdlib/index.ts:79`) and `solve`'s share more than the status type; recommendation, only the status: design 3.4 found that they are different shapes.

**Files.** Owned: `src/stdlib/flow/solve.ts`, `solve-for.ts`, `liveness.ts`; `src/framework/dataflow/analysis.ts`; `src/typed/backend/equations.ts`; `src/typed/sccp.ts`. New: `tests/stdlib/solve-status.test.mjs`. Shared: export lines in `src/stdlib/index.ts`. `typed/sccp.ts` is also in 1D's set (wave 3), and `dataflow/analysis.ts` is the only framework file a library lane edits. 1A does not touch it.

## 8. The later waves, for planning

### 8.1 1B: Typed adopts (wave 2, after 1A and 4B)

1B replaces Typed's own vocabularies with `Evidence`. The rule verifier has `MethodResult` verdicts `'pass' | 'fail' | 'n/a'` (`typed/rules/verify.ts:59`) and a five-valued `Strength` (`:74`); under D2, `reduced-width+argument` becomes `proved` with the width argument as a premise. `verifyAlgebraRule` (`decide.ts:132-144`) is a hand-written `firstDecided`. `rv32.equations` and `rv32.decodes` become `proved`. `Program.check` and `mutate.ts`'s `compareOn` (`:586`) use the differential's tally. J1's sampled fallback repeats `firstDisagreement`'s loop, which is in `typed/backend/steps.ts:1016` (the design places it in `mutate.ts`); the spike's `symbolicSelection` (`typed/backend/chain.ts`) shows the replacement, `byParts(firstDecided(symbolic, sampled))`. The `selectedWith` `WeakMap` (`steps.ts:684`) goes once checks receive `Application.facts`. Files: `typed/rules/verify.ts`, `decide.ts`, `typed/program.ts`, `typed/mutate.ts`, `typed/backend/steps.ts`.

### 8.2 1C: Tix adopts, with D5 (wave 2, after 1A and 4A′)

Tix's meaning gate (`tensor/contract.ts:166-205`) has its own `Verdict` (`:32`: `agree | differ | inconclusive`). Under the `running` rule an element with an infinite bound is `inconclusive` (`:41-45`), and the comparison counts it as agreeing, since only `differ` fails (`:144`); "no conclusive case" is a rejection (`:180`). D5 (recommended, not confirmed by the user) makes both `unknown`, so the application is `undecided`. The GPU check that cannot run is a rejection today (`tensor/cuda-contract.ts:391-402`) and becomes `undecided`. `optimizeTix` (`tensor/index.ts:43-73`) drops the evidence and should return each step's.

The design puts the two pinned tests D5 changes in `tests/tensor/passes.test.mjs`, which has no `running`-rule test. The "no conclusive case" rejection is pinned at `tests/tensor/tolerance.test.mjs:132-142` (the all-NaN program `(sum)/(x-x)`). The ill-conditioned F15 is at `:103-120`, and its `running` assertions (an acceptance and a decided rejection) need not change. 1C's brief should name the tests from a run under D5. `tixMeaning`, the obligation every Tix pass carries, lives in `tensor/passes.ts:197-205`, 4A′'s file. If 1C changes its result type, it starts from 4A′'s merge. Files: `tensor/contract.ts`, `cuda-contract.ts`, `index.ts`, and possibly `passes.ts` (`tixMeaning` only).

### 8.3 1D: consumers read `Outcome` (wave 3)

Three consumers dig a verdict out of the manager's records (`workbench/checked.ts:69-90`, `tensor/cuda-contract.ts:388-403`, `typed/program.ts:305-320`), and thirteen sites match a `PassError` code as a string: `typed/sccp.ts:246`, `typed/program.ts:381`, `typed/project.ts:152`, `workbench/checked.ts:69`, `workbench/programs.ts:729`, `typed/backend/steps.ts:931`, `:1087`, `:1109`, `:1237`, `tensor/cuda-contract.ts:391`, `tools/mutation-score.mjs:107`, `tools/audit-preservation.mjs:20`, and the framework's own `strategy/chain.ts:203`. The design's 1D file list (`workbench/checked.ts`, `workbench/programs.ts`, `typed/project.ts`, `typed/sccp.ts`) covers four of them. Four are in `steps.ts` and one in `program.ts` (1B's files), one in `cuda-contract.ts` (1C's), two in `tools/` (nobody's), and one in `strategy/` (2A's). Either 1B and 1C convert the matches in their files, or 1D runs after them and is given those lines; the second is simpler to brief. Every consumer prints verdict and strength together (design section 8: a sampled `holds` printed bare looks like a proof).

### 8.4 3A: runtime additions and renames (wave 2 or later)

3A gives the query runtime (`src/framework/core/runtime.ts`, 1,122 lines) a query body written as steps, and renames `Pass` (`core/types.ts:85`) to `QueryDefinition` and `Compiler` (`runtime.ts:99`) to `QueryRuntime` (D8). "One evaluation in flight per key", left unverified by design section 10, exists for tasks: `resolve` returns the pending promise of a task being computed (`runtime.ts:595-615`), so 3A confirms it covers the differential's `IN_FLIGHT` case rather than building it. The rename touches `analysis-manager.ts:3` (it imports `Compiler`) and three test files (`tests/framework/runtime.test.mjs`, `runtime-sync.test.mjs`, `runtime-review.test.mjs`), none in the design's 3A list. No wave 1 or wave 2 lane shares its files, so it can run in wave 2.

## 9. Findings that change a lane's scope or files

Each finding names its evidence; the sections above give the detail. **Blocking** ones must be settled in the lane's brief before launch.

1. **The four library lanes collide in `src/stdlib/index.ts`** (blocking: the coordinator picks the merge rule of section 3.3). Each adds a module the barrel exports, and the library's tests import the barrel (`tests/stdlib/solve.test.mjs:12`, `term.test.mjs:26`).
2. **1A needs `contracts/types.ts`**, where `CheckResult` is (`:26-30`).
3. **1A needs `passes/define-pass.ts`**: `publishAccepted` takes a `PreparedTransformation` (`:331-356`), which the spike had to fake (`strategy/chain.ts:276-280`); `PassError` and `PassResult` are there too.
4. **1A must keep `runTransformation` throwing.** `strategy/chain.ts:195-205` (2A's file) calls it with `pending` and catches `'illegal'`.
5. **1A must rename nothing in `check/`**: `typed/backend/chain.ts:19-20`, `strategy/chain.ts:38-39` and the law tests import it.
6. **Three name clashes around 1A**: `Check` (`contracts/definitions.ts:300`), `Evidence` (`strategy/ir.ts:186`), `Relation` (`transformation.ts:71` against `relation.ts:17-19`). Harmless until a barrel re-exports both of a pair.
7. **The `fails` row of `all` has no test** (`c0-laws.test.mjs:58-65` checks `holds` only); correction 2 of design 13.1 is untested.
8. **4A′'s shared `exprSig` changes `split-k` on fused sums** (blocking: decision 4A-1). Probe 02: after `contract`, `split-k` splits every fused sum and drops the mark (matmul 1 → 0, mlp 2 → 0, attention 2 → 0 fused sums), because `split-k.ts:45` lacks the `:fused` of `passes.ts:43`. No baseline or test covers the order.
9. **4A's normal-forms move is done** (`stdlib/term/poly.ts`, clients `decide.ts` and `typed/backend/symbolic.ts`). Left: the driver, `exprSig`, and exporting `poly.ts`.
10. **4B has five call walks, not four**: inline's call-site counter (`inline.ts:440-450`) is the fifth. Probe 01 found the four set-valued copies equal on 5,940 function graphs; multiplicities were not compared.
11. **4B: `mutate.ts`'s call-graph functions take a `Store`, and two tools call them** (`tools/mutation-classify.mjs:71`, `mutation-score-candela.mjs:151`), so "one call graph in `parts.ts`" needs a store variant.
12. **4C: the format needs `round`, and the checker's `u` is not the format's.** `constantBound` calls `Math.fround` (`tensor/error-bound.ts:37`); `U` is widened by `2^-26` (`:16-22`).
13. **4C: the `fma` move is done** (`stdlib/num/fma.ts`, exported at `stdlib/index.ts:47`).
14. **4D's SCCP premise is weaker than stated**: SCCP's budget is `Infinity` (`sccp.ts:152`), so `exhausted` cannot occur there. The real surface is `solve`'s throw, which no test exercises.
15. **4D needs three more files**: `framework/dataflow/analysis.ts:122`, `stdlib/flow/liveness.ts:89`, `typed/backend/equations.ts:463`.
16. **1D's file list misses nine of its thirteen sites**, which are in 1B's, 1C's and 2A's files and in `tools/` (section 8.3).
17. **1C's pinned tests are in `tests/tensor/tolerance.test.mjs`** (`:132-142`), not `passes.test.mjs`, which has no `running` test.
18. **Later waves start from wave 1 files**: 1B after 4B (`typed/mutate.ts`), 1C after 4A′ (`tixMeaning` in `tensor/passes.ts`), 1D after 4D (`typed/sccp.ts`).
19. **3A: in-flight deduplication already exists for tasks** (`runtime.ts:595-615`), and the rename touches `analysis-manager.ts:3` and three test files outside its list.
20. **No wave 1 lane depends on an unmerged lane.** The spike, J1, J2 and T11 are merged (design 13.1, 7.5). 4C rests on D4, a working default the user has not confirmed (vault report §6.2).

## 10. What was not verified

- **No proposal was built or compiled**; the API sketches are designs.
- **The suites and the baselines were not run** for this guide. Both probes ran against `dist/` as built at 17:20 on 2026-11-28, which no file under `src/` postdates (`find src -newer dist/tensor/split-k.js` is empty).
- **Call-site multiplicities** (finding 10): the probe compared callee sets only.
- **Frequency order**: that `depthFirst(...).rpo` equals `frequency.ts`'s reverse postorder was read from both (`orders.ts:26-48`, `frequency.ts:131-152`), not run.
- **Evidence shape in the manager's records**: no test was found that compares a `DifferentialEvidence` with a literal, but adding fields to it was not run against the suites; property fact ids will change (section 4.6).
- **D5's effect on F15** (section 8.2), and **the cost of 4C's binding**: neither measured.
- **Counts** (13 string matches, 42,244 lines) are from `grep` and `wc` at `e85d23b`, each match read to exclude comments. The literature is cited from standard sources, not re-checked.

## 11. References

**Design and records.** IRWB-079 design doc, sections 4.3, 4.5, 6.2, 7.1–7.2, 7.5, 13.1, 13.2. IRWB-081-A: `design/01-design-note.md`, `reference/02-report.md` (sections 2, 4, 6, 7), `reference/01-diary.md`. IRWB-080: `reference/03-report.md`, `reference/02-census.json`. Vault: `Projects/2026/11/28/PROJECT REPORT - IR Workbench - Consolidation Phase 0 - …` (sections 5, 6, 9).

**Probes** (this ticket's `scripts/`, run from the repository root after `npm run build`): `01-call-graphs.mjs [O2|speed]` with its two `.out.txt`; `02-split-k-after-contract.mjs` with its `.out.txt`.

**Where to start reading, per lane.** 1A: `src/framework/passes/transformation.ts:312-604`, then `src/framework/check/application.ts:211-288`. 4A′: `src/tensor/passes.ts:35-118`, then `src/stdlib/term/terms.ts:89-140`. 4B: `src/typed/backend/frequency.ts:53-168`, then `src/typed/parts.ts:121-151`. 4C: `src/tensor/error-bound.ts`, all of it. 4D: `src/stdlib/flow/solve.ts:78-169`.

**Literature.**

- S. C. Kleene. *Introduction to Metamathematics*. North-Holland, 1952 (§64, the strong three-valued connectives).
- A. Pnueli, M. Siegel, E. Singerman. Translation Validation. TACAS 1998. G. C. Necula. Translation Validation for an Optimizing Compiler. PLDI 2000.
- E. Visser, Z. Benaissa, A. Tolmach. Building Program Optimizers with Rewriting Strategies. ICFP 1998.
- R. E. Tarjan. Depth-first search and linear graph algorithms. SIAM J. Computing 1(2), 1972.
- N. J. Higham. *Accuracy and Stability of Numerical Algorithms*, 2nd ed. SIAM, 2002 (§2.2, §3.3, §4.2).
- C. Fecht, H. Seidl. A Faster Solver for General Systems of Equations. Science of Computer Programming 35(2), 1999 (the local solver behind `solveFor`).
