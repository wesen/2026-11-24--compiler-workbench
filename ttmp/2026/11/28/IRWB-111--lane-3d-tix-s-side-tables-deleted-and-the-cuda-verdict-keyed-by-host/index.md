---
Title: 'Lane 3D'': Tix''s side tables deleted and the CUDA verdict keyed by host'
Ticket: IRWB-111
Status: complete
Topics:
    - compiler
    - ir
    - typescript
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Lane 3D' of phase 3 (IRWB-108): the deletion half of the Tix memo work. Deleted the manifest side table (`manifests`/`emittedKernels`) and made `runCudaBatch`'s `kernels` required; deleted the per-host checkers by making the GPU host an input port of `tensor.lower-cuda` and `tensor.cuda-meaning`, so the host enters `subjectKey` and the batch options. 377 framework names unchanged, 42,109 -> 42,120 lines, baselines `no differences`, all CPU suites green."
LastUpdated: 2026-11-30T00:00:00-05:00
WhatFor: "Reviewing and merging lane 3D'."
WhenToUse: "At the lane's review; when a later lane needs to know how the CUDA check learns which host it decides for."
---

# Lane 3D': Tix's side tables deleted and the CUDA verdict keyed by host

## Overview

The deletion half of phase 3's lane 3D (IRWB-108 guide, sections 2.6 and 8.2, findings 15 and 18). Two module-level
tables in `src/tensor/` are gone:

- `manifests`/`emittedKernels` (`cuda-source.ts`), a map from `sha256(source)` to the kernel list that nothing in
  `src/` read: `runCudaBatch` now **requires** the manifest its callers already pass.
- `checkers`/`checkerFor` (`index.ts`), one checked lowering per GPU host, every one carrying the same profile
  string — so a verdict decided on one host was replayed for another (`subjectKey` was `[subject.revision,
  profile]`). The host is now an input port of `tensor.lower-cuda` and of `tensor.cuda-meaning`, read by
  `subjectKey` and by the batch options, and one checker serves every host.

Everything else in 3D (the schedule memo and the meaning gate's references as queries) is deferred with lane 3R and
is not in this lane.

Status: **complete**, awaiting review. The GPU test this lane changed (`terms-gpu.test.mjs`) is left for the
coordinator to run.

## Key Links

- [Design note](design-doc/01-design-note-delete-tix-s-manifest-side-table-and-key-the-cuda-verdict-by-host.md)
- [Work diary](reference/01-work-diary.md) (steps 0–6)
- [Report](reference/02-report.md)
- [Probe: a string input port reaches `subjectKey` and `decide`](scripts/01-probe-string-port.mjs) (and its
  `.out.txt`)

## Tasks

See [tasks.md](./tasks.md).

## Changelog

See [changelog.md](./changelog.md).
