---
Title: Diary
Ticket: IRWB-095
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
Summary: Chronological implementation diary of lane K2
LastUpdated: 2026-11-29T10:42:47.774094481-05:00
WhatFor: ""
WhenToUse: ""
---
# Diary: lane K2 (IRWB-095)

## Step 1: read the brief and the code, measure the base, write the design note

The lane removes the labs-only contract surface (effects, objectives, the v6 transaction path) from `src/framework/contracts`. Before changing code I checked the brief's claim about the runner, measured the base, and wrote the design note (`design-doc/01-...md`).

### Prompt Context

The task, from the brief (`ttmp/2026/11/27/IRWB-039-.../various/prompts/k-k2/claude/IRWB-095.md`):

> **Your task: lane K2, the labs-only contract surface out of the framework (design section 4, K2; decision D7).** Effects (`defineEffect`, `EffectDefinition`, `MemoryResources`, `ResourcePort`), objectives (`defineObjective`, `ObjectiveDefinition`, `evaluateObjective`) and the v6 transaction path have no domain user. The transaction path is `beginTransformation`, `beginFrom` (362 lines), `verifySteps` (162) and `TransformationTransaction`, in `src/framework/contracts/analysis-manager.ts`. [...] The runner discharges contracts through `verifyTransformationSteps` and the publication handle (lane 1A), not through the transaction path. Confirm this before deleting.
> 1. **Move the surface out of the framework:** either into `src/labs/` with its users, or by porting labs' uses to the framework's current API (the runner, `contractCheck`) and deleting it. Properties and facts stay (D7).
> 2. **The tidy-up:** remove the `export`, or the name itself, of every `contracts/types.ts` and `definitions.ts` name that becomes unused, confirmed by `tsc`.
> 3. **Decision point:** if labs' experiments depend on the transaction path in a way the runner cannot express, keep the path, move only effects and objectives, and report exactly what blocked it.
> Report `analysis-manager.ts`'s line count before and after.

### What I did

- Read the brief, IRWB-093's design §1-3 and K2's part of §4, and the files: `contracts/{analysis-manager,definitions,types,effects,registry,index}.ts`, `src/labs/lab.ts`, `src/labs/conformance/03-strategy-contracts.ts`, `src/labs/contracts.ts`, `tests/framework/contracts.test.mjs`, `tests/labs/*.test.mjs`, `check/application.ts` (the runner's contract check).
- Created the ticket with `docmgr ticket create --ticket IRWB-095 ... --path-template "2026/11/28/{{TICKET}}--{{SLUG}}"`.
- Copied IRWB-093's census to `scripts/01-census.mjs` (only the ticket path changed) and wrote `scripts/02-file-census.mjs` (the design's five groups for this lane's files). Ran both on the base after `npm run build`: `various/02-census-before.json`, `03-census-report-before.md`.
- Base numbers: exported names in `src/framework` **459** (`node --test tests/framework/c0-laws.test.mjs`); lines of `src/framework/**/*.ts` **13181**; `analysis-manager.ts` **2143** lines; this lane's files (`contracts/{analysis-manager,definitions,types,effects,registry,index}.ts`): nobody 13, framework only 27, tests only 1, labs and tests only 15, a domain 15.
- Baselines on the unchanged base: `no differences` (3 min 51 s).
- Wrote the design note.

### Why

The brief asks to confirm the runner claim before deleting, and to write the design note first.

### What worked

The census copy ran unchanged apart from its output path.

### What didn't work

- `grep -rn ... --include=*.ts` failed under zsh with `(eval):1: no matches found: --include=*.ts`; the glob has to be quoted (`--include='*.ts'`).
- The census JSON has no "nobody" category: its `category` is `no external users` for both "nobody" and "framework only". `02-file-census.mjs` derives the design's groups from `users` (empty users = nobody).

### What I learned

- **The brief's claim is half right.** The runner calls `verifyTransformationSteps`, but that function is `yield* this.beginFrom(...)` then `yield* transaction.verifySteps(...)`. `beginFrom` and `verifySteps` are the runner's contract check. What the runner does not use is the transaction handed to a caller between the two halves (`beginTransformation`, `TransformationTransaction`, its body `context`, `settle`, `importBodyDependencies`) and `execute`.
- Effects are not a separable module: they run through the manager's frames, analysis records (resource dependencies), cache reuse (`replayPermissions`) and `commit`. Analysis-level effects have only test users; transformation-level effects have one labs user (the tutorial's resource demo).
- `cache: 'never'` is used by Tix's CUDA contract (`src/tensor/cuda-contract.ts:371`), so `CachePolicy` stays.

### What was tricky

Deciding what "move effects to labs" can mean when they are woven through the manager. The design note's answer: delete the analysis-level part (tests only), and rebuild the transformation-level part in labs over `verifyTransformation`.

### What warrants a second pair of eyes

The design note's §3.4 differences for labs' pass policies (the precondition is checked after the pass body; a body failure leaves no `failed` execution).

### Code review instructions

Read `design-doc/01-...md`; check §1 against `analysis-manager.ts:2052-2066` and `check/application.ts:294`.

## Step 2: fold the transaction path into `verifyTransformationSteps`, delete effects and objectives from the framework

The framework side of the change, in one pass over `contracts/`.

### What I did

- `analysis-manager.ts`: replaced `beginTransformation`, `beginFrom` (with its inner `verifySteps`, `settle`, `importBodyDependencies`), the old `verifyTransformationSteps` and `execute` by one generator `verifyTransformationSteps` holding the same steps in the same order: register, overlay store and frame, the execution record, `refresh` / `discard` / `rollback` / `fail` (unchanged), input ports, `requires`, output ports, the cache-policy check, correspondences, preservations, `ensures` / `establishes`, `transformation.prepared`, and the `PreparedTransformation` (commit without the resource commit). Deleted `SteppedTransaction`, `CacheEntry`, `transformCache`, `activeFrames` (written, never read), `canReuseDependencies`, the body token of `context`, `evaluateObjective`, and all effect machinery: `Frame.allowed/effects/writes/expected`, `Store.resourceView`, `resourceRevision`, the resource branch of `validDependencies`, `effectAllowed`, `recordResource`, `readResource`/`writeResource`, `replayPermissions` (it only re-checked resource permissions), the constructor's resource port and `resources`, and `separable`'s refusal of effects.
- `types.ts`: deleted `ResourceStamp/Value/Write`, `ResourcePort`, `EffectDefinition`, `ObjectiveDefinition`, `TransformationBodyResult`, `ResourceDependency`, `EffectAccess`, `TransformationTransaction`; the `effects` fields of analysis, invariant and transformation definitions; `TransformationDefinition.run`; `ContractExecution.effects/bodyDependencies/bodyCacheable`; `ContractContext.readResource/writeResource`.
- `definitions.ts`: deleted `defineEffect`, `defineObjective`, the `effects` handling and the `run` check. `registry.ts`: the `effect` and `objective` cases and the effect dependencies. `index.ts`: the `effects.js` re-export. `effects.ts`: deleted.
- `README.md` of contracts: the removed API's sections replaced by a short "Verifying a transformation" section.

### Why

Design note §3.1-3.3.

### What worked

`npx tsc --noEmit` after the framework edits reported errors only in `src/labs/` (20, all uses of the removed names), so nothing else in the repository used them.

### What didn't work

Nothing at this step.

### What I learned

`activeFrames` was a write-only map; `replayPermissions` did nothing without resource dependencies; the body frame contributed no dependencies when there is no body. That is why the fold changes no record.

### What was tricky

Keeping `cacheReason`'s two values: the execution is created with the "begin" text and overwritten with the "verify" text after the output ports validate, as before, so a precondition failure records the same text as before.

### What warrants a second pair of eyes

`registry.ts` is not in the brief's file list but has to change with the definition union (its `switch` names `effect` and `objective`). `README.md` of contracts likewise.

### Code review instructions

`git diff 5d0b369 -- src/framework/contracts/analysis-manager.ts`: compare the new `verifyTransformationSteps` with the old `beginFrom` + `verifySteps` (the base copy is in git at 5d0b369, lines 1646-2066).

## Step 3: labs on the current API; effects and objectives moved to labs

### What I did

- `src/labs/objectives.ts` (new): `ObjectiveDefinition`, `defineObjective`, `evaluateObjective(manager, objective, subject)`.
- `src/labs/effects.ts` (new): `ResourcePort`, `MemoryResources` (moved verbatim), `defineEffect`, `EffectfulTransformation` / `defineEffectfulTransformation` (a contract, its effects and its body; the two cache rules moved from `defineTransformation`), and `EffectRunner.execute`: the body runs in an `EffectContext`, is reused while every resource it read keeps its revision, its outputs are checked by `manager.verifyTransformation(..., { cached, deferCommit: true })`, and commit is the port's atomic commit then `prepared.commit()`.
- `src/labs/lab.ts`: the source and transform pass policies verify in `after` with `verifyTransformation(..., { deferCommit: true })`; `failed` fails the prepared handle if there is one; the objective call goes through `evaluateObjective`.
- `src/labs/contracts.ts`: `defineObjective` from `./objectives.js`.
- `src/labs/conformance/03-strategy-contracts.ts`: `acceptEdit` through `verifyTransformation(..., { deferCommit: true })`; the resource demo through `EffectRunner` and `defineEffectfulTransformation`.
- Built the base (commit 5d0b369) in a fresh scratch directory (`git archive 5d0b369 src tsconfig.json package.json`, `node_modules` linked, `tsc`) to compare outputs.
- `scripts/03-compare-labs.mjs`: for each lab domain, default and warm runs, what the run records about contract executions. Ran it on both builds: `various/04-labs-base.json`, `various/04-labs-k2.json`.

### Why

Design note §3.2-3.4.

### What worked

- `tests/labs/*.test.mjs`: 67 pass, 0 fail.
- The tutorial's printed summary (`node dist/labs/conformance/03-strategy-contracts.js`) is byte-identical to the base build's.
- `03-compare-labs.mjs`: per run, the same executions (ids, statuses, check and fact counts), the same fact, analysis and event counts. Two differences, both predicted by the design note: the pass-level execution (`.../pass`, `.../source`) is recorded after the edit-level ones instead of before; and `objective:ir-lab.mesh.minimize-triangles` is no longer among the registered definitions.

### What didn't work

`npx prettier --check` on a copy of the base files in the scratch directory used Prettier's defaults (the config is in the worktree), so it reported every file. Piping `git show 5d0b369:<file>` through `npx prettier --stdin-filepath <file>` in the worktree showed the four changed source files were formatted at base; I formatted them after editing.

### What I learned

`driveAsync` runs a generator's first step synchronously, so `verifyTransformation` snapshots its outputs before the caller can change them (the ported "snapshot before waiting" test relies on it).

### What was tricky

`defineEffectfulTransformation` takes `Parameters<typeof defineTransformation<I, O>>[0]` plus `effects` and `run` (an instantiation expression, TypeScript 5.9.3 here), so the tutorial's definitions keep their shape and only change the function name.

### What warrants a second pair of eyes

The labs effect runner commits resources before the contract (design note §5); the framework did both inside one `commit` after re-checking its evidence.

### Code review instructions

`node --test tests/labs/*.test.mjs`; `diff various/04-labs-base.json various/04-labs-k2.json`.

## Step 4: tests, the tidy-up, the acceptance runs, commit 9878ee4

### What I did

- `tests/framework/contracts.test.mjs`: ported four tests to `verifyTransformation` (names and call shapes), cut one test to its surviving half, removed eight that tested removed behaviour; `tests/framework/separable-analysis.test.mjs`: removed the effects refusal; `tests/labs/effects-objectives.test.mjs` (new): the objective test and two transformation-level effect tests, moved from `contracts.test.mjs` onto the labs API. The full list is in the report.
- Tidy-up: removed `export` from the eight `types.ts` names no file imports (`AnalysisDependency`, `PropertyDependency`, `CachePolicy`, `CorrespondenceRequirement`, `DefinitionBase`, `PortSelector`, `PortType`, `Preservation`). Probe first: with `declaration: true`, `npx tsc -p tsconfig.json --outDir <scratch>/probe-dist` succeeded and the `.d.ts` keeps them as local declarations (`interface DefinitionBase extends VersionRef {` without `export`). Every `definitions.ts` export still has an importer.
- Acceptance on the build before the tidy-up: typed 263 pass / 2 skipped (env-gated, `IRWB_FULL`, `IRWB_CANDELA`); framework 238 pass / 1 todo; workbench 34 pass / 1 skipped (env-gated); stdlib 93; labs 70; tensor (no `*-gpu`) 101; all 0 fail. Baselines: `no differences`.
- After the tidy-up, rebuilt: every emitted `.js` under `dist/` (196 files, `dist/site` excluded) is byte-identical to the tested build, so the runs above hold for it. `npm run check` clean; `node tools/build-site.mjs` builds. Re-ran `c0-laws`, `contracts`, labs: 97 pass. Census after: `various/02-census-after.json`.

### What worked

Every suite passed on the first full run.

### What didn't work

My first wait on the baselines used a `pgrep -f` condition in a Monitor, which ended at once (the baselines script prints only at its end). Waiting on the background task's output file instead worked.

### What I learned

A type-only change (de-exporting interfaces) leaves the emitted JavaScript identical, which a byte comparison of `dist/` confirms without re-running the suites.

### What was tricky

The census counts a type used only inside its own file as "nobody", so the eight de-exported names were already in the base's "nobody" list; they are not names this lane made unused, but nobody else's lane owns `contracts/types.ts`.

### What warrants a second pair of eyes

The deleted tests (report, "Tests").

### Code review instructions

`git show 9878ee4 --stat`; `node --test tests/framework/contracts.test.mjs tests/labs/effects-objectives.test.mjs`.
