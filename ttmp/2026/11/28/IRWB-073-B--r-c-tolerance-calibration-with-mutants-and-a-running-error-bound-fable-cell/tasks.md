# Tasks

## Done

- [x] Read the brief, the intern guide (sections 0, 1, 6 to 10) and the gate's code
- [x] Design note with the derivation of the bound, before code
- [x] `src/tensor/error-bound.ts`; tracked evaluation; `meaningGate`'s `rule` option (default `fixed`)
- [x] Mutant generator by class (`tests/tensor/mutants.mjs`)
- [x] Probe 1: soundness and corpus acceptance
- [x] Probes 2 and 3: mutant kills and the tables (before and after, at each case count, against the tolerance)
- [x] Probe 4: the interpreter's cost
- [x] Probe 5: the survivors by stream
- [x] Tests (`tests/tensor/tolerance.test.mjs`)
- [x] Report
- [x] Acceptance: build, check, suites, baselines

## Not done (see the report, sections 7 and 9)

- [ ] `running` as the default rule (the coordinator's decision)
- [ ] A large-magnitude stream in the gate's cases
- [ ] Inconclusive elements in the gate's evidence
- [ ] The operator rules in `src/stdlib/num/` (needs a second client)
