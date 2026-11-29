# Tasks

## TODO


## DONE

- [x] Ticket, design note (the gate's evidence, D5, the GPU status, optimizeTix's steps), committed first
- [x] Probe 01: no inconclusive element on the corpus under `running` (0 of 29,820)
- [x] Probe 02: the gate's verdicts before the change, on five programs
- [x] The gate returns Evidence: an inconclusive element decides nothing (the differential's `inconclusive` hook),
      "No conclusive case" under `running` is `unknown` (D5)
- [x] The GPU check: a check that cannot run is `undecided`, not a rejection (tested with runners that fail)
- [x] `optimizeTix` returns each step's evidence; `tixMeaning` unchanged
- [x] Four existing tests updated with before/after; `tests/tensor/evidence.test.mjs` added (5 tests)
- [x] Suites (713 pass, 3 skipped), baselines `no differences`, `npm run check` clean, site builds, Prettier clean
- [x] Diary (13 steps) and report

## Later (outside this lane)

- [ ] Element counts in the gate's evidence (design 4.3): needs `src/framework/contracts/differential.ts`
- [ ] `proved` for a `fails` under `running` (design 4.3, decision 1A-4): needs a soundness field on
      `DifferentialSpec`, same file
- [ ] "No comparable case" as `unknown` (consistent with the framework's "no decided case is unknown")
- [ ] `runCudaUnit` returning an `undecided` lowering status instead of throwing (1D owns the consumer)
- [ ] A check that cannot run answering `unknown` from where it threw, instead of the framework reading a throwing
      check as `fails` (1A's file; Typed and 4D's `solve` exhaustion are the second uses)
