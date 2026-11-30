IRWB-118 is blocked on three files outside the brief’s scope. Deleting the old exports leaves unresolved imports in `src/typed/program.ts`, `src/typed/backend/compile.ts`, and `src/framework/passes/bridge.ts`. I need approval to update the two Typed imports and route the bridge through `runSteps`.

[Ticket](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-b2-sm-irwb-118/ttmp/2026/11/28/IRWB-118--drivers-as-aliases-of-a-one-step-chain/index.md) · [Report](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-b2-sm-irwb-118/ttmp/2026/11/28/IRWB-118--drivers-as-aliases-of-a-one-step-chain/analysis/01-5b-2-report.md) · [Draft patch](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-b2-sm-irwb-118/ttmp/2026/11/28/IRWB-118--drivers-as-aliases-of-a-one-step-chain/scripts/01-framework-driver-move.patch)

- `tests/framework/c2-chain.test.mjs` checks all four drivers against the nine bare-step cases and pins null parameter forwarding and the pending-store diagnostic.
- `01-framework-driver-move.patch` holds the unapplied changes. It moves the four drivers to `strategy/chain.ts`, deletes both old runners and folds `ApplicationCheck` into `Ensures` in `passes/transformation.ts`, and repoints both barrels.
- `02-non-gpu-suites.mjs` runs the five requested suite groups with GPU test files excluded.

On the working checkpoint, all **66 targeted tests passed**, the baseline oracle printed **`no differences`**, and the build, TypeScript check, and site build passed. Suite pass/fail counts were Typed **273/0**, framework **283/0**, workbench **35/0**, stdlib **93/0**, and non-GPU Tensor **109/0**, with three skips and two existing todos. The source counts remain **379 framework declarations**, **186 barrel names**, and **46,626 lines** across the three trees. Post-move acceptance is pending.

Last commit `f0fbc7cc7b6755e83d6497df36493933e2990fe9`. The worktree is clean.