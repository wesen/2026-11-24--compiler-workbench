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

## Step 2: the term-generic polynomial normal form, and the coordinator's placement rules

I added `src/stdlib/term/poly.ts` and rewrote `decide.ts`'s `polynomial` as a client of it, then wrote
`symbolic.ts`. While I was writing it, the coordinator sent three placement rules: normal forms in stdlib with a
word-width parameter, premises as framework derivations, and the decided share as a `checkCoverage` coverage. I
folded them into the design note (section 9) and into the code.

### What I did

- `poly.ts`: `Poly` and its ring operations (`polyPlus`, `polyTimes` with optional idempotent atoms, `bits`
  parameter through `wrapWord`), `polyModulo` (the shift congruence), and `polynomialOf(sig, t, options)`.
- `decide.ts`: `polynomial` reads rule patterns and templates through a `Signature` (`PATTERN_TERMS`). A computed
  constant `{eval, args}` is read as an operator over constant variables, and `shiftFactor` gives `2^k` for a
  shift by a constant variable. `shiftAmountMethod` uses `polyModulo`.
- `symbolic.ts`: `Terms` (hash-consing by operator, immediate and child ids), `Normalizer`, `magicDivisor`,
  `evaluateRaw`, `valuation`.

### Why

- Ids rather than structural texts as keys: a key stays the length of the arity, so a memory after n stores
  does not have a key of size n.
- Separate tables for raw and normal terms, so that a raw `lt` and a normal `lt` can never be confused.

### What worked

- `node --test tests/typed/eqsat.test.mjs`: 12/12 after the rewrite, including `evidence-algebra.ts`'s pinned
  texts such as "one normal form over Z/2^32: 1·x + 1·y". The monomial order is the insertion order of the
  ported code, so it is the same.

### What didn't work

- My first width-generic shift used `2 ** (amount % w)`. That is wrong for a negative constant amount (`-1 % 32`
  is −1 in JS). I fixed it to `((amount % w) + w) % w`, which matches the old `1 << (k & 31)`.

### What I learned

- The derivation module already names domain facts as `fact:<analysis>(f)@rev: ...`, so the premises fit it
  without any new type.

### What was tricky

- Atom names inside monomials are joined with `·`, so a normal term's key must never contain `·`. Sum terms
  render their monomials with `*`.

### What warrants a second pair of eyes

- `decide.ts`'s `PATTERN_TERMS` signature: is the rewrite equivalent to the old `polynomial` on every pattern
  shape? The tests cover the table's rules, not every shape.

### Code review instructions

- `git show b489d9a -- src/stdlib/term/poly.ts src/typed/rules/decide.ts`; run `tests/typed/eqsat.test.mjs`.

## Step 3: the validator, and an exponential blow-up

`select-check.ts`: the source evaluator, the machine evaluator with forks and merges, the comparison, the
counterexample search and the blame. The first corpus run hung on sha-chacha.

### What I did

- `scripts/02-decided.mjs` (the corpus share) and `scripts/03-per-function.mjs` (time per function). Then I
  instrumented `dist/` temporarily, the build output only, and a rebuild removed it. That located the hang to
  block `bb:sha256Block.42` (187 instructions), inside `runMachine`, at a store.
- Cause: each `caddr` guard forked the path. The effect check ("is this store on every path that has not
  trapped?") and the exit conditions multiplied the k survival conditions out, so 2^k monomials.
- Fix: (1) a **guard region**: a branch to a local label L with only computation and branches to L before the
  `ebreak` that ends at L. It is read as a trap condition (the product of the negated branch conditions) and
  does not fork. Conditions are then kept given that no trap happened. (2) Traps between calls are compared as
  sets of normal conditions, not as one disjunction. Equal sets have equal disjunctions. A source guard missing
  from the code is accepted only with a range premise. (3) "On every path" became structural: the effect's
  state is the only live one, and no path has left the block.

### Why

- Sets instead of the disjunction: a disjunction of k conditions in the Boolean ring has up to 2^k monomials, and
  the set comparison is sound (it is sufficient, not necessary).

### What worked

- After the fix, sha-chacha took 37 ms for sha256Block. At r0, 1977 of 1980 blocks were equal, 0 different and
  3 inconclusive (all "a backward branch inside the block": the zero loop).

### What didn't work

- `node $T/scripts/02-decided.mjs` first ran into the 120 s tool timeout (the hang above). A plain `timeout 100
  node --cpu-prof ...` wrote no profile, because the process was killed before it could exit.
- The shell glob `ttmp/.../IRWB-075-A*/scripts/02-decided.mjs` as a redirect target for a file that did not exist
  yet failed with "no matches found". I use an explicit path variable since.

### What I learned

- The selector's intra-block branches are all guards except the rounding sequences (absent) and the zero loop.
  That is why per-block evaluation decides almost everything.

### What was tricky

- The entry code: non-parameter locals not live into the entry block are not zeroed. The block invariant holds
  for them only through liveness, which is the one liveness premise.
- Comparing all locals at an exit, not only the live-out ones, needs no liveness premise for blocks. A
  difference in a dead local is reported as inconclusive, never as different.

### What warrants a second pair of eyes

- The guard-region recogniser refuses a region that writes a register defined before it, so it cannot hide a
  clobber. Check that this is enough.
- `full()`: is "the only live state, and no path has left" exactly "on every non-trapping path"?

### Code review instructions

- `src/typed/backend/select-check.ts`, `runMachine` (`guard`, `full`) and `compare` (the trap sets).

## Step 4: plants

Eight plants in `tests/typed/select-symbolic-plants.mjs`: round 5's two, plus a wrong `addi` immediate, a wrong
shift amount, an `lw` offset off by 4, `slt` as `sltu`, a dropped division-by-zero test, and a dropped store.

### What I did

- `scripts/04-plants.mjs`: each plant on the first project with a place for it; outcome and blamed instruction.

### What didn't work, then did

- `lw-offset` was first inconclusive ("the loads differ" was thrown before the values were compared). It is now
  a mismatch with no counterexample of its own, so a differing value rejects first.
- `dropped-division-test` was first blamed on the return move (`addi a0, v2, 0`), which also covers the value.
  The blame now skips moves (`mv`).
- `slt-unsigned`'s first place (lz-roundtrip) was in a block with the zero loop, so it was inconclusive there.
  The plant probe now tries bounds-lab, sort and branches first.
- The dropped store was first blamed on the address computation of its statement. I kept that blame ("the first
  instruction of the statement that is still there") and made the plant's expected index match it.

### What I learned

- `scripts/07-plants-sampled.mjs`: today's sampled check **accepts** `lw-offset` and `slt-unsigned` (40 cases do
  not reach the difference), and it blames other instructions for `addi-wrong-immediate` (#3), the division test
  (#4) and the store (#237).

## Step 5: plugging in, tests, cost

### What I did

- `steps.ts`: `checkSelectionSymbolic` and the `selection` option on `backendSteps`, `lowerImageStepped` and
  `lowerImageValidated`. Facts reach the check through a `WeakMap` that `prepare` fills.
- `tests/typed/select-symbolic.test.mjs`: 8 tests, all passing (24 s).
- `scripts/05-cost.mjs --rounds 3`: symbolic 424.7 ms against sampled 2169.6 ms and compileImage 201.4 ms
  (2.11× compile, 0.196× sampled). The stepped lowering went from 8309 to 5707 ms.
- `scripts/02-decided.mjs --O2`: 1520 of 1523 equal, 3 inconclusive (the same loops).

### What warrants a second pair of eyes

- The `WeakMap` facts handoff (`selectedWith`) relies on the runner passing the object `prepare` returned as
  `candidate.value`. If it ever copies it, the fallback solves the facts again, which is slower but still right.

## Step 6: acceptance

### What I did

- `npm run build`, then `node ttmp/2026/11/27/IRWB-039--.../scripts/02-baselines.mjs check`: "no differences from
  .../baselines/main.json" (`various/08-baselines.txt`).
- `bash $T/scripts/06-suites.sh`: typed 241/0, framework 221/0, workbench 31/0, stdlib 67/0, tensor (no gpu) 75/0.
- `npx tsc --noEmit -p .` clean; `node tools/build-site.mjs`: "dist/site built in 1501 ms".
- Report `reference/02-report.md`; tasks, changelog and index updated.

### What didn't work

- My waits: a foreground `sleep` is blocked in this environment, and two waiting loops moved to the background
  after 180 s. I stopped the one monitor I started (by its task id) once the suites ended.

### What warrants a second pair of eyes

- The inline timing the baselines script prints rose from 0.56 to 4.8 ms. It is informational, measured while the
  suites ran next to it.

### Code review instructions

- `node --test tests/typed/select-symbolic.test.mjs`; then `node $T/scripts/04-plants.mjs` and
  `node $T/scripts/07-plants-sampled.mjs` to compare the two checks on the plants.
