Completed [IRWB-128](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/r7-qfw-sm-irwb-128/ttmp/2026/12/01/IRWB-128--q-fw-framework-and-term-library-additions/index.md). The [implementation report](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/r7-qfw-sm-irwb-128/ttmp/2026/12/01/IRWB-128--q-fw-framework-and-term-library-additions/analysis/01-q-fw-implementation-report.md) records the design decisions, measurements, and acceptance commands. Last commit `9e88e5e2fba7712186c094b175615709f09a404a`. The worktree is clean.

| File | Change |
| --- | --- |
| `src/framework/relation.ts` | Return `undefined` when either operand has an unknown relation kind. |
| `src/framework/contracts/differential.ts` | Add opt-in proof strength for exhaustive agreement and sound disagreement, preserving the counterexample witness. |
| `src/stdlib/term/rewrite.ts` | Add bounded innermost normalization with a partial term on exhaustion. |
| `src/stdlib/index.ts` | Export the innermost driver and its result type. |
| `tests/framework/c7-relations.test.mjs` | Check unknown kinds and the existing composition table. |
| `tests/framework/ext-e5.test.mjs` | Check both proof options and byte-identical default tallies. |
| `tests/stdlib/rewrite-innermost.test.mjs` | Check scheduling, fixpoint, firing bounds, and exhaustion. |
| Ticket `scripts/01-legacy-tallies.mjs` | Reproduce the serialized tally fixtures. |

**Acceptance:** The baseline oracle printed `no differences`. Build, TypeScript check, scoped Prettier, and site build passed. All 15 focused tests passed, including the eight new tests.

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Typed | 274 | 0 | 2 |
| Framework | 296 | 0 | 0 |
| Workbench | 36 | 0 | 0 |
| Stdlib | 96 | 0 | 0 |
| Labs | 73 | 0 | 0 |
| Query | 3 | 0 | 0 |
| Tensor, non-GPU | 110 | 0 | 0 |

Subprocess cases that failed in the sandbox passed with escalation. The two opt-in Typed Candela cases remained skipped. GPU suites and chain override validation remain with their assigned owners.

The census held at **369 framework declarations, 192 public barrel names, and 322 query source lines**. Framework file line counts went from **55 to 57** for `relation.ts` and **499 to 509** for `differential.ts`.