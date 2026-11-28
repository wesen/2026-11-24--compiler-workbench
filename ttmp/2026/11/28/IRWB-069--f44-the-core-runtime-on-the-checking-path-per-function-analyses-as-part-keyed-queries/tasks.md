# Tasks

## Done

- [x] Read the brief and the intern guide; ticket, diary, design note
- [x] E1 as IRWB-066 left it, and where one edit's cost goes on the default path (scripts 01, 02, 03)
- [x] The runtime back in `src/framework/core/` with its tests and conformance tutorial
- [x] A synchronous path in the runtime over `core/steps.ts` (`runSync`, `requireSync`, `ctx.requireNow`)
- [x] Separable analyses in the analysis manager: part queries keyed by fingerprint, a combining query, early cutoff
- [x] Typed's six analyses over `functionsPartition`
- [x] Runtime bounds for a long-lived manager (`maxRuns`, cache capacity), task-indexed LRU cache
- [x] Tests: `tests/framework/separable-analysis.test.mjs`, `tests/framework/runtime-sync.test.mjs`, `tests/typed/analyses-by-part.test.mjs`
- [x] E1 on the real path, base build against this build, interleaved (scripts 06, 07)
- [x] Corpus compile time under O2 and `speed`, interleaved (scripts 05, 10)
- [x] Baselines check, suites, `npm run check`, site build
- [x] Report

## Not done (see the report, "Left out")

- [ ] The meaning check as closure-keyed queries (outside the brief's scope list; the report measures what it is worth)
- [ ] Dependencies between part queries (needs a synchronous `ctx.analysis`)
