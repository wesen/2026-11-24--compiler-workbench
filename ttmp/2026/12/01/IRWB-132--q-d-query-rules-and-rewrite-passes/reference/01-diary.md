---
Title: Diary
Ticket: IRWB-132
Status: active
Topics:
    - compiler
    - ir
    - query
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: 'Lane Q-D (IRWB-132) diary: rules, rule verification and rewrite passes for Q1.'
LastUpdated: 2026-12-01T07:30:00-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1: reading, probes, ticket and design note

I read the brief, the Q1 guide (sections 1–5, 7), the wave 1 reports that concern this lane (Q-FW IRWB-128, Q-A
IRWB-129, Q-B IRWB-130 and its design note), and the code I build on: `src/query/{model,ir,normal-form,contract,
observe,evaluate,generate,bind}.ts`, `src/stdlib/term/{types,terms,rewrite,verify}.ts`, Tix's `passes.ts` (the model
for rules over a signature), the differential's spec and tally, `transformation()` and derivations. I ran the
guide's probes 01–04 (output in my scratchpad, not in IRWB-123's ticket, which is read-only) and wrote the design note.

### Prompt Context

**User prompt (verbatim):** the brief `ttmp/2026/11/27/IRWB-039--…/various/prompts/r7-qd/claude/IRWB-132.md`
("lane Q-D, rules and rewrite passes (Q1 guide section 3.5, 3.7 and section 4.1 "Q-D"; decision D8)"): create
`src/query/rules.ts`, `passes.ts`, `rules-verify.ts`, `rules-evidence.json` and its generator; tests
`tests/query/rules.test.mjs` and `passes.test.mjs`; respect Q-B's three normal-form guards; report whether the
binder's sort keys name every output column; report the reuse cache's effect on the campaigns.

**Assistant interpretation:** build the rule table R1–R9 over a term view of logical plans, four passes as framework
transformations run with the library's drivers and obliged by Q-B's `resultKept`, rule campaigns whose result is
framework `Evidence` (proved for linear rules under stated premises), recorded with fingerprints.

**Inferred user intent:** test whether the framework's rewriting and checking concepts serve a relational language
without domain-local machinery, and find where they do not.

### What I did
- `git log --oneline -1` in the worktree: `c8bcaaf`; `src/query/normal-form.ts` and `src/stdlib/term/rewrite.ts`
  exist. `npm run build` (5 s; `node_modules` resolves from the main checkout).
- Probes: `node ttmp/2026/12/01/IRWB-123--*/scripts/0{1,2,3,4}-*.mjs > $SCRATCH/…` all exit 0. Probe 04 unchanged
  from the guide: `select-push-product` sound on 193,600 cases (1.7 s), its unguarded form and `select-split` with
  NULL refuted.
- `docmgr ticket create --ticket IRWB-132 …` and three docs (design note, diary, report).
- Design note `design-doc/01-q-d-design-note.md`.

### Why
The brief requires the design note before code and committed first.

### What worked
Every name I plan to import from the framework is already in the barrel (`transformation`, `exact`,
`makeDerivation`, `differential`, `differentialSpec`, `runDifferential`, `defineType`, `fingerprint`, `Evidence`).

### What didn't work
Nothing failed yet.

### What I learned
- The guide's side conditions are incomplete under Q-B's strict errors: R1, R2, R3, R5, R6 change the set of rows
  (or pairs) an expression is evaluated on, so a moved expression that can raise (arithmetic) makes them unsound.
- R4 (`σ_p(γ_{G;A}(E)) = γ(σ_p(E))` when `cols(p) ⊆ G`) is wrong for `G = ∅`: γ over no grouping columns returns
  one row even for an empty input, so `σ_FALSE(γ_∅(E))` is empty and `γ_∅(σ_FALSE(E))` is one row. It is also
  wrong when an aggregate of a dropped group can raise (an INT `SUM` overflow).
- The binder appends every output column as a plain ascending sort key (`bind.ts:419-425`), which is the condition
  under which Q-B's normal form proves reorderings below an ordered query's sort.
- `σ_q ⊎ σ_¬q → E` cannot be written in Q0's IR (no union); its IR form is the fold `q OR NOT q → TRUE`.

### What was tricky
Where Q-FW's `exhaustive` option fits: rule campaigns are the library's `CaseSemantics`, whose campaigns
(`enumerateCases`) return a `CaseResult`, not `Evidence`. Running the campaign as a differential over the whole
enumerated domain gives framework evidence (counts, witness, `exhaustive`, `soundCompare`) without a hand-built
tally; the bridge is domain-independent and goes in the report as finding 9's `fromCampaign`.

### What warrants a second pair of eyes
The added side conditions (design note, rules table): each one makes a rule apply less often; the campaign domain
has no arithmetic, so the `safe` guards rest on the argument, not on a campaign.

### Code review instructions
Read the design note's rules table against guide 3.5's.
