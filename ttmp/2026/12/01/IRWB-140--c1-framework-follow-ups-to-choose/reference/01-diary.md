---
Title: Diary
Ticket: IRWB-140
Status: active
Topics:
    - compiler
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T10:33:41.622420384-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary (IRWB-140, lane C1: framework follow-ups to `choose`)

## Step 1: reading, the before numbers, and the design note

I read the brief, the census (`IRWB-122/various/07-census.md`), the T7 guide sections 1–3 and 6–8, the coordinator's
diary step 2, and the code of every file in my scope. Two findings shaped the design: F4's `composeCertificate`
already concatenates `choices`, and W3 cannot be a plain `bind` because the query lowering's *relation* depends on
the planner's choice.

### Prompt Context
The task, quoted once (the brief, `IRWB-039/various/prompts/r7-c1/claude/IRWB-140.md`, "Your task"):

> **Your task: lane C1, framework follow-ups to `choose` (the census's decision C1: items F1, F3, F4, F5, F6, F11/S2,
> D3, W3, then F2)** … F1 `Decider.needs` … Adopt it in `joinPlanner` … W3: Q-F's singleton proposer
> `query.lower-ordered` … replace it by a `bind` whose decider reads the reordered module (the planner choice), so
> no one-alternative `ChoiceRecord` remains … F3 `replayChoice(record)` … F4 `composeCertificate` carries `choices`
> … F5 `Cost.provenance` … F6 the differential's verdict reuse … takes its bound from an option … F11/S2 one
> `median` … F2, last: `decision()` reports a `conforms` that returns a `CheckResult` as `proved` … Run the baselines
> after it: if they differ, revert F2, and report the differences exactly.

### What I did
- Checked the base: `git log --oneline -1` → `5e71896` (r7w5-base).
- Created the ticket: `docmgr ticket create --ticket IRWB-140 ... --path-template "2026/12/01/{{TICKET}}--{{SLUG}}"`.
- Before numbers: `node --test tests/framework/c0-laws.test.mjs` → framework declarations 393, public barrel names
  202; `wc -l src/query/*.ts` → 6211; framework files I may touch: `chain.ts` 965, `choose.ts` 100,
  `measure/cost.ts` 118, `measure/observations.ts` 39, `contracts/differential.ts` 509, `check/compare.ts` 206,
  `check/application.ts` 279, `passes/decision.ts` 39, `framework/index.ts` 322, `stdlib/index.ts` 145,
  `tensor/autotune.ts` 432.
- Baselines before any change: `scripts/00-baselines-before.out.txt`, `no differences`.
- Probe `scripts/01-query-certificates.mjs`: every query corpus project, under the `estimate` and `work` costs, its
  certificate's relation, evidence (claim, verdict, strength, recursively), steps (id, status, decided by) and
  choices (id, reason, chosen, number of alternatives). Output `01-query-certificates.before.txt`.
- Wrote `design-doc/01-c1-design-note.md`.

### Why
The brief asks for a design note before code, and W3 needs an assertion that certificates keep their relation and
evidence strengths, so the before state has to be recorded first.

### What worked
The baselines and c0-laws ran clean on the base.

### What didn't work
- Probe 01 is slow: optimizeQuery with the `work` cost runs every alternative's counted execution; the first project
  took several minutes under load (load average about 4 on 8 cores, other agents running).
- My first build command redirected to `/tmp/null` by a typo (`>/tmp/null`); I removed that file.

### What I learned
- `composeCertificate` concatenates `choices` already (`chain.ts:299`); F4's real gap is attaching records of runs
  that do not compose (the autotuner's stages), which today copies property descriptors because a spread would read
  the lazy `correspondence` getter.
- `lowerStep` (`query/lower.ts:301`) builds `lower(mode)` whose relation is fixed and guarded by `eligible`, so a
  `bind` (decided parameter of a fixed transformation) cannot replace the singleton proposer; IRWB-138's report says
  the same. Decision: a decided step, `bind(decider, (value, input) => stepTerm)` (design note, W3).
- The differential reuse map is process-wide and the CUDA spec lives in `cuda-contract.ts` (not mine): the bound has
  to be a process-wide setting; I made it monotone (`reserveDifferentialReuse`).
- `tests/framework/c7-choose.test.mjs` imports `decide` from `strategy/index.js`, not the barrel, so `decide` can leave
  the barrel without touching it.

### What was tricky
W3: the brief names a mechanism (`bind`) that cannot express the dependence of the step's relation on the decided
value without changing `lower.ts`, which lane C2 owns.

### What warrants a second pair of eyes
The W3 decision (design note table, option (d)) and F6's monotone bound.

### Code review instructions
Read `design-doc/01-c1-design-note.md`; compare its "What I found" with `chain.ts:294-312`, `autotune.ts:408-419`,
`query/lower.ts:267-305`, `contracts/differential.ts:177-188`.

## Step 2: F11, F3, F5 (small framework items and their adoption)

One `median` moved to the standard library; `replayChoice` replaced three hand replays; costs gained provenance.

### What I did
- **F11:** `src/stdlib/num/median.ts` (`low + (high - low) / 2`, the formula both copies used, so no recorded
  `detail.median` changes); `check/compare.ts` and `strategy/choose.ts` import it; `compare.ts`'s now unused
  `ascending` went; the stdlib barrel exports `median`.
- **F3:** `replayChoice(record)` in `strategy/choose.ts` (exported from `strategy/index.ts` and the barrel, which
  drops `decide`). `tests/tensor/autotune.test.mjs`, `autotune-gpu.test.mjs` and IRWB-137's `03-acceptance.mjs`
  call it and compare `comparisons` with the record's (the same assertion they made look by look).
- **F5:** `Cost.provenance?`; `exactCost(..., { provenance })`, `sampledCost({ ..., provenance })`; `runChoice`
  copies it into `ChoiceRecord.provenance`. `gpuTime` sets `device`, `workload` (`softmax x:[1024,256]`), `data`
  (generator and hash) and `protocol` (the same string as the session's, so stored sessions stay valid).

### Why
The census decisions; `decide` was imported outside the framework only by those replays.

### What worked
`node --check` on the acceptance script; the CPU autotune tests pass with `replayChoice`.

### What didn't work
`import { memoryStore } from dist/framework/index.js` in my probe 02 failed (`does not provide an export named
'memoryStore'`): the barrel exports only what domains import; probes import `measure/index.js` directly.

### What I learned
The acceptance outputs in IRWB-137 and IRWB-122 keep only summaries (n, median per alternative), not whole records,
so `replayChoice` cannot be run on the recorded GPU acceptance; the GPU test calls it at merge.

### What was tricky
`earlierLooks` holds only the looks before the last; the last look's inputs are the alternatives' observations.

### What warrants a second pair of eyes
`replayChoice` uses `n = 1` for an exact cost (one value per observation).

### Code review instructions
`src/framework/strategy/choose.ts` (`replayChoice`), `tests/framework/c8-choose-followups.test.mjs` F3 tests.

## Step 3: F4 and F6, adopted by the autotuner; probe 02

### What I did
- **F4:** `identityCertificate(artifact, { origin, choices })`, the unit of `composeCertificate`; `composeCertificate`
  keeps the other side's evidence when one side has no steps (today it rewrapped a non-`all` evidence). The
  autotuner composes `program.certificate ?? identity`, an identity carrying the stage records, and the final run's
  certificate; the property-descriptor copy is gone.
- **F6:** `reserveDifferentialReuse(entries)` in `contracts/differential.ts`: the bound (default 4) only grows; the
  autotuner reserves, before each stage, the number of alternatives proposed so far (each ends at one lowering, whose
  CUDA check is the only reuse-keyed check on these paths, one baseline key per application).
- Probe `scripts/02-rerun-checks.mjs`: `autotuneTix` twice on one store, CPU engine, attention.
  - with the reserve: run 1 78 engine calls, run 2 **0** engine calls, 0 delegated, 3920 verdicts replayed
    (`02-rerun-checks.after.txt`);
  - with the reserve made a no-op in `dist` (bound 4; edited `dist/framework/contracts/differential.js` by sed, then
    rebuilt): run 2 **54** engine calls, 2160 cases delegated again (`02-rerun-checks.bound4.txt`).

### Why
F6's bound 26 for attention is the number of alternatives (8 + 4 × 4 + 2); the measurement shows it covers every
key, and that four does not.

### What didn't work
Nothing beyond the probe's import (step 2).

### What I learned
CUDA units and split programs get the same revisions on a rerun (content-addressed), so the verdict keys match.

### What was tricky
The bound is process-wide because the reuse map is; a monotone `reserve` avoids one caller lowering another's bound.

### What warrants a second pair of eyes
`composeCertificate`'s unit rule changes evidence only for compositions where one side has no step reports; no
existing caller composes such a certificate (callers: `tensor/index.ts:78`, `cuda-contract.ts:473`, tests).

### Code review instructions
`chain.ts` `composeCertificate`/`identityCertificate`; `autotune.ts` (search `identityCertificate`,
`reserveDifferentialReuse`); `differential.ts:186-199`.

## Step 4: F1 (`Decider.needs`), D3, and W3 as a decided step

### What I did
- `Decider<S, P, N>` with `needs?: N` and `decide(input, analyses)`; `decideOn` in `chain.ts` computes the needs
  through `ctx.manager.analyseSteps` and throws `Decider <id> needs an analysis manager` without one.
- `bind(decider, body)`, where `body(value, input)` returns a step: a `BindTerm` (`kind: 'bind'`) whose step is
  built when it runs; the step's report records `decided`. A top-level bind answers as its step (as a step term).
- `joinPlanner(options)` declares `needs: { cardinality }`; `joinStep()` lost its `manager` option.
- `optimizeQuery`: the singleton proposer `query.lower-ordered` became
  `bind(costPlanner, (choice, input) => lowerStep(input.value, 'cost', { ...planners, cost: () => choice }))`, the
  decider `query.physical.cost@1` reading `cardinality` through the run's manager (a fresh `AnalysisManager`).
- Tests: `planner.test.mjs` (two `runSync(joinStep(), …)` get a manager; the cache test now checks the needs path
  and the missing-manager error), `reorder.test.mjs` (a manager), `corpus.test.mjs` (W3: four new tests).
- Probe 01 before (base `dist`, built from `git archive 5e71896` into the scratchpad with the main checkout's `tsc`)
  and after; `scripts/03-compare-certificates.mjs`: physical hash, relation and evidence (every claim, verdict,
  strength) **identical** for all eight runs; only `steps` (the lowering now says `decided by
  query.physical.cost@1`) and `choices` (`query.lower-ordered` gone) differ; `uni`/`work` identical (the optimizer
  did not win there).

### What didn't work
- Probe 01's first version ran the `work` cost at full row counts: 16 minutes on `graph` without finishing; I stopped
  it (TaskStop of my task) and scaled rows by 1/200 as `corpus.test.mjs` does.
- The base build in the scratchpad: `npx tsc` refused (no local typescript); the main checkout's
  `node_modules/.bin/tsc` emitted with `@types/node` errors in `typed/parallel/node-pool.ts`, which the query
  modules do not import.
- The W3 test's first version compared the decided `PhysicalChoice` with `planners.cost(...)` by `deepEqual` and
  failed on `[Object: null prototype]`; it compares plain JSON now.
- A c8 test's alternatives tied on the exact cost (`'other'` and `'bound'` have equal length), so the incumbent
  stayed; renamed the incumbent.

### What I learned
`shop` is the corpus project whose lowering is `within`; the decided step chooses the `within` lowering there, so
both relations are exercised.

### What was tricky
The brief asks for a `bind`; the lowering's relation depends on the decided choice, which only a decided *step* can
express without `lower.ts` (C2's file). See the design note, W3.

### What warrants a second pair of eyes
The `BindTerm` path in `runChain` (fused mode: the decider runs on the prepared candidate, as `bind` always did).

### Code review instructions
`chain.ts` (`Decider`, `bind`, `BindTerm`, `decideOn`, `decidedStep`, the step loop), `query/index.ts`,
`query/planner.ts` `joinPlanner`, `scripts/03-compare-certificates.out.txt`.

## Step 5: before-F2 acceptance, then F2; the baselines still print `no differences`

### What I did
- Before F2 (commit 7635101): baselines `no differences` (`05-baselines-before-f2.out.txt`); every CPU suite passes
  (`04-suites-pre-f2.out.txt`: typed 274, framework 349, workbench 41, stdlib 98, labs 73, query 117, tensor 123;
  0 failures).
- **F2** (commit 6f0f1fa): `decision()` wraps `conforms`; a bare `CheckResult` (no evidence method) becomes evidence
  with method `conforms`, strength `proved`; an `Evidence` or a result naming its method is kept.
- `tests/framework/decision.test.mjs` "decision eligibility and conformance accept equivalent evidence and
  shorthand" asserted that a `conforms` shorthand equals `sampled`/`function` evidence, which is exactly what F2
  changes: for `conforms` the equivalent evidence is now `proved`/`conforms` (for `eligible` it is unchanged).
- Baselines after F2: **`no differences`** (`06-baselines-after-f2.out.txt`). So F2 stays, per the brief.
- Probe 07 (`07-schedule-evidence.mjs`, base `dist` vs now): F2 does change Tix's schedule-decision evidence,
  `tensor.schedule.fuse` and `tensor.schedule.loops` go from `holds/sampled` (conforms `sampled/function`) to
  `holds/proved` (conforms `proved/conforms`) on every corpus function; `declared` steps (unchanged ones) stay.
  The baselines do not record evidence (only RV32 hashes, counts, edit records, CUDA sources and `optimizeTix`
  revisions), which is why they do not move.

### What didn't work
My F2 test's first "rejected" case used a `prepare` that returned the input unchanged, so the outcome was
`unchanged` and no obligation ran (`TypeError: Cannot read properties of undefined (reading 'check')`); it now
prepares a different name.

### What I learned
The census expected F2 to be visible in the baselines; it is not, because they hold no evidence. The coordinator
should know F2 is in, and that its effect is in probe 07, not in the baselines.

### What warrants a second pair of eyes
Whether a `conforms` that answers `{ ok }` should be `proved` in every domain: `fusePass`, `loopsPass`, `warpPass`
and Q1's `joinOrder` compare the candidate with the plan structurally, which is a decision, not a sample.

### Code review instructions
`src/framework/passes/decision.ts`; `scripts/07-schedule-evidence.{before,after}.txt`.

## Step 6: final acceptance and the report

### What I did
- Suites after F2 (`scripts/04-suites-final.out.txt`): typed 274, framework 350, workbench 41, stdlib 98, labs 73,
  query 117, tensor 123 passed, 0 failed. `npm run check` clean; `format:check` warns on three files I did not touch
  (at the base already); `node tools/build-site.mjs` built (`scripts/08-build-site.out.txt`).
- c0-laws: framework declarations 393 → 397, barrel names 202 → 204.
- Wrote `reference/02-report.md`; corrected the design note's F6 paragraph (alternatives, not checked steps).

### What didn't work
Nothing new.

### What was tricky
Running the suites and the baselines in the background meant not rebuilding `dist` until they finished.

### What warrants a second pair of eyes
The brief's W3 wording (see the report); F2 kept because the baselines do not record evidence.

### Code review instructions
`git diff 5e71896 -- src tests`; the report's table maps each item to its files and tests.
