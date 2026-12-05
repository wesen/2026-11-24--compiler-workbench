---
Title: Diary
Ticket: IRWB-117
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Chronological diary of lane 5E-2 (IRWB-113 phase 5): the five paired v6 contracts replaced by differentialChecks, readers moved to tallyOf and the outcome's status, coverage dropped."
LastUpdated: 2026-11-30T18:20:00-05:00
WhatFor: "Reviewing how lane 5E-2 was done, step by step."
WhenToUse: "When reviewing or continuing IRWB-117."
---

# Diary: lane 5E-2

## Step 1: ticket, base measurements, design note

I read the brief, the phase 5 guide (sections 1-2, 7, 9, 10, 11), the IRWB-079 design (4.3, 4.5, 13.1, 14), the
5E-1 report, and the code of the five contracts and their readers. I created the ticket, measured the base, and
wrote the design note before changing any code.

### Prompt Context

The task, quoted once (from `ttmp/2026/11/27/IRWB-039--.../various/prompts/p5-e2/claude/IRWB-117.md`):

> Your task: lane 5E-2, the five paired v6 contracts deleted (guide section 7.3, with the changes below). [...]
> Replace the five `defineTransformation` blocks that only wrap a differential, `typed.optimization`
> (`typed/passes.ts`), its version 2 (`typed/cases-strong.ts`), `typed.lower-rv32` (`typed/backend/run.ts`),
> `rv32.select` (`typed/backend/steps.ts`) and `tensor.lower-cuda` (`tensor/cuda-contract.ts`), with
> `differentialCheck`s whose claim is the paired contract's id (decision 5E-4), each factory keeping its name. Move
> the eight readers of guide 7.3's table [...]. **The coverage requirement is dropped, not ported** [...] add one
> domain test asserting that [each IR type's entities appear in its adapter's projection] for BlocksIR→ImageIR,
> BlocksIR→Mach and Tix→CUDA. [...] **Also port** the blind review's one test [...] a check replays an invariant's
> memo [...]. **Tests:** the tests of guide 7.4 that read the manager's records for these five read the outcome
> instead [...]. Also fix `tools/candela-o2.mjs:55` [...] and `passes.test.mjs:26` [...].

### What I did

- Checked `git merge-base --is-ancestor p5w2-base HEAD` (succeeds) and that the guide exists in the worktree.
- `docmgr ticket create --ticket IRWB-117 ... --path-template "2026/11/28/{{TICKET}}--{{SLUG}}"`.
- Scripts: `01-suites.sh` (the five suites file by file, no `*-gpu`), `02-measures.sh` (c0-laws' two diagnostics
  and the lines), `03-barrel-names.mjs` (the framework names the domains import, against the barrel).
- Base numbers (`02-measures.base.out.txt`): framework declarations 379, public barrel 186; lines framework 12,921
  + typed 24,363 + tensor 5,336 = 42,620.
- Baselines at the base (`00-baselines-at-base.out.txt`): `no differences`.
- Barrel probe at the base (`03-barrel-names.base.out.txt`): 184 source names imported, 184 in the barrel, no
  drift either way; `contractCheck` is imported only by `backend/chain.ts`; `defineTransformation`,
  `TransformationDefinition` and `ContractError` are also imported by labs, so they stay.
- The design note `design/01-design-note-the-five-paired-contracts-deleted.md`.

### Why

The brief asks for the note first and committed first; the base numbers are needed for the before/after.

### What worked

The barrel probe reproduces the barrel exactly at the base (no drift), so after the change its two difference lists
are exactly the names this lane must add and remove.

### What didn't work

- `D=ttmp/2026/11/28/IRWB-079--*/design-doc/01-*.md; grep -n '^#' $D` failed under zsh (`No such file or
  directory`): the glob is not expanded in an assignment. Used `$(ls ...)`.

### What I learned

- The bridge's `contract` option is typed `TransformationDefinition` (`passes/bridge.ts:30`), outside this lane, so
  passing the check needs a cast at `strategies.ts` (proposed widening for 5B-3).
- A check refusal's `PassError` message is the evidence's reason, not "`Pass X output rejected: ...`"; a contract
  refusal had the latter. Tests matching the old text change.

### What was tricky

`c5-obligations.test.mjs` test 2 compares the check with `P.optimizationContract`, which after this lane is the
check itself: the reference contract must be rebuilt inline in the test to keep the comparison meaningful.

### What warrants a second pair of eyes

The design note's section 2: the claim and version of each check, and that `app.origin` is the value the contract's
`origin` port received.

### Code review instructions

Read the design note; nothing in `src/` changed in this step.

## Step 2: the five sites and the readers

I replaced the five paired contracts with `differentialCheck`s and moved their readers, then built and ran the
baselines before touching any test.

### What I did

- `typed/passes.ts`, `typed/cases-strong.ts`: `optimizationContract` and `strongOptimizationContract` return
  `differentialCheck(meaningKept…(params), app => ({ origin: app.origin as Artifact<TypedBlocks>, candidate:
  app.candidate }), { claim: 'typed.optimization' })`. The cast is the brief's type note: `app.origin` is
  `Artifact<unknown>` on every `Application`, whatever its type parameters, so annotating the parameter cannot fix
  it; the cast at the binding is the smallest annotation that type-checks.
- `typed/backend/run.ts`: `loweringContract` is the check of `imageAgrees(params)` on `program: app.before, image:
  app.candidate`, claim `typed.lower-rv32`.
- `typed/backend/steps.ts`: `selectionContract` is the check of `rv32.mach-agrees` on `program`, `mach`, claim
  `rv32.select`; `machAgrees` takes `differentialSpec(selectionContract(check).invariant)`; the select step's
  `bind` (contract ports only) is gone.
- `typed/backend/compile.ts`: `ensures: [loweringContract(check)]`; its `bind` is gone.
- `typed/backend/chain.ts`: the spanning check is `{ establishes, ...loweringContract(o.check) }` (the
  `contractCheck`, its `bind` and its `covers` correspondence go, with `makeCorrespondence` and `coverEntries`);
  `rejection` names the check `tallyOf(evidence)?.invariant ?? o.refused?.id ?? stepId`.
- `typed/strategies.ts:120`: `contract: contract as never`, with a comment: the bridge's option is typed
  `TransformationDefinition` (`passes/bridge.ts:30`, not this lane's file) and puts it among `ensures`.
- `tensor/cuda-contract.ts`: the contract block, the two contract-only port types `Fuse` and `Split`, `tallyOf` and
  `byCause` go; the GPU check is `differentialCheck(invariant, app => ({ baseline, fn, host, subject }), { claim:
  'tensor.lower-cuda' })`; `refusal(o)` reads the status; a thrown fault is `cudaUndecided(message)`.
- `workbench/checked.ts`: its `tallyOf` goes; `tallyOf(outcome.evidence)`.
- `tools/candela-o2.mjs:55`: `check` is `agree` when the result's `typed.optimization` part holds.
- `npm run check` clean; `npx tsc --noEmit --noUnusedLocals` reports nothing in the changed files except
  `passes.ts`'s `hash` import, which is unused at the base too.
- `npm run build`, then the baselines: `no differences` (`scripts/00-baselines-lane.out.txt`).

### Why

The baselines first: they decide whether the replacement is behaviour-preserving on the census before any test is
judged.

### What worked

The baselines showed no difference on the first build: the census decisions are equal.

### What didn't work

- The first `byCause` replacement used `o.error.message` for an undecided outcome:
  `tests/tensor/cuda-outcome.test.mjs:40` failed with `'CUDA evidence unavailable: [contractRejected] no engine on
  this machine'` (a `PassError` message carries its code). The contract path passed the manager's raw message.
  The reason is now the tally's (`tallyOf(o.evidence)?.reason`, the executor's error), else the refusal's message.
- I first named the CUDA check `check`, which clashed with the `check` function further down in
  `createCudaLowering`; renamed `gpuCheck`.

### What I learned

- A check refusal's `PassError` carries no cause and its message is `[contractRejected] <evidence reason>`.
- The manager canonicalized the records it kept: a counterexample's `case` came out with sorted keys. The check's
  tally keeps `describeCase`'s key order, so `candela-render`'s message now prints `{"fn":…,"n":…,"args":…}` where
  it printed `{"args":…,"fn":…,"n":…}` (seen in step 3).

### What was tricky

`refusal` must keep three answers apart: `ineligible` (undecided with the refusal's message, as before), `undecided`
(the executor's message, so the reason stays "CUDA evidence unavailable: no engine on this machine"), and
`rejected` (the first counterexample).

### What warrants a second pair of eyes

`refusal` in `cuda-contract.ts`, and the cast in `strategies.ts`.

### Code review instructions

`git diff p5w2-base -- src tools`; then the baselines script.

## Step 3: the tests

I ran the affected test files in parallel, then judged each failure.

### What I did

Changed tests, and why (each keeps what it asserted, reading the outcome instead of the manager):

- `tests/tensor/cuda-host.test.mjs:13-15`: the invariant is `check.invariant`, not `contract.ensures[0].invariant`.
- `tests/tensor/fusion.test.mjs:163-175`: runs the checked application (`run(cudaLoweringStep(check.lowering))`)
  and reads the outcome: the tally's total, the `kernels` record rebuilt with `semanticCorrespondence` from the
  outcome's correspondence, the gated flags from the unit. `correspondence.ok` and the record's relation go (the
  requirement is dropped; the relation was the label passed in).
- `tests/tensor/lowering.test.mjs`: test 1 asserts the check (id, invariant, version, the host port on the
  invariant; `split` was a contract port no check read); test 3 (correspondence) rebuilds the record from the
  checked outcome's correspondence and compares it with `kernelCorrespondence` as before; test 5: without a manager
  the check now reaches the GPU (the contract needed a manager), the accepted application's obligation holds with a
  tally, and the rejection is a `PassError` whose evidence is the tally (no `ContractError` cause). New: the Tix
  projection test.
- `tests/workbench/checked-lowering.test.mjs:167`: the regex no longer fixes the key order of the case (the
  manager's record sorted keys); it still requires `"fn":"mixer"`, `"args":`, `expected …, got`.
- `tests/typed/backend-chain.test.mjs`: question 3 compares the differential checks the certificates hold (claim,
  verdict, strength, the tally's invariant and counts) in both modes, instead of the manager's executions; the
  planted-bug test asserts the manager holds no execution (it asserted none was left `prepared`).
- `tests/typed/backend-steps.test.mjs:64`, `:107-109`: the selection check's id and invariant; the step's obligation
  record is the tally (`invariant` `rv32.mach-agrees`, `checked-sampled`).
- `tests/typed/lowering.test.mjs`: test 1 on the check and its invariant's descriptor; the planted test reads the
  outcome and the refusal's evidence (the message is `20/20 sampled cases disagree`, not the manager's
  `typed.lower-rv32 output rejected`); the IRWB-112-B test checks the factories' invariants twice on one manager
  (what the registry sees now). New: the Typed projection test.
- `tests/typed/c1-typed-evidence.test.mjs:234-238`: selection's method is `sampled` (the tally's), not `contract`.
- `tests/typed/regex-nfa.test.mjs:51`: the tally from `tallyOf(step.result.evidence)`.
- `tests/typed/passes.test.mjs:26` (finding 19): each revision's `typed.optimization` part holds with no failing
  case.
- `tests/framework/one-runner.test.mjs:261-266`: the gate's record is the result's obligation, equal under both
  drivers; the manager holds no execution.
- `tests/framework/c5-obligations.test.mjs`: test 2 compares against the old paired contract rebuilt inline, and
  the factory against the check; new: the ported replay test.

### Why

The brief: tests that read the manager's records for these five read the outcome; nothing that pins the `40/40`,
the CUDA verdicts, `mutate.test.mjs:37-43`, `meaning-memo` or `parallel` changes (none of them failed).

### What worked

`tallyOf` over an outcome's or a certificate's evidence found the tally everywhere a test needed it.

### What didn't work

- The ported replay test first used `across-calls` with `fold`: `assert.notEqual(candidate.revision,
  r0.revision)` failed (fold changes nothing there). Switched to `blend` with `cfg`.
- The Typed projection test first failed with `TypeError: type.entities is not a function`: **none of
  `typed.blocks`, `rv32.mach`, `rv32.image` declares an entity list**, and the manager's validation skips such a
  type (`correspondenceFailure`, `if (!type.entities) continue`). So on Typed the dropped requirements checked no
  entity at all. The test now pins that (the three types declare none) and checks the projection for any type
  that does, on three projects; on Tix (`tensor.tix`, `tensor.cuda-source` both declare entities) it checks every
  corpus lowering.

### What I learned

The brief's premise for BlocksIR → ImageIR and BlocksIR → Mach does not hold: only the Tix lowering's requirement
had a substantive half.

### What was tricky

Keeping the replay test non-vacuous: probe `scripts/04-replay-probe.mjs` shows that the same check on the same
ports without the invariant run first replays nothing (13 cases run on each side), so `replayed === total` in the
test comes from the invariant's memo. The parameters (`count: 13, seed: 101`) are chosen so no other test in the
file decides those cases.

### What warrants a second pair of eyes

The backend-chain question 3 rewrite: whether certificate records are an adequate replacement for the manager's.

### Code review instructions

`git diff p5w2-base -- tests`.

## Step 4: acceptance, numbers, report

### What I did

- Barrel: probe 03 after the change listed `differentialCheck` and `tallyOf` as imported and missing, `contractCheck`
  as listed and unimported; I edited those three lines of `src/framework/index.ts`; the probe then shows no drift.
- `scripts/02-measures.sh`: declarations 379 → 379, barrel 186 → 187, lines 42,620 → 42,491 (framework +1, typed
  −68, tensor −62).
- Suites (`scripts/01-suites.lane.out.txt`): typed 274/0, framework 282/0 (2 todo), workbench 35/0, stdlib 93/0,
  tensor 110/0; at the base 273, 281, 35, 93, 109. The three more are the two projection tests and the replay test.
- Prettier on the three changed tests that were formatted at the base (the others were not); reran them: pass.
- `node tools/build-site.mjs`: built. `npm run check`: clean. Baselines rerun on the final tree: `no differences`.
- Probe `scripts/05-candela-check-field.mjs`: on blend's O2 the new `check` expression and the old one agree on
  every step (finding 20 is only live once 5D removes `result.contract`).
- The report, `reference/02-report.md`.

### What worked

Every suite passes with no assertion weakened; the pinned strings and CUDA verdict tests are unchanged.

### What didn't work

Nothing new in this step.

### What I learned

The lane lowers lines by 129 while the barrel grows by one.

### What was tricky

Waiting for the suites without editing test files or `dist/` under them: I formatted the tests afterwards and
reran the three files.

### What warrants a second pair of eyes

Report section 5, findings 1-3.

### Code review instructions

`git diff p5w2-base`; `bash <ticket>/scripts/01-suites.sh`; the baselines script.
