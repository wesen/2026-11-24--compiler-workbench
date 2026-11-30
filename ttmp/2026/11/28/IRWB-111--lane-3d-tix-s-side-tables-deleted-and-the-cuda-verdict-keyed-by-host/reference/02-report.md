---
Title: 'Report: lane 3D'' — the manifest side table and the per-host checkers deleted, the CUDA verdict keyed by host'
Ticket: IRWB-111
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/tensor/cuda-contract.ts
      Note: the host port, subjectKey and the versions
    - Path: repo://src/tensor/cuda-runtime.ts
      Note: runCudaBatch's kernels is required
    - Path: repo://src/tensor/cuda-source.ts
      Note: the manifest side table deleted here
    - Path: repo://src/tensor/index.ts
      Note: checkers/checkerFor deleted
    - Path: repo://tests/tensor/cuda-host.test.mjs
      Note: the new CPU test for the two-host key
ExternalSources: []
Summary: What IRWB-111 (the deletion half of phase 3's lane 3D) changed, file by file; the acceptance results (377 framework names unchanged, 42,109 -> 42,120 lines, the baselines' `no differences`, 754 CPU tests over five suites, tsc clean); every changed test with what changed and why; what was left out; and the one framework concept this lane found missing.
LastUpdated: 2026-11-30T00:00:00-05:00
WhatFor: Reviewing lane 3D' and merging it into phase 3.
WhenToUse: At the lane's review; when a later lane needs to know how the CUDA check learns its host.
---

# Report: IRWB-111, lane 3D' (the deletion half)

- Ticket: `ttmp/2026/11/28/IRWB-111--lane-3d-tix-s-side-tables-deleted-and-the-cuda-verdict-keyed-by-host/`
- Design note: `design-doc/01-design-note-delete-tix-s-manifest-side-table-and-key-the-cuda-verdict-by-host.md`
- Diary: `reference/01-work-diary.md` (steps 0–6)
- Probe: `scripts/01-probe-string-port.mjs` + `.out.txt`
- Last commit: see the final message of this session; commits are `IRWB-111: …` on branch
  `p3-d-ds-x/irwb-111`.

## 1. What changed, file by file

| File | Change |
|---|---|
| `src/tensor/cuda-source.ts` | −8 lines: `manifests`, `emittedKernels`, `manifests.set(...)` and the `sha256` import they alone used. `CudaProgram` (`source` + `kernels`) is now the only way from a printed program to its manifest. |
| `src/tensor/cuda-runtime.ts` | `runCudaBatch`'s options are required and `kernels` is a required field; a JavaScript caller that omits it gets one error before anything is encoded or written: `runCudaBatch needs the CUDA program's manifest: pass the kernels emitScheduleProgram returns`. |
| `src/tensor/cuda-contract.ts` | +`CudaHost` (`defineType<string>`, `tensor.cuda-host`, `''` = the runner's default) as an input port of `tensor.lower-cuda` and of `tensor.cuda-meaning`; `CudaLoweringParams.host?`; `bind` supplies `params.host ?? ''`; `subjectKey` is `[subject.revision, profile, host]`; `decide` passes `host` to the batch options; `verify` reads `host` from its options into the params; `check`'s options accept `host`. Versions `tensor.cuda-meaning` 2 → 3, `tensor.lower-cuda` 4 → 5. |
| `src/tensor/index.ts` | −11 lines: `checkers` and `checkerFor` deleted (and the `createCudaLowering` import); `runCudaUnit` checks through the module's one `checkCudaLowering`, which now decides for the host in `options`, and both the check and the run send their GPU work there. |
| `tests/tensor/plans.test.mjs` | the manifest test reads the manifest `emitScheduleProgram` returns and asserts `source === emitted.source`; the "foreign text" assertion is deleted; the refusal test expects the new message. |
| `tests/tensor/fusion.test.mjs` | the gate-manifest assertions read `lowerTixCuda(...).artifact.value`, which carries source and manifest together. |
| `tests/tensor/terms-gpu.test.mjs` (GPU, coordinator runs it) | the forced-gate batch passes `kernels` from `lowerTixCuda(...)`. |
| `tests/tensor/lowering.test.mjs` | `contract.version` `'4'` → `'5'`, plus an assertion that `host` is a declared input of the contract (see §4). |
| `tests/tensor/cuda-host.test.mjs` (new, CPU) | the two-host verdict key, one checker for two hosts with no cross-host replay, and `certify`'s host. |

No file under `src/framework/`, `src/typed/`, `src/stdlib/`, `src/workbench/` or the labs was touched, and nothing
under `ttmp/2026/11/27/IRWB-039--…` or the IRWB-108 ticket.

## 2. Acceptance

| Check | Result |
|---|---|
| Exported names in `src/framework` (`node --test tests/framework/c0-laws.test.mjs`) | **377 before, 377 after** (this lane touches no framework file; the two deletions are Tix's, and one of them, `emittedKernels`, was an exported `src/tensor` name) |
| Lines, `src/framework` + `src/typed` + `src/tensor` | **42,109 → 42,120** (+11); by directory 12,389 + 24,396 + **5,324 → 5,335** |
| `02-baselines.mjs check` (after `npm run build`) | `no differences from …/various/baselines/main.json` — the CUDA source hashes and the `optimizeTix` revisions are identical, as the brief requires |
| `tests/framework/*.test.mjs` (CPU) | pass 246, fail 0 |
| `tests/typed/*.test.mjs` | pass 271, fail 0 |
| `tests/workbench/*.test.mjs` | pass 35, fail 0 |
| `tests/stdlib/*.test.mjs` | pass 93, fail 0 |
| `tests/tensor/*.test.mjs` except `*-gpu` | pass 109, fail 0 (19 files: the 18 before plus `cuda-host.test.mjs`) |
| `npm run check` (tsc) | clean |
| `node tools/build-site.mjs` | not run: no `src/framework/`, `src/stdlib/` or `src/workbench/` file changed |
| GPU files | `tests/tensor/terms-gpu.test.mjs` is the only one changed, and it is **left for the coordinator** (never run here) |

The lane's own tests, each stated as the behaviour that must hold:

1. `runCudaBatch` without a manifest throws the message of §1 before anything runs (`plans.test.mjs`).
2. One subject on two hosts gives two verdict keys, and `''` (the default host) is a key of its own
   (`cuda-host.test.mjs`, test 1).
3. One checker serves two hosts: both batches really go out, the second host's disagreement is reported rather
   than hidden by the first host's verdict, a decided host replays without a batch, and the default host is decided
   for on its own (`cuda-host.test.mjs`, test 2).
4. `certify` — the path `runCudaUnit` takes — passes its host to the check (`cuda-host.test.mjs`, test 3).

I checked that the new tests are not vacuous by editing the **compiled** `dist/tensor/cuda-contract.js` back to the
old key (`[subject.revision, profile]`): all three fail (`pass 0 fail 3`); with the built module they pass
(`pass 3 fail 0`). `dist/` is git-ignored, so no source was touched.

## 3. The numbers, read

+11 lines with the same name count is what a deletion lane that also declares something looks like: about 21 lines
deleted (`manifests` 4, `emittedKernels` 2, `checkers`/`checkerFor` 12, three imports) against about 32 added, of
which roughly 25 are comments (the type's doc, `CudaLoweringParams.host`'s doc, the two `subjectKey`/`decide`
comments, `runCudaUnit`'s added paragraph). The guide's estimate for 3D was −10 to +20 lines and no framework names;
this lane is inside both.

What the deletion bought, beyond the line count: two content-keyed tables with no bound and no record are gone
(`manifests`, keyed by the SHA-256 of any text; `checkers`, keyed by host, holding whole definition objects), and the
defect they were hiding — a verdict replayed for a host it was not decided on — is now expressed in the verdict key.

## 4. Changed tests, and why

| Test | What changed | Why |
|---|---|---|
| `plans.test.mjs` "the manifest is printed with the source and names the gates and variants the runtime uses" | `emittedKernels(cudaSource(...))` → the manifest of `emitScheduleProgram(lowerSchedule(fn, fuse).value)`, with a new `assert.equal(source, emitted.source)`; the `emittedKernels('some other text') === undefined` assertion deleted; the no-manifest refusal now expects the new message | The table is gone, so the claim "the manifest belongs to the text `cudaSource` printed" is made by identity of the two emissions instead of by a hash lookup. The foreign-text assertion tested only the table. The refusal test still asserts that a batch without a manifest is refused before anything runs — the brief's acceptance. |
| `fusion.test.mjs` "a block-mode kernel is one definition that also holds its statements in stage 2 form, behind a gate" | `emittedKernels(source)` → `lowerTixCuda(program, 'softmax').artifact.value.kernels`, with a new `assert.equal(unit.source, source)`; the two plain lowerings take their manifest from the same object as their source | Same claim (the manifest records the gate policy and both launch arms; the plain lowerings have no gate), tied to the text by identity. Strengthened, not weakened. |
| `lowering.test.mjs` "tensor.lower-cuda is a cross-IR transformation with the GPU contract as its ensures" | `contract.version` `'4'` → `'5'`; new `contract.inputs.host.id === 'tensor.cuda-host'` | The transformation's input ports changed, so its version moves (design note D3). The literal was the only thing pinning the old version; the new assertion pins the new port. |
| `terms-gpu.test.mjs` (GPU, not run here) | the forced-gate `runCudaBatch` call passes `{ gate, kernels }`, from `lowerTixCuda(features, 'inside').artifact.value` | The fallback table is gone; the manifest must come from the lowering that printed the source. This is the test the brief named at `:87`. |
| `tests/tensor/cuda-host.test.mjs` (new) | — | The acceptance's "two hosts, two verdict keys", plus the one-checker and `certify` statements of §2. |

## 5. What was left out, and one thing I believe is worth a framework change

**Left out, as the brief says:** the schedule memo (`tensor/strategy.ts`) and the meaning gate's references
(`tensor/contract.ts`) as queries — deferred with lane 3R — and the closed schedule memo as a query, which the
design's 3D also held.

**A framework concept this lane needed and did not build** (design note §6): the GPU host is not a semantic input of
the lowering, only of the *check*: it changes nothing about the unit, yet it now appears in the transformation's
declared inputs and in every execution record's `inputs`. The framework has no place for a check's environment. The
domain-independent version is a check context — an environment record handed to a contract's invariants beside the
port values and drawn into the differential's verdict key — and its second use would be Typed's `rv32.image-agrees`,
whose runner is likewise an environment fixed today at construction. That is a `src/framework/contracts/**` change,
outside this lane's scope, so it is reported rather than built.

**Two small things a reviewer may want to reopen:**

- The default profile string is still `'cuda-remote:sm_121:-O3'`, which names a host family the host port now names
  separately. Cosmetic; it belongs with the check-context change, and changing it would move the key for no benefit.
- `checkLowering` (index.ts) still takes only `LoweringOptions` and therefore always checks on the default host,
  while `CudaRunOptions.host` reaches the check through `runCudaUnit`. That is deliberate: `checkLowering` had no
  host before, and giving it one is a separate decision. A caller who wants a specific host uses
  `checkCudaLowering(program.current, fn, unit, { host })` or `runTixCuda(..., { host })`.

**Nothing I believe is wrong in the brief.** One inference made from it: "put the host into `subjectKey` (and into
whatever else keys a CUDA verdict)" — I read "whatever else" as nothing else, because the other key
(`baselineKey`) covers the cases and the baseline's outcomes, which are Tix evaluations on the CPU and identical on
every host. The verdict key, the `IN_FLIGHT` batch key (computed from it) and the reuse entry all carry the host
through `subjectKey`.
