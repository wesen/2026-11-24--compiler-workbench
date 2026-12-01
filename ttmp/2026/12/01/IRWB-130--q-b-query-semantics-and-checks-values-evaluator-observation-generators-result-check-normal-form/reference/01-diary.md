---
Title: Diary
Ticket: IRWB-130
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
Summary: ""
LastUpdated: 2026-12-01T06:17:06.392213242-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Goal

<!-- What is the purpose of this reference document? -->

## Context

<!-- Provide background context needed to use this reference -->

## Quick Reference

<!-- Provide copy/paste-ready content, API contracts, or quick-look tables -->

## Usage Examples

<!-- Show how to use this reference in practice -->

## Related

<!-- Link to related documents or resources -->

## Step 1: orientation, probes, ticket, design note

I read the brief, the Q1 intern guide (sections 1-2, 3.3, 3.4, 3.5's normal form, 3.7, 4, 5), the coordinator's
diary step 2 (decisions D1-D10; D2 three-valued NULL, D3 `within` for arrival-order float sums, D4 total `ORDER BY`),
Q0's report, `src/query/model.ts` and `ir.ts`, and the framework pieces the checks are built from
(`contracts/differential.ts`, `check/evidence.ts`, `check/application.ts`, `relation.ts`, the barrel). Then I wrote
the design note before any code.

### Prompt Context
The task (the brief's "Your task" section, quoted once): "lane Q-B, semantics and checks (Q1 guide sections 3.3,
3.4, 3.7 and section 4.1 "Q-B"; decisions D2, D3, D4) ... Create `src/query/values.ts` (three-valued logic,
comparison, ordering with NULLs first ascending, `exactSum`), `evaluate.ts` (the definitional interpreter of the
logical IR over in-memory tables, `QueryError`), `observe.ts` (outcomes, canonical rows, the bag or list observation
`query.result`, `sameOutcomes` with 3.4's float-aggregate pairing), `generate.ts` (random and exhaustive-small
databases respecting keys and nullability, reproducible by seed), `contract.ts` (`resultInvariant`, `resultAgrees` as
a `differentialCheck` comparing observations, the per-query `byParts` wrapper, `resultKept`), `normal-form.ts`
(`skeleton`, `spjNormalForm`; a normal-form comparison answers `holds/proved` or `unknown`, never `fails`). Build test
plans by hand from `model.ts`; you do not need the parser ... Do not wait for Q-FW: `differentialCheck`'s `bind`
callback takes `{ origin, candidate }` structurally. Tests as 4.1 lists ..."

### What I did
- Checked the worktree: `git log --oneline -1` is `c34050e`, `src/query/model.ts` exists.
- `npm run build` (20 s; `node_modules` resolves from the main checkout's parent directory, no install needed).
- Before numbers: `node --test tests/framework/c0-laws.test.mjs` prints framework declarations 369, public barrel
  names 192; `src/query` is 322 lines (model 98, ir 224); `src/framework/index.ts` 304 lines; `tests/query` 3 tests pass.
- Ran the guide's probes 02, 03, 04 with their output into my ticket (`scripts/00-probe-*.out.txt`), not over the
  read-only originals. Probe 03 matches the guide (wrong pushdown 56/200 disagree, `fails/sampled`).
- Probe 01 (`scripts/01-language-probe.mjs`): sort is stable; `JSON.stringify(-0)` is `0`, `null` and `"NULL"`
  differ, `Infinity` prints `null` (so values must be finite); string `<` compares UTF-16 code units
  (`'￿' < '\u{10000}'` is false); `Map` treats -0 and 0 as one key; BigInt and DataView give a double's bits;
  `1e16 + 1 - 1e16` is 0 and `1e16 - 1e16 + 1` is 1.
- Created the ticket with docmgr; wrote `design-doc/01-q-b-design-note.md`.

### Why
The brief asks for the design note first. Several guide sketches cannot be implemented literally and needed a
decision: `Value` does not carry int-versus-float; the differential's `inconclusive` hook sees one outcome; the
normal form as sketched is unsound in two places (arithmetic errors under a split; pruning below `distinct`).

### What worked
The build and the probes ran without changes. The framework already exports everything the checks need
(`differential`, `differentialCheck`, `byParts`, `firstDecided`, `fingerprint`, `Artifact`, `Check`, `Evidence`).

### What didn't work
Nothing failed yet.

### What I learned
- The differential's `REUSE` cache keeps four baseline keys (`REUSE_MAX = 4`): per-query checks of a module with
  more than four queries will evict each other.
- `canonical()` (the IR's hash) normalizes `-0` to `0`, so a `-0` literal cannot survive in a plan; it can in data.

### What was tricky
- The guide's probe 03 "wrong side" pushdown cannot be expressed in Q0's IR: the validator rejects a predicate on
  columns its input does not produce. A wrong pushdown that is a valid plan is needed for the contract test; I chose
  pushing a selection below a `limit` (R6's excluded case).
- Under strict errors, R1's split changes which rows a conjunct is evaluated on, so the normal form must not prove
  splits of blocks with arithmetic.

### What warrants a second pair of eyes
The soundness of the normal form's two additions, and the within-pairing rule that computes `pairable` only on the
reference side.

### Code review instructions
Read `design-doc/01-q-b-design-note.md`; nothing else changed.
