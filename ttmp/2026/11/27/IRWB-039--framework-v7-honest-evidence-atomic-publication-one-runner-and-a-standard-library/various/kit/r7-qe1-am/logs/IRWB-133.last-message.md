IRWB-133 is complete. Both fixed planners passed **6,000 independent comparisons** against the reference evaluator across all 30 corpus queries. The differential rejected all six operator mutants with database witnesses. The Typed and Tix baseline oracle printed **`no differences`**.

[Ticket](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/r7-qe1-am-irwb-133/ttmp/2026/12/01/IRWB-133--q-e1-physical-query-plans-and-checked-lowering/index.md) · [Report and per-test inventory](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/r7-qe1-am-irwb-133/ttmp/2026/12/01/IRWB-133--q-e1-physical-query-plans-and-checked-lowering/reference/02-physical-query-execution-report.md) · [Detailed diary](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/r7-qe1-am-irwb-133/ttmp/2026/12/01/IRWB-133--q-e1-physical-query-plans-and-checked-lowering/reference/01-diary.md)

### Changes by file

| File | Change |
|---|---|
| `src/query/physical.ts` | Added the physical IR, adapter, validator and sorted-input checks. |
| `src/query/execute.ts` | Implemented every physical operator, deterministic work counting, arrival-order FLOAT hash aggregation and exact sorted aggregation. |
| `src/query/lower.ts` | Added checked `query.lower`, the `naive` and `rule` planners, sort enforcers and `implements`/`enforces` correspondence. |
| `src/query/observe.ts` | Added physical execution to the existing result and error observation. |
| `src/query/contract.ts` | Widened the differential’s subject port to accept validated logical and physical artifacts. |
| `src/framework/index.ts` | Exported the existing `within` constructor. |
| `tests/query/execute.test.mjs` | Added corpus comparisons and focused tests for strict errors, cancellation, duplicate join keys and NULLs. |
| `tests/query/lower.test.mjs` | Added relation, eligibility, correspondence and operator-mutant tests. |
| `tests/query/observe.test.mjs` | Updated the unsupported-IR fixture to `query.unknown` now that `query.physical` executes. |

The executor preserves strict errors by evaluating potentially overflowing join residuals on every pair, including nonmatches. It checks INT SUM overflow on the exact final total. On the 64-by-64 unique-key probe, both joins returned 64 rows. The nested loop counted 4,224 work units and the right-build hash join counted 384.

### Acceptance

| CPU suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Typed | 274 | 0 | 2 |
| Framework | 311 | 0 | 0 |
| Workbench | 35 | 0 | 1 |
| Stdlib | 98 | 0 | 0 |
| Labs | 73 | 0 | 0 |
| Query | 71 | 0 | 0 |
| Tensor, excluding GPU | 117 | 0 | 0 |
| **Total** | **979** | **0** | **3** |

All **19 new tests** passed. The three skips are existing opt-in Candela tests. Build, TypeScript check, scoped Prettier and site build passed.

Framework declarations stayed at **383**. Public barrel names grew from **192 to 193**, barrel lines from **304 to 305**, and query-source lines from **2,424 to 3,225**.

One handoff detail affects wave 3. The framework’s native derivation supports one correspondence label, so the lowering emits the two required labels explicitly and records the planner choice in `certificate.steps[i].outcome.result.report`. The cost planner and GPU suites remain with their assigned lanes.

The worktree is clean. The final commit changes ticket records only. **Last commit** `2d3c090f5a58279878df9928f6e90b32547d6e32`.