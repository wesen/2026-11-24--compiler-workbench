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

## Step 2 — Design note committed first; the Typed consumers converted

**Summary.** Wrote and committed the design note (no code changed yet). Then converted the three Typed consumers that apply transformations through the kernel: `runPipeline` (project.ts) and `Program.applyWithOutcome` + `pipeline` (program.ts), plus `runPasses`' host (sccp.ts).

**What I did.** `runPipeline`: `applyTransformation` → `applyOutcome`, the success path keyed on `'result' in o` (accepted, unchanged — and an owed result, exactly what a pending application returned), refusals recorded from `o.error.message`, `ineligible` and false preservation claims thrown. `Program.apply` split into `applyWithOutcome` (the body, returning `{step, outcome}` — no step exactly when today's `apply` throws) and a thin `apply` that throws `outcome.error`. `pipeline` records refusals through it. `runPasses`' host widened from `{apply}` to `{applyWithOutcome}`.

**Why.** These consumers cannot call `applyOutcome` themselves — the kernel builds the meaning contract from program state — so the kernel's application is the thing that must answer the outcome.

**What worked.** The design note's §2.2 mapped onto the code with no surprises; `outcome.error` is byte for byte today's error, so no message changed.

**What didn't work.** First `tsc` run: `Property 'error' does not exist` in five places — `'result' in o` does not narrow away the *undecided-with-result* variant (the pending application), which has no `error`. Also my first edit pasted a type alias inside the class body (`Unexpected token`), and one edit produced nonsense (`'step' in step ? ...`) that I immediately replaced.

**What I learned.** TypeScript needs the primary split to be `'result' in outcome` (present for accepted/unchanged/owed), after which every remaining variant carries `error`. For `applyWithOutcome` a discriminated return (`'step' in r`) types `apply` and `pipeline` without casts.

**What was tricky.** `preserveViolated` and `contractRejected` are both status `rejected` (design 4.5), but today's pipelines throw the first and record the second — hence the `preserves:` claim check (design 3.1), inlined per file.

**What warrants a second pair of eyes.** The `lyingAboutPreservation` one-liner is duplicated in four files (project.ts, program.ts, sccp.ts, programs.ts) because no shared home is in this lane's scope.

**Code review instructions.** In each of the three files, check that every `throw` is `outcome.error` and every recorded message is built from it.

## Step 3 — The backend steps read the outcome

**Summary.** Converted `typed/backend/steps.ts`: the `rejected` helper takes the refused outcome; `lowerImageStepped`'s `run` and its end-to-end check, and `lowerImageValidated`, call `applyOutcome` and switch.

**What I did.** `run`: `'result' in o` takes today's success path (pushing `applied` and the chain — including the pending application `validate: false` asks for); otherwise the `rv32.select` problem location runs on `o.error` as it ran on the caught error. The `Refused` type (`Extract` of the refused statuses, `Exclude` of result-carrying ones) types the helper; `ineligible` returns the error from `rejected` as the non-gate error was returned before.

**Why.** The backend steps declare no `preserves`, so a refused step is always today's gate rejection; the outcome's error is today's error object, so `StepRejected`'s evidence and cause are unchanged.

**What worked.** All of `tests/typed` passed on the first run after the change (backend-steps, lowering, backend-chain included).

**What didn't work.** Nothing functional; only the two `tsc` narrowing errors from step 2's pattern, fixed the same way.

**What I learned.** The elimination path in `lowerImageValidated` mutates `o.error.evidence` exactly as it mutated the caught error's — same object, so byte-identical `StepRejected`s.

**What was tricky.** The end-to-end check never runs with `pending` (only when `validate !== false`), but the `'result' in o` split still covers it uniformly.

**What warrants a second pair of eyes.** `rejected`'s guard is now `status === 'ineligible'`; if a backend step ever declares `preserves`, a violated claim would wrap in `StepRejected` where today's error was rethrown — worth revisiting when the framework gives the refusal kind first-class form.

**Code review instructions.** Diff `lowerImageStepped`/`lowerImageValidated` against the design note §2.1; run `node --test tests/typed/backend-steps.test.mjs tests/typed/lowering.test.mjs`.

## Step 4 — The checked lowering's seam inverts; the workbench pipeline reads the outcome

**Summary.** `workbench/checked.ts`: `CheckedLowering` now answers the application's `Outcome` and `checkedImage` derives everything from it; `workbench/programs.ts`'s per-pass loop calls `s.applyWithOutcome`.

**What I did.** The default seam is the application `lowerImageChecked` runs (`applyOutcome(imageLowering(check, 'needs'), …)`), so the checking path is still one application with the same transformation and options. The verdict's numbers come from the ensures obligation's `check` — the contract's evidence — whose counted part's `detail` is the same `DifferentialEvidence` today's manager-record dig found (`tallyOf`). A result-carrying outcome is today's returning lower (including an owed one); a refusal without that tally is rethrown (`ineligible`, a correspondence refusal); with it, today's postcondition rejection is reported.

**Why.** `lowerImageChecked` (compile.ts, another lane's file) throws the outcome away; the seam is mine to invert, and the planted test lowers keep their purpose by applying their bugged transformation with `applyOutcome`.

**What worked.** All seven `checked-lowering` tests pass after the one planted-lower edit; probe `scripts/02-checked-planted.mjs` pinned the ineligible (thrown `[illegal] … not on a Tuesday`) and owed (accepted, `assurance: null`, `total: 0`) answers before I wrote the tests. The `sync.js` `Outcome` name clash in programs.ts needed an `ApplicationOutcome` alias import.

**What didn't work.** My first probe for a correspondence refusal (a prepare returning an empty correspondence) does not refuse: the runner completes the correspondence over both entity lists and the contract's `nonempty` coverage passes — so that path stays covered by the ineligible test (same `!tally` rethrow branch).

**What I learned.** An all-inconclusive gate (today a `contractRejected` with a postcondition cause) is an `undecided` outcome *with the tally in its evidence*, so `tallyOf` reports it as today's rejected verdict with inconclusive counts — no cause-code match needed anywhere.

**What warrants a second pair of eyes.** `tallyOf` digs two levels (`obligations[].check.parts[].detail`); it is the outcome's own evidence, but a framework helper (`the differential behind this evidence`) would serve both checked.ts and cuda-contract.ts.

**Code review instructions.** Read `checkedImage` against design §2.3; run `node --test tests/workbench/checked-lowering.test.mjs tests/workbench/outcome-consumers.test.mjs`.

## Step 5 — The CUDA check keeps its cause split; the two tools converted

**Summary.** `tensor/cuda-contract.ts` reads the outcome, keeping only what the outcome cannot say (the cause's type); `tools/mutation-score.mjs` and `tools/audit-preservation.mjs` switch on status.

**What I did.** `check` calls `applyOutcome`; `ineligible` answers undecided with its own error's message (today's non-gate `PassError` did exactly that); a refused outcome is split by `byCause(o.error.cause, tallyOf(o))` — a `ContractError` is the manager deciding against the unit (the counterexample read from the outcome's evidence replaces the manager-snapshot dig), anything else is evidence that could not be produced (undecided, D5). The thrown-fault catch routes through the same `byCause`, which is today's catch exactly. mutation-score: `undecided` → `killed-inconclusive` (exactly today's `/no decided case/` messages), `rejected` → `killed`, else `error`. audit-preservation: the violated claim is the refused outcome's failing `preserves:<analysis>` part, the analysis id sliced from the claim.

**Why.** Probe 01 showed an unavailable GPU engine is outcome `rejected` (the contract's evidence is forced to `fails` when the check throws before recording), so the status alone cannot carry 1C's rejected/undecided split; the cause's *type* can, and is not a code string.

**What worked.** `tests/tensor/evidence.test.mjs` (1C's pinned rejected/undecided answers) passes unchanged; the mutation-score sample outputs are identical (below).

**What didn't work.** First `audit-preservation` run on the full corpus died at ~9 min: `FATAL ERROR: Ineffective mark-compacts near heap limit … JavaScript heap out of memory` (exit 134). Not caused by the conversion: with `--max-old-space-size=12288` both the old and the new tool complete and print the same output.

**What I learned.** Today's check never throws a user-visible error: every non-accepted answer is `rejected` or `undecided`, faults included (1C's documented choice, kept).

**What was tricky.** `mutation-score`'s sample first had no `killed-inconclusive` mutant; IRWB-005's records said `blend` + `const` produces one, and the sample with it is byte-identical between the tools.

**What warrants a second pair of eyes.** The audit tool's positive path (a real violation) has no corpus instance — it is exercised by the lying-pass test in `tests/typed/outcome-consumers.test.mjs` (same claim slicing), not end-to-end through the tool.

**Code review instructions.** Compare `byCause` with today's catch (design 3.3); diff the two tools against `git show 3bf0b16^:tools/`.

## Step 6 — New consumer tests; the acceptance measured

**Summary.** Wrote the per-consumer tests for non-accepted outcomes, ran the full acceptance: 116 test files pass, baselines report no differences, both tools' outputs are identical on samples, zero behavioural string matches remain outside `src/framework`.

**What I did.** `tests/typed/outcome-consumers.test.mjs` (gate rejection through `applyWithOutcome`/`pipeline`/`runPasses`/`runPipeline`; the false preservation claim refused with a `fails` part claiming `preserves:typed.loops`, `proved`, thrown by `apply` and `pipeline`), `tests/workbench/outcome-consumers.test.mjs` (checkedImage's ineligible and owed answers; the workbench pipeline's recorded rejection), `tests/tensor/cuda-outcome.test.mjs` (the rejected reason names its case — read from the outcome's evidence). Tools: old-vs-new `mutation-score.mjs` on `start-here` (10 sites) and `blend`+`const` (80 sites, one `killed-inconclusive`): identical tables and JSONL records with only timing fields differing; old-vs-new `audit-preservation.mjs` on the full corpus: `applications 4050` / `no false preservation claims`, identical. Grep outside `src/framework`: 2 hits remain, both non-behavioural — the compile.ts doc comment (another lane's file) and `workbench/base.ts`'s hint-table key. `npm run check` clean; `node tools/build-site.mjs` builds (workbench changed); Prettier applied to the touched files.

**Why.** The brief asks for each site's evidence: tests passing unchanged, a test per consumer of its non-accepted outcomes, the two tools' identical output, and the grep counts.

**What worked.** Everything on the first full run; the baselines never moved at any point.

**What didn't work.** Nothing new. (The audit OOM is recorded in step 5.)

**What I learned.** `Program.applyWithOutcome`'s discriminated return made the workbench and tool conversions mechanical; the only design-bearing decisions were the three in the design note.

**What was tricky.** Asserting error identity across two applications is wrong (each application builds its own error); the tests compare code and message instead.

**What warrants a second pair of eyes.** The two leftover grep hits and the five inline copies of the preservation-claim check (reported for a later lane).

**Code review instructions.** Run the three new test files; re-run the two tool comparisons from the report's commands.
