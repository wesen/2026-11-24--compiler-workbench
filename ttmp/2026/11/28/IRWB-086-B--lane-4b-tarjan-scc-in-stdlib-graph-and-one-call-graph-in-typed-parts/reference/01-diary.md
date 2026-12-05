---
Title: 'Diary: lane 4B, SCC in stdlib/graph and one call graph in typed/parts'
Ticket: IRWB-086-B
Status: active
Topics:
    - compiler
    - ir
    - stdlib
    - graph
    - typescript
DocType: reference
Intent: short-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Chronological implementation diary of lane 4B: the two library moves, the probes that compare the old and new definitions on the corpus, the failures, the measurements and the commits."
LastUpdated: 2026-11-28T18:42:00.000000000-05:00
WhatFor: "Following what lane 4B did and why, step by step, with the commands and their output."
WhenToUse: "When reviewing IRWB-086-B; when a later lane needs to know what was measured and what was only read."
---

# Diary: lane 4B

## Step 1 — Reading the guide, probing the starting state, and the design note

### Summary

Read the IRWB-083 intern guide (sections 1-3 and my lane's section 6), confirmed that the worktree's starting commit has a clean baseline, ran the guide's probe 01 to see its runtime and output, and wrote the design note before changing any source. Committed the design note on its own.

### Prompt Context

My task, quoted once (the brief of this session):

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). […] Your ticket is IRWB-086-B. This is a **library move with two cells**, in one session of up to two and a half hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the intern guide first** […]
>
> ## Your task: lane 4B, SCC and one call graph (guide section 6)
> 1. **Tarjan's SCC** goes into `src/stdlib/graph/scc.ts`, with tests, and `src/typed/backend/frequency.ts` uses it. Its block order (reverse postorder) must stay identical, because frequencies feed the allocator; the baselines check the images.
> 2. **One call graph in `src/typed/parts.ts`,** replacing the **five** walks: the four set-valued ones (guide 6.1 lists them); inline's call-site counter (`inline.ts:440-450`), which counts multiplicities. `mutate.ts`'s call-graph functions take a `Store`, and two tools call them (`tools/mutation-classify.mjs:71`, `tools/mutation-score-candela.mjs:151`). So the call graph needs a store variant, which must map function ids to names, because `ValueRec.fn` holds the id. Keep the tools working unchanged.
> 3. **Prove it is the same graph:** extend the guide's probe 01 (in the IRWB-083 ticket's `scripts/`) to compare callee sets **and call-site counts** on every corpus project, at r0 and after every pass of O2 and `speed`, before and after your change.

### What I did

1. `docmgr ticket create --ticket IRWB-086-B --title "Lane 4B: Tarjan SCC in stdlib/graph and one call graph in typed/parts" --topics compiler,ir,stdlib,graph,typescript --root ttmp --path-template "2026/11/28/{{TICKET}}--{{SLUG}}"`.
2. Read the guide's sections 1-3, 6 and 9 (findings 10, 11 and 18 are mine) and read the code they point at: `frequency.ts` in full, `parts.ts:40-151`, `inline.ts:60-142` and `:412-470`, `passes.ts:950-1010`, `mutate.ts:400-470` and `:640-670`, `stdlib/graph/digraph.ts` and `orders.ts`, `stdlib/index.ts`.
3. `npm run build` (clean), then the coordinator's `02-baselines.mjs check`: `no differences from …/baselines/main.json` (plus `timing: inline on attention 0.562 -> 0.755 ms per application`).
4. Ran the guide's probe 01 with `O2`: 850 revisions, 2,295 function graphs, 0 differences, 11.9 s wall.
5. Wrote `design-doc/01-design-note.md`.

### Why

The guide says to write the design note before changing code and to commit it first. The two decisions it settles — where the SCC's input shape comes from and whether the one call graph reads statement trees or value records — are the two the acceptance turns on (the block order, and inline's multiplicities).

### What worked

- The starting commit is baseline-clean, so any difference I see later is mine.
- The guide's line references are accurate for the four set-valued walks and for inline's counter.

### What didn't work

Nothing failed in this step. One thing did not match the brief as written: the brief says to extend probe 01 "in the IRWB-083 ticket's `scripts/`", while the session rules say "Temporary programs, probes and analysis scripts go in your ticket's `scripts/`, numbered". I did not edit `IRWB-083--*/scripts/01-call-graphs.mjs`; I wrote the extended probe as this ticket's `scripts/01-call-graphs-counts.mjs` and made it a superset (same comparison, plus counts, plus the cycle sets, plus both call-graph forms). The guide's file is left untouched for the other lanes and the coordinator; the report says so.

### What I learned

- `Store.from` clones every record, while `Store.view` shares the frozen ones; `parts.ts` works over a `TypedBlocks` and `mutate.ts` over a `Store`, so the "one definition" has to be written against the two shapes, not against one of them.
- `dfe` deletes a function's record and its ops but leaves the function's value records in the store (`passes.ts:1002-1007`), so a store-wide value scan must drop records whose `fn` is no longer a function of the store. That is the one place the Store variant differs structurally from the `TypedBlocks` variant.

### What was tricky

Inline's site counter counts a `call` value once **per statement root that reaches it**, while `calleesOf` counts each `call` **record** once. They agree only if the value graph has one user per value and no orphan `call` records. Probe 01 as the guide left it compared sets, so this was unmeasured; that is why the extended probe compares counts.

### What warrants a second pair of eyes

- The claim that `stronglyConnected`'s component **indices** do not matter to frequencies (only equality and the flags). If they did, the moved code must keep Tarjan's completion order exactly — which the design note asks for anyway.
- Whether `depthFirst(...).rpo` is the same node order as `frequency.ts:131-151`. Both were read; probe 02 compares them node by node.

### Code review instructions

Read `design-doc/01-design-note.md`, sections 2-3. Check the two input domains (SCC over every node, call graph over value records) and the two alternatives each section rejects. Then read the diff of this commit: it is documents only.

## Step 2 — `src/stdlib/graph/scc.ts`, and `frequency.ts` on it

### Summary

Added the library module with the iterative Tarjan moved from `frequency.ts` (same stack, same low-link arithmetic, same edge and rooting order, so component *indices* are identical, not merely the partition), exported it from the barrel's graph block, and rewrote `frequency.ts` to use it and `depthFirst(...).rpo`.

### What I did

- Wrote `src/stdlib/graph/scc.ts`: `Components<N>` (`component`, `members`, `cyclic`) and `stronglyConnected<N>(graph: Pick<Digraph<N>, 'nodes' | 'succ'>)`, stating the input domain (finite, successors among `nodes`, every node visited, no entry).
- `src/stdlib/index.ts`: `export { stronglyConnected }` and `export type { Components }` in the graph block, plus one line in "What exists now" for `graph/`.
- `src/typed/backend/frequency.ts`: deleted `components` (`:53-103`) and the postorder loop (`:131-151`); added `blockDigraph(ids, succ)` and replaced the two uses with `stronglyConnected(graph)` and `ids.length ? depthFirst(graph).rpo : []`. `comp`, `cyclic` and `inCycles` keep their names, so the probability rules below them are byte-identical.

### Why

The guide's 6.4 and my design note: one named algorithm, two clients (frequencies' cycles; inlining's call cycles), and the reverse postorder is the library's `depthFirst`, not a second copy of the same walk.

### What worked

- `npm run build` clean on the first try; `node --test tests/typed/speed.test.mjs` 9/9, which pins the frequency numbers `0.88/0.12` on `bb:blend.3` and the exact `layoutBlocks` order for rotated Blend.

### What didn't work

Nothing in this step's code. My first `.scc.test.mjs` expectations were wrong (step 3 below) — Tarjan completes components in a different order than I wrote.

### What I learned

`targetsOf` already filters nothing: `blockFrequencies` filters successors to **blocks of the function** (`known`), and the library's input domain requires that (`digraph.ts:7-8`). So the digraph construction is where the filter must live; `blockDigraph` is that one place.

### What was tricky

The reverse postorder loop also skipped unreachable blocks (they keep frequency 0). `depthFirst` does exactly that — it starts at the entry and marks on push — so the replacement keeps the "unreachable blocks keep 0" comment true rather than making it false.

### What warrants a second pair of eyes

`stronglyConnected` takes `Pick<Digraph, 'nodes' | 'succ'>` rather than a full `Digraph`: an SCC has no entry. A reviewer should agree that the pick does not weaken the input domain (the `succ` contract is unchanged) rather than asking for a second interface.

### Code review instructions

Read `src/stdlib/graph/scc.ts` against `frequency.ts` at `8bf72fc` (or against probe 02, which holds the old code verbatim). The claim to check is: same component per block, same flags, same order.

## Step 3 — one call graph in `parts.ts`, both forms, and the five walks gone

### Summary

Added `CallGraph` (`callees`, `sites`), `callGraph(v: TypedBlocks)` and `callGraphOf(st: Store)` to `parts.ts`; replaced inline's `cyclic` and its site counter, `dfe`'s `callees` walk, `mutate.ts`'s `callGraph` and `parts.ts`'s own `calleesOf` use in `closureOf`.

### What I did

- `parts.ts`: `CallGraph`, `graphOf()` (accumulator), `callsByName(records, nameOf)` (the one place a call site is defined: a value record with `op === 'call'`, attributed to the function whose record id `ValueRecord.fn` holds), `callGraph(v)` (cached per frozen value, the `partsOf` caching pattern), `callGraphOf(st)` (id → name through `st.fns`, dropping records of functions the store no longer holds), and `closureOf` reading `callGraph(v).callees`.
- `inline.ts`: `cyclic(st: Store)` (the tree walk plus a per-function reachability search) became `cyclic(graph: CallGraph)` over `stronglyConnected`; the site counter (`:439-450`) became `calls.sites`.
- `passes.ts`: `dfe`'s `callees` walk became `callGraphOf(st).callees`; its reachability loop stayed.
- `mutate.ts`: `callGraph(st)` keeps its `Map<string, Set<string>>` signature (a test and the tools read it) and converts `callGraphOf(st).callees`; `affected` and `closure` are untouched.
- New tests: `tests/stdlib/scc.test.mjs` (9 tests), `tests/typed/call-graph.test.mjs` (2 tests).

### Why

The guide's finding 10: five walks, not four, and inline's is the one that counts multiplicities. Finding 11: the tools reach the graph through `mutate.ts` and a `Store`, so a store form is required; `ValueRec.fn` is a record id, so the form must map ids to names.

### What worked

- `npm run build`, then `02-baselines.mjs check`: `no differences` — so image hashes (frequencies), instruction counts, edit records, CUDA sources and `optimizeTix` revisions are all unchanged.
- `tests/typed/inline.test.mjs` (7), `tests/typed/dfe.test.mjs` (3), `tests/typed/mutate.test.mjs` (10), `tests/typed/speed.test.mjs` (9) pass unedited.

### What didn't work

Two failure classes, both mine, both fixed:

1. While removing inline's site-counter loop I deleted the closing `};` of the `ok` arrow function above it. `tsc` then reported a cascade in `inline.ts`; the fix was to restore the `};` (the deletion had been an over-eager edit match, not a design change).
2. My first `scc.test.mjs` asserted the component list in the order I *expected* rather than in completion order: `AssertionError: … actual [ [ 'h', 't' ], [ 's' ], [ 'e' ] ] expected [ [ 'e' ], [ 'h', 't' ], [ 's' ] ]`. The fix was to write the real order and say why in a comment: Tarjan completes a component when its root is done, so a cycle reached from the entry completes before the entry. My expectation for the irreducible loop was wrong the same way (`{n1,n2,n3}` before `n0`).

### What I learned

- A `Parts`-based scan and a statement-root walk agree on the corpus in **sets and counts** (probe 01), which is what makes inline's counter foldable into the value scan. That was the one open question the guide left (finding 10: "multiplicities were not compared").
- Inline's cycle test is now linear instead of a per-function search; probe 01's `cycle` comparison is 0 differences on 3,645 function graphs.

### What was tricky

The store form must drop value records whose `fn` is not a function of the store: `dfe` removes a function record and its ops but leaves its value records in the store (`passes.ts:1002-1007`). Without the drop, `callGraphOf` on a store that has just removed functions would still report their calls.

### What warrants a second pair of eyes

- That `callGraphOf`'s definition (every value record named by a live function) and `callGraph`'s (every value record in the value table, by `fnOrder`) are the same set on a store made by `Store.from`. Probe 01 compares both against the old walk on 850 + 1,350 program states.
- `mutate.callGraph`'s signature staying `Map<string, Set<string>>`: the tools must keep working unchanged, and `tests/typed/mutate.test.mjs:134` reads it.

### Code review instructions

`git show` this commit and read `src/typed/parts.ts` from `CallGraph` to `closureOf`. Then check the four call sites: `inline.ts` (`callGraphOf(src)`), `passes.ts:979`, `mutate.ts:callGraph`, `parts.ts:closureOf`.

## Step 4 — the cost of the value form, and the fix: the passes read the store form

### Summary

The baselines' informational timing for Tix's inline rose (`0.755 → 1.62` ms per application, then `1.01` on a later run) but that is a different pass and the number is noisy on this shared machine. Measuring the Typed side directly (probe 03) found a real cost: `callGraph(v)` was built on `partsOf`, and `partsOf` costs ~5.9 ms on the largest corpus program (chess-search, 50 functions, 3,427 values), several times the old walk. I removed `partsOf` from `callGraph` (one pass over the value table, keyed by function record id) and pointed the two passes at `callGraphOf`, which is at or below the walk's cost.

### What I did

- `callGraph(v)`: one pass over `Object.values(v.values)` with a `Map<recordId, name>` from `fnOrder`, no `partsOf`.
- `inline.ts`: `callGraphOf(src)` (it already builds `src = Store.from(before.value)`), and `dfe`: `callGraphOf(st)` (it already builds `st`).
- Probe `scripts/03-call-graph-cost.mjs`: the walk (the old definition), `callGraphOf(Store.from(value))` and `callGraph` on a cold frozen value, best of three runs of ten calls, four projects at O2.

### Why

Two reasons. The measured one: `partsOf` builds and compares every part on a value the pass may not have asked about yet, and a call graph needs only the `call` value records. The structural one: both passes already hold a store of exactly the input revision, and the store form is the cheaper of the two.

### What worked

Probe 03, chess-search (largest project), milliseconds per call:

```text
walk (old)         0.81 – 2.7
callGraphOf(store) 0.57 – 1.1
callGraph(cold)    1.4 – 3.1
```

The store form is never slower than the walk; the value form on a cold frozen table is 40 % to 4× slower, because `Object.values` over a frozen 3,427-key table alone costs 0.8 ms. The small projects are microseconds in all three forms.

### What didn't work

- `Object.values` on a deep-frozen Typed value is oddly expensive (0.84 ms for 3,427 records) — the frozen table is a dictionary. So "read every value record" has a floor that a statement walk does not pay; that is another reason the store form (a `Map` iteration) is the right one for the passes.
- Probe 03's first version threw `TypeError: Cannot read properties of undefined (reading 'blocks')` because `time()` calls the function once to warm up and my frozen-copy array had exactly the 20 timed calls; fixed by `length: 3 * 10 + 1`.
- The numbers are noisy (±2×) because other agents share the machine: the same run repeated gives 0.7 and 1.4 for the same figure. Each figure in the probe is now the best of three runs, and the report quotes ranges, not a single number.

### What I learned

The old walk was cheap not because the algorithm was better but because it touched only live values reachable from statements. "Read every value record" is cheaper for *whom* it counts and more expensive for *what* it scans; on a store it wins, on a frozen table it can lose.

### What was tricky

Keeping "one definition" while having two forms: the answer is that `callsByName` is the single place that decides what a call site is, and both forms call it. The forms differ only in how a value record is attributed to a function (by `fnOrder`'s id map on a value, by `st.fns` on a store) — which is the id → name mapping the brief asked for.

### What warrants a second pair of eyes

That `callGraph(v)` is still worth keeping: today only `closureOf` and the tests use it. A reviewer may prefer to delete it and give `closureOf` a store; I kept it because `closureOf` takes a `TypedBlocks` and building a store clones every record.

### Code review instructions

Run `node ttmp/2026/11/28/IRWB-086-B--*/scripts/03-call-graph-cost.mjs` twice; expect the same ordering (store form ≤ walk on the largest project) with different numbers. Then read the comment above `callGraph` and check that it says why `partsOf` is not used.

## Step 5 — the probes, before and after

### Summary

Ran the extended probe 01 (`scripts/01-call-graphs-counts.mjs`) before and after the change on both pipelines, and probe 02 (`scripts/02-scc-and-rpo.mjs`) after it on both; every difference counter is 0. The outputs are committed beside the probes.

### What I did

- Before the change (commit `831aada` + the dist built from it): `01-call-graphs-counts.mjs O2` and `speed`, saved as `*.before.txt`. The shipped side is `calleesOf(partsOf(v))` because `callGraph` did not exist yet (`"sccModule": false` in the output says the SCC module was absent, so the `scc` counter is vacuous there).
- After: the same two runs saved as `*.after.txt`, with the shipped side now `callGraph(v)`, `callGraphOf(Store.from(v))` and `stronglyConnected`'s flags.
- `02-scc-and-rpo.mjs` on `O2` and `speed`, which holds the old `components` and the old postorder loop verbatim and compares them with the library on component index, cycle flags and rpo node by node.

### Why

The brief's third point, and the guide's finding 10: the guide's probe compared sets, not multiplicities, so folding inline's counter in needed a count comparison. Probe 02 closes the one claim the baselines cannot see — that the frequency *order* is identical, not just the image it produces.

### What worked

Before (`01-call-graphs-counts`):

```text
O2:    projects 50, revisions 850,  function graphs 2295, call sites 3298 — set 0, count 0, cycle 0, mutate 0
speed: projects 50, revisions 1350, function graphs 3645, call sites 3287 — set 0, count 0, cycle 0, mutate 0
```

After (same probes, plus the shipped forms and the SCC):

```text
O2:    … call sites 3298 — set 0, count 0, cycle 0, mutate 0, scc 0, shipped 0
speed: … call sites 3287 — set 0, count 0, cycle 0, mutate 0, scc 0, shipped 0
```

Probe 02, after:

```text
O2:    revisions 850,  functions 2295, 952 with a cyclic component — comp 0, cyclic 0, rpo 0
speed: revisions 1350, functions 3645, 1615 with a cyclic component — comp 0, cyclic 0, rpo 0
```

### What didn't work

Probe 01's first version had a stray `if (!Mu.callGraph) continue;` and a `continue` inside a `for…of` that made the count comparison unreachable in one branch; both were leftovers of writing it in one pass and were removed before the before-run. The before-run is therefore the corrected probe, not an earlier one.

### What I learned

Counts agree too: 3,298 call sites over 850 states (O2) and 3,287 over 1,350 (speed). So on the corpus no value has two users, and no `call` value is unreachable from a statement root — the two conditions under which the value scan and the tree walk coincide. The probe does not prove it for programs off the corpus, which is why the counter's definition is now the scan's (one call record, one site) rather than the walk's.

### What was tricky

Writing a probe that answers the same question at both ends: the "old" side had to be the probe's own transcription of the walk, not `mutate.callGraph`, because after the change `mutate.callGraph` *is* the scan. The `mutate` counter checks the transcription separately (walk vs `Mu.callGraph`), which is 0 at both ends.

### What warrants a second pair of eyes

The numbers 3,298 and 3,287 are totals over all states, not per program; a reviewer wanting a per-project table can add one line to the probe (`sites` per project), which I did not.

### Code review instructions

Compare `scripts/01-call-graphs-counts.{O2,speed}.{before,after}.txt` and `scripts/02-scc-and-rpo.{O2,speed}.out.txt`. The before file has `"sccModule": false`: that is the only difference in shape between the two runs.

## Step 6 — the final acceptance run

### Summary

Rebuilt, re-ran the probes on the final code, the baselines check, every required test file one at a time, `npm run check`, `npm run format:check` on the files I touched, and `node tools/build-site.mjs`.

### What I did

```sh
npm run build                                              # clean
node …/IRWB-039--*/scripts/02-baselines.mjs check           # no differences (+ the informational Tix timing)
node --test tests/<dir>/<file>.test.mjs                     # 107 files, one at a time
npm run check                                              # clean
npx prettier --check <the seven files I touched>           # all formatted
node tools/build-site.mjs                                  # dist/site built in 868 ms
```

### Why

The acceptance list of the brief, on the last commit.

### What worked

- Baselines: `no differences from …/various/baselines/main.json`, with `timing: inline on attention 0.562 -> 1.011 ms per application`. The last run of the session, on the same code, printed `0.562 -> 0.612` — see below.
- Suites: 107 files, **686 passing tests, 0 failures** (`framework` 30 files, `stdlib` 11, `typed` 45, `workbench` 6, `tensor` 16; the seven `*-gpu.test.mjs` files were not run, as required).
- `npm run check` clean; `node tools/build-site.mjs` builds (50 projects, 151 source files).
- `npm run format:check` still reports six files I never touched (`framework/core/data.ts`, `framework/ir/store.ts`, `typed/candela-render.ts`, `typed/evaluate.ts`, `typed/ir.ts`, `typed/model.ts`); my seven files pass `prettier --check`. I did not reformat files outside my scope.

### What didn't work

Nothing failed. Two notes: the baselines' timing line is informational and moved (`0.562 → 0.755` on the unchanged checkout at the start; `→ 1.62`, `→ 1.011` and `→ 0.612` on three runs of my final code), which is Tix's inline on a shared machine, not this lane — three values spanning 0.6 to 1.6 ms on identical code is the clearest evidence that the line is noise; and `npm test` was not run, as the brief says.

### What I learned

The suite count is a better regression signal than the timing line: the timing is one pass on one program with no repetition, on a machine other agents share.

### What was tricky

Keeping the before/after probe outputs meaningful after I changed `callGraph`'s implementation *during* the lane (step 4): the after-run had to be regenerated, which it was — the committed `.after.txt` files are from the final code.

### What warrants a second pair of eyes

Whether the six pre-existing Prettier complaints should be a separate housekeeping ticket; the repo's `format:check` is red without them.

### Code review instructions

Re-run the four commands above. The baselines check is the slow one (~4 min); the suites take ~6 min for the five directories excluding GPU.

## Step 7 — the barrel-import test removed, and the final commit

### Summary

The session rule for the library lanes is that a new test imports its module's path directly, never the shared barrel `src/stdlib/index.ts`, which the coordinator resolves at merge. My last `scc.test.mjs` test imported the barrel only to assert my export line was there; I removed it, because it makes my lane's green depend on a file three other lanes also edit. The `scc.test.mjs` count went from 9 to 8.

### What I did

- Deleted the test `scc: the library index exports the primitive` from `tests/stdlib/scc.test.mjs`; the remaining eight import `../../dist/stdlib/graph/scc.js` only.
- Re-ran `node --test tests/stdlib/scc.test.mjs`: 8 pass, 0 fail.

### Why

The brief's rule ("have your new tests import your module's path directly … not the barrel; the coordinator resolves the barrel at merge") exists so that a lane's evidence does not depend on the merge order of `src/stdlib/index.ts`. My export lines are in the graph block; whether the merged barrel still has them is the coordinator's check, not mine.

### What worked

Nothing else in the test file changed: the corpus test still compares against the reachability reference, and the small graphs are the same. Runtime for the file is 1.3–4 s (it ingests all 50 corpus projects).

### What didn't work

Nothing. Worth recording, though: the removed test would have been the only automated check of my barrel line. If the coordinator wants one, it belongs in a barrel-level test (like `tests/stdlib/layering.test.mjs`), not in a lane's test file.

### What I learned

The rule also removes a real failure mode I did not think of when writing it: two lanes' tests reading the same barrel would both go red on any merge that touches it, and neither could tell whose line was lost.

### What was tricky

Deciding between "one more assertion" and "the instruction": the instruction wins, and the report says which claim is now unverified by test.

### What warrants a second pair of eyes

That `src/stdlib/index.ts` still exports `stronglyConnected` and the `Components` type at my commit — a textual check, made by reading the graph block.

### Code review instructions

`git show` the last commit; the only test change is a deletion, and `git diff HEAD~1 -- src/` is empty.

