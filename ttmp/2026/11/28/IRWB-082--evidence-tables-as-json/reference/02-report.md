---
Title: Report
Ticket: IRWB-082
Status: complete
Topics: [typed]
DocType: reference
---

# Report

The two generated verification tables are JSON, loaded by the same typed exports. The generators emit that format including their options. No verifier was run directly and no existing tests or importers changed.

- `src/typed/rules/evidence.json`, `evidence-algebra.json`: original records and options as JSON.
- `src/typed/rules/evidence.ts`, `evidence-algebra.ts`: typed JSON loaders, with the original export names and literal option types.
- `tsconfig.json`: `resolveJsonModule` lets TypeScript copy imports to `dist/`.
- `ttmp/2026/11/25/IRWB-006--rewrite-rules-as-verified-data-and-a-single-assignment-view-of-typed-blocks/scripts/04-verify-rules.mjs`: writes the JSON table and options in its output step.
- `ttmp/2026/11/28/IRWB-072-B--r-b-an-e-graph-over-value-trees-with-verified-rules-equality-saturation-rv32-cost-extraction/scripts/02-algebra-evidence.mjs`: writes the algebra JSON table and options in its output step.
- `scripts/01-json-probe.mjs`: demonstrates Node/TypeScript JSON import and copying; `scripts/02-convert-and-compare.mjs` compares the original committed exports with the JSON and rebuilt loaders.

Validation on implementation commit `c1e2998`:

- Identity: 67 rule records and 40 algebra records and both option objects deep-equal the originals.
- Named rule files: 36 passed, 0 failed, 0 skipped.
- CPU suite across Typed, framework, workbench, stdlib and non-GPU tensor: 671 tests, 658 passed, 0 failed, 3 skipped, 10 todo. The todo tests are explicitly marked future IRWB-079 work; their displayed assertion errors are expected todo diagnostics, not failures.
- `npm run build`, `npm run check`, and `node tools/build-site.mjs`: passed.
- Baseline check: `no differences`; timing report `inline on attention 0.562 -> 1.567 ms per application` is informational.
- `npm run format:check`: failed on six unchanged, out-of-scope files: `src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/evaluate.ts`, `src/typed/ir.ts`, `src/typed/model.ts`. Both changed loaders were formatted.

Line counts: TypeScript files 56,514 before, 52,952 after (−3,562); all files under `src/` 57,340 before, 57,301 after (−39), because that count includes the JSON data. No GPU tests were run as requested. No work remains in this lane.
