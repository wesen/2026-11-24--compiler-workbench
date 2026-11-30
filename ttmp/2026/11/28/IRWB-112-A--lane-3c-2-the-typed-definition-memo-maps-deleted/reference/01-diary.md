# IRWB-112-A diary — lane 3C-2: the Typed definition memo maps deleted

Working tree: `.claude/worktrees/p3-c2-g-h-irwb-112-a`, branch `p3-c2-g-h/irwb-112-a`, base commit `5903748` (wave 1 merged: 378 exported names in `src/framework`, 42,175 lines in `src/framework` + `src/typed` + `src/tensor`).

## Step 1 — orientation: the guide, the sources, the ticket

**Summary.** Read the phase 3 intern guide (sections 1–3, 7.3, 10, 11; the lane section 7.3 in full), the round design (sections 4, 13.1), every memo site in the sources, and created this ticket with docmgr under `ttmp/2026/11/28/`.

**Prompt Context.** The task (quoted once, from the brief):

> Your ticket is IRWB-112-A. This is a **domain deletion lane with two cells**, in one session of up to three hours. [...] Your task: lane 3C-2, the memo maps deleted (guide section 7.3). Wave 1 merged 3C-1 (IRWB-109): the registry now accepts a second definition whose descriptor equals the first's and returns the first (`src/framework/contracts/registry.ts`). The definition memo maps in Typed existed only to hand the registry one object per id and version (guide 2.5: a hit costs nearly what a miss costs). Delete them, so each factory builds its definition on every call [...]

**What I did.** Read the guide's sections 1–3 (the runtime, the manager, the differential, the inventory in 2.7, the memo table in 2.5), section 7.3 (this lane), section 10 (file ownership), section 11 (findings 10–14), and the design's sections 4.2/4.5 and 13.1. Read all eight memo sites in the sources (`typed/passes.ts:277`, `typed/cases-strong.ts:361` and `:466`, `typed/backend/run.ts:350` and `:418`, `typed/backend/steps.ts:576`, `typed/backend/compile.ts:535`, `typed/evaluate.ts:582`), the merged 3C-1 registry rule, `describeDefinition`/`shape` (how descriptors erase functions but keep referenced definitions as `{id, version}`), the runner's `contractSteps`, and every test the brief names. Created the ticket with `docmgr ticket create-ticket --ticket IRWB-112-A --title "Lane 3C-2: the Typed definition memo maps deleted" --topics compiler,ir,typescript --path-template "2026/11/28/{{TICKET}}--{{SLUG}}"` (the default template would have put it under `11/29`; the brief asks for `11/28`).

**Why.** The lane is a deletion whose safety rests entirely on 3C-1's content rule being sound for these factories: a second definition is accepted exactly when its descriptor (id, version, description, category, data with functions erased) canonically equals the first's. That is sound only if the version names every value the closures captured. I verified that per factory before touching anything (see the design note's table).

**What worked.** The guide's section 2.5 table matched the sources exactly at this base: eight maps (the ninth, `endToEnds`, went with 2B), each consulted about once per pipeline run, each keyed by content the factory already computes for the version.

**What didn't work.** Nothing yet. One deviation to note: `docmgr ticket create-ticket` defaults to a date-based path under today's date (`11/29`); the brief asks for `ttmp/2026/11/28/`, so I recreated the ticket with `--path-template "2026/11/28/{{TICKET}}--{{SLUG}}"` after removing the first attempt.

**What I learned.** The descriptor comparison reaches *through* a definition: `shape` replaces any object carrying `category`/`id`/`version` by `{id, version}` (`definitions.ts`), so a transformation's descriptor contains its `ensures` invariant's version, which is where the parameter hash lives. This is what makes two independently built, parameter-equal definitions descriptor-equal — and it is also why two `imageLowering` calls with *different* check parameters would clash if the CrossTransformation were ever registered (its own version is the constant `'1'`); it is not registered, only its inner v6 contract is, and that one's version carries the hash.

**What was tricky.** `tests/typed/lowering.test.mjs:44/48/49` asserts object identity of `loweringContract()`, `imageAgrees()` and `imageLowering()` — exactly the memo behaviour this lane deletes. The guide's 7.3 says "Tests: none should change", but those three lines cannot survive the deletion; the brief's rule (update a test that asserts behaviour the step is meant to change, and say why) governs.

**What warrants a second pair of eyes.** The claim that nothing but the registry ever needed memo identity: `SPECS` (`differential.ts:145`) is keyed by the invariant object but filled per object by `differential()` and read with the object the caller holds (`meaning-worker.ts:54` builds a fresh `meaningKept(job.params)` per job), so per-call objects keep it working; `caseCache` stays (a result cache). If someone later adds a WeakMap keyed by a definition *across* calls, per-call construction loses it silently.

**Code review instructions.** Nothing changed in this step. Review the ticket's location (`ttmp/2026/11/28/IRWB-112-A--lane-3c-2-the-typed-definition-memo-maps-deleted/`) and the design note next.
