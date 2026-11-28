---
Title: 'Diary: IRWB-077-A, T10 split-K and parallel reductions'
Ticket: IRWB-077-A
Status: active
Topics:
    - tensor
    - gpu
    - research
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Chronological record of the T10 Opus cell: reading, design, probes, changes, measurements, commits."
LastUpdated: 2026-11-28T14:20:00-05:00
WhatFor: "Reviewing IRWB-077-A step by step."
WhenToUse: "Reading how the cell reached its results."
---

# Diary: IRWB-077-A

## Step 1: reading, ticket, probe 01, design note

I read the IRWB-074 intern guide in full and the tensor sources the lane touches (`model.ts`, `evaluate.ts`,
`ir.ts`, `passes.ts`, `contract.ts`, `fusion.ts`, `schedule.ts`, `strategy.ts`, `cuda-source.ts`,
`cuda-contraction.ts`, `cuda-contract.ts`, `cuda-runtime.ts`, `index.ts`), T6's bench harness and the baselines
script. Then I created the ticket, ran one probe, and wrote the design note before changing any code.

### Prompt Context

The task (the brief, `various/prompts/r6-t10/claude/IRWB-077-A.md` under IRWB-039), quoted in its central part:

> Your task: T10, split-K and parallel reductions (BACKLOG T10). `split-sum` reassociates a sum explicitly, checked
> under tolerance; since round 5 the tolerance can be the derived bound … A split-K GEMM is a split-sum program
> lowered with one block per partial sum; a warp-parallel tree reduction is a nested split. … Write your `split-k`
> pass (any width, nested splits for tree reductions) in its own module under `src/tensor/` … The question: can the
> lowering choose block- and warp-level parallel reductions from the split structure alone, stay exact against the
> split program, and how much do attention's skinny GEMMs (1024×64×1024) and the row reductions gain? … Behind an
> option or a new strategy entry: today's lowering and its CUDA source stay as they are. Measure: GPU time
> (`--timed`, T6's harness and the timing protocol) on the skinny GEMMs and on the row reductions … against today's
> kernels and cuBLAS; whether both relations hold on every corpus program.

### What I did

- `docmgr ticket create-ticket --ticket IRWB-077-A …` created
  `ttmp/2026/11/28/IRWB-077-A--t10-split-k-and-parallel-reductions-on-the-gpu-exact-against-the-split-program/`.
- Probe 01 (`scripts/01-probe-split-rows.mjs 32`) builds softmax with `s`'s sum split by width 32 by hand and prints
  the fused kernel that today's lowering emits.
- Wrote `design-doc/01-design-note-split-k-and-parallel-reductions.md`.

### Why

The brief assumes nested splits for trees. Before designing, I checked whether today's extents can state one, and
what the existing emitter already does with a split row.

### What worked

Probe 01 shows that today's block mode stages the split sum's terms (the chunk partials) with all threads and
folds them in order on thread 0. It is already a two-phase parallel reduction, exact by construction. The row
reductions therefore need only the split itself.

### What didn't work

A nested split cannot be written. Splitting the lane axis needs `min(C, K − C·s)` as a `dim`, and splitting the
chunk axis needs `ceil(K/C)`. Neither is an affine form over shapes, which `ir.ts` (`checkForm(e.dim, shapes)`)
requires. The brief's "nested splits for tree reductions" therefore needs a model change this lane does not own.

### What I learned

- `max` is exact under any association (IEEE `maximum` is a semilattice join with NaN absorbing and −0 < +0), so a
  split max can be an `exact` pass.
- The corpus check cases have extents ≤ 11, so wide splits have one chunk per case. Exactness evidence needs small
  widths too.

### What was tricky

Deciding how the chunk axis appears in the schedule IR. Treating it as a batch dim of phase 1 keeps
`accumulationViolation` unchanged. A fifth dim would need a new legality rule.

### What warrants a second pair of eyes

The claim that treating the chunk as a batch dim is sound. The program's inner sums are independent fresh
accumulators, and the fold is a separate, serial phase that the emitter builds.

### Code review instructions

Read the design note §2 and §3. Run probe 01 after `npm run build`.

## Step 2: the split-k pass, the split schedule strategy, the two-phase emitter

I wrote the code the design note describes, in one pass over five files, and built it.

### What I did

- `src/tensor/split-k.ts` (new): `splitKPass` (`tensor.split-k`, tolerance) and `splitMaxPass` (`tensor.split-max`,
  exact), params `{ width, statements? }`. The rewrite is a `TermRule` (`lhs: reduce:<op>(body)`, a guard for one
  `dim` axis, and a right-hand side that substitutes `k := C·s + l`), matched with `indexRules`/`firstMatch` from
  `src/stdlib/term`, as `SPLIT_SUM` is. The obligation is `tixMeaning` from `passes.ts`. A named statement whose
  reduction is already split raises an error, and so does a width that is not a positive integer.
- `schedule.ts`: `contractionForm(s, members, { split })` accepts `sum(c in blocks) sum(l in tail(c)) X*Y`, with the
  chunk axis added to `dims.b` and the lane as `dims.r`. `ContractionKernel.split = { chunk, fold: 'serial' }`,
  `KernelLoops.split`, and `contractionOf`/`loopsEligible`/`loopsPass` read the flag. Without it, every path is
  as before.
- `strategy.ts`: `chooseFusion`/`chooseLoops` take `{ split }`. Two new decision algorithms are added to the
  registry, with the plan `splitSchedulePlan` (`tix.schedule.split`) and `scheduleSplitFunction`.
- `cuda-contraction.ts`: for a split kernel, phase 1 stores `partial[blockIdx.z][m][n]`, with the lane extent
  computed after the batch decode. A `<name>_fold` kernel adds the partials in chunk order from `+0` and runs the
  members. The host gets a partial buffer, skips phase 1 when there is no chunk, and launches both kernels. Non-split
  strings are unchanged. The accumulation line is not touched.
- `split-lowering.ts` (new): `lowerSplitCuda`, `checkSplitLowering` (today's `tensor.lower-cuda` with this unit
  supplied) and `runSplitCuda`.

### Why

These are the design note's §3.1–3.4. Treating the chunk as a batch dim lets `accumulationViolation` judge phase 1
unchanged.

### What worked

`npm run build` was clean on the first try (2 min of wall time on the loaded machine). Prettier had been clean on
all four touched files before, so the diffs are mine only.

### What didn't work

Nothing at this step.

### What I learned

`kernelWriter` already returns `bound`, so the contraction writer only needed it in its type.

### What was tricky

The non-split strings had to stay byte-identical: `extent_r` is printed in the same line as before unless the
kernel is split, and the `o<p>` aliases are filtered to output axes (a no-op without a split).

### What warrants a second pair of eyes

The flat indices: phase 1 writes at `blockIdx.z = flat(batch…, chunk)` and phase 2 reads at `fb * chunks + s`.
Both are row-major with the chunk fastest, which is correct only because the chunk is the last entry of `dims.b`.
Validation requires this (`Invalid split contraction`).

### Code review instructions

`git show b3eae0c -- src/tensor`. Start at `contractionForm`/`splitOf` in `schedule.ts`, then at the `split` branches
in `cuda-contraction.ts`.

## Step 3: plants, the corpus relations, the baselines

### What I did

- `scripts/04-plants.mjs 3`: plants in the fold of matmul split by 3, checked by `checkCudaLowering` with the planted
  unit.
- `scripts/03-corpus-relations.mjs 2,3,32,256`: both relations on six programs × four widths. Output in
  `scripts/03-corpus-relations.out.jsonl`.
- The baselines check, after the build.

### What worked

- Plants (output in the run log above): `reversed-fold` and `swapped-chunks` (chunks 1 and 2 exchanged) were
  rejected, at `[0,0]` with `shapeValues [7,7,7]`, `signed` stream, variant 1. The unplanted unit was accepted.
- Corpus: all 24 rows have the split accepted against the origin (split-k under `running`, and split-max exact
  where there is a max: softmax, attention) and the lowering `exact`. conv2d is unchanged (a three-axis sum).
- Baselines: `No differences from …/baselines/main.json` (the informational inline timing was 0.562 → 6.403 ms on
  the loaded machine).

### What didn't work

- The first corpus run sent all 24 GPU checks at once. sshd on the GPU machine dropped most of them:
  `cuda-remote: ssh copy: Connection closed by 100.117.186.55 port 22; attempt 5/6` and
  `kex_exchange_identification: read: Connection reset by peer`. These are transport failures reported as
  `CUDA evidence unavailable`, not verdicts. The script now awaits one check at a time.
- Three of my first plants were accepted, correctly: they were equivalent programs.
  - Phase 2 starting from its first partial: a partial starts at `+0`, so it is never `−0`, and `0 + p = p`.
  - Swapping chunks 0 and 1: `(0 + p0) + p1 = p1 + p0`.
  - `leaf-start`, both phases starting without `+0` (phase 1 accumulator `−0.0f`): the tile padding adds `+0`
    products after the real terms, so `−0 + (+0) = +0` normalizes every chunk that is not a multiple of BK = 8.
    A chunk with a multiple of 8 lanes, all of whose products are `−0`, would show it, but the zero stream
    (`i % 2 ? −0 : 0`) gives alternating product signs whenever N is even, and the case sizes never pair an odd N
    with a full 8-lane chunk.

### What I learned

The CUDA check's `zero` stream catches a missing `+0` start only where no padding follows. That limits the check
(`contract.ts` cases, not this lane's file), and the report records it.

### What warrants a second pair of eyes

The `leaf-start` escape above: an input stream with all products `−0` along a full chunk would close it.

### Code review instructions

`node scripts/04-plants.mjs 3` and `node scripts/03-corpus-relations.mjs 2,3,32,256` (correctness runs, no lock).

## Step 4: tests, the feature fixture, first timing

### What I did

- `tests/tensor/split-k.test.mjs` (7 tests, CPU only) and `tests/tensor/split-k-gpu.test.mjs` (2 tests, for the
  coordinator's GPU run; I checked only its syntax with `node --check` and ran the same checks through scripts
  03, 04 and 06).
- `scripts/06-features-relations.mjs 2,3`: T6's feature fixture (batched, transposed, epilogue, shifted, after,
  chain). All 12 rows are `exact`, including the batched contraction (batch × chunk flattening) and the epilogues.
- `scripts/05-bench.mjs --variants attention-out:256`: T6's protocol, sides alternating, 5 calls, median, under
  `--timed`.

### What worked

attention-out at width 256 (4 chunks): today 0.0469 ms, split 0.0300 ms (the launch rule picks variant 2),
cuBLAS 0.0216 ms (T6's figure). The variants: v0 (scalar) 0.0967, v1 0.0405, v2 0.0301, v3 0.0383. Every split
side, all four forced variants included, gives the same output words (one digest `f1f3e17c42ac`), and today's
lowering of the split program (`split-today`, scalar fallback) gives the same words in 0.0967 ms.

### What didn't work

Two test expectations were wrong on the first run. The parser names the axis `k` as `i2`, so the ids are
`i2/chunk`, `i2/lane`. And a split sum has two reductions, so today's form refuses it with "it does not have
exactly one reduction", not the `split-sum` message. I fixed the expectations, not the code.

### Code review instructions

`node --test tests/tensor/split-k.test.mjs`.
