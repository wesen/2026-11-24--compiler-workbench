---
Title: Diary
Ticket: IRWB-117
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Chronological diary of lane 5E-2 (IRWB-113 phase 5): the five paired v6 contracts replaced by differentialChecks, readers moved to tallyOf and the outcome's status, coverage dropped."
LastUpdated: 2026-11-30T18:20:00-05:00
WhatFor: "Reviewing how lane 5E-2 was done, step by step."
WhenToUse: "When reviewing or continuing IRWB-117."
---

# Diary: lane 5E-2

## Step 1: ticket, base measurements, design note

I read the brief, the phase 5 guide (sections 1-2, 7, 9, 10, 11), the IRWB-079 design (4.3, 4.5, 13.1, 14), the
5E-1 report, and the code of the five contracts and their readers. I created the ticket, measured the base, and
wrote the design note before changing any code.

### Prompt Context

The task, quoted once (from `ttmp/2026/11/27/IRWB-039--.../various/prompts/p5-e2/claude/IRWB-117.md`):

> Your task: lane 5E-2, the five paired v6 contracts deleted (guide section 7.3, with the changes below). [...]
> Replace the five `defineTransformation` blocks that only wrap a differential, `typed.optimization`
> (`typed/passes.ts`), its version 2 (`typed/cases-strong.ts`), `typed.lower-rv32` (`typed/backend/run.ts`),
> `rv32.select` (`typed/backend/steps.ts`) and `tensor.lower-cuda` (`tensor/cuda-contract.ts`), with
> `differentialCheck`s whose claim is the paired contract's id (decision 5E-4), each factory keeping its name. Move
> the eight readers of guide 7.3's table [...]. **The coverage requirement is dropped, not ported** [...] add one
> domain test asserting that [each IR type's entities appear in its adapter's projection] for BlocksIR→ImageIR,
> BlocksIR→Mach and Tix→CUDA. [...] **Also port** the blind review's one test [...] a check replays an invariant's
> memo [...]. **Tests:** the tests of guide 7.4 that read the manager's records for these five read the outcome
> instead [...]. Also fix `tools/candela-o2.mjs:55` [...] and `passes.test.mjs:26` [...].

### What I did

- Checked `git merge-base --is-ancestor p5w2-base HEAD` (succeeds) and that the guide exists in the worktree.
- `docmgr ticket create --ticket IRWB-117 ... --path-template "2026/11/28/{{TICKET}}--{{SLUG}}"`.
- Scripts: `01-suites.sh` (the five suites file by file, no `*-gpu`), `02-measures.sh` (c0-laws' two diagnostics
  and the lines), `03-barrel-names.mjs` (the framework names the domains import, against the barrel).
- Base numbers (`02-measures.base.out.txt`): framework declarations 379, public barrel 186; lines framework 12,921
  + typed 24,363 + tensor 5,336 = 42,620.
- Baselines at the base (`00-baselines-at-base.out.txt`): `no differences`.
- Barrel probe at the base (`03-barrel-names.base.out.txt`): 184 source names imported, 184 in the barrel, no
  drift either way; `contractCheck` is imported only by `backend/chain.ts`; `defineTransformation`,
  `TransformationDefinition` and `ContractError` are also imported by labs, so they stay.
- The design note `design/01-design-note-the-five-paired-contracts-deleted.md`.

### Why

The brief asks for the note first and committed first; the base numbers are needed for the before/after.

### What worked

The barrel probe reproduces the barrel exactly at the base (no drift), so after the change its two difference lists
are exactly the names this lane must add and remove.

### What didn't work

- `D=ttmp/2026/11/28/IRWB-079--*/design-doc/01-*.md; grep -n '^#' $D` failed under zsh (`No such file or
  directory`): the glob is not expanded in an assignment. Used `$(ls ...)`.

### What I learned

- The bridge's `contract` option is typed `TransformationDefinition` (`passes/bridge.ts:30`), outside this lane, so
  passing the check needs a cast at `strategies.ts` (proposed widening for 5B-3).
- A check refusal's `PassError` message is the evidence's reason, not "`Pass X output rejected: ...`"; a contract
  refusal had the latter. Tests matching the old text change.

### What was tricky

`c5-obligations.test.mjs` test 2 compares the check with `P.optimizationContract`, which after this lane is the
check itself: the reference contract must be rebuilt inline in the test to keep the comparison meaningful.

### What warrants a second pair of eyes

The design note's section 2: the claim and version of each check, and that `app.origin` is the value the contract's
`origin` port received.

### Code review instructions

Read the design note; nothing in `src/` changed in this step.
