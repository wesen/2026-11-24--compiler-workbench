Lane 5P-2 is done, verified and committed.

## Ticket and report

- Ticket: `ttmp/2026/11/30/IRWB-121--lane-5p-2-applyoutcome-deleted-and-every-domain-imports-the-framework-barrel/`
- Design note: `design-doc/01-design-applyoutcome-deleted-the-barrel-regenerated-and-every-domain-file-imports-it-once.md`
- Diary: `reference/01-diary.md` (4 steps)
- Report: `analysis/01-report-lane-5p-2.md`
- Scripts: `scripts/01-barrel-inventory.mjs`, `02-barrel-draft.mjs`, `03-rewrite-imports.mjs`, `04-import-lines.mjs`; outputs in `various/`

## What changed, file by file

**Part 1 (`b9a3607`)**
- `src/framework/strategy/chain.ts` — `applyOutcome`/`applyOutcomeSync` deleted; `applyTransformation*` drive `applySteps` via `driveAsync`/`driveSync` (same `Pass <id>` label).
- `src/framework/passes/index.ts` — only `applyTransformation`, `applyTransformationSync` re-exported from the chain.
- `src/framework/passes/outcome.ts` — header comment names `run`/`runSync` instead of the deleted aliases.
- `src/workbench/checked.ts`, `tools/audit-preservation.mjs` — comments corrected.
- `tests/framework/{c1-evidence,c2-chain,c5-obligations,decision}.test.mjs`, `tests/tensor/{evidence,tolerance}.test.mjs`, `tests/workbench/{checked-lowering,outcome-consumers}.test.mjs` — call sites moved to a three-line `outcomeOf` helper over `run`/`runSync` (certificate stripped); two tests trimmed because their subject was the deleted driver (`c2-chain`'s unit-law loop, `c5-obligations`' 5E-7 list) — named with reasons in the report.

**Part 2 (`139be02`)**
- `src/framework/index.ts` — verification against the rerun probes found **no drift** (the barrel already listed exactly the 183 unique domain names); added the commented group "used by domain tests" with 8 names → 184 → **192** names.
- 129 files in `src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `src/conformance`, `tools/`, `site-src/engine-worker.js` and 57 domain tests — framework imports become one declaration from the barrel (`…/dist|src/framework/index.js`, `.ts` for the worker); namespaces expanded (4 files); the three differential hooks go to the allow-listed `contracts/differential.js`.
- `src/typed/backend/index.ts` — `correspondencePairs`/`traceBack` re-exports deleted (5P-5 (b)).
- `tests/framework/public-api.test.mjs` — both `todo`s flipped; the exactness test widened to the domain test dirs (R2's group).
- `tests/typed/{backend-chain,backend-steps}.test.mjs`, `tests/framework/{c0-laws,c2-chain}.test.mjs` — `correspondencePairs` from the barrel (domain tests) or from `ir/index.js` (framework tests).
- `cf4dc9f`, `fd1f249` — the rewrite script made idempotent after a rerun corrupted two files; ticket topics.

## Acceptance results

- **Suites on the final commit**: framework 292/0, stdlib 93/0, typed 274/0 (2 skipped), labs 73/0, tensor non-GPU 110/0, workbench 35/0 (1 skipped) — **877 pass, 0 fail, 3 skipped**; `public-api` 4/4 with 0 `todo`; `layering` 3/3.
- **Baselines** (after `npm run build`): `no differences from …/various/baselines/main.json`.
- **Numbers**: declarations 373 → **371**, barrel 184 → **192**, lines 42,347 → **42,373** (framework 12,829→12,806, typed 24,260→24,302, Tix 5,258→5,265); framework import declarations **353 → 135**, import lines 589 → 631. Site bundle: `app.js` 3,540 KiB → **3,539 KiB** (−418 B), Candela on-demand worker 1,647 KiB → **1,650 KiB** (+3,671 B).
- `npm run check` clean; `node tools/build-site.mjs` builds; `npm run format:check` fails only on the 3 files already unformatted at the base.

## Left out / possibly wrong in the brief

- Two files keep a second barrel declaration because the import sits inside a function (`tests/typed/candela.test.mjs`, `tests/typed/outcome-consumers.test.mjs`); merging would make a lazy load eager.
- `src/labs/strategy-leaves.ts` keeps `declare module '../framework/strategy/ir.js'` — a module augmentation, not an import (the public-api test does not inspect it).
- The guide's 5P-5 (b) says `backend-chain.test.mjs` is the re-exports' only reader: `c0-laws.test.mjs` and `backend-steps.test.mjs` read `B.correspondencePairs` too (both fixed).
- Guide §2.3's "origin in `inputs`" applies to a spanning application only, so `c2-chain` test 6 needed no change (design note corrected).
- `docmgr doctor` still reports one parse error on `various/05-barrel-inventory.md`, a generated probe output (same convention as IRWB-113's `various/*.md`).

Last commit: **`fd1f249`**.
