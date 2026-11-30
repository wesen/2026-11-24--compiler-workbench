---
Title: Report
Ticket: IRWB-116-A
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - src/framework/contracts/differential.ts
    - src/framework/check/application.ts
    - src/framework/ir/correspondence.ts
    - src/framework/contracts/analysis-manager.ts
    - src/framework/passes/transformation.ts
    - tests/framework/c5-obligations.test.mjs
ExternalSources: []
Summary: "Lane 5E-1 report: differentialCheck, onUnavailable, coverage over correspondenceFailure (moved from the manager), tallyOf and a wider Ensures, beside the old forms; 9 new tests; baselines and suites; 5E-7 settled (a malformed candidate is refused at artifact construction); finding: every coverage value is vacuous on runner-built correspondences."
LastUpdated: 2026-11-30T18:30:00-05:00
WhatFor: "Merging lane 5E-1 and writing 5E-2's brief."
WhenToUse: "When reviewing the lane, or when 5E-2 replaces the five paired contracts."
---

# Report: lane 5E-1, two `Check`s in the framework

Base `p5-base` (`5e4df2e`); branch `p5-e1-op/irwb-116-a`. Design note: `design-doc/01-design-note-two-checks-in-the-
framework.md` (committed before any code, `eb921c8`, with an addendum after). Diary: `reference/01-diary.md`.

## 1. What was built

| File | Change |
|---|---|
| `src/framework/contracts/differential.ts` | `differentialCheck(invariant, bind, { claim })` and `DifferentialCheck` (a `Check` with `.invariant`); `differentialSteps` takes `{ onUnavailable: 'throw' \| 'unknown' }`; the tally gains an optional `undecided` count |
| `src/framework/check/application.ts` | `coverage(req)` (a correspondence requirement as a check, judged by `correspondenceFailure`) and `tallyOf(evidence)` |
| `src/framework/ir/correspondence.ts` | `correspondenceFailure(...)`: the manager's `validateCorrespondence` body, moved, answering the reason instead of throwing |
| `src/framework/contracts/analysis-manager.ts` | `validateCorrespondence` calls `correspondenceFailure` and throws its reason as the same `ContractError`; two unused imports gone |
| `src/framework/passes/transformation.ts` | `Ensures` admits `Check<Application<any, any>>` (the one type, four lines after prettier) |
| `tests/framework/c5-obligations.test.mjs` | new: nine tests, committed as `todo` first (`4d7b481`) |

**`differentialCheck`** drives the invariant's own generator (`differentialSteps`) on `bind(ctx)`, so the cases,
the `REUSE` keys, the verdict memo, `IN_FLIGHT` and `decide` are the invariant's; it answers
`fromDifferential(claim, tally)` (claim default the invariant's id; the tally keeps the invariant's id). A value when
nothing was delegated (a synchronous driver can run it), a promise when `decide` took the cases.

**`onUnavailable: 'unknown'`** guards only the wait on `decide`'s promise (or a batch in flight). The cases it held
are counted as `undecided` (in `counts.unknown`, not in `inconclusive`), no verdict of theirs is memoized, nothing is
counted as delegated, and the tally is `unknown` with the error's message as `reason`. A fault in `cases`, `run`,
`compare` or in `decide`'s answer (a wrong length) still throws. The invariant path does not set the option.

**`coverage(req)`** builds the record as `contractSteps` builds it for the manager (restricted to the declared
entities across IRs) and judges it with `correspondenceFailure`, the manager's validation: same refusals, same
messages, and `detail` is the record the manager keeps. Strength `proved`, method `coverage`; `coverage` defaults to
`nonempty` and `relation` to `semanticCorrespondence`'s, as a contract requirement does.

**`tallyOf`**: the evidence's `detail` if it is a tally, else the first tally among its parts, depth first. The two
domain copies are not ported (5E-2).

## 2. Acceptance

All on `82fe4f5`, whose `src/` and `tests/` are those of the last commit (later commits touch only the ticket).

- **`tests/framework/c5-obligations.test.mjs`**: 9 pass, 0 fail (committed as 9 `todo` first, `4d7b481`).
- **Baselines** (`scripts/00-baselines-lane.out.txt`): `no differences from .../various/baselines/main.json`
  (also `no differences` at `p5-base`, `scripts/00-baselines-at-base.out.txt`).
- **Suites** (`scripts/04-suites.sh`, one file at a time, no `*-gpu`; output `scripts/04-suites.out.txt`):
  typed 273 pass, 0 fail; framework 260 pass, 0 fail, 1 todo (c0-laws' dropped 269 target, as at the base);
  workbench 35 pass, 0 fail; stdlib 93 pass, 0 fail; tensor 109 pass, 0 fail. These include
  `contracts.test.mjs`, `meaning-memo`, `parallel` and both `lowering` tests, unchanged.
- `npm run check`: clean. `node tools/build-site.mjs`: built (`dist/site`, 3540 KiB app.js). Prettier: the five
  changed sources and the new test pass `prettier --check`.

## 3. Numbers

| Measure | `p5-base` | Lane |
|---|---:|---:|
| Framework declarations (guide 5.3's rule) | 373 | 378 (+5: `differentialCheck`, `DifferentialCheck`, `coverage`, `tallyOf`, `correspondenceFailure`) |
| Exported names (`c0-laws.test.mjs`'s rule today, before 5P-1 merges) | 378 | 383 |
| Public barrel (`src/framework/index.ts`) | absent | absent (5P-1's) |
| Lines, `src/framework` | 12,443 | 12,623 (+180) |
| Lines, `src/typed` | 24,363 | 24,363 |
| Lines, `src/tensor` | 5,336 | 5,336 |
| Lines, total | 42,142 | 42,322 (+180) |

The +180 framework lines, by `git diff --numstat p5-base`: `differential.ts` +85/−17 (the check, the option, the
tally's `undecided`, doc comments), `check/application.ts` +76 (`coverage` with its requirement interface, `tallyOf`),
the move +33 net (`correspondence.ts` +108, the manager +4/−79; the difference is the two structural parameter types,
the doc comment and the local `sameRef`), `transformation.ts` +4/−1. The guide estimated +70 to +110; the
difference is comments and the move's types. Measured by `scripts/01-measures.mjs` (outputs `01-measures.base.out.txt`
and `01-measures.lane.out.txt`).

**Changed tests:** none. One test file is new (`c5-obligations.test.mjs`). No existing assertion changed.

## 4. Decisions and findings

- **5E-7 (port validation): (a), dropped.** Probe `scripts/02-malformed-candidate.mjs` and the last test: a
  candidate its IR's validator rejects is refused by `createIRArtifact` (the adapter's `validate`, which for all five
  domain adapters is the IR type's validator) before any obligation runs, under `applyOutcome`, `applyOutcomeSync`
  and a stepwise chain. In a **fused** chain the candidate is lazy: the obligations run on the unvalidated value, and
  the publication then materializes the artifact and throws. So a malformed candidate is never published, but in
  fused mode a check (a differential's `run`) may see it first, and the refusal is a thrown fault, not a `rejected`
  outcome. 5E-2 can drop port validation; if a fused check must never see an invalid value, the chain should
  materialize before discharging (a `strategy/` change, not this lane's).
- **Every coverage value is vacuous on runner-built correspondences** (probe `scripts/03-empty-mapping.mjs`). The
  runner completes a producer's correspondence over both entity lists (an unmapped entity gets a `removed` or
  `inserted` entry), so `checkCoverage`'s `empty`, `source` and `target` failures cannot occur. With a producer's
  empty list all five coverage values accept, in the manager and in `coverage` alike; only a supplied correspondence
  without entries is refused. This narrows the guide's section 2.8 and finding 13: on the runner's path a requirement
  still checks the exact revisions, the entity lists against the IR types' `entities`, and (one IR type) no deleted
  or inserted survivor. 5E-2's `covers`/`kernels` checks keep the same behaviour either way; the test pins the
  equivalence, and the brief's "refuses an empty mapping under `nonempty`" is shown on a supplied empty mapping.
- **A replayed disagreement under an unavailable executor gives `fails`, not `unknown`.** The brief says the verdict
  is `unknown`; when a case decided before (memoized under the same subject key) disagrees, the check holds a proof of
  failure, and Kleene conjunction gives `fails`. I kept the decided failure; the brief's case (no case decided before)
  gives `unknown` as written. Tested.
- **`contracts/differential.ts` now imports `check/application.ts` at runtime** (for `fromDifferential`), which
  imports `passes/define-pass.ts`: `contracts/` reaches the `passes/` level. No cycle (the path back is type-only)
  and `layering.test.mjs` passes, but the cleaner home of `fromDifferential` is `differential.ts`. Moving it is
  outside this lane's files (5D owns `check/application.ts` next).
- **`correspondenceFailure`'s parameter types are structural and module-local**, because `ir/` imports nothing from
  `contracts/`; the v6 `Correspondence` and `IRType` are assignable to them.
- **`ApplicationCheck`** (`transformation.ts:314`) is now equal to `Ensures`; left for 5B-2, who owns the file.
- No machinery was built inside a domain.

## 5. Left out, and the brief

- Not built: the domain ports (5E-2), moving `fromDifferential`, `differential()` returning a check directly (Later).
- The brief's "`differential*` tests" match no file name (`tests/*/differential*` is empty); the tests that exercise
  the differential (`meaning-memo`, `parallel`, `c1-evidence`, `r3-defects`, `ext-e5`, `transformation-drivers`,
  `evaluate-analyses`, `c1-typed-evidence`, `staged-choice`, `cuda-host`) are in the suites above.
- The brief's "refuses an empty mapping under `nonempty`": true of `coverage` and of the manager on a supplied empty
  mapping; a runner-built record is never empty (finding above).

## 6. Later

- Move `fromDifferential` into `differential.ts` (removes the `contracts` → `check/application` runtime import).
- Materialize a fused candidate before its checks, if a check must never see an unvalidated value.
- Port the two domain `tallyOf` copies and `byCause`; replace the five paired contracts (5E-2).
