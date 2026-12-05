# Changelog

## 2026-11-30

- Initial workspace created

## 2026-11-30

Committed the design note and the base measurements (`f4ce041`): 378 framework declarations, 187 barrel names, 42,473
lines, and `no differences` from the IRWB-039 oracle at `e4e49eb`.

Moved the plan adapter into `src/framework/strategy/leaves.ts` and deleted `passes/bridge.ts` (`f2726b2`): options
`also`/`origin`, the outcome's status instead of `PassError.code` (a false preservation claim is now a plan rejection,
pinned by a test that failed before the move), the lane's `applyOutcome` callers on `run`, `PassResult`'s four
importers on `TransformationResult`, the barrel at 185 names. After the move and at the end the oracle printed
`no differences`; the five non-GPU suites gave 800 pass, 0 fail, 3 skipped, 2 todo.
