---
Title: 'Design note: consumers read Outcome (IRWB-083 lane 1D)'
Ticket: IRWB-092-B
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
Summary: "Lane 1D of the consolidation round's phase 1: the thirteen sites that match PassError codes as strings or dig verdicts out of the manager's records switch to applyOutcome/applyOutcomeSync and read the Outcome's status and evidence. Covers the design per site, the three decision points (the checked-lowering seam inverts to return outcomes; a preservation refusal is told from a gate refusal by the failing evidence part's claim; the CUDA check keeps its cause inspection and its fault catch), and the tests."
LastUpdated: 2026-11-29
WhatFor: "Implementing and reviewing lane 1D."
WhenToUse: "Before changing any consumer in this lane's file list; when reviewing IRWB-092-B."
---

# Design: consumers read `Outcome` (lane 1D)

## 1. The task (prompt context)

> Expected outcomes of a transformation are still thrown as `PassError` codes, matched as strings, and some consumers dig the verdict out of the manager's records. With `Outcome` in the framework (`applyOutcome`, `applyOutcomeSync`), a consumer asks for the outcome as a value. Each site reads `Outcome`: it calls `applyOutcome` or `applyOutcomeSync` and switches on `status`; a real fault still throws. Verdict and strength travel together. Nothing changes for a user: every message and every published revision stays as it is, and where a tool's output wording depended on the error message (`mutation-score.mjs` reads `/no decided case/`), its output stays identical.

Sites rechecked on this branch (all confirmed at the briefed lines): the nine `'contractRejected'` matches (`typed/sccp.ts:246`, `typed/program.ts:386`, `typed/project.ts:152`, `typed/backend/steps.ts:1087/1231/1253/1381`, `workbench/checked.ts:69`, `workbench/programs.ts:729`, `tensor/cuda-contract.ts:404`, `tools/mutation-score.mjs:107`), the one `'preserveViolated'` match (`tools/audit-preservation.mjs:20`), and the two record digs (`workbench/checked.ts:77`, `tensor/cuda-contract.ts:411`).

## 2. What each site calls today, and the design per site

### 2.1 Sites that apply a transformation directly

These switch `applyTransformation` → `applyOutcome` in place; the outcome's `error` is byte for byte today's thrown error (1A's `orThrow` invariant), so every message built from it is unchanged.

- **`typed/project.ts` `runPipeline` (:137, :152).** `applyOutcome(pass, cur, …)`; `accepted`/`unchanged` push today's step (the result's `changed`/`rev`/`edits`); every other status that is not a gate refusal throws `outcome.error`; a gate refusal (an `ensures` that failed or could not decide) pushes today's `rejected` record from `outcome.error.message`.
- **`typed/backend/steps.ts`.** `lowerImageStepped`'s `run` (:1217, :1231): `applyOutcome`; an outcome that carries `result` (accepted, unchanged, or the pending application `validate: false` asks for) takes today's success path (push `applied`, extend the chain); otherwise the existing rejection handling runs on `outcome.error`, including the `rv32.select` problem location. The `rv32.end-to-end` block (:1247, :1253) and `lowerImageValidated` (:1373, :1381) likewise: accepted/unchanged return today's value, `ineligible` rethrows `outcome.error`, a refused application takes today's `StepRejected`/elimination path. The `rejected` helper (:1087) takes the refused outcome instead of an error: its guard (only `contractRejected` becomes a `StepRejected`) becomes `status === 'ineligible'` returns the error; the backend steps declare no `preserves`, so a refused step is always today's `contractRejected`.
- **`tensor/cuda-contract.ts` `check` (:397, :404, :411).** See §3.3.
- **`tools/audit-preservation.mjs` (:20).** `applyPass` → `applyOutcome(pass, rev, { manager, auditPreservation: true })`. A preservation violation is a refused outcome whose failing evidence part claims `preserves:<analysis>`; the analysis id is read from that claim (today it is read from `e.evidence.analysis` — the same id). Other statuses are skipped, as today's `continue` skipped every other error.

### 2.2 Sites that consume a host's `apply`

These cannot call `applyOutcome` themselves (the host builds the contract from program state), so `Program` gains one method, and the hosts' consumers call it:

- **`typed/program.ts`.** `apply`'s body becomes **`applyWithOutcome(x, opts): Promise<{ step?: ApplyResult; outcome: Outcome<TypedBlocks> }>`**, which runs `applyOutcome` and switches on status: a result-carrying outcome builds today's `ApplyResult` (and pushes the revision, as today); `ineligible` and refusals return no step. `apply` becomes a thin wrapper: no step → `throw outcome.error` — byte for byte today's throw. `pipeline` (:386) calls `applyWithOutcome` and records refusals from `outcome.error.message`, as its catch does today.
- **`typed/sccp.ts` `runPasses` (:246).** The host parameter widens from `{ apply(pass) }` to `{ applyWithOutcome(pass) }` (the test's `Program` satisfies it) and the loop switches on status.
- **`workbench/programs.ts` (:729).** The workbench pipeline loop calls `s.applyWithOutcome(...)` (the kernel `Program`) and switches like `Program.pipeline` does.
- **`tools/mutation-score.mjs` (:107).** `p.apply(M.mutantPass, …)` → `p.applyWithOutcome(…)`. A step means survival (today's no-throw); otherwise the verdict comes from the status: `undecided` → `killed-inconclusive` (exactly the cases today's `/no decided case/` message test selects — a differential's verdict is `unknown` precisely when no case was decided), `rejected` → `killed`, anything else → `error` — each with `outcome.error.message`, today's message.

### 2.3 `workbench/checked.ts` (:69, :77): the seam inverts

`checkedImage` needs the outcome of the `typed.lower-rv32` application, but `lowerImageChecked` (`typed/backend/compile.ts`, another lane's file) throws it away. So the checking seam **inverts**: `CheckedLowering` returns the application's `Outcome<TypedBlocks, Rv32Image>` instead of a `Lowered`, and `checkedImage` derives everything from it:

- the default implementation is the application `lowerImageChecked` runs — `applyOutcome(imageLowering(check, 'needs'), blocks, { manager, params: { options }, outputId: id })` — so the checking path is still one application with the same transformation, options and manager wiring;
- a result-carrying outcome (accepted, unchanged, or owed — today a pending lower returns a `Lowered`) gives `lowered` from `result.artifact`/`result.correspondence`;
- the verdict's numbers come from the ensures obligation's `check` (the contract's `Evidence`): its `parts` are the manager's checks, and the differential tally is the part whose `detail` carries `agree` — the same `DifferentialEvidence` object today's manager-record dig finds, so `assuranceOf` and every count are identical;
- a refused outcome whose evidence carries that tally is today's `contractRejected` with a `postcondition` cause — the reported rejection; any other refusal (a correspondence refusal, or `ineligible`) rethrows `outcome.error`, as today.

The planted test lowers (`tests/workbench/checked-lowering.test.mjs`) change with the seam: they apply their bugged transformation with `applyOutcome` and return the outcome. Their purpose — plant a backend bug, assert the rejection is reported — is unchanged.

## 3. Decision points

**3.1 A refusal's kind is not first-class on `Outcome`; a preservation refusal is told by the failing part's claim.** `preserveViolated` and `contractRejected` both surface as status `rejected` (design 4.5's mapping), but today's pipeline consumers throw the first and record the second (`Program.pipeline`, `runPasses`, `runPipeline`, the workbench pipeline), and `mutation-score` records the first as `error`. Since reading `error.code` is what this lane removes, these consumers read the evidence instead: a refused outcome whose `evidence.parts` contain a `fails` part claiming `preserves:<analysis>` is a preservation refusal — thrown (or recorded as `error` in the tool) exactly as today; any other refusal is a gate rejection. The claim is the framework's own convention (`preservation()`, `transformation.ts`). *The simpler alternative — record every `rejected` — changes what a user sees when a pass lies (the run would continue), which the brief forbids. A first-class `refused: 'ensures' | 'preserves'` on `Outcome` would be a framework change, out of this lane's scope; reported for a later lane.* In `audit-preservation.mjs` the same claim carries the analysis id.

**3.2 `checkedImage`'s postcondition test becomes 'the tally is in the evidence'.** Today a rejection is reported only when `error.cause.code === 'postcondition'` (the differential's verdict); a correspondence refusal is rethrown. The manager verifies the correspondence requirement before the `ensures` conditions, so the ensures tally is present in the evidence exactly when the differential ran — the postcondition case. Reading 'the ensures obligation's evidence carries a differential tally' keeps both behaviours without matching the manager's error code.

**3.3 `tensor/cuda-contract.ts` keeps its cause inspection and its fault catch.** Probed (`scripts/01-cuda-outcome.mjs`): an unavailable GPU engine is outcome **`rejected`** (the contract's evidence is forced to `fails` when the check throws before recording, `contractSteps`), not `undecided` — today's `undecided` comes from the cause not being a `ContractError`. So the check keeps `outcome.error.cause instanceof ContractError` (a type check, not a code match) to split 'the manager decided against the unit' (rejected) from 'the evidence could not be produced' (undecided), and keeps the outer catch that answers a fault as undecided — `CudaCheckResult`'s documented behaviour since 1C ("no GPU, a transport failure, a fault"). What changes: the `'contractRejected'` match at :404 becomes the status switch, and the counterexample at :411 is read from the outcome's obligations (the ensures obligation's `check.parts`, whose `detail` is the tally with its `counterexamples`) instead of `manager.snapshot()`. A `postcondition` cause with no counterexample in the evidence and a correspondence refusal both keep today's message: the tally is absent in both. `ineligible` answers undecided with its own error's message, exactly as today's non-`contractRejected` `PassError` did.

**3.4 `mutation-score`'s `/no decided case/` becomes status `undecided`.** The gate is a differential; its verdict is `unknown` exactly when no case was decided, which is when today's message says 'no decided case'. The tool's tables are identical; verified on a sample run (§5).

## 4. What stays as it is

- `Program.apply`'s signature and throws; the workbench's `P.apply`; `Program.dryRun`; every consumer's published revisions and messages.
- `typed/program.ts:305-320` (reads the result's own `contract` execution — 1B's), `typed/backend/compile.ts` (another lane's file; its `applyTransformation` calls stay), `src/framework/strategy/chain.ts:203` (2A's), the framework's own files.
- `applyPass` remains exported and used elsewhere; only `audit-preservation.mjs` stops calling it.

## 5. Tests

- Existing suites pass; the only edited test is `tests/workbench/checked-lowering.test.mjs` (the seam of §2.3 — its planted lowers return outcomes; its assertions are unchanged).
- New `tests/typed/outcome-consumers.test.mjs`: `Program.applyWithOutcome` on a mutant rejected by the meaning gate (step absent, `outcome.error` equal to today's throw, `pipeline` records it), on a false preservation claim (thrown, as today), and `runPasses` recording; `runPipeline` (project.ts) on a rejected pass and on a lying pass (thrown).
- New `tests/workbench/checked-outcome.test.mjs`: `checkedImage` on accepted, rejected (planted wrong image, counterexamples and assurance from the outcome), a correspondence refusal (rethrown), and an owed outcome (today's pending-lowering answer).
- New `tests/tensor/cuda-outcome.test.mjs`: the CUDA check's rejected and undecided answers pinned by 1C's test, re-asserted through the outcome-reading path (the engine is planted; no GPU).
- `tools/mutation-score.mjs` output compared on a sample before/after; `tools/audit-preservation.mjs` run on the corpus (expect 'no false preservation claims').
