Lane 5B-3 is complete. Summary:

**Ticket / report**
- Ticket: `ttmp/2026/11/28/IRWB-119--lane-5b-3-the-plan-bridge-into-strategy-leaves-ts-on-the-chain/`
- Report: `…/analysis/01-report.md`; design note `…/design-doc/01-design-the-plan-bridge-in-strategy-leaves-on-the-chain.md`; diary `…/reference/01-diary.md` (4 steps); probe `…/scripts/01-audit-memory.mjs`

**Changes, file by file**
- `src/framework/strategy/leaves.ts` (new) — `passAlgorithm` + `analysisAlgorithm` on `runSteps(step(t, { params, also }))`; options `{ manager, store, origin, also, onResult }`; `rejected`/`undecided` → `ctx.reject('contract-rejected', …)`, `ineligible` → thrown.
- `src/framework/passes/bridge.ts` (deleted, 106 lines) — with `BridgeOptions` and the dead `metricsAlgorithm`.
- `src/framework/strategy/index.ts` — `export * from './leaves.js'`.
- `src/framework/passes/index.ts` — bridge line dropped; the four drivers stay (the oracle's import still works).
- `src/framework/index.ts` — `passAlgorithm` repointed to `strategy/leaves.js`; `applyOutcome` and `PassResult` removed (187 → 185 names).
- `src/framework/passes/outcome.ts` — two comments now name `run`/`runSync` and `applyTransformation*`.
- `src/typed/strategies.ts` — `also: [contract]`, `origin: p.origin`, `onResult: opts.onResult` (both `as never` casts gone); `TransformationResult`.
- `src/typed/project.ts`, `src/tensor/strategy.ts`, `src/tensor/index.ts` — `PassResult` → `TransformationResult`; `tixAlgorithm` passes `origin`.
- `src/typed/program.ts` — `applyOutcome` → `run(step(pass, { also: [contract] }), …, { origin: this.origin })` (`run` takes a term, not an `ensures` option).
- `tools/audit-preservation.mjs` — `applyOutcome` → the chain's `run` (bound as `apply`: the loop owns `run`).
- `tests/framework/ext-e3-e6.test.mjs` — imports from `strategy/index.js`; four new leaf-law tests (refusal → rejected candidate, ineligible → failed plan, false `preserves` → rejected candidate, origin/inputs + the `pass` record). The `preserves` test failed before the move (`'failed'` vs `'rejected'`) — the one intended behaviour change.

**Acceptance**
- Named tests: `ext-e3-e6` 11/11; `typed/strategies` 6/6, `tensor/plans` 5/5, `r3-tix-in-plans` 1/1 unchanged; drivers' seven files 67/67 unchanged.
- Numbers: framework declarations 378 → 378; barrel 187 → 185; lines framework 12,909 → 12,899, typed 24,290 → 24,289, tensor 5,274 → 5,278 (total 42,473 → 42,466); barrel file 286 → 284.
- Baselines: `no differences` after the move and at the end (`timing: 0.562 -> 0.629 ms`).
- Suites (non-GPU): 121 files, 805 tests, **800 pass / 0 fail / 3 skipped / 2 todo** (the two 5P-2 barrel todos, as at base). `npm run check` clean; `node tools/build-site.mjs` built (50 projects, 17 chapters); Prettier clean on changed files (five pre-existing warnings elsewhere).
- `tools/audit-preservation.mjs` needs more than Node's default heap (OOM at 4 GB; completes with `--max-old-space-size=8192`: 4050 applications, no false claims). Measured with `scripts/01-audit-memory.mjs`: retained heap identical under `run` and `applyOutcome` → not this lane's change.

**Left out / caveats**
- The barrel loses two names, not the one the guide estimated (`PassResult` also loses all four domain importers here).
- `analysisAlgorithm` stays out of the barrel: only `ext-e3-e6` imports it (5P-2 decides).
- `workbench/checked.ts`, `PassResult`'s declaration, the origin fallbacks, the two `applyOutcome*` aliases and their nine test files: untouched, as briefed.
- The `run`-vs-`applyOutcome` shape difference (`ensures` must go in `step(t, { also })`) is the one place the move changed a call rather than a name.

**Last commit:** `000e275` (code commit `f2726b2`).
