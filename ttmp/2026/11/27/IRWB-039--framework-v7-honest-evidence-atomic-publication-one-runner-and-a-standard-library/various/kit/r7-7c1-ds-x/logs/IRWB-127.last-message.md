Lane 7C-1 is done. Final state: working tree clean at `1a5a57a`.

## Ticket and documents
- Ticket: `ttmp/2026/12/01/IRWB-127--lane-7c-1-the-lowering-takes-a-schedule-plan/`
- Design note (written and committed before any code): `design-doc/01-lane-7c-1-design-the-lowering-takes-a-schedule-plan.md`
- Report: `reference/02-report-lane-7c-1.md`; diary: `reference/01-diary.md` (5 steps)
- Probe: `scripts/01-schedule-cost.mjs` + `scripts/01-schedule-cost.out.txt`

## File by file
- `src/tensor/strategy.ts` — `SchedulePlan` (`fusion: FusionChoice | 'rule' | 'unfused'`, `loops`/`warps: 'rule' | 'none'`, `split`), `scheduleWithPlan` applying `fusePass`→`loopsPass`→`warpPass` directly, memo keyed by `canonical(['plan', [fn, split, plan]])` (planned) or `canonical(['rule', [fn, fuse, split]])` (today's); `Scheduled.execution` documented absent for a planned schedule.
- `src/tensor/cuda-contract.ts` — `CudaLoweringParams.schedule`, `lowerTix` picks the plan path or today's call, `tensor.lower-cuda` gains an `eligible` running `fusionEligible` on a given `FusionChoice` (so it is an `ineligible` outcome, not a fault), `verify` passes `schedule` into the application; `SchedulePlan` re-exported. Version stays `'5'`.
- `src/tensor/index.ts` — `LoweringOptions.schedule`, threaded through `lowerTixCuda` and `checkLowering`.
- `src/tensor/split-lowering.ts` — the three split functions take `LoweringOptions`/`CudaRunOptions`, so a plan arrives the same way.
- `tests/tensor/schedule-plan.test.mjs` — new, 7 tests.
- `tests/tensor/cuda-outcome.test.mjs` — one header sentence only (`ineligible` is no longer unreachable); assertions untouched.

## Acceptance
- **Tests (all new, in `schedule-plan.test.mjs`):** (1) a plan naming today's decisions prints today's source byte for byte on all 12 corpus functions (fused, stage 2, split); (2) the brief's three-rule plan is today's fused source on every corpus program as written, and is a different unit after `split-sum`; (3) `{fusion:'unfused',loops:'rule'}` = one kernel per statement with tiled contractions (not stage 2 where a contraction exists, stage 2 where none does; split contractions need `split:true`); (4) an ineligible `FusionChoice` gives `status:'ineligible'` with `fusionEligible`'s reason under both drivers, no `result`; (5) memo keyed by the plan (equal plans one entry, key order irrelevant, `execution` absent, results `[unchanged, changed]`); (6) split strategy expressible as a plan, plan's `split` beats the caller's; (7) `split-lowering.ts` passes the plan identically.
- **Numbers:** framework declarations 369, barrel names 192, `src/query` 322 lines, `src/framework/index.ts` 304 — all unchanged (`git diff 152ecf5 HEAD -- src/framework src/query` empty). Scheduling cost (T7-10): one schedule without the memo 0.47–12.1 ms per corpus function (median 2.43 ms, 24 lowerings), memo hit 0.011–0.046 ms ⇒ memo kept, keyed by the plan.
- **Baselines:** `no differences` after `npm run build`, before the change, after it, and on the last commit.
- **Suites (non-GPU):** tensor 117/117, framework 291/291, typed 274 pass + 2 skipped (Candela env-gate), workbench 35 pass + 1 skipped, stdlib 93/93, labs 73/73, query 3/3. `npm run check` clean; `format:check` clean on my four files (three pre-existing warnings are in files I did not touch). `build-site` not needed (no framework/stdlib/workbench change).

## Deviations / left out
- **Deviation from the brief's literal test:** `{fusion:'rule',loops:'rule',warps:'rule'}` is today's source on every corpus program *as written*, but not after `inline`+`split-sum`, where the reduction is a `blocks`/`tail` one and `warps:'rule'` prints lanes today's plain strategy never asks for (`schedulePlan` has no warp node). I kept `warps:'rule' = chooseWarps` (guide §7.4's words) so the knob stays independent; the alternative is one line in `plannedSchedule` plus half of test 2.
- Not built: 7C-2/7T/7K, plan schema beyond fusion, `CudaCheckResult` still has no `ineligible` (an illegal plan through `checkLowering` reports `undecided` with the refusal's message), memo still unbounded.

**Last commit:** `1a5a57a`
