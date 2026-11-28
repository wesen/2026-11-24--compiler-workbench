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
