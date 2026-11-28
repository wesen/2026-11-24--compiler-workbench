# Diary — IRWB-086-A, lane 4B: SCC and one call graph

Working in git worktree `.claude/worktrees/c1-4b-g-h-irwb-086-a` on branch
`c1-4b-g-h-irwb-086-a` (started from `8bf72fc`, "IRWB-083: phase 1 intern guide").

## Step 1 — ticket, guide, design note

**Prompt Context** (the task, quoted once): *"You are working in a git worktree of the IR Workbench
repository (TypeScript, Node 24). […] Your ticket is IRWB-086-A. This is a **library move with two
cells**, in one session of up to two and a half hours. […] Your task: lane 4B, SCC and one call graph
(guide section 6): 1. **Tarjan's SCC** goes into `src/stdlib/graph/scc.ts`, with tests, and
`src/typed/backend/frequency.ts` uses it. Its block order (reverse postorder) must stay identical,
because frequencies feed the allocator; the baselines check the images. 2. **One call graph in
`src/typed/parts.ts`,** replacing the **five** walks: the four set-valued ones (guide 6.1 lists them);
inline's call-site counter (`inline.ts:440-450`), which counts multiplicities. `mutate.ts`'s call-graph
functions take a `Store`, and two tools call them […] so the call graph needs a store variant, which
must map function ids to names, because `ValueRec.fn` holds the id. Keep the tools working unchanged.
3. **Prove it is the same graph:** extend the guide's probe 01 […] to compare callee sets **and
call-site counts** on every corpus project, at r0 and after every pass of O2 and `speed`, before and
after your change."*

**What I did:** read the intern guide's sections 1–3 and 6 (and 9's findings 10–11, which set my
scope), the round's design doc sections it points to, and every file in my scope: `frequency.ts` (the
iterative Tarjan `components`, `:53-103`, and the local reverse-postorder `dfs`), `parts.ts`
(`calleesOf`, `closureOf`), `inline.ts` (`cyclic`, the `sites` counter), `passes.ts` `dfe` (`callees`),
`mutate.ts` (`callGraph`, `affected`, `closure`), the two tools' call sites, `stdlib/graph/digraph.ts`
and `orders.ts` (`depthFirst`), the guide's probe 01, and the existing stdlib tests' conventions
(`layering.test.mjs`, the barrel rule). Created the ticket with `docmgr ticket create`, wrote the
design note (`design/01-design-note.md`), and verified the starting point: `npm run build` clean,
baselines check `no differences`.

**Why:** the brief demands the design note before code, committed first; and the starting point must
be a clean baseline so any later difference is mine.

**What worked:** the guide's line references all resolved at `8bf72fc`; probe 01's structure (states
at r0 and after each pass, without the meaning check) copies directly into my extended probe.

**What didn't work:** nothing yet.

**What I learned:** `ValueRec.fn` holds the function's *record id* (`fn:main`), not its name — a store
variant of the call graph must build the id→name map from `st.fns` (each `WorkFn` carries both). And
`closureOf`'s doc already says a callee "a name the program does not define included" can appear, so
the one call graph's successor lists are not guaranteed to be nodes of the graph; inline's SCC call
must filter successors to defined functions (an undefined callee has no outgoing edges, so no path
runs through it and the cycles are unchanged).

**What was tricky:** `depthFirst` requires an `entry` node (`Digraph`), while a function could in
principle have no blocks — keep frequency's `if (ids.length)` guard around the call.

**What warrants a second pair of eyes:** the claim that filtering undefined callees preserves cycles
exactly (it removes only edges into nodes that have no outgoing edges).

**Code review instructions:** read `design/01-design-note.md` against guide section 6.4 and decisions
4B-1..3; then the diary's later steps in order.

## Step 2 — probe 01 (before the change): sets and multiplicities agree

**What I did:** wrote `scripts/01-call-graphs.mjs`, the guide's probe 01 extended to multiplicities. It
compares, per function and program-wide, a probe-local statement walk (the definition the old code
implements, so the probe survives the change) against the value-record scan (`calleesOf` sets, counts
from the `call` value records), on every corpus project at r0 and after every pass of `O2` and `speed`
(`check: false`). It also compares `mutate.callGraph` on a store — a sanity check on the probe before
the change, the store-variant check after. Ran it on both pipelines and saved the outputs.

**Why:** decision 4B-1 asked for exactly this: the guide's probe compared sets, not multiplicities, so
folding inline's call-site counter rested on an unmeasured claim.

**What worked:** `O2`: 850 program states, 2295 function graphs, 0 differences. `speed`: 1350 states,
3645 function graphs, 0 differences — sets, per-(function, callee) counts and program-wide site counts
all equal. So the fifth walk can be folded, as the brief assumed.

**What didn't work:** the first version statically imported `callGraph`/`callSites` from
`dist/typed/parts.js`, which do not exist before the change — an ESM named import fails at link time
even guarded by a flag. Fixed by reading them off the module namespace object and testing `typeof`.

**What I learned:** on the corpus no pass leaves an orphan `call` value record (one no statement
reaches), in multiplicities as well as sets.

**What was tricky:** none.

**What warrants a second pair of eyes:** none; the outputs are in
`scripts/01-call-graphs-O2.before.out.txt` and `scripts/01-call-graphs-speed.before.out.txt`.

**Code review instructions:** read the probe's `statementWalk` against `inline.ts`'s `sites` walk and
`mutate.ts`'s `callGraph` (they must be the same walk); check the two `.before.out.txt` files.
