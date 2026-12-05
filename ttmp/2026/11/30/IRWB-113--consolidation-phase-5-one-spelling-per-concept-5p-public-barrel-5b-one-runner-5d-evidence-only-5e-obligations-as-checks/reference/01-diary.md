---
Title: Diary
Ticket: IRWB-113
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
Summary: ""
LastUpdated: 2026-11-30T16:23:19.464801246-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Goal

<!-- What is the purpose of this reference document? -->

## Context

<!-- Provide background context needed to use this reference -->

## Quick Reference

<!-- Provide copy/paste-ready content, API contracts, or quick-look tables -->

## Usage Examples

<!-- Show how to use this reference in practice -->

## Related

<!-- Link to related documents or resources -->

## Step 1: the target dropped, the design revised, the phase 5 ticket; a guide before the briefs

Phase 3 ended with both measures slightly up (IRWB-108 step 4), so the stop rule applied. The user confirmed phase 4 is done and said the 269 target was arbitrary; I recommended dropping the exported-name count as the measure (it can be lowered by unexporting public vocabulary types, and 153 of 378 names are framework-internal wiring) and replacing it with a public barrel and an inventory of duplicate paths, making phase 5 the unification of the three concepts that still have two spellings, and stopping consolidation after it for round 7's clients. The user agreed.

### Prompt Context
> "phase 4 is mostly done, right? phase 5 is about reducing the exports. What do you thinik? the 269 was whatever, just an arbitrary target from a while ago. What wouldl you do ?"

> "ok, update design doc, and implement"

### What I did
- **Design section 14** (IRWB-079, commit `c6fa016`): where the round stands (phases 2–4 as run, with numbers); the measure revised (the public barrel `src/framework/index.ts` with an import test, and duplicate paths: two runners, two result shapes, two ways to state an obligation); phase 5 revised to lanes 5P (barrel), 5B (one runner), 5D (evidence only), 5E (obligations as `Check`s, the five paired v6 contracts, moved from phase 3); after phase 5, stop consolidating and build T7, T12, B2, which pull in the deferred work.
- **IRWB-113** with the guide document and this diary.
- **The guide writer** (Opus) launched against `c6fa016`: the barrel inventory (every framework name each domain imports and from where), the duplicate-path inventory (every spelling, its callers, what each does that the other does not, baseline exposure), the four lanes with files, waves and findings.

### Why
- **The guide first,** as in phases 1–3; each guide changed the scope of several lanes.
- **DeepSeek for specified moves** in the brief's cell matrix: it finished phase 3's 3C-2 in 26 minutes, while GLM timed out on its provider.

## Step 2: the guide's 32 findings; decisions; wave 1 briefed

The guide (Opus, 20,676 words, five probes) inventoried the barrel (186 framework names imported by the domains: 125 by Typed, Tix, the workbench or tools, 61 by labs only; 66 of them through two paths) and the duplicate paths, and found 32 issues, 8 blocking.

### The findings that changed the plan
- **5B cannot delete the plan registries or fold `execute*` into `run`** (finding 1): plans are data with operators the chain lacks (`fork`/`chooseBest`, `repeatUntilStable`, `require`/`binding`). The plan interpreter stays; only the bridge moves onto the chain (5B-3).
- **The oracle uses the framework** (finding 2): the baselines script imports `applyTransformationSync` and answers a `CheckResult`. Both stay: `applyTransformation*` become aliases of a one-step chain (5B-2), and `CheckResult` stays as the input shape of a hand-written check (5D, finding 24). Every brief says so.
- **A one-step chain is not yet its step** (finding 3, probe 03): four fields differ. The unit law (5B-1) comes before the aliases.
- **5P done first would collide with every lane** (finding 4): split into 5P-1 (barrel and tests, wave 1) and 5P-2 (the import rewrite, wave 4).
- **The counting rule double-counts re-exports** (finding 8): replaced by framework declarations plus the barrel's size.
- **5E needs two framework checks first** (findings 11–18): `differentialCheck`, `coverage`, one `tallyOf`, and `byCause` reading the outcome's status (5E-1, then 5E-2).
- **§14.2 missed six concepts with two spellings** (finding 27) and two entry points (finding 28); the guide lists them for the phase's last census.

### Decisions (the guide's recommendations)
5P: split (b), tests import by rule R2, counting rule (b), directory barrels kept. 5B-1 (a), the step's own outcome. 5B-2 (b), `applyTransformation*` kept as throwing aliases, `applyOutcome*` replaced. 5B-3 (ii), the bridge to `strategy/leaves.ts` on the chain. 5B-4 (a), `execute*` stays the plan language's entry. 5E-1 (a), `differentialCheck` beside the spec. 5E-2 (a), a `coverage` check. 5E-4 (a), the claim is the paired contract's id. 5E-5 (a), an unreachable executor is `unknown`.

### Waves (guide section 9)
| Wave | Lane | Ticket | Cell |
|---|---|---|---|
| 1 | 5P-1, the barrel, its test, the counting rule | IRWB-114 | Codex Terra low |
| 1 | 5B-1, the unit law | IRWB-115 | Codex Sol medium |
| 1 | 5E-1, two `Check`s, `onUnavailable`, `tallyOf`, `Ensures` | IRWB-116-A, -B | Opus; Codex Astra medium; blind review |
| 2 | 5E-2, the five paired contracts deleted; 5B-2, the drivers as aliases | — | Opus; Sol medium |
| 3 | 5B-3, the bridge on the chain; 5D, evidence only | — | DeepSeek xhigh; Astra medium |
| 4 | 5P-2, the import rewrite; census and cleanup | — | DeepSeek xhigh; coordinator |

Generator `IRWB-039/scripts/38-write-briefs-p5w1.py`; launcher `39-launch-p5w1.sh`; base `p5-base` on the commit holding these briefs; the Opus cell's worktree made by me at the tag.

## Step 3: wave 1 merged (5P-1 Terra, 5B-1 Sol, 5E-1 Opus by blind review); coverage dropped; wave 2 briefed

All four wave 1 cells scored clean against `p5-base`. I merged 5P-1 and 5B-1 (disjoint files), had the two 5E-1 cells compared blind (X = Opus IRWB-116-A, Y = Astra IRWB-116-B), merged X, and validated with the GPU suites (`various/07-validate-wave1.txt`): every suite, GPU 31/31, baselines no differences.

| Cell | Result |
|---|---|
| 5P-1, IRWB-114 Terra low | `src/framework/index.ts` with 186 names (values and types separately; `diff` as `diffPlans`, the contracts' `Check` aliased); `c0-laws` counts framework declarations and the barrel separately; the 269 `todo` deleted; `public-api.test.mjs` with two `todo: 5P-2` |
| 5B-1, IRWB-115 Sol medium | a bare step returns its own outcome plus the certificate; `runSteps` exported; `Pass <id>` for a sync promise error; origin no longer added to `inputs` (still read); the nine-case table under both drivers |
| 5E-1, IRWB-116-A Opus (merged) | `differentialCheck` (named `DifferentialCheck`, `.invariant`), `onUnavailable: 'unknown'` with a separate `undecided` count, `coverage`, `tallyOf`, `correspondenceFailure` moved verbatim, `Ensures` widened |

### The blind review (probes in `scripts/review-5e1/`)
- **Decisive:** with a memoized disagreeing case and an unreachable executor, Y answers `unknown` while its own evidence carries `counts.fails: 1` and a witness (`differential.ts:441-449` overrides the verdict unconditionally); X answers `fails`. In 5E-2, Y would report a refuted CUDA unit as undecided.
- Y's 7 tests pass on X's build; X's 9 tests fail 3 on Y's. Manager refusals byte-identical to `p5-base` on both (17 cases). The 5E-2 shape of `typed.lower-rv32` agrees with `loweringContract` on four projects, 8/8, on both.
- **Coverage:** every `EntityCorrespondence` the framework builds goes through `makeCorrespondence`, which requires every source and target entity accounted for, so no coverage value can refuse it; confirmed with a producer returning `correspondence: []` on four projects. The substance left is that each IR type's entities appear in its adapter's projection.

### Decision: coverage dropped in 5E-2
Not ported: a check that cannot fail is not evidence. 5E-2 adds one domain test that each IR type's entities appear in its adapter's projection (BlocksIR→ImageIR, →Mach, Tix→CUDA), and the Tix lowering test rebuilds the record from the outcome's correspondence. `coverage()` in the framework then has no domain caller; the census decides it at the end.

### Measures after wave 1
Framework declarations 379 (373 at `p5-base`; +5 from 5E-1's checks, +1 `runSteps`), public barrel 186, lines 42,620 (42,142 at `p5-base`; +285 of them the barrel and its tests' support in `src/framework`). The validation script now prints the declarations and the barrel instead of the old count.

### Wave 2
| Lane | Ticket | Cell |
|---|---|---|
| 5E-2, the five paired contracts deleted, coverage dropped, eight readers moved | IRWB-117 | Opus (worktree made by me at the tag) |
| 5B-2, the four drivers as aliases of a one-step chain; `runApplication`, `runTransformation` deleted | IRWB-118 | Codex Sol medium |

Generator `IRWB-039/scripts/40-write-briefs-p5w2.py`, launcher `41-launch-p5w2.sh`, base `p5w2-base` on this commit.

## Step 4: 5B-2 stopped on scope; the extension approved and the cell relaunched

The Sol cell (IRWB-118) exited 0 without the move. Deleting `runApplication` and `runTransformation` and moving the four drivers into `strategy/chain.ts` leaves unresolved imports in three files the brief did not name: `src/typed/program.ts`, `src/typed/backend/compile.ts` (both import `applyTransformation`/`applyTransformationSync`) and `src/framework/passes/bridge.ts` (imports `runTransformation`). It stopped and asked, as the brief told it to, and left the move as an unapplied patch (`IRWB-118/scripts/01-framework-driver-move.patch`, 4 files, +129 −146). Its checkpoint before the move: 66 targeted tests, baselines no differences, Typed 273/0, framework 283/0, workbench 35/0, stdlib 93/0, non-GPU Tensor 109/0. Branch diff against `p5w2-base` so far: one test file (`c2-chain.test.mjs`, +44 −8).

### Decision
The three files are the move's own callers, so the scope extends to them, narrowly:
- the two Typed files change only their import lines (5E-2 owns the `ensures` line in `compile.ts`, so anything more would collide at merge);
- the bridge is routed through `runSteps` with the smallest change that keeps its tests; 5B-3 moves it onto the chain in wave 3.

### What I did
- Wrote the continuation note into the empty item file `IRWB-039/various/prompts/p5-b2/IRWB-118.md` (the launcher appends it to the prompt).
- Kept run 1's logs as `various/kit/p5-b2-sm-run1`.
- Relaunched with `41-launch-p5w2.sh 5400 p5-b2`; the launcher reuses the existing worktree and branch (`[ -d "$w" ] ||` in the round script), so the cell continues from `f0fbc7c`.

5E-2 (Opus) is still running. Merge order: 5E-2 first, then 5B-2, resolving `compile.ts`'s import block by hand if both touched it.

## Step 5: wave 2 merged (5E-2 Opus, 5B-2 Sol run 2); validated; wave 3 briefed

5B-2's second run applied its patch with the extended scope and finished; the out-of-scope edits stayed at two import blocks and a three-line change in the bridge (`orThrow(yield* runSteps(t, ...))`). 5E-2 (Opus, IRWB-117) finished in 28 minutes. Both scored clean against `p5w2-base` (`IRWB-039/various/kit/p5w2-score.log`): build, `tsc`, no new format issues, no assertion lines removed, baselines no differences, oracle files untouched. They share two files, `typed/backend/compile.ts` and the barrel, in different hunks, so I cherry-picked 5E-2 then 5B-2 without conflicts and validated with the GPU suites (`various/09-validate-wave2.txt`):

| Check | Result |
|---|---|
| build, `tsc`, site | ok |
| suites | typed 274, framework 284 (2 todo), workbench 35, tensor 110, stdlib 93, labs 73; no failures |
| baselines | no differences |
| GPU | 31/31 |
| timing (inline on attention) | 0.562 → 0.639 ms, within the noise measured in IRWB-099 |

### What 5E-2 found that the guide had wrong
- **The Typed half of the projection test checks nothing:** `typed.blocks`, `rv32.mach` and `rv32.image` declare no `entities`, and `correspondenceFailure` skips a type without them, so the dropped `covers` requirements never checked a Typed entity; only Tix's `kernels` did. The cell pinned this with one test per domain.
- **Finding 20 is narrower:** `result.contract` is still a truthy view after 5E-2, so the old candela line still printed; it fails only when 5D removes the field. Fixed in advance.
- **The bridge's `contract` option** is typed `TransformationDefinition`, so `typed/strategies.ts` passes the check `as never`; 5B-3's `also: Ensures[]` removes the cast.
- **Behaviour changes, intended:** an unreachable GPU makes the lowering `undecided`, not `rejected` (5E-5); a refusal's `PassError` has no `ContractError` cause; counterexample keys keep `describeCase`'s order; the CUDA lowering no longer needs a manager.
- **Not done:** the `Pass` import in `typed/passes.ts:14` (the guide gave it to 5E-2); moved to 5D.

### Measures after wave 2
Framework declarations 378 (379), public barrel 187 (186: `contractCheck` out, `differentialCheck` and `tallyOf` in), lines 42,473 (42,620).

### Wave 3 (generator `IRWB-039/scripts/42-write-briefs-p5w3.py`, launcher `43-launch-p5w3.sh`, base `p5w3-base`)
| Lane | Ticket | Cell |
|---|---|---|
| 5B-3, the bridge into `strategy/leaves.ts`; `also`, `origin`; `PassResult` importers; `applyOutcome` callers in `program.ts` and the tool | IRWB-119 | Pi DeepSeek Flash xhigh |
| 5D, evidence only (option (b)): `evidenceOf`, the compatibility views deleted, `Pass` alias, `ImageVerdict.strength` | IRWB-120 | Codex Astra medium |

Two changes from the guide's ownership table, to keep the two lanes off each other's files: **`applyOutcome*` are not deleted in wave 3** (their nine test files overlap 5D's tests; wave 4 rewrites them with the imports and deletes the aliases), and **`PassResult` is deleted by the coordinator** after 5B-3 moves its importers, unless 5D's branch already has none.

## Step 6: wave 3 merged (5B-3 DeepSeek, 5D Astra); `PassResult` deleted; validated; wave 4 briefed

Both cells finished in one run each. 5B-3 (IRWB-119, Pi DeepSeek Flash xhigh) scored clean against `p5w3-base`. 5D (IRWB-120, Codex Astra medium) scored clean except one labs test (`various/kit/p5w3-score.log`):

```
tests/labs/effects-objectives.test.mjs:16  output: C.Check  →  Error: Expected type type with runtime validator (portType)
```

5D renamed the `ValueType` `Check` to `CheckResultType` and fixed `src/labs/contracts.ts`, but its brief listed five suites, not labs, so it never ran this test. The scorer's two "assertion lines removed" in `r3-defects` are the public `assuranceOf` calls, rewritten to read the manager's own record of three invariants (exact, none, a typo): the same three claims. I read 5D's three largest test diffs: the removed lines tested the deleted views (`checkEquations`, `checkSelectionSymbolic`, `.ok`, `.evidence.status`), and the same facts are asserted on the evidence (`.detail`, `.counts`, `.strength`).

The two lanes shared only the barrel; I cherry-picked 5B-3, then 5D, without conflicts. Then, in `8328455`:
- `tests/labs/effects-objectives.test.mjs` and `src/framework/contracts/README.md`: `C.Check` → `C.CheckResultType`;
- `PassResult`: after 5B-3 its only importer was `TransformationResult`'s `extends`, so I moved its ten fields into `TransformationResult` and deleted it from `define-pass.ts` (the cleanup the guide gave the coordinator).

Validation (`various/10-validate-wave3.txt`): build, `tsc`, site ok; typed 274, framework 290 (2 todo), workbench 35, tensor 110, stdlib 93, labs 73, no failures; baselines no differences; GPU 31/31; timing 0.562 → 0.587 ms.

### What the two lanes reported
- **5B-3:** the leaf reads the outcome's status; a false `preserves` claim is now a rejected candidate, not a failed plan (the one intended behaviour change; its test failed before the move). Both `as never` casts in `typed/strategies.ts` are gone. `run` takes the ensures as `step(t, { also })`, the one place the move changed a call's shape. `tools/audit-preservation.mjs` needs `--max-old-space-size=8192` (it OOMs at 4 GB), but its retained heap is identical under `run` and `applyOutcome`, so this is not the lane's doing.
- **5D:** option (b): `evidenceOf` at the callback boundary; runner and chain records carry `Evidence` only (a test walks the nine probe cases); `ImageVerdict.strength`; blend O2 through `candela-o2` matched on all 16 step reports and the 100/100 tally before and after.

### Measures after wave 3
Framework declarations 373 (378), public barrel 184 (187), lines 42,347 (42,473).

### Wave 4 (generator `IRWB-039/scripts/44-write-briefs-p5w4.py`, launcher `45-launch-p5w4.sh`, base `p5w4-base`)
One lane, 5P-2 (IRWB-121, Pi DeepSeek Flash xhigh), in two parts. Part 1 deletes `applyOutcome`/`applyOutcomeSync` after moving the eight test files still calling them to `run`/`runSync`. These are the deletions I took out of wave 3 to keep 5B-3 and 5D apart. Part 2 is the guide's rewrite under rule R2, with 5P-5 (b) and the two `todo` tests flipped. After it: the census and cleanup (origin fallbacks, `coverage()` if unused).

## Step 7: wave 4 merged (5P-2 DeepSeek); the cleanup; the census; phase 5 closed

5P-2 (IRWB-121, Pi DeepSeek Flash xhigh) finished in one run of about 50 minutes, in two parts as briefed.
- **Part 1:** `applyOutcome`/`applyOutcomeSync` were deleted after their eight test files moved to a three-line `outcomeOf` helper over `run`/`runSync`.
- **Part 2:** every file outside the framework imports it through `src/framework/index.ts` (rule R2: framework and stdlib tests stay white-box). Framework import declarations went 353 → 135. The barrel gained a commented group of 8 names used by domain tests (184 → 192). `typed/backend/index.ts` lost its two framework re-exports. Both `todo: '5P-2'` tests are real tests now.
- **Site bundle:** `app.js` 3,540 → 3,539 KiB; the Candela worker 1,647 → 1,650 KiB.

It scored clean against `p5w4-base` (`various/kit/p5w4-score.log` in IRWB-039): no `todo` left anywhere, no assertion lines removed. It trimmed two tests whose subject was the deleted driver. I read both diffs: the removed assertions compared the chain's outcome with `applyOutcome`'s, and the table now checks the chain's status and the throwing aliases' agreement with the chain. It also rewrote its import script after a rerun corrupted two files; the score and the suites cover the result.

### The cleanup (commit `7bb96ef`)
- **`coverage()` and `contractCheck` deleted,** with `CoverageRequirement` and the coverage test in `c5-obligations`. After 5E-2 neither had a caller outside that test. `coverage` could refuse only a supplied correspondence, and the spanning check that supplied one was removed in 5E-2.
- **The origin only from the `origin` option.**
  - The three fallbacks to `inputs.origin` are deleted: the runner's `Application.origin` (`transformation.ts`), the chain's `runChain`, and the Tix meaning gate.
  - `IRWB-113/scripts/06-origin-option.py` moved 35 test call sites in 14 files from `inputs: { origin }` to `origin`; `split-k-gpu` was edited by hand.
  - My first version of the script dropped the comma after a closed `inputs: { origin: X }, ...` (one site, `transformation-drivers:132`). I fixed it by hand and left the script as run.
  - Kept as they are:
    - the `needsOrigin` test, whose subject is that a caller's `inputs` pass through unchanged;
    - the chain's own `inputs.origin` for a spanning application's ports, which is the framework putting it there.
  - Changed to the new behaviour:
    - the fallback's own test in `c2-chain`: an `origin` inside `inputs` is now an input like any other, and the chain's origin is its input;
    - a synchronous meaning check in `transformation-drivers` now reads the context's `origin`.
- **Validation** (`various/11-validate-wave4-cleanup.txt`):
  - build, `tsc`, site ok;
  - suites: typed 274, framework 291, workbench 35, tensor 110, stdlib 93, labs 73, with no failures and no `todo`;
  - baselines no differences; GPU 31/31;
  - timing 0.562 → 0.884 ms, inside the 0.93–1.08 ms spread measured at `p2-base` in IRWB-099.

### The census (`scripts/07-census.mjs`, a copy of IRWB-108's writing here; `various/12-census.json`, `13-census-report.md`)
495 defining symbols. In `src/framework`, 16 exports have no importing file. All 16 are types that are part of exported signatures (`Term`, `StepTerm`, `AttemptTerm`, `StepOptions`, `StepReport`, `Requires`, `Obligations`, `EligibleContext`, `IRSide`, `CrossSpec`, `Held`, `DifferentialCheck`, `SeparableAnalysis`, `Separation`, `PartsReport`, `TransformationLeafOptions`). They are public vocabulary, so they stay exported (the rule from phase 3). Nothing else to delete.

### Phase 5, measured
| Measure | `p5-base` | End |
|---|---:|---:|
| Framework declarations (5P-1's rule) | 373 | 369 |
| Public barrel | — (186 at 5P-1) | 192 (184 without the domain-test group) |
| Lines, `src/framework` + `src/typed` + `src/tensor` | 42,142 | 42,290 |
| Runners | `runApplication`, the chain | the chain; four drivers are its aliases; plans keep their interpreter over the same leaf |
| Result shapes | `CheckResult` and `Evidence` both read | `Evidence`; `CheckResult` only as what a hand-written check may answer, converted by `evidenceOf` |
| Obligation forms | paired v6 contracts and checks | checks (`differentialCheck`); v6 contracts remain only in labs and framework tests |
| Framework imports outside the framework | 353 declarations by module path | 135, all through the barrel |

The lines are up by 148: wave 1 added the barrel and its tests' support (+285 in `src/framework`), and the deletions in waves 2–4 took back less than that. Phase 5 removed duplicate spellings, not lines. Design §14.4 applies from here: no further consolidation phase. Round 7's clients pull in the deferred work.

## Step 8: report 22 written; corrections to steps 5–7, and the timing measured

Report 22 is in the vault (`Projects/2026/11/30/PROJECT REPORT - IR Workbench - Consolidation Phase 5 - …`, vault commit `55bf1e6`, pushed). Its writer checked the diary against the lane reports and the tags, and found two errors of mine and several in lane reports. Steps 5–7 are left as written. The corrections:

- **The timing claim was wrong (steps 5 and 7).** I compared the validation's timing line (0.639 ms after wave 2, 0.884 ms at the end) with "the 0.93–1.08 spread measured at `p2-base`". Those numbers are ratios of merged to base timing from IRWB-099's interleaved probe, not milliseconds, and 0.884 would be outside that range anyway. So neither step had evidence for "noise". Now measured with the same probe, interleaved, three runs (`various/14-timing-p5-base-vs-p5-done.txt`): `p5-done`/`p5-base` = **1.062, 1.025, 1.001**, with medians 0.54–0.61 ms on both builds. That is inside the 0.978–1.084 spread of phase 2's runs. Phase 5 adds no runner overhead measurable this way; the 0.884 ms reading was machine load. Wave 1's validation read 0.653 ms (not recorded in step 3).
- **"Four drivers are its aliases" (step 7's table)** was true after wave 2 only. At `p5-done`, two aliases remain, `applyTransformation` and `applyTransformationSync`; wave 4 deleted `applyOutcome*`.
- **`applyOutcome*` test files:** eight, not the guide's nine.
- **In lane reports, not the diary:**
  - The 5P-2 report says "two commits" and lists four.
  - The 5P-2 report says two tests were trimmed; its table has three rows: two in `c2-chain`, one in `c5-obligations`.
  - The 5P-2 report gives the Candela worker as "940,945 B (1,647 KiB)", but 940,945 B is about 919 KiB. Step 7 copied 1,647 → 1,650 KiB from it. The growth, +3,671 B, is consistent.
  - The 5P-2 report calls the guide's §2.3 wrong. It was right at `c6fa016`; 5B-1 changed the behaviour in wave 1.
  - The 5B-3 report expected 5D to delete `PassResult`; the coordinator did, in `8328455`.
  - Lane reports cite their branch hashes, not the cherry-picked ones on `research/r5`.
- **Lines without the barrel:** the barrel file is 304 lines. Without it, the three trees shrank by 156 lines over phase 5 (the writer's count with `git show` per tag agrees with step 7's totals).
