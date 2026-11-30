IRWB-118 is complete on commit `9aacd155c1ef82a5fa4dd75429a48ed511bf764a`. The four transformation drivers and the plan bridge now share the chain runner. Both post-move baseline checks printed `no differences`. The worktree is clean.

[Ticket](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-b2-sm-irwb-118/ttmp/2026/11/28/IRWB-118--drivers-as-aliases-of-a-one-step-chain/index.md) · [Report](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-b2-sm-irwb-118/ttmp/2026/11/28/IRWB-118--drivers-as-aliases-of-a-one-step-chain/analysis/01-5b-2-report.md) · [Diary](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-b2-sm-irwb-118/ttmp/2026/11/28/IRWB-118--drivers-as-aliases-of-a-one-step-chain/reference/01-diary.md)

- `src/framework/strategy/chain.ts` defines the four aliases, preserves both overload sets, and retains the exact pending-store diagnostic.
- `src/framework/passes/transformation.ts` removes both old runners and folds `ApplicationCheck` into `Ensures`.
- `src/framework/passes/index.ts` re-exports all four drivers, including the baseline oracle’s entry point.
- `src/framework/index.ts` repoints the three public driver names to the chain.
- `src/framework/passes/bridge.ts` delegates to `runSteps` while preserving plan records and refusal handling.
- `src/typed/program.ts` and `src/typed/backend/compile.ts` update driver imports only.
- `tests/framework/c2-chain.test.mjs` extends the nine-case law to all four aliases and adds null-parameter and pending-store regressions. It is the only changed test file.

The six driver test files passed **66 tests**, and the guide’s nine-case probe matched the driver and chain results. `npm run build`, `npm run check`, and the site build passed.

| Suite | Pass | Fail | Skip | Todo |
|---|---:|---:|---:|---:|
| Typed | 273 | 0 | 2 | 0 |
| Framework | 283 | 0 | 0 | 2 |
| Workbench | 35 | 0 | 1 | 0 |
| Stdlib | 93 | 0 | 0 | 0 |
| Tix without GPU files | 109 | 0 | 0 | 0 |

Framework declarations went from **379 to 378**, public barrel names stayed at **186**, and tracked lines across Framework, Typed, and Tix went from **46,626 to 46,608**.

Changed files passed Prettier. The repository-wide check still flags five unchanged files. Two comments in `passes/outcome.ts` still refer to the deleted runners and are outside this lane’s scope. GPU validation remains with the coordinator at merge.