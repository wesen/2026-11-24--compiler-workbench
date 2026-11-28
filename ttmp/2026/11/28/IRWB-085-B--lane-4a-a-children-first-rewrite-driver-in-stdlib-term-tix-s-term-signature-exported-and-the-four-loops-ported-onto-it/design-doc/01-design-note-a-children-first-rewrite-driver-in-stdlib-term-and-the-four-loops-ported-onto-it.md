---
Title: 'Design note: a children-first rewrite driver in stdlib/term and the four loops ported onto it'
Ticket: IRWB-085-B
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: src/stdlib/term/rewrite.ts
    - Path: src/tensor/passes.ts
    - Path: src/tensor/split-k.ts
    - Path: tests/stdlib/rewrite.test.mjs
ExternalSources: []
Summary: The driver's strategy (bottomup(try(s))), its API and the alternatives refused; the four Tix loops ported one by one; exprSig exported and split-k's matching signature kept as it is, with the reason and the pinned test.
LastUpdated: 2026-11-28T18:26:50.130487866-05:00
WhatFor: "Review the strategy, the API and the two behaviour decisions of lane 4A' before reading the diff."
WhenToUse: "Before reviewing IRWB-085-B's code; when a later lane (2C, 1C) asks why split-k's signature is not the shared one."
---

# Design note: a children-first rewrite driver in stdlib/term and the four loops ported onto it

## Executive Summary

`src/stdlib/term/terms.ts` reads a term through a `Signature` and rewrites one node: `firstMatch` picks the
first rule whose pattern and guards hold, `instantiate` builds a template's replacement. Nothing there says
*where in a term* and *how often* to try the rules, so Tix writes that loop four times, each as a `mapExpr`
callback (`src/tensor/passes.ts` three times, `src/tensor/split-k.ts` once). This lane adds the missing driver,
`src/stdlib/term/rewrite.ts`: one function, `rewriteBottomUp`, that walks a term children first and applies the
first matching rule once at each node, rebuilding a node only when a child changed. The four loops become one
call each. `split-k.ts` also stops copying the Tix term signature: `passes.ts` exports `exprSig` and the
`Rebuild` that goes with it. Because the copy differs from the original in one naming detail whose difference is
observable (`split-k` currently splits a fused sum and drops its mark), `split-k.ts` keeps a two-line matching
signature derived from `exprSig` that preserves today's behaviour, and a new test pins that behaviour.

## Problem Statement

The standard library's term module is a *rewrite rule* engine with no *strategy*: `terms.ts:94-109` matches one
node, and the caller supplies the traversal. The library's own admission rule (two clients, a named algorithm,
`src/stdlib/index.ts:4-5`) is met here by four call sites in one domain, the reading the library already accepted
for liveness. The four loops are:

| Where | Rule table | Right-hand side | Extra work in the loop |
|---|---|---|---|
| `rewriteWith` (`passes.ts:104-111`) | one rule, with a guard | function | — |
| `inline`'s substitution (`passes.ts:176-182`) | one rule per producer, no guard | function | — |
| `contractExpr` (`passes.ts:310-317`) | three rules | template or function | — |
| `split` (`split-k.ts:106-131`) | one rule, with a guard | function | counts rewritten sites; inspects the nodes that did *not* match |

Each is `mapExpr` (`src/tensor/model.ts:53-57`) — children first, then the callback once at the node — closing
over a `RuleIndex`, a `Bindings` cast and, in two cases, a signature. The fourth copy of the *loop* comes with a
fourth copy of the *signature*: `exprSig` (`passes.ts:37-60`) is not exported, so `split-k.ts:38-61` repeats it.

The repeats are not a style problem only: the two signatures are not the same. `passes.ts:43` names a fused sum
`reduce:sum:fused` (IRWB-078-A, so that `split-sum`'s rule over `reduce:sum` leaves a `contract` mark alone);
`split-k.ts:45` names it `reduce:sum`. Today, therefore, `split-k` after `contract` splits a fused sum and its
right-hand side builds a fresh unfused reduction, silently dropping the mark. IRWB-083's probe 02 measured it:
matmul 1 → 0 fused sums, mlp 2 → 0, attention 2 → 0. No baseline and no test applies `split-k` after `contract`,
so the behaviour is unpinned, and moving to the shared signature would change it silently.

## Proposed Solution

### The driver

```ts
// src/stdlib/term/rewrite.ts
export interface Rebuild<T> {
  /** `t` with its children replaced, in `sig.args(t)` order: the domain's constructor. */
  withArgs(t: T, args: readonly T[]): T;
}

export interface RewriteOptions<T, G, C> {
  /** Whether a rule's guard holds at a node; absent: every guard holds. */
  readonly holds?: (g: G, b: Bindings<T>, t: T) => boolean;
  /** Needed when a rule's right-hand side is a template; a function right-hand side needs nothing. */
  readonly build?: Build<T, C, T>;
  /** After a rewrite: its match, the term it replaced and the term built in its place. */
  readonly onRewrite?: (m: RuleMatch<T, G, C>, from: T, to: T) => void;
  /** Every visited node at which no rule matched, children first. */
  readonly onVisit?: (t: T) => void;
}

/** bottomup(try(rules)): children first, the first matching rule once at each node, its output not revisited. */
export function rewriteBottomUp<T, G, C = number>(
  sig: Signature<T>, rebuild: Rebuild<T>, index: RuleIndex<G, C, T>, t: T, options?: RewriteOptions<T, G, C>,
): T;
```

The strategy is Stratego's `bottomup(try(s))` (Visser, Benaissa, Tolmach, ICFP 1998) with `s` = "the first rule
of the table that matches here". Stated as its behaviour, which the tests pin:

1. A node's children are rewritten before the node is tried.
2. At each node at most one rule is applied: the first in table order whose pattern matches and whose guards hold.
3. A term a rule builds is not visited: no rule is tried on it or inside it in the same walk.

Rule 3 is why this is not `innermost`, which rewrites until no rule applies anywhere. `split-sum`'s output
contains a new `reduce:sum`, so under `innermost` only its guard (the extent must be `dim`) would stop it splitting
again.

**Supported input domain.** `t` is a finite term: `sig.args` reaches leaves in finitely many steps. Rules are
`TermRule`s over `T` whose right-hand sides return a `T`; guards interface terminate. Nothing here bounds the
depth of the recursion, so a term deeper than the engine's stack is outside the domain; `mapExpr` had the same
limit and no caller produces one.

### The rebuild question: build only on change

When no child of a node changed, the driver matches and returns the node itself, not a copy. `mapExpr` always
copied. For every current caller the two are indistinguishable: artifacts are hashed by content, so the revision
after a pass is the same either way (`tests/tensor/terms.test.mjs` records those revisions, and the coordinator's
baselines record them again). Building only on change keeps term identity where it is cheap to keep, and it makes
`split-k`'s "no site in this statement → the statement object is unchanged" test (`split-k.ts:126`) true at the
node level too.

### The four ports

| Copy | After |
|---|---|
| `rewriteWith` | `rewriteBottomUp(exprSig, exprRebuild, index, expr, { holds: splitGuardHolds })` |
| `inline`'s substitution | `rewriteBottomUp(exprSig, exprRebuild, index, s.expr)` |
| `contractExpr` | `rewriteBottomUp(exprSig, exprRebuild, contractIndex, expr, { build: exprBuild })` |
| `split` | `rewriteBottomUp(splitSig, exprRebuild, index, s.expr, { holds, onRewrite: () => sites++, onVisit })` |

Two simplifications fall out. The `rhs as (b, matched) => T` casts disappear because the driver handles either
right-hand side. And the guard functions stay in the domain: the driver never interprets a `G`.

### The signatures: one shared, one that keeps today's behaviour

`passes.ts` exports

```ts
export const exprSig: Signature<Expr>;        // a fused sum is `reduce:sum:fused`
export const exprRebuild: Rebuild<Expr>;      // an `op` takes its arguments, a `reduce` its body, else a leaf
```

and `split-k.ts` keeps a matching signature derived from it, with the choice named in place:

```ts
// split-k's matching signature (IRWB-083 guide finding 7, decision 4A-1(a)): today it matches a fused sum as
// `reduce:sum` and its right-hand side builds a fresh reduction, dropping the `contract` mark. Adopting `exprSig`
// — leaving fused sums alone — is a semantic choice for the T10/T11 follow-up (lane 2C); this test pins today:
// tests/tensor/split-k.test.mjs, "split-k after contract splits the fused sum and drops the mark".
const splitSig: Signature<Expr> = { ...exprSig, op: e => (e.kind === 'reduce' ? `reduce:${e.op}` : exprSig.op(e)) };
```

### The barrel

`src/stdlib/index.ts`, term block only: add `poly.ts` (which J1 left unexported, IRWB-083 finding 9) and
`rewrite.ts`. The new test imports `dist/stdlib/term/rewrite.js` directly, not the barrel, so the four library
lanes' barrel lines stay independent.

## Design Decisions

**D1 — the driver takes `Signature` and a separate `Rebuild`, not a combined interface or a richer "term algebra".**
`terms.ts:9-11` states why building is a callback and not a signature method: Typed builds through its
transaction, Tix through object literals. A combined interface would either force a method on the signature (the
refused design) or be a two-field object equal to the two arguments.

**D2 — `bottomup(try(s))`, not `innermost` and not `topdown`.** The four loops are all bottomup, so porting them
keeps every output identical; `innermost` re-runs split-sum on its own output; `topdown` would apply a rule at a
node and then rewrite its children, which changes `contract`'s first-match order on `a*b + c*d` (the outer `+`
would be tried before its products).

**D3 — build only on change (decision 4A-2 of the guide).** Content hashing makes it unobservable; it is the
smaller action on unchanged subtrees.

**D4 — a template right-hand side with no `build` is refused at the moment it is reached**, with a message naming
the rule: `rewrite: rule '<name>' has a template right-hand side and no build`. The library cannot instantiate a
`Template<C>` without the domain's `Build`, and a driver that silently returned the node would hide a wrong rule
table.

**D5 — the extra work a caller does rides on two callbacks, `onRewrite` and `onVisit`, not on a result record.**
`split-k` needs a count and an inspection of the nodes that did not match. A returned record
(`{ term, rewrites, visited }`) makes every caller name fields it ignores and allocates per call; the callbacks are
optional and cost nothing when absent.

**D6 — `split-k` keeps today's behaviour (guide decision 4A-1(a)).** The lane's job is to move a loop, not to
change what `split-k` means. The behaviour is pinned by a test so that lane 2C can change it deliberately. The
alternatives — (b) leave fused sums alone, (c) split and keep the mark on the inner sum — are semantic decisions
about how a split fused sum lowers, and both change `optimizeTix` output for a pass order nobody runs today.

**D7 — the matching signature is derived from `exprSig` by overriding `op`, not by parameterizing `exprSig`.** A
`fused: boolean` option on the shared signature would put one lane's temporary behaviour inside the export every
other caller reads.

**D8 — `exprSig` and `exprRebuild` live in `passes.ts` (guide decision 4A-3).** `split-k.ts:30` already imports
`tixMeaning` from there, so this adds no import edge.

## Alternatives Considered

- **A strategy combinator library** (`bottomup(try(all(...)))`, as in Stratego). It is the general form, and no
  client needs it: one strategy, one rule index per call, no composition. Refused until a second strategy is
  wanted; `rewriteBottomUp` is a one-line change to a combinator then.
- **A driver over a `TermRule[]` that indexes internally.** `indexRules` already produces the `RuleIndex`
  `firstMatch` takes, and three of the four call sites build their index once outside the loop because it is
  reused across statements. Taking an index keeps that.
- **An iterative walk with an explicit stack.** `mapExpr` recurses and the four callers' terms are small; an
  explicit stack buys depth no caller needs.
- **Making `exprSig`'s `op` total over both namings and having `split-k` match with a predicate.** `firstMatch`
  indexes by `sig.op(t)`, so a second naming has to be a second signature; the derived one is two lines.
- **Giving the driver the nested-split check as a `Rebuild` hook.** It reads nodes that did *not* match, which a
  constructor never sees.
- **Leaving the loops in place and exporting only `exprSig`.** That fixes the duplicate signature and leaves the
  four copies of the traversal, which is the larger duplication.

## Implementation Plan

1. Design note (this document), committed first.
2. `src/stdlib/term/rewrite.ts` and `tests/stdlib/rewrite.test.mjs`; `npm run build`; the new test passes.
3. `passes.ts`: export `exprSig` and `exprRebuild`; port `rewriteWith`, `inline`'s substitution and `contractExpr`.
   `tests/tensor/terms.test.mjs` (recorded revisions) and `tests/tensor/fma.test.mjs` still pass.
4. `split-k.ts`: drop the private signature copy, derive `splitSig`, port `split`. `tests/tensor/split-k.test.mjs`
   still passes.
5. `tests/tensor/split-k.test.mjs`: add the pinned test — `contract`, then `split-k`, on matmul, mlp and
   attention: every fused sum becomes two split sums and no fused mark survives.
6. Barrel: `poly.ts` and `rewrite.ts` in the term block of `src/stdlib/index.ts`.
7. Acceptance: `npm run build`, the coordinator's baselines check, the five suites (not the GPU ones), `npm run
   check`, `node tools/build-site.mjs`, `npm run format:check` on the touched files.

## Open Questions

- Whether `contract` → `split-k` should split a fused sum at all is 2C's (D6). This lane records the choice, not
  an answer.
- The `onVisit` hook is the only part of the driver no second client uses; if 2C decides fused sums stay unsplit,
  `split-k` may keep it for the "already split" error, so it is not dead.

## References

- IRWB-083 intern guide, sections 2.1, 5 and 9 (finding 7); its `scripts/02-split-k-after-contract.mjs`.
- IRWB-079 design doc, sections 6.1, 6.2, 7.1.
- `src/stdlib/term/terms.ts`, `src/stdlib/term/types.ts`, `src/tensor/passes.ts`, `src/tensor/split-k.ts`.
- E. Visser, Z. Benaissa, A. Tolmach. *Building Program Optimizers with Rewriting Strategies*. ICFP 1998.
