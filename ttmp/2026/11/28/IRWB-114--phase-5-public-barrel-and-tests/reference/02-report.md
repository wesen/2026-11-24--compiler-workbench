---
Title: Report
Ticket: IRWB-114
Status: complete
---

# Report

The public barrel lists the current non-test clients' 186 framework names, grouped by defining module; 108 are values and 78 are types. `Check` from contracts is `CheckResultType` and strategy editing's `diff` is `diffPlans`. Inventory probes found no unresolved imports. No domain imports were changed; 5P-2 owns the rewrite and activation of its two tests.

- `src/framework/index.ts`: explicit, sorted single-name exports, with type exports and collision aliases.
- `tests/framework/c0-laws.test.mjs`: counts exported declarations excluding index files and re-exports, and separately counts barrel names; removed the obsolete 269 todo because its target was dropped.
- `tests/framework/public-api.test.mjs`: checks runtime value exports and prevents framework imports of its public barrel; adds two todo checks for 5P-2's import rewrite and exact surface.
- Ticket scripts reproduce the inventory, draft and final barrel; generated inventory evidence is retained in `various/`.

Measurements: old rule 378 (guide's base count); new rule 373 declarations, barrel 186. Framework + Typed + Tix TypeScript lines: 42,142 before; 42,427 after (42,142 without the new barrel). The increase is the 285-line explicit barrel.

Validation on implementation commit 927d2f6: `npm run build`, `npm run check`, and `node tools/build-site.mjs` passed. The focused public API, c0 laws and layering tests: 17 pass, 0 fail, 2 todo. All requested non-GPU suites: 768 tests, 763 pass, 0 fail, 3 skipped, 2 todo. Baseline oracle printed `no differences`. The format check for the new barrel and public API test passed; repository-wide `npm run format:check` reports five pre-existing out-of-scope files: `core/data.ts`, `ir/store.ts`, `typed/candela-render.ts`, `typed/ir.ts`, and `typed/model.ts`.

Later: 5P-2 rewrites imports and activates the two todo tests; review namespace and dynamic imports as part of that work. GPU tests are reserved for the coordinator as requested.
