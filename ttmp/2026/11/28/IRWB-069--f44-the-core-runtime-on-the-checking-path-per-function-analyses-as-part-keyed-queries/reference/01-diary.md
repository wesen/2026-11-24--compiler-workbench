---
Title: Diary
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
Summary: "Step-by-step diary of IRWB-069 (F44): the runtime back in the core, a synchronous path in it, separable analyses answered by part-keyed queries, measurements."
LastUpdated: 2026-11-28T09:48:44.049285503-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

Ticket IRWB-069, branch `r5-f44-fa/irwb-069`, base `49603e2`. All paths are relative to the worktree. Scripts are
in this ticket's `scripts/`; raw outputs in `various/`. The machine is shared: its load average was 1.3 at the
start and 31 from step 9 on, so wall times after that are several times the CPU times.

## Step 1: the brief, the guide, the ticket, and E1 as IRWB-066 left it

I read the brief and the intern guide (sections 0 to 2, 7 to 10), created the ticket, and ran IRWB-066's
benchmark unchanged to have its numbers on this machine today.

### Prompt Context

> **Your task: F44, adopt the core runtime for incremental checking.** The user approved it after IRWB-066's E1
> benchmark [...]. 1. **Back into the core:** move the runtime from `src/labs/` to `src/framework/core/` (with
> its tests), keeping the labs and conformance code working. 2. **On the real checking path:** the analysis
> manager (`src/framework/contracts/analysis-manager.ts`) answers per-function analyses through queries keyed by
> function part (content-addressed), with early cutoff, so an edit to one function re-checks only what depends
> on it. Typed's per-function analyses (`src/typed/analyses.ts`) are the first client. 3. **Measure:** re-run E1
> on the real path (copy IRWB-066's benchmark into your ticket and point it at the default path), cost per edit
> against program size, before and after; and the corpus compile time under O2 and `speed` before and after (it
> must not get slower by more than the run-to-run spread).

Acceptance: my evidence (E1 before and after, corpus compile times, tests that an edit to one function does not
recompute another's analyses and that a change that affects another function does), baselines `no differences`,
the five suites, `npm run check`, the site build. Scope: `src/framework/core/`, `analysis-manager.ts`,
`src/labs/`, `src/typed/analyses.ts`, the runtime's tests, the benchmark.

### What I did
- `docmgr ticket create --ticket IRWB-069 ...`, then `docmgr doc add` for this diary and the design note.
- Read `src/labs/{runtime,query,records}.ts`, `analysis-manager.ts` (1,871 lines), `src/typed/analyses.ts`,
  `src/typed/parts.ts`, `src/framework/core/{data,steps,types}.ts`, `src/framework/dataflow/analysis.ts`, and
  IRWB-066's `scripts/01-e1.mjs`.
- `npm run build`, then copied the benchmark to `scripts/01-e1-irwb066-original.mjs` and ran
  `node scripts/01-e1-irwb066-original.mjs chess-controlled` (output: `various/01-e1-original-base-chess.jsonl`).

### Why
The benchmark's "today" arm is the default path I am to change, so its numbers at the base are the "before".

### What worked
The run reproduced IRWB-066's shape: today 174 to 265 ms at 29 functions, 243 to 405 at 40, 375 to 1,170 at 50;
the prototype 72 to 81, 90 to 192, 113 to 231.

### What didn't work
Nothing failed.

### What I learned
- The runtime is asynchronous only (`run.require` returns a promise); the checking path is synchronous.
- `meaningKept` already memoizes a case's outcome on the candidate by `closureKey` (IRWB-004), so the "today"
  arm's meaning check is already incremental by closure. E1's "today" cost is not mostly the meaning check
  recomputing everything.
- `typed/evaluate.ts` and `contracts/differential.ts` are not in the brief's scope list; the guide's proposal
  part 3 (meaning check per closure as runtime tasks) is therefore not in this ticket.

### What was tricky
The guide's file list for F44 includes `src/typed/parts.ts`; the brief's scope list does not. I did not need to
change it.

### What warrants a second pair of eyes
My reading that the brief's three numbered items bound the work, and that the meaning check stays as it is.

### Code review instructions
Nothing to review yet. `scripts/01-e1-irwb066-original.mjs` is a byte copy of IRWB-066's script.

## Step 2: where one edit's cost goes on the default path

A probe timed each of the six analyses and the meaning check separately after one-function edits of
chess-search, at the base commit.

### What I did
`scripts/02-where-the-time-goes.mjs` (per call) and later `scripts/03-profile-analyses.mjs` (a stream of edits,
analyses only, for `--cpu-prof`). `node scripts/02-where-the-time-goes.mjs chess-search`:

```
cold  cfg 35.9  dominators 8.0  loops 6.1  liveness 33.7  reaching 138.7  ranges 391.1  meaning 864.3
edit  cfg 27.6  dominators 4.8  loops 5.6  liveness 111.9 reaching 84.1   ranges 313.1  meaning 545.5   (ms)
```

### Why
To know which part of the checking cost the brief's item 2 can reach before designing it.

### What worked
The split is stable over six edits: the three dataflow analyses cost 400 to 500 ms per edit, the three E1
measures (cfg, dominators, loops) about 35 ms, the meaning check 440 to 810 ms (the edited function,
`chessAcceptScore`, has callers, so many closures change).

### What didn't work
Nothing failed.

### What I learned
- E1 as IRWB-066 defined it (cfg, dominators, loops, meaning) leaves out the analyses that cost the most. A
  pass that needs liveness or ranges pays for them on every new revision; I measure them as a separate column.
- The dataflow analyses call `openIR(subject, adapter)` in `solveArtifact`, which validates the artifact and
  projects the whole program's entity graph, before solving each function.
- The first analysis asked of a new revision pays about 20 ms that the others do not (`snapshotArtifact`:
  `validateArtifact` validates the value once per validator, and `createArtifact` in the benchmark had validated
  it outside `validateOnce`).

### What was tricky
Nothing.

### What warrants a second pair of eyes
Whether E1's three analyses are the right measure of "the real path". I report both.

### Code review instructions
Run `node scripts/02-where-the-time-goes.mjs chess-search out/base/dist` (the base build is made in step 4).

## Step 3: the runtime back in `src/framework/core/`

The reverse of IRWB-066's move (commit `8087cf6`), read from `git show 8087cf6 --stat -M`. Commit `61b694c`.

### What I did
- `git mv src/labs/{runtime,query,records}.ts src/framework/core/`; `git mv src/labs/conformance/01-runtime.ts
  src/conformance/`; `git mv tests/labs/{pass-policy,run-extensions,runtime-review,runtime}.test.mjs
  tests/framework/`.
- Imports: the three files now import `./types.js` and `./data.js`; `src/labs/lab.ts` and `src/labs/types.ts`
  import from `../framework/core/`; `src/framework/core/index.ts` exports `records`, `runtime`, `query` again.
- `tests/framework/conformance.test.mjs` runs `01-runtime` again and `tests/labs/conformance.test.mjs` no longer
  does; the layering test's name is "the core runtime imports no higher framework layer" again.
- Removed the stale `dist/labs/{runtime,query,records}.*` and `dist/labs/conformance/01-runtime.*` so that no
  test could pass by importing an old build product.

### Why
Brief item 1.

### What worked
`node --test tests/framework/*.test.mjs tests/labs/*.test.mjs`: 276 pass, 0 fail.

### What didn't work
Nothing failed.

### What I learned
IRWB-066 renamed `tests/framework/core.test.mjs` and `core-review.test.mjs` to `tests/labs/runtime*.test.mjs` and
moved their SHA-256 tests to `tests/framework/core-data.test.mjs`. I kept the new names (`runtime.test.mjs`,
`runtime-review.test.mjs`) and `core-data.test.mjs`.

### What was tricky
`src/labs/lab.ts` lists source paths for the site in v6's layout (`'src/core/runtime.ts'`, next to
`'src/contracts/analysis-manager.ts'`). I restored the string IRWB-066 had replaced instead of writing the real
path, to keep the list in one convention.

### What warrants a second pair of eyes
The test file names: a coordinator script that expects `tests/framework/core.test.mjs` would not find it.

### Code review instructions
`git show 61b694c --stat -M`: only renames and import lines.

## Step 4: a build of the base commit inside the worktree

For before/after numbers on a loaded shared machine, both builds have to run in one process, interleaved.

### What I did
```
mkdir -p out/base && git archive 49603e2 src tsconfig.json | tar -x -C out/base
ln -sfn ../../node_modules out/base/node_modules && (cd out/base && ../../node_modules/.bin/tsc -p tsconfig.json)
```
`out/` is in `.gitignore`. The scripts load `out/base/dist/...` and `dist/...` side by side.

### Why
Two runs at different times differ by the machine's load more than by the change.

### What worked
Both builds load in one process.

### What didn't work
The first two-build run failed:
`Error: noVendor: typedWasm is not loaded (see vendor/ds-js-os/VENDOR.json and setVendor)` from
`out/base/dist/typed/vendor.js`. `tools/node-vendor.mjs` installs the vendored scripts into `dist/typed/vendor.js`
only. Fix: after `installVendor()`, each script calls the other build's `setVendor` with the same globals.

### What I learned
`git archive` reads the commit this branch is based on, so this uses no other branch or worktree.

### What was tricky
Nothing else.

### What warrants a second pair of eyes
The two builds share one process: one heap, one garbage collector. A build that allocates more slows the other.

### Code review instructions
The three-line recipe above is repeated in the header of `scripts/05-corpus-compile-time.mjs`.

## Step 5: a synchronous path in the runtime

`CompilationRun.execute` became a generator, `executeSteps`, driven by `driveAsync` for the existing `require`
and by `driveSync` for a new `requireSync`. New API: `Compiler.runSync`, `CompilationRun.requireSync`,
`PassContext.requireNow`.

### What I did
- Split `resolve` into `admit` (the one-definition-per-task check, cycle check, wait edge) and the two drivers'
  bookkeeping (`resolve`, `resolveSync`).
- In `execute`: every `await x` became `yield x` (or `yield*` for the two inner helpers, `withContext` and
  `accept`, now generators). The one place that differs by driver is the revalidation of a recorded task
  dependency: `sync ? this.resolveSync(...) : yield this.resolve(...)`.
- `ctx.requireNow(task)`: resolves the child before returning and records the request and the dependency as
  `ctx.require` does.

### Why
The analysis manager's real path is `analyseSync`. `core/steps.ts` is the framework's concept for code written
once for both callers; a second synchronous copy of `execute` would duplicate about 400 lines of cache validation.

### What worked
All 109 runtime, policy, conformance and labs tests passed unchanged after the conversion
(`node --test tests/framework/{runtime,runtime-review,pass-policy,run-extensions,conformance}.test.mjs
tests/labs/*.test.mjs`).

### What didn't work
Nothing failed. I had expected the tests that depend on scheduling order (dependency cycles between
independently scheduled roots, "run failure drains concurrent work") to notice that `yield*` removes the inner
`async` functions' extra microtask turns; they did not.

### What I learned
`driveSync` closes a generator with `return()` when a step yields a promise: `finally` blocks run, `catch` blocks
do not. So when the synchronous path refuses an asynchronous task, `executeSteps`' own `catch` (which writes
`record.error` and calls `policy.failed`) is skipped; the invocation record keeps its initial status `failed`
without an error text, and `resolveSync` records the failure for the run.

### What was tricky
`withContext` and `accept` were arrow functions using `this`; as `function*` they capture the run in a local
(`const run = this`).

### What warrants a second pair of eyes
- The microtask timing of the asynchronous path changed (fewer turns). The tests pass; a policy that depends on
  the exact number of turns between hooks would see a difference.
- The refused-asynchronous case skips `policy.failed`.

### Code review instructions
`git diff 61b694c d226971 -- src/framework/core/runtime.ts`: read `admit`, `resolveSync`, then search for
`yield` in `executeSteps`. Tests: `tests/framework/runtime-sync.test.mjs`.

## Step 6: separable analyses; the first design failed on a fact about `typed.blocks`

The first design gave an analysis no new function: the manager ran the analysis's own `run` on the subject
restricted to one part. It failed immediately, and the design that replaced it is the one in the design note.

### What I did
- First version: `Partition.parts(subject)` returned `{ name, fingerprint, restrict(): Artifact<S> }`, and the
  part query called `definition.run(closedContext, part.restrict(), params)`. For Typed, `restrict()` was
  `createArtifact(BlocksIR, ..., assembleParts(<one function>))`.
- After the failure: `Separation` has `part(content, params)`; `Partition.parts` returns
  `{ name, fingerprint, content }`. For Typed the content is a thunk giving `{ st, f }`: a `Store` built from the
  part's records that holds the one function. `byFunction({ id, version, description, fact })` defines both the
  whole-program `run` (`perFunction(a.value, fact)`) and the part analysis (`fact(f, st)`) from one `fact`.
- `src/framework/dataflow/analysis.ts`: the body of `solveArtifact`'s loop became `solveRegion(region)`, exported
  on the analysis object; `solveArtifact` calls it per region. `regionsByFunction` uses it for one function.

### Why
Reusing `run` on a restricted subject would have made the law hold by construction. It cannot work for an IR
whose validity is not closed under restriction.

### What worked
With `part(content)`: `node scripts/02-where-the-time-goes.mjs chess-search` after an edit gave liveness 4.8,
reaching 17.0, ranges 37.8 ms (from 112, 84, 313).

### What didn't work
`node scripts/02-where-the-time-goes.mjs chess-search` with the first version:

```
CompileError: typed.cfg@1/typed.functions@1/typed.blocks@1/chess_search: typed.cfg@1/typed.functions@1/
typed.blocks@1/chess_search/chessSearch: typed.blocks: value v:chessSearch.5: call of an unknown function
chessStartSearch
    [cause]: BlocksError ... at checkTypes (dist/typed/ir.js:178) at Object.validateBlocks [as validate]
    at createArtifact (dist/framework/contracts/definitions.js:213) at Object.restrict (dist/typed/analyses.js:146)
```

`validateBlocks` type-checks every `call` against its callee's signature. A program restricted to one function
is not a valid `typed.blocks` value. Building the artifact envelope without validating would not help: the
dataflow `run` calls `openIR`, which validates again and projects the graph.

### What I learned
- IRWB-066's prototype avoided this by never making an artifact: it built a `Store` from `assembleParts` and
  called `cfgOf`, `dominatorsOf` and `loopsOf` directly. That is what `part(content)` now does, inside the
  framework's definition of the analysis.
- With `part` separate from `run`, the law is a claim, not a construction; `tests/typed/analyses-by-part.test.mjs`
  checks it on every revision of four projects' pipelines.

### What was tricky
Typing `separable` so that a dataflow analysis keeps its `spec`, `decode` and `solveArtifact`: it returns
`D & { separable }` for the definition type `D`, and copies the object (the dataflow object has a null
prototype, which the copy keeps).

### What warrants a second pair of eyes
- `src/framework/dataflow/analysis.ts` is outside the brief's scope list. The change is a refactor with no
  behaviour change (`solveArtifact` gives the same result through `solveRegion`), and the alternative was a copy
  of the framework's solution encoding in `typed/analyses.ts`.
- The claim that none of the six analyses reads anything outside its function. I read `cfgOf`, `dominatorsOf`,
  `loopsOf`, the three transfer functions, `evalRange`, `refine`, `regions` and the boundaries: a `call` value is
  never followed, and `evalRange` gives it the full interval. The part store has only the one function, so a
  read of another function's record would throw (`Store.get` of an unknown id) and the tests would fail.

### Code review instructions
`src/framework/contracts/analysis-manager.ts`: the block comment "IRWB-069 (F44): analyses answered part by
part", `separable`, `registerQueries`, `answerByParts`, and the three changed lines in `analyseFrom`.
`src/typed/analyses.ts`: `functionsPartition`, `byFunction`, `regionsByFunction`.

## Step 7: first numbers, a profile, and the runtime's hot path

The first working version cut the six analyses from 575 to 95 ms per edit on chess-search; a CPU profile showed
where the 95 went, and four changes brought it to 46, of which 22 is the first-request cost of step 2.

### What I did
`node scripts/03-profile-analyses.mjs chess-search 40 <dist>` (40 edits, six analyses each, ms per edit):

| build | cfg | dominators | loops | liveness | reaching | ranges | all six |
|---|---:|---:|---:|---:|---:|---:|---:|
| base (`out/base/dist`) | 25.8 | 5.0 | 5.5 | 111.1 | 133.1 | 294.9 | 575.3 |
| first version | 25.3 | 3.7 | 3.4 | 5.7 | 19.0 | 38.4 | 95.5 |
| after the four changes | 21.9 | 1.7 | 1.6 | 2.7 | 7.2 | 11.1 | 46.2 |

`node --cpu-prof --cpu-prof-dir=out/prof scripts/03-profile-analyses.mjs chess-search 100 dist` and
`scripts/04-top-self-time.mjs out/prof` gave, for the first version: `update crypto/hash` 20.0%, `finiteJson
dataflow/analysis.js` 15.6%, `build core/data.js` (immutable) 11.4%. The changes:
1. `analyseFrom` validates the output with `validateOnce` (IRWB-004's helper): the dataflow output validator
   walked the whole combined result on every request, although on early cutoff it is the same object as before.
2. The manager keeps the canonical task objects of the part queries and of the last combining query per
   analysis and artifact, so `immutable(task)` and the task's identity text are not rebuilt per request.
3. `Compiler.setInputs` sets all inputs with one copy, treats an input set to its current value as no change,
   and runs share one canonical snapshot of the inputs until an input changes. (`setInput` copied the whole
   input record per key: n copies of n keys per request.)
4. The cache is indexed by task (`_candidates` filtered and sorted the whole cache per lookup) and kept in
   least-recently-used order (`_store` scanned the whole cache for the oldest entry).

### Why
"The corpus compile time must not get slower": the runtime's per-query overhead is paid on every request for a
new revision, for every part, hit or miss.

### What worked
The second profile's top entries are the benchmark's own `createArtifact` (20.9% in SHA-256 of the edited
program) and `validateBlocks`; the manager's share of SHA-256 is 3.9% (the record id, a hash over the value) and
the runtime's `executeSteps` 2.2%.

### What didn't work
Nothing failed.

### What I learned
The record id (`analysis-<hash of key, value, epoch, deps, generation>`) hashes the canonical text of the whole
value on every new record, cutoff or not. Hashing the value's cached fingerprint instead would remove it, and
would change every record id; I left the ids as they are.

### What was tricky
Keeping the cache's behaviour identical under the new order: `_touch` moves an entry to the end of the map only
if the map still holds that entry (an entry can be evicted between being listed as a candidate and being
touched).

### What warrants a second pair of eyes
`validateOnce` assumes a deterministic validator (its stated contract). It now applies to every analysis's
output, separable or not.

### Code review instructions
`src/framework/core/runtime.ts`: `setInputs`, `beginRun` (`inputSnapshot`), `_candidates`, `_touch`, `drop`,
`_store`, `SIGNATURES`. `analysis-manager.ts`: `partQueries`, `wholeQueries`.

## Step 8: the baselines

### What I did
`node ttmp/2026/11/27/IRWB-039--.../scripts/02-baselines.mjs check` (3 min 1 s):

```
no differences from .../various/baselines/main.json
timing: inline on attention 0.562 -> 2.716 ms per application
```

### Why
Acceptance; and the first evidence that the part-wise answers equal the whole-program ones on the whole corpus
(a different liveness or ranges fact would change an image or an edit record).

### What worked
No differences.

### What didn't work
Nothing failed.

### What I learned
The script's informational timing line (Tix `inline` on attention) read 2.7 ms against a recorded 0.56. The
check ran while my tests ran and under the other agents' load; step 12 measures it interleaved.

### What was tricky
Nothing.

### What warrants a second pair of eyes
The timing line, until step 12.

### Code review instructions
Run the command above after `npm run build`.

## Step 9: the tests, and a test that was too slow

### What I did
- `tests/framework/separable-analysis.test.mjs` (6 tests, a toy IR): one edit recomputes one part and never
  calls the whole-subject `run`; early cutoff (a reordered body with the same sum: the part query runs, the
  combining query is `cached`, the value is the earlier object, and the runtime's record says `Read input
  changed`); an earlier revision asked again reuses every part; a partition by call closure, where an edit to a
  callee recomputes its callers and not an unrelated function; parameters, added and removed parts, the
  asynchronous entry point, the empty program; the refusals.
- `tests/typed/analyses-by-part.test.mjs` (3 tests): the law on every revision of O2 and `speed` for blend,
  call-chain and bytecode-vm and of O2 for regex-nfa, through the pipeline's own manager and a fresh one; E1's
  edit on chess-search recomputes the edited function for all six analyses, with `combined: false`; an edit that
  changes a constant changes `ranges` for that function only (the other 49 functions' facts are the earlier
  objects), a second edit recomputes the second function only, and a revision that differs in two functions
  recomputes both.
- `tests/framework/layering.test.mjs`: `contracts/analysis-manager.ts` may import `core/runtime.js`.

### Why
Acceptance: "tests that an edit to one function does not recompute another function's analyses, and that a
change that does affect another function does."

### What worked
All pass. The framework suite with labs and stdlib: 349 pass, 0 fail.

### What didn't work
The first version of the law test included chess-search under O2 and `speed`:
`timeout 110 node --test tests/typed/analyses-by-part.test.mjs` printed
`'Promise resolution is still pending but the event loop has already resolved'` (the timeout killing the run).
A direct timing (`scripts/20-run-pipeline-times.mjs`: `runPipeline` with a fresh manager) showed why: blend O2 1.1 s, call-chain speed 1.4 s,
bytecode-vm speed 3.9 s, regex-nfa O2 7.9 s and speed 12.2 s, chess-search **O1 39.6 s**. The pipelines' meaning
checks dominate; chess-search under `speed` took 88 to 127 s in step 12's first run. I took chess-search out of
the law test (its 50 functions are in the two incremental tests, at r0) and regex-nfa's `speed`.

### What I learned
- `uptime` during this step: load average 31 on 8 cores (other agents' test suites). The test file took 82 s of
  wall time for 26 s of CPU.
- "A change that does affect another function" has no instance among Typed's six analyses, because none is
  interprocedural. The framework test shows it with a closure partition; the Typed test shows two edited
  functions.

### What was tricky
Reading what a request did: the `analysis.computed` event's `parts` (`computed` names, `combined`), through
`manager.snapshot().events`.

### What warrants a second pair of eyes
The existing test I changed: `tests/framework/layering.test.mjs` asserted that contracts imports only
`core/data`, `core/types` and `core/steps`. This step is meant to change that for the analysis manager; the
assertion still holds for every other file of strategy, contracts and ir.

### Code review instructions
`node --test tests/framework/separable-analysis.test.mjs tests/framework/runtime-sync.test.mjs
tests/typed/analyses-by-part.test.mjs` (the last takes about 30 s of CPU).

## Step 10: bounds for a long-lived manager

Commit `d226971` held the working path. This step bounds what the runtime retains.

### What I did
- `CompilerOptions.maxRuns`: the database keeps the newest runs' records, invocations and derivations, and the
  artifacts they or the cache refer to; trimmed in batches at twice the bound. Default: all, as before.
- The manager's runtime: `maxCacheEntries: 16384`, `maxRuns: 64`, each derived in a comment
  (`analysis-manager.ts`, `QUERY_CACHE`, `QUERY_RUNS`).
- `tests/framework/runtime-sync.test.mjs` (6 tests): the synchronous path, early cutoff on it, the refusals,
  `setInputs`, `maxRuns`, eviction order.

### Why
One request for a new revision is one run of n + 1 invocation records. During step 9's corpus run the process
reached 2.2 GB (both builds in it, so not attributable); the arithmetic alone says a pipeline on Candela
(332 functions, six analyses, about 100 revisions) would retain about 10^5 invocation records per compile
without a bound. The default cache of 2,048 entries cannot hold two Candela revisions' 1,998 part results.

### What worked
12 tests pass (`runtime-sync` and `separable-analysis`).

### What didn't work
Nothing failed.

### What I learned
Run ids were `run-<number of retained runs + 1>`; with trimming that would repeat ids, so they come from a
counter now (the same ids when nothing is trimmed).

### What was tricky
Which artifacts to keep when forgetting runs: those a kept invocation produced, and those a cache entry holds
(a hit returns the entry's artifact, and `compiler.artifact(ref)` should still find it).

### What warrants a second pair of eyes
The two numbers, 16,384 and 64, and whether the manager should expose them as options.

### Code review instructions
`src/framework/core/runtime.ts`: `maxRuns`, `_finish`, `forget`.

## Step 11: E1 on the real path, controlled chess, and what it shows

E1 as IRWB-066 defined it (cfg, dominators, loops, the meaning check) costs 4 to 6% less CPU per edit on the new
default path. With the three dataflow analyses added, the cost per edit is 54 to 56% of the base's. The meaning
check is 93 to 96% of E1's cost in both builds, and this change does not touch it.

### What I did
- `scripts/06-e1-real-path.mjs`: IRWB-066's edit stream, controlled chess sizes and equality checks; the arms
  are the default path (`analyseSync`, `checkInvariant(meaningKept)`) of the base build and of this build, in
  one process, the order rotating per edit; wall and CPU time of the three E1 analyses, the meaning check and the
  three dataflow analyses separately. Facts of all six analyses and the verdicts are asserted equal between the
  builds on every edit.
- `node scripts/06-e1-real-path.mjs --seeds=7,1103,1907,2203,3301 chess-controlled >
  various/03-e1-real-path-chess-controlled.jsonl`, then `node scripts/07-summarize-e1.mjs` on it. Medians of 10
  edits, CPU ms (load average about 30 during the run; wall times are 1.5 to 3 times the CPU times and spread
  over a factor of 3, so I read the CPU columns):

| Functions | Arm | E1 CPU (min–max) | 3 analyses | meaning | 3 dataflow | six + meaning |
|---:|---|---:|---:|---:|---:|---:|
| 29 | base | 616.4 (575.0–1562.5) | 41.3 | 574.3 | 595.0 | 1222.6 |
| 29 | new | 591.1 (503.2–686.8) | 29.9 | 564.4 | 70.9 | 680.1 |
| 29 | new / base | 0.959 | | | | 0.556 |
| 40 | base | 712.3 (669.0–752.0) | 42.6 | 657.8 | 656.4 | 1379.7 |
| 40 | new | 688.1 (642.5–736.3) | 31.2 | 655.6 | 62.8 | 750.0 |
| 40 | new / base | 0.966 | | | | 0.544 |
| 50 | base | 1048.5 (996.1–2643.5) | 65.7 | 970.6 | 941.7 | 1963.0 |
| 50 | new | 988.6 (924.9–1412.5) | 41.8 | 945.5 | 72.4 | 1061.0 |
| 50 | new / base | 0.943 | | | | 0.540 |

- A profile of the meaning check alone: `node --cpu-prof --cpu-prof-dir=out/prof3 scripts/09-profile-meaning.mjs
  chess-search 12` (edits of functions without callers, so one closure changes), then
  `scripts/04-top-self-time.mjs out/prof3`: `encode contracts/differential.js:90` 28.3%, `encode core/data.js`
  11.7%, an anonymous function at `differential.js:105` 11.4%, SHA-256 5.0%; the evaluator (`ev`, `call`, `get`)
  19%.

### Why
Brief item 3.

### What worked
The three dataflow analyses stop growing with the program: 595, 656, 942 ms at 29, 40, 50 functions in the base,
71, 63, 72 ms in the new build. The three E1 analyses go from 41–66 to 30–42 ms; what remains of them is the
first-request cost of step 2 (validation of the new revision, `partsOf`), which neither build avoids.

### What didn't work
E1's own measure barely moves, and the reason is not in the analysis path. `differential.ts`'s `prepare` runs on
every check: it regenerates **all** cases of the program (`spec.cases(...)`, 40 per function, each with its
memory image) and computes `caseDigest` over all of them (every byte of every memory image as hex text, then a
hash), to verify that the baseline key still gives the same cases. That is the `encode` at the top of the
profile: about 55% of the meaning check's time is spent re-deriving and digesting cases, for all functions, on
every edit. The outcomes are memoized per closure (IRWB-004), so only the edited function's 40 cases are
evaluated again (the 19%).

### What I learned
- IRWB-066's prototype was fast because its meaning arm called `meaningKept({ roots: [fn] })` for the one
  invalidated root, so `prepare` regenerated and digested 40 cases, not 2,000. Its three analyses were never the
  expensive part. The numbers the brief quotes (138, 201, 223 ms against 390, 493, 817) are mostly that effect.
- So "queries keyed by function part on the analysis path" (brief item 2) cannot give E1's measured gain. The
  gain needs the meaning check to skip unaffected roots before `prepare`, or `prepare` not to re-derive every
  case per check. Both are in `src/framework/contracts/differential.ts` and `src/typed/evaluate.ts`, outside
  this ticket's scope list.

### What was tricky
Separating load from effect. CPU time is also inflated by contention (shared caches, hyper-threads): the same
"today" arm cost 174–265 ms of wall time at 29 functions in step 1, on the idle machine, and 575–1,560 ms of CPU
here. Ratios within one interleaved run are what I report.

### What warrants a second pair of eyes
The reading of `prepare`. `src/framework/contracts/differential.ts`, function `prepare`: with a baseline key and
a kept `reuse`, it calls `spec.cases` and `caseDigest(current)` and throws `baseline-key` if the digest differs.

### Code review instructions
`node scripts/07-summarize-e1.mjs various/03-e1-real-path-chess-controlled.jsonl` reprints the table.

## Step 12: fixed costs where nothing is separable; the manager's runtime made at first use; errors unwrapped

### What I did
- `scripts/08-fixed-costs.mjs`: base build against this build, interleaved, 7 rounds, CPU time: constructing an
  `AnalysisManager` (2,000 per round), and the baselines script's informational timing (Tix `inline` on
  attention, 50 applications per round).
- First result: `manager/new 0.0102 ms` each against `manager/base 0.0007 ms`; `inline/new 2.25 ms` against
  `inline/base 2.17 ms` (ranges 2.03–3.20 and 1.81–3.19).
- The manager built its `Compiler` and registered a kind and two passes in its constructor. I made it lazy:
  `get queries()` builds it at the first separable request. Second result (`various/05-fixed-costs.txt`):
  `manager/new 0.0021`, `manager/base 0.0024`; `inline/new 2.48` (2.22–3.25), `inline/base 2.22` (1.93–3.22).
- `answerByParts` rethrows the root cause of a runtime `CompileError`, so a part analysis that throws reaches
  the caller as the error it threw (test added to `separable-analysis.test.mjs`).
- `node tools/build-site.mjs`: `dist/site built in 1346 ms: app.js 3246 KiB, ...`.
- Suites so far: framework, stdlib and labs 355 pass, 0 fail; tensor without the `-gpu` files 64 pass, 0 fail;
  workbench 24 pass, 0 fail, 1 skipped (`Candela opens as a project ... (IRWB_FULL=1)`, skipped by its own
  environment guard).

### Why
Step 8's timing line (2.7 ms against a recorded 0.56) had to be explained before I could say the change costs
nothing where no analysis is separable. Tix has no separable analysis, so its only exposure is the manager's
constructor.

### What worked
With the lazy runtime, constructing a manager costs what it did. Tix `inline` is the same in both builds within
the rounds' spread: the medians differ by 0.26 ms and each build's own range is 1.3 ms wide. The recorded
0.56 ms was taken on an idle machine; both builds give about 2.2 ms today.

### What didn't work
Nothing failed.

### What I learned
A runtime with one kind and two passes costs about 10 microseconds to construct. That would have been paid by
every manager, including the ones Tix and the labs make per operation.

### What was tricky
Nothing.

### What warrants a second pair of eyes
Nothing in particular.

### Code review instructions
`node scripts/08-fixed-costs.mjs 7` needs the base build of step 4.

## Step 13: the first version's measurements: Candela, intact chess, and the corpus compile time

The first full set of measurements, on the build of commit `87b8d6c` (before step 14's changes). Raw files:
`various/first-version/`.

### What I did
- `node scripts/06-e1-real-path.mjs chess-search candela` (3 seeds, 2 edits each), summarized by script 07. CPU
  ms per edit, medians of 6:

| Program | Functions | Arm | E1 CPU (min–max) | 3 analyses | meaning | 3 dataflow | six + meaning |
|---|---:|---|---:|---:|---:|---:|---:|
| chess-search | 50 | base | 1226.4 (1124.4–1271.0) | 80.8 | 1121.0 | 944.0 | 2164.3 |
| chess-search | 50 | new | 1139.9 (1107.3–1325.5) | 42.1 | 1095.1 | 29.9 | 1177.6 |
| chess-search | 50 | new / base | 0.929 | | | | 0.544 |
| candela | 332 | base | 47572.3 (37292.1–52489.9) | 607.3 | 44086.1 | 19411.8 | 70015.8 |
| candela | 332 | new | 46712.5 (39278.2–49874.9) | 523.6 | 46175.5 | 167.6 | 47143.3 |
| candela | 332 | new / base | 0.982 | | | | 0.673 |

- `node scripts/05-corpus-compile-time.mjs 3` (50 projects, O2 and `speed`, both builds, three rounds),
  summarized by `scripts/10-summarize-compile-time.mjs`: corpus totals new / base in CPU time 1.079, 0.959, 0.995
  under O2 and 1.030, 1.018, 0.892 under `speed`; per-project ratio (median of the three rounds): median 1.042
  under O2 with 14 of 50 projects below 1, and 1.044 under `speed` with 8 of 50 below 1.
- `node scripts/11-analysis-time-in-pipelines.mjs 5 bytecode-vm regex-nfa orders lz-roundtrip f32-dsp`: CPU time
  inside `analyseSteps` during a compile, per build.

### Why
Brief item 3: Candela, and the pipelines.

### What worked
On Candela one edit's three dataflow analyses cost 19.4 s of CPU in the base and 0.17 s in the new build (a
factor of 116). The corpus totals are within their own round-to-round spread of 1.

### What didn't work
- Candela's meaning check costs 44 to 46 s of CPU per edit in both builds: step 11's `prepare` over 13,280
  cases. E1 as defined is therefore 0.98 of the base on Candela.
- The per-project ratios are not centred on 1. With 36 of 50 and 42 of 50 projects above 1, the small projects
  (one to four functions, 50 to 500 ms per compile) were systematically about 4% slower. A sign test rejects
  chance (42 of 50 has a probability below 10^-6 under a fair coin). The totals hide it because chess-search is
  half of them.
- The first version of script 11 timed `analyseSteps` in wall time and reported regex-nfa O2 at 1,017 ms in the
  base and 1,836 ms in the new build. A CPU profile of the same compile
  (`node --cpu-prof --cpu-prof-dir=out/prof6 scripts/13-profile-pipeline.mjs dist regex-nfa O2 4`, and
  `out/base/dist`, then `scripts/04-top-self-time.mjs <dir> 16 --under analyseFrom`) showed 2,250 ms against
  2,264 ms under `analyseFrom` for four compiles: no difference. The wall-time meter was measuring the machine's
  load. I changed script 11 to CPU time.
- My own mistake while re-running: `git mv` of four raw output files into `various/first-version/` failed
  because one of the four was untracked, I had sent its error to `/dev/null`, and the next command started three
  measurement processes that truncated the files. The complete first-version files were still in the git index
  (`git add -A` had run in between), and I restored them from it with `git show :<path>`.

### What I learned
- In a pipeline on a one- or two-function program nearly every request recomputes every part, so the part
  queries save nothing there and their fixed cost shows. Reuse pays where an edit leaves most functions alone.
- CPU time of the process includes the garbage collector's and the compiler's threads; a sampling profile of the
  main thread is the better instrument for "where", and paired medians over many small compiles for "how much".

### What was tricky
Reading a 4% effect on a machine whose load average moved between 15 and 32 during the run.

### What warrants a second pair of eyes
The decision to treat a 4% systematic slowdown on small projects as a defect to fix, although the corpus totals
were within spread: the brief's bound is on the corpus compile time.

### Code review instructions
`node scripts/10-summarize-compile-time.mjs various/first-version/06-corpus-compile-time.jsonl`.

## Step 14: the runtime's cost per query

The fixed cost of answering one request through the runtime was 0.42 ms on a three-function program; after this
step it is 0.10 ms. Commit `396ccee`.

### What I did
`node scripts/03-profile-analyses.mjs call-chain 300 <dist>` showed dominators at 0.44–0.51 ms per request in
the base and 0.66–0.84 in the new build, on functions of a few statements. A profile
(`node --cpu-prof --cpu-prof-dir=out/prof8 scripts/03-profile-analyses.mjs call-chain 3000 dist`, then
`scripts/04-top-self-time.mjs out/prof8 30 --under answerByParts`): 7,483 ms under `answerByParts` for 18,000
requests, of it `executeSteps` 11.4% of the profile, SHA-256 5.5%, `accept` 2.3%, `_artifact` 1.6%, `forget`
1.7%. Changes, all in `src/framework/core/runtime.ts` unless said:
1. `addDependency` scanned both dependency lists, building a key string per element, for every dependency: n²
   key strings for a task with n dependencies (the combining query has one per part). Now two sets of keys.
2. A recorded input dependency whose current value is the recorded value (`Object.is`: the same primitive or
   canonical object) is valid without hashing the value again. Before, every lookup hashed every input it read.
3. `accept` (a generator for the policy hooks) is entered only when the pass has a policy.
4. `_artifact` publishes an artifact object once (a `WeakSet`), not on every cache hit.
5. `forget` no longer scans the cache: the compiler counts how many cache entries hold each artifact and notes
   the artifacts whose last entry was dropped.
6. `analysis-manager.ts`: the queries of an analysis on an artifact are kept in one map per (analysis, scope),
   keyed by part name, so a request builds no task ids or input names for parts it has seen.

### Why
Step 13's 4%.

### What worked
`scripts/03-profile-analyses.mjs call-chain 1000`: dominators 0.22–0.26 ms in the base, 0.31–0.34 in the new
build; loops 0.20–0.24 against 0.25–0.38; all six 3.5–3.9 ms against 1.9–2.5. A second profile (`out/prof9`,
24,000 requests): 2,405 ms under `answerByParts`, 0.10 ms per request.

### What didn't work
Nothing failed; 52 runtime and separable tests pass.

### What I learned
`executeSteps` is still the largest single item (27 microseconds per request of self time, for four tasks). It
is one large generator with a dozen closures; I did not restructure it.

### What was tricky
Change 2 relies on what the entry recorded: `InputDependency` keeps the value next to its fingerprint, and
values are canonical (immutable), so identity implies the same fingerprint.

### What warrants a second pair of eyes
Change 5: an artifact leaves the database when no kept invocation produced it and no cache entry holds it. With
`maxRuns` unset nothing is ever removed, as before.

### Code review instructions
`git show 396ccee -- src/framework/core/runtime.ts`; tests in `tests/framework/runtime-sync.test.mjs`.

## Step 15: the second measurements, a run I disturbed myself, and the cost that remains on small programs

After step 14 I re-ran E1 and the corpus timing (the three further changes below are commit `99f3ff3`). E1 stands. The corpus timing was spoiled by my own concurrent
probes and had to be run again alone (step 16). A cold-request benchmark sizes the fixed cost that remains.

### What I did
- E1 on the build of commit `396ccee`: `various/03-e1-real-path-chess-controlled.jsonl` (5 seeds) and
  `various/04-e1-real-path-chess-candela.jsonl` (3 seeds). CPU ms per edit, medians:

| Program | Functions | Edits | Arm | E1 CPU (min–max) | 3 analyses | meaning | 3 dataflow | six + meaning |
|---|---:|---:|---|---:|---:|---:|---:|---:|
| chess-controlled | 29 | 10 | base | 591.6 (541.1–630.9) | 35.7 | 554.7 | 548.9 | 1141.6 |
| chess-controlled | 29 | 10 | new | 579.8 (507.3–647.1) | 21.8 | 551.4 | 72.3 | 646.4 |
| chess-controlled | 29 | | new / base | 0.980 | | | | 0.566 |
| chess-controlled | 40 | 10 | base | 737.8 (646.0–1675.5) | 45.3 | 691.1 | 670.3 | 1408.9 |
| chess-controlled | 40 | 10 | new | 682.8 (633.4–843.7) | 28.5 | 654.2 | 67.4 | 746.4 |
| chess-controlled | 40 | | new / base | 0.925 | | | | 0.530 |
| chess-controlled | 50 | 10 | base | 1031.2 (752.0–2331.3) | 60.9 | 964.8 | 875.5 | 1896.0 |
| chess-controlled | 50 | 10 | new | 939.6 (884.0–1116.5) | 40.0 | 902.5 | 65.4 | 1015.3 |
| chess-controlled | 50 | | new / base | 0.911 | | | | 0.535 |
| chess-search | 50 | 6 | base | 1166.5 (1133.7–1309.7) | 86.2 | 1097.8 | 943.4 | 2129.9 |
| chess-search | 50 | 6 | new | 1190.1 (1044.8–1254.8) | 38.7 | 1106.9 | 23.8 | 1216.3 |
| chess-search | 50 | | new / base | 1.020 | | | | 0.571 |
| candela | 332 | 6 | base | 33443.5 (23819.4–39787.4) | 515.0 | 31884.3 | 13205.0 | 45450.1 |
| candela | 332 | 6 | new | 33890.4 (17923.7–40361.3) | 400.8 | 33557.3 | 92.9 | 34131.5 |
| candela | 332 | | new / base | 1.013 | | | | 0.751 |

- IRWB-066's own script on this build (`node scripts/01-e1-irwb066-original.mjs chess-controlled`, output
  `various/08-e1-irwb066-script-on-this-build.jsonl`): its "today" arm is now this build's default path, its
  "runtime" arm is IRWB-066's prototype (per-function analysis tasks and one `meaningKept({ roots: [fn] })` task
  per root). Wall ms, medians of 6: 1005.9 against 331.4 at 29 functions, 1298.4 against 596.1 at 40, 1770.5
  against 607.3 at 50 (ratios 0.33, 0.46, 0.34).
- `node --expose-gc scripts/12-retained-heap.mjs <dist> <project> <pipeline>`, one build per process
  (`various/09-retained-heap.jsonl`): the heap a program handle retains after a pipeline is 46.7 MiB in the base
  and 50.8 in the new build for regex-nfa under `speed`, and 176.5 against 181.7 for chess-search under O2 (714
  runtime invocation records and 345 runtime artifacts kept).
- `PIPES=O2 node scripts/11-analysis-time-in-pipelines.mjs 3 chess-search`
  (`various/10-analysis-time-in-pipelines-chess.txt`): of 13.7 s of compile CPU, 1,490 ms is inside
  `analyseSteps` in the base and 1,371 ms in the new build; 17 requests, 15 computed.
- The corpus timing started at the same time (`various/06-corpus-compile-time-disturbed-run.jsonl`).
- `scripts/14-cold-analyses.mjs`: the six analyses on r0 with a fresh manager each time, 300 times per build,
  interleaved: nothing can be reused, so the difference is the fixed cost of the query path.
- Three more changes: a part's store is built from the part's records with plain tables
  (`functionView`, no `assembleParts`, no canonical copy of the tables); the runtime shares one empty list for a
  cache entry's empty decision, diagnostic, metric, checkpoint and derivation lists and computes an artifact's
  revision with `revisionOf` (the same digest, without building the wrapper text); the partition's reference in
  the event is one canonical object per partition.

### Why
The final numbers have to come from the final code, and step 13's 4% had to be either removed or sized.

### What worked
- E1's shape is as in step 11. Candela's three dataflow analyses: 13.2 s to 0.09 s of CPU per edit.
- The prototype's arm on this machine today confirms the reading of step 11: with the meaning check asked per
  invalidated root, an edit costs a third to a half of what the new default path costs.

### What didn't work
- The corpus timing: chess-search under `speed` read 53.9 s of CPU in the base and a median 1.19 times that in
  the new build, with wall times of 303 s and 242 s against 97 s and 67 s in the first two rounds. In those
  minutes I was running the IRWB-066 script, a Candela profile, four heap probes and script 11 on chess-search,
  each a process of 2 to 4 GB next to the timing run (the machine had 3 GB of swap in use). The third round,
  after they finished, read 74.8 s against 73.3 s. I discarded the run and repeat it alone in step 16.
- A shell mistake cost one command: `for args in "out/base/dist regex-nfa speed" ...; do node ... $args` in zsh
  does not split `$args`, so node was asked for a build directory named `out/base/dist regex-nfa speed`
  (`ERR_MODULE_NOT_FOUND ... out/base/dist%20regex-nfa%20speed/typed/vendor.js`).
- Small programs are still slower by a few percent. `node scripts/05-corpus-compile-time.mjs 22 out/base/dist
  dist blend checksum call-chain orders strings histogram` (`various/11-small-projects-22-rounds.jsonl`,
  summarized by `scripts/15-summarize-small.mjs`, 20 rounds after 2 of warm-up): the ratio of the minimum CPU
  times, new over base, has median 1.038 over the 12 project-pipelines (from 0.887 to 1.106). In absolute terms:
  1 to 9 ms on compiles of 12 to 190 ms.
- `scripts/14-cold-analyses.mjs orders 300`, CPU ms per request, base then new: cfg 0.165 and 0.381, dominators
  0.084 and 0.281, loops 0.093 and 0.306, liveness 0.319 and 0.438, reaching 0.352 and 0.443, ranges 1.849 and
  1.966. So a request that reuses nothing costs 0.1 to 0.2 ms more than the whole-program run it replaces.

### What I learned
- Where the 0.1 to 0.2 ms goes (instrumented copies of the built runtime, 60 compiles of orders under `speed`):
  per compile the runtime spends 1.2 ms in 220 SHA-256 calls (per executed query: the input's fingerprint, the
  result's content hash and revision, the cache key) and 1.0 ms in `immutable`; the rest is the generator, its
  closures and the records. A result is hashed about five times where the base hashed it once (part and whole,
  content hash and revision each, and the manager's record id).
- A single O2 compile asks for each analysis two or three times, and the first request of each computes every
  function. Reuse across revisions therefore saves 8% of chess-search's analysis time in one compile, which is
  under 1% of the compile. Per-part reuse pays when many revisions of one program are checked by one manager.

### What was tricky
The profiler attributed 187 ms of `immutable` under `executeSteps` for 60 compiles, but timing the two
`immutable` calls there directly gave 55 ms. I did not resolve the difference; the direct timers and the
cold-request benchmark agree with each other, and I report those.

### What warrants a second pair of eyes
Whether 0.1 to 0.2 ms per computed request on small programs is acceptable. Removing it would mean hashing a
result once instead of five times, which changes the runtime's artifact revisions or the manager's record ids.

### Code review instructions
`src/typed/analyses.ts`: `functionView`. `src/framework/core/runtime.ts`: `listOf`, `revisionOf`.
`node scripts/14-cold-analyses.mjs orders 300` and `node scripts/15-summarize-small.mjs
various/11-small-projects-22-rounds.jsonl`.

## Step 16: measuring the corpus compile time properly

Three attempts at "corpus compile time, before and after" gave three different pictures. The fourth design, one
build per process and whole-process totals over many alternating rounds, is the one I report.

### What I did
1. `scripts/05-corpus-compile-time.mjs 4` alone on the now idle machine (load average 1.2;
   `various/06-corpus-compile-time.jsonl`): corpus totals new / base under O2 0.974, 1.148, 1.011, 1.193, and
   under `speed` 1.077, 1.027, 0.975, 0.984. sha-chacha under O2 read 1,531, 1,528, 1,450 and 1,967 ms in the
   base and 2,640, 2,666, 1,450 and 2,360 ms in the new build: two modes, about 1.45 s and about 2.5 s.
2. sha-chacha under O2 alone, six compiles per process, one build per process, three processes each
   (`node scripts/13-profile-pipeline.mjs <dist> sha-chacha O2 6`, wall ms): both builds
   1.36 to 1.52 s for the first compile and 0.83 to 1.08 s for the others. No difference, and no second mode.
3. `scripts/16-corpus-compile-one-build.mjs` and `17-corpus-compile-rounds.sh`: the corpus compiled by one build
   per process, six alternating rounds (`various/12-corpus-compile-one-build-per-process.jsonl`): totals new /
   base under O2 1.311, 1.024, 0.988, 1.036, 1.092, 0.962 and under `speed` 1.039, 0.959, 0.987, 1.006, 1.118,
   0.946; per-project ratio medians 1.067 and 1.053.
4. With `GC=1` the script prints whole-process totals. Three alternating pairs on the 49 projects other than
   chess-search: 17.71 and 16.91 s of CPU (base, new), 17.11 and 17.24, 19.40 and 18.75; garbage-collection
   pauses 938 and 987 ms, 1,020 and 1,026, 1,053 and 1,051.
5. `scripts/18-corpus-totals.sh 10 5` and `scripts/19-summarize-totals.mjs`: ten alternating rounds of the 49
   projects and five of chess-search alone, whole-process CPU per build (step 17 has the result).

### Why
The brief's bound is "not slower by more than the run-to-run spread", so the spread has to be measured with the
same instrument as the difference.

### What worked
One build per process removes the second mode. Whole-process totals of about 17 s have a spread I can state.

### What didn't work
- Two builds in one process disturb each other. The slow mode of attempt 1 hit either build (the base's 1,967 ms
  and its 5,154 ms for sha-chacha under `speed` in round 4) and went away with one build per process. My
  explanation, which I did not verify: V8 discards the compiled code of functions that have not run for a few
  garbage collections, and while one build compiles two pipelines the other build's code is idle.
- Per-project ratios (attempt 3) of compiles that take 12 to 300 ms each are dominated by where in the process
  a collection or a recompilation falls. Their median was 1.03 to 1.07 in every run, which I took for a
  systematic 4 to 7% in steps 13 and 15; the whole-process totals of attempt 4 do not show it (0.955, 1.007,
  0.966). The cold-request benchmark of step 15 says what is real: 0.1 to 0.2 ms per computed request, which
  for about 2,500 requests in the 49 projects is about 0.4 s of 17 s, 2%, inside the spread.

### What I learned
- An interleaved A/B in one process is the right design for a microbenchmark that keeps both builds hot (the E1
  arms alternate per edit; script 14 alternates per request). It is the wrong design for whole compiles.
- chess-search is two thirds of the corpus's compile time and decides any corpus total; it has to be reported
  separately from the other 49.

### What was tricky
Telling a 2% effect from a 10% artefact with three different instruments disagreeing.

### What warrants a second pair of eyes
The explanation of the two modes is a hypothesis. The measurement design does not depend on it.

### Code review instructions
`zsh scripts/18-corpus-totals.sh 10 5 > totals.jsonl` from the repository root (it needs `out/base/dist`), then
`node scripts/19-summarize-totals.mjs totals.jsonl`.

## Step 17: the corpus compile time, the acceptance checks, the report

### What I did
- `zsh scripts/18-corpus-totals.sh 10 5 > various/13-corpus-totals.jsonl` on the final code (commit `f58622f`),
  load average 1.5 to 2.3, then `node scripts/19-summarize-totals.mjs various/13-corpus-totals.jsonl`:
  - the 49 projects other than chess-search, CPU seconds per process, base and new: medians 19.20 and 19.17,
    minima 18.42 and 17.72, means 19.45 and 19.76; paired ratios from 0.864 to 1.249; the new build used less
    CPU in 5 of 10 rounds; the base's spread (max − min) / median is 0.197;
  - chess-search: medians 38.13 and 38.22, minima 35.99 and 36.14, means 37.58 and 38.52; paired ratios from
    0.933 to 1.121; less CPU in 2 of 5 rounds; the base's spread is 0.072.
- `npm run build`, `npm run check` (clean), Prettier check on the eleven source files I changed (clean).
- `node ttmp/2026/11/27/IRWB-039--.../scripts/02-baselines.mjs check`: `no differences from
  .../various/baselines/main.json`, `timing: inline on attention 0.562 -> 0.665 ms per application`.
- Suites: `tests/typed/*.test.mjs` 205 tests, 203 pass, 0 fail, 2 skipped (`P4.2: O2 on Candela keeps its
  meaning (IRWB_CANDELA=1)` and `P4.5: Candela images agree ... (IRWB_CANDELA=1)`); `tests/framework` 221 pass;
  `tests/workbench` 24 pass, 1 skipped (`IRWB_FULL=1`); `tests/stdlib` 67 pass; `tests/tensor` without `-gpu` 64
  pass; `tests/labs` 67 pass. `node tools/build-site.mjs`: built in 350 ms.
- `src/typed/analyses.ts`: the three dataflow definitions are named flows again at their old indentation, and
  `livenessAnalysis = regionsByFunction(livenessFlow)` and so on, so the diff of that file is the new code and
  18 changed lines, not three re-indented blocks.
- The report: `reference/02-report-f44-on-the-analysis-path-e1-on-the-real-path-corpus-compile-times.md`.

### Why
Acceptance is checked on the last commit; the corpus bound needs the final code and a quiet machine.

### What worked
Everything in the list above. The corpus compile time is unchanged within its spread: the medians differ by 0.1%
(49 projects) and 0.2% (chess-search).

### What didn't work
While `18-corpus-totals.sh` was running I added two comment lines to it. zsh reads a script as it runs, so at
its end it reported `18-corpus-totals.sh:25: parse error near 'done'`. All 30 processes had finished and written
their totals by then (10 rounds of two builds, 5 of two), and `zsh -n` accepts the file as it now is.

### What I learned
The baselines script's timing line is 0.665 ms on the quiet machine, against 2.7 ms in step 8 under load: it
was the load.

### What was tricky
Nothing new.

### What warrants a second pair of eyes
- The headline: brief item 2 as scoped does not move E1, and why (report, "Why E1 does not move").
- The one file outside the scope list, `src/framework/dataflow/analysis.ts`.
- `validateOnce` on every analysis output, and the changed microtask timing of the runtime's asynchronous path.

### Code review instructions
Start with `src/framework/contracts/analysis-manager.ts` (the block comment "IRWB-069 (F44)", `separable`,
`makeQueries`, `answerByParts`), then `src/typed/analyses.ts` (`functionsPartition` to `regionsByFunction`),
then `src/framework/core/runtime.ts` (`admit`, `resolveSync`, `executeSteps`, `setInputs`, `forget`, `_store`).
Validate with:

```
npm run build && npm run check
node --test tests/framework/separable-analysis.test.mjs tests/framework/runtime-sync.test.mjs tests/typed/analyses-by-part.test.mjs
node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check
```

## Step 18: the gated Candela test, which fails at the base

### What I did
- `IRWB_CANDELA=1 node --test tests/typed/candela.test.mjs` (the two tests that the typed suite skips; the one in
  this file runs O2 on Candela through `runPipeline` with a manager, then a 100-case meaning check).
- `scripts/21-candela-100-case-check.mjs <dist> 100`: that last check alone, Candela against itself, on each
  build.

### Why
Candela under O2 is the largest pipeline the part queries can be run through (332 functions), and no default
suite runs it.

### What worked
The pipeline: `P4.2: O2 on Candela keeps its meaning` ran `runPipeline(r0, 'O2', { manager, inputs, count: 40 })`
and passed `assert.deepEqual(run.steps.filter(s => s.rejected).map(s => s.pass), [])`; the whole test took
232 s before failing at the next statement.

### What didn't work
```
✖ P4.2: O2 on Candela keeps its meaning (IRWB_CANDELA=1) (232455.432679ms)
  RangeError: Invalid string length
      at Array.join (<anonymous>)
      at encode (dist/framework/core/data.js:113:36)
      at canonical (dist/framework/core/data.js:136:12)
      at fingerprint (dist/framework/core/data.js:228:19)
      at caseDigest (dist/framework/contracts/differential.js:128:12)
      at prepare (dist/framework/contracts/differential.js:147:25)
```
The base build fails the same way: `node scripts/21-candela-100-case-check.mjs out/base/dist 100` prints
`{"dist":"out/base/dist","count":100,"error":"RangeError: Invalid string length", ...}`, and so does `dist`.
`caseDigest` builds one canonical text of all cases (33,200 with 100 per function, each with its memory image as
hex) and that text is longer than V8 allows a string to be. With 40 cases per function, as the pipeline and E1
use, it fits.

### What I learned
The gated test fails at the base commit, unseen because it is skipped by default (I did not look for the
commit that broke it). It is the second cost of the function that step 11 found.

### What was tricky
Nothing.

### What warrants a second pair of eyes
I did not change `differential.ts`. Whoever does should run this test.

### Code review instructions
`node scripts/21-candela-100-case-check.mjs out/base/dist 100` (about a minute).

## Step 19: E1 once more, on the final code and a quiet machine

The other agents' jobs had ended (load average 0.6 to 1.5), so I ran E1 a last time on the final code
(`f58622f`). These are the numbers in the report.

### What I did
- `node scripts/06-e1-real-path.mjs --seeds=7,1103,1907,2203,3301 chess-controlled >
  various/14-e1-real-path-final-chess-controlled.jsonl` and `node scripts/06-e1-real-path.mjs chess-search
  candela > various/15-e1-real-path-final-chess-candela.jsonl`; `node scripts/07-summarize-e1.mjs` on both:

| Program | Functions | Edits | Arm | E1 wall (min–max) | E1 CPU (min–max) | 3 analyses CPU | meaning CPU | 3 dataflow CPU | six + meaning CPU |
|---|---:|---:|---|---:|---:|---:|---:|---:|---:|
| chess-controlled | 29 | 10 | base | 166.9 (163.0–176.3) | 193.9 (176.6–237.9) | 14.4 | 177.7 | 194.8 | 396.3 |
| chess-controlled | 29 | 10 | new | 161.7 (153.2–254.9) | 184.8 (161.9–296.0) | 8.6 | 172.7 | 24.9 | 214.3 |
| chess-controlled | 29 | | new / base | | 0.953 | | | | 0.541 |
| chess-controlled | 40 | 10 | base | 205.8 (198.7–951.1) | 228.9 (207.2–984.6) | 17.6 | 210.9 | 217.9 | 445.4 |
| chess-controlled | 40 | 10 | new | 199.4 (189.7–202.2) | 220.1 (198.1–280.8) | 10.4 | 202.7 | 21.0 | 241.8 |
| chess-controlled | 40 | | new / base | | 0.962 | | | | 0.543 |
| chess-controlled | 50 | 10 | base | 317.1 (295.9–620.4) | 335.5 (314.9–1036.8) | 20.2 | 314.0 | 319.9 | 655.0 |
| chess-controlled | 50 | 10 | new | 290.8 (277.4–406.7) | 325.7 (292.6–468.2) | 18.9 | 293.1 | 23.7 | 349.4 |
| chess-controlled | 50 | | new / base | | 0.971 | | | | 0.533 |
| chess-search | 50 | 6 | base | 374.1 (352.9–384.5) | 417.6 (376.3–444.5) | 35.2 | 379.2 | 348.9 | 779.0 |
| chess-search | 50 | 6 | new | 350.8 (337.0–375.2) | 391.7 (357.2–465.6) | 18.9 | 379.6 | 10.1 | 400.1 |
| chess-search | 50 | | new / base | | 0.938 | | | | 0.514 |
| candela | 332 | 6 | base | 12586.8 (11192.6–13879.2) | 20620.2 (14366.7–24809.5) | 218.5 | 18372.0 | 8992.6 | 28106.5 |
| candela | 332 | 6 | new | 12861.0 (11363.9–15139.0) | 21735.4 (18795.9–25584.4) | 181.9 | 21531.8 | 61.4 | 21789.1 |
| candela | 332 | | new / base | | 1.054 | | | | 0.775 |

- `node scripts/01-e1-irwb066-original.mjs chess-controlled > various/16-e1-irwb066-script-on-final-build.jsonl`
  and `node scripts/22-summarize-irwb066.mjs` on it: this build's default path 212.9, 226.1, 398.3 ms of wall
  time at 29, 40, 50 functions; IRWB-066's prototype 69.3, 102.6, 111.2 ms (0.33, 0.45, 0.28). The same
  summarizer on step 1's file (the base, also on a fairly quiet machine): 216.9, 314.3, 547.7 and 78.0, 128.1,
  154.3.

### Why
The earlier E1 runs were at commit `396ccee` and under load. The final code deserves its own run, and with a
quiet machine the wall times mean something.

### What worked
The ratios are those of steps 11, 13 and 15; the absolute times are a third of them. Wall and CPU now agree
(E1 at 29 functions: 167 ms of wall time, 194 ms of CPU in the base).

### What didn't work
Nothing failed. On Candela the meaning check's CPU read 18.4 s in the base and 21.5 s in the new build
(medians of 6, ranges 14 to 25 s and 19 to 26 s) although its code is the same in both; the wall times are
12.6 and 12.9 s. Six edits are too few to say more than "the same".

### What I learned
IRWB-066's "today" numbers (390, 493, 817 ms) were taken under load as well: the same arm on the same commit
reads 167, 206, 317 ms here.

### What was tricky
Nothing.

### What warrants a second pair of eyes
Step 1's file and this step's are not paired (different times of day), so I do not compare "today" between
them; the paired comparison is the table above.

### Code review instructions
`node scripts/07-summarize-e1.mjs various/14-e1-real-path-final-chess-controlled.jsonl
various/15-e1-real-path-final-chess-candela.jsonl`.
