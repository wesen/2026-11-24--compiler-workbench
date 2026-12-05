---
Title: Work diary
Ticket: IRWB-111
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
Summary: "Chronological diary of lane 3D' (IRWB-111): reading and the base measurements, the port probe, the design note, the two deletions, the ported and new tests, and the measures."
LastUpdated: 2026-11-30T00:00:00-05:00
WhatFor: "Reading how lane 3D' was done, including the failures and what they taught."
WhenToUse: "Reviewing IRWB-111; when a later lane needs the CUDA check's host or the manifest argument."
---

# Work diary: IRWB-111 (lane 3D', the deletion half)

Ticket: `ttmp/2026/11/28/IRWB-111--lane-3d-tix-s-side-tables-deleted-and-the-cuda-verdict-keyed-by-host/`.
Read first (this ticket assumes them): the intern guide of IRWB-108 (`design-doc/01-…intern-guide….md`, sections
1–3, 8.2, 10, 11, findings 15 and 18) and the round's design (IRWB-079) sections 4 and 13.1.

## Step 0: reading, and the state at the lane's start

**Summary.** Read the intern guide in full (section 2.6 and 8.2 are this lane), the two files the lane deletes from,
the CUDA check, and the six tests the brief names. Measured the starting state.

**Prompt Context** (the task, quoted once — later steps refer to it):

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). … Your ticket is
> IRWB-111. This is a **domain deletion lane**, in one session of up to three hours. …
>
> ## Your task: lane 3D', Tix's side tables deleted and the CUDA verdict keyed by host (guide sections 2.6 and 8.2,
> the deletion half only)
> 1. **The manifest side table** (`src/tensor/cuda-source.ts:184-188`, `:906`): delete `manifests` and
>    `emittedKernels`; `runCudaBatch`'s `kernels` becomes required (`cuda-runtime.ts:120-126`), with a clear error
>    if absent. Every caller in `src/` already passes them. Port the tests that rely on the table or the fallback
>    (`terms-gpu.test.mjs:87`, `plans.test.mjs:297`, `:318`, `:321`, `fusion.test.mjs:322`, `:334`) to the manifest
>    `emitScheduleProgram` returns, keeping what they assert.
> 2. **The per-host checkers and the host in the verdict key** (`src/tensor/index.ts:164-176`; guide finding 18):
>    today `checkerFor(host)` keeps one checked lowering per host, but all share the profile string, and the CUDA
>    spec's `subjectKey` is `[subject.revision, profile]` (`cuda-contract.ts:351`), so a verdict decided on one host
>    is replayed for another. Make the batch function take the host from the options it is given, let the default
>    checker serve every host, put the host into `subjectKey` (and into whatever else keys a CUDA verdict), and
>    delete `checkerFor` and `checkers`.
>    **Not in scope** (deferred with 3R): the schedule memo as a query, the gate's references as a query.
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your tests:** `runCudaBatch` without `kernels` throws the clear error; a CPU test that two hosts give two
>   different verdict keys for one subject (no GPU needed: test the key, or the spec's `subjectKey`); the ported
>   tests pass on CPU (`plans.test.mjs`, `fusion.test.mjs`); the GPU files you change (`terms-gpu.test.mjs`) are left
>   for the coordinator to run.
> - **Your numbers:** exported names in `src/framework` before and after (`node --test
>   tests/framework/c0-laws.test.mjs` prints it; 377 at `p3-base`), and lines of `src/framework` + `src/typed` +
>   `src/tensor` before and after (42,109 at `p3-base`). …
> - **The baselines:** … prints `no differences`. … This lane must not change them: the CUDA sources and
>   `optimizeTix` revisions stay identical.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`,
>   `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean …

**What I did.** Built (`npm run build`) and measured the pre-state; ran every `tests/tensor/*.test.mjs` except the
`*-gpu` ones; ran the IRWB-039 baselines check.

```
exported names in src/framework: 377
42109          (lines: src/framework + src/typed + src/tensor)
tests/tensor: chain 6, corpus 6, cuda-outcome 1, cuda 7, evidence 5, fma 8, fusion 15, language 5,
              lowering 6, passes 7, plans 6, r3-tix-in-plans 1, schedule 7, split-k 9, split-width 3,
              staged-choice 3, terms 3, tolerance 8 — all pass, 0 fail
node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check
  no differences from .../various/baselines/main.json
  timing: inline on attention 0.562 -> 2.971 ms per application
```

**Why.** The brief's acceptance is measured against these numbers, and the baselines are the oracle: a green run
before the change means a red one after it is mine.

**What worked.** Everything, first try. The build is incremental and quick; the tensor CPU suite is about 40 s in
total; the baselines check is 3 m 28 s of wall time (mostly the `speed` pipeline of the largest corpus project).

**What didn't work.** Nothing at this step.

**What I learned.** `tests/tensor` has 19 CPU test files, and the lane's two deletions touch five of them
(`plans`, `fusion`, `lowering`, `chain`, `cuda`), which is more than the brief's list: the extra ones matter because
the definition versions and the transformation's ports change, and five of the six CUDA tests build their own
`createCudaLowering(profile, engine)` with an opaque profile string.

**What was tricky.** Deciding where the host can come from at all: `checkerFor` exists because the differential's
spec, `subjectKey` and `decide` are built once per `createCudaLowering` call, so the host has to reach the spec
through the run, and the only channel the manager gives a check is its ports. Step 2 is that decision.

**What warrants a second pair of eyes.** Nothing yet.

**Code review instructions.** Nothing to review in this step; it records the base numbers.

## Step 1: probe — can a string input port carry the host into `subjectKey` and `decide`?

**Summary.** Before designing around it, tested the one mechanism this lane depends on: a scalar input port bound
from a transformation's inputs to a differential invariant's ports, read by `subjectKey` and `decide` through the
manager. `scripts/01-probe-string-port.mjs`, output in `scripts/01-probe-string-port.out.txt`.

**What I did.** Wrote a probe on the framework's own `labs/expressions` IR (a rewrite transformation whose `ensures`
is a differential with a `host: Host` port and a `subjectKey` that records it), and asked it five questions:
does the manager accept the port; does `subjectKey` see the host; does `decide` see it; does a repeat on a known host
replay; and what does the manager do with a port value of `undefined`, `''`, or a missing port.

**Why.** The guide's finding 18 says what is wrong; nothing says whether the fix is expressible in today's
contracts. A probe is cheaper than a design that turns out not to compile.

**What worked.** All of it:

```
OK   the manager accepts a string input port bound to an invariant port
OK   subjectKey sees the host: ["gpu-a","gpu-a","gpu-a","gpu-b","gpu-b","gpu-b"]
OK   decide sees the host in its inputs: ["gpu-a","gpu-b"]
OK   decide sees exactly the declared ports: ["candidate","host","origin"]
OK   a third check on a known host replays instead of deciding again: 0 new decides
OK   runDifferential (the direct path) hands the port to subjectKey too: [["9c1ae7fc…","gpu-c"], …]
OK   an undefined port value is refused before the check: refused: IR data cannot contain undefined
OK   an empty string port value is accepted: accepted
OK   a missing port is refused: refused: Port names do not match contract
```

**What didn't work.** Two probe bugs of my own, both fixed in place: the script's `dist/` imports were one `..` short
(`Cannot find module '…/ttmp/2026/dist/framework/contracts/index.js'` — the scripts directory is six levels below the
repository root, as IRWB-108's probes resolve it), and I passed the differential's *invariant* object to
`runDifferential`, which takes the *spec* (`TypeError: spec.cases is not a function`; `differentialSpec(invariant)`
is the bridge).

**What I learned.** Three things the design leans on: a port value must be canonical JSON (`immutable` refuses
`undefined` inside the inputs record), so an absent host must be a value and not an absence; the manager refuses a
port the caller leaves out (`Port names do not match contract`), so the port cannot be optional; and a verdict on
one port value is replayed for that value only, which is exactly the key the CUDA spec needs.

**What was tricky.** `immutable` runs on the transformation's inputs before the invariant sees anything, and its
message (`IR data cannot contain undefined`) does not say which port. Accepting the empty string is therefore also
the design's way of saying "absent", not only a convenience.

**What warrants a second pair of eyes.** Nothing: the probe's claims are the framework's documented behaviour and
the output is committed beside it.

**Code review instructions.** Run `node ttmp/2026/11/28/IRWB-111--*/scripts/01-probe-string-port.mjs` after
`npm run build`; compare with the committed `.out.txt`.

## Step 2: the design note

**Summary.** Wrote `design-doc/01-design-note-…md` before changing any source, and committed it alone.

**What I did.** Fixed the design: the manifest table deleted and `kernels` required; the host as one input port on
`tensor.lower-cuda` and `tensor.cuda-meaning`, read by `subjectKey` (verdict key) and by `decide` (the batch's
options); `checkers`/`checkerFor` deleted; `tensor.cuda-meaning` 2 → 3 and `tensor.lower-cuda` 4 → 5. Recorded the
alternatives it beats (a checker per host with the host in the `profile` string; an optional port; `null` for the
absent host; leaving the versions; recovering the manifest by parsing the source), the ported tests with what each
keeps, and the missing framework concept (a check's environment, section 6 of the note).

**Why.** The brief requires a design note committed before the code; and the two decisions that could reasonably go
another way (D1, D3) are the ones a reviewer will ask about.

**What worked.** The probe made D1 a statement of fact rather than a hope.

**What didn't work.** Nothing.

**What I learned.** The port has a real cost the note states: the host is not a semantic input of the lowering, yet
it appears in the transformation's declared inputs and in every execution record's `inputs`. The framework has no
other place for it; the note says so and lists the framework concept under "Later" rather than building it outside
this lane's scope.

**What was tricky.** D3 (moving two versions) touches one test outside the brief's list,
`tests/tensor/lowering.test.mjs:64` (`assert.equal(contract.version, '4')`). The alternative is not to move them;
nothing breaks today, because each CUDA check makes its own manager. I moved them because a definition's version is
the only content name it has, and 3C-1's rule will depend on that being true.

**What warrants a second pair of eyes.** D3, and D1's cost (the host in the transformation's ports).

**Code review instructions.** Read `design-doc/01-…md` sections 3 (decisions), 4 (tests) and 6 (the missing concept)
first; then the diff of `src/tensor/cuda-contract.ts`.

## Step 3: the manifest side table deleted, and `runCudaBatch`'s manifest required

**Summary.** Deleted `manifests` and `emittedKernels` from `cuda-source.ts` (with the `sha256` import they alone
used) and the fallback in `runCudaBatch`, whose `kernels` is now a required field of a required options object.

**What I did.** `cuda-source.ts`: the two-line comment, `const manifests`, `emittedKernels` and `manifests.set(...)`
gone (7 lines). `cuda-runtime.ts`: `import { type CudaKernel }`, `options` required, `kernels` required, and one
error before anything runs:

```ts
// a JavaScript caller may pass no options at all (a TypeScript one cannot: `kernels` is required)
const kernels = (options as { kernels?: readonly CudaKernel[] } | undefined)?.kernels;
if (!kernels)
  throw Error("runCudaBatch needs the CUDA program's manifest: pass the kernels emitScheduleProgram returns");
```

**Why.** Guide finding 15: nothing in `src/` reads the table — every caller passes `kernels` — and a content-keyed
map with no bound, keyed by `sha256` of a text that any caller could produce, is the kind of table phase 3 deletes.

**What worked.** The build was clean immediately; `tsc` found no caller that had relied on the optional field. Only
`tests/tensor/plans.test.mjs` and `terms-gpu.test.mjs` call `runCudaBatch` without `kernels`, which is the brief's
list.

**What didn't work.** Nothing at this step. (The test port came later, in step 5.)

**What I learned.** `emittedKernels` was `src/`-dead but test-alive for one reason: `cudaSource` returns the source
string alone, so a test that wants the manifest of what it printed had only the text to go on. The honest fix for
tests is `lowerTixCuda(...).artifact.value` or `emitScheduleProgram(...)`, which carry source and manifest together.

**What was tricky.** The error message. The old one ("No manifest for this CUDA source: pass its kernels") described
a lookup that no longer exists; the new one names the value to pass and where it comes from.

**What warrants a second pair of eyes.** Whether requiring the whole `options` object (not only its `kernels` field)
is too strict an API change. No caller in `src/` is affected and no caller in `tests/` wanted the default.

**Code review instructions.** `git show` of `src/tensor/cuda-source.ts` and `src/tensor/cuda-runtime.ts` in commit
`57eeb02`; check that the throw precedes `encodeCudaCases` and the temp-directory write.

## Step 4: the host as a port, `checkers`/`checkerFor` deleted

**Summary.** Made the GPU host an input port of `tensor.lower-cuda` and of `tensor.cuda-meaning`, read it in
`subjectKey` and in the batch options, and replaced `checkerFor(options?.host)` with the module's one checker. Moved
`tensor.cuda-meaning` 2 → 3 and `tensor.lower-cuda` 4 → 5.

**What I did.** In `cuda-contract.ts`: `const CudaHost = defineType<string>({ id: 'tensor.cuda-host', … })` with
`''` documented as the runner's default; `inputs` and `ports` gain `host: CudaHost`; the contract's `ensures`
bindings gain `host`; `bind` supplies `host: params.host ?? ''`; `CudaLoweringParams` gains `readonly host?: string`;
`subjectKey` is `JSON.stringify([subject.revision, profile, host])`; `decide` passes `...(host ? { host } : {})` to
`executeBatch`; `verify` picks `host` out of its options and puts it in the params; `check`'s options type gains
`host?: string`. In `index.ts`: `runCudaUnit` calls `checkCudaLowering.certify(...)`, and `checkers`, `checkerFor`
and the `createCudaLowering` import are gone.

**Why.** Guide finding 18: every per-host checker carried the same profile string, so `[subject.revision, profile]`
was equal for every host and a verdict decided on one host was replayed for another. A checker per host was also a
second unbounded table of definition objects, which is what this lane deletes elsewhere.

**What worked.** The port travels exactly as probe 01 said it would: `immutable` accepts the string, the manager
binds it, and both `subjectKey` and `decide` see it.

**What didn't work.** The first build compiled but every tensor test died at import:

```
node --test tests/tensor/chain.test.mjs
Error: Missing invariant binding host
    at defineTransformation (.../dist/framework/contracts/definitions.js:120:31)
    at createCudaLowering (.../dist/tensor/cuda-contract.js:287:22)
  ℹ pass 0    ℹ fail 1        (chain, cuda, lowering and staged-choice all the same)
```

I had added the port to the invariant and to the transformation's `inputs` but not the `host` binding in the
contract's `ensures`. `defineTransformation` checks that every invariant port is bound, so the failure is a
definition error at module load, not a check failure. One line fixed it
(`host: { from: 'inputs', port: 'host' }`), and `chain`, `cuda`, `staged-choice`, `evidence` and `passes` went green.

`lowering.test.mjs` then failed on exactly the assertion the design note predicted:
`AssertionError: '5' !== '4'` at `tests/tensor/lowering.test.mjs:63`. Updated to `'5'`, with a new assertion that
`contract.inputs.host.id === 'tensor.cuda-host'`.

**What I learned.** A v6 transformation's port list is checked against every invariant it ensures, so a new port is a
three-place change (the invariant's ports, the transformation's inputs, the binding). The error is good: it names the
port.

**What was tricky.** `host` is not a semantic input of the lowering — it changes nothing about the unit — and it now
appears in the transformation's declared inputs and in every execution record's `inputs`. That is the cost of using
the only channel a check has; the note's section 6 records the framework concept that would replace it.

**What warrants a second pair of eyes.** The version moves (D3 in the note) and that cost.

**Code review instructions.** `src/tensor/cuda-contract.ts` in commit `57eeb02`: the six changed regions are the
type, the ports, `subjectKey`, `decide`, `bind` and `verify`. Then `src/tensor/index.ts`'s `runCudaUnit`.

## Step 5: the ported tests, and a new CPU test for the key

**Summary.** Ported the five table-dependent assertions to the manifest the emitter returns, added
`tests/tensor/cuda-host.test.mjs`, and checked that the new test fails on the old verdict key.

**What I did.** `plans.test.mjs`: `emittedKernels(cudaSource(...))` became `emitScheduleProgram(...)` plus
`assert.equal(source, emitted.source)` — the claim ("the manifest belongs to the source `cudaSource` prints") is now
made by identity, which is stronger than a hash lookup; `assert.equal(emittedKernels('some other text'), undefined)`
deleted (there is no table to refuse foreign text); the refusal test now expects
`/needs the CUDA program's manifest/`. `fusion.test.mjs`: `lowerTixCuda(program, 'softmax').artifact.value` carries
source and manifest together, and the two plain lowerings take their manifests from the same object.
`terms-gpu.test.mjs` (GPU, not run here): `runCudaBatch(source, fn, [{ x }], { gate, kernels })` with
`kernels` from `lowerTixCuda(features, 'inside').artifact.value`.

New `tests/tensor/cuda-host.test.mjs`, three tests: the spec's `subjectKey` gives three parts and differs by host
(and `''` is a host of its own); one checker serves two hosts, the second host's batch is really sent and its
disagreement reported, a known host replays without asking the engine, and the default host is asked once of its
own; `certify` — the path `runCudaUnit` takes — is told the host and passes it on.

**Why.** The brief's acceptance: the ported tests must keep what they assert, and the two-host key must be pinned on
CPU.

**What worked.** After two of my own bugs in the test file:

```
TypeError: Cannot read properties of undefined (reading 'id')  — at differentialSpec
    (I passed `lowering.obligations.ensures[0].invariant`; the invariant is one level deeper:
     `lowering.obligations.ensures[0].ensures[0].invariant`)
TypeError: Cannot read properties of undefined (reading 'revision')  — at Object.subjectKey
    (`memoKeys` passes `inputs` including the subject port; my `inputs` record had no `subject`)
```

and Prettier reformatted two files, all 19 CPU tensor files pass, 109 tests.

**What I learned.** `subjectKey(subject, kase, inputs)` receives the subject twice — as an argument and as
`inputs[spec.subject]` — and the CUDA spec reads the second. Worth knowing for 3B, which rewrites this function.

**What was tricky.** Proving the new tests fail without the fix while forbidden to `git stash`: I edited the
*compiled* `dist/tensor/cuda-contract.js` back to the old key (`[subject.revision, profile]`), ran the file, and
got `pass 0 fail 3`; restored it from a copy and got `pass 3 fail 0`. `dist/` is git-ignored, so this touched no
source.

**What warrants a second pair of eyes.** Nothing: the tests are new and their failure on the old key is recorded.

**Code review instructions.** Read `tests/tensor/cuda-host.test.mjs` and ask of each assertion: does it fail before
this lane? (The three do.) Then diff `plans.test.mjs`'s manifest test against its old form.

## Step 6: measures, and the suites

**Summary.** `npm run check` clean, every CPU suite green, the baselines print `no differences`, the numbers
recorded.

```
npm run check                                    clean (tsc --noEmit)
tests/framework/*.test.mjs (CPU)                 pass 246  fail 0
tests/typed/*.test.mjs                           pass 271  fail 0
tests/workbench/*.test.mjs                       pass 35   fail 0
tests/stdlib/*.test.mjs                          pass 93   fail 0
tests/tensor/*.test.mjs (except *-gpu)           pass 109  fail 0   (19 files, one new)
02-baselines.mjs check                           no differences from …/baselines/main.json
                                                 timing: inline on attention 0.562 -> 0.728 ms per application
exported names in src/framework: 377             (unchanged; this lane touches no framework file)
lines: framework 12,389 + typed 24,396 + tensor 5,336 = 42,121   (was 42,109; tensor was 5,324)
```

**Why.** The lane's acceptance.

**What worked.** Everything on the first full run of the suites. The baselines check takes about 3.5 minutes.

**What didn't work.** `npm run format:check` reports six files in `src/` that this lane does not touch (they were
unformatted before it): `src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`,
`src/typed/evaluate.ts`, `src/typed/ir.ts`, `src/typed/model.ts`. The four files I changed are Prettier-clean, and so
are the two test files I reformatted.

Also my commit message was mangled once: `git commit -m "… \`emittedKernels\` …"` with double quotes let bash run the
backticked names as commands (`/bin/bash: line 1: emittedKernels: command not found`). Recovered with
`git commit --amend -F <file>`.

**What I learned.** +12 lines, all in `src/tensor`: the deletion is about 21 lines, the port and its comments about
33. That is inside the guide's −10 to +20 estimate for 3D, and it is four fifths comment, which is what a deletion
lane that also adds a declaration looks like.

**What was tricky.** Nothing.

**What warrants a second pair of eyes.** The six pre-existing Prettier warnings are not mine, but a reviewer should
know that `npm run format:check` is not green on this branch for reasons that predate the lane.

**Code review instructions.** Re-run the block above; `tests/tensor/terms-gpu.test.mjs` is the only GPU file this
lane changes and it is the coordinator's to run.
