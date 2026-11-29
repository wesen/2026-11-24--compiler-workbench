---
Title: 'Report: IRWB-085-A, lane 4A-prime, the rewrite driver'
Ticket: IRWB-085-A
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: short-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "The lane's deliverable and evidence: the driver, the four ports, the pinned fused-sum behaviour, the acceptance results (baselines: no differences; all suites pass; tsc clean)."
LastUpdated: 2026-11-28T19:15:00-05:00
WhatFor: "Reviewing the lane's outcome and its acceptance evidence."
WhenToUse: "When merging wave 1 of IRWB-083, or when lane 2C picks up the fused-sum semantics."
---

# Report — IRWB-085-A, lane 4A′: a rewrite driver in `stdlib/term`

One cell of IRWB-083 phase 1 (the consolidation round, IRWB-079). The design note is
`design-doc/01-design-note.md`, the diary `reference/01-diary.md`, the probe
`scripts/01-driver-equals-old-loop.mjs` with its `.out.txt`.

## What changed, file by file

| File | Change |
|---|---|
| `src/stdlib/term/rewrite.ts` (new) | `rewriteBottomUp`, the children-first driver over any `Signature` — Stratego's `bottomup(try(s))`, first rule of the table wins, a rewritten node not revisited — with `Rebuild` (the domain's `withArgs`, called only on change) and `RewriteOptions` (`holds`, `build`, `onRewrite`) |
| `tests/stdlib/rewrite.test.mjs` (new) | 7 tests on a toy signature: children first and the node matched with its rewritten children; first rule wins; not revisited (chain, node, self-matching rule); identity and rebuild-on-change; guards through `holds` (all hold by default); a template rhs without `build` refused, named by the rule; function rhs with bindings and matched node, `onRewrite` per rewrite |
| `src/tensor/passes.ts` | `exprSig` exported; `exprRebuild` added and exported; the three loops (`rewriteWith`/split-sum, `inline`'s substitution, `contractExpr`) ported onto `rewriteBottomUp`; the `firstMatch`/`instantiate` imports gone (the remaining `mapExpr` uses are `replaceIndices`, the binder substitution — domain code, not a rewrite loop) |
| `src/tensor/split-k.ts` | the private full copy of the signature replaced by `splitSig` — the shared `exprSig` with one overridden read (a reduce's `op` has no `:fused` suffix), with a comment naming decision 4A-1 and lane 2C; the fourth loop ported onto the driver (`onRewrite` counts the sites, the nested-split detection a `visit` over the input) |
| `tests/tensor/split-k.test.mjs` | one test added: `split-k` after `contract` splits every fused sum and drops the mark on matmul, mlp and attention — today's behaviour, pinned (IRWB-083 probe 02's counts) |
| `src/stdlib/index.ts` | the term block only: export lines for `rewrite.ts` (`rewriteBottomUp`, `Rebuild`, `RewriteOptions`) and for `poly.ts` (all its names — the guide §5.4 leftover), and both modules named in the "What exists now" comment |

## The decision the lane had to make (4A-1, guide finding 7)

`split-k`'s private signature predates the `:fused` mark (IRWB-078-A), so today it *matches* a fused
sum as `reduce:sum`, splits it, and its right-hand side drops the mark; with the shared `exprSig` it
would not match fused sums at all — a silent behaviour change on a path no baseline or test covered.
This lane keeps today's behaviour exactly: `splitSig` is the shared signature with the one read
overridden, the pinned test makes the choice load-bearing, and whether a fused sum should be split
(keeping the mark) or left alone belongs to lane 2C, as the comment on `splitSig` says.

## Evidence

- **The driver's tests**: `node --test tests/stdlib/rewrite.test.mjs` — 7 pass, 0 fail.
- **The four ports**: the loops are gone from `src/tensor/` (`grep firstMatch src/tensor` is empty);
  `tests/tensor/{fma,passes,terms,lowering}.test.mjs` pass unchanged; the baselines (below) cover
  `inline` and `split-sum` output revisions and CUDA sources for every corpus program.
- **The pinned test**: `tests/tensor/split-k.test.mjs` — 9 pass, 0 fail, including split-k after
  contract (fused sums split, marks dropped, counts equal to IRWB-083 probe 02).
- **Probe 01** (`scripts/01-driver-equals-old-loop.mjs`): the driver reproduces the historical
  `mapExpr`-callback loop exactly — outputs and site counts — on **585 term/table pairs** (every
  expression of every Tix corpus program, at r0 and after `['inline', 'split-sum']`, three rule
  tables covering guard+function rhs, template rhs and a `same` repeat), **23 rewrites, 0
  differences**.

## Acceptance (on the last commit)

- **Baselines**: `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check`
  after `npm run build` prints **`no differences`** (it also reports a timing note,
  `inline on attention 0.562 -> 1.031 ms per application` — the driver's per-call overhead; the
  baselines' comparisons are unchanged).
- **Suites** (one file at a time, `*-gpu.test.mjs` excluded): framework 28 files 0 fail (1 todo, the
  coordinator's); stdlib 11 files 0 fail; workbench 6 files 0 fail (1 skipped, pre-existing); labs 3
  files 0 fail; typed 46 files 0 fail; tensor 16 files 0 fail. No existing test was edited anywhere.
- `npm run check` (tsc): clean. `node tools/build-site.mjs`: builds (50 projects, 17 chapters,
  151 source files).
- `npm run format:check`: no new warns (the 6 pre-existing warns are files this lane did not touch).
- The guide's two lane numbers: `exported names in src/framework: 448`; `src/framework` +
  `src/typed` + `src/tensor` = **42,226 lines** (42,244 at `e85d23b`).

## What is left out, and why

- **The fused-sum semantics of `split-k`** (decision 4A-1 options b/c): deliberately not decided
  here; the comment on `splitSig` names lane 2C as the owner.
- **A `visit`/observation hook in the driver**: `split-k`'s nested-split detection became a `visit`
  over the input (a domain call), not a driver option — no second client would use one.
- **Typed as a client of the driver**: Typed's rule visitor runs inside its transaction and
  allocates ids (guide §5.7); not this lane's scope.
- **The `*-gpu.test.mjs` files**: forbidden this round; the coordinator runs them at merge.

## Anything wrong in the brief

Nothing. The brief, the guide's §5 and finding 7/9, and the code agreed at every point; the only
corrections I made along the way were to my own tests (hash format, missing `build`, one count), all
recorded in the diary.
