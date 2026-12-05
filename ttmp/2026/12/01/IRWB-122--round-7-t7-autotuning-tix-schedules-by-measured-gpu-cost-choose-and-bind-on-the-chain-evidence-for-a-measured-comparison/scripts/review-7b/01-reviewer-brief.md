# Blind review: two implementations of lane 7B (`choose` and `bind` on the chain)

Two independent implementations of the same lane exist, called **X** and **Y**. Decide which one should be merged into the IR Workbench framework, or whether the merge should take one and port specific parts of the other. Judge the code and its behaviour only; who wrote it is irrelevant. Do not read the lane diaries (`reference/01-diary.md`) in either ticket; the design notes and reports are fair to read.

- **X:** worktree `/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/review-7b-x` (detached at f215a59), ticket `ttmp/2026/12/01/IRWB-131-A--*`.
- **Y:** worktree `/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/review-7b-y` (detached at d3fd994), ticket `ttmp/2026/12/01/IRWB-131-B--*`.
- Base of both: tag `r7w2-base` (c8bcaaf). `git diff r7w2-base HEAD -- src tests` in each worktree shows the lane's change.

## What the lane had to build (the specification)
The T7 guide, `ttmp/2026/12/01/IRWB-122--*/design-doc/01-t7-intern-guide-autotuning-by-measured-cost.md`, sections 6.2 (`choose`), 6.3 (laws L1–L8), 6.6 (`bind`), 6.11 (API), 7.6 (the lane), and the interface agreed with the query language, the coordinator's diary `ttmp/2026/12/01/IRWB-122--*/reference/01-diary.md` step 2, points 1–5:
1. each refused alternative's record carries its refusing evidence;
2. the certificate's relation is the chosen alternative's, each alternative's relation in the record;
3. `choose` runs under `runSync` with an exact cost; a sampled cost is async only;
4. `bind` records the decided value in the step's report;
5. `step()` refuses a relation `transformation()` would refuse.
Two clients will build on the merged lane next: Tix's autotuner (sampled GPU costs, a proposer of schedule alternatives, `bind` for schedule decisions) and the query language's pipeline (exact costs by counted work, `runSync`, join-order alternatives).

## What to do
1. Read both diffs, both design notes and both reports. Run both lanes' tests (`npm run build` then `node --test tests/framework/c7-choose.test.mjs`) in each worktree. A detached worktree has no `node_modules`: link the main checkout's (`ln -s ../../../node_modules node_modules` from the worktree root) and remove the link when you finish.
2. **Cross-run the tests:** copy X's `c7-choose.test.mjs` into Y's worktree and run it, and the other way round (rename where only names differ; record each adaptation). A test of one that fails on the other is evidence about the other, unless the test depends on an unspecified choice; say which.
3. **Probe** the behaviours the specification fixes and the clients depend on, with small scripts in this directory (`ttmp/2026/12/01/IRWB-122--*/scripts/review-7b/`, numbered `02-...mjs`), run against each worktree's `dist/`. At least: law L1 with a refused single alternative; L3 (`[a, a]` and `[a, a, c]` with a sampled cost); points 1–5; fused versus stepwise with a store (what is published, how often); `pending` with an ineligible incumbent; a synchronous pending run of a term containing a sampled `choose` (a printer like Tix's `cudaSource` would do this); replay from recorded observations (law L8); a `choose` nested inside an alternative; the certificate when no `choose` ran (must equal today's).
4. Compare the designs where the guide left a choice open (both reports list theirs): which choices are right, which are wrong, and which matter to the two clients.

## Rules
Do not edit either worktree's tracked files and do not commit anything. Do not run GPU tests or `tools/cuda-remote.mjs`. Never kill processes by name or pattern; leave nothing running. Never `git stash`.

## Your final message
Your recommendation (X, Y, or one of them with named parts ported from the other), the decisive evidence (probe or test, with its output), every defect found in each with a reproduction, the cross-run results, and a list of what to port, file and function by file and function. Also write it as `ttmp/2026/12/01/IRWB-122--*/scripts/review-7b/90-review.md`.
