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

## Step 2: the term view, the rules and the passes

I wrote `src/query/rules.ts` (`PlanTerm`, `planSig`, `planRebuild`, `toTerm`/`fromTerm`, the guards and `holdsIn`,
`RuleContext` with `fresh`, rules R1–R9 as `QueryRule`s, `termRules`, `fold`, `pruneColumns`) and
`src/query/passes.ts` (`rewriteQuery` over `rewriteInnermost`/`rewriteBottomUp`, the four passes as
`transformation()`s with `exact('query.result', 'origin')` and `resultKept`, derivations from `onRewrite`).
Commit `b5297b3` (with step 3's files).

### Prompt Context
**User prompt (verbatim):** see step 1.
**Assistant interpretation:** the term view and passes of the design note.
**Inferred user intent:** rewrites through the framework's rule machinery, not a domain-local loop.

### What I did
- `npx tsc --noEmit`: clean on first try.
- Probe `scripts/02-probe-passes.mjs`: each corpus module through the four passes, one at a time, origin r0.

### Why
The probe shows, before any test, which rules fire on the corpus and how each application is decided.

### What worked
All twelve applications accepted or unchanged. Normalize fires R1 on six queries and R7 on one (`threshold`:
`grade = NULL` folds to NULL, decided by the differential because the conjunct set changes); push-selections pushes
through up to four joins (`department_load/n10` four times; innermost revisits the new `σ_p(E)` node) and merges
crossing predicates into joins; prune fires on 42 scans; remove-distinct changes nothing in the corpus.

### What didn't work
First probe run: `IRError: Artifact ID must be nonempty text` at `openIR` — I passed `certificate.result` (a
`RevisionRef`) as the next input; the artifact is `outcome.result.artifact`. Fixed in the probe.

### What I learned
- `transformation()`'s `prepare` may return the input value unchanged and the runner answers `unchanged`; an
  unchanged outcome's certificate has no relation (nothing kept to compose).
- The library's `TermRule` right-hand side sees only `(bindings, matched)`; minting ids needs the query's ids, so the
  rules are instantiated per application (`termRules(rules, ctx)`).

### What was tricky
Recording a firing's site generically: `onRewrite(m, from, to)` gives the whole matched and replacement terms; the
site is their node ids minus the ids inside the bound variables (`siteIds`). R7's `drop-true-selection` produces
nothing (its replacement is the bound `E`), which the derivation records as `removed`.

### What warrants a second pair of eyes
`fold` (R7): the AND/OR absorption only when every argument is safe; the NULL-literal comparison fold only when the
other side is safe.

### Code review instructions
`src/query/rules.ts` top to bottom; `src/query/passes.ts` `rewriteQuery` and `queryPass`.

## Step 3: rule verification as differentials, the recorded evidence

`src/query/rules-verify.ts`: `campaign(claim, sem, options)` runs a `CaseSemantics` over the whole product of its
domains as a framework `differential` (`soundCompare: true`; `exhaustive: { domain }` for R1–R3); one campaign per
rule; `MUTANT_CAMPAIGNS`; `ruleFingerprint`; `RULE_EVIDENCE` (the JSON imported). Generator
`scripts/01-rules-evidence.mjs` (`write`, `check`).

### What I did
- `node scripts/01-rules-evidence.mjs` (print), then `write`, `npm run build`, `check`.

### Why
The brief: a `CaseSemantics` per rule, campaigns as `Evidence` with premises, Q-FW's `exhaustive` where a campaign
covers a bounded domain.

### What worked
First run: every rule `holds`, R1–R3 `proved` (8,645 / 29,250 / 11,700 / 61,425 cases), the others `sampled`; all
campaigns 3.8 s. The mutants refuted `fails/proved`: R2 unguarded (the witness: the pushed plan is not a plan of
Q0's IR, "unproduced column f.c"), `x = x` on nullable and `q OR NOT q` (a NULL row), R4 without `G ≠ ∅`
(`σ_FALSE(γ_∅(∅))` empty against one row `[0]`).

### What didn't work
- `tsc`: `TS2775: Assertions require every name in the call target to be declared with an explicit type annotation`
  on `LogicalIR.validate(...)` (an `asserts` method through a const); fixed by assigning it to a variable typed
  `(value: unknown) => void`. `TS2322` on the side functions' parameter variance; fixed with a cast to `Side`.
- R5's first campaign would have dropped every case with a boolean projected column: the validator refuses an output
  column typed `int` that is `bool`; `query()` takes the boolean output ids.
- The JSON was not in `dist/` until a module imported it (`import … with { type: 'json' }`, as Typed's
  `evidence.ts`).

### What I learned
- The differential runs every case even after a disagreement (the counts show all failures); its reason text says
  "sampled cases agree" even for an exhaustive list, so the campaign writes its own reason.
- The guide's R2 mutant cannot produce a wrong *plan* in Q0's IR: the validator rejects a predicate on columns its
  input does not produce (Q-B saw the same). The refutation is "the rewritten plan is not a plan".

### What was tricky
Where the R7 mutants live: the guard (`x` NOT NULL) is inside the fold, so the mutants are fold options
(`FoldMutation`) passed through the context, used only by rule-level campaigns.

### What warrants a second pair of eyes
The premises in `PROOF_PREMISES` (not proved here; the guide's section 9 says so too), and whether the one-row
domain's predicate set is "generic" enough for the claim.

### Code review instructions
`campaign`, `ruleSemantics`, `instantiate` in `rules-verify.ts`; run `node scripts/01-rules-evidence.mjs check`.

## Step 4: tests

`tests/query/passes.test.mjs` (8 tests) and `tests/query/rules.test.mjs` (7, then 8). Commit `60ae20c`.

### What didn't work
- `passes.test`: an unchanged pass's certificate relation is `undefined` (asserted it for every pass at first); the
  differential's per-query part carries `counts` itself, not in a child; the corpus has 18 ordered queries, not 16.
- `rules.test`: my regex for R4's witness missed the `}` after `"rows":[]`.

### What worked
Every normal-form decision in the corpus (89 = 9 accepted applications × 10 queries, less `threshold`'s R7) also ran
through `resultAgreesByQuery` in the test and agreed; 40 query applications rewritten only by R1, R2, R3 or R8 are
`holds/proved` by the normal form.

## Step 5: overflow in the one-row domain; safety mutants; fingerprints that see closures

I added 2^52 to the one-row values and the atom `0 < e.a + e.a` (it raises on 2^52), and two mutants: R1 with the
first conjunct outside whatever it is, and R2 without `safe: 'pred'`. I also found that a fingerprint built from
`rewrite.toString()` misses the functions a factory-made rule closes over (`splitConjunction`'s `outer`,
`pushBelow`'s `move`): rules now carry `captured` (their source), and the fingerprint also covers the campaign's own
code (`semantics.toString()`). Commit `cf43ce0`.

### Why
The design note had listed the safety guards as resting on an argument only. With the overflow value they rest on a
campaign: both mutants are refuted with an overflow on one side (R2's: `e = [[2^52, -3]]`, `f = []`: the join
evaluates nothing, the pushed selection raises).

### What worked
All rules still hold; R1–R3 cases 12,792 / 41,000 / 16,400 / 86,100; campaigns 4.5–6 s. A new test checks that the
fingerprint changes with the guards, the version, the source, the campaign's code and the domain.

### What I learned
`Function.prototype.toString` shows a closure's body, not the values it captured: a fingerprint over code must name
the captured functions explicitly.

### What warrants a second pair of eyes
The linear premise now also states the error argument (an error is raised on a database exactly when it is raised on
a sub-database of at most one row per relation, since expressions are evaluated strictly per row combination).

## Step 6: the reuse cache, measured

`scripts/03-reuse-cache.mjs`: the campaigns twice, and the passes test's workload with reuse on and off, counted
with `differentialStats`.

### What worked
- Campaigns: 135,827 baseline and subject runs per run, 0 replayed, both runs: they set no `baselineKey`, so the
  cache neither helps nor interferes.
- The passes workload: 9,100 baseline runs and 9,100 subject runs with reuse on and with it off, 0 replayed, in both
  runs (580–740 ms). Each module has ten queries, so the ten per-query keys of one origin evict each other
  (`REUSE_MAX = 4`): every application recomputes the origin's outcomes. A cache that held one module's ten keys
  would need 3,100 baseline runs (3 origins × 10 queries × 100 cases, and `threshold` once) and would replay the
  second run entirely.

## Step 7: acceptance

### What I did
- `bash scripts/05-suites.sh` (zsh does not split `$files`; my first loop, run under zsh, passed one long file name
  to `node --test` and printed nothing: "Could not find 'tests/labs/conformance.test.mjs\ntests/…'"; the script now
  runs under bash). 979 tests, 976 pass, 0 fail, 3 skipped (the gated ones). The machine's load average was about 21
  (other agents), so the typed suite took several minutes.
- `npm run build`, `02-baselines.mjs check`: `no differences` (56 s).
- Numbers after (`scripts/04-numbers-after.out.txt`): 383 framework declarations and 192 barrel names, unchanged;
  `src/query` 2,424 → 4,061 lines.

### What worked
Everything; no existing test changed.

### Code review instructions
Report `reference/02-report.md`; reproduce with `scripts/01-rules-evidence.mjs check`, `scripts/03-reuse-cache.mjs`,
`scripts/05-suites.sh`.
