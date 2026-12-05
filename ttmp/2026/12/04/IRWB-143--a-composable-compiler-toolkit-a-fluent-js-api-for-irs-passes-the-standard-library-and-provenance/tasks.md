# Tasks

## Done

- [x] Ticket, worktree `.claude/worktrees/irwb-143-toolkit`, branch `irwb-143/toolkit` (diary Step 1)
- [x] Prototype core in `toolkit/src/`: IR, builder, values, fragments, rules, passes, analyses, combinators,
      lowering, side tables, stage graph, traces (diary Step 2)
- [x] Standard library: depthFirst, dominators, loops, scc, dataflow, lattices, fold, dce, verifySSA, asm
- [x] Examples 1–11, 13, 14 as tests; pass-author errors; 300 random programs through O2 and lowering (19 tests)
- [x] The tests under QuickJS with the P4's 56 KB stack (`scripts/01-quickjs-check.mjs`)
- [x] Design doc `design-doc/01-the-toolkit-api-in-examples.md` with verified outputs (diary Step 3)

## Next (design doc section 6)

- [ ] SSA construction from variables (Braun et al.)
- [ ] An ESTree frontend to `mini`, with source positions
- [ ] Out-of-SSA and a linear-scan register allocator writing `tk.regs`
- [ ] `sccp`, `gvn`, `inline`
- [ ] `tk.std.saturate` (equality saturation, example 12)
- [ ] A worklist rule driver
- [ ] Decide where the toolkit lives (this repo or its own); `.d.ts` declarations or not
