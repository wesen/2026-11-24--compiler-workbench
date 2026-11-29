---
Title: '01-diary'
Ticket: IRWB-090-A
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
    - tensor
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Chronological implementation diary of lane 1C (IRWB-090-A): reading the brief, the guide and the current code, the design note, the D5 change to the meaning gate, the GPU check's undecided status, optimizeTix's step evidence, the tests, and the acceptance runs."
LastUpdated: 2026-11-28T21:10:00-05:00
WhatFor: "Following what lane 1C did and why, in the order it happened, including the failures."
WhenToUse: "Before reviewing IRWB-090-A's diff; when resuming this lane; when a later lane (1D, 2C) asks how Tix's checks answer unknown."
---

# Diary — lane 1C, Tix adopts evidence, with D5

One step per significant action. Each step: summary, Prompt Context (step 1 only), What I did, Why, What worked,
What didn't work, What I learned, What was tricky, What warrants a second pair of eyes, Code review instructions.

## Step 1 — reading the brief, the guide, the design and the code (2026-11-28, ~21:00)

**Summary.** Read the lane brief, the IRWB-083 intern guide (sections 1-3 and 8.2), the IRWB-079 design's 1C row
and decision D5, and the current code end to end: `src/tensor/contract.ts` (all), `src/tensor/cuda-contract.ts`
(the check closure and the contract), `src/tensor/index.ts` (`optimizeTix`, `tixAlgorithm`, `runCudaUnit`,
`checkLowering`), `tixMeaning` in `src/tensor/passes.ts`, the framework's evidence surface as wave 1 built it
(`check/evidence.ts`, `check/application.ts`, `passes/outcome.ts`, the runner's ensures loop and `refused`, the
differential's `Decided`/`inconclusive` hook/`tally`), and the tests that pin today's behaviour
(`tests/tensor/tolerance.test.mjs`, `passes.test.mjs`, `cuda.test.mjs`, and the gpu tests' assertions, read-only).
Created the ticket with docmgr and wrote the design note.

**Prompt Context (the task, quoted once).**

> ## Your task: lane 1C, Tix adopts evidence, with D5 (guide section 8.2; design 7.2 and D5)
> 1. **The meaning gate** (`tensor/contract.ts`) returns `Evidence`:
>    - An inconclusive element is `unknown`. Today it counts as agreeing (`contract.ts`, about `:144`, where only
>      `'differ'` rejects).
>    - A program with no conclusive case is `unknown` under the `running` rule (**D5**). A transformation whose
>      check is `unknown` is not published, so published revisions do not change.
>    - The test that pins today's rejection is `tests/tensor/tolerance.test.mjs:132-142`, the all-NaN program
>      `(sum)/(x-x)`. Update it to the new verdict, and name every other test you change, with the before and
>      after of each assertion.
>    - The ill-conditioned F15 test (`:103-120`) need not change under `running`. Confirm it.
> 2. **The GPU check** (`tensor/cuda-contract.ts`, about `:402`): a check that cannot run ("CUDA evidence
>    unavailable") is `undecided`, not a rejection.
> 3. **`optimizeTix`** (`tensor/index.ts`) returns each step's evidence next to today's `{ pass, accepted, changed }`.
> 4. **`tixMeaning`** (`tensor/passes.ts:197-205`), if its result type changes.
>
> There is no GPU in this round. Test the GPU check's `undecided` path with a check runner that fails to run, not
> with the machine.

**What I did.** Traced every consumer of the four touch points before writing anything: `meaningGate` is called
by `tixMeaning` and by three test files as an `applyNativePassSync` gate (so it must keep returning a
`CheckResult`); the differential's per-case verdict is three-valued (`Decided`) but the spec's `compare` is
two-valued, so the case-level "inconclusive element" must go through the spec's `inconclusive` hook, whose call
order (both sides run before it, `compare` after it) permits the fails-absorbs rule inside the hook; the runner
(IRWB-084) already maps a `CheckResult.verdict: 'unknown'` to an `undecided` outcome and `orThrow` throws today's
error, so no framework edit is needed anywhere in this lane; `optimizeTix`'s accepted steps reach obligation
evidence only through the bridge's `onResult` callback; the GPU check's accepted answer is deepEqual-pinned to
exactly `{ accepted: true, relation }` by `cuda.test.mjs` and the gpu suites, so the status field goes only on
the refused answers.

**Why.** The lane's risk is not the new verdicts (the framework classifies them) but the compat surface: three
test files outside my scope call the gate as a `CheckResult` function, `passes.test.mjs` deepEquals
`optimizeTix`'s steps, a tool matches the differential's reason texts, and the gpu suites (which I must not
touch and cannot run) assert on the check's shape. Each design decision in the design note names the
constraint that forced it.

**What worked.** Reading the gpu tests' assertions before designing the check's return shape: they pin
`deepEqual(await checkLowering(p, 'f'), { accepted: true, relation: 'exact' })` in three places, which settled
that `status` is a field of the refused answers only.

**What didn't work.** First sketch had the gate return `Evidence` directly (the brief's heading reads that way);
it breaks `applyNativePassSync`'s gate argument in `tests/framework/r3-defects.test.mjs:171` and
`transformation-drivers.test.mjs:62`, neither of which this lane may edit. The `CheckResult` with `verdict` (the
`toCheckResult` view) gives the same three-valued answer through the runner's own `verdictOf`.

**What I learned.** (1) For every constructible program the case-level inconclusive rule changes the evidence's
*counts*, never the verdict: the signed and positive streams cannot produce a guaranteed inconclusive element
(an exact zero or a near-overflow value), and a structurally infinite bound makes *every* element inconclusive,
so the conclusive-case guard fires first; the verdict-level `unknown` of D5 is reached through that guard. The
design note states this. (2) The all-zero shape assignment gives every symbol-shaped program one
vacuously-agreeing empty case, which also caps the tally at `agree` whenever nothing differs. (3) The sync
`runDifferential` ignores the spec's `decide` hook (only the async steps path consults it), which ruled out one
implementation option.

**What was tricky.** The `inconclusive` hook receives one outcome, not the pair; the design stashes the
candidate's buffer per case (WeakMaps, references are fresh objects) so the hook can scan the pair, and returns
`false` on any `differ` so `compare` still produces the counterexample. Also: the gate's `CheckResult.reason`
must stay the first *counterexample's* reason (not the tally's summary), because `passes.test.mjs` asserts
`optimizeTix`'s step reason equals it and `tools/mutation-score.mjs` matches reason texts.

**What warrants a second pair of eyes.** The claim in design note 2.1 that the case-level rule cannot flip a
verdict for a real program — it is an argument about the three streams' value ranges, verified on the programs
I could construct, not a proof. And the GPU check's `ContractError`-means-decided classification (design note
decision 5): a transaction-fault `ContractError` (stale-evidence, baseline-key) would be labelled `rejected`
rather than `undecided`; I judged those unreachable on this path (fresh manager, `cache: 'never'`), but a
reviewer should confirm.

**Code review instructions.** Read the design note first (sections 2 and 3 carry the decisions); then the diff
of `src/tensor/contract.ts` (the hook and the two guard verdicts), `cuda-contract.ts` (the catch), `index.ts`
(the queue and the step type). The acceptance runs are in the later steps below.

## Step 2 — the meaning gate (2026-11-28, ~21:40)

**Summary.** Implemented D5 in `src/tensor/contract.ts`: the gate's `CheckResult` carries the three-valued
verdict, the conclusive-case guard answers `unknown` with hand-built evidence, both coverage guards attach
their evidence, and the running rule's per-case inconclusiveness goes through the differential's
`inconclusive` hook.

**What I did.** (1) The differential path returns `{ ok: tally.verdict === 'holds', verdict, reason:
counterexamples[0]?.reason, evidence: tally }` — `ok` derived, reason unchanged. (2) `noConclusiveCase(claim,
fn, cases)` builds the `unknown` evidence (strength `sampled`, method `coverage`, counts with all cases
unknown, the numbers repeated as `agree`/`disagree`/`inconclusive` so the framework's `fromCheckResult`
lifts them); the guard returns it with `verdict: 'unknown'`. (3) `noComparableCase` (decided `fails`, strength
`declared`, nothing was sampled) attached to the rule-independent guard — an addition beyond the brief so that
every gate-refused `optimizeTix` step carries evidence. (4) The `inconclusive` hook, defined only under
`running`: `run('subject')` stashes the candidate's buffer per case; the hook scans the pair elementwise,
returns `false` on a `differ` (so `compare` reports the counterexample) or on a shape mismatch / missing
bounds, and `true` when an element is inconclusive and none differs.

**Why.** Each piece follows a design-note decision (1, 2, 3 and the coverage-guard addition); the fails-absorbs
rule lives inside the hook because `decideCase` calls it after both sides and before `compare`.

**What worked.** The probe (`scripts/01-gate-verdicts.mjs`, output saved beside it) confirmed every scenario
before any test was written: agree `holds` under both rules, differ `fails` with the counterexample reason, the
inconclusive-element program tallying `inconclusive: 3` where today it tallied `agree: 15`, the all-NaN
program `unknown` with the application `undecided` and today's driver still throwing
`[contractRejected] No conclusive case for f`, F15's acceptance and decided rejection unchanged, and
`optimizeTix`'s steps carrying `holds/sampled` (changed), `holds/declared` "unchanged" (unchanged) and
`fails` with counterexamples (rejected).

**What didn't work.** (1) The first probe fetched a refused candidate with `applyOutcomeSync(...).candidate`
— fine — but built the mutant as `{ ...splitPass, run(ctx) {...} }`, which `applyTransformationSync` ignores
(it uses `prepare`), so the "mutant" was accepted; the probe now overrides `prepare` and uses `pending` to
prepare the candidate without its check. (2) The probe passed a candidate from a different program to the gate
and hit the gate's own 'Function signatures differ' guard — the probe's bug, not the gate's.

**What I learned.** The `inconclusive`-hook design costs one extra elementwise scan per case (no extra
evaluation: the subject's buffer is stashed during `run`). The verdict-level `unknown` needs the guard, not
the hook: without the guard the all-NaN program's identical `Inf`/`NaN` elements agree vacuously and the
candidate would be published.

**What was tricky.** Keeping the `CheckResult`'s reason the first *counterexample's* reason: the tally is now
an `Evidence` with its own summary reason ("12/15 sampled cases disagree"), and using `toCheckResult`
verbatim would have leaked that into the `PassError` message and `optimizeTix`'s step reason, which
`tests/tensor/passes.test.mjs` and `tools/mutation-score.mjs` read.

**What warrants a second pair of eyes.** The hook's shape-mismatch guard: it must return `false` so `compare`
rejects the shape difference as today; a reviewer should check the guard covers every way `compare` could see
mismatched buffers (`length`, `shape`).

**Code review instructions.** `git show b954c07 -- src/tensor/contract.ts`; compare with design note 2.1. The
probe output `scripts/01-gate-verdicts.out.txt` shows every scenario's evidence.

## Step 3 — the GPU check and optimizeTix (2026-11-28, ~21:55)

**Summary.** `createCudaLowering`'s `check` gains `CudaCheckResult` with `status: 'rejected' | 'undecided'`;
`optimizeTix` returns each step's evidence through an `onResult` queue; `runCudaUnit` says "could not decide"
for an undecided check; `checkLowering`'s declared type follows.

**What I did.** The catch classifies by cause: a `ContractError` (any code) is the manager's own decision —
`rejected`, with the postcondition branch keeping today's dig for the first counterexample; anything else is
`undecided` with today's `'CUDA evidence unavailable: '` message. `optimizeTix` pushes each accepted
application's `result.evidence` (the `all` over its obligations) through the bridge's `onResult`, which
`tixAlgorithm` now passes through as an optional second option; the steps map shifts the queue for succeeded
records and reads `record.error.evidence` for refused ones. `tixMeaning`'s doc comment says the answer is
three-valued; its type does not change.

**Why.** Design note decisions 5, 6 and 7: the brief's "a check that cannot run" is exactly the non-`ContractError`
branch once the manager's decided failures (a counterexample, a correspondence the manifest does not satisfy)
are separated out; the queue is the only route to the accepted application's combined evidence because the
strategy bridge keeps the `PassError` and not the outcome.

**What worked.** The new `tests/tensor/evidence.test.mjs` GPU test drives all three statuses with engines that
never touch a machine: one that throws (`undecided`, message matched), one that nudges a ulp (`rejected`,
'At [0], expected'), one that evaluates exactly (`deepEqual { accepted: true, relation: 'exact' }` — the shape
pinned by `cuda.test.mjs` and the gpu suites, so `status` must not appear on the accepted answer).

**What didn't work.** `tsc` rejected `onResult?: (result: TransformationResult<Module>) => void`: the bridge
declares `(result: PassResult<any, any>) => void` and the parameter is contravariant. The callback is typed as
the bridge types it and `optimizeTix` casts the result to read `evidence` (the bridge hands the runner's full
result at runtime). Also: the first edit batch on `index.ts` failed atomically because one `oldText` did not
match (`counterexamples?.[0]` where the file has `counterexamples[0]`); the whole batch was re-applied after
fixing the match.

**What I learned.** A coverage guard's evidence must not carry a `counterexamples` field it does not have:
`optimizeTix`'s step reason reads `evidence?.counterexamples[0]?.reason`, which throws on an evidence object
without the field — today's code only ever met evidence objects that had it. The optional chain now covers
that (`counterexamples?.[0]`), and the `never`-function step carries its `fails/declared` evidence.

**What was tricky.** Keeping `runCudaUnit`'s pinned message (`run-checked-gpu.test.mjs` matches
`/tensor\.lower-cuda rejected the CUDA unit of f: .*At \[.*\], expected/`) while making the undecided case say
something true: the message is now chosen by the check's status.

**What warrants a second pair of eyes.** The `ContractError`-means-decided rule: a transaction-fault
`ContractError` (`stale-evidence`, `baseline-key`) would be labelled `rejected` rather than `undecided`. I
judged those unreachable on this path (fresh manager, `cache: 'never'`, the caller supplies the unit), but
that is a judgement, not a proof.

**Code review instructions.** `git show b954c07 -- src/tensor/cuda-contract.ts src/tensor/index.ts
src/tensor/passes.ts`; design note 2.2-2.4 and decisions 5-7.

## Step 4 — the tests, including the pinned ones (2026-11-28, ~22:05)

**Summary.** Wrote `tests/tensor/evidence.test.mjs` (five tests: the gate's verdicts under both rules, the
inconclusive element, no conclusive case, `optimizeTix`'s step evidence, the GPU check's three statuses);
updated the pinned all-NaN assertion in `tolerance.test.mjs` and the three steps `deepEqual`s in
`passes.test.mjs`; updated `one-runner.test.mjs`'s pass-by-pass oracle to carry evidence.

**What I did.** Tolerance test (before/after in the report): the all-NaN program's assertion moved from
"throws with 'No conclusive case'" to the undecided outcome (`applyOutcomeSync`), with the thrown-error
assertion kept and extended to check the unknown verdict on the error's evidence. The three `deepEqual`s on
`optimizeTix`'s steps project to `[pass, accepted, changed, verdict, strength]` tuples (the full evidence
objects are deterministic but unreadable in a failure diff). The one-runner oracle attaches `r.evidence` /
`e.evidence` to its steps, so it still asserts that the plan and the pass-by-pass loop give the same steps,
now including evidence.

**Why.** The brief names the tolerance test; the other two files assert the exact shape of what item 3
changes, so the "existing tests" rule applies — each is named in the report with its before and after.

**What worked.** Every scenario the acceptance section asks for ("agree, differ, inconclusive element, no
conclusive case, under both rules") is pinned twice: at the gate (`CheckResult` + tally counts) and at the
application (`applyOutcomeSync` status), except the GPU's statuses which are pinned at the check.

**What didn't work.** The first version of the new test's `run` helper spread a string rule
(`{ ...'running' }`), which produced garbage `inputs` and a 'No comparable case' rejection instead of the
expected conclusive-case one; fixed by taking the rule as a string.

**What I learned.** The differ-absorbs rule is testable with the same inconclusive-element program: a
candidate `x + 1` differs on the conclusive elements, and the case is a *disagreement* with a counterexample
even though the same cases carry inconclusive elements — that test pins the hook's most subtle line.

**What was tricky.** Choosing programs whose evidence counts are deterministic: the half-ulp stream's pattern
(1, 0, 0, 0, 2^-24, ...) puts zeros at fixed element indices, so exactly the three cases of extent >= 2 flip
to inconclusive for the `x*(x/x)` origin.

**What warrants a second pair of eyes.** The projection tuples in `passes.test.mjs`: they drop the evidence's
`claim` and `counts` from the assertion (the new test file covers those); a reviewer may prefer the full
objects.

**Code review instructions.** `git show b954c07 -- tests/`; every changed assertion is listed in the report's
"changed tests" table.

## Step 5 — the acceptance runs (2026-11-28, ~22:15)

**Summary.** `npm run build` clean; `npm run check` clean; Prettier clean on the four changed `src` files (six
pre-existing warnings elsewhere, untouched); the baselines check prints `no differences`; the suites pass:
tensor 100 tests across 17 files (0 fail), typed 250 across 46 (0 fail), framework 239 across 29 (0 fail,
plus the pre-existing phase-5 surface `todo` in `c0-laws`, which fails at the wave-1 base too and counts exported
names of `src/framework`, untouched here), stdlib 93 across 13 (0 fail), workbench 31 across 6 (0 fail). `tools/build-site.mjs` not needed (no `src/framework`,
`src/stdlib` or `src/workbench` file changed).

**What I did.** Ran each suite file by file under `node --test`, the coordinator's baseline script three times
(the timing line varies 0.895-1.687 ms per application across runs on this shared machine, overlapping the
pre-change 0.93, so it is noise, not a cost), and `npm run check`.

**Why.** The brief's acceptance, checked before the last commit.

**What worked.** The baselines are untouched on the first run after the change: the gate's `fixed`-rule
arithmetic is byte-identical (no bounds, no hook) and the running rule's new verdicts do not publish.

**What didn't work.** Nothing in the acceptance runs.

**What I learned.** `tests/framework/one-runner.test.mjs` is the second file outside the tensor directory that
asserts `optimizeTix`'s step shape; a lane that changes a domain's return type should grep the framework tests
too, not only the domain's.

**What was tricky.** Distinguishing pre-existing failures from mine: `c0-laws`' surface `todo` fails at the
wave-1 base as well (IRWB-084's report records it), and it counts exported names of `src/framework`, which this
lane does not touch.

**What warrants a second pair of eyes.** Nothing beyond steps 2-4's items.

**Code review instructions.** The commands and outputs are in the report (section "Acceptance").
