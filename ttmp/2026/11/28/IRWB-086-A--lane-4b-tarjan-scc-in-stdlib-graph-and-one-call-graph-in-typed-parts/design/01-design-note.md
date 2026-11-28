---
Title: 'Design note: Tarjan SCC in stdlib/graph, one call graph in typed/parts'
Ticket: IRWB-086-A
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Design for lane 4B of IRWB-083 phase 1: move Typed's iterative Tarjan SCC into src/stdlib/graph/scc.ts (stronglyConnected over a node list and a successor function, with per-component cycle flags), and replace the five call-graph walks of src/typed — the four set-valued copies (inline's cyclic, dfe's callees, mutate's callGraph, parts' calleesOf) and inline's call-site counter — with one definition in typed/parts.ts (callGraph over the frozen value, from calleesOf) plus a program-wide callSites count and a store variant in mutate.ts that reads the store's value records through the function-id-to-name map. frequency.ts takes its SCC and its reverse postorder from the library (stronglyConnected, depthFirst(...).rpo) with the block order kept identical."
LastUpdated: 2026-11-29
WhatFor: "Building lane 4B; reviewing the move and the equivalence probes."
WhenToUse: "Before reviewing or editing src/stdlib/graph/scc.ts, src/typed/parts.ts, src/typed/inline.ts, src/typed/backend/frequency.ts, the dfe pass, or mutate.ts's callGraph."
---

# Design note: Tarjan SCC in stdlib/graph, one call graph in typed/parts

Lane 4B of IRWB-083 phase 1 (intern guide section 6). Two cells: the SCC library move, and the call-graph
consolidation. Everything here follows the guide's proposal (6.4) except where a decision point names a choice;
the decisions I take are 4B-1 (fold the counter if the probe shows equal counts — it does, see the diary), 4B-2
(leave the four reachability loops as loops; none becomes a one-liner over a shared `reachableFrom`, since their
outputs differ in shape: a reached set, a program-order filter, a callers-set grow loop), and 4B-3 (the store
variant reads the store's records, as recommended).

## Cell 1: SCC into `src/stdlib/graph/scc.ts`

**Supported input domain.** A finite graph given as `nodes` (a list, duplicates would be a caller fault) and
`succ`, where every successor of a node is itself in `nodes` — the same domain as `Digraph` minus `entry`.
`stronglyConnected` covers the whole graph: roots are taken in `nodes` order, so nodes no path from anywhere
reaches still get a component (frequencies start it from every block).

```ts
export interface Components<N> {
  readonly component: ReadonlyMap<N, number>;   // component index per node, in Tarjan's completion order
  readonly members: readonly (readonly N[])[];
  readonly cyclic: readonly boolean[];           // more than one node, or a self-edge
}
export function stronglyConnected<N>(graph: Pick<Digraph<N>, 'nodes' | 'succ'>): Components<N>;
```

The body is the iterative Tarjan of `src/typed/backend/frequency.ts:53-103` (`components`), moved as it is with
the names adapted; the `cyclic` flag is what both clients need (guide 6.2: a component is a cycle when it has
more than one node or a self-edge). Alternatives considered: a recursive Tarjan (rejected: the iterative one
exists, is tested by the baselines, and avoids stack limits); a condensation (returned as `members`, which the
old code built anyway inside the pop loop — keeping it costs nothing and gives the test a direct handle).

**Clients.**

- `frequency.ts`: `stronglyConnected({ nodes: ids, succ: b => succ.get(b) ?? [] })` for the cycle test, and
  `depthFirst(...).rpo` (`stdlib/graph/orders.ts`) for its reverse postorder — the same explicit-stack walk in
  the same successor order, so the block order stays identical. The old `components` and the local `dfs` are
  deleted. The block order feeds the layout and the coalescing options, so the baselines' image hashes are the
  end-to-end check; a probe also compares the old and new orders on every corpus function's block graph.
- `inline.ts`: `cyclic` (a per-function reachability search, quadratic) becomes the cycle flags of
  `stronglyConnected` over the call graph (cell 2).

**Admission rule.** Named algorithm (Tarjan 1972), two clients (frequencies, inline), executable test
(`tests/stdlib/scc.test.mjs`, importing `dist/stdlib/graph/scc.js` directly per the barrel rule).

## Cell 2: one call graph in `src/typed/parts.ts`

**The one definition.** The callees of a function are the names in its `call` value records — `calleesOf`, which
already exists, cached per part. The guide's probe 01 found the four set-valued walks equal to it on 5,940
function graphs (850 + 1,350 program states across O2 and `speed`); my probe extends that to call-site counts
(4B-1's open question) before I fold inline's counter.

**New in `parts.ts`** (domain code: it reads Typed's `call` values):

```ts
/** The functions each function calls directly, from `calleesOf`, in `fnOrder`; cached per frozen value. */
export function callGraph(v: TypedBlocks): ReadonlyMap<string, readonly string[]>;
/** The number of `call` values that name each function, over the whole program; cached per frozen value. */
export function callSites(v: TypedBlocks): ReadonlyMap<string, number>;
```

`callGraph` is the map of `calleesOf` over `partsOf(v)`, keyed in `fnOrder`. `callSites` scans the value records
once and counts per callee name — inline's counter (the fifth walk), which counts multiplicities program-wide
(a callee with exactly one site in the program is inlinable under `maxSingle`). Both are cached per frozen
value (`isCanonical`), like `partsOf` and `closureKey` besides them.

**Clients, and what each walk becomes.**

- `inline.ts`: `cyclic(src)` becomes the cycle flags of `stronglyConnected` over `callGraph(before.value)`
  (nodes `fnOrder`, successors filtered to defined functions — an undefined callee has no outgoing edges, so no
  path through it exists and the cycles are unchanged); the `sites` map becomes `callSites(before.value)`.
  Both now read the frozen input value, not the store copy — the store `src` remains for the bodies.
- `passes.ts` `dfe`: `callees(f)` (the statement walk) becomes `callGraph(before.value)`; the reachability walk
  from the roots stays. The `st.fn(r)` validation of the roots stays, so an unknown root still throws
  `unknownFunction` as today.
- `mutate.ts`: `callGraph(st: Store)` keeps its exported signature `Map<string, Set<string>>` (two tools call
  `affected` and `closure`, which pass a `Store`; `tools/mutation-classify.mjs:71`,
  `tools/mutation-score-candela.mjs:151`). Its body becomes the store variant: one pass over the store's
  records, taking every `call` value record's `imm` into the set of the function named by its `fn` field —
  which holds the function's *record id*, so the variant builds the id-to-name map from `st.fns`
  (each `WorkFn` has `id` and `name`). `affected` and `closure` keep their bodies; they now walk the one graph.
- `parts.ts`'s own `closureOf` keeps its loop over `calleesOf` (it is one of the four reachability loops of
  4B-2, left as a loop).

**What is deleted.** The statement-root tree walks: `inline.ts`'s `cyclic` and its `sites` walk,
`passes.ts` dfe's `callees`, and `mutate.ts` `callGraph`'s walk. `stmtValues` stays (the analyses use it).

## Equivalence probes (my ticket's `scripts/`)

1. `01-call-graphs.mjs` — the guide's probe 01, extended: on every corpus project, at r0 and after every pass
   of `O2` and `speed` (applied without the meaning check), it compares, per function, the callee **sets**
   *and* the program-wide call-site **counts** of a probe-local statement walk (the definition the old code
   implements, written out in the probe so it survives the change) against the value-record scan
   (`calleesOf`, and counts from the value records). Run **before** the change: the counts comparison answers
   4B-1. Run **after**: it additionally compares the statement walk against the new library functions
   (`parts.callGraph`, `parts.callSites`, `mutate.callGraph` on a store). Both runs must report 0 differences.
2. `02-block-scc.mjs` — on every corpus function's block graph (at r0), compares the new
   `stronglyConnected` and `depthFirst(...).rpo` against reference copies of `frequency.ts`'s old
   `components` and old reverse postorder (copied into the probe before the change): same components, same
   cycle flags, same block order.

## Acceptance

- `tests/stdlib/scc.test.mjs`: small graphs — empty, a singleton without and with a self-loop, a two-node
  cycle, a DAG (component indices in Tarjan completion order), an unreachable cycle, an irreducible loop.
- The probes above, 0 differences, before and after.
- The common acceptance: baselines `no differences`, the suites pass, `npm run check` clean,
  `node tools/build-site.mjs` (stdlib and typed change, so it runs).
- `tests/typed/mutate.test.mjs` and `tests/typed/meaning-memo.test.mjs` pass unedited (they call these
  functions).

## Later

- 1B (wave 2) starts from this merge (`typed/mutate.ts`).
- A `reachableFrom` in `stdlib/graph` if a third reachability client appears.
- The barrel: my export lines go in the `graph/` block of `src/stdlib/index.ts` only; the coordinator
  resolves the barrel at merge.
