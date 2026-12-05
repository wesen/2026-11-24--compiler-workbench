---
Title: Diary
Ticket: IRWB-093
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
LastUpdated: 2026-11-29T10:21:44.499560463-05:00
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

## Step 1: why the framework can shrink now; the cleanup's design and lanes

### Prompt Context
> "can we shrink the framework already? or are phase 2-4 necessary first?"

> "ok, then cleanup now."

### What I did
- **The census on the merged branch:** I ran a copy of IRWB-080's census script (`scripts/01-census.mjs`, writing into this ticket's `various/` so IRWB-080's evidence is not overwritten). The classification is in the design's section 2.
- **The design doc** (`design-doc/01-…`):
  - which of phase 5's deletions are independent of phases 2–4 (the old pass spelling, the labs-only contract surface, the six unused plan node kinds, dead exports, duplicate names, the shims), and which are not (the bridge and `run`, the compatibility views, the caches and memos, the hand compositions);
  - a protected list: phase 2's inputs, and tests-only names that test real behaviour;
  - rules, four lanes with disjoint source files, and the cells.
- **Usage measured before the briefs:**
  - the old spelling has 1 source caller (`tensor/index.ts:76`), 2 tools, and about 107 test mentions in 27 files;
  - the transaction path, effects and objectives are used only by labs and tests;
  - `analysis-manager.ts` is 2,143 lines.
- **Briefs:** `IRWB-039/scripts/27-write-briefs-k.py`, launcher `28-launch-k.sh`, base `k-base`.

  | Lane | Ticket | Cells |
  |---|---|---|
  | K1, the old spelling | IRWB-094 | Sol medium; GLM high |
  | K2, the labs-only contract surface | IRWB-095 | Opus |
  | K3, the interpreter as a handler table, without the six kinds | IRWB-096 | Astra medium |
  | K4, dead exports, duplicate names, shims | IRWB-097 | GLM high; DeepSeek xhigh |

### Why
- **Delete before phases 2–4 only what nothing still has to replace.** The other half of phase 5 is the payoff of phases 2 and 3 and stays there.
- **Disjoint source files per lane;** test files may conflict, and I resolve those at merge.

## Step 2: six cells scored, one per lane merged, 459 → 388 exported names

All six cells delivered within the three-hour limit. I scored each against `k-base` with `07-score-lanes.sh`, compared the two-cell lanes file by file, and cherry-picked K2, K3, K4-A and K1-A onto `research/r5` in that order. The merged branch passes every suite, the GPU suites included, the baselines show no differences, and the framework's exported names went from 459 to 388 (`df6aeba`, tag `k-merged`). K3 finished only half its lane; a follow-up cell (IRWB-098, Opus) is moving `verify` and `checkpoint` to labs and deleting `parallel`.

### Prompt Context
> "ok, then cleanup now." (Step 1.)

### What I did
- **Scores** (`IRWB-039/various/results/lanes-scores.jsonl`, `BASEREF=k-base`): every cell built, type-checked, passed every suite and left its worktree clean; none touched an oracle file.

  | Cell | Names after | Notes from the score |
  |---|---:|---|
  | K1-A Sol | 451 | baselines script crashed (8 "differences"): it calls the deleted `applyNativePassSync` |
  | K1-B GLM | 451 | the same crash; both cells ran a ticket-local copy with the timing call ported: no differences |
  | K2 Opus | 438 | no differences |
  | K3 Astra | 443 | no differences |
  | K4-A GLM | 433 | stdlib 93 → 91: deleted the two "the framework re-exports the library" tests with the shims |
  | K4-B DeepSeek | 433 | stdlib 93: rewrote those two tests to check no second path remains |

- **K1, A over B.** The two diffs differ in comments and in type spelling only (A keeps `Pick<TransformationSpec, …>`, B writes the structural type inline). Both removed the old-spelling assertions by porting them, not by deleting the checks. A is the tighter of the two.
- **K4, A over B, with B's two tests.** B renamed the duplicate names in the framework and then imported them back into labs under the old names (`EditResult as TransformationResult`, `NamedVersion as VersionRef`), which keeps the duplicate the lane exists to remove. A renamed through. B's two stdlib tests are better than A's deletion: they assert the shims leave no path through `framework/dataflow`. I took B's two test files on top of A.
- **K2,** the only cell in its lane: the brief was half wrong. The runner does call `verifyTransformationSteps`, which was `beginFrom` plus `verifySteps`; the cell folded those two into one function with the same checks, order and records, and deleted only what the runner never used. `analysis-manager.ts` 2,143 → 1,722 lines; `src/labs` +369 lines (the effect runner, 318 lines, and objectives).
- **K3,** the only cell in its lane: the interpreter is a table of typed generator handlers with `registerStrategyLeaf`; `executeSteps` 737 → 369 lines; `conditional`, `forEach` and `scope` deleted. `verify`, `checkpoint` and `parallel` stayed, because moving them touches `src/labs/lab.ts`, `labs/conformance/03-strategy-contracts.ts` and `workbench/workbench.ts:797`, outside its file list.
- **One conflict,** in `src/labs/conformance/03-strategy-contracts.ts`: K2 added the `../effects.js` import beside the line K4 renamed (`TransformationResult` → `EditResult`). Resolved by keeping both.
- **Coordinator commit `df6aeba`:**
  - ported the baselines script's informational timing call to `applyTransformationSync` with the same accepting gate, as both K1 cells' copies did; the comparison is unchanged;
  - K4-B's two stdlib test files;
  - `scripts/02-validate-merged.sh` and its output `various/04-validate-merged.txt`.

### Validation on the merged branch (`bash scripts/02-validate-merged.sh --gpu`)
| Check | Result |
|---|---|
| build, tsc | ok |
| typed / framework / workbench | 263 / 237 (1 todo, the 269 target) / 34, 0 failures |
| tensor CPU / stdlib / labs | 101 / 93 / 70, 0 failures |
| GPU suites (8 files) | 30 pass, 0 fail |
| baselines | no differences; timing 0.562 → 0.59 ms |
| site | builds |
| exported names in `src/framework` | **388** (459 at `k-base`) |

### What was tricky
- The scorer reported K1's crash as 8 baseline differences. The cause was my own oracle script calling the API the lane deletes; the cells correctly left the script alone and ran a copy.
- Two cells that look the same by diffstat (K4) differed in the one thing that matters for the lane: whether the old names survive under an alias.

### What should be done next
- Merge IRWB-098 when it returns; validate again.
- Correction for the phase 1 record (from the report 18 writer): the IRWB-083 guide has 20 findings, not 17 as IRWB-083 diary step 2 and commit `8bf72fc` say; 4C's probe has five mutants, not four.

## Step 3: K3's follow-up merged (IRWB-098), 388 → 384; the cleanup is done

The follow-up cell moved `verify` and `checkpoint` into `src/labs/strategy-leaves.ts` as leaves registered through `registerStrategyLeaf`, deleted `parallel` with its renderer case, and rewrote the strategy README. I cherry-picked its three commits and validated the branch again: everything passes, the GPU suites included, the baselines show no differences, and the framework exports 384 names.

### What I did
- Launched one Opus agent with `isolation: worktree` and a brief naming `k-merged` as its base.
- Checked its branch descends from `k-merged`, read its report and test list, cherry-picked `k-merged..worktree-agent-…` (3 commits).
- Ran `scripts/02-validate-merged.sh --gpu`; output in `various/05-validate-after-098.txt`.

| Check | Result |
|---|---|
| build, tsc, site | ok |
| typed / framework / workbench | 263 / 234 (1 todo) / 34, 0 failures |
| tensor CPU / stdlib / labs | 101 / 93 / 73, 0 failures |
| GPU suites | 30 pass, 0 fail |
| baselines | no differences |
| exported names | **384** |

### What went wrong
- **The worktree started on `main` (15b327f, the README commit), not on the current branch.** `isolation: worktree` branches from the default branch, not from the coordinator's HEAD. The agent saw that 15b327f was not an ancestor of `k-merged` and ran `git reset --hard k-merged` on its own fresh branch before any work. Future briefs for isolated agents must give the base tag and ask the agent to check it first.

### What I learned
- Framework tests went 237 → 234 and labs 70 → 73: the three tests of `verify` and `checkpoint` moved with the kinds. The cell kept every assertion; the one literal that changed is the kind count in the "all node kinds" test (10 → 9 with `parallel` gone).
- `fork` followed by a `values` transform reproduces `parallel`'s ordered result, so `parallel` was a special case of `fork`.

### The cleanup in numbers (k-base → now)
- Exported names in `src/framework`: 459 → 384 (−75). The round's target is 269.
- TypeScript lines in `src/framework`: 13181 → 12199.
- The lanes: K1 −8, K2 −21, K3 −16 and the follow-up −4, K4 −26 (each measured alone against `k-base`, the follow-up against `k-merged`); they sum to the merged total, so no name was removed by two lanes.

### What should be done next
- The vault report on the cleanup (report 19).
- Phase 2 (IRWB-079 §7), with D1–D9 as working defaults.

## Step 4: vault report 19, and corrections to steps 1–2

An Opus agent wrote the cleanup's vault report from the cells' reports and the git history; I checked one of its corrections against the brief generator, scanned it, and committed and pushed it to the go-go-parc vault (report 19, about 13,900 words). The writer found errors in my own records, listed here; the earlier steps are left as written.

### Corrections
- **Old-spelling test files:** 19, not "about 107 mentions in 27 files" (step 1 and the K1 brief). The 27 included source files and hits on `TypedPassSpec`; IRWB-094-A counted 108 mentions with comments.
- **Interpreter kinds:** `executeSteps` had 13 switch labels, not 19; the 19 was the count of unused `strategy/ir.ts` types.
- **K1 removed 8 names,** not the brief's 7 (`ApplyOptions` too).
- **Time limit:** K2's brief gave four hours, not three (step 2 says "within the three-hour limit"); checked in `27-write-briefs-k.py:32`.
- **K1-A versus K1-B** (step 2, "comments and type spelling only"): A also removed three unused imports in `define-pass.ts`; the tests differ more (B adds a local `gated` helper in seven files). The pick stands.
- **K2's tests:** 5 removed and 3 moved to labs (its report), not "removed eight" (its diary).
