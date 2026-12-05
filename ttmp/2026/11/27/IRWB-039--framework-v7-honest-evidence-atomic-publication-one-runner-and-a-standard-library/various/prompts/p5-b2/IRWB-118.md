## Continuation (coordinator, after run 1)

Your run 1 stopped on a scope question: deleting the old exports leaves unresolved imports in `src/typed/program.ts`, `src/typed/backend/compile.ts` and `src/framework/passes/bridge.ts`. The coordinator approves the following scope extension:

- `src/typed/program.ts` and `src/typed/backend/compile.ts`: change only their import lines (and the call sites' identifiers if a name changes) so they import the drivers from their new home. Do not touch anything else in these files; the `ensures` line of `compile.ts` belongs to another lane (5E-2) running in parallel, and a change near it will collide at merge.
- `src/framework/passes/bridge.ts`: route its pass application through `runSteps` (or the one-step chain driver you created) instead of the deleted `runTransformation`, with the smallest change that keeps its behaviour and its tests. Do not redesign the bridge; lane 5B-3 moves it onto the chain in the next wave.

Continue from your branch as it stands (last commit `f0fbc7c`). Apply your draft patch `ttmp/2026/11/28/IRWB-118--drivers-as-aliases-of-a-one-step-chain/scripts/01-framework-driver-move.patch`, make the three changes above, then finish the acceptance in the brief: build, `tsc`, every suite, the baselines oracle (`no differences`), the counts, your diary and report. Commit at sensible points. If a further file outside this scope blocks you, record it in the report and stop as before.
