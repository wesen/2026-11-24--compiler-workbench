# Tasks

## Done

- [x] Read the brief, the intern guide and the backend; write the design note before changing code
- [x] `rv32.mach` with its adapter and entity ids per stage
- [x] Split `finish` (`finishAllocated` with `origin`, then `relaxBranches`) and `compileImage` (`assembleImage`)
- [x] The equation validator (`equations.ts`), used for coalescing and for allocation
- [x] The machine interpreter (`mach-interp.ts`) and `rv32.mach-agrees`
- [x] The four transformations and `lowerImageStepped`; `StepRejected` with traces
- [x] Byte identity on the corpus under r0, O2, speed, with default and IRWB-003 options (probe 1)
- [x] Composed correspondence relates the same entities as `imageCorrespondence` (test, probe 2)
- [x] Planted bugs: ten plants, each rejected at its step and traced (test, probe 3)
- [x] Forced merges against the coalescing validator (probe 6)
- [x] The interpreter against the emulator on the physical stage (probe 7)
- [x] Cost: validators against steps and against today's lowering (probes 5, 8, 9, 10)
- [x] `lowerImageValidated`: the same checks in one transformation, selection by elimination
- [x] `rv32.end-to-end` inside the stepped pipeline (`endToEnd: true`)
- [x] Random mutants of allocations against the validator and the emulator (probe 11)
- [x] Report, diary, acceptance runs

## Not done (see the report, "Left out" and "Later")

- [ ] Decide the mutants and forced merges the validator rejects and no run refutes (one read by hand: a different computation with the same result)
- [ ] Symbolic validation of selection
- [ ] `EnsuresCheck` given the step's correspondence (framework), then drop `MachFn.origin`
- [ ] Measure `lowerImageValidated` on Candela
