---
Title: Diary
Ticket: IRWB-085-B
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: src/stdlib/term/rewrite.ts
    - Path: src/tensor/passes.ts
    - Path: src/tensor/split-k.ts
    - Path: tests/stdlib/rewrite.test.mjs
    - Path: tests/tensor/split-k.test.mjs
ExternalSources: []
Summary: Chronological implementation diary of IRWB-085-B (lane 4A′), one step per significant action.
WhatFor: "Reconstruct the lane's decisions, failures and measurements in order."
WhenToUse: "When reviewing IRWB-085-B, or when a later lane needs the reason behind one of its changes."
LastUpdated: 2026-11-28T18:26:51.261207454-05:00
---

# Diary

## Goal

The record of lane 4A′ (IRWB-085-B): a children-first rewrite driver in `src/stdlib/term`, Tix's term signature
exported from `src/tensor/passes.ts`, the four Tix rewrite loops ported onto the driver, and today's `split-k`
behaviour on fused sums pinned by a test — without changing any baseline.

## Step 1 — The brief, the guide and the starting state

**Prompt Context (the task, quoted once).**

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). … Your ticket is
> IRWB-085-B. This is a **library move with two cells**, in one session of up to two hours. Create your ticket with
> docmgr under `ttmp/2026/11/28/`. **Read the intern guide first:** `ttmp/2026/11/28/IRWB-083--*/design-doc/01-intern-guide-*.md` …
> ## Your task: lane 4A′, a rewrite driver in `stdlib/term` (guide section 5)
> `src/stdlib/term` matches rules but has no driver to "rewrite every matching site, children first". So
> `src/tensor/passes.ts` holds three copies of that loop, and `src/tensor/split-k.ts` holds a fourth, plus its own
> copy of the Tix term signature `exprSig`.
> 1. **The driver:** add `src/stdlib/term/rewrite.ts`, a children-first driver over any `Signature`, with its tests
>    in `tests/stdlib/rewrite.test.mjs`. Port the four loops onto it.
> 2. **The signature:** export the Tix term signature from `passes.ts`, so `split-k.ts` stops copying it. **Keep
>    today's behaviour exactly** (guide finding 7): `split-k`'s private signature lacks the `:fused` suffix, so
>    today it splits fused sums and drops their mark; with the shared signature it would not match them at all. No
>    baseline or test covers `split-k` after `contract`, so add a test that pins today's behaviour. Keep a separate
>    matching signature for `split-k`, with a comment that names the choice, which belongs to a later lane (2C).
> 3. **The barrel:** export `poly.ts` and `rewrite.ts` from the term block of `src/stdlib/index.ts`.
> **Acceptance (all of these, checked on your last commit)** — the driver's tests; the four ports; the pinned test
> of `split-k` after `contract`; CUDA source and `optimizeTix` revisions unchanged (the baselines); the baselines
> check prints `no differences`; `tests/typed/*`, `tests/framework/*`, `tests/workbench/*`, `tests/stdlib/*` and
> `tests/tensor/*` (except `*-gpu.test.mjs`) pass; `npm run check` is clean; `node tools/build-site.mjs` builds.
> Scope: `src/stdlib/term/rewrite.ts` (new), `src/stdlib/index.ts` (term block only), `src/tensor/passes.ts`,
> `src/tensor/split-k.ts`, and new tests. Nothing else. … **Never kill processes by name or pattern** … **Never use
> `git stash`** … This round does not use the GPU.

**What I did.**

- Read the intern guide (652 lines) end to end, then the code it points at: `src/stdlib/term/terms.ts`,
  `src/stdlib/term/types.ts`, `src/tensor/passes.ts` (the three loops at `:104-111`, `:176-182`, `:310-317`),
  `src/tensor/split-k.ts` (the fourth loop and the copied signature), `src/tensor/model.ts` (`mapExpr`),
  `src/stdlib/index.ts`, and the existing tests `tests/stdlib/term.test.mjs`, `tests/stdlib/layering.test.mjs`,
  `tests/tensor/terms.test.mjs`, `tests/tensor/split-k.test.mjs`, `tests/tensor/fma.test.mjs`.
- Created the ticket with docmgr: `docmgr ticket create --ticket IRWB-085-B --title "Lane 4A': a children-first
  rewrite driver in stdlib/term, Tix's term signature exported, and the four loops ported onto it" --topics
  compiler,ir,verification,typescript`. (`--intent` is not a flag of `ticket create`; it errored, so the intent is
  the document type's own.)
- Measured the starting state, per guide section 3.2: `npm run build` clean (7.2 s); the coordinator's baselines
  check prints `no differences from …/various/baselines/main.json` (79.9 s); `exported names in src/framework: 448`
  (the diagnostic of `tests/framework/c0-laws.test.mjs`); `find src/framework src/typed src/tensor -name '*.ts' |
  xargs cat | wc -l` = 42244.

**Why.** The guide's line references are against `e85d23b` and my worktree is at `8bf72fc`; reading each file
before trusting a line number is cheap. The starting baselines and the two surface numbers are what the lane's
report has to compare against, so they are measured before any edit.

**What worked.** Everything above; nothing in the guide contradicted the code. `tests/tensor/terms.test.mjs` records
the revision after `inline` and after `split-sum` for all six corpus programs, which is a sharper guard on the two
`passes.ts` ports than the baselines alone (they also cover the `speed` pipeline).

**What didn't work.** `node -e "import('./dist/framework/index.js')"` fails — there is no `dist/framework/index.js`;
the framework's surface number comes from the source-level export scan in `tests/framework/c0-laws.test.mjs`, not
from importing a barrel. `docmgr ticket create --intent long-term` is not a flag.

**What I learned.** `mapExpr` always rebuilds `op` and `reduce` nodes, even when no callback changed anything, and
every caller keeps the result only when it wants it (`split-k.ts:126`: `return sites ? { ...s, expr } : s`). Artifacts
are hashed by content, so a driver that rebuilds only on change cannot move a revision — which is what makes guide
decision 4A-2 free.

**What was tricky.** The fourth loop is not the same job as the other three: `split` also counts rewritten sites and
inspects the nodes at which *no* rule matched (to report an already-split reduction, `split-k.ts:119-125`). That
inspection sits in the `else` of the match, so a driver hook for it must fire exactly when `firstMatch` returns
undefined.

**What warrants a second pair of eyes.** Nothing yet.

**Code review instructions.** Read the guide's section 5 and section 9 finding 7 first; then `src/tensor/passes.ts`
`:37-60`, `:104-111`, `:176-182`, `:310-317` and `src/tensor/split-k.ts:38-61`, `:106-131` — the five pieces this lane
replaces.

## Step 2 — The design note, written before any code and committed first

**What I did.** Wrote `design-doc/01-design-note-a-children-first-rewrite-driver-in-stdlib-term-and-the-four-loops-ported-onto-it.md`
and committed it alone.

**Why.** The brief asks for a design note before code, and the two decisions that can change behaviour (`split-k` on
fused sums; rebuilding only on change) deserve to be reviewable without a diff.

**What worked.** The note's eight decision records each name the simplest alternative and why it fell short (D1–D8 in
the note), which is also the list the report will summarise.

**What didn't work.** Nothing.

**What I learned.** The guide's proposed `RewriteOptions` has no hook for `split-k`'s "already split" check; the note
adds `onVisit` (D5) rather than widening the return type.

**What was tricky.** Deciding what the driver's *supported input domain* is, since it recurses: finite terms whose
`sig.args` reaches leaves, with no depth guard — the same limit `mapExpr` has.

**What warrants a second pair of eyes.** D5 (`onVisit`) is machinery one client uses; the alternative is to leave the
nested-split check on a separate `visit` pass over the same statement.

**Code review instructions.** Read the note's decisions D2 (bottomup, not innermost), D5 and D6 (today's `split-k`
behaviour kept) against the ports in step 4 and the pinned test in step 6.
