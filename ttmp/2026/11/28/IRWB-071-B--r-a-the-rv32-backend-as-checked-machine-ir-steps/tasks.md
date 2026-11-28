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
- [x] Cost: validators against steps and against today's lowering (probes 5 and 8)
- [x] Report, diary, acceptance runs

## Not done (see the report, "Left out" and "Later")

- [ ] The end-to-end `rv32.image-agrees` inside the stepped pipeline
- [ ] The validators as obligations of the one-step lowering, without intermediate artifacts
- [ ] Decide by hand the 8 forced merges the validator rejects and no run refutes
