IRWB-131-B is complete and ready for blind review. The runner publishes the checked winner once. A CPU probe showed why this matters: rerunning the winning `bind` called its decider again and produced a different revision.

[Ticket](./ttmp/2026/12/01/IRWB-131-B--checked-choice-and-decided-parameters/index.md) · [Final report](./ttmp/2026/12/01/IRWB-131-B--checked-choice-and-decided-parameters/reference/02-report.md) · [Design note](./ttmp/2026/12/01/IRWB-131-B--checked-choice-and-decided-parameters/design-doc/01-choice-on-the-checked-chain.md) · [Diary](./ttmp/2026/12/01/IRWB-131-B--checked-choice-and-decided-parameters/reference/01-diary.md)

| File | Change |
|---|---|
| `src/framework/strategy/chain.ts` | Added `choose`, `bind`, refusal evidence, certificate composition, relation validation and winner publication in both modes. |
| `src/framework/strategy/choose.ts` | Added exact ranking, sampled comparisons at successive looks, and replay from recorded observations. |
| `tests/framework/c7-choose.test.mjs` | Added 20 passing CPU tests covering L1–L8, refusals, pending outcomes, binding, replay and publication races. |
| `scripts/01-cpu-acceptance.sh` in the ticket | Runs all seven requested CPU suites and records their counts. |
| `scripts/02-publication-probe.mjs` in the ticket | Reproduces the revision difference between publishing and rerunning the winner. |

**Acceptance on the final commit:** the baseline oracle printed `no differences`. The build, TypeScript check, changed-file formatting and site build passed.

| Suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Typed | 274 | 0 | 2 |
| Framework | 331 | 0 | 0 |
| Workbench | 35 | 0 | 1 |
| Stdlib | 98 | 0 | 0 |
| Labs | 73 | 0 | 0 |
| Query | 52 | 0 | 0 |
| Tensor CPU | 117 | 0 | 0 |
| **Total** | **980** | **0** | **3** |

The three skips are existing opt-in Candela tests. Framework declarations went from 383 to 393. The public barrel stayed at 192 names and `src/query` at 2,424 lines. `chain.ts` went from 566 to 944 lines, and the new `choose.ts` has 98.

Two interface limits matter for later consumers. The cost API keeps device and workload metadata private, and an `eligible` refusal exposes the runner’s declared ineligibility evidence. The report documents both. GPU validation remains with the coordinator.

The worktree is clean. Final commit `d3fd99401fc2c0956e4a78cced5c1a7614caa267`.