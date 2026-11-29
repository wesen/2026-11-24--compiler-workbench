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

## Step 3 — The driver and its tests

**What I did.** Wrote `src/stdlib/term/rewrite.ts` (90 lines): `Rebuild<T>`, `RewriteOptions<T, G, C>` and
`rewriteBottomUp`. `npm run build` clean on the first try. Wrote `tests/stdlib/rewrite.test.mjs` (7 tests) against a
toy signature of `lit`/`add`/`mul`/`neg` terms whose children are plain arrays:

1. children rewritten before the node (the fold of `add(add(1,2), add(3,4))` is recorded as `add(1 2) => 3`,
   `add(3 4) => 7`, `add(3 7) => 10` — the parent matched only on the rewritten children);
2. the first rule of the table wins, both orders;
3. a rule's output is not revisited, twice over: `double`/`undo` (rules that undo each other, so an `innermost`
   driver would not terminate on `add(3, 3)`) and a rule that builds a term containing another rule's pattern;
4. guards are the caller's predicate, receiving the bindings and the matched term; absent, every guard holds;
5. a template right-hand side is built through the caller's `build` (children first, the declared type carried) and
   refused without one, with the message the note states;
6. the observation hooks: `onRewrite` once per site, `onVisit` at every node no rule matched and only there;
7. identity: an untouched term comes back as the same object, a parent of a rewritten child is a new object, and
   the input is not mutated.

**Why.** These are the guide's section 5.5 minimum plus the two hooks `split-k` needs; each asserts one clause of
the strategy as stated in the module comment, so the strategy is readable from the tests.

**What worked.** The driver is 30 lines of body; the first build and the first six tests passed. `instantiate<T, C, T>`
needs its type arguments written out (inference from `Build<T, C, T>` alone does not pin `C`), which the code does.

**What didn't work.** Two failures, both in my tests, neither in the driver:

- `ReferenceError: wrap is not defined` — I had written `const nested = rule('wrap', …)` and then used `wrap` in the
  table four lines later. Fixed by naming the binding `wrap`.
- the first version of the observation-hooks test asserted a result built by chaining `.replace()` on a string and a
  guessed `onVisit` order, and it used a `fold` rule whose lhs was `add(any, any)`, so it also folded `add(1, neg(2))`
  into `lit(1 + 0)`. Rewritten with `fold` over two constants (`{ constVar, constVar }`) and the order read off the
  walk: `['1', '2', 'neg(2)', 'add(1 neg(2))', 'neg(add(1 neg(2)))']`, the leaves first, a node only after its
  children.

**What I learned.** The `same` pattern is the one that needs the library's structural equality rather than object
identity — `add(lit 3, lit 3)` with two distinct objects matches, which is what makes the no-revisit test a real
test of the driver rather than of `match`.

**What was tricky.** Deciding what `onVisit` should receive when a child was rewritten: the driver passes the node
*as the rule sees it* (rebuilt with its rewritten children), not the input node. That is the useful one for
`split-k`, whose check reads the node's own extents, which no rewrite touched.

**What warrants a second pair of eyes.** Test 3's second half (a built term's interior is not walked) is the clause
that distinguishes this driver from `innermost`; a reviewer should confirm the two tests really would fail under
`innermost` (they would: the `double`/`undo` pair would oscillate, and the inner `add(1,1)` would fold to `0`).

**Code review instructions.** `src/stdlib/term/rewrite.ts` in full, then `tests/stdlib/rewrite.test.mjs`.

## Step 4 — The four ports, the shared signature, and split-k's own

**What I did.**

- `src/tensor/passes.ts`: `exprSig` is now `export const`; added `export const exprRebuild: Rebuild<Expr>`
  (`op` → `{ ...e, args: [...args] }`, `reduce` → `{ ...e, body: args[0] }`, anything else unchanged); `rewriteWith`,
  `inline`'s substitution and `contractExpr` each became one `rewriteBottomUp` call. The `rhs as (b, matched) => Expr`
  casts and the `firstMatch`/`instantiate` imports went away (the driver handles either right-hand side).
- `src/tensor/split-k.ts`: the 24-line private `exprSig` copy is gone; `splitSig` is `{ ...exprSig, op: e => e.kind
  === 'reduce' ? \`reduce:${e.op}\` : exprSig.op(e) }` with the comment naming the choice and lane 2C; `split`'s loop
  became one call with `onRewrite: () => sites++` and `onVisit` for the already-split check.

**Why.** Four copies of one traversal and two copies of one signature become one each; the port keeps every
parameter, guard and right-hand side as it was, which is what keeps the baselines still.

**What worked.** `npm run build` clean; `tests/tensor/terms.test.mjs` (the six corpus programs' recorded revisions
after `inline` and after `split-sum`), `tests/tensor/fma.test.mjs` (the `contract` rules and their marks),
`tests/tensor/split-k.test.mjs`, `split-width.test.mjs`, `passes.test.mjs`, `tests/stdlib/layering.test.mjs` all
passed unedited at the first run.

**What didn't work.** Nothing failed here. A diff-level check that the port did not change `split-k`: its file went
from 170 to 157 lines and the deleted block is exactly the loop and the signature copy.

**What I learned.** `split`'s "already split" check is `if (m) sites++; else if (…)` — the `else` matters, because a
reduction the rule *did* take must not be reported. The driver's `onVisit` fires exactly in that `else` (it is called
only when `firstMatch` returned undefined), so the port is one-to-one rather than merely close.

**What was tricky.** `exprRebuild` must not rebuild leaves: `sig.args` is empty for a `literal`, `shape` and `load`,
so the driver never calls `withArgs` on them, and the `e` branch of `withArgs` is unreachable — but it is written so
that a signature with a leaf that has children cannot silently produce a wrong term.

**What warrants a second pair of eyes.** `splitSig` overrides only `op`; `attr` (which carries a reduction's axes) is
inherited from `exprSig`, and it is identical in the copy that was deleted — a reviewer should confirm by diffing
the deleted copy against `exprSig` that `op` was the only difference.

**Code review instructions.** `git show 1d016d9 -- src/tensor/passes.ts src/tensor/split-k.ts`, with
`src/stdlib/term/rewrite.ts` open beside it.

## Step 5 — The barrel and formatting

**What I did.** `src/stdlib/index.ts`, term block only: added `rewriteBottomUp` and the types `Rebuild`,
`RewriteOptions` from `./term/rewrite.js`, the eleven `poly` functions and the three `poly` types from
`./term/poly.js`, and extended the `term/` line of the "What exists now" comment. `tests/stdlib/rewrite.test.mjs`
imports `dist/stdlib/term/rewrite.js` directly, not the barrel, as the round's shared-barrel rule asks.

**Why.** IRWB-083 finding 9: `poly.ts` was neither exported nor named, the one leftover of design 6.2's 4A. Exporting
it in the term block keeps the other library lanes' lines disjoint.

**What worked.** `npm run build`, then a four-name probe (`rewriteBottomUp`, `polynomialOf`, `wrapWord`, `polyText`)
all present on `dist/stdlib/index.js`.

**What didn't work.** `npm run format:check` reported three of my files. Two were mine to fix (`rewrite.ts` and the
new test — `npx prettier --write` did). The third, `src/tensor/passes.ts`, was already unformatted before this lane:
`git show HEAD:src/tensor/passes.ts | npx prettier --stdin-filepath src/tensor/passes.ts` differs from it in the same
one place — my own new import line was 113 characters wide (print width 110). I wrapped that import by hand rather
than reformatting the file, and `format:check` now reports the same six files it did before this lane
(`src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `evaluate.ts`, `ir.ts`,
`model.ts`), none of them mine.

**What I learned.** The repo's Prettier config is 110 columns, single quotes, `trailingComma: all`,
`arrowParens: avoid`, and six `src/` files do not conform today — so "format:check is clean" is not a state this
branch has, and the lane's rule is only "the files that were formatted stay formatted".

**What was tricky.** Prettier on a copy outside the repository silently uses the defaults (double quotes, 80
columns) because it looks for `.prettierrc` upward from the file; the way to test the repo's settings on a copy is
`npx prettier --stdin-filepath <repo path>`.

**What warrants a second pair of eyes.** The barrel hunk: it is the file the four library lanes share, and the merge
should keep each lane's block.

**Code review instructions.** `git diff HEAD~1 -- src/stdlib/index.ts`; the term block is the only hunk.

## Step 6 — The pinned test, and the experiment that shows it pins something

**What I did.** Added a test to `tests/tensor/split-k.test.mjs` (the file that already pins `split-k`): for matmul,
mlp and attention, apply `contract` under the running rule, count the `sum` reductions with a `visit` (all, fused,
split), assert the contracted counts `{sums, fused, split}` are `{1,1,0}`, `{2,2,0}`, `{3,2,0}`, then apply
`split-k` at width 4 and assert `changed === true` and the counts are `{2,0,2}`, `{4,0,4}`, `{6,0,6}` — every fused
sum split in two, and no fused mark left anywhere. These are IRWB-083's probe 02 numbers, recomputed by the test.

**Why.** The behaviour is a decision (D6 / guide 4A-1(a)) not a bug fix: the lane must not change it silently, and
lane 2C must be able to change it deliberately.

**What worked.** The test passed on the first run and reproduces the probe's three rows.

**What didn't work.** Nothing at this point.

**What I learned (the experiment).** To check the test is not vacuous I swapped `splitSig` for `exprSig` in
`split` temporarily, rebuilt, and ran the file: `✖ IRWB-085-B: split-k after contract still splits the fused sums and
drops the mark (pinned) … AssertionError: matmul: contract leaves a sum for split-k, actual: false, expected: true`,
with 8 of 9 tests passing (the other, older `split-k` tests do not see a fused sum). Then `git checkout --
src/tensor/split-k.ts`, rebuilt, and the file was 9/9 again. So the test fails exactly at the change the shared
signature would make, and it is the only test that does.

**What was tricky.** The experiment needs no stash: the working code was already committed (1d016d9), so a temporary
edit plus `git checkout` restores it exactly. (`git stash` is forbidden in this repository — every worktree shares
one stash stack.)

**What warrants a second pair of eyes.** The pinned counts are per function (`functions[0]`); the probe counted every
function. Each corpus program here has one function, but a reviewer should confirm that (a `functions.map` in the test
would be slightly stronger).

**Code review instructions.** `git diff HEAD~1 -- tests/tensor/split-k.test.mjs`, and read `splitSig`'s comment beside
it.

## Step 7 — The baselines, and what the timing line means

**What I did.** Ran `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` after `npm run build`, three
times over the session (once before any change, twice after). Every run printed

```text
no differences from …/various/baselines/main.json
```

and a timing line that moved: `0.562 -> 1.278 ms` before the change, then `0.562 -> 3.049`, `0.562 -> 2.508`,
`0.562 -> 2.774` after it. The RV32 image hashes, instruction counts, edit records, CUDA sources and `optimizeTix`
revisions are all compared byte for byte and none differ.

**Why.** The timing line is informational (the check does not fail on it), but a 2.4× jump next to a refactor is
exactly the kind of thing a reviewer should not have to guess about, on a machine other agents share.

**What I did about it.** `scripts/01-rewrite-timing.mjs` (output beside it, `01-rewrite-timing.out.txt`) times the two
implementations back to back in one process over Tix's `exprSig` and split-sum's rule on four corpus programs, and
then times a whole `inline` application on attention:

```text
{"program":"attention","statements":6,"loopMs":0.0100,"driverMs":0.0124,"ratio":1.246}
{"program":"mlp","statements":3,"loopMs":0.0084,"driverMs":0.0088,"ratio":1.047}
{"program":"softmax","statements":4,"loopMs":0.0032,"driverMs":0.0040,"ratio":1.269}
{"program":"matmul","statements":1,"loopMs":0.0013,"driverMs":0.0017,"ratio":1.333}
{"inlineOnAttentionMsPerApplication":[24.502,25.771,24.905,20.655,24.951]}
```

The driver costs 5–33% more than the loop per statement — two to four *microseconds* per corpus program's whole
statement list. One `inline` application on attention rewrites a handful of statements, so this lane's share is far
below a tenth of a millisecond; the application itself measures 20–26 ms when timed in a tight loop, and the
baselines script's 0.562 → 1.278 → 3.049 → 2.508 → 2.774 ms wander over an order of magnitude across runs. The
timing line is machine load, not this lane. I did not tune the driver for speed: at these sizes the constant is not
measurable through the gate that dominates the application.

**What I learned.** The baselines check's timing is `inline` on attention because that pass's own work is the
smallest part of it; the meaning gate's differential is what the number tracks.

**What didn't work.** The first version of the probe used `../../../../../dist/…` and failed:
`Error [ERR_MODULE_NOT_FOUND]: Cannot find module …/ttmp/dist/tensor/index.js` — from `ttmp/2026/11/28/<ticket>/scripts/`
the repository root is six levels up, not five.

**What warrants a second pair of eyes.** Whether the lane should report the driver's 5–33% overhead as something to
revisit; my reading is no (it is 2–4 µs per program against a 20 ms pass), but the number is in the report.

**Code review instructions.** `scripts/01-rewrite-timing.mjs` — check that the "loop" it times is the deleted code
(`mapExpr` + `firstMatch` over the same index) and that both are timed over the same inputs.

## Step 8 — The acceptance run, and the report

**What I did.** Ran the acceptance of the brief on the working tree at commit `1d016d9` plus the script added after
it: the five suites file by file in `bash` (not `npm test`, no `*-gpu.test.mjs`), the baselines check, `npm run
check`, `node tools/build-site.mjs`, `format:check`, and the two surface numbers the guide asks for. Then wrote
`reference/02-report-lane-4a-a-rewrite-driver-in-stdlib-term.md`.

Results:

```text
tests/typed          45 files, 248 tests, 0 failures
tests/framework      28 files, 232 tests, 0 failures
tests/workbench       6 files,  31 tests, 0 failures
tests/stdlib         11 files,  77 tests, 0 failures   (rewrite.test.mjs is the new one)
tests/tensor         16 files,  95 tests, 0 failures   (16 of 24; the 8 *-gpu.test.mjs are the coordinator's)
                    ────────────────────────────────
                   106 files, 683 tests, 0 failures
baselines check     no differences
npm run check       clean
build-site          dist/site built in 796 ms: app.js 3529 KiB, … 151 source files
exported names      448 (unchanged)
framework+typed+tensor lines  42,244 -> 42,225
```

**Why.** The brief's acceptance is all of these on the last commit; the report states them with the exact numbers so
the merge does not have to re-derive them.

**What worked.** Everything passed on the first full run — the suites were unedited except the one file the lane
extends, and no assertion was weakened.

**What didn't work.** Nothing in the run. The formatting state did not go green, and cannot: `format:check` reports
six pre-existing offenders under `src/` that this lane does not own (see step 5). I report that rather than
reformat files outside the lane's scope.

**What I learned.** The suite split is lopsided — `tests/typed` alone is 45 files and 248 tests — so "the suites
pass" is mostly a statement about Typed's backend tests, none of which this lane touches; the two Tix files this lane
must not break are `tests/tensor/terms.test.mjs` (recorded revisions after `inline` and `split-sum`) and
`tests/tensor/fma.test.mjs` (`contract`'s marks), and both passed.

**What was tricky.** Counting tests per suite: `node --test` prints `ℹ tests N` per file, and the pass/fail lines count
subtests, so the per-directory numbers above are sums over files, not per-run counts.

**What warrants a second pair of eyes.** Whether the report's "For lane 2C" section is enough for 2C to change the
decision without re-deriving it: it names `splitSig`, the shared `exprSig`, and the one test to change.

**Code review instructions.** Last commit `1d016d9` (code) and the two commit(s) after it (this ticket's documents and
`scripts/01-rewrite-timing.mjs`); the report's acceptance table is the checklist.

## Step 9 — The last commit, and one more timing sample

**What I did.** After committing the documents (`bb78e3f`) I re-ran the acceptance on the final tree: `npm run build`,
the baselines check, `node tools/build-site.mjs`, `npm run check`. All three printed what they printed in step 8 —
`no differences`, `dist/site built in 762 ms`, no `tsc` output — and the timing line came out at `0.562 -> 1.536 ms`.
`git status` is clean.

**Why.** The brief checks acceptance on the last commit, and the documents are part of it.

**What I learned.** That is the fifth sample of the same measurement on one machine: 1.278 (before the change),
3.049, 2.508, 2.774, 1.536 (after). It spans 1.3–3.0 ms with the code unchanged between the last four runs, so the
timing line is load; the probe in step 7 is the measurement of this lane's cost.

**What warrants a second pair of eyes.** Nothing new.

**Code review instructions.** `git log --oneline -3`: `6feab44` (design note), `1d016d9` (code and tests),
`bb78e3f` (diary, report, tasks, changelog, probe).
