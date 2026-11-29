# Changelog

## 2026-11-28

- Initial workspace created

## 2026-11-28

- Ticket created; design note written before any code and committed first
- Probe 01: the corpus has no inconclusive element under the `running` rule (30 program/pipeline pairs, 780 cases,
  29,820 elements), so D5 cannot move a baseline
- Probe 02: the gate's verdicts before the lane, on the log, no-conclusive-case, F15, F22 and overflow programs
- The gate answers with the framework's `Evidence`; an inconclusive element decides nothing (Kleene conjunction per
  case through the differential's `inconclusive` hook); "No conclusive case" under `running` is `unknown` (D5)
- The GPU check reports `status: 'rejected' | 'undecided'`; a check that cannot run is `undecided`
- `optimizeTix` returns `steps[i].evidence`; `tixMeaning` unchanged
- Four existing tests updated (tolerance, passes ×3, one-runner), `tests/tensor/evidence.test.mjs` added
- Acceptance on `7551e3a`: 713 tests pass across the five suites (3 skipped), baselines `no differences`,
  `npm run check` clean, `dist/site` builds, Prettier clean
- Diary and report written
