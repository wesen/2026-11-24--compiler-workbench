# Changelog

## 2026-11-29

- Initial workspace created
- Ticket, design note, and the three probes with their "before" numbers; the design note committed before any source
  change (`0cdfb7c`)
- `meaningChecks` (`typed/evaluate.ts`), `contracts` (`passes.ts`), `strongChecks` and `contracts`
  (`cases-strong.ts`), `imageChecks` and `loweringContracts` (`backend/run.ts`), `machContracts` (`backend/steps.ts`)
  and `lowerings` (`backend/compile.ts`) deleted: each factory builds its definition on every call; `caseCache` kept
- Four tests changed (five identity assertions replaced by version/descriptor equality), one acceptance test added:
  two `optimizationContract`s and two `lowerImageChecked`s on one manager
- Probe 05: `SPECS` and `REUSE` across distinct definition objects; the factory versions verified against their
  closures (`imageLowering` reported: constant version, captures in the descriptor)
- Measures: 378 framework names (unchanged), 42,175 -> 42,142 lines, baselines `no differences`, five CPU suites
  green (119 files, 760 tests), `npm run check` clean
- Report written
