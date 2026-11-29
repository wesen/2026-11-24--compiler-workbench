---
Title: 'Design note: Tarjan SCC in stdlib/graph and one call graph in typed/parts (lane 4B)'
Ticket: IRWB-086-B
Status: active
Topics:
    - compiler
    - ir
    - stdlib
    - graph
    - typescript
DocType: design-doc
Intent: short-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Lane 4B of IRWB-083 phase 1: move Typed's Tarjan to src/stdlib/graph/scc.ts, use it (and the library's reverse postorder) in typed/backend/frequency.ts, and replace the five call-graph walks with one definition in typed/parts.ts, with a Store variant because two tools reach it through typed/mutate.ts."
LastUpdated: 2026-11-28T18:40:00.000000000-05:00
WhatFor: "Agreeing the two moves of lane 4B before the code changes, and reviewing them afterwards."
WhenToUse: "Before reviewing the diff of IRWB-086-B; when deciding whether a later lane may touch frequency.ts, parts.ts or mutate.ts."
---

# Design note: lane 4B, SCC and one call graph

Written before any source change, against `8bf72fc` (the merge of the IRWB-083 guide). Lane 4B of the guide's section 6, `5678` cells: two library moves that share no file. Shape of the change: **add** the library module beside the domain code, **adopt** it in the four Typed files, **delete** the copied code it replaces. The tools in `tools/` are not edited.

## 1. What is copied today

1. `src/typed/backend/frequency.ts:53-103` — an iterative Tarjan (`components`) and `:131-151` — a reverse postorder walk from the entry. Both over a function's block graph, with successors filtered to blocks of the function.
2. The call graph, five times. Four set-valued walks:

   | copy | where | how |
   |---|---|---|
   | `cyclic` | `src/typed/inline.ts:91-123` | statement roots → value trees → `call` values; then, per function, a search from its callees for a way back |
   | `dfe`'s `callees` | `src/typed/passes.ts:978-994` | the same tree walk, written out |
   | `callGraph` | `src/typed/mutate.ts:415-436` | the same tree walk |
   | `calleesOf` | `src/typed/parts.ts:121-131` | every `call` **value record** of a function part, no statement roots |

   and, fifth, inline's call-site counter (`inline.ts:439-450`), the same tree walk counting multiplicities rather than a set.

Two tools reach the call graph through `typed/mutate.ts`: `tools/mutation-classify.mjs:71` and `tools/mutation-score-candela.mjs:151` call `affected` and `closure`, which take a `Store`. So the one definition needs a Store form, and it cannot read names off `ValueRec.fn`, which holds the function's **record id** (`model.ts:171`), not its name.

## 2. Move 1: `src/stdlib/graph/scc.ts`

```ts
export interface Components<N> {
  /** Component index per node, in the order Tarjan's search completes components. */
  readonly component: ReadonlyMap<N, number>;
  /** The members of component i, `members[i]`. */
  readonly members: readonly (readonly N[])[];
  /** `cyclic[i]`: component i has more than one node, or its one node has an edge to itself. */
  readonly cyclic: readonly boolean[];
}
/** Every node of the graph, not only those a path from an entry reaches; roots taken in `nodes` order. */
export function stronglyConnected<N>(graph: Pick<Digraph<N>, 'nodes' | 'succ'>): Components<N>;
```

**Input domain**, stated in the module: a finite graph whose `succ` lists only nodes of `nodes` — the domain `stdlib/graph/digraph.ts:7-8` already fixes. No entry, because SCC covers the whole graph.

The body is `frequency.ts`'s iterative `components`, moved: same stack, same low-link arithmetic, same edge iteration order, same "cyclic when more than one member or a self edge", and the same rooting order (`nodes` order, every unvisited node a root). This is deliberate — identical *component indices* are not observable in frequencies (they compare equality of indices and read the flags) but identical indices make the before/after probe an exact comparison rather than an isomorphism test.

Alternatives weighed:

| Option | Why not |
|---|---|
| recursive Tarjan (the paper's form; shorter) | a function with a long block chain is a deep recursion; the moved iterative form already exists and is tested by the baselines |
| Kosaraju (two walks, needs `predecessors`) | same asymptotic cost, more code, no gain here |
| an SCC that starts only at an entry (`depthFirst`'s reachability rule) | frequencies must give unreachable blocks a component too (`frequency.ts:62` roots every block); a second "which nodes are reachable" filter would have to undo it |

**Frequency adopts it whole.** `components` is deleted; `stronglyConnected({ nodes: ids, succ })` supplies `comp` and `cyclic`; the reverse postorder at `:131-151` becomes `depthFirst(digraph).rpo` (`stdlib/graph/orders.ts:59-83`), which is the same explicit stack marking nodes on push and appending on completion, from the same entry and in the same successor order. The frequency numbers, hence block layout (`select.ts:785`) and coalescing weight (`steps.ts:139`), must not move: the baselines' image hashes and the pinned run lengths in `tests/typed/speed.test.mjs:64-77` (`0.88/0.12` on `bb:blend.3`, and the exact layout order) check that. Alternative: keep the local postorder walk, since an order is not an SCC. Rejected — it is a named algorithm the library already has, and the probe compares its output node by node with the old loop.

## 3. Move 2: one call graph in `src/typed/parts.ts`

```ts
export interface CallGraph {
  /** Each function's callees: the distinct names its `call` values name, sorted. Empty for a function that calls nothing. */
  readonly callees: ReadonlyMap<string, readonly string[]>;
  /** How many `call` values of the whole program name each callee: the call-site multiplicity. */
  readonly sites: ReadonlyMap<string, number>;
}
/** Over a frozen value: every `call` value record of every function part, in `fnOrder`. */
export function callGraph(v: TypedBlocks): CallGraph;
/** The same graph over a working store, mapping `ValueRec.fn` (a function record id) to the function's name. */
export function callGraphOf(st: Store): CallGraph;
```

Both read **value records**, not statement trees: the definition `calleesOf` already uses, which is the cheaper one (one pass over the values instead of one walk per statement root, shared values visited once) and is where `parts.ts` can cache nothing and needs nothing. `closureOf` (`parts.ts:138-151`) reads `callGraph(v).callees`.

`callGraphOf` builds `Map<recordId, name>` from `st.fns` and drops value records whose `fn` is not in it. Two reasons for the drop rather than an error: the store is a working store, and `dfe` leaves a removed function's value records behind while deleting its function record (`passes.ts:1002-1007`); and a graph over the store must describe the functions the store has, which is exactly what the walks it replaces did (`for (const f of st.fns.values())`).

Alternatives weighed:

| Option | Why not |
|---|---|
| have `callGraphOf` walk statements (`stmtValues` + `args`), matching inline line for line | that is the definition being deleted; it needs no id→name map, but it is four of the five copies |
| one `callGraph(x: TypedBlocks \| Store)` with a discriminant | the two forms have to differ in the id→name step anyway, and a union return type is worse at both call sites |
| a Store form only, and `parts.ts`'s callers build a `Store` | `parts.ts` has a `TypedBlocks` at hand and building a store clones every record of the program |

**Clients.**

- `inline.ts`: `cyclic` → `stronglyConnected(callGraph(before.value)).cyclic` — a function is in a call-graph cycle exactly when its component is cyclic; the sites counter → `callGraph(before.value).sites`. Both from the same value, computed once per application, as `src` is today `Store.from(before.value)` (`inline.ts:429-432`).
  This makes inline's cycle test **linear** where it is today a per-function search (quadratic); that is a speed change, not a meaning change — probe 01 checks the cycle sets agree with the old search on the corpus.
- `passes.ts` `dfe`: `callGraphOf(st).callees` replaces the local walk; its reachability loop stays.
- `mutate.ts`: `callGraph(st)` keeps its exported signature `Map<string, Set<string>>` (`tests/typed/mutate.test.mjs:134` reads it, and the two tools go through `affected`/`closure`), and its body becomes the conversion of `callGraphOf(st).callees`. `affected` and `closure` keep their algorithms.

**The risk this move carries** is exactly the count: the site counter counts a `call` value once per statement-root walk that reaches it, while the value scan counts it once. The two agree on every corpus program only if no value has two users and no `call` value is unreachable from a statement. The guide's probe compared sets, not counts. Probe 01 (below) compares counts too, before and after; if it found a difference, inline's counter would keep its own walk and the report would say so (decision 4B-1's "leave" branch).

## 4. Reachability: left alone

Four reachability loops sit around the call graph: `dfe`'s (`passes.ts:995-998`), `mutate.ts`'s `affected` (`:442-455`) and `closure` (`:648-656`), and `parts.ts`'s `closureOf` (`:138-151`). Decision 4B-2 says to add `reachableFrom(roots, succ)` to `stdlib/graph` only if two of them become one-liners. `dfe`'s and `closure`'s would; `affected` walks the graph **backwards** and `closureOf` sorts its result, so those two would not. Two of four, with three different result shapes, is not the case the decision describes, and this lane's file set has one new module. Left as four loops that each read the one call graph; the report repeats this.

## 5. Evidence

1. **`tests/stdlib/scc.test.mjs`** — components and flags on graphs written out by hand: no edges; one node with a self-loop; a two-node cycle; a chain into a cycle (two components, one cyclic); an unreachable cycle; an irreducible two-entry loop; the empty graph; and duplicate/parallel edges. Then, on the corpus: for every function of every project's `r0`, `stronglyConnected` equals a reference partition computed in the test by intersecting reachability closures (`u ~ v` iff each reaches the other), and the number of cyclic components equals the number of nodes in a cycle by that same reference.
2. **Probe `scripts/01-call-graphs-counts.mjs`** — the guide's probe 01 extended: on every corpus project at `r0` and after every pass of `O2` and `speed`, compare (a) each function's callee **set** and (b) each callee's **call-site count** between the statement-root tree walk (the old definition, kept inside the probe) and the shipped `callGraph(v)`/`callGraphOf(Store.from(v))`; and (c) the old `cyclic` search's function set with the cycle flags of `stronglyConnected` over the shipped graph. Run before the change (the old functions still exist: the probe uses them for the walk) and after; both outputs are committed. Before the change the shipped side is `calleesOf`-based; the probe's own walk is the fourth copy's rule, so the probe answers the same question at both ends.
3. **Probe `scripts/02-scc-and-rpo.mjs`** — the old `components` and the old postorder loop copied verbatim into the probe, compared with `stronglyConnected` and `depthFirst(...).rpo` on every corpus function's block graph at `r0` and after every pass of `O2`: component index per block, cyclic flags, and the rpo node for node. This is the guard on the frequency order the baselines cannot see (they see the image, not the order).
4. **The baselines** — `02-baselines.mjs check` must print `no differences`; it is the guard that the frequencies' numbers and the inline/dfe decisions did not move, since it compares images, instruction counts, edit records, CUDA sources and `optimizeTix` revisions.
5. **Suites** — `tests/typed`, `tests/stdlib`, `tests/framework`, `tests/workbench`, `tests/tensor` (no `*-gpu`), one file at a time.

## 6. Files

| File | Change |
|---|---|
| `src/stdlib/graph/scc.ts` | new: `Components`, `stronglyConnected` |
| `src/stdlib/index.ts` | graph block: export `stronglyConnected`, type `Components`; one line in the "What exists now" graph entry |
| `src/typed/backend/frequency.ts` | `components` deleted, rpo loop deleted; `stronglyConnected` + `depthFirst` |
| `src/typed/parts.ts` | `CallGraph`, `callGraph`, `callGraphOf`; `closureOf` reads `callGraph` |
| `src/typed/inline.ts` | `cyclic` deleted (library flags); sites from `callGraph` |
| `src/typed/passes.ts` | `dfe`'s `callees` deleted |
| `src/typed/mutate.ts` | `callGraph`, `affected`, `closure` read `callGraphOf` |
| `tests/stdlib/scc.test.mjs` | new |

Not touched: `tools/`, `src/framework/`, `src/tensor/`, the IRWB-039 baselines, the IRWB-079 design, the IRWB-083 guide. `tests/typed/call-graph.test.mjs` is added if the corpus comparison of the two call-graph forms is cheap enough to keep as a test rather than only a probe.

## 7. Later

- `reachableFrom` in `stdlib/graph`, once a lane has the two one-liner clients (section 4).
- Deletion of `mutate.ts`'s `callGraph` wrapper, once 1B moves the tools off it (out of this lane: the tools must keep working unchanged).

## 8. Amendment during implementation (kept, not rewritten)

Two points of sections 3 and 5 changed while building, after measurement; the text above is left as it was written.

1. **`callGraph(v)` does not go through `partsOf`.** The first version read each `call` value record of each function *part*, which is the same set, but `partsOf` costs ~5.9 ms on the corpus' largest program (chess-search, 3,427 values) — an order of magnitude above the statement walk this move replaces. It now makes one pass over the value table with a `Map<record id, name>` built from `fnOrder`. The definition is unchanged (a value record with `op === 'call'`, attributed to its function); the mechanism is not.
2. **The passes read the store form.** `inline` and `dfe` already hold a `Store` of exactly the input revision, and `callGraphOf` is at or below the old walk's cost (probe 03: 0.57 ms against 0.81–2.7 ms on the largest project) while the value form on a cold frozen table is slower. So `callGraph(before.value)` appears nowhere: `inline` uses `callGraphOf(src)`, `dfe` uses `callGraphOf(st)`, `closureOf` and the tests use `callGraph(v)`.
