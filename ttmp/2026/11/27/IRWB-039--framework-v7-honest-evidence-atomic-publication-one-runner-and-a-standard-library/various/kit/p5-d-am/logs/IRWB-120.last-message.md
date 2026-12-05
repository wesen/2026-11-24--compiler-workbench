IRWB-120 is complete. Runner and chain records now carry `Evidence`. Hand-written checks can still return `{ ok, reason?, evidence? }`, which `evidenceOf` normalizes at the callback boundary.

The unchanged baseline oracle printed **`no differences`**. All five requested CPU suites exited successfully. The worktree is clean. Final commit `6ce521e2ef31726a37c877e260572bdb5f6de8c6`.

[Ticket](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-d-am-irwb-120/ttmp/2026/11/28/IRWB-120--evidence-as-the-runner-result-shape/index.md) · [Delivery report](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-d-am-irwb-120/ttmp/2026/11/28/IRWB-120--evidence-as-the-runner-result-shape/reference/02-report.md) · [Diary](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-d-am-irwb-120/ttmp/2026/11/28/IRWB-120--evidence-as-the-runner-result-shape/reference/01-diary.md)

### Acceptance

| Suite | Passed | Failed | Skipped | TODO |
|---|---:|---:|---:|---:|
| Framework | 286 | 0 | 0 | 2 |
| Typed | 274 | 0 | 2 | 0 |
| Tensor CPU | 110 | 0 | 0 | 0 |
| Workbench | 35 | 0 | 1 | 0 |
| Standard library | 93 | 0 | 0 | 0 |
| **Total** | **798** | **0** | **3** | **2** |

All named acceptance tests passed. The new tests compare complete outcomes for both callback spellings at all five callback sites and walk runner and chain results across the nine probe cases. The synchronous promise case produced its expected exception. The three skips are opt-in Candela tests, and the two TODOs belong to 5P-2.

Blend O2 matched on all 16 step reports, six agreement markers and the 100/100 final tally. A ticket-local hook supplied blend to the Candela tool’s hard-coded gallery import. The comparison excluded only elapsed time. `npm run build`, `npm run check`, changed-source Prettier checks and the site build passed.

| Measure | Before | After |
|---|---:|---:|
| Framework declarations | 378 | 374 |
| Public barrel names | 187 | 186 |
| Lines across framework, Typed and Tix | 46,479 | 46,361 |
| TypeScript lines across those trees | 42,473 | 42,355 |

### File-by-file changes

| Source file | Change |
|---|---|
| `framework/check/application.ts` | Added `evidenceOf` and lifted function ensures into application checks. |
| `framework/check/evidence.ts` | Removed `toCheckResult` and `verdictOf`. |
| `framework/contracts/types.ts` | Removed `CheckResult.verdict`. |
| `framework/contracts/definitions.ts` | Renamed the value type to `CheckResultType`, preserving its definition ID. |
| `framework/contracts/differential.ts` | Builds the v6 invariant callback answer directly and drops public `assuranceOf`. |
| `framework/contracts/analysis-manager.ts` | Uses `CheckResultType` and keeps assurance mapping private. |
| `framework/passes/transformation.ts` | Normalizes callbacks, removes `Pass` and records each obligation as `phase`, `id` and `check`. |
| `framework/passes/define-pass.ts` | Removes the inherited result `contract` field. |
| `framework/passes/decision.ts` | Accepts evidence from eligibility and conformance callbacks. |
| `framework/strategy/chain.ts` | Removes the single-step `contract` copy. |
| `framework/index.ts` | Removes obsolete exports and exposes `declared` and `Strength` for domains. |
| `labs/contracts.ts` | Uses the renamed property result type. |
| `tensor/contract.ts` | Returns native evidence for coverage and differential decisions, preserving counterexample diagnostics. |
| `tensor/passes.ts` | Updates the meaning gate’s documented answer type. |
| `typed/backend/steps.ts` | Removes the three validator result projections. |
| `typed/backend/index.ts` | Removes their exports. |
| `typed/passes.ts` | Uses `Transformation` as the base of `TypedPass`. |
| `workbench/checked.ts` | Runs the configured lowering step with `run` and reports evidence strength. |

| Changed test file | What it now checks |
|---|---|
| `framework/c1-evidence` | Normalization, manager-owned records and equivalent requires, eligible and ensures outcomes. |
| `framework/c2-chain` | Exact obligation keys, premises, owed reasons and recursive shape checks on nine cases. |
| `framework/contracts` | Property and proof fixtures use `CheckResultType`. |
| `framework/cross-transformation` | Same-IR and cross-IR result fields and owed evidence. |
| `framework/decision` | Equivalent eligibility and conformance outcomes for both answer forms. |
| `framework/ext-e5` | Sampled assurance on the actual manager record. |
| `framework/one-runner` | Both drivers record the same optimization check and tally. |
| `framework/r3-defects` | Actual manager assurance for exact, missing and unrecognized methods. |
| `framework/transformation-drivers` | Tix tally status under `check.detail`. |
| `tensor/evidence` | Native verdicts, coverage counts and detailed tallies. |
| `tensor/lowering` | Owed CUDA reasons and checked verdicts. |
| `typed/backend-chain` | Chain evidence agrees with direct symbolic selection on the actual artifact. |
| `typed/backend-steps` | Validator strengths, details and direct encoding verdicts. |
| `typed/c1-typed-evidence` | Native equation, encoding and symbolic diagnostics. |
| `typed/lowering` | Sampled image-check strength and exact owed reasons. |
| `typed/outcome-consumers` | A paired differential refusal has no `ContractError` cause. |
| `typed/regex-nfa` | Reads the optimization tally directly. |
| `typed/select-symbolic` | Proved or sampled strength and per-block explanations. |
| `workbench/checked-lowering` | Sampled image strength and declared strength for a pre-check error. |
| `workbench/outcome-consumers` | Declared strength for an owed image check. |

`PassResult` remains because the bridge, Typed and Tix still import it on this branch. Eight GPU test files remain for the coordinator’s merge run.