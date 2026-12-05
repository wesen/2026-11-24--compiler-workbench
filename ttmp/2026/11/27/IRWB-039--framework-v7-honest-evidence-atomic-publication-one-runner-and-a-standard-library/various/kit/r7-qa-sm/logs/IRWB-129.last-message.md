Implemented IRWB-129, the Q1 SQL front end, in commit `f846f38553d1be293355757c5a785a6dfa600fd1`. The worktree is clean. [Ticket](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/r7-qa-sm-irwb-129/ttmp/2026/12/01/IRWB-129--q1-sql-query-front-end/index.md) · [Report](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/r7-qa-sm-irwb-129/ttmp/2026/12/01/IRWB-129--q1-sql-query-front-end/reference/02-report.md) · [Diary](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/r7-qa-sm-irwb-129/ttmp/2026/12/01/IRWB-129--q1-sql-query-front-end/reference/01-diary.md)

- `src/query/parser.ts` parses positioned SQL and preserves numeric literal types from their spelling.
- `src/query/bind.ts` resolves names and types, builds the catalog, and emits logical plans with post-order IDs and explicit tie-break keys.
- `src/query/print.ts` renders logical algebra trees.
- `corpus/query/shop/main.sql` includes the worked revenue query and nine others.
- `corpus/query/uni/main.sql` exercises composite keys, grouping, and computed `DISTINCT` ordering.
- `corpus/query/graph/main.sql` exercises self-joins and paths up to six inputs.
- `tests/query/parser.test.mjs` adds three syntax and diagnostic tests.
- `tests/query/bind.test.mjs` adds ten tests for binding, diagnostics, and all 30 expected trees.
- `scripts/01-corpus-trees.mjs` validates the corpus through Q0’s adapter and regenerates the expected trees.

### Acceptance

`npm run build`, `npm run check`, and scoped Prettier passed. The baseline oracle printed **`no differences`**. All five Q1 probes ran unchanged. The repository-wide formatter still flags three pre-existing files, listed in the report.

| Suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Typed | 274 | 0 | 2 |
| Framework | 291 | 0 | 0 |
| Workbench | 35 | 0 | 1 |
| Stdlib | 93 | 0 | 0 |
| Labs | 73 | 0 | 0 |
| Query | 16 | 0 | 0 |
| Tensor CPU | 110 | 0 | 0 |

Framework declarations were **369 → 369**, public barrel names **192 → 192**, barrel lines **304 → 304**, and `src/query` lines **322 → 1,232**.

The report documents three boundaries. An integral FLOAT such as `3.0` retains its output type, but downstream evaluation of `3.0 * a` needs a typed IR literal to preserve FLOAT promotion. `DISTINCT` sort keys must be determined by the selected values. A `SELECT` without `FROM` would require a one-row input operator in the shared IR.