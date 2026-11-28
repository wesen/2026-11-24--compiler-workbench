---
Title: Diary
Ticket: IRWB-075-A
Status: active
Topics:
    - verification
    - research
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Chronological diary of IRWB-075-A (J1, Opus cell): translation validation of RV32 instruction selection."
LastUpdated: 2026-11-28T14:12:37.724189885-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

Chronological record of IRWB-075-A, one step per significant action. Commands run from the worktree root
`.claude/worktrees/r6-j1-op-irwb-075-a` unless stated.

## Step 1: read the brief and the code, count the constructs, write the design note

I read the brief, the round 6 intern guide (sections 1-4, 10, 11) and the code the validator reads: `select.ts`,
`steps.ts`, `mach-interp.ts`, `encode.ts` (`MInsn`), `model.ts`, `evaluate.ts`, `f32.ts`, `decide.ts`,
`src/stdlib/term`, the plants and the backend-steps test. Then a probe counted the constructs in the corpus's
selected code, and I wrote the design note before any code change.

### Prompt Context

> **The question:** can selection be validated exactly per run, by symbolic evaluation per block (translation
> validation, Necula), and how much does it cost? [...] Where the comparison cannot decide [...] the result is
> *inconclusive*, and the sampled check stays as the fallback for that block. Report the share of blocks decided.
> A bug is located to the first instruction whose term differs. [...] **Range facts are premises** [...]
> **Acceptance:** images byte-identical; round 5's selection plants [...] rejected exactly and located to an
> instruction; the share of corpus blocks decided; the cost against selection and against the sampled check.
> **Decision point:** if fewer than half the corpus blocks can be decided, report which constructs block it and
> keep the sampled check as the default.

(The full brief: `ttmp/2026/11/27/IRWB-039--.../various/prompts/r6-j1/claude/IRWB-075-A.md`.)

### What I did

- `docmgr ticket create --ticket IRWB-075-A ...` (it chose `ttmp/2026/11/28/`), then the design note and this diary
  with `docmgr doc add`.
- `scripts/01-constructs.mjs`: per block of the selected code, the intra-block branch kinds (by the selector's
  `why`), `div`, `rem`, `mulh`, calls, f32 instructions. At r0: 50 projects, 1845 blocks; calls in 128 blocks,
  `caddr` in 18, `rem` in 25, `div` in 7 (5 zero tests, 3 overflow tests), `mulh` in 3, f32 in 8, the `zero` loop
  in 3, no rounding sequence. (The O2 half of the probe is slow: `p.pipeline('O2')` runs every pass's meaning check.)
- Design note `design-doc/01-...md`: the claim and its induction, the premises (liveness at the entry, ranges where
  used), one raw vocabulary for both sides, normal forms (Z/2^32 polynomials over atoms, 0/1 atoms idempotent so
  conditions live in a Boolean ring inside the same polynomials), the divmagic lemma, counterexample valuations as
  the only way to reject, where it plugs in.

### Why

- Counting first told me which constructs matter: almost every block is straight-line arithmetic, loads, stores,
  calls and fused branches, so the decided share hinges on calls and the convention, not on divmagic or rounding.
- Rejection only with a counterexample: two different polynomial normal forms over Z/2^32 can denote the same
  function (2^31·x·(x−1) is 0), so "normal forms differ" alone would be an unsound rejection of correct code.

### What worked

- The probe ran at r0 in seconds.

### What didn't work

- The O2 half did not finish within the 120 s tool timeout (it continued in the background); the r0 numbers are
  what the design uses.

### What I learned

- `select` re-evaluates a value tree at each use (no cross-block virtual registers but locals and constant homes),
  so a block's machine code depends only on the locals' registers and the homes at its label: per-block validation
  needs no other invariant.
- An `ensures` check gets no facts; only `prepare` does.

### What was tricky

- The entry block: non-parameter locals not live into it are not zeroed, so the block invariant "every local's
  register holds the local" holds there only for live-in locals: liveness is a premise of the entry code.
- Trap ordering: since any trap agrees with any trap, the order of guards between two calls does not matter, but
  order relative to calls does (a call may not return).

### What warrants a second pair of eyes

- The divmagic lemma's derivation (design note section 5).
- The claim that the outgoing and caller stack areas are convention, not program memory.

### Code review instructions

- Read the design note; no code yet.
