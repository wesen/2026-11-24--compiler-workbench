Implemented IRWB-125’s sampled and exact cost comparisons. The four functions are available through the check sub-barrel. Main-barrel publication remains pending because the API census requires a domain importer, and the authorized file scope includes only a framework test.

[Ticket](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/r7-7a-sm-irwb-125/ttmp/2026/12/01/IRWB-125--measured-comparison-evidence/index.md) · [Acceptance report](/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/r7-7a-sm-irwb-125/ttmp/2026/12/01/IRWB-125--measured-comparison-evidence/reference/02-acceptance-report.md) · Last commit `8d77846`

- `src/framework/check/compare.ts` adds comparison evidence, the Hodges–Lehmann estimate, Moses’ interval, exact Mann–Whitney counts, and the tie-corrected normal approximation.
- `src/framework/check/index.ts` exports the comparison API.
- `tests/framework/c7-compare.test.mjs` adds 10 tests, all passing.
- `scripts/01-separation.mjs` replays Probe 02. `scripts/01-separation.out.jsonl` records all 126 cells.

The baseline check printed **`no differences`**. The build, type check, formatting check, and site build passed.

| CPU suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Typed | 274 | 0 | 2 |
| Framework | 301 | 0 | 0 |
| Workbench | 35 | 0 | 1 |
| Stdlib | 93 | 0 | 0 |
| Labs | 73 | 0 | 0 |
| Query | 3 | 0 | 0 |
| Tensor | 110 | 0 | 0 |

Framework declarations went from 369 to 374. The main barrel stayed at 192 names and 304 lines. The check barrel went from 3 to 4 lines, the new comparison file has 206 lines, and `src/query` stayed at 322 lines.

Probe 02 agreed within one trial per cell away from the 1% margin. At the margin, the largest change was 3.5% to 6.0% on the same draws. The reference used strict endpoints and an untied interval. The library uses the requested inclusive endpoint and tie correction.