---
Title: Diary
Ticket: IRWB-116-A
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
Summary: "Chronological diary of lane 5E-1 (IRWB-116-A): differentialCheck, onUnavailable, coverage over correspondenceFailure, tallyOf, a wider Ensures."
LastUpdated: 2026-11-30T17:05:44.264468768-05:00
WhatFor: "Reviewing how lane 5E-1 was built, step by step."
WhenToUse: "When reviewing the 5E-1 diff or building 5E-2 on it."
---

# Diary

## Step 1: reading, the base measured, probe 02, the design note

I read the brief, the phase 5 guide (sections 1-2, 5.3, 7, 9, 10, 11), the design's sections 4.3, 4.5, 13.1 and 14,
and the code the guide cites for this lane: `contracts/differential.ts` (all of it), `check/application.ts`,
`check/evidence.ts`, `ir/correspondence.ts` (the coverage vocabulary), `analysis-manager.ts:1215-1340` and its two
callers (`:1119`, `:1601`), `passes/transformation.ts` (`Ensures`, `ApplicationCheck`, `dischargeChecks`, the
refusal statuses), `passes/define-pass.ts` (`prepareNative`, `prepareCross`, `semanticCorrespondence`), and the
two domain `tallyOf` copies. Then I measured the base, ran a probe for decision 5E-7, and wrote the design note.

### Prompt Context

The task, quoted once (brief `IRWB-039/various/prompts/p5-e1/claude/IRWB-116-A.md`): "Phase 5 deletes the five
paired v6 contracts that only wrap a differential (5E-2, wave 2). This lane adds what replaces them, beside the old
forms, changing no domain file: 1. `differentialCheck(invariant, bind, { claim })` in
`src/framework/contracts/differential.ts`: a `Check<Application>` that runs the invariant's differential steps on
the bound ports (the same cases, reuse keys, verdict memo and `decide` hook), answers the differential's
`Evidence`, and keeps the invariant reachable (`.invariant`, for `machAgrees` and the worker pool). Its claim
defaults to the invariant's id; 5E-2 will pass the paired contract's id (decision 5E-4). 2. `onUnavailable:
'unknown'` in `differentialSteps`: when `decide`'s promise rejects (an executor that could not run), the cases it
held are undecided, nothing is memoized, and the verdict is `unknown` with the error as reason (decision 5E-5 (a);
design section 4.3). A fault in `cases`, `run` or `compare` still throws. The invariant path keeps today's
behaviour unless the option is set. 3. `coverage(req)` in `src/framework/check/application.ts`: a check on the
application's correspondence that refuses as the manager's correspondence requirement does today. Move the
manager's validation (`analysis-manager.ts:1244-1329`) into `src/framework/ir/correspondence.ts` as
`correspondenceFailure(...)`, returning a reason instead of throwing, and call it from both the manager and the
check, so they cannot drift. 4. `tallyOf(evidence)` in `check/application.ts`: the one place that finds a
differential's tally in evidence (its `detail`, else its parts', depth first). Do not port the two domain copies yet
(5E-2 does). 5. `Ensures` (`passes/transformation.ts:128`) widens to admit a `Check<Application>`, which
`dischargeChecks` already accepts (finding 22). This one line is your only edit in `transformation.ts`. Do not
rename `fromCheckResult` (5D's, wave 3). Decide 5E-7 (port validation) with a test [...] Your tests first (as
`todo` in a commit before the implementation, then passing), in a new `tests/framework/c5-obligations.test.mjs`
[...]".

### What I did

- Checked the worktree: `git merge-base --is-ancestor p5-base HEAD` succeeds; HEAD is `5e4df2e`; the guide exists.
- Created the ticket (`docmgr ticket create --ticket IRWB-116-A ... --path-template "2026/11/28/{{TICKET}}--{{SLUG}}"`),
  the design note and this diary with `docmgr doc add`.
- Wrote `scripts/01-measures.mjs` (the old counting rule of `c0-laws.test.mjs`, guide 5.3's declaration rule, the
  barrel, the lines). Base: 378 exported names (old rule), 373 framework declarations (new rule; the guide's
  "not verified" 373 is now measured), no barrel, 42,142 lines (12,443 + 24,363 + 5,336), equal to
  `find ... | xargs cat | wc -l`.
- Started the baselines check at the base (`scripts/00-baselines-at-base.out.txt`).
- Wrote and ran probe `scripts/02-malformed-candidate.mjs` (5E-7). A cross-IR toy whose output fails its IR's
  validator: `applyOutcome`, `applyOutcomeSync` and a stepwise one-step chain throw `Invalid stack code` before any
  obligation runs; a fused chain runs the obligation on the unvalidated (lazy) value and then throws at publication.
  A well-formed output with an empty correspondence list is accepted (useful for the coverage test).
- Wrote the design note (`design-doc/01-design-note-two-checks-in-the-framework.md`).

### Why

The brief asks for the design note before code. The probe turns 5E-7 into a measurement.

### What worked

The guide's line references match the code at `p5-base`. The domain adapters' `validate` is in every case the IR
type's own validator, so `createIRArtifact` performs the same check port validation did.

### What didn't work

- My first `wc`/`grep` on the guide used a glob inside a quoted path: `wc: 'ttmp/2026/11/30/IRWB-113*/design-doc/...':
  No such file or directory`. Fixed by expanding the glob with `ls` first.
- `docmgr ticket create` made a `design/` directory; the repository's tickets use `design-doc/` (created by
  `docmgr doc add --doc-type design-doc`). I removed the empty `design/`.

### What I learned

- `ir/` imports nothing from `contracts/`; `contracts/` imports nothing from `passes/` or `check/application.ts`.
  Both constrain where the new functions' types come from (design note 2.1, 2.3).
- In fused mode a check can see a candidate that was never validated (probe 02, last malformed row).

### What was tricky

`onUnavailable` with a verdict memo: cases replayed from the memo are decided, so a rejected `decide` can leave a
tally with decided and undecided cases. The design note answers `fails` if a replayed case disagrees, else `unknown`.

### What warrants a second pair of eyes

The three items of the design note's section 6.

### Code review instructions

Read the design note; run `node <ticket>/scripts/01-measures.mjs` and `node <ticket>/scripts/02-malformed-candidate.mjs`
from the worktree root after `npm run build`.
