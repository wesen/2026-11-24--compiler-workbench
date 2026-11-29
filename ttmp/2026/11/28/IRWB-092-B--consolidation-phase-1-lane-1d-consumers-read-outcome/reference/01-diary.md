# Diary — IRWB-092-B: consumers read Outcome (lane 1D)

## Step 1 — Orientation, the sites rechecked, and the CUDA outcome probed

**Summary.** Read the intern guide (sections 1-3, 8.3), the design doc's 4.5/7.2, and every site's code. Rechecked all thirteen site line numbers against this branch (all match the brief). Probed what `applyOutcome` actually answers for the CUDA check's three paths before designing that site.

**Prompt Context.** The task, quoted once: lane 1D of the consolidation round's phase 1 — "Expected outcomes of a transformation are still thrown as `PassError` codes, matched as strings, and some consumers dig the verdict out of the manager's records. With `Outcome` in the framework (`applyOutcome`, `applyOutcomeSync`), a consumer asks for the outcome as a value." Nine `'contractRejected'` matches, one `'preserveViolated'` match, two manager-record digs; each site reads `Outcome`, verdict and strength travel together, nothing changes for a user.

**What I did.** Created the ticket with docmgr. Grepped both patterns across `src/` and `tools/` (all thirteen sites confirmed at the briefed lines; one extra hit is a doc comment in `typed/backend/compile.ts:607` and one is the workbench's code→hint table key in `workbench/base.ts:186` — neither decides behaviour). Read `framework/passes/outcome.ts`, `transformation.ts` (the runner's outcome mapping), `check/application.ts` (the evidence a refused contract carries), the manager's `postcondition`/`correspondence` throws. Wrote probe `scripts/01-cuda-outcome.mjs` and ran it against the built `dist/`.

**Why.** The CUDA site's conversion hinges on what the outcome is for a check that cannot run: 1C's test pins 'undecided', but the outcome's status is computed from the contract evidence, not from the cause's type.

**What worked.** The probe answered decisively: engine failure → outcome **`rejected`** with a plain-`Error` cause (the contract evidence is forced to `fails` when the check throws before recording itself); a one-ulp counterexample → `rejected` with a `ContractError`/`postcondition` cause and the tally (with counterexamples) inside `outcome.evidence.parts`; accepted → `accepted` with the tally in the ensures part's `detail`. So the rejected/undecided split must stay on `outcome.error.cause instanceof ContractError` (decision 3.3 in the design note).

**What didn't work.** First probe run: module-not-found — the ticket scripts are six levels below the root, not four (`'../../../../tools/'` resolved inside `ttmp/2026/`). Error: `Error [ERR_MODULE_NOT_FOUND]: Cannot find module '.../ttmp/2026/tools/node-vendor.mjs'`. Second run: `PassError: [badResult] Pass tensor.lower-cuda needs an analysis manager` — I had not passed a manager to `applyOutcome`; the check function builds its own, the probe must too.

**What I learned.** `Outcome`'s status alone does not preserve today's behaviours: (a) the CUDA undecided path is outcome `rejected`; (b) `preserveViolated` and `contractRejected` are both `rejected`, but today's pipeline consumers throw the first and record the second — the refusal's kind survives only in the failing evidence part's claim (`preserves:<analysis>`); (c) a pending application is `undecided` *with a `result`*, which is how `lowerImageStepped`'s `validate: false` path must recognise it.

**What was tricky.** `workbench/checked.ts` needs the outcome of an application that `lowerImageChecked` (another lane's file) throws away — the checking seam must invert (design §2.3). Also: the manager verifies the correspondence requirement before the ensures conditions, so 'the differential tally is in the evidence' is exactly today's `postcondition`-cause condition (decision 3.2).

**What warrants a second pair of eyes.** The claim-prefix reading `p.claim.startsWith('preserves:')` in five pipeline consumers (design 3.1): it is the framework's own claim convention, but a first-class refusal kind on `Outcome` would be the honest fix and is out of my scope.

**Code review instructions.** Read the design note's §2 site by site against the diffs that follow; check that every message string is built from `outcome.error` (today's exact error object) and that no published revision path changed.
