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
