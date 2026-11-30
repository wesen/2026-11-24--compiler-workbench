---
Title: Implementation and acceptance report
Ticket: IRWB-116-B
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/framework/contracts/differential.ts
      Note: Differential execution and availability
    - Path: repo://src/framework/ir/correspondence.ts
      Note: Shared semantic validation
    - Path: repo://tests/framework/c5-obligations.test.mjs
      Note: Executable acceptance
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T17:09:43.59957078-05:00
WhatFor: ""
WhenToUse: ""
---

# Implementation and acceptance report

A differential and a correspondence requirement now run as ordinary obligations on a prepared application. The implementation is commit `abcceb0`. The design was committed at `12f1824` and all seven executable todos at `8c9983c`.

## What wave 2 can use

| File | Change |
|---|---|
| `src/framework/contracts/differential.ts` | `differentialCheck` binds the invariant's ports, retains the typed invariant, and uses the same generator, keys and executor. A rejected batch yields unknown evidence for this application. |
| `src/framework/check/application.ts` | `coverage` returns proved evidence with the manager's semantic record in detail. `tallyOf` searches detail then nested parts in order. |
| `src/framework/ir/correspondence.ts` | `correspondenceFailure` checks exact revisions, entity declarations, requested coverage and same-IR insertions and removals. Semantic refusals return the original reason. |
| `src/framework/contracts/analysis-manager.ts` | The manager invokes that function and raises its existing correspondence error on refusal. |
| `src/framework/passes/transformation.ts` | The `Ensures` union admits a `Check<Application<S, Out>>` at both the declaration and call sites. |
| `tests/framework/c5-obligations.test.mjs` | The only changed test file. Seven cases cover synchronous toy parity and memo replay, a rejected Typed optimization with its original tally, record equality and empty coverage, failed delegation and retry through the runner, checker faults, depth-first lookup, and adapter validation. |

The coverage sketch in guide §7.2 projects both universes unconditionally. The implementation follows the manager and projects only across IRs. For a same-IR requirement, validating the full record preserves detection of undeclared entities.

The check's claim defaults to the invariant id. Supplying a historical contract id changes the outer claim while the tally continues to name its invariant. A successful executor can serve either caller and both reuse the resulting verdicts. Rejection leaves the outstanding cases without memoized verdicts. A generator, local side, comparator, synchronous executor fault or invalid batch length still reaches the caller as an exception. The invariant retains its original rejection behavior.

The shared-batch probe warmed two verdicts, changed one subject key and ran a check and invariant concurrently. One index was dispatched. The check counted one hold and one unknown, the invariant propagated the executor error, and the recovered executor received only the missing index. The batch sequence was `[[0,1],[1],[1]]`. [Probe](../scripts/03-shared-batch.mjs)

## Port validation decision 5E-7

Use option (a) for these artifact ports. `createIRArtifact` refused malformed Typed blocks with `formatVersion 1 required` and a CUDA unit missing source with `Invalid CUDA translation unit`. The blocks, machine and image adapters use their IR type's validator, the Tix module adapter shares its validator, and the CUDA adapter invokes `CudaIR.validate`. The evidence applies to artifact construction. Scalar and auxiliary ports still depend on the domain binding supplying the invariant's input types. The strict TypeScript consumer demonstrates the binding for a Typed optimization, including narrowing its origin from the application's general artifact type. [Type probe](../scripts/04-check-types.ts)

## Measures

| Metric | Starting tree | Final source | Change |
|---|---:|---:|---:|
| Framework declarations under guide §5.3 | 373 | 377 | +4 |
| Framework names under the old c0 rule | 378 | 382 | +4 |
| Top-level public barrel | absent | absent | — |
| Framework TypeScript lines | 12,443 | 12,549 | +106 |
| Typed TypeScript lines | 24,363 | 24,363 | 0 |
| Tensor TypeScript lines | 5,336 | 5,336 | 0 |
| Total TypeScript lines | 42,142 | 42,248 | +106 |

The four exported declarations are the two check factories, tally lookup and shared validation. The return type of `differentialCheck` exposes the invariant as an intersection and requires no exported wrapper type. The declaration-count probe excludes index files and re-export lists. It also prints the old count and per-directory newline totals. [Measurement script](../scripts/01-measures.mjs)

## Later

- Wave 2 adopts the checks, migrates the two existing tally readers and removes the five paired contracts.
- The coordinator runs the real GPU suites at merge. The executor experiment in this lane uses a rejecting promise.

## Acceptance on the final source

Across 120 CPU test files, 768 tests passed, zero failed, three were skipped and one was already marked todo. All seven new checks passed. TAP summaries were verified for every included file. [Per-suite totals](../various/cpu-summary.tsv)

| Suite | Passed | Failed | Skipped | Todo |
|---|---:|---:|---:|---:|
| Typed | 273 | 0 | 2 | 0 |
| Framework | 258 | 0 | 0 | 1 |
| Workbench | 35 | 0 | 1 | 0 |
| Stdlib | 93 | 0 | 0 | 0 |
| Tensor CPU | 109 | 0 | 0 | 0 |

The skips are the two opt-in Typed Candela tests and one workbench Candela test. The todo is the existing framework exported-name target. The contracts, differential behavior, meaning memo, parallel and lowering tests ran unchanged as part of these suites. Differential tests here include `framework/ext-e5.test.mjs` and `typed/meaning-memo.test.mjs`. The only test file added or edited by this lane is `framework/c5-obligations.test.mjs`.

After `npm run build`, the IRWB-039 oracle printed `no differences` against its main.json. Its informational inline timing was 1.366 ms per application versus the recorded 0.562 ms. The comparison excludes timing. Both `npm run check` and the strict consumer probe exited zero. `node tools/build-site.mjs` built the site with 50 projects and 17 chapters. All five edited TypeScript files and the new test passed the local Prettier check.

Run `bash scripts/05-acceptance.sh` using the ticket-relative script path from the repository root, followed by `node scripts/06-summarize.mjs` with the same prefix. The per-file runner starts a fresh Node process for each file and excludes GPU filenames before invocation.
