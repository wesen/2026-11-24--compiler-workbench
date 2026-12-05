---
Title: 'Design note: translation validation of instruction selection'
Ticket: IRWB-075-A
Status: active
Topics:
    - verification
    - research
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "A per-block symbolic validator for rv32.select: both sides evaluated into terms over the block's entry state, normalized by Z/2^32 polynomials (term-generic, in stdlib/term) with 0/1 atoms as a Boolean ring, compared per effect; range facts as recorded premises; a counterexample valuation for every rejection; the sampled check kept for inconclusive functions."
LastUpdated: 2026-11-28T14:10:00-05:00
WhatFor: "Read before reviewing the IRWB-075-A code."
WhenToUse: "Reviewing or extending the symbolic selection check."
---

# Design note: translation validation of instruction selection

Written before any code change, against `r6-base` (`0a6f5d6`). Probe 1 (`scripts/01-constructs.mjs`) counted the
constructs of the selected code at r0: 50 projects, 1845 blocks; calls in 128 blocks, `caddr` in 18, `rem` in 25,
`div` in 7 (zero tests in 5, overflow tests in 3), divmagic (`mulh`) in 3, f32 instructions in 8, the `zero` loop
in 3, no `floor`/`ceil`/`trunc` sequence.

## 1. Question and supported input domain

Can `rv32.select` be validated exactly on every run, per block, and at what cost? The validator takes one
`typed.blocks` revision, its liveness and range facts, and the `rv32.mach` value at stage `selected` that
`selectMach` made from them. Supported domain: machine code as `select` produces it (virtual registers, labels,
`jexit`, `call` with `uses`/`defs`). Anything outside the fragment below is *inconclusive*, never an error.

## 2. The claim, and why per-block checking proves it

For each function: (a) the entry code (from label `entry` to the first block label) establishes, for every local
live into the entry block, `localReg[i] = argument i` (a parameter) or `0`, and falls through to the source's entry
block; (b) for every block B, starting from the state "local i holds `L_i` in both, memory is `M0` in both, the
constant homes hold the values the entry code gave them", B's statements and B's machine code (its label to the
next block label) have the same trap condition, the same calls in the same order with the same arguments and
memory, the same stores in the same order, the same loads, the same successor under the same condition, and the
same value of every local live out of B (or the same returned values). By induction over executions (each step of
the machine run is inside one block's code, since `select` moves no code across blocks), the machine code and the
evaluator agree on every input: the "trap agrees with any trap" verdict of `agrees` is the relation proved.

**Premises.** Two analyses are relied on and recorded as premises, per use: *liveness* (the entry code zeroes
only the locals live into the entry block; the others are never read before being written), and *ranges*, only
where a comparison needs one (a dropped division test, a power-of-two division by `srai` alone). The range
analysis is not itself checked by this validator; its use is recorded so the evidence states the dependence.

## 3. Terms and normal forms

**One raw vocabulary.** Both sides build raw terms in one operator vocabulary with one concrete meaning: the
evaluator's operators (`add` … `geu`, `eqz`, `f*`), plus the few the target adds (`mulh`, `divm`/`remm` for the
total RISC-V division, `ite` for a merge). Each instruction is read through a definitional table (`slt` is `lt`,
`addi` is `add` with a constant, `lui c` is the constant `c << 12`, `fadd.s` with RNE is `fadd`, `fsgnjn.s x, x`
is `fneg`, `fmv.x.w` is the identity, …). A source `div(a, b)` is `divm(a, b)` plus two trap guards. Memory is a
base symbol (`M0`, or the memory after call k) and the ordered list of stores on it; a load is an atom over that
memory and its address. A call is an event; its results and the memory after it are fresh symbols, shared by both
sides once the two calls are matched.

**Normal form.** Normalization maps a raw term to a canonical, hash-consed term:

- `add`, `sub`, `mul`, `shl` by a constant: a polynomial over Z/2^32 in *atoms* (every other normalized term).
  This is `decide.ts`'s procedure generalized to any term through a `Signature` (`src/stdlib/term/poly.ts`,
  domain-independent; `decide.ts`'s `polynomial` becomes one client of it).
- *0/1 atoms* (comparisons, `eqz`, f32 comparisons) are idempotent: `x·x = x`. The polynomials then contain the
  Boolean ring (`and` = product, `not x` = `1 − x`, `or` = `x + y − xy`), so path and trap conditions normalize in
  the same ring as values. Rules that move between forms: `xor(b, 1) = 1 − b` and `and(b, 1) = b` for a 0/1 `b`;
  `eq(x, y) = eqz(x − y)` with the difference's sign canonical; `eqz(xor(x, y)) = eqz(x − y)`; `ltu(x, 1) = eqz(x)`;
  `lt(c, x) = 1 − lt(x, c + 1)` for a constant `c ≠ MAX` (and the unsigned form); `gt`, `le`, `ge`, `ne`, `geu` by
  `lt`, `ltu`, `eqz`; `eqz(b) = 1 − b` for a 0/1 polynomial `b`.
- Shift amounts by a register: the amount's polynomial with coefficients taken modulo 32 (round 5's shift
  congruence: 32 divides 2^32, so the congruence survives wrapping).
- Bitwise `and`/`or`/`xor`, `sra`/`srl` by a constant, `mulh`, `divm`, `remm`, loads, f32 operators: atoms with
  normalized children (commutative ones sorted).
- **Division by a constant.** `divm(x, c)` for `c < 0`, `c ∉ {−1, MIN}` is `−divm(x, −c)`. The power-of-two
  sequence `sra(x + srl(sra(x, 31), 32 − k), k)` is `divm(x, 2^k)`. The divmagic sequence
  `sra(mulh(x, m) [+ x], s) + srl(x, 31)` is `divm(x, d)` when d is found with `0 < e` and `e·2^31 ≤ 2^(32+s)` for
  `e = m·d − 2^(32+s)` (m read unsigned): proof per site (section 5).
- **Under a premise:** `divm(x, 2^k)` is `sra(x, k)` when ranges give `x ≥ 0`; a trap guard whose condition the
  ranges exclude is dropped.

**Why this and not the simplest alternative.** The simplest alternative is structural comparison after a fixed
rewrite table. It cannot relate `mul(x, 4)` to `shl(x, 2)` or a fused `bge` to `not lt`, so most blocks would be
inconclusive. An SMT solver over bit-vectors would decide more, but the repository has none and it would be a
second trusted component far larger than the selector. Polynomials plus the Boolean ring are standard, small
and cover what the probe found.

## 4. The symbolic evaluators and the comparison

**Source:** the block's statements in order, as `evaluate` does (values evaluated on demand, left to right), into
locals, memory, the events (calls, stores, loads) and the trap condition (an `or` of guards: `div`, `rem`,
`caddr`, `trap`). Each term built for a value records the value id and statement, for locating and for looking up
range facts (`RangeView.of(stmt, value)`).

**Machine:** the block's instructions forward from its label, with a path condition. A branch to a local label
forks; states meeting at a label merge (registers that differ become `ite`); a path that reaches `ebreak` adds its
path condition to the trap condition; a branch to a block label, `j`, the next block's label, or `jexit` ends a
path with its exit and condition. A backward branch, an effect on a path condition that is not "no trap so far",
an unknown instruction, or a register read before it is defined are *inconclusive*. Accesses to the outgoing
stack area (`sp`-relative below the array area) and to the caller's area (`caller`) are the calling convention,
not program memory: a call reads its stack arguments there and writes its stack results there.

**Comparison per block, in order of the machine's events:** each call (callee, arguments, memory, the trap
condition since the last call); then at the end the trap condition, the stores, the set of loads, every exit
target's condition (`(1 − trap) · source condition`, so an inverted branch with swapped targets is equal), and on
every exit path the live-out locals (or the returned values). Equal normal forms decide. When some normal form
differs, the validator looks for a **counterexample valuation**: up to 256 valuations of the entry symbols (edge
values 0, ±1, MIN, MAX with probability 1/2, otherwise uniform), evaluating the two *raw* terms with their own
operator meanings; memories and call results are pseudo-random functions of their arguments. A valuation that
satisfies every range fact of the block and gives different values rejects the selection; none found is
inconclusive. 256: a difference that shows only when one symbol is 0 is hit with probability 1/16 per valuation,
so 256 valuations miss it with probability (15/16)^256 ≈ 7·10^-8.

**Locating.** Values are compared in the machine's code order: the first value (by its first instruction) whose
register term differs from the source term of the value it covers is blamed, at the last instruction of its tile
(the one that writes the result); an exit condition at the branch; a store, a call, a guard at its instruction.
The instruction's `covers` gives the source value and statement.

## 5. The divmagic lemma

For `n ≥ 0`, `n = qd + r`: `m·n / 2^p = q + r/d + e·n/(d·2^p)`; with `0 ≤ e` and `e·n < 2^p` the floor is `q`
(`r ≤ d − 1`). For `n = −k < 0` the code adds 1 (`srl(n, 31)`) to `floor(−m·k / 2^p) = −ceil(m·k/2^p)`; this is
`−floor(k/d)` iff `0 < r/d + e·k/(d·2^p) ≤ 1`, which holds when `e > 0` and `e·k ≤ 2^p` for all `k ≤ 2^31`. So
`0 < e ∧ e·2^31 ≤ 2^p` suffices (`p = 32 + s`; `mulh(n, m) + n` is the high word with `m` unsigned when the
encoded `m` is negative). Checked with BigInt per site; the selector's `divisionMagic` is not read.

## 6. Where it plugs in

`backendSteps(check, fns, { selection: 'symbolic' })`, and the same option on `lowerImageStepped` and
`lowerImageValidated` (`selection?: 'sampled' | 'symbolic'`, default `'sampled'`: today's obligations and
evidence unchanged). Under `'symbolic'`, `rv32.select`'s ensures is `rv32.select-symbolic`: the validator on every
block; the sampled comparison (`casesFrom`, `evaluate`, `runMach`, `agrees`, as `firstDisagreement`) only for the
functions with an inconclusive block. Evidence: `method: 'exact'` when every block is decided, otherwise
`'sampled'`, with the counts decided and inconclusive, the reason for each inconclusive block, and the premises
used. In `lowerImageValidated` it is one more ensures, before the equation check.

**Facts.** An `ensures` check is not given the application's facts; `prepare` is. The check reads the facts
`prepare` received through a `WeakMap` keyed by the candidate value. This is a framework gap (an obligation
cannot declare needs) that I work around in the domain and report.

## 7. Plants

Round 5's `select-wrong-opcode` (`sub` as `add`) and `select-wrong-branch` (`blt`/`bge` inverted), plus: a wrong
`addi` immediate, a wrong shift amount, an `lw` offset off by four, a dropped division-by-zero test without a
range fact, a dropped store. Each must be rejected with a counterexample and located to the planted instruction.

## 8. Left out

- `floor`/`ceil`/`trunc` sequences (none in the corpus): inconclusive.
- The `zero` loop over more than 64 bytes (3 blocks): a backward branch, inconclusive.
- Store-to-load forwarding and aliasing in memory: the selector does neither; a reordering would be inconclusive.
- A check of the range analysis itself: recorded as a premise only.

**Later:** an `ensures` that declares needs (framework); a lemma for the rounding sequences (exhaustive over the
2^32 inputs, once); restricting the sampled fallback's cases to the inconclusive blocks' paths.

## 9. Coordinator guidance folded in (received after the note was committed)

1. **Normal forms in `src/stdlib/term/poly.ts`, parameterized by the word width** (`bits`, default 32: `wrapWord`,
   `polyPlus`, `polyTimes`, `polyConstant`, `polynomialOf`'s `bits`), with the shift congruence as `polyModulo`.
   `decide.ts` becomes a thin user: `polynomial` is `polynomialOf` over a signature of rule patterns, and
   `shiftAmountMethod` uses `polyModulo`; its behaviour is unchanged (`tests/typed/eqsat.test.mjs`, which pins
   `evidence-algebra.ts`'s detail texts, must pass).
2. **Premises as a derivation** (`makeDerivation`, `src/framework/ir/derivation.ts`): the check's evidence holds a
   derivation labelled `rv32.select-symbolic`, one step per decided block, `by: { rule: 'symbolic-equal', table:
   'rv32.select' }`, consuming the block, producing the block's label in the machine code, relation `retained`,
   and as `premises` the facts it relied on in the vocabulary the derivation module names
   (`fact:liveness(f)@<rev>: ...`, `fact:ranges(f)@<rev>: <value> in [lo, hi] before <stmt>`). The prefix
   `guard:` is not used: it names a rule table's own guards, and these are analysis facts.
3. **Decided share as a coverage** (`checkCoverage`, policy `source`, over the blocks as source entities and the
   decided blocks as entries): `undefined` when every block is decided, `'source'` otherwise; each block's outcome
   is named `equal`, `different` (with the located instruction) or `inconclusive` (falls back to the sampled check).
