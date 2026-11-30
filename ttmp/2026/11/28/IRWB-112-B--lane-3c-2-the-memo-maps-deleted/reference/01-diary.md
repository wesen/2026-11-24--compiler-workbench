---
Title: 'Diary: lane 3C-2, the memo maps deleted'
Ticket: IRWB-112-B
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/typed/evaluate.ts
      Note: '`meaningChecks` deleted'
    - Path: repo://src/typed/cases-strong.ts
      Note: '`strongChecks`, `contracts` deleted; `caseCache` kept'
ExternalSources: []
Summary: 'Chronological work diary of IRWB-112-B (lane 3C-2 of phase 3): the eight definition memo maps deleted from Typed, the two side effects the guide names checked by measurement and by a probe, the three identity assertions four tests pinned replaced by content assertions with the reason, the acceptance test added, and the baselines and suites run. Each step records the prompt, what I did, why, what worked, what did not (with the exact error text), what I learned, what was tricky, what warrants a second pair of eyes and how to review it.'
LastUpdated: 2026-11-29T23:40:00-05:00
WhatFor: 'Reviewing the lane''s work step by step, and seeing the exact failures of the first attempts (a wrong relative path, a missing import, a test that verified nothing) and how each was found and fixed.'
WhenToUse: 'At the review of IRWB-112-B; when a later lane wants to know what a memo deletion costs, which tests pinned definition identity, or how the acceptance test for two constructions on one manager is written.'
---

# Diary: lane 3C-2, the memo maps deleted

Ticket: `ttmp/2026/11/28/IRWB-112-B--lane-3c-2-the-memo-maps-deleted/`. One session, one lane, two cells' worth of work
(3C-2 is a "specified deletions across five files" lane in the guide's matrix).

## Step 1 — reading the brief and the guide, and creating the ticket

**Prompt Context** (quoted once, for every step below): "You are working in a git worktree of the IR Workbench
repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`,
`contracts`, `passes`, `dataflow`, `strategy`): **Typed**, a small statically typed language compiled to 32-bit
RISC-V (`src/typed/`; the corpus in `corpus/projects/`); **Tix**, an index-notation tensor language compiled to CUDA
(`src/tensor/`; its corpus in `corpus/tensor/`). … Your ticket is IRWB-112-B. This is a **domain deletion lane with
two cells**, in one session of up to three hours. Create your ticket with docmgr under `ttmp/2026/11/28/`. **Read the
intern guide first** … **Your task: lane 3C-2, the memo maps deleted (guide section 7.3)** … Delete them, so each
factory builds its definition on every call: `contracts` (`typed/passes.ts:277`), `strongChecks` and `contracts`
(`typed/cases-strong.ts:361`, `:466`), `imageChecks` and `loweringContracts` (`typed/backend/run.ts:350`, `:418`),
`machContracts` (`typed/backend/steps.ts:576`), `lowerings` (`typed/backend/compile.ts:535`); **and `meaningChecks`
(`typed/evaluate.ts:582`):** the guide gives that file to 3B, which is deferred in this lean phase, so it is yours.
Keep `caseCache` … **Verify each factory's version names every value its closures capture** … **Acceptance** …"

**What I did.** Read IRWB-108's intern guide: sections 1–3 (what phase 3 is for, the runtime, the manager, the
differential, the registry and the memo maps, the inventory, one compilation traced), section 10 (file ownership),
section 11 (findings) and section 7 (lane 3C) in full, plus 7.4 (the paired v6 contracts, deferred to phase 5).
Checked the base: `git log`, `npm run build`, `node --test tests/framework/c0-laws.test.mjs`,
`find src/framework src/typed src/tensor -name '*.ts' | xargs cat | wc -l`. Created the ticket:
`docmgr ticket create --ticket IRWB-112-B --title "Lane 3C-2: the memo maps deleted" --topics
compiler,ir,typescript --path-template "2026/11/28/{{TICKET}}--{{SLUG}}"`, then `docmgr doc add --doc-type
design-doc`. The template created a `design/` directory; I removed it and let docmgr make `design-doc/`, which is what
every other ticket in this repository uses.

**Why.** The guide's section 7.3 gives this lane eight maps' worth of deletions; the brief adds `meaningChecks`
(the guide gives `evaluate.ts` to 3B, which is deferred) and asks for two side effects to be checked and for each
factory's version to be verified against its closures.

**What worked.** The bases are 378 exported names in `src/framework` (wave 1's number, as the commit message of
`5903748` says) and 42,175 lines (framework 12,443 + typed 24,396 + tensor 5,336).

**What didn't work.** Nothing in this step. (First attempt at the ticket used the default date template, which would
have put it under `ttmp/2026/11/29/`; the brief fixes the day, so `--path-template` was needed.)

**What I learned.** The eight maps are the guide's finding 10, not nine: `endToEnds` went with lane 2B. `caseCache`
sits at a memo site but is a result cache.

**What was tricky.** The guide's line numbers are from `2a3c25d`; wave 1 moved them (`passes.ts:277` → `:279`).

**What warrants a second pair of eyes.** Whether `meaningChecks` really belongs to this lane: the brief says yes, the
guide says 3B's file. If 3B lands later it will touch the same function; the deletion here makes that cheaper, not
harder.

**Code review instructions.** Nothing to review; the ticket is `ttmp/2026/11/28/IRWB-112-B--*/`.

## Step 2 — the "before" numbers: guide probe 01 and three probes of my own

**What I did.** Ran the guide's `01-memo-census.mjs` at the base to see the eight maps' get/hit counts and their hit
and miss costs, then wrote three probes in this ticket's `scripts/`:

- `01-one-pipeline.mjs [project] [runs]` — the wall time of one `Program.pipeline('O2')` with the meaning check,
  `lowerToImage` and two `lowerImageChecked` calls with equal parameters on one manager, medians of three; then the
  cost of one construction per factory and of the registry's descriptor comparison.
- `02-memo-costs.mjs [project]` — per factory, the median of 50 calls with a fresh parameter (a miss while the map
  exists) and with the same parameter (a hit).
- `03-version-names-captures.mjs` — per factory: two equal-parameter calls (same version? equal descriptor?), each
  parameter varied one at a time (does the version move?), and what the registry does with the pair; then what two
  `lowerImageChecked` calls on one manager actually register (category, id, version, new or kept).

Each has its `.before.txt` beside it.

**Why.** The brief asks for the construction cost (guide 7.3's first side effect) and for a verification that each
version names its closures (3C-1's rule is sound only then). A probe that varies each parameter is the only way to
check the second claim without reading every closure.

**What worked.** Guide probe 01 at the base: chess-search `O2` 6,055.0 ms, `lowerToImage` 464.3 ms,
`lowerImageChecked` 746.6 ms; `contracts` 1 get, `meaningChecks` 1, `imageChecks` 2, `loweringContracts` 2,
`lowerings` 2 — all misses. Script 02 at the base: `meaningKept` 0.9643 miss / 0.6256 hit, `optimizationContract`
0.6549 / 0.6309, `imageAgrees` 1.2394 / 1.1265, `loweringContract` 1.1381 / 1.1368, `selectionContract` 1.2306 /
1.1063, `imageLowering` 1.1652 / 1.1562 — a hit costs 65–100 % of a miss, as the guide says. Script 03: every
factory's equal-parameter pair has one version and an equal descriptor, and every parameter (`count`, `seed`, `inputs`,
`limit`, `imageLimit`, `extra`, `coverage`, `divergence`, `layout`, `roots`) moves the version; the registry accepts
the second construction and keeps the first.

**What didn't work.** Three failures, all mine:

1. `node ttmp/2026/11/28/IRWB-112-B--*/scripts/01-one-pipeline.mjs` →
   `Error [ERR_MODULE_NOT_FOUND]: Cannot find module '…/.claude/worktrees/p3-c2-ds-x-irwb-112-b/ttmp/tools/node-vendor.mjs'`.
   The script's root is six directories above `scripts/` (scripts, ticket, 28, 11, 2026, ttmp), and I wrote five
   `..`. Fixed by the sixth.
2. `TypeError: C.canonical is not a function` — `canonical` lives in `dist/framework/core/data.js`, not in the
   contracts barrel. Fixed by importing it from there.
3. The first version of script 03 varied only the parameters present in its own base object, so `roots` did not
   appear in the "varies" column for `meaningKept` and `meaningKeptStrong`. Fixed by putting `roots: undefined` in
   those bases; the `variant()` helper then swaps in a one-element list.

**What I learned.** Two things the guide does not say. First, the memo hit is expensive because the *key* is:
`imageAgrees`'s hit costs 1.13 ms of which the construction is about 0.1 ms, so the `canonical({count, seed, inputs,
limit, imageLimit})` over a 50-function program's inputs is the bulk. Second, `imageLowering` is a
`category: 'cross'` transformation, and the registry's `dependencies()` has no branch for `'cross'`: registering a
cross transformation directly throws `this.dependencies is not a function or its return value is not iterable`. It is
pre-existing and latent (part 3 of script 03 shows the categories two `lowerImageChecked` calls register: `ir`,
`type`, `analysis`, `invariant`, `transformation` — no `cross`), and it makes my earlier worry about two facts modes
sharing `typed.lower-rv32@1` moot: nothing registers the lowering.

**What was tricky.** Judging what a "hit" costs after the deletion. With no map, a call is a construction, so the
after-columns of script 02 are both the miss price; the interesting number is the difference between a memo hit and a
construction.

**What warrants a second pair of eyes.** The claim that `imageAgrees`'s hit is dominated by the key computation is
inferred from two medians (1.1265 hit vs 1.2394 miss), not profiled.

**Code review instructions.** `scripts/01-one-pipeline.mjs`, `02-memo-costs.mjs`, `03-version-names-captures.mjs` and
their `.before.txt` outputs; run them after `npm run build` from the worktree root.

## Step 3 — the design note, committed before any code

**What I did.** Wrote `design-doc/01-design-note-delete-the-definition-memo-maps-in-typed.md`: the defect (eight
maps, their keys, their unbounded size, their measured hit cost), the change table per file, `caseCache`'s
justification, the two side effects and how each is checked, the identity question and the decision (identity is not
needed; content assertions replace it), the per-factory version table with `imageLowering` reported, five
alternatives (keep the maps, an interned construction, an identity wrapper, a per-manager cache, structural equality
of behaviour), the acceptance list, and a "Later" list. Committed alone as `0cdfb7c`, with the probes.

**Why.** The brief requires the design note before the code and the commit first, so a reviewer can see the reasoning
without the diff.

**What worked.** The alternatives section made one decision obvious that I had not settled: whether to keep identity
by another means. An identity wrapper is a framework concept for one client; 3C-1 already gives the registry the
equality it needs.

**What didn't work.** My first draft of section 4 claimed that two `imageLowering` facts modes "share the registry key
`typed.lower-rv32@1` and are refused as a redefinition". Script 03 part 2 showed they are never registered at all:
the throw is the `dependencies()` gap. I corrected the note before committing.

**What I learned.** A design note written after the probes is worth more than one written before them; the probes
refuted two of my assumptions (the cross registration, and that `meaningKept`'s key would not name `roots`).

**What was tricky.** Stating the alternative (keep the maps) fairly: they are correct, and deleting them is a bet on
3C-1's rule, not a bug fix.

**What warrants a second pair of eyes.** Whether `imageLowering`'s constant version `'1'` should be fixed here. I left
it, because it is a name and not a violated rule, and it would move a string a test reads.

**Code review instructions.** Read section 2 (what changes) against the diff and section 4 (the version table) against
script 03's output.

## Step 4 — the deletions, one file at a time

**What I did.** Replaced each `let x = map.get(key); if (!x) { x = build(); map.set(key, x); } return x;` with
`return build();`, deleting the map declaration and de-indenting the body:

| File | Deleted | Replaced by |
|---|---|---|
| `src/typed/evaluate.ts` | `meaningChecks` | `return differential({…})`, with `configFingerprint`, `caseInputs`, `workerParams` hoisted out of the old `if` |
| `src/typed/passes.ts` | `contracts` | `return defineTransformation({…})` |
| `src/typed/cases-strong.ts` | `strongChecks`, `contracts` (`caseCache` kept) | `return differential({…})`, `return defineTransformation({…})` |
| `src/typed/backend/run.ts` | `imageChecks`, `loweringContracts` | `return differential({…})`, `return defineTransformation({…})` |
| `src/typed/backend/steps.ts` | `machContracts` | `const check = differential({…}); return defineTransformation({…})` (the check was inside the old `if`) |
| `src/typed/backend/compile.ts` | `lowerings` | `const contract = loweringContract(check); return transformation({…})` |

Doc comments that said "one definition object exists per parameter set" now say the definition is built per call and
that equal parameters give an equal version and descriptor, which the registry accepts.

**Why.** That is the lane. No version string changed, no key computation changed, so nothing a baseline records can
move.

**What worked.** `npm run check` (tsc) clean on the first try; `npx prettier --write` on the six files; the
`npm run build`.

**What didn't work.** `npx prettier --check 'src/**/*.ts'` reports five files (`src/framework/core/data.ts`,
`src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/ir.ts`, `src/typed/model.ts`). They are
pre-existing: `git diff` for them is empty, so they were unformatted at the base. I left them alone — formatting them
would put unrelated changes in this lane's diff.

**What I learned.** The old code was written so that the body of each factory sits inside an `if (!x)`, which is why
the diff is large per file (176 lines in `cases-strong.ts`) while the deletion is 8 map declarations and 8
`if`-blocks.

**What was tricky.** `selectionContract` built the *check* inside the old `if`; the contract's `version` comes from
`check.version`, so the check had to become a `const` before the `defineTransformation` call — a two-name change, not
a one-name change. A careless deletion there would have left `check` out of scope (tsc caught nothing because I did it
in the right order; the diff shows it).

**What warrants a second pair of eyes.** `src/typed/backend/steps.ts`: the shape there differs from the other five
(check built separately), so a reviewer should confirm the `covers` correspondence and the bindings survived
unchanged. `git diff src/typed/backend/steps.ts` shows the whole `defineTransformation` object re-indented, which is
noise over a one-line move.

**Code review instructions.** `git diff src/typed/*.ts src/typed/backend/*.ts`; for each file check that (a) no map
remains, (b) the version expression is byte-identical to the base, (c) `caseCache` is untouched in
`cases-strong.ts`.

## Step 5 — the identity assertions, found in four tests rather than one

**What I did.** Searched the suites for definition identity and found four tests, not the one the brief names:

| Test | Base assertion | Now |
|---|---|---|
| `tests/typed/meaning-memo.test.mjs:190` | `meaningKept({inputs:{f:{x:-0}}}) === keys[1]`; and `new Set(keys).size === keys.length` over definition objects | the same over `.version` (distinct f32 configurations give distinct versions) |
| `tests/typed/evaluate-analyses.test.mjs:49` | `check === E.meaningKept(...)`, "one definition per parameter set" | `.version` equality, "equal parameters, one version" |
| `tests/typed/lowering.test.mjs:41,46,48,49` | `contract === loweringContract()`, `contract.ensures[0].invariant === imageAgrees()`, `imageLowering() === t`, `notEqual(imageLowering({count:3}), t)` | `notEqual` for the objects, equal `version` and equal `canonical(describeDefinition(…))` for the pair; `notEqual` versions for `{count: 3}`; the facts modes distinguished by descriptor (their versions are both `'1'`) |
| `tests/typed/backend.test.mjs:339` | `imageAgrees({count:5}) === imageAgrees({count:5})` | `notEqual` objects, equal versions; the title became "gives one version per parameter set" |

Also added the acceptance test to `tests/typed/lowering.test.mjs`: two `optimizationContract(params)` objects
verified on one `AnalysisManager` through `manager.verifyTransformation`, then two `lowerImageChecked` calls with
equal parameters on that same manager.

**Why.** The memo is what made those assertions true; keeping them would pin the deletion's opposite. Each one is
replaced by the property the memo witnessed — content equality (version, descriptor) — which is what the registry now
compares. `new Set(keys).size === keys.length` over objects would have become vacuous (every call returns a fresh
object), so leaving it would have silently weakened the test; the versions keep its teeth.

**What worked.** All six acceptance-named tests pass; the new test fails on the base (`assert.notEqual(contracts[0],
contracts[1])` fails, because the memo returned one object), so it has teeth for the deletion.

**What didn't work.** The new test's first version asserted that `manager.snapshot().executions` holds two
`typed.optimization` records after applying `constprop` twice to `blend` at r0:
`AssertionError [ERR_ASSERTION]: both applications verified the optimization contract on the one manager`. The cause
is real and instructive: `blend` at r0 is a fixed point of `constprop`, so the candidate is unchanged and the run
ends in `unchanged()` *before* the `ensures` are checked — no contract verification, no registration, so the test
would have passed even with the memo back. Fixed by verifying the two contracts directly on the manager
(`manager.verifyTransformation(ports, outputs, contract)` with `before == after`), which registers the transformation
*and* its invariant and runs the meaning check on 4 cases.

**What I learned.** "Two constructions on one manager succeed" is only meaningful where the second registration
actually happens. An application that changes nothing never reaches the contract.

**What was tricky.** `imageLowering`'s version is `'1'` for every facts mode, so `assert.equal(versions)` there
asserts nothing; the descriptor comparison is the honest assertion. I wrote both, with a comment saying why.

**What warrants a second pair of eyes.** `tests/typed/meaning-memo.test.mjs`: whether swapping object identity for
version equality keeps the J2 defect it guards (`-0` vs `0` collapsing). It does — `configurationKey` is in the
version — but a reviewer should confirm the intent survives. `tests/typed/lowering.test.mjs`'s new test uses
`manager.verifyTransformation` rather than the runner path; the second half (two `lowerImageChecked` calls) covers the
runner path.

**Code review instructions.** `git diff tests/typed/`; each changed assertion should be the content version of what it
used to assert, not a weaker one. Check that the new test's first half would fail on `5903748`.

## Step 6 — the suites: one failure, and it was a test the brief did not list

**What I did.** Ran every non-GPU suite, file by file (Node 24 needs files, not directories):

```sh
for d in typed framework workbench stdlib tensor; do for f in tests/$d/*.test.mjs; do
  case $f in *-gpu.test.mjs) continue;; esac; node --test "$f"; done; done
```

**Why.** The brief's suite list, and `npm test` is forbidden (it also runs the GPU files).

**What worked.** 50 typed files, 33 framework, 8 workbench, 14 stdlib, 22 tensor: all pass, except one typed file in
the first pass (below). Counts in the report.

**What didn't work.** `tests/typed/backend.test.mjs` failed once:

```
✖ P2.4: imageAgrees is one definition per parameter set; limits make cases inconclusive
  AssertionError [ERR_ASSERTION]: Values have same structure but are not reference-equal:
  [Object: null prototype] { category: 'invariant', check: [Function: check], … version: '1+686a56cf' }
```

That is a fifth identity assertion (step 5's table), which the guide's "tests: none should change" missed. Fixed as
described there; the file then passes 14/14.

**What I learned.** The guide's statement that no test should change was wrong for the same reason the lane exists:
identity assertions on definitions are everywhere the memo was. Four files, five assertions.

**What was tricky.** None of the four files is in the brief's acceptance list except `lowering.test.mjs` and
`meaning-memo.test.mjs`; the other two (`evaluate-analyses.test.mjs`, `backend.test.mjs`) are in "the suites" clause,
so they count.

**What warrants a second pair of eyes.** Whether `backend.test.mjs`'s title change (from "is one definition per
parameter set" to "gives one version per parameter set") is the right wording.

**Code review instructions.** `git diff tests/`: four files.

## Step 7 — the baselines, and the after measures

**What I did.** `npm run build`, then
`node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check`; recounted the surface
(`node --test tests/framework/c0-laws.test.mjs`) and the lines; re-ran probes 01, 02 and 03, and the guide's census
probe (`04-census-after.txt`); wrote probe `05-weakmap-by-definition.mjs` for the `SPECS` side effect.

**Why.** The baselines are the brief's oracle: `lowerToImage` and `Program.pipeline` build these definitions, so a
construction that differed from the memoized one would move an image or the census.

**What worked.**

- Baselines: `no differences from …/various/baselines/main.json`.
- Names: `exported names in src/framework: 378` (unchanged; this lane touches no framework file).
- Lines: 42,142 (framework 12,443, typed 24,363, tensor 5,336) against 42,175 at the base: **−33**, typed alone
  −33.
- Script 02 after: the hit/miss ratio is 0.99–1.00 for all eight factories — every call is now a construction, and
  `imageAgrees` costs 1.2085 in both columns against 1.1265 as a hit at the base (+0.08 ms per call).
- Script 01 after: pipeline 4,056 ms (3,853 min) against 4,199 ms (4,029 min) before; `lowerToImage` 379 (before
  444); `lowerImageChecked` 663 (before 736). A construction is 0.6–1.9 ms and at most eight of them happen per
  pipeline run plus image (census), so the deletion can add at most about 1 ms — 0.03 % — to a four-second run; the
  differences seen are run-to-run variance on a loaded host.
- Script 05: two `meaningKept` calls give distinct objects with one version; `differentialSpec` answers for each
  (its `SPECS` entry); a non-differential object still throws `x is not a differential invariant of this realm`; and
  the second definition's differential run replays all 40 verdicts with 0 subject runs, so `REUSE` — the result cache
  — is shared across definition objects because it is keyed by content.
- Census after: no line for `meaningChecks`, `contracts`, `strongChecks`, `imageChecks`, `loweringContracts`,
  `machContracts` or `lowerings`; `caseCache` still present.

**What didn't work.** The before/after wall times are not a clean pair: the base measurement and the after one are
minutes apart on a shared machine, so `lowerImageChecked` "improving" by 10 % is noise. The honest statement is the
error argument (at most eight constructions per run, ≤ 1 ms) plus script 02's per-call numbers.

**What I learned.** The extra cost a repeat registration now pays is not one descriptor comparison: the registry, on
accepting an equal definition, walks its dependencies and registers them again, which recurses. Script 03's part 3
shows 7 registrations in the second `lowerImageChecked` call against 4 at the base (all identity hits there). At
0.014 ms per comparison that is under 0.1 ms per call.

**What was tricky.** Deciding that `imageLowering`'s version is *not* a soundness problem. Part 3 of script 03
settles it: the lowering is never registered, so no rule is violated; only the name is weak. I reported it and left
it.

**What warrants a second pair of eyes.** Whether a construction per call is acceptable at the sites I have not
timed — `machAgrees` (`steps.ts:757`) builds a `selectionContract` per function, and `symbolicSelection`
(`steps.ts:800`) one per step. A hit cost 1.2 ms and a construction costs 1.2 ms, so nothing changed, but the call
site count per checked lowering is worth a look.

**Code review instructions.** Run `npm run build && node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check`
yourself (about a minute) and compare with `scripts/*.before.txt` / `*.after.txt`.

## Step 8 — probes 01–05 and the ticket documents

**What I did.** Committed the code and tests as `1b38106`, added probe 05 and its output, wrote this diary, the
report (`reference/02-report.md`), and filled `index.md`, `tasks.md` and `changelog.md`.

**Why.** The brief: scripts in `scripts/`, a detailed diary, a report in the ticket, the last commit holding working
code.

**What worked.** Every probe runs from the worktree root after `npm run build` and writes nothing outside the ticket.

**What didn't work.** Nothing in this step.

**What I learned.** A probe that varies parameters one at a time (script 03) is cheaper than reading closures and
catches what reading misses: the `roots` omission and the constant version.

**What was tricky.** Keeping the diary's "before" and "after" numbers apart, since the probes are the same scripts
run twice.

**What warrants a second pair of eyes.** The report's claim that nothing in `src/` needs definition identity. The
evidence is `SPECS` (probe 05), the manager's `definitionRef`-keyed store and its `epochKey`, and the four tests'
assertions; a reviewer who knows a fifth consumer should say so.

**Code review instructions.** `scripts/05-weakmap-by-definition.mjs` and its `.after.txt`; `reference/02-report.md`
against the acceptance list of the brief.
