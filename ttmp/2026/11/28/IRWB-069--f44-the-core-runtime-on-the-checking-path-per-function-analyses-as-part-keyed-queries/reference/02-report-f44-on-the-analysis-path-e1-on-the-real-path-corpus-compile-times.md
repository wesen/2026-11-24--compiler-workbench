---
Title: 'Report: F44 on the analysis path, E1 on the real path, corpus compile times'
Ticket: IRWB-069
Status: active
Topics:
    - framework
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "F44 on the analysis path: the runtime back in the core with a synchronous path; separable analyses answered by part-keyed queries with early cutoff; Typed's six analyses as the first client. One edit's dataflow analyses cost 8 to 140 times less; E1 as IRWB-066 defined it does not move, because its cost is the meaning check's per-check case digest, which this ticket's scope does not reach."
LastUpdated: 2026-11-28T10:33:05.408095076-05:00
WhatFor: ""
WhenToUse: ""
---

# Report: F44 on the analysis path, E1 on the real path, corpus compile times

Ticket IRWB-069, branch `r5-f44-fa/irwb-069`, base `49603e2`. Diary: `reference/01-diary.md`. Design note:
`design-doc/01-design-note-part-keyed-analysis-queries-on-the-core-runtime.md`. Scripts: `scripts/`. Raw
outputs: `various/`.

## Result in four sentences

The runtime is back in `src/framework/core/`, has a synchronous path, and answers Typed's six analyses in the
analysis manager: one query per function keyed by the function part's hash, one combining query, early cutoff.
After a one-function edit the three dataflow analyses (liveness, reaching, ranges) cost 8 times less CPU on
chess at 29 functions, 13 times less at 50 and 140 times less on Candela, and they no longer grow with the
program. **E1 as IRWB-066 defined it (cfg, dominators, loops and the meaning check) does not move: 0.91 to 1.02
of the base**, because 93 to 99% of its cost is the meaning check, and the meaning check's cost per edit is a
digest of every case of the program that `differential.ts` recomputes on every check. The 2.5 to 27 times that
the brief quotes from IRWB-066 came from asking the meaning check for one root; that is not on the analysis
path, and it is outside this ticket's scope list.

## What was built

1. **The runtime in the core** (`src/framework/core/{runtime,query,records}.ts`), with its tests in
   `tests/framework/` and its conformance tutorial in `src/conformance/01-runtime.ts`. The reverse of IRWB-066's
   move.
2. **A synchronous path in the runtime.** `execute` is one generator over `core/steps.ts` (`executeSteps`),
   driven by `driveAsync` for `require` and by `driveSync` for the new `Compiler.runSync`,
   `CompilationRun.requireSync` and `PassContext.requireNow`. One definition of cache validation serves both.
3. **Separable analyses in the analysis manager.** `separable(definition, { partition, part, combine })`
   declares that an analysis of a subject is assembled from analyses of its parts. The manager answers such an
   analysis with one runtime query per part, which reads the part's fingerprint as a tracked input, and one
   query that requires the part queries and combines them. When a recomputed part gives the value it gave
   before, the combining query is a cache hit and the new record holds the earlier value object. The
   `analysis.computed` event says which parts ran and whether the results were combined again; the manager's
   `queries` (the `Compiler`) holds the runtime's own records of each hit and miss.
4. **Typed's six analyses** (`src/typed/analyses.ts`) over `functionsPartition`: fingerprint `partHash`, content
   a store that holds the one function. `cfg`, `dominators` and `loops` are defined by one `fact` function each,
   from which both the whole-program `run` and the part analysis are made; the three dataflow analyses use a
   per-region solve that `dataflow()` now exports (`solveRegion`).
5. **Bounds and costs of the runtime for a long-lived owner:** `maxRuns` (history), a cache indexed by task and
   kept in least-recently-used order, one shared snapshot of the inputs per change, no hash for an unchanged
   input, dependency keys in sets.

Theory: demand-driven incremental computation with fingerprinted dependencies and early cutoff (Adapton, Hammer
et al. 2014; salsa). The framework addition is domain-independent: a partition is any naming of parts with
content addresses. Its second use is a partition by call closure, which the framework test already exercises
(`tests/framework/separable-analysis.test.mjs`: an edit to a callee recomputes its callers).

## Measurements

The machine was shared; its load average was between 15 and 32 for most of the session and about 1 for the
last corpus runs. E1 and the microbenchmarks run the base commit's build (`out/base/dist`, made with `git
archive 49603e2`) and this build in one process, alternating; I report CPU time, medians, and ratios within a
run. Corpus compile times use one process per build (see below for why).

### E1 on the real path (`scripts/06-e1-real-path.mjs`, `scripts/07-summarize-e1.mjs`)

IRWB-066's edit stream (swap the operands of one i32 addition), its controlled chess sizes and its equality
checks. Both arms are the default path, `analyseSync` and `checkInvariant(meaningKept)`: `base` at `49603e2`,
`new` at commit `396ccee`. Facts of all six analyses and the verdicts were equal between the arms on all 42
edits. CPU ms per edit, medians; E1 = 3 analyses + meaning.

| Program | Functions | Edits | Arm | E1 (min–max) | cfg, dominators, loops | meaning | liveness, reaching, ranges | all six + meaning |
|---|---:|---:|---|---:|---:|---:|---:|---:|
| chess-controlled | 29 | 10 | base | 591.6 (541.1–630.9) | 35.7 | 554.7 | 548.9 | 1141.6 |
| chess-controlled | 29 | 10 | new | 579.8 (507.3–647.1) | 21.8 | 551.4 | 72.3 | 646.4 |
| | | | new / base | 0.980 | 0.61 | 0.99 | 0.132 | 0.566 |
| chess-controlled | 40 | 10 | base | 737.8 (646.0–1675.5) | 45.3 | 691.1 | 670.3 | 1408.9 |
| chess-controlled | 40 | 10 | new | 682.8 (633.4–843.7) | 28.5 | 654.2 | 67.4 | 746.4 |
| | | | new / base | 0.925 | 0.63 | 0.95 | 0.101 | 0.530 |
| chess-controlled | 50 | 10 | base | 1031.2 (752.0–2331.3) | 60.9 | 964.8 | 875.5 | 1896.0 |
| chess-controlled | 50 | 10 | new | 939.6 (884.0–1116.5) | 40.0 | 902.5 | 65.4 | 1015.3 |
| | | | new / base | 0.911 | 0.66 | 0.94 | 0.075 | 0.535 |
| chess-search (intact) | 50 | 6 | base | 1166.5 (1133.7–1309.7) | 86.2 | 1097.8 | 943.4 | 2129.9 |
| chess-search (intact) | 50 | 6 | new | 1190.1 (1044.8–1254.8) | 38.7 | 1106.9 | 23.8 | 1216.3 |
| | | | new / base | 1.020 | 0.45 | 1.01 | 0.025 | 0.571 |
| candela | 332 | 6 | base | 33443.5 (23819.4–39787.4) | 515.0 | 31884.3 | 13205.0 | 45450.1 |
| candela | 332 | 6 | new | 33890.4 (17923.7–40361.3) | 400.8 | 33557.3 | 92.9 | 34131.5 |
| | | | new / base | 1.013 | 0.78 | 1.05 | 0.007 | 0.751 |

What the numbers support:

- **Cost against program size, analyses.** The dataflow analyses cost 549, 670, 876 ms per edit at 29, 40, 50
  functions in the base and 72, 67, 65 ms in the new build: flat. On Candela 13.2 s against 0.09 s.
- **Cost against program size, E1.** E1 grows as before (580, 683, 940 ms), because the meaning check grows as
  before (551, 654, 903 ms). The differences in the meaning column (0.94 to 1.05) are noise: the code is the
  same in both builds.
- **cfg, dominators, loops** drop by a third to a half. What remains in both builds is the first request on a
  new revision: validating the revision's value and grouping it into parts (400 ms on Candela).

### Why E1 does not move, and what would move it

A profile of the meaning check alone (`scripts/09-profile-meaning.mjs`, 12 edits of chess-search functions
without callers): 28.3% `encode` in `differential.js` (`caseDigest`), 11.7% canonical encoding, 11.4% an
anonymous function in `differential.js`, 5.0% SHA-256; the evaluator, which runs the edited function's 40
cases, is 19%. `src/framework/contracts/differential.ts`, `prepare`: on every check with a baseline key it
calls `spec.cases(...)` for the whole program (40 cases per function, each with its memory image) and computes
`caseDigest` over all of them (every byte as hex text, then a hash) to verify that the key still gives the same
cases. Outcomes are memoized per closure key since IRWB-004, so only the edited closure is evaluated again; the
digest is what scales with the program (13,280 cases on Candela, 32 to 34 s).

IRWB-066's prototype arm called `meaningKept({ roots: [fn] })` for the invalidated root, so `prepare` digested
40 cases. I ran IRWB-066's script unchanged against this build (`scripts/01-e1-irwb066-original.mjs`, output
`various/08-...jsonl`; its "today" arm is now this build's default path). Wall ms per edit, medians of 6:

| Functions | this build's default path | IRWB-066's prototype | prototype / default |
|---:|---:|---:|---:|
| 29 | 1005.9 | 331.4 | 0.33 |
| 40 | 1298.4 | 596.1 | 0.46 |
| 50 | 1770.5 | 607.3 | 0.34 |

So the factor the user approved is still there to be had, and it is in the meaning check. Two ways to get it,
neither built here (both need `src/framework/contracts/differential.ts` or `src/typed/evaluate.ts`):

1. In `prepare`: verify the case digest once per baseline key and inputs, or per root, not on every check. A
   few lines; it removes most of the 55% and needs no runtime.
2. `meaningKept` as a separable check over a partition by call closure, answered by the same queries: an
   unaffected root is a recorded cache hit and is not prepared at all. This is the guide's proposal part 3. It
   needs the manager's separable path for invariants (results are `CheckResult`s, combined into today's
   evidence), and an asynchronous part query for the worker executor.

### Corpus compile time under O2 and `speed`

Method: one build per process. A process compiles every project of a series under O2 and under `speed`, each
from a fresh `Program`, and reports its whole CPU time; the builds alternate, and which goes first alternates by
round (`scripts/16-corpus-compile-one-build.mjs`, `scripts/18-corpus-totals.sh 10 5`,
`scripts/19-summarize-totals.mjs`, output `various/13-corpus-totals.jsonl`). chess-search is two thirds of the
corpus's compile time, so it is its own series. Build: commit `f58622f` (the final code). Load average 1.5 to
2.3. Head revisions were equal between the builds for every project and pipeline in every run.

The 49 projects other than chess-search, CPU seconds per process:

| Round | first | base | new | new / base |
|---:|---|---:|---:|---:|
| 1 | base | 18.42 | 17.72 | 0.962 |
| 2 | new | 19.40 | 18.64 | 0.960 |
| 3 | base | 19.16 | 19.15 | 0.999 |
| 4 | new | 18.95 | 20.77 | 1.096 |
| 5 | base | 19.22 | 19.61 | 1.020 |
| 6 | new | 22.21 | 19.20 | 0.864 |
| 7 | base | 19.17 | 18.74 | 0.977 |
| 8 | new | 19.36 | 20.17 | 1.042 |
| 9 | base | 19.60 | 24.49 | 1.249 |
| 10 | new | 19.04 | 19.11 | 1.004 |
| median | | 19.20 | 19.17 | 0.999 |
| minimum | | 18.42 | 17.72 | 0.962 |
| mean | | 19.45 | 19.76 | 1.016 |

chess-search alone:

| Round | first | base | new | new / base |
|---:|---|---:|---:|---:|
| 1 | base | 38.13 | 38.22 | 1.002 |
| 2 | new | 36.59 | 36.43 | 0.996 |
| 3 | base | 38.47 | 41.45 | 1.078 |
| 4 | new | 35.99 | 40.35 | 1.121 |
| 5 | base | 38.72 | 36.14 | 0.933 |
| median | | 38.13 | 38.22 | 1.002 |
| minimum | | 35.99 | 36.14 | 1.004 |
| mean | | 37.58 | 38.52 | 1.025 |

The base's own run-to-run spread, (max − min) / median, is 0.197 for the 49 projects and 0.072 for
chess-search. The medians differ by 0.1% and 0.2%, the minima by −3.8% and +0.4%, the means by +1.6% and +2.5%;
the new build used less CPU in 5 of 10 and 2 of 5 rounds. **The corpus compile time is unchanged within the
run-to-run spread.** It is also not faster: see "Does a pipeline benefit?".

What these totals cannot resolve, and other instruments do: on a program of one to four functions every request
recomputes every part, and a computed request costs 0.1 to 0.2 ms more than before (next section). For the
roughly 2,500 computed requests of the 49 projects that is about 0.4 s of 19 s, 2%. A paired run of six small
projects, 20 rounds, both builds in one process (`various/11-small-projects-22-rounds.jsonl`,
`scripts/15-summarize-small.mjs`), gives a median of 1.038 for the ratio of the minimum CPU times (0.887 to
1.106 over 12 project-pipelines): 1 to 9 ms on compiles of 12 to 190 ms.

Two earlier designs are in the diary (steps 13 and 16) with their raw files, and I do not rely on them: both
builds in one process disturb each other (the same compile of sha-chacha under O2 took 1.45 s or 2.3 to 2.7 s in
one process, for either build, and 0.9 s for both builds in processes of their own), and one such run I also
disturbed with my own concurrent probes.

### Fixed costs

- A request that can reuse nothing costs 0.1 to 0.2 ms more than the whole-program run it replaces
  (`scripts/14-cold-analyses.mjs orders 300`, CPU ms per request, base and new: cfg 0.165 and 0.381, dominators
  0.084 and 0.281, loops 0.093 and 0.306, liveness 0.319 and 0.438, reaching 0.352 and 0.443, ranges 1.849 and
  1.966). A result is hashed about five times where the base hashed it once (part and whole, content hash and
  revision each, and the manager's record id); the rest is the runtime's records and its generator.
- On a hit, a part costs about 40 microseconds per request (Candela, 332 parts: 14.5 ms for a request that
  recomputes nothing but one small function).
- Constructing a manager costs what it did (the runtime is made at the first separable request):
  `scripts/08-fixed-costs.mjs`, 0.0021 ms against 0.0024 ms. Tix `inline` on attention, the baselines script's
  informational timing: 2.48 ms (2.22–3.25) against 2.22 ms (1.93–3.22) in the base.
- Retained heap after a pipeline (`scripts/12-retained-heap.mjs`): 46.7 MiB in the base and 50.8 MiB in the new
  build for regex-nfa under `speed`; 176.5 and 181.7 MiB for chess-search under O2.

### Does a pipeline benefit?

Barely, in one compile. chess-search under O2 makes 17 analysis requests, 15 of them computed, on 11 revisions
(`scripts/11-analysis-time-in-pipelines.mjs`): each analysis is asked two or three times, and its first request
computes all 50 functions. Analyses are 10.8% of the compile's CPU in the base (1,490 of 13,741 ms) and 10.0%
in the new build (1,371 ms): 8% of the analysis time, under 1% of the compile. Per-part reuse pays when one
manager checks many revisions of one program: an edit stream (E1), or a search over pass orders and variants.

## Tests

- `tests/framework/separable-analysis.test.mjs` (6): one edit recomputes one part and never calls the
  whole-subject `run`; early cutoff, with the runtime's records (`Read input changed` for the part, `cached` for
  the combining query) and the value's object identity; an earlier revision reuses every part; **a partition by
  call closure: an edit to a callee recomputes the callee and its caller and not an unrelated function**;
  parameters, added and removed parts, the asynchronous entry point, the empty subject; refusals (declared
  effects, an asynchronous part, a part named twice) and a part's own error reaching the caller unwrapped.
- `tests/framework/runtime-sync.test.mjs` (6): `runSync`, `requireSync`, `requireNow` with the dependency
  records of the asynchronous path and a cache shared with it; early cutoff; refusal of an asynchronous task and
  of a cycle; `setInputs`; `maxRuns`; eviction order.
- `tests/typed/analyses-by-part.test.mjs` (3): the law (the manager's answer equals the whole-program analysis)
  on every revision of O2 and `speed` for blend, call-chain and bytecode-vm and of O2 for regex-nfa, through the
  pipeline's manager and a fresh one; **E1's edit on chess-search recomputes the edited function alone for all
  six analyses, with the combined result cut off**; an edit that changes a constant changes `ranges` for that
  function only, the other 49 functions' facts being the earlier objects; a revision that differs in two
  functions recomputes both.
- "A change that does affect another function" has no instance among Typed's six analyses: none reads another
  function. The framework test shows it with the closure partition; the Typed test shows two edited functions.

One existing test changed: `tests/framework/layering.test.mjs` asserted that strategy, contracts and ir import
only `core/data`, `core/types` and `core/steps` from the core. This step makes `contracts/analysis-manager.ts`
import `core/runtime.js`; the test now allows exactly that and still holds for every other file. The moved
runtime tests kept their assertions; only their import path changed.

## Acceptance

Run on the final code (commit `f58622f`; later commits change only this ticket's documents).

| Check | Result |
|---|---|
| My evidence | E1 on the real path before and after (above); corpus compile times (above); the tests in bold above |
| Baselines | `node ttmp/2026/11/27/IRWB-039--.../scripts/02-baselines.mjs check` after `npm run build`: `no differences from .../various/baselines/main.json` (its informational line: `inline on attention 0.562 -> 0.665 ms`) |
| `tests/typed/*.test.mjs` | 205 tests: 203 pass, 0 fail, 2 skipped (`P4.2` and `P4.5`, behind `IRWB_CANDELA=1`) |
| `tests/framework/*.test.mjs` | 221 pass, 0 fail |
| `tests/workbench/*.test.mjs` | 25 tests: 24 pass, 0 fail, 1 skipped (`Candela opens as a project`, behind `IRWB_FULL=1`) |
| `tests/stdlib/*.test.mjs` | 67 pass, 0 fail |
| `tests/tensor/*.test.mjs` without `*-gpu` | 64 pass, 0 fail |
| `tests/labs/*.test.mjs` (not in the brief's list) | 67 pass, 0 fail |
| `npm run check` | clean |
| `node tools/build-site.mjs` | `dist/site built in 350 ms: app.js 3251 KiB, ...` |

Beyond the list, I ran the gated Candela test once: `IRWB_CANDELA=1 node --test tests/typed/candela.test.mjs`.
Its pipeline half holds with this change: O2 on Candela's 332 functions ran in 232 s with no rejected pass. The
test then **fails at its last statement, in the base build as in this one**: the 100-case meaning check throws
`RangeError: Invalid string length` in `caseDigest` (`differential.ts`), because the digest text of 33,200 cases
with their memory images is longer than a JavaScript string can be. `scripts/21-candela-100-case-check.mjs
out/base/dist` reproduces it on the base alone. It is the same code as the per-edit cost above.

## Files

| File | Change |
|---|---|
| `src/framework/core/runtime.ts` | moved back from `src/labs/`; `executeSteps` (one generator for both drivers), `runSync`, `requireSync`, `ctx.requireNow`; `maxRuns`; task-indexed LRU cache; `setInputs` in one copy with a shared snapshot; cheaper dependency bookkeeping |
| `src/framework/core/query.ts`, `records.ts` | moved back from `src/labs/` |
| `src/framework/core/types.ts` | `PassContext.requireNow` |
| `src/framework/core/index.ts` | exports the runtime, its records and queries again |
| `src/framework/contracts/analysis-manager.ts` | `separable`, `Partition`, `Separation`, `PartsReport`; `queries`; `answerByParts`; output validated once per value |
| `src/framework/contracts/README.md` | a section on separable analyses |
| `src/framework/dataflow/analysis.ts` | `solveRegion` (the body of `solveArtifact`'s loop), `RegionFacts` |
| `src/typed/analyses.ts` | `functionsPartition`, `byFunction`, `regionsByFunction`; the six analyses declared separable |
| `src/labs/lab.ts`, `src/labs/types.ts` | import the runtime from the core |
| `src/conformance/01-runtime.ts` | moved back from `src/labs/conformance/` |
| `tests/framework/{runtime,runtime-review,pass-policy,run-extensions}.test.mjs` | moved back from `tests/labs/` |
| `tests/framework/{conformance,layering}.test.mjs`, `tests/labs/conformance.test.mjs` | the tutorial's place; the allowed import |
| `tests/framework/{separable-analysis,runtime-sync}.test.mjs`, `tests/typed/analyses-by-part.test.mjs` | new |

## Machinery in a domain, and scope

- Nothing in `src/typed/` duplicates a framework concept. `functionsPartition` is the domain's naming of its
  parts; the queries, their keys and the cutoff are the framework's.
- **Outside the brief's scope list:** `src/framework/dataflow/analysis.ts` (a refactor without behaviour change:
  `solveArtifact` calls the new `solveRegion` per region). The alternative was to copy the framework's encoding
  of a solved region into `typed/analyses.ts`.
- The guide lists `src/typed/parts.ts` as F44's; I did not need to change it.

## Left out, and what I believe is wrong in the brief

- **The brief's premise.** "With the runtime's queries keyed by function part, checking one edit took 138, 201
  and 223 ms ... against 390, 493 and 817 ms" reads as the effect of part-keyed analysis queries. It was mostly
  the effect of the prototype's per-root meaning check (see above). Item 2 as scoped cannot reproduce it.
- **`tests/typed/candela.test.mjs` under `IRWB_CANDELA=1` fails at the base** (`RangeError: Invalid string
  length` in `caseDigest`, see Acceptance). It is skipped by default, so no suite shows it.
- **The meaning check per closure** (the guide's proposal part 3): not built; `differential.ts` and
  `typed/evaluate.ts` are outside the scope list. The measurement of what it is worth is above.
- **Dependencies between part queries** (dominators requiring cfg, for early cutoff between analyses):
  `ContractContext.analysis` is asynchronous, so no analysis on the synchronous path can request another.
- **Asynchronous or effectful separable analyses:** no client; `separable` refuses effects, and an asynchronous
  part is an error where it returns.
- **E1's three analyses are the cheap ones.** A pass that needs liveness or ranges pays for the dataflow
  analyses; I report them next to E1.
- **Invalidation:** `invalidate(definition, subject)` invalidates the revision's record as before. The part
  queries are functions of content and are not invalidated; the next request reassembles the record from them.
- `BACKLOG.md` (F44's entry) is not updated; it is not in my scope.
- **The design note came after the first working version**, not before the code as the brief asked: the first
  design failed when run (diary step 6), and I wrote the note for the design that replaced it.

## Later

- The meaning check: one of the two routes above.
- A synchronous `ctx.analysis`, so a part query can require another analysis's part query.
- `preserves` by recomputation: with part queries, recomputing a preserved analysis costs the changed functions,
  which is cheaper than the transfer rule's whole-program diff and checks more. That is a change to the runner
  (`passes/transformation.ts`).
- One hash per result instead of five (the runtime's revision from its content hash, the manager's record id
  from the runtime's revision): it would remove most of the fixed cost on small programs and changes ids.
- A bound on the runtime's inputs, which grow with the artifacts a manager has seen.
