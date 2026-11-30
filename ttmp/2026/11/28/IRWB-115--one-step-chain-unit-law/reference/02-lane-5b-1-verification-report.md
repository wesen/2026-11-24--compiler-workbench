---
Title: Lane 5B-1 verification report
Ticket: IRWB-115
Status: active
Topics:
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/strategy/chain.ts
      Note: Bare-step outcome and generator
    - Path: repo://tests/framework/c2-chain.test.mjs
      Note: Law tests and origin regression
    - Path: repo://ttmp/2026/11/28/IRWB-115--one-step-chain-unit-law/scripts/01-count-framework.mjs
      Note: Framework and source census
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T17:05:08.99762876-05:00
WhatFor: ""
WhenToUse: ""
---

# Lane 5B-1 verification report

A bare `step(t)` returns the application's own outcome with the chain certificate attached. The asynchronous and synchronous drivers now drive the exported `runSteps` generator. A promise in a bare step produces the same `Pass <id>` label as the synchronous application driver. Chain steps receive the caller's inputs, and origin still resolves from `ctx.origin`, then `ctx.inputs.origin`, then the chain input. Spanning checks keep their merged inputs.

## Files

- `src/framework/strategy/chain.ts` returns the completed step report's outcome for a bare term, exports the generator and leaves synthetic origin insertion to spanning applications.
- `tests/framework/c2-chain.test.mjs` adds nine fixtures for the law, each run with both drivers, and one origin regression for bare and composed terms. The original test assertions are intact.
- `scripts/01-count-framework.mjs` reproduces the new and old declaration counts and the source-line census.
- `scripts/02-verify.sh` runs the acceptance checks on explicit test files and excludes the GPU test files.

The [design](../design-doc/01-a-bare-chain-step-returns-its-application-outcome.md) was committed first in `6bef5a8`. The test table was committed with active todo callbacks in `82c0d0f`. The implementation and activated tests are in `e59b914`.

## Source census

| Measure | Before (`5e4df2e`) | After (`e59b914`) |
| --- | ---: | ---: |
| Framework declarations, guide §5.3 | 373 | 374 |
| Framework exports, old rule | 378 | 379 |
| Public barrel | absent | absent |
| Framework TypeScript lines | 12,443 | 12,456 |
| Typed TypeScript lines | 24,363 | 24,363 |
| Tix TypeScript lines | 5,336 | 5,336 |
| Total lines, also the total excluding the absent barrel | 42,142 | 42,155 |

## Validation

The 19 new tests passed. They compare the result's own keys and contents (correspondence by pairs), full evidence and obligations, candidate, refusal fields and error code and message. The prepared contracts' execution data is compared structurally, with their per-transaction functions compared by field and kind. The named origin is tested separately from the old inputs channel. The original guide probe reproduced the lane's reported differences before the change and reported agreement on each summarized field and the compared manager execution records afterward.

`npm run build`, `npm run check`, `node tools/build-site.mjs` and Prettier on the changed source and test files passed. Repository-wide `npm run format:check` reports existing warnings in `src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/ir.ts` and `src/typed/model.ts`. All five are identical to the starting commit.

The read-only IRWB-039 baseline command exited zero and printed `no differences`. The oracle compared Typed RV32 image hashes, instruction and edit counts, plus Tix CUDA hashes and optimization revisions. It also printed the informational timing `inline on attention 0.562 -> 2.985 ms per application`. The timing still uses the existing application driver and does not participate in the comparison.

| Node test group | Pass | Fail | Skip | Todo |
| --- | ---: | ---: | ---: | ---: |
| New unit-law and origin tests | 19 | 0 | 0 | 0 |
| Framework, including the 19 new tests | 270 | 0 | 0 | 1 |
| Typed | 273 | 0 | 2 | 0 |
| Workbench | 35 | 0 | 1 | 0 |
| Standard library | 93 | 0 | 0 | 0 |
| Tix, CPU suite | 109 | 0 | 0 | 0 |

The Typed and workbench skips are their existing opt-in Candela tests. The framework todo is the former framework export-count target assigned to 5P-1. The existing framework chain, Typed backend-chain and pipeline, and Tix chain tests passed with their original assertions. GPU test files were excluded for the coordinator's merge run. The isolated verification sessions exited after completing their commands.

## Scope and later work

The brief calls the law `seq(s) = s` and explicitly applies this lane's outcome change to bare steps. A singleton `seq` still follows the explicit sequence semantics. This lane also retains the existing driver aliases, the old origin fallback, and the oracle's `CheckResult` timing gate.

- 5B-2 can delegate the existing drivers to `runSteps`.
- 5B-3 can move the plan bridge onto the chain and migrate origin callers.
- The later cleanup can remove the old origin fallback after those callers migrate.
