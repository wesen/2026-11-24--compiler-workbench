---
Title: Symbolic selection validation
Ticket: IRWB-075-B
Status: active
Topics:
    - verification
    - research
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:01:49.705395085-05:00
WhatFor: ""
WhenToUse: ""
---

# Symbolic selection validation

The input is validated Typed blocks and selected RV32 machine IR for the same program, with the backend's declared analysis views. The experiment is an opt-in selection obligation. Default lowering and emitted code stay unchanged.

Use a shared term signature with modular polynomial normalization, structural operators and ordered memory terms. Syntactic equality alone misses shift and immediate tiles. Compare the block boundary and use instruction provenance for diagnosis. Fall back on the existing differential contract for functions containing unresolved blocks. A whole-program fallback is simpler but repeats work for decided functions.

Recognize control-flow equivalences and checked division guards directly. General symbolic path solving would broaden coverage, but would add a solver and substantially enlarge the trusted implementation. Record range queries that discharge source traps. Treat unmatched normal forms conservatively and seek concrete witnesses where practical. A mismatch of normal forms alone need not imply semantic inequality.

Measure coverage, plant rejection, image identity and isolated check time on the local corpus.

## Later

- Prove constant division magic and loop-based zeroing.
- Extend the block model to the remaining calling-convention and floating-point cases as coverage warrants.
