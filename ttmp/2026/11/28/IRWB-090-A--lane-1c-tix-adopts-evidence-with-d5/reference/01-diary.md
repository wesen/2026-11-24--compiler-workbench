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
