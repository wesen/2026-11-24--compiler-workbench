---
Title: 'Design note: lane 4A-prime, a rewrite driver in stdlib/term (IRWB-085-A)'
Ticket: IRWB-085-A
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: design-doc
Intent: short-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "The driver (rewriteBottomUp, bottomup(try(s))), the fused-sum decision 4A-1, the four Tix loops' ports, the pinned test and the barrel; written before the code and committed first."
LastUpdated: 2026-11-28T19:00:00-05:00
WhatFor: "Reviewing the lane before reading its diff."
WhenToUse: "When reviewing IRWB-085-A, or when lane 2C revisits the fused-sum semantics."
---

# Design note — lane 4A′: a rewrite driver in `stdlib/term`

Ticket IRWB-085-A, one cell of IRWB-083 phase 1. Written before any code changed; the brief's
acceptance is the contract.

## The problem

`src/stdlib/term/terms.ts` rewrites one node (match through a `Signature`, `firstMatch` in table
order, `instantiate` through a `Build`), but has no driver that rewrites *every matching site* of a
term. Tix therefore holds four copies of that loop, each written as a `mapExpr` callback:

| Copy | Where | Rules | Right-hand side |
|---|---|---|---|
| `rewriteWith` (split-sum) | `src/tensor/passes.ts:104-111` | one, with a guard | a function |
| `inline`'s substitution | `:176-182` (the `mapExpr` call in `inline`) | one per producer, no guard | a function |
| `contractExpr` | `:310-317` | three | a template or a function |
| `split` (split-k, split-max) | `src/tensor/split-k.ts:106-131` | one, with a guard; counts sites, detects nested splits | a function |

`mapExpr` (`src/tensor/model.ts:53-57`) is children-first (an operation's arguments, a reduction's
body), then applies the callback once to the node; a rewrite's output is not revisited. All four
copies are therefore the same strategy — Stratego's `bottomup(try(s))` with `s` = "the first rule of
the table that matches here" (Visser, Benaissa, Tolmach, ICFP 1998) — written out four times.

A fourth consequence of the missing driver: `split-k.ts` needs the Tix term signature, which
`passes.ts` does not export, so it holds a private copy — one that predates IRWB-078-A's `:fused`
mark and differs from `passes.ts`'s `exprSig` exactly there.

## The design

### 1. The driver: `src/stdlib/term/rewrite.ts`

```ts
export interface Rebuild<T> {
  /** `t` with its children replaced, in `sig.args` order; the domain's constructor. */
  withArgs(t: T, args: readonly T[]): T;
}
export interface RewriteOptions<T, G, C> {
  readonly holds?: (g: G, b: Bindings<T>, t: T) => boolean; // default: every guard holds
  readonly build?: Build<T, C, T>;                           // needed when a rule's rhs is a template
  readonly onRewrite?: (m: RuleMatch<T, G, C>, from: T, to: T) => void; // split-k counts its sites
}
/** Children first, then the first matching rule once at the node; a rewritten node is not revisited. */
export function rewriteBottomUp<T, G, C>(
  sig: Signature<T>, rebuild: Rebuild<T>, index: RuleIndex<G, C, T>, t: T, options?: RewriteOptions<T, G, C>,
): T;
```

- **Children first**: each child in `sig.args` order is rewritten recursively; only then is the
  node's rule table consulted, against the node *with its rewritten children* — the order
  `mapExpr` gives and the four loops rely on (a bound subterm, e.g. a split's body, is already
  rewritten when the right-hand side reads it).
- **Rebuild only on change** (decision 4A-2): `withArgs` is called only when some child changed;
  an untouched term keeps its identity. Artifacts are hashed by content, so outputs are equal
  either way; this keeps `onRewrite`-free runs cheap and makes "no rule applied" observable as
  `result === input`.
- **First rule wins**: matching goes through the library's `firstMatch`, table order preserved.
- **Not `innermost`**: a rewritten node is returned as the right-hand side built it, never
  revisited — the guide's required distinction (§5.2): a rule whose output matches its own
  pattern loops under `innermost` and terminates here.
- **Template right-hand sides**: dispatched through `instantiate` with `options.build`; a
  template rhs without `build` is an ordinary error thrown at the rewrite that needs it
  (detected in `rewriteBottomUp`, message naming the rule).
- **`withArgs` is an argument, not a `Signature` method**, because the module's own contract says
  building is a callback (`terms.ts:9-11`). Tix's is two lines: an `op` takes new `args`, a
  `reduce` its body as `args[0]`, anything else is a leaf.

### 2. The signature and the fused sums (decision 4A-1)

`passes.ts` exports `exprSig` (the one with `reduce:sum:fused`) and Tix's `Rebuild`
(`exprRebuild`). `split-k.ts` stops holding a full copy but keeps a **separate matching
signature**, derived from the shared one:

```ts
const splitSig: Signature<Expr> = { ...exprSig, op: e => (e.kind === 'reduce' ? `reduce:${e.op}` : exprSig.op(e)) };
```

Why: today `split-k` matches a fused sum (its private signature predates the mark) and splits it,
and its right-hand side builds a fresh `reduce` without `fused`, so the mark is silently dropped
(IRWB-083 probe 02: after `contract`, `split-k` splits every fused sum; matmul 1 → 0, mlp 2 → 0,
attention 2 → 0). With the shared `exprSig` it would not match them at all — a behaviour change
no baseline or test covers, which a refactor lane must not make silently. So this lane pins
today's behaviour exactly (option (a) of decision 4A-1) with a test, and the comment on
`splitSig` names the choice and its owner: the semantic decision — split and keep the mark, or
leave fused sums alone — belongs to lane 2C.

The derived signature shares `args`, `constant` and `attr` with the exported one, so the two
signatures can never drift apart except in the one named place.

### 3. The four ports

- `rewriteWith` (split-sum, `passes.ts`): the rule index plus `rewriteBottomUp(exprSig, exprRebuild,
  index, expr, { holds: splitGuardHolds })`.
- `inline`'s substitution: same, default guard (its rule has none).
- `contractExpr`: same, with `build: exprBuild` (its table mixes template and function
  right-hand sides; the driver dispatches).
- `split` (`split-k.ts`): the site count becomes an `onRewrite` counter; the nested-split
  detection, which reads nodes that did *not* match (a reduce of the same op with a non-`dim`
  extent), becomes a `visit` over the input expression — equivalent because the predicate reads
  only each node's own data (kind, op, axes), which the walk never rewrites, and a matched node
  is a one-axis `dim` reduce that the nested predicate excludes anyway.

### 4. The pinned test

`split-k` after `contract`: on `matmul` (one fused sum), `split-k` splits it and drops the mark —
the counts of IRWB-083 probe 02, as assertions. This is the test that makes the `splitSig`
choice load-bearing: with the shared signature the test would fail (nothing split).

### 5. The barrel

The term block of `src/stdlib/index.ts` gains exports for `rewrite.ts` (`rewriteBottomUp`,
`Rebuild`, `RewriteOptions`) and — the guide's §5.4 leftover — for `poly.ts` (all its names), and
the "What exists now" comment names both modules. New tests import
`dist/stdlib/term/rewrite.js` directly, not the barrel; the coordinator resolves the barrel at
merge.

## Alternatives considered

- **Rebuild always** (as `mapExpr` does) instead of only on change: identical outputs by content
  hash, so the cheaper one wins; "unchanged" is also observable, which the split ports use
  (`sites ? { ...s, expr } : s`).
- **`exprSig` in a new `tensor/terms.ts`** instead of exporting from `passes.ts` (decision 4A-3):
  rejected — `split-k.ts` already imports `tixMeaning` from `passes.ts`, and the round's rule is
  to add, not to create a third home for the signature.
- **Adopting the shared signature in `split-k`** (decision 4A-1 option b): a silent behaviour
  change on an uncovered path; this is a refactor lane, so it keeps today's behaviour and pins
  it, leaving the semantic choice to 2C.
- **A generic `map` in `stdlib/term`** instead of a rewrite driver: the four loops are not
  structure-preserving maps (a right-hand side may rebuild a whole different shape); the
  strategy is the reusable thing.

## Acceptance

The brief's, verbatim: driver tests in `tests/stdlib/rewrite.test.mjs`; the four ports; the
pinned `split-k`-after-`contract` test; the baselines check prints `no differences` after
`npm run build`; the suites (typed, framework, workbench, stdlib, tensor minus `*-gpu`) pass;
`npm run check` clean; `tools/build-site.mjs` builds (stdlib changed). Scope:
`src/stdlib/term/rewrite.ts` (new), `src/stdlib/index.ts` (term block only),
`src/tensor/passes.ts`, `src/tensor/split-k.ts`, and new tests. Nothing else.
