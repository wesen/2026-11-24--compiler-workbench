---
Title: Diary
Ticket: IRWB-070
Status: active
Topics:
    - framework
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Chronological diary of F43: measuring the checked Typed lowering, switching default paths to it, checking Tix GPU runs."
LastUpdated: 2026-11-28T09:49:22.103427636-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

One step per significant action. Each step: summary; Prompt Context; What I did; Why; What worked; What didn't work; What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions.

## Step 1: read the brief, the guide and the callers; create the ticket

I read the brief (`ttmp/2026/11/27/IRWB-039--…/various/prompts/f43/claude/IRWB-070.md`), the intern guide's sections 0, 1, 3 (F43), 7, 8, 9 and 10, and every caller of the two default entry points. I created this ticket with docmgr.

**Prompt Context.** The task, quoted from the brief:

> ## Your task: F43, the checked lowering on default paths
> Since IRWB-061 both lowerings are cross-IR transformations on the runner, but their default entry points are *pending* applications: `lowerToImage` (`src/typed/backend/compile.ts`) records `rv32.image-agrees` as owed and `cudaSource()` (`src/tensor/index.ts`) records `tensor.cuda-meaning` as owed. `lowerImageChecked` exists and is tested, but nothing in `src/` calls it. The user approved running the check by default.
>
> 1. **Measure the cost** of `lowerImageChecked` against `lowerToImage` per corpus project at r0, O2 and `speed`.
> 2. **Choose the default paths** where the check runs, from the measurement. The callers of `lowerToImage` are `src/workbench/programs.ts` (around line 453), `src/workbench/candela.ts` (around 157), `tools/reference-check.mjs` (around 17; its `--o2` mode already checks with 100 cases by another route: unify it) and `tools/candela-render.mjs` (around 57); `src/typed/program.ts` and `project.ts` do not lower to images. The research tools `src/typed/attribute.ts`, `missed.ts` and `strategies.ts` also call it; leave them pending and say why in their record (other lanes own nearby files). `runTixCuda` (`src/tensor/index.ts`) runs on the GPU anyway and can check what it runs. Where the check is too slow for an interactive path, keep it pending there and say so. The guide's probe (`scripts/01-checked-lowering-cost.mjs` in the IRWB-068 ticket) measured, once on a loaded machine, 6.4 → 8.0 ms (first-steps) up to 342 → 737 ms (chess-search) after O2.
> 3. **Record it:** a checked lowering publishes its evidence; a path that stays pending says why in its record.
>
> Acceptance: the cost table; a planted wrong image caught on each default path switched; the paths left pending and why; `02-baselines.mjs check` prints `no differences`; the typed, framework, workbench, stdlib and tensor (non-GPU) suites pass; `npm run check` clean; the site builds if `src/workbench/` changed. Scope: `src/workbench/`, `tools/`, `src/tensor/index.ts`, tests. Not `src/typed/backend/`, `attribute.ts`, `missed.ts`, `strategies.ts`, `src/framework/`, `analyses.ts`, `passes.ts`, `src/tensor/contract.ts`. Only this cell runs the `*-gpu` tests, one at a time.

**What I did.** Read `src/typed/backend/compile.ts` (`imageLowering`, `lowerToImage`, `lowerImageChecked`), `run.ts` (`imageAgrees`, `loweringContract`), `tests/typed/lowering.test.mjs` (the planted dropped spill reload), `src/tensor/index.ts` and `cuda-contract.ts` (`checkCudaLowering(baseline, fn, candidate?, {fuse, manager})`, the `supplied` candidate route), the callers in `src/workbench/programs.ts` (`WbProgram.compile`), `candela.ts` (`imageEngine`), `tools/reference-check.mjs`, `tools/candela-render.mjs` (`engineFor`), and the site callers of those (`site-src/views.js`, `candela.js`, `engine-worker.js`). `docmgr ticket create-ticket --ticket IRWB-070 …` created `ttmp/2026/11/28/IRWB-070--f43-the-checked-lowering-on-default-paths/`.

**Why.** The choice of paths depends on two facts I had to establish first: which callers are synchronous, and what each caller does with the image.

**What worked.** The callers are few and each is easy to place:
- `WbProgram.compile` is **synchronous** and is called synchronously by the site (`views.js`: `p.compile(opts)`, then `.id`), by `exec`, `check` and `asmDiff`. `lowerImageChecked` returns a Promise. So the workbench cannot simply await it inside `compile`.
- `imageEngine` (Candela) is synchronous too and runs in the site's engine worker, which renders on the same thread.
- `tools/reference-check.mjs` and `tools/candela-render.mjs` are command-line tools with top-level `await`: they can await the check.
- `runTixCuda` is async and already talks to the GPU.

**What didn't work.** Nothing yet.

**What I learned.** `checkCudaLowering` already takes a *supplied* candidate unit and checks it under the same transformation; `lowerImageChecked` has no such parameter, so a caller that already holds a pending image cannot have *that* image checked, only a fresh lowering of the same blocks. That decides how a planted wrong image can reach a default path (see the design note).

**What was tricky.** `lowerImageChecked` is the contract between this lane and R-A (who may rebuild it from checked steps), so I call it and not `applyTransformationSync(imageLowering(check, 'needs'))`, which would run synchronously today but would bypass whatever R-A puts behind `lowerImageChecked`.

**What warrants a second pair of eyes.** Whether calling `lowerImageChecked` (async, re-lowering) from a synchronous workbench path in the background is acceptable, versus a synchronous checked entry point the backend could export (proposed, not built: `src/typed/backend/` is R-A's).

**Code review instructions.** No code yet.

## Step 2: measure the checked lowering on the whole corpus (r0, O2, speed)

I wrote `scripts/01-checked-lowering-cost.mjs` and ran it over all 50 projects at r0, O2 and `speed`, five interleaved pairs per row after one untimed warm-up of each path.

**What I did.** `node <ticket>/scripts/01-checked-lowering-cost.mjs --reps 5 --out <ticket>/various/01-cost.json` (log in `various/01-cost.log`). Each checked call uses a fresh `AnalysisManager` and the project's check inputs (`Program.inputs`), which is what a default path with no cached facts pays. A first run on two projects with `--reps 3` checked the script.

**Why.** The guide's probe ran once per path, plain first (paying the JIT), on four projects at O2. The decision of which paths to switch needs every project, all three pipelines and a spread.

**What worked.** Every one of the 150 checked lowerings was accepted, and each produced the same image revision as `lowerToImage`. Median added cost over the 50 projects: 3.3 ms (r0), 2.9 ms (O2), 3.0 ms (`speed`); median ratio 1.7×. Only two projects add more than 100 ms: sha-chacha (143 to 185 ms) and chess-search (0.73 s at O2, 1.0 s at r0, 3.9 s at `speed`). my-analysis is the ratio outlier (11.7×, +25 ms): 4 of its 40 cases hit a step limit.

**What didn't work.** My first edit of the script ran against a glob path (`f=ttmp/.../IRWB-070--*/...`): zsh does not expand a glob in an assignment, so python got the literal `*` (`FileNotFoundError`). I used the full path after that. My first version also read the evidence from `result.obligations`, whose `ensures` entry for a contract is the list of the contract's checks (correspondence first), not the differential's evidence; the probe (`scratchpad/probe1.mjs`) showed the manager's record (`snapshot().executions.at(-1).checks`, phase `ensures`) holds `rv32.image-agrees`'s evidence, and the script reads that.

**What I learned.** The machine was loaded (load average 4.75 on 8 cores at the start): chess-search's plain lowering took 0.71 to 2.3 s against the guide's 0.34 s. The ratios are steadier than the absolute times.

**What was tricky.** chess-search at `speed` has a wide spread (checked 4.4 to 10.7 s in the trial run), so its row is a median of five with its range, not a single number.

**What warrants a second pair of eyes.** The fresh manager per checked call is the worst case; the workbench could keep a manager per program so liveness and ranges are cached across images, but `checkedImage` does not, on purpose (one path, no cache to invalidate).

**Code review instructions.** Re-run: `npm run build && node ttmp/2026/11/28/IRWB-070--f43-the-checked-lowering-on-default-paths/scripts/01-checked-lowering-cost.mjs --reps 5 first-steps chess-search`.

## Step 3: measure Candela, and the reference-check totals before the change

**What I did.** `scripts/02-candela-cost.mjs 3 40` (log `various/02-candela-cost.log`): Candela r0, 332 functions, `candelaInputs`, default limits. And `node tools/reference-check.mjs --o2` at the base commit (`various/03-reference-check-o2-before.log`).

**What worked.** Candela: `lowerToImage` 8.1 s; `lowerImageChecked` 17.1 s at 3 cases per function (996 cases, all agree) and 69.4 s at 40 (13,280 cases: 13,258 agree, 22 inconclusive, 0 disagree). The base `reference-check --o2`: `{"functions":83,"decided":8286,"agree":8286,"inconclusive":14}` in 22.8 s.

**What I learned.** Candela's check costs about a minute on top of the lowering, on the thread that would render in the page: that decides the Candela paths (pending in the page, checked in the command-line tool).

**What warrants a second pair of eyes.** One run per count for Candela (each is minutes); the corpus table supplies the spread argument.

**Code review instructions.** `node <ticket>/scripts/02-candela-cost.mjs 3` takes about 30 s.

## Step 4: the design, and the first implementation commit (744b108)

The design note (`design-doc/01-…`) records the decisions. I decided them before writing code (steps 1 to 3), but wrote the note's file after the first commit; the commit and the note agree.

**What I did.**
- `src/workbench/checked.ts` (new): `checkedImage` (`lowerImageChecked` → verdict), `verdictFor` (the verdict on an image a caller already holds: accepted only if the checked lowering accepts and makes that very revision; never throws), types `CheckedLowering`, `ImageVerdict`, `ImageCheck`.
- `src/workbench/programs.ts`: every `ImageEnt` gets `checked` (a Promise started one `yieldToHost()` after the image is made, once per cached image) and `verdict`; the image handle gets `verdict` and `checked()` (a Promise on a free handle, an async operation that replays in a script's context); `images()` and `_describe()` carry the check status; the program handle's `compile` announces each image's verdict once (`imageCheck` event). `WbProgram` options `lower` (the checked lowering; a test plants one) and `imageCheck: { pending }`.
- `src/workbench/projects.ts`: a project.json `"imageCheck": { "pending": reason }` reaches the three `WbProgram`s `build` makes.
- `src/workbench/candela.ts`: `CANDELA_CHECK_PENDING`, the Candela project declares it, and `imageEngine`'s info carries `check: { status: 'pending', reason }`.
- `tools/reference-check.mjs`: the body is `export async function referenceCheck({ ids, o2, lower })`; `--o2` is `checkedImage(p.head, {}, { check: { count: 100, inputs: p.inputs } })`.
- `tools/candela-render.mjs`: `engineFor('image', { head, unchecked, lower })` checks with `candelaInputs` before returning the engine, throws on a rejection, and `--unchecked` skips; the JSON output includes the verdict.
- `src/tensor/index.ts`: `runTixCuda` = `lowerTixCuda` + `runCudaUnit(program, fn, unit, inputs, options)`, which checks the unit with `checkCudaLowering(program.current, fn, unit)` (per host) before running it; `pending: { reason }` skips; the result carries `lowering`.
- `tests/workbench/checked-lowering.test.mjs` (new): seven tests, the planted image on each switched Typed path.

**What didn't work.**
1. The workbench planted test first asserted the counterexample's function was `pressure`; pressure's function is `mixer`. The planted lowering now records the function whose instruction it dropped (`plantedFn`) and the test asserts a counterexample in it.
2. The candela-render planted test first used pressure at r0 with default options: `AssertionError: the image has a spill reload to drop` (pressure spills only with `registers: 1`). A probe (`scratchpad/probe2.mjs`) listed the O2 images with spill reloads at default options: chess-search 7, lz-roundtrip 23, regex-nfa 28, sha-chacha 162.
3. With lz-roundtrip, regex-nfa and sha-chacha the dropped reload was **not** caught through candela-render (`Missing expected rejection.`), while the same plant on lz-roundtrip *is* caught by reference-check. A probe confirmed the planted lowering was called. The difference is the inputs: candela-render checks with `candelaInputs`, which give buffer parameters 512 floats in [0, 4], meaningless for those programs, so the reload's path is not reached or every case traps alike (a trap agrees with any trap). The tool's test now writes pressure's r0 blocks as the head and drops its first `mul` (`plantedAt(m => m.op === 'mul')`); pressure's parameters are scalars, which `candelaInputs` leaves to the default generation.

**What I learned.** A sampled check is only as good as its inputs: the same planted bug is caught or missed depending on the input specification. On Candela itself `candelaInputs` are the right ones (IRWB-005's), so this is a property of the test's stand-in program, not of the tool.

**What was tricky.** The shared `imageCache` in `programs.ts` is keyed by artifact; a planted `WbProgram` must not find an image checked by the real lowering. The test builds its own `Program`, so its artifacts are its own.

**What warrants a second pair of eyes.** The background check runs as a chain of microtasks once it starts, so for chess-search at `speed` the page is busy for the 1 to 4 s of the check after showing the image. It is not split into slices: that would need the differential to yield, which is the framework's.

**Code review instructions.** `npm run build && node --test tests/workbench/checked-lowering.test.mjs` (about 5 s).

## Step 5: the GPU path, and the Tix run cost

**What I did.** `tests/tensor/run-checked-gpu.test.mjs` (new): `runTixCuda` on an inlined transpose returns `lowering: { status: 'accepted', relation: 'exact' }` and the interpreter's words; `runCudaUnit` with cuda-gpu.test.mjs's index mutant (in the unit's own manifest) rejects with `tensor.lower-cuda rejected the CUDA unit of f: … At [...], expected …`; the same mutant with `pending: { reason }` runs and its result says the check is owed and differs. `scripts/03-tix-run-cost.mjs` times `runTixCuda` pending against checked on the six corpus programs.

**What worked.** `node --test tests/tensor/run-checked-gpu.test.mjs`: 1 pass, 8.8 s.

The Tix cost (`various/04-tix-run-cost.log`, three interleaved pairs per program): pending about 2.7 to 2.9 s per run (one remote round trip); checked about 6 to 7 s the first time a unit is checked, then 0.1 to 0.5 s more than pending, because the differential keeps decided verdicts per (case, subject revision, profile) in the process (`subjectKey` in `cuda-contract.ts`). conv2d stays above 5 s on repeats; not investigated.

**What I learned.** `checkCudaLowering`'s supplied-candidate route made the Tix path simple: one lowering (pending), one check of that very unit, one run. The Typed side lacks the same route, which is why the workbench lowers twice.

**What warrants a second pair of eyes.** `runTixCuda` now throws when the check rejects or cannot run (GPU unreachable): the run would fail in the second case anyway, but the message now names the check.

**Code review instructions.** `node --test tests/tensor/run-checked-gpu.test.mjs` (GPU; one job at a time).

## Step 6: the workbench suite catches a 72-column violation; the project-level pending test

**What I did.** Ran `node --test tests/workbench/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/stdlib/*.test.mjs` (`various/06-suites-a.log`).

**What didn't work.** `tests/workbench/candela.test.mjs` failed: `assert.ok(widest(p.files['project.json']) <= 72)`: my `imageCheck.pending` reason was one 170-character string in Candela's project.json (the repository's files are 72-column tiles). `projectJson` wraps `about` and `try` prose into arrays of lines; I made it wrap `imageCheck.pending` the same way (`lines(joinText(…), 6)`), and `build` joins it back with `joinText`. My own test then compared the array with the string; it now joins. Also, my first run of the typed and tensor suites printed nothing: in zsh an unquoted `$files` is not split into words, so `node --test` got one argument containing newlines and the grep matched nothing. I re-ran them under `bash -c`.

**What I did next.** Added to the Candela test in `checked-lowering.test.mjs` a project-level check: a built-in project (first-steps' files with `"imageCheck": { "pending": [...] }`) opened through `makeWb`; its image's `checked()` is `{ status: 'pending', check: 'rv32.image-agrees', reason }` with the joined reason; and `imageEngine`'s info carries Candela's reason. `DIVERGENCES.md` in `src/workbench/` says images are now checked.

**What I learned.** The 72-column rule applies to generated project files too, and `projectJson` is where prose is wrapped.

**Code review instructions.** `node --test tests/workbench/checked-lowering.test.mjs tests/workbench/candela.test.mjs`.

## Step 7: acceptance runs, the GPU suites, and the doc formatter

**What I did.** Ran the typed and tensor (non-GPU) suites, then every `*-gpu.test.mjs` file one at a time (they call `runTixCuda`, which now checks), the baselines check, `npm run check` and `node tools/build-site.mjs`; re-ran the workbench suite after the last source change.

**What worked.** typed 200 pass / 0 fail (202, 2 skipped); tensor 64/64; framework 168/168; stdlib 67/67; workbench 31 pass / 0 fail (1 skipped); GPU: cuda 11, fusion 5, gate-choice 1, run-checked 1, schedule 3, terms 3, all pass; baselines `no differences`; tsc clean; site builds.

**What didn't work.** The re-run of the workbench suite failed `site.test.mjs`'s `the reference, the divergences and the book are wrapped at 72 columns`: my paragraph in `DIVERGENCES.md` fit 72 columns but was not wrapped the way `tools/format-docs.mjs` wraps (`would change 1 of 19 files`). `node tools/format-docs.mjs` rewrapped it; the suite passes.

**What I learned.** The bundled Markdown has its own formatter and the site test checks its output, not only the width.

**What warrants a second pair of eyes.** The GPU suites took about 7 minutes in all with the check on `runTixCuda`; I have no timing of them before this step to compare with.

**Code review instructions.** Read `reference/02-report.md` §2 (the path table) and `src/workbench/checked.ts`, then the `compile` hunk of `src/workbench/programs.ts` and `runCudaUnit` in `src/tensor/index.ts`.

