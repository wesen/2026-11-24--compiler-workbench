# Report — IRWB-086-A, lane 4B: SCC and one call graph

One session, two cells, both done. The evidence: the probes (sets, multiplicities, components, block
order), the baselines (unchanged images), and the suites.

## What changed, file by file

- `src/stdlib/graph/scc.ts` (new) — `stronglyConnected(graph)`: the iterative Tarjan moved from
  `frequency.ts`, over `Pick<Digraph, 'nodes' | 'succ'>` (SCC has no entry; it covers every node, roots
  in `nodes` order), returning per-node component indices (Tarjan completion order), `members`, and
  per-component `cyclic` flags (> 1 node or a self-edge).
- `src/typed/backend/frequency.ts` — its private `components` and its private reverse-postorder `dfs`
  deleted; the cycle test is `stronglyConnected`, the block order is `depthFirst(...).rpo` (guarded for
  a function with no blocks). −86 lines.
- `src/typed/parts.ts` — the one call graph: `callGraph(v)` (per-function callee sets from `calleesOf`,
  keyed in `fnOrder`, cached per frozen value) and `callSites(v)` (program-wide per-callee call-site
  counts — inline's counter, the fifth walk; cached per frozen value). Each carries the probe citation.
- `src/typed/inline.ts` — `cyclic` is the cycle flags of `stronglyConnected` over
  `callGraph(before.value)` (successors filtered to defined functions; an undefined callee has no
  outgoing edges, so no path runs through it and the cycles are unchanged); the `sites` map is
  `callSites(before.value)`; the two statement walks deleted.
- `src/typed/passes.ts` (`dfe` only) — the `callees` statement walk replaced by
  `callGraph(before.value)`; the roots validation (`st.fn(r)`) and the reachability loop stay.
- `src/typed/mutate.ts` (`callGraph` only) — same exported signature
  `callGraph(st: Store): Map<string, Set<string>>` (the two tools are untouched and keep working);
  the body is the store variant: one pass over `st.ents` taking each `call` value record's `imm` into
  the set of the function named through the `f.id → f.name` map built from `st.fns`
  (`ValueRec.fn` holds the record id). `affected` and `closure` unchanged.
- `src/stdlib/index.ts` — two export lines (`stronglyConnected`, `Components`) in the `graph` block
  and one line in the "What exists now" comment; nothing outside the graph block.
- `tests/stdlib/scc.test.mjs` (new) — 10 tests: empty graph, singleton ± self-loop, two-node cycle,
  DAG completion order, an unreachable cycle, an irreducible loop, two one-way-connected cycles, a
  rotated loop's shape. Imports `dist/stdlib/graph/scc.js` directly, per the wave 1 barrel rule.

Net: −157/+91 lines across the six changed files (the walks and their copies), +65 lines of
`scc.ts` in the library. The lane's reported numbers: `src/framework` exported names 448 (no
framework file touched); `src/framework` + `src/typed` + `src/tensor` = 42,175 lines (42,244 at
e85d23b; the −69 is the five walks).

## Evidence

- **Sets and multiplicities** (`scripts/01-call-graphs.mjs`, the guide's probe 01 extended, run
  before *and* after the change): on all 50 corpus projects, at r0 and after every pass of `O2`
  (850 program states, 2295 function graphs) and `speed` (1350 states, 3645 graphs), the
  probe's statement walk agrees with the value-record scan in callee sets, per-(function, callee)
  counts and program-wide site counts — 0 differences — and, after the change, with
  `parts.callGraph`, `parts.callSites` and the `mutate.callGraph` store variant — 0 differences.
  This answers decision 4B-1 (fold the counter): the multiplicities agree, not only the sets.
  Outputs: `scripts/01-call-graphs-{O2,speed}.{before,after}.out.txt`.
- **SCC and block order** (`scripts/02-block-scc.mjs`): on every corpus function's block graph at r0
  (50 projects, 135 functions), the library's `stronglyConnected` and `depthFirst(...).rpo` equal
  reference copies of `frequency.ts`'s old `components` and old reverse postorder — same component
  per block, same cycle flags, same block order. Output: `scripts/02-block-scc.out.txt`.
- **The scc tests**: `tests/stdlib/scc.test.mjs`, 10 tests, all pass.
- **Baselines** (after `npm run build`): `02-baselines.mjs check` prints **no differences** — image
  hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and
  the CUDA sources and `optimizeTix` revisions, unchanged.
- **Suites** (one file at a time, `*-gpu.test.mjs` excluded): typed 45 files / 248 passed / 0 failed;
  framework 28 / 232 / 0; workbench 6 / 31 / 0; stdlib 11 / 79 / 0; tensor 16 / 94 / 0.
  `tests/typed/mutate.test.mjs` and `tests/typed/meaning-memo.test.mjs` pass unedited.
- `npm run check` (tsc) clean; `node tools/build-site.mjs` builds (src/stdlib changed).
- No existing test was weakened or edited.

## Cost (measured, `scripts/03b-inline-timing.mjs`)

The baselines' `timing: inline on attention` line is the **Tix** inline (informational, never
compared) — unaffected by this lane; its variation is machine noise. Typed's inline, measured on
sha-chacha (the largest typed project, 2,678 records): the old walks cost ~0.77 ms per application;
the new pieces cost ~0.75 ms when `partsOf` is already built (which the meaning check's
`closureKey(candidate)` does for every candidate, `evaluate.ts:649`), plus a one-time `partsOf`
build of ~1.6 ms on a value nothing has checked yet (the first pass on r0, or `check: false`
runs). The mutation tools are unaffected by that build: their `affected`/`closure` walk the store
variant, which scans `st.ents` without building parts.

## What the brief got wrong or left open

- The brief's "inline.ts:440-450" for the counter is off by a few lines at this commit (the counter
  is `prepare`'s `sites` walk); guide finding 10 already says the same.
- The brief says "mutate.ts's call-graph functions take a Store, and two tools call them" — correct,
  but the tools call `affected` and `closure`, not `callGraph` itself; the exported surface that must
  stay is those two plus `callGraph`'s signature, all kept.
- One behaviour note, outside the corpus: `dfe` previously threw `unknownFunction` for a *callee*
  naming an undefined function (it called `st.fn` on each reached name); with the one call graph such
  a name gets an empty successor list and is simply reached, which cannot change the set of dead
  functions (it filters `st.fns` keys). The throw for an unknown *root* is kept. No test or corpus
  program exercises the callee case.
- The guide's "the result equals the old `components` on every corpus function's block graph" is
  covered by probe 02 (the acceptance allowed "a test or a probe"); the executable test
  (`scc.test.mjs`) covers the algorithm on small graphs.

## Later

- 1B (wave 2) starts from this merge (`typed/mutate.ts`).
- A `reachableFrom` in `stdlib/graph` if a third reachability client appears (decision 4B-2: none of
  the four loops becomes a one-liner over it; their outputs differ in shape).
- The barrel: only the graph block was touched; the coordinator resolves the term/num/flow lines at
  merge.
