---
Title: Diary
Ticket: IRWB-142
Status: active
Topics:
    - compiler
    - framework
    - query
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: 'Chronological diary of lane Q-G (IRWB-142).'
LastUpdated: 2026-12-01T12:00:00-05:00
WhatFor: ''
WhenToUse: ''
---

# Diary

## Step 1: reading, base measurements, the design note

I read the brief, the Q1 intern guide (sections 1–2, 3.4, 3.6, 3.7, 4, 5), the coordinator diary steps 7–10, the
reports of IRWB-138, IRWB-140 and IRWB-141, and the census, then the code the four items touch: `src/query/index.ts`,
`lower.ts`, `strategy/chain.ts` (terms, `bind`, `choose`, `runChain`), `passes/transformation.ts` (how a relation is
declared and claimed), `relation.ts`, `measure/cost.ts`, `strategy/choose.ts`, `gpuTime`, the plan view.

### Prompt Context
**User prompt (verbatim):** "Your full brief is the file ttmp/2026/11/27/IRWB-039--…/various/prompts/r7-qg/claude/IRWB-142.md inside that worktree. Read it completely and follow it; your ticket ID is IRWB-142." The brief's task: lane Q-G, Q1's completion: (1) the lowering as a plain `bind`; (2) a strategy per query (census D6); (3) provenance for the work cost; (4) a measured-time cost; a design note committed before code.
**Assistant interpretation:** four items, two of them framework additions in `chain.ts`/`passes/` with framework tests, all opt-in so the baselines stay `no differences`.
**Inferred user intent:** finish Q1 so that its choices are per query, its lowering is an ordinary decided parameter, and its costs say what they were measured on.

### What I did
- Built at the base (`npm run build`, ok) and ran the baselines: `no differences` (`scripts/00-baselines-at-start.out.txt`, 56 s).
- `node --test tests/framework/c0-laws.test.mjs`: declarations 397, barrel 204; `src/query/*.ts` 6,169 lines (`scripts/00-numbers-at-start.out.txt`).
- Ran the guide's probes 01–05 (`scripts/00-guide-probe-*.out.txt`). Probe 02 exits 1 at its deliberately invalid relation (`Pass probe.reverse must declare its relation`): the merged framework refuses it, as IRWB-141 also found.
- Wrote `design-doc/01-design-note.md`.

### Why
The brief requires the design note before code; items 1 and 2 need a decision between a framework addition and a domain-only form.

### What worked
Everything ran at the base. The reading settled the two framework questions:
- item 1 needs the step's relation resolved per application (the relation depends on the decided choice *and* on the input's column types, so a function of the parameter alone is not enough: `claims({ before, params })`);
- item 2's certificate needs a product of certificates whichever way the runs are organized, so the term (`eachPart`) costs one more branch in `runChain`.

### What didn't work
`node …/02-relations.mjs` exits 1 with `Error: Pass probe.reverse must declare its relation` (expected; see above).

### What I learned
- `step()` computes a step's relation when the term is built (`t.claimed`); `runChain` reads `step.relation` only after the decider ran, so resolving it there is a local change.
- Exact costs are additive over queries for both `estimate` and `work`, so the per-query choice cannot be worse per query than the module-level one under them; under `time` it can (noise).
- The sample database's pools come from the module's queries, so a single-query module would generate a different database: the work cost must use the whole module's.

### What was tricky
Where the relation of the lowering comes from: `modeFor` needs the logical module's column types, not only the choice.

### What warrants a second pair of eyes
The refinement rule (`exact` refines `within(b)` on the same observation) and the product rule (`within(b)` if any part is `within(b)`).

### Code review instructions
Read `design-doc/01-design-note.md`.
