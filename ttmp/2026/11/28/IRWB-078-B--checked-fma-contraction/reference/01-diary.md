---
Title: Diary
Ticket: IRWB-078-B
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
Summary: ""
LastUpdated: 2026-11-28T14:01:49.326154769-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## 1. Choose the representation

The guide and emitter show that the GEMM schedule reads the product children directly. The flag keeps that schedule usable.

- Prompt Context. “Your task: T11, checked FMA contraction (BACKLOG T11)”
- What I did. Read the intern guide, inspected the model, scalar writer, tile writer and running bound. Probed Node (v24.18.0) and docmgr ticket creation, then created the design and diary.
- Why. The origin gate and the contracted-program bound answer different questions.
- What worked. Docmgr created the requested dated directory.
- What didn't work. `ls -d node_modules dist` reported “No such file or directory” for both. Install lockfile dependencies before building.
- What I learned. The ordinary sum bound counts n−1 additions because its first term is already rounded.
- What was tricky. A fused first term still rounds its product.
- What warrants a second pair of eyes. Gradual underflow and f64 cancellation in the reference.
- Code review instructions. Compare the design with guide sections 8.2–8.5 and the scalar and tiled accumulator paths.
