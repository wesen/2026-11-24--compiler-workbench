---
Title: Report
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
Summary: "J1 Opus cell: an exact per-block symbolic validator for RV32 selection decides 99.85% of the r0 corpus blocks (99.80% after O2), rejects eight plants at the planted instruction (two the sampled check accepts), and costs 2.1x compileImage, a fifth of the sampled check."
LastUpdated: 2026-11-28T14:54:52.984239755-05:00
WhatFor: ""
WhenToUse: ""
---

# Report: translation validation of instruction selection (IRWB-075-A, J1, Opus cell)

## Question

Can `rv32.select` be validated exactly on every run, per block, by symbolic evaluation, and what does it cost?
Branch `r6-j1-op/irwb-075-a` from `r6-base` (`0a6f5d6`). Design: `design-doc/01-design-note-...md`. Diary:
`reference/01-diary.md`.

## Answer

Yes, for almost all of it. At r0, **1977 of 1980 blocks (99.85%) are decided** (entry code counted as one block
per function), 0 are found different, and 47 of 50 projects are checked exactly. After O2, 1520 of 1523 (99.80%).
The 3 undecided blocks are the `zero` loop over more than 64 bytes (a backward branch inside a block). The decision
point (fewer than half decided) does not apply. The check costs **2.11× `compileImage`, 0.20× the sampled check**
(probe 5). All eight plants are rejected with a counterexample and blamed on the planted instruction. Two of them
pass today's sampled check.

## Design (what was built)

- `src/stdlib/term/poly.ts` (domain-independent; coordinator rule 1): polynomials over Z/2^w (width parameter,
  default 32) read from any term through a `Signature` (`polynomialOf`), idempotent 0/1 atoms (so conditions are
  polynomials in a Boolean ring), and the shift congruence (`polyModulo`). `decide.ts`'s `polynomial` and
  `shiftAmountMethod` are now thin clients of it, with unchanged behaviour: `tests/typed/eqsat.test.mjs` passes,
  including the detail texts `evidence-algebra.ts` pins.
- `src/typed/backend/symbolic.ts`: hash-consed raw terms in one vocabulary for both sides, the normalizer
  (polynomials, comparisons with constants on the right, `eqz` with a canonical sign, `ite` as `y + c·(x − y)`,
  sign injections, the two division-by-constant sequences, the range-fact rule `divm(x, 2^k) = x >> k` for x ≥ 0),
  and the concrete meaning of every operator for counterexamples.
- `src/typed/backend/select-check.ts`: `validateSelection`. The source side evaluates statements as `evaluate`
  does. The machine side runs the block's instructions forward with path conditions. A **trap guard** (a branch
  over an `ebreak`, with only computation in between) is read as a trap condition, not as a fork. Conditions
  are kept given that no trap happened, and the traps between two calls are compared **as sets**. This is the change that
  made the check linear: with forks, k `caddr` guards in one SHA block gave 2^k monomials and the check did not
  finish (diary step 3). Rejection needs a counterexample valuation of the entry state that satisfies the
  block's range facts (256 valuations: see the design note). The blame is the first tile-final instruction whose
  term differs, or the store, guard or branch at fault.
- `src/typed/backend/steps.ts`: `selection?: 'sampled' | 'symbolic'` on `backendSteps`, `lowerImageStepped` and
  `lowerImageValidated`. The default is unchanged. Under `'symbolic'`, `rv32.select`'s ensures is
  `rv32.select-symbolic` (`checkSelectionSymbolic`). It reports `different` blocks as problems, and runs the
  sampled comparison only for the functions that have an inconclusive block. Its evidence has method `exact` (so
  `checked-exact`) when every block is decided, otherwise `sampled`. The evidence also carries the outcome counts,
  each inconclusive block with its reason, the coverage, and the derivation.
- **Premises (coordinator rule 2):** a `Derivation` labelled `rv32.select-symbolic` (`makeDerivation`) with one
  step per decided block. Each step has `by: { rule: 'symbolic-equal', table: 'rv32.select' }`, consumes the block,
  produces its label, has relation `retained`, and lists its premises: `fact:ranges(f)@<rev>: <value> in [lo, hi]
  before <stmt>` where a dropped guard or the power-of-two rule needed one, and `fact:liveness(f)@<rev>: ... not
  live into <entry>` on the entry code. At r0, 12 blocks rely on a range fact and 106 entry codes on liveness.
- **Coverage (coordinator rule 3):** `checkCoverage` with policy `source` over all blocks, with the decided ones
  as entries. It is undefined exactly when every block is decided. The outcomes are named `equal`, `different`
  (with the instruction) and `inconclusive`.

## Measurements

**Decided share** (`scripts/02-decided.mjs`, `various/02-decided-r0.txt`, `02-decided-O2.txt`):

| corpus | blocks | equal | different | inconclusive | decided | projects exact |
|---|---|---|---|---|---|---|
| r0 | 1980 | 1977 | 0 | 3 (zero loop) | 99.85% | 47 / 50 |
| O2 | 1523 | 1520 | 0 | 3 (zero loop) | 99.80% | 47 / 50 |

Blocking construct: only the `zero` loop (array.zero over more than 64 bytes; 3 blocks in sha-chacha,
lz-roundtrip, regex-nfa). No `floor`/`ceil`/`trunc` sequence occurs in the corpus.

**Plants** (`tests/typed/select-symbolic-plants.mjs`; `scripts/04-plants.mjs` → `various/04-plants.txt`;
`scripts/07-plants-sampled.mjs` → `various/07-plants-sampled.txt`):

| plant | where | symbolic: blamed instruction | planted | sampled check (today) |
|---|---|---|---|---|
| select-wrong-opcode (sub as add) | regalloc-lab/mixer | #14 `add v18, v4, v5` | #14 | rejected, sel:mixer#14 |
| select-wrong-branch (blt/bge inverted) | regalloc-lab/accum | #10 `bge v6, v1, bb:accum.3` | #10 | rejected, sel:accum#10 |
| addi-wrong-immediate (+1) | regalloc-lab/step | #5 `addi v1, v2, 2` | #5 | rejected, blames #3 (statement start) |
| wrong-shift-amount (+1) | regalloc-lab/accum | #12 `slli v13, v3, 2` | #12 | rejected, sel:accum#12 |
| lw-offset (+4) | regalloc-lab/accum | #24 `lw v18, v0, 4` | #24 | **accepted** |
| slt-unsigned (slt as sltu) | sort/sort | #40 `sltu v11, v21, v12` | #40 | **accepted** |
| dropped-division-test (no range fact) | div-checks/share | #10 `div v2, v0, v1` | #10 | rejected, blames #4 |
| dropped-store | bytecode-vm/runVm | #76 (first instruction of the store's statement) | #76 | rejected, blames #237 (a later statement) |

Each symbolic rejection carries its counterexample, e.g. the dropped division test: "the source traps when
eqz(−1·L1) ... (source 1, code 0 in valuation 5)".

**Cost** (`scripts/05-cost.mjs --rounds 3`, r0, 50 projects, medians summed; `various/05-cost-r0.txt`):

| arm | ms | × compileImage | × selectMach |
|---|---|---|---|
| compileImage (facts given) | 201.4 | 1.00 | 1.82 |
| selectMach | 110.9 | 0.55 | 1.00 |
| sampled check (`rv32.mach-agrees` by hand, 40 cases/fn) | 2169.6 | 10.77 | 19.56 |
| symbolic (`validateSelection`) | 424.7 | 2.11 | 3.83 |
| symbolic + fallback (`checkSelectionSymbolic`) | 485.3 | 2.41 | 4.37 |
| lowerImageStepped, default | 8309.3 | 41.26 | 74.90 |
| lowerImageStepped, `selection: 'symbolic'` | 5706.6 | 28.34 | 51.44 |

Symbolic / sampled = 0.196. In this run the sampled check is 10.8× `compileImage`, against round 5's 13.5× on
another day's machine load: the ratio between arms of one run is the comparable number. The stepped lowering gets
31% cheaper. Its remaining cost is the runner and the equation validator, not selection's check.

## What held, what did not

- Held: exactness on every decided block. Each rule is an identity over 32-bit integers, or holds under a recorded
  fact. Rejection only with a counterexample, so no false rejection was possible on the corpus, and none occurred.
- Held: blame at the instruction for all eight plants. The sampled check blames a statement, or a later one.
- Did not hold at first: forking at every intra-block branch made trap conditions exponential (diary step 3).
  Guard regions fixed it.
- Not decided: loops inside a block. The `zero` loop needs an induction (a loop invariant over the stored words),
  which per-block symbolic evaluation does not do.
- The range analysis itself is not checked here. Its facts are premises on 12 r0 blocks.

## Framework concepts used, and machinery built in the domain

- Used: transformations, `ensures` checks, evidence methods (`exact`/`sampled` → `assuranceOf`), derivations for
  premises, `checkCoverage` for the decided share, the stdlib `Signature`.
- **Gap: an `ensures` check cannot read the application's facts.** `prepare` gets them; the check does not. I pass
  them through a `WeakMap` keyed by the selected value (`selectedWith` in steps.ts), with a fallback that solves
  them again. The framework should let an obligation declare needs.
- **Domain-local but generic:** the hash-consing `Terms` table (stdlib/term has `structuralHash` but no interning
  table), and the counterexample search. The search is close to `stdlib/term/verify`'s case campaigns, but those
  verify rules (Pattern → Template), not pairs of terms over memories. Both are candidates for stdlib, with the
  e-graph (IRWB-072-B) as a second user of interning.
- **The sampled fallback** repeats the loop of `firstDisagreement`. It does not go through the `differential`
  contract, so it gets no case reuse or executor. Running the contract on a subset of functions would need a
  function filter on `selectionContract`.

## Tests and acceptance

- `tests/typed/select-symbolic.test.mjs` (8 tests, new): corpus r0 (no `different`, only loops inconclusive,
  coverage and derivation consistent); stepped symbolic = direct image on regalloc-lab, div-checks (exact,
  ranges premise) and sha-chacha (sampled fallback); every plant rejected by `rv32.select-symbolic` in both
  arrangements and blamed at the planted instruction; the default path unchanged; the divmagic lemma against
  `divisionMagic` for d < 5000; the f32 sign-injection readings against `f32Op`; the range premise; Z/2^8.
- No existing test was changed.
- Baselines (`02-baselines.mjs check` after `npm run build`): **no differences** (`various/08-baselines.txt`; its
  informational inline timing rose under machine load and is not compared).
- Suites, one file at a time (`scripts/06-suites.sh` → `various/06-suites.txt`): tests/typed 241 pass, 0 fail
  (includes the 8 new ones); tests/framework 221/0; tests/workbench 31/0; tests/stdlib 67/0; tests/tensor (without
  `*-gpu`) 75/0.
- `npm run check` (tsc) clean; `node tools/build-site.mjs` builds (dist/site, 50 projects, 17 chapters).
- Prettier: every file I created or changed is formatted. `format:check` still flags six files I did not touch
  (`src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `evaluate.ts`,
  `ir.ts`, `model.ts`), as on `r6-base`.

## Left out, and what I would do next

- `floor`/`ceil`/`trunc` (absent from the corpus): a lemma over their sequence, checked once over all 2^32
  inputs.
- The `zero` loop: recognize it as a store of zeros over [FP + off, FP + off + n) by a loop invariant.
- O2 cost: measured only the decided share after O2, not the cost (the O2 pipeline is slow and the share is the
  same).
- Next: make the symbolic check the default for `lowerImageValidated`. Today that path has no selection check at
  all and finds selection bugs by elimination. Add obligation needs to the framework. Move `Terms` into stdlib.
