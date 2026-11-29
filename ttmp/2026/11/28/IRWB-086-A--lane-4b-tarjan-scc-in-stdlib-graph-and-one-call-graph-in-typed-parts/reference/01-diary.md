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

## Step 3 — the code: scc.ts, and the five walks replaced

**What I did:** built the two cells exactly as the design note says.
- `src/stdlib/graph/scc.ts` (new): `stronglyConnected(graph: Pick<Digraph<N>, 'nodes' | 'succ'>):
  Components<N>` — the iterative Tarjan moved from `frequency.ts:53-103` with names adapted, plus
  `members` (the pop loop built them anyway) and `cyclic` (component > 1 node or a self-edge).
- `src/typed/backend/frequency.ts`: `componentsOf` = `stronglyConnected` over the block ids; the local
  `dfs` replaced by `depthFirst({ nodes, entry: ids[0], succ }).rpo` (guarded for the empty function);
  the two private copies deleted (−86 lines there).
- `src/typed/parts.ts`: `callGraph(v)` (per-function callee sets from `calleesOf`, keyed in `fnOrder`,
  cached per frozen value) and `callSites(v)` (program-wide per-callee counts, the fifth walk), each
  with a doc comment naming the probe that justifies the move.
- `src/typed/inline.ts`: `cyclic(v)` is now the cycle flags of `stronglyConnected` over
  `callGraph(before.value)`, successors filtered to defined functions; the `sites` map is
  `callSites(before.value)`. Both read the frozen input value now, not the store copy.
- `src/typed/passes.ts` (`dfe` only): the `callees` statement walk replaced by `callGraph(before.value)`;
  the roots validation (`st.fn(r)`) and the reachability loop stay.
- `src/typed/mutate.ts`: `callGraph(st)` keeps its exported signature
  `Map<string, Set<string>>`; its body is the store variant: one pass over `st.ents` taking each `call`
  value record's `imm` into the set of the function named through the `f.id -> f.name` map built from
  `st.fns`. `affected` and `closure` unchanged (they now walk the one graph).
- `src/stdlib/index.ts`: two export lines (`stronglyConnected`, `Components`) in the graph block, and
  one line in the "What exists now" comment.
- `tests/stdlib/scc.test.mjs` (new): 10 tests on small graphs — empty, singleton ± self-loop, two-node
  cycle, DAG completion order, an unreachable cycle, an irreducible loop, two cycles connected one way,
  a rotated loop's shape. Imports `dist/stdlib/graph/scc.js` directly, per the wave 1 barrel rule.

**Why:** the design note; decision 4B-1 resolved by probe 01 (fold the counter), 4B-3 as recommended
(read the store's records), 4B-2 leave the reachability loops (none becomes a one-liner).

**What worked:** `npm run build` and `npm run check` clean first try; Prettier clean on all changed
files after one `--write` on the new test (my formatting of a long `assert` differed by a line break);
the scc tests passed first run.

**What didn't work:** nothing in the code. One measurement-script stumble is in step 6.

**What I learned:** `depthFirst`'s walk is node-for-node frequency's old `dfs` (same explicit stack, same
successor order, same postorder), so the rpo needs no argument beyond the entry guard.

**What was tricky:** dfe's old code threw `unknownFunction` for a *callee* the program does not define
(`st.fn(todo.pop()!)`); the new graph gives such a name an empty successor list and still adds it to
`reached`, which cannot change `dead` (it filters `st.fns` keys). The throw for an unknown *root* is
kept (`st.fn(r)`). A call to an undefined function is a malformed program the corpus never produces;
noted in the report.

**What warrants a second pair of eyes:** the successor filter in inline's `cyclic` (undefined callees
have no outgoing edges, so no path runs through them; the cycles are unchanged) and dfe's behaviour
note above.

**Code review instructions:** `git show` this commit; read `scc.ts` against the old `components` in
`git show 8bf72fc:src/typed/backend/frequency.ts` (the algorithm must be the same walk), then each
client's diff against the walk it replaced.

## Step 4 — the equivalence probes after the change

**What I did:** `scripts/02-block-scc.mjs`: for every corpus function's block graph at r0 (as
`blockFrequencies` builds it: `targetsOf`, successors filtered to the function's blocks), compared the
library's `stronglyConnected` + `depthFirst(...).rpo` against reference copies of the old
`components` and the old reverse postorder (copied from `frequency.ts` at 8bf72fc into the probe).
Then re-ran probe 01 (`O2` and `speed`) with the library comparison on.

**Why:** the block order feeds layout and coalescing (baselines check the images end to end); the probe
checks the move directly, per function, not only through the images.

**What worked:** probe 02: 50 projects, 135 functions, 0 differences (component per block, cycle
flags, rpo). Probe 01 after: O2 850 states / 2295 graphs, speed 1350 / 3645, 0 differences, now with
`libraryCompared: true` (the probe's statement walk vs `parts.callGraph`, `parts.callSites` and
`mutate.callGraph` on a store).

**What didn't work:** nothing.

**What I learned:** the corpus has 135 functions at r0 across the 50 projects.

**What was tricky:** none.

**What warrants a second pair of eyes:** none; outputs are `scripts/02-block-scc.out.txt`,
`scripts/01-call-graphs-O2.after.out.txt`, `scripts/01-call-graphs-speed.after.out.txt`.

**Code review instructions:** read the reference copies in probe 02 against
`git show 8bf72fc:src/typed/backend/frequency.ts`; check the three `.out.txt` files say
`differences: 0`.

## Step 5 — acceptance: baselines, suites, site

**What I did:** ran the baselines check after `npm run build`, the five suites one file at a time
(excluding `*-gpu.test.mjs`), `npm run check`, and `node tools/build-site.mjs` (I changed
`src/stdlib`).

**Why:** the common acceptance of guide 3.2.

**What worked:** baselines `no differences`; suites: typed 45 files / 248 passed / 0 failed,
framework 28 / 232 / 0, workbench 6 / 31 / 0, stdlib 11 / 79 / 0, tensor 16 / 94 / 0;
`tsc` clean; site built (50 projects, 17 chapters, 151 source files).

**What didn't work:** nothing.

**What I learned:** the lane's two reported numbers: exported names of `src/framework` 448 (the
c0-laws diagnostic; no framework file touched), and `find src/framework src/typed src/tensor -name
'*.ts' | xargs cat | wc -l` = 42,175 (42,244 at e85d23b; the −69 is the five walks, the +65 of
`scc.ts` lives in `src/stdlib`, which the count does not include).

**What was tricky:** none.

**What warrants a second pair of eyes:** none.

**Code review instructions:** re-run the commands of guide 3.2 yourself; they are idempotent.

## Step 6 — the timing question, closed

**What I did:** the baselines script prints `timing: inline on attention 0.562 -> 1.6/2.2 ms per
application`, which looked like a 3x regression of my inline. Read `02-baselines.mjs:12`: the number
is the **Tix** inline on the Tix program `attention`, marked informational and never compared — my
change touches Typed's inline only, so that line is machine noise (other agents share this box; the
two runs differ by 30% between themselves). Then measured what Typed's inline actually pays, on
sha-chacha (the largest typed corpus project, 2,678 records, 5 functions): the old walks cost
~0.44 ms (`cyclic`) + ~0.33 ms (the sites counter) per application; the new pieces cost
`partsOf` first call ~1.4-2.4 ms (then cached per frozen value), `callGraph` with parts cached
~0.25 ms, `callSites` first call ~0.5-0.8 ms. Probes `03-inline-timing.mjs` (first cut) and
`03b-inline-timing.mjs` (isolated) with their outputs.

**Why:** a library move that made a hot pass several times slower would be a bad trade even with
identical images; the numbers belong in the report.

**What worked:** the isolation probe. `structuredClone` dominated my first cut (a clone of the whole
value is ~19 of the 20 ms it reported) — a measurement bug, not a code cost; `03b` measures the real
thing.

**What didn't work (exact errors):** probe 03 first referenced the project `attention`
(`Error: ENOENT ... scandir '.../corpus/projects/attention'` — that is a Tix program, the typed corpus
has no such project; fixed to `sha-chacha`); probe 03b crashed twice on unused variables left from an
edit (`TypeError: Cannot read properties of undefined (reading 'findIndex')`, then
`ReferenceError: applied is not defined`); both fixed.

**What I learned:** with the meaning check on, the check itself calls `closureKey(candidate)` per case
(`evaluate.ts:649`), which builds `partsOf` of every candidate — so in a real pipeline the parts are
usually already built when the next pass's `callGraph` runs, and inline pays ~0.75 ms (callGraph +
callSites) against the old ~0.77 ms. Only a pass applied to a value nothing has checked yet (the
first pass on r0, or `check: false` runs) pays the one-time `partsOf` build (~1.6 ms on the largest
project). Net: roughly neutral per application in pipelines, a one-time ~1.6 ms on the largest
project otherwise. The design chose the cached-partsOf route; I report the cost rather than trade it
away.

**What was tricky:** telling the baselines' informational Tix timing from a Typed regression; the
shared machine makes single runs lie by 30%+.

**What warrants a second pair of eyes:** whether the one-time `partsOf` build on first-pass/unchecked
runs matters to anyone (the mutation tools run `check: false`; they call `affected`/`closure` on a
store, which does *not* build parts — the store variant scans `st.ents` directly).

**Code review instructions:** read `scripts/03b-inline-timing.mjs` and its output; check
`02-baselines.mjs:12` for the "informational, never compared" marking.

## Step 7 — final acceptance on the finished code

**What I did:** wrote `reference/02-report.md`, then re-ran the full acceptance on the finished tree:
`npm run build`, the baselines check, the five suites one file at a time, `npm run check`, and
`tools/build-site.mjs`.

**Why:** the acceptance must hold on the last commit.

**What worked:** everything: baselines `no differences`; typed 45/248/0, framework 28/232/0,
workbench 6/31/0, stdlib 11/79/0, tensor 16/94/0 (files/passed/failed, gpu excluded); `tsc` clean;
site built.

**What didn't work:** nothing.

**What I learned:** the acceptance is stable across re-runs (only the informational Tix timing line
moves, with the machine's load).

**What was tricky:** none.

**What warrants a second pair of eyes:** nothing beyond what steps 3 and 6 already name.

**Code review instructions:** read `reference/02-report.md` against this diary, then spot-check the
probes' outputs.
