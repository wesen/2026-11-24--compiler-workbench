---
Title: 'Report: consumers read Outcome (IRWB-083 lane 1D, IRWB-092-B)'
Ticket: IRWB-092-B
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: report
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Lane 1D done: all twelve string matches and both manager-record digs converted to Outcome reading; every suite passes, the baselines report no differences, both tools' outputs are identical on samples, and zero behavioural PassError-code matches remain outside src/framework. Records the per-site before/after, the acceptance evidence with commands, and the leftovers (two non-behavioural grep hits, the missing first-class refusal kind, the audit tool's heap need)."
LastUpdated: 2026-11-29
WhatFor: "Reviewing and merging IRWB-092-B."
WhenToUse: "When checking lane 1D's acceptance or picking up its leftovers."
---

# Report: consumers read `Outcome` (lane 1D)

Design: `design-doc/01-design-note-consumers-read-outcome.md` (committed before any code). Diary: `reference/01-diary.md` (6 steps). Probes: `scripts/01-cuda-outcome.mjs`, `scripts/02-checked-planted.mjs`, and the pre-change copies of both tools (`scripts/03-`, `scripts/04-`) used for the output comparisons.

## 1. The sites, before and after

Grep before (this branch, `grep -rn "'contractRejected'\|'preserveViolated'" src tools`, excluding `src/framework`): **12 code matches** plus 2 manager-record digs — the brief's list, which itself enumerates eleven `'contractRejected'` matches (its header says nine; the list is authoritative), one `'preserveViolated'` match, and the two digs.

| Site | Before | After |
|---|---|---|
| `typed/sccp.ts:246` (`runPasses`) | catch, `code !== 'contractRejected'` rethrow | host's `applyWithOutcome`; status switch; `ineligible`/preservation → `throw outcome.error` |
| `typed/program.ts:386` (`Program.pipeline`) | catch on `this.apply` | `this.applyWithOutcome(name, …)`; records refusals from `outcome.error.message` |
| `typed/project.ts:152` (`runPipeline`) | catch on `applyTransformation` | `applyOutcome`; `'result' in o` success path; refusals recorded |
| `typed/backend/steps.ts:1087` (`rejected`) | guard on `error.code` | takes the refused outcome; guard is `status === 'ineligible'` |
| `typed/backend/steps.ts:1231` (`lowerImageStepped`'s `run`) | catch, code match | `applyOutcome`; `'result' in o` success (pending included); same location logic on `outcome.error` |
| `typed/backend/steps.ts:1253` (end-to-end) | catch, code match | `applyOutcome`; refused → today's `StepRejected` |
| `typed/backend/steps.ts:1381` (`lowerImageValidated`) | catch, code match | `applyOutcome`; same elimination path on `outcome.error` |
| `workbench/checked.ts:69` + `:77` (record dig) | catch, code + cause match; `manager.snapshot()` dig | seam inverts: `CheckedLowering` answers the `Outcome`; verdict from the ensures obligation's evidence |
| `workbench/programs.ts:729` | catch, code match | `s.applyWithOutcome(…)`; status switch |
| `tensor/cuda-contract.ts:404` + `:411` (record dig) | catch, code match; `manager.snapshot()` dig | `applyOutcome`; `byCause(outcome.error.cause, tallyOf(outcome))`; counterexample from the outcome's evidence |
| `tools/mutation-score.mjs:107` | `e.code` + `/no decided case/` message test | status switch: `undecided` → `killed-inconclusive`, `rejected` → `killed` |
| `tools/audit-preservation.mjs:20` | `e.code !== 'preserveViolated'` | the violated claim is the refused outcome's failing `preserves:<analysis>` evidence part |

Grep after: **zero behavioural matches outside `src/framework`.** Two hits remain, neither a match that decides behaviour: `typed/backend/compile.ts:607` is a doc comment in another lane's file (it describes `lowerImageChecked`'s throwing behaviour, which is still true — that function is untouched), and `workbench/base.ts:186` is the key of the workbench's error-code→hint lookup table (data consumed by key lookup, not a code match; the file is outside this lane's scope).

New API in this lane's files: `Program.applyWithOutcome(x, opts)` (the outcome-beside-step form of `apply`; `apply` is a thin wrapper that throws `outcome.error`, byte for byte today's error) and the inverted `CheckedLowering` seam. `applyPass` remains exported and used; only the audit tool stopped calling it.

## 2. Acceptance evidence

**Each site's tests.** All pre-existing suites pass unchanged except `tests/workbench/checked-lowering.test.mjs`, whose planted lowers I edited **with the seam** (they apply their bugged transformation with `applyOutcome` and return the outcome; every assertion is unchanged — the file's purpose, planting a backend bug and asserting the reported rejection, is intact). 116 test files pass, 0 fail (`tests/{typed,workbench,tensor,framework,stdlib}/*.test.mjs`, `*-gpu.test.mjs` excluded):

```sh
for d in typed workbench tensor framework stdlib; do for f in tests/$d/*.test.mjs; do
  case $f in *-gpu.test.mjs) continue;; esac; node --test "$f" || echo "FAIL $f"; done; done   # files pass=116 fail=0
```

**A test per consumer of its non-accepted outcomes.** New: `tests/typed/outcome-consumers.test.mjs` (gate rejection through `applyWithOutcome`/`apply`/`pipeline`/`runPasses`/`runPipeline`, nothing published, today's messages; the false preservation claim refused with a `fails` part claiming `preserves:typed.loops` at strength `proved`, thrown by `apply` and `pipeline`), `tests/workbench/outcome-consumers.test.mjs` (`checkedImage`'s ineligible answer — thrown — and owed answer — today's pending-lowering verdict, accepted with no evidence; the workbench pipeline's recorded rejection), `tests/tensor/cuda-outcome.test.mjs` (the rejected reason names its case, proving the counterexample is read from the outcome's evidence, and 1C's undecided answer). `ineligible` is unreachable for Typed passes (no pass declares `requires`/`eligible`) and for the CUDA lowering (same); it is covered through the checked seam, whose plants are raw transformations. The steps' and checked lowering's rejected/pending answers are pinned by the pre-existing backend and checked-lowering tests, which run through the converted code.

**The two tools' output, identical on samples** (the pre-change tools from `git show 5285eed^:tools/`, import paths adjusted, run against the same built `dist/`; `apply`'s throws are pinned identical by 1A's and the new tests):

```sh
# mutation-score: tables and per-mutant records identical (only timing fields differ)
node scripts/03-mutation-score-before.mjs --projects start-here --max-sites 10 --gates default --no-classify --jsonl b.jsonl
node tools/mutation-score.mjs          --projects start-here --max-sites 10 --gates default --no-classify --jsonl a.jsonl
#   -> killed 8/10 on both; JSONL identical after stripping "ms"
node scripts/03-mutation-score-before.mjs --projects blend --operators const --max-sites 80 --gates default --no-classify --jsonl b2.jsonl
node tools/mutation-score.mjs          --projects blend --operators const --max-sites 80 --gates default --no-classify --jsonl a2.jsonl
#   -> one "killed-inconclusive" in both (IRWB-005's record said blend+const produces it): identical, so the
#      status switch reproduces the /no decided case/ message classification exactly
# audit-preservation, full corpus (needs a larger heap on this machine; see §3)
node --max-old-space-size=12288 scripts/04-audit-preservation-before.mjs   # applications 4050 / no false preservation claims
node --max-old-space-size=12288 tools/audit-preservation.mjs               # applications 4050 / no false preservation claims  -> diff: identical
```

**The baselines.** `npm run build` then `node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check` prints **`no differences`** (checked twice, including on the final state).

**The rest.** `npm run check` is clean; `node tools/build-site.mjs` builds (`src/workbench/` changed: `dist/site built in 295 ms … 152 source files`). Prettier applied to every touched file. Diagnostics the intern guide asks each lane to report: `src/framework` exports **459** names (`tests/framework/c0-laws.test.mjs`'s probe); `src/framework` + `src/typed` + `src/tensor` = **43,202** lines (42,244 at the round's start; waves 1-2 grew it, this lane adds ~80).

## 3. Leftovers, findings, and what I believe is wrong in the brief

- **The brief's header says nine `'contractRejected'` matches; its own list has eleven** (sccp, program, project, steps ×4, checked, programs, cuda-contract, mutation-score). I converted the list. All thirteen sites (eleven + `'preserveViolated'` + the two digs it names separately) are done.
- **`Outcome` does not carry the refusal's kind.** `preserveViolated` and `contractRejected` are both status `rejected`, but today's pipeline consumers throw the first and record the second. Reading `error.code` is what this lane removes, so each consumer reads the failing evidence part's claim (`preserves:<analysis>`, the framework's own convention) — inlined in five files (project.ts, program.ts, sccp.ts, programs.ts, and the audit tool's variant). *A first-class `refused: 'ensures' | 'preserves'` on `Outcome` would be the honest fix; it is a framework change, out of this lane's scope — recommended for the coordinator.*
- **The CUDA undecided path is outcome `rejected`.** Probed: an unavailable engine forces the contract's evidence to `fails`, so 1C's rejected/undecided split does not live in the status; the check keeps `outcome.error.cause instanceof ContractError` (a type check, not a code match) and its fault→undocumented catch, both documented in its interface since 1C. The brief's "a real fault still throws" cannot apply to this consumer without changing its pinned answers (`tests/tensor/evidence.test.mjs`).
- **`tools/audit-preservation.mjs` OOMs on this machine's default heap** at ~9 minutes into the full corpus (`Ineffective mark-compacts near heap limit`). Pre-existing in kind: with `--max-old-space-size=12288` both the old and the new tool complete identically. I did not spend a second 9-minute run confirming the old tool also OOMs at the default heap.
- **Two non-behavioural grep hits remain** (§1): compile.ts's doc comment (another lane's file) and base.ts's hint-table key. A framework helper for "the differential tally behind this evidence" would also serve both `checked.ts` and `cuda-contract.ts`, which each keep a small local `tallyOf`.
- **Not changed, deliberately:** `Program.dryRun`, the workbench's `P.apply`, `tensor/index.ts`'s pending paths, `typed/program.ts:305-320` (1B's), `src/framework/strategy/chain.ts:203` (2A's), and everything under `src/framework/` and `src/stdlib/`.
