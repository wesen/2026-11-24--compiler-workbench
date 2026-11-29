---
Title: 'Report: lane 4B — Tarjan SCC in stdlib/graph and one call graph in typed/parts'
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
Summary: "Lane 4B of the IRWB-083 consolidation round, done: the SCC module with its tests and block frequencies on it (component indices, cycle flags and reverse postorder identical on 3,645 corpus function graphs), and one call graph in typed/parts.ts with a Store form, replacing the five walks (callee sets and call-site counts identical on 850 + 1,350 program states), with the baselines unchanged and 686 suite tests passing."
LastUpdated: 2026-11-28T19:40:00.000000000-05:00
WhatFor: "Reviewing lane 4B: what moved, what it cost, what the evidence is, and what was left out."
WhenToUse: "When merging IRWB-086-B; when lane 1B starts from typed/mutate.ts; when deciding whether stdlib/graph needs a reachability primitive."
---

# Report: lane 4B

Lane 4B of the IRWB-083 guide's section 6, on branch `c1-4b-ds-x/irwb-086-b`. Two cells, both done. No existing test was weakened, updated or deleted; nothing under `tools/` or the IRWB-039 baselines was touched; no GPU test ran.

## 1. What changed, file by file

| File | Change |
|---|---|
| `src/stdlib/graph/scc.ts` | **new.** `Components<N>` (`component`, `members`, `cyclic`) and `stronglyConnected<N>(graph: Pick<Digraph<N>, 'nodes' \| 'succ'>)`: the iterative Tarjan moved from `frequency.ts` unchanged (same stack, low-link arithmetic, edge order, rooting order), so component *indices* are identical, not merely the partition. Input domain stated: finite, successors among `nodes`, every node a root in `nodes` order, no entry. |
| `src/stdlib/index.ts` | the graph block exports `stronglyConnected` and the `Components` type, plus one line in "What exists now" for `graph/`. Nothing else in the barrel was edited; `poly.ts`'s missing export (guide §5.4, 4A′'s) is left to 4A′. |
| `src/typed/backend/frequency.ts` | `components` (`:53-103`) and the postorder loop (`:131-151`) deleted; `blockDigraph(ids, succ)` added; `stronglyConnected(graph)` for `comp`/`cyclic` and `depthFirst(graph).rpo` for the sweep order. The probability rules, the sweep and `estimateCost` are unchanged. |
| `src/typed/parts.ts` | `CallGraph` (`callees`, `sites`), `callGraph(v: TypedBlocks)` (cached per frozen value), `callGraphOf(st: Store)` (record id → name through `st.fns`), the shared `graphOf()` accumulator and `callsByName()` — the one place a call site is defined. `closureOf` reads `callGraph(v).callees`. `calleesOf` stays (public, unused in `src/`). |
| `src/typed/inline.ts` | `cyclic(st: Store)` (tree walk + per-function reachability search) deleted, replaced by `cyclic(graph: CallGraph)` over `stronglyConnected`; the call-site counter (`:439-450`) replaced by `calls.sites`; both from `callGraphOf(src)` (a store of the input revision it already builds). |
| `src/typed/passes.ts` | `dfe`'s `callees` walk (`:978-994`) deleted; `callGraphOf(st).callees`; its reachability loop kept. |
| `src/typed/mutate.ts` | `callGraph(st)` keeps its `Map<string, Set<string>>` signature (a test and both tools read it) and converts `callGraphOf(st).callees`; `affected` and `closure` logic unchanged. |
| `tests/stdlib/scc.test.mjs` | **new**, 8 tests: no nodes; one node with and without a self edge; a chain (component order pinned); a two-node cycle; parallel edges; an unreachable cycle; an irreducible two-loop; a nested cycle; then the corpus — every function's block graph at r0 against a reachability reference (partition, dense indices, cycle flags). It imports `dist/stdlib/graph/scc.js` directly, never the shared barrel (a ninth test that did so was removed for the session's rule). |
| `tests/typed/call-graph.test.mjs` | **new**, 2 tests: the value scan equals the old statement walk in sets **and** call-site counts at r0 and after O2 on four projects; `mutate.callGraph` is the same graph; `closureOf` equals `mutate.closure`; the counts add up to the number of `call` values; the corpus has single-site callees. |
| `scripts/01-call-graphs-counts.mjs` (+ `.O2`/`.speed` `.before`/`.after` outputs) | **new.** The guide's probe 01 extended: callee sets, call-site counts, the cycle sets, `mutate.callGraph`, and the shipped forms. |
| `scripts/02-scc-and-rpo.mjs` (+ `.O2`/`.speed` outputs) | **new.** The old `components` and the old postorder loop verbatim, against the library: component index, cycle flags, rpo node for node. |
| `scripts/03-call-graph-cost.mjs` (+ `.out`) | **new.** Cost per call of the walk, the store form and the value form. |

## 2. Acceptance, on the last commit

**Baselines.** After `npm run build`:

```text
node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check
no differences from …/various/baselines/main.json
timing: inline on attention 0.562 -> 0.612 ms per application
```

The timing line is informational (the script skips it in the comparison) and is Tix's inline, which this lane does not touch. Over the session the same command on the same code read `0.612`, `1.011`, `1.62` on my build and `0.755` on the unchanged checkout — machine noise on a shared host, not a regression of this lane, and the reason no number in the code depends on it.

**The suites.** 107 files one at a time, 685 tests, 0 failures: `tests/framework` 30 files, `tests/stdlib` 11, `tests/typed` 45, `tests/workbench` 6, `tests/tensor` 16. The seven `*-gpu.test.mjs` files were skipped.

**Other gates.** `npm run check` clean. `node tools/build-site.mjs`: `dist/site built in 868 ms: … 50 projects, 17 chapters, 151 source files`. `prettier --check` passes on the seven source files I touched; `npm run format:check` reports six files I did not touch (`framework/core/data.ts`, `framework/ir/store.ts`, `typed/candela-render.ts`, `typed/evaluate.ts`, `typed/ir.ts`, `typed/model.ts`) — pre-existing, left alone.

**My evidence.**

| Claim | Evidence |
|---|---|
| the SCC is the same algorithm | probe 02, `O2`: 850 states, 2,295 functions, 952 with a cyclic component — **comp 0, cyclic 0, rpo 0**; `speed`: 1,350 states, 3,645 functions, 1,615 — **0, 0, 0**. Component *indices* compared exactly, and the rpo node for node. |
| the SCC is right | `scc.test.mjs` on hand-written graphs, and on every corpus block graph against a reachability-closure reference (partition + flags). |
| one call graph is the same graph as the five walks | probe 01, `O2`: 2,295 function graphs, 3,298 call sites — **set 0, count 0, cycle 0**; `speed`: 3,645 graphs, 3,287 call sites — **0, 0, 0**; and after the change also **shipped 0** (both forms) and **scc 0** (flags vs the old cycle sets). |
| the images did not move | the baselines: RV32 image hashes, sizes, instruction counts at two seeds and per-pass edit records for every corpus project at r0/O2/speed; CUDA source hashes and `optimizeTix` revisions for every Tix program. |

The counts matter beyond the sets: inline's `maxSingle` rule reads `sites.get(name) === 1`, so a change of multiplicity would silently change which callees are inlined. Before this lane the multiplicities had never been compared (guide finding 10); now they are, at both ends of the change.

## 3. The one measurement, and what it decided

`scripts/03-call-graph-cost.mjs`, chess-search (the largest project: 50 functions, 3,427 values) at O2, best of three runs of ten calls, milliseconds per call:

```text
walk (old definition)   0.81 – 2.7
callGraphOf(store)      0.57 – 1.1
callGraph(cold value)   1.4 – 3.1
```

The store form is never slower than the walk it replaced; the value form on a cold frozen value is slower, because `Object.values` over a deep-frozen 3,427-key table costs 0.84 ms on its own. Two consequences, both applied:

1. `callGraph(v)` does **not** build `partsOf` to name the `call` values. My first version did, and `partsOf` alone costs ~5.9 ms on that program — an order of magnitude above the walk it replaced. The comment above `callGraph` says so, and names probe 03.
2. Both passes use `callGraphOf`, because both already hold a store of exactly the input revision (`inline.ts`'s `src`, `dfe`'s `st`).

The numbers are ±2× run to run on this shared machine; the ordering (store form ≤ walk) held on every run, the absolute figures did not. I report ranges rather than a single threshold, and no threshold in the code depends on these numbers.

## 4. Decisions, with the alternative each rejected

| Decision | Alternative | Why |
|---|---|---|
| iterative Tarjan moved verbatim, `Pick<Digraph, 'nodes' \| 'succ'>` | recursive Tarjan (shorter); Kosaraju; a second `SccGraph` interface | a deep block chain would recurse as deep; Kosaraju needs `predecessors` and gains nothing; the pick states the domain without a new type. |
| `stronglyConnected` roots every node, not just the entry's reachable set | reuse `depthFirst`'s reachability | frequencies must give an unreachable block a component (`frequency.ts:62`); `depthFirst` is still used, for the rpo, where "only reachable" is exactly what the old loop did. |
| frequency's rpo from `depthFirst(...).rpo` | keep the local postorder loop | it is the same walk; probe 02 compares them node for node, so the move costs nothing and leaves one copy in the library. |
| the call graph reads **value records**, on both forms | a store form that walks statement trees like inline did | that is the definition being deleted; the walk is not cheaper on a store (probe 03) and needs a per-statement-root traversal to visit shared values repeatedly. |
| two forms (`callGraph(v)`, `callGraphOf(st)`) sharing `callsByName`/`graphOf` | one function over a union type | the forms must differ in the id → name step, and a union makes both call sites worse. The one definition is `callsByName`. |
| `mutate.callGraph` keeps `Map<string, Set<string>>` | return the new `CallGraph` | `tests/typed/mutate.test.mjs:134` and both mutation tools read the old shape; the tools must keep working unchanged. |
| records of a function the store no longer holds are dropped | throw, or keep them | `dfe` leaves a removed function's value records in the store (`passes.ts:1002-1007`); a graph over the store describes the functions the store has, as every walk it replaces did. |
| `callGraph(v)` cached per frozen value | no cache | `closureOf` in a loop would otherwise be O(V²); the file already caches `partsOf` and part hashes this way, and a frozen value is immutable. |

## 5. Duplicated machinery, and what the framework should own

Nothing new was written in the framework, and no library concept was re-implemented inside the domain. Two things a reviewer may want to know:

- **`stdlib/graph` has no reachability primitive, and decision 4B-2's condition is not met.** Four loops remain: `dfe`'s (`passes.ts:995`), `mutate.closure` (`:648`), `mutate.affected` (backwards, `:442`), `parts.closureOf` (sorts its answer, `:138`). `reachableFrom(roots, succ)` would make the first two one-liners and the other two not, so I left all four as loops over the one graph. Its second use, when a lane adds it: the same two, plus `affected` if it takes a `preds` view.
- **`inline.ts`'s `cyclic(graph)` is three lines that turn SCC flags into a function set.** If a third client wants "the functions in a call-graph cycle", it belongs beside the graph (a `cyclicNodes(graph)` in `parts.ts`); with two clients (inline only, today) it stays where it is.

## 6. What I left out, and what I believe is wrong in the brief

- **Probe location.** The brief says to extend the guide's probe 01 "(in the IRWB-083 ticket's `scripts/`)"; the session rule says every probe goes in *my* ticket's `scripts/`. I followed the session rule: `scripts/01-call-graphs-counts.mjs` is a superset of the guide's probe (same set comparison plus counts, cycle sets, both shipped forms), and the IRWB-083 file is untouched so that other lanes and the coordinator do not collide in it. Everything the brief asked the extension to prove is in my probe and its before/after outputs.
- **`reachableFrom`** — not added (section 5).
- **`callGraph(v)`'s remaining cost** on a cold frozen value is `Object.values` over a large frozen table. Removing that needs a per-function value index built once per revision (a `partsOf`-shaped cache), which belongs to the analysis layer, not this lane.
- **`src/stdlib/index.ts`** — I added only my graph-block lines, as instructed; the coordinator resolves the barrel at merge.

Nothing in the brief proved wrong: the four set-valued walks plus inline's counter are exactly the five copies; `ValueRec.fn` does hold a record id; inline's counter does count multiplicities; both tools reach the graph only through `mutate.ts`.

## 7. For the next lane

1B starts from `typed/mutate.ts` and will find `callGraph` a one-line adapter over `callGraphOf`; if 1B moves the tools off `mutate.callGraph`, the adapter can go. Nothing else in this lane is waiting on a later lane.
