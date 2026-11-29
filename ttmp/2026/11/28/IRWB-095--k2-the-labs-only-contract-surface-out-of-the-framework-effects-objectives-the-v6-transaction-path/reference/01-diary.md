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
