---
Title: 'Design note: delete Tix''s manifest side table and key the CUDA verdict by host'
Ticket: IRWB-111
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://src/tensor/cuda-contract.ts
      Note: the host as an input port
ExternalSources: []
Summary: 'Lane 3D'' (the deletion half of phase 3''s lane 3D). Deletes Tix''s manifest side table (`manifests`, `emittedKernels`) and makes `runCudaBatch`''s `kernels` required; deletes `checkerFor`/`checkers` by making the GPU host an input port of `tensor.lower-cuda` and of `tensor.cuda-meaning`, so the host enters `subjectKey` and the batch command from the ports the check is given. Records one probe: a string input port reaches a differential''s `subjectKey` and `decide` through the manager, `undefined` port values are refused, so the absent host is encoded as the empty string. Estimates: 377 framework names unchanged, Tix lines about +10; the CUDA source hashes and `optimizeTix` revisions must not move.'
LastUpdated: 2026-11-30T00:00:00-05:00
WhatFor: Reviewing what lane 3D' changes and why, before the code; and reading the alternatives that were rejected (a checker per host, a `profile` that names the host, an optional port).
WhenToUse: Before reviewing the IRWB-111 diff, or when a later lane needs the CUDA check to know something about where it runs.
---

# Design note: Tix's side tables deleted, and the CUDA verdict keyed by host

Ticket: `ttmp/2026/11/28/IRWB-111--lane-3d-tix-s-side-tables-deleted-and-the-cuda-verdict-keyed-by-host/`.
Brief: the deletion half of phase 3's lane 3D (IRWB-108 intern guide, sections 2.6, 8.2, findings 15 and 18). The
query halves of 3D (the schedule memo, the meaning gate's references) are deferred with lane 3R by the user's
choice and are **not** in this lane.

## 1. The two defects

**(a) A side table nothing in `src/` reads.** `cuda-source.ts:184-188` keeps `manifests`, a module-level `Map` from
`sha256(source)` to the kernel list, written by `emitProgram` on every emission (`:906`), and read by
`emittedKernels(source)`. Its only reader in `src/` is `runCudaBatch`'s fallback (`cuda-runtime.ts:125`), and every
caller in `src/` already passes `kernels`. The other readers are tests. It is a content-keyed table with no bound
and no record: it answers for a source text by searching a table built on the promise that the text was printed in
this process.

**(b) A verdict replayed for the wrong host.** `runCudaUnit` chooses a checked lowering with `checkerFor(host)`
(`index.ts:164-176`), which keeps one `createCudaLowering('cuda-remote:sm_121:-O3', …)` per host in the
module-level `checkers` map. Every one of them carries **the same profile string**, and `tensor.cuda-meaning`'s
verdict key is `[subject.revision, profile]` (`cuda-contract.ts:351`). So a verdict decided on one host is replayed
for another: the second host never runs the batch, and a fault or a different architecture on it goes unseen. The
`checkers` map is also an unbounded content-keyed table of definition objects (finding 18; the guide assigns it to
no lane of the design).

## 2. What this lane builds

**Deleted.** `manifests`, `emittedKernels` and the now-unused `sha256` import (`cuda-source.ts`); `checkers` and
`checkerFor` and the `createCudaLowering` import they needed (`index.ts`).

**`runCudaBatch`'s manifest required** (`cuda-runtime.ts`). `kernels` becomes a required field of the options and
`options` becomes required, so a TypeScript caller cannot omit it; a JavaScript caller that does (or a spread that
lost the field) gets one error before anything runs:

```ts
options: { host?: string; benchmark?: boolean; gate?: 'fused' | 'unfused'; variant?: number;
  /** The program's manifest (`emitScheduleProgram().kernels`). Required: nothing looks it up from the source. */
  kernels: readonly CudaKernel[] };
// :125
if (!options.kernels) throw Error("runCudaBatch needs the CUDA program's manifest: pass the kernels emitScheduleProgram returns");
```

The error is raised before the request is encoded or any file is written.

**The host as a port.** `tensor.lower-cuda` and `tensor.cuda-meaning` gain one input port, `host: Host`
(`defineType<string>`, id `tensor.cuda-host`, empty string = the GPU runner's default host), and the host is read
where a verdict and a batch are made:

| Where | Change |
|---|---|
| `CudaLoweringParams` | `readonly host?: string` |
| the transformation's `inputs` | `host: Host`; `bind` sets `host: params.host ?? ''` |
| the invariant's `ports` | `host: Host`, bound to the transformation's input port of the same id and version |
| `subjectKey` | `JSON.stringify([subject.revision, profile, host])` — the host is part of the verdict key |
| `decide` | `executeBatch(source, f, batch, { ...mode, kernels, ...(host ? { host } : {}) })` — the batch function takes the host from its options, as `runCudaBatch` already accepts it |
| `verify`/`check` options | gain `host?: string` (from `CudaRunOptions`, which already had it); `verify` picks it out of the options and puts it in the transformation's params |

`runCudaUnit` then calls the module's one default checker: `checkCudaLowering.certify(program, fn, unit, options)`.

**Two definition versions move**, because a port set is part of what a definition is: `tensor.cuda-meaning` 2 → 3
and `tensor.lower-cuda` 4 → 5.

**Baseline exposure.** None of this can move a baseline: the CUDA source depends on `fn`, `fuse` and `split` only,
and `tensor.cuda-meaning`'s verdicts run on the GPU, which the baselines never call. The lane must still print
`no differences` (`02-baselines.mjs check`), because `cudaSource` and `optimizeTix` travel through the code that
changes.

## 3. Decisions and the alternatives they beat

**D1. The host travels as an input port** (chosen) — against (a) a checker per host whose *profile names the host*,
and (b) an optional port.

(a) is the smallest possible diff: keep `checkerFor`, and make the profile `` `cuda-remote:sm_121:-O3:${host}` `` so
that `subjectKey`'s existing `[subject.revision, profile]` already differs per host. It fixes the replay and keeps
every call site. It falls short on two counts the brief names: the memo survives — a second unbounded,
unrecorded content table whose value is a whole definition object, i.e. exactly the defect 3D is deleting two
paragraphs earlier — and the verdict's identity would be a string concatenation rather than a declared input, so
nothing states that a verdict is about one host.

(b) The manager refuses a port the caller does not supply (`Port names do not match contract`, probe 01), and
`immutable` refuses `undefined` inside a port record, so the port cannot be optional. The empty string is the
absent host: it is what `runCudaBatch` already treats as "no `--host`", and the type's description says so.

**D2. The absent host is the empty string** (chosen) — against `null` and against a "hosts" record `{ host }`. Both
work; `''` is one value the batch call can test (`host ? { host } : {}`) and the cheapest thing to print in a
verdict key.

**D3. Both versions move** (chosen) — against leaving them at 2 and 4. Nothing registers two CUDA definitions in one
manager today (each check makes its own, `cuda-contract.ts:451`), so leaving the versions would work. It falls
short because the version is the only content name a definition has (`describeDefinition` erases the closures,
finding 12): a definition whose port set changed under an unchanged version is precisely what 3C-1's content-identity
rule will need to be able to trust. Cost: one test line, `tests/tensor/lowering.test.mjs:64`, which asserts
`contract.version === '4'` and moves to `'5'`.

**D4. The manifest is a required argument** (chosen) — against keeping the fallback table behind a flag, or
recovering the manifest from the source text by parsing it. A parse is a second implementation of what the emitter
already knows and the one place a CUDA emission bugs hides; the flag keeps the table alive with no reader in `src/`.

**D5. The ported tests assert against the manifest the emitter returns** (chosen) — against deleting the assertions
that read the table. Each one is restated below with what it keeps.

## 4. Tests

**Ported** (they used the table or the fallback):

| Test | Before | After, and what it still asserts |
|---|---|---|
| `tests/tensor/plans.test.mjs:293-317` | `emittedKernels(cudaSource(...))` equals `emitScheduleProgram(...).kernels` | the manifest `emitScheduleProgram(lowerSchedule(fn, fuse).value)` returns, and `source` equals that program's `source`: the printed text and the manifest still describe the same program, which is what the test was for |
| `plans.test.mjs:318` | `emittedKernels('some other text') === undefined` | deleted: it tested only the table's refusal to answer for foreign text, and there is no table |
| `plans.test.mjs:319-323` | a source with no manifest is refused before anything runs | kept, with the new message: `runCudaBatch('int main() {}', corpus('softmax'), [])` rejects with `/needs the CUDA program's manifest/` — this is the acceptance test for D4 |
| `tests/tensor/fusion.test.mjs:322-333` | `emittedKernels(source)` deep-equals the gate policy and both launch arms | `lowerTixCuda(program, 'softmax').artifact.value` — its `kernels` deep-equal the same list **and** its `source` equals `cudaSource(program, 'softmax')`: the same claim, now tied to the text by identity rather than by a table lookup |
| `fusion.test.mjs:334` | `emittedKernels(plain).every(k => !k.gated)` | the same, over each lowering's own manifest |
| `tests/tensor/terms-gpu.test.mjs:87` (GPU; not run here) | the fallback supplied the manifest | passes `lowerTixCuda(features, 'inside').artifact.value.kernels` |

**New, on CPU:** `tests/tensor/cuda-host.test.mjs`.

1. `differentialSpec(checkCudaLowering.lowering.obligations.ensures[0].invariant).subjectKey` gives two different
   keys for one subject artifact on two hosts, and the same key twice on one host.
2. One checker serves every host: a stand-in engine records `options.host`; two checks of one program with
   `{ host: 'gpu-a' }` and `{ host: 'gpu-b' }` send the batch to both, and the second is **not** replayed from the
   first (the engine is called again). Before this lane the second check would have replayed `gpu-a`'s verdict.
3. `runCudaBatch` with no `kernels` rejects with the message of D4 (kept in `plans.test.mjs`, which already owns
   that assertion).

## 5. Acceptance, as this lane reads it

- `npm run build`; `node --test` on `tests/tensor/{plans,fusion,lowering,chain,cuda,staged-choice}.test.mjs`, the
  new `cuda-host.test.mjs`, and every other CPU suite in the six directories.
- `02-baselines.mjs check` prints `no differences` (run once at the end; it takes about 3.5 minutes).
- `npm run check` clean; `npm run format:check` clean for the files this lane touched (Prettier, 110 columns).
- Exported names in `src/framework`: 377 before and after (this lane touches no framework file). Lines of
  `src/framework` + `src/typed` + `src/tensor`: 42,109 before.
- The GPU file this lane changes (`terms-gpu.test.mjs`) is left to the coordinator.

## 6. What is missing in the framework, said plainly

The host is **not** a semantic input of the lowering: it does not change the unit, only where the check runs. The
framework has no place for a check's environment, so I used the one channel a v6 contract gives a check — an input
port — and it shows: the environment now appears in the transformation's declared inputs and in every execution
record's `inputs`. The framework concept that would replace it is a check context (an environment record passed to
a contract's invariants beside the port values, keyed into the differential's verdict key); its second use would be
Typed's `rv32.image-agrees`, whose runner is likewise an environment and is today fixed at construction. That is a
`src/framework/contracts/**` change and out of this lane's scope, so it is reported, not built.

## 7. Later

- The schedule memo (`tensor/strategy.ts:267`) and the meaning gate's references (`tensor/contract.ts:200-292`) as
  queries: deferred with lane 3R (the runtime cannot yet store a `Scheduled` or `Float64Array` samples).
- A framework check context (section 6).
- The default profile string `'cuda-remote:sm_121:-O3'` still names a host family that the host port now names
  separately; tidying that string is cosmetic and belongs with the check-context change.
- `tensor.cuda-meaning@3`'s version still does not name its `profile` or its `executeBatch` (finding 12's case for
  3C-1).
