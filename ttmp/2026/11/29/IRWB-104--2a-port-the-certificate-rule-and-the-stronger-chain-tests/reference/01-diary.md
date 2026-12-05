---
Title: Diary
Ticket: IRWB-104
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T16:25:09.881310363-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Goal

<!-- What is the purpose of this reference document? -->

## Context

<!-- Provide background context needed to use this reference -->

## Quick Reference

<!-- Provide copy/paste-ready content, API contracts, or quick-look tables -->

## Usage Examples

<!-- Show how to use this reference in practice -->

## Related

<!-- Link to related documents or resources -->

## Step 1: Starting state, the reviewer's probe on X, and the design note

I checked the base, read the brief, the guide's sections 4 and 9, the 2A common brief, X's chain and tests and
Y's chain, outcome and tests, then ran the reviewer's `y-tests-on-x` probe against this worktree before any
change. Seven of Y's nine tests already pass on X; item 4 fails on the "pending with a store throws" statement and
item 8 on `composeCertificate` returning `undefined`. Then I wrote the design note.

### Prompt Context
**User prompt (verbatim):** the coordinator's brief for IRWB-103/IRWB-104 (an agent message, not a user
message). Its task section, verbatim: "1. **The certificate rule from Y:** add `Certificate.input`.
`composeCertificate(a, b)` is defined when `b.input` equals `a.result ?? a.input`, and when b's relation is
`within`, b must be anchored at `a.origin`. Flatten the composed evidence parts so they equal `seq`'s. [...] 2.
**Y's nine tests** replace X's in `tests/framework/c2-chain.test.mjs`, adapted to X's API. [...] 3. **Optional, do
it if it is small:** the `'eligible'` phase on `Outcome.refused` [...] and a module header comment for `chain.ts`".
**Assistant interpretation:** port Y's certificate rule, Y's tests and two small items onto X, nothing else.
**Inferred user intent:** 2C-2 and 2B/2D need `composeCertificate` to work on anchored runs; the merged cell's
tests should pin what the review found untested.

### What I did
- `git merge-base --is-ancestor p2-2a-sol HEAD` → OK (HEAD edb66cc).
- Created the ticket with the brief's `docmgr ticket create-ticket` command, and three docs with `docmgr doc add`.
- Copied the reviewer's probe to `scripts/01-y-tests-on-x.test.mjs`, rewriting its hard-coded worktree path
  (`.../worktrees/p2-a-sm-irwb-100-b`, the probe does not take an argument) to this worktree with `sed`.
- `node --test scripts/01-y-tests-on-x.test.mjs > scripts/01-y-tests-on-x.before.out.txt` → exit 1, 7 pass, 2 fail.
- `node --test tests/framework/c0-laws.test.mjs` → `exported names in src/framework: 384`.
- `node --test tests/framework/c2-chain.test.mjs` (X's tests) → 9 pass.

### Why
- The before run is the baseline the brief asks for; the name count is measured, not assumed.

### What worked
- Items 1, 2, 3, 5, 6, 7, 9 of Y pass on X unchanged: X's API already fits Y's tests.

### What didn't work
- `y-tests-on-x` item 4: `AssertionError [ERR_ASSERTION]: Missing expected exception.` with
  `expected: /publishes nothing/` (X ignores the store under `pending`, `chain.ts:188`).
- `y-tests-on-x` item 8: `AssertionError [ERR_ASSERTION]: The expression evaluated to a falsy value:
  assert.ok(composed)` (X's rule `a.result === b.origin`, `chain.ts:163-165`).
- The brief says the name count is 385 at the base; the test prints 384. I report the measured value.

### What I learned
- The probe's paths are hard-coded to the original cell's worktree, so it must be copied and rewritten.

### What was tricky to build
- Nothing yet.

### What warrants a second pair of eyes
- The design note's one deviation from Y's code: the composed `result` is `b.result` only when both
  certificates have a result (Y: `b.result ?? a.result`, which reports a result `seq` would not).

### What should be done in the future
- N/A.

### Code review instructions
- `design-doc/01-certificate-rule-port.md`; `scripts/01-y-tests-on-x.before.out.txt`.

### Technical details
- X's rule: `if (!a.result || a.result.artifact !== b.origin.artifact || a.result.revision !== b.origin.revision) return undefined;`

## Step 2: The certificate rule, the pending store refusal, `eligible` on `refused`, the module header

I changed `composeCertificate` to Y's rule over a new `Certificate.input`, flattened its evidence, made a pending
chain with a store throw as the runner does, set `refused: { phase: 'eligible', id: t.id }` on an `eligible`
refusal, and put a module header back on `chain.ts`. `npm run check` was clean on the first try.

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Assistant interpretation:** items 1 and 3 of the brief; nothing else in the runner or the chain.
**Inferred user intent:** 2C-2's composition of anchored Tix runs must work.
**Commit (code):** ea283a3 — "IRWB-104: composeCertificate on Certificate.input with the within-anchor rule and
flat evidence; pending refuses a store; eligible on Outcome.refused; Y's nine chain tests plus refusedBy and
eligible"

### What I did
- `src/framework/strategy/chain.ts`: `Certificate.input` (set to `ref(input)` in both places `runChain` builds a
  certificate); `same`, `partsOf`; `composeCertificate` defined iff `same(a.result ?? a.input, b.input)` and, for
  a `within` `b.relation`, `same(a.origin, b.origin)`; composed `origin: a.origin`, `input: a.input`, `result:
  b.result` only when both have one, evidence `all('chain', ...partsOf(a.evidence), ...partsOf(b.evidence))`;
  `if (ctx.pending && ctx.store) throw new PassError('badResult', 'A pending chain publishes nothing; give it no
  store')` in place of `const store = ctx.pending ? undefined : ctx.store`; the module header.
- `src/framework/passes/outcome.ts`: `'eligible'` in `Recorded.refused.phase`, with a doc comment.
- `src/framework/passes/transformation.ts`: `ineligible()` sets `refused: id ? { phase: 'requires', id } :
  { phase: 'eligible', id: t.id }`; the reason string is unchanged.
- `npx prettier --write` on the three files; `npm run check`.

### Why
- `partsOf` flattens only a chain certificate's own `all('chain', ...)`, not any evidence with `parts` (Y flattens
  `e.parts ?? [e]`, which would also open a `firstOf` or a step's `all`). Every certificate `runChain` makes has
  that form, so on real certificates the two agree.
- The `result` rule keeps the law for a refusing `b` (see the design note); Y's `b.result ?? a.result` does not.

### What worked
- `npm run check` clean; X's own tests still passed after the build (checked with the new file in Step 3).

### What didn't work
- No failures observed.

### What I learned
- `ineligible()` has exactly two callers (`requires` with an id, `eligible` without), so the eligible phase is
  a one-line change.

### What was tricky to build
- The throw is before the `try` in `runChain`, so no prepared step exists to roll back; it is raised when the
  generator is first driven, which for `runSync` is inside the call (`assert.throws` sees it).

### What warrants a second pair of eyes
- `refusedBy` also filters `ineligible` refusals (X's design, unchanged): `attemptStep(t, { refusedBy: ['ensures'] })`
  no longer tolerates an `eligible` or `requires` refusal. Now that `eligible` refusals carry `refused`, a caller
  can name `'eligible'` in `refusedBy`; before, an `eligible` refusal could never pass a `refusedBy` filter.

### What should be done in the future
- N/A.

### Code review instructions
- `git diff p2-2a-sol -- src/framework`.

### Technical details
- Name count unchanged at 384 (a field is not an exported name).

## Step 3: Y's tests in place of X's, items 8, 10 and 11 extended, and a mutation probe

I replaced `tests/framework/c2-chain.test.mjs` with Y's file and extended it: item 8 states the law with and
without an explicit origin and on flat parts, and with a refusing second run; item 10 is `refusedBy`; item 11 is
the `eligible` phase. All eleven passed on the first run. Because they did, I mutated the built chain four ways
(X's nested evidence, X's old rule, no within-anchor rule, pending ignoring the store, `refusedBy` ignored) and each
mutation fails its test.

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Assistant interpretation:** item 2 of the brief.
**Inferred user intent:** pin what the review found untested.
**Commit (code):** ea283a3 (same commit as Step 2).

### What I did
- `git show p2-a-op/irwb-100-a:tests/framework/c2-chain.test.mjs > tests/framework/c2-chain.test.mjs`, then edits
  by a Python script: header; `defineAnalysis`, `FiniteNumber`, `applyOutcomeSync` imports; `flat`; item 8's two
  additions; items 10 and 11. Prettier.
- `npm run build && node --test tests/framework/c2-chain.test.mjs` → 11 pass.
- `scripts/02-mutations.sh` (edits `dist/framework/strategy/chain.js` with `sed`, runs one test by
  `--test-name-pattern`, restores) → each mutation: `pass 0 fail 1`; restored: `pass 11 fail 0`.
- `scripts/01-y-tests-on-x.test.mjs` after → 9 pass (`01-y-tests-on-x.after.out.txt`).

### Why
- Y's statements fit X's API as they are (seven passed on X before any change), so none needed adapting; no
  statement of Y's was dropped.
- A test that passes on first run proves nothing until it is seen to fail on the bug it is for.

### What worked
- Everything above.

### What didn't work
- No failures observed.

### What I learned
- `refusedBy` with `tolerate: ['rejected']` and no filter does tolerate a false preservation claim stepwise (the
  chain is `unchanged`); fused rejects a tolerated meaning refusal (only `ineligible` is tolerated there). Item 10
  pins both, since both are X's stated design.

### What was tricky to build
- Item 8 without an explicit origin needs exact steps: each run is anchored at its own input, so a `within` second
  run must not compose (Y's `elsewhere` assertion) while an exact one must (X's old case).

### What warrants a second pair of eyes
- Item 10's fused assertion documents the mode boundary; if fused later learns to tolerate a skipped step, it is
  the assertion to change.

### What should be done in the future
- N/A.

### Code review instructions
- `node --test tests/framework/c2-chain.test.mjs`; `scripts/02-mutations.sh` (rebuild-free; it restores `dist`).

### Technical details
- Mutations are `sed` replacements on the compiled JS; each prints the match count (1) before running.

## Step 4: Acceptance gates, the report

I ran the acceptance gates on ea283a3 and wrote `reference/02-report.md`. Every gate passed; the first suite run
failed for a shell reason, not a test reason.

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Assistant interpretation:** the brief's acceptance list and report.
**Inferred user intent:** a mergeable port with evidence.
**Commit (code):** ea283a3; bookkeeping fbfbfa8 and this step's commit.

### What I did
- `npm run check` (clean), `npm run build`, `node tools/build-site.mjs` (`dist/site built in 416 ms`).
- Suites, one `node --test <files>` per directory, `*-gpu.test.mjs` excluded, outputs in `scripts/03-suite-*.out.txt`.
- `node ttmp/2026/11/27/IRWB-039--.../scripts/02-baselines.mjs check` → `no differences` (`scripts/04-baselines-check.out.txt`).
- `node --test tests/framework/c0-laws.test.mjs` → `exported names in src/framework: 384`.
- `npm run format:check`: six files flagged, none changed here; two checked at the base with `git show p2-2a-sol:<f> | npx prettier --check` (also fail there).

### Why
- The brief's acceptance list.

### What worked
- typed 263/265 (2 skipped), framework 246/247 (1 todo), workbench 34/35 (1 skipped), stdlib 93, labs 73, tensor 103; 0 fail anywhere.

### What didn't work
- First suite loop, in zsh: `files=$(ls tests/$d/*.test.mjs | grep -v -- '-gpu\.test\.mjs$'); node --test $files`
  → every directory `exit 1`, e.g. `Could not find 'tests/stdlib/affine.test.mjs\ntests/stdlib/error-bound.test.mjs
  ...'`: zsh does not word-split an unquoted parameter, so `node --test` got one newline-joined path. Reran the same
  loop under `bash -c`; all passed.

### What I learned
- The Bash tool's shell is zsh; loops that rely on word splitting need `bash -c` or `${=files}`.

### What was tricky to build
- N/A.

### What warrants a second pair of eyes
- The skipped tests are the Candela ones gated on `IRWB_CANDELA`/`IRWB_FULL`, as at the base.

### What should be done in the future
- N/A.

### Code review instructions
- `reference/02-report.md`.

### Technical details
- N/A.
