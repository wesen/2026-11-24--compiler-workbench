# Diary — IRWB-085-A

## Step 1 — the task, read the guide, create the ticket

**Prompt Context** (the task, quoted once):

> Your ticket is IRWB-085-A. This is a **library move with two cells**, in one session of up to two hours. […] Your task: lane 4A′, a rewrite driver in `stdlib/term` (guide section 5): `src/stdlib/term` matches rules but has no driver to "rewrite every matching site, children first". So `src/tensor/passes.ts` holds three copies of that loop, and `src/tensor/split-k.ts` holds a fourth, plus its own copy of the Tix term signature `exprSig`. 1. **The driver:** add `src/stdlib/term/rewrite.ts`, a children-first driver over any `Signature`, with its tests in `tests/stdlib/rewrite.test.mjs`. Port the four loops onto it. 2. **The signature:** export the Tix term signature from `passes.ts`, so `split-k.ts` stops copying it. **Keep today's behaviour exactly** (guide finding 7) […] Keep a separate matching signature for `split-k`, with a comment that names the choice, which belongs to a later lane (2C). 3. **The barrel:** export `poly.ts` and `rewrite.ts` from the term block of `src/stdlib/index.ts`.

**What I did:** created the ticket with docmgr under `ttmp/2026/11/28/`; read the intern guide's
sections 1–3 and 5 (my lane), section 9's findings 1, 8, 9, and the round design's file table by
way of the guide; read `src/stdlib/term/terms.ts`, `types.ts`, `poly.ts`, `src/tensor/passes.ts`,
`split-k.ts`, `model.ts`, `src/stdlib/index.ts`, the existing tests (`term.test.mjs`,
`layering.test.mjs`, `fma.test.mjs`, `split-k.test.mjs`, `passes.test.mjs`) and IRWB-083's probe
`02-split-k-after-contract.mjs` with its output.

**Why:** the brief names the guide as the authority for lane scope; the four loops and the
signature difference are exactly where the guide says (verified by line, below), and the probe's
output is the behaviour I must pin.

**What worked:** the guide's line references were accurate: `rewriteWith` at
`src/tensor/passes.ts:104-111`, `inline`'s `mapExpr` at `:176-182` (inside `inline`, at `:138-160`),
`contractExpr` at `:310-317`, `split`'s loop at `src/tensor/split-k.ts:106-131`, and the private
`exprSig` copy at `:38-61` with the `:fused` difference at `:45` versus `passes.ts:43`.

**What didn't work:** nothing yet.

**What I learned:** all four loops are the same strategy — `mapExpr` is children-first and applies
the callback once per node without revisiting the output, so every copy is Stratego's
`bottomup(try(s))`, `s` = "first rule of the table that matches here". The `split` copy is the only
one that observes the walk (site count, nested-split detection), which is why the driver needs
`onRewrite`.

**What was tricky:** the fused-sum subtlety (finding 7): `split-k`'s copy names a fused sum
`reduce:sum`, so today it *matches and splits it*, and its right-hand side drops the `fused` mark;
with the shared signature it would not match at all. No baseline or test covers `split-k` after
`contract`, so keeping today's behaviour needs a derived matching signature in `split-k.ts` plus a
pinning test.

**What warrants a second pair of eyes:** whether `split-k`'s nested-split detection, moved from the
`mapExpr` callback to a `visit` over the input, is exactly equivalent (my argument: the predicate
reads only each node's own data — kind, op, axes — which the rewrite never touches, and a matched
node is a one-axis `dim` reduce the predicate excludes; see the design note §3, fourth bullet).

**Code review instructions:** read `design-doc/01-design-note.md`, then this diary top to bottom;
the diary names every decision and every failure.

## Step 2 — the design note

**What I did:** wrote `design-doc/01-design-note.md` (the problem, the driver's contract, the
fused-sum decision 4A-1 with the derived matching signature, the four ports, the pinned test, the
barrel, the alternatives, the acceptance) and committed it before changing any code.

**Why:** the brief orders a short design note before code, committed first.

**What worked:** the guide's §5.3 sketch is directly implementable; I only had to fix the
`RewriteOptions` parameter order (the guide wrote `RewriteOptions<T, G, C>` with `holds` over `G`
and `Bindings<T>` — consistent) and add the error text for a template rhs without `build`.

**What didn't work:** nothing yet.

**What I learned:** decision 4A-2 (rebuild only on change) is observable in the ports themselves:
`split` returns the statement unchanged when `sites === 0`, which the identity-preserving driver
makes trivially correct.

**What was tricky:** writing the driver's contract so that "not innermost" is stated as behaviour
(a rewritten node is not revisited), not just a doc phrase, because the tests must pin it.

**What warrants a second pair of eyes:** the barrel block: I add export lines for `rewrite.ts` and
`poly.ts` in the term block only, per the brief's shared-file rule.

**Code review instructions:** as step 1.
