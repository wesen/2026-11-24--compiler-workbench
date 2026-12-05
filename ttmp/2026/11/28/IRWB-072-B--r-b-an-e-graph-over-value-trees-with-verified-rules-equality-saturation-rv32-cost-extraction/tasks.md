# Tasks

## Done

- [x] Read the brief, the intern guide (section 5), the rule tables, the transaction, the backend's selection
- [x] Hot shapes of the corpus after O2 (`scripts/01-hot-shapes.mjs`)
- [x] The e-graph: `src/typed/egraph.ts` (union-find, hashcons, rebuild, e-matching, saturation, extraction by context, explanations)
- [x] The `algebra` rule table and its evidence; two decision procedures (`src/typed/rules/decide.ts`)
- [x] The pass `eqsat` (`src/typed/eqsat.ts`), pipelines `O2+egraph` and `speed+egraph`
- [x] Tests: `tests/typed/egraph.test.mjs`, `tests/typed/eqsat.test.mjs`
- [x] Measurements: instructions (seed 7/10, held-out 1103/20), meaning checks, evidence kinds, budget, cost-model accuracy, compile time, variants (replace, ties, existing tables only, a directed greedy table)
- [x] Design note, diary, report
- [x] Acceptance: baselines, suites, `npm run check`, `format:check`, site build

## Later (not done in this lane)

See the design note's "Later" and the report's "What I would do next".
