---
Title: Diary
Ticket: IRWB-075-B
Status: active
Topics:
    - verification
    - research
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T14:01:50.324786422-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Read the guide and choose the validation boundary

I read the round 6 guide, inspected selector tiling and both lowering entry points, and created the ticket with docmgr.

**Prompt Context**

> **The question:** can selection be validated exactly per run, by symbolic evaluation per block (translation validation, Necula), and how much does it cost?
> - Evaluate each `typed.blocks` block and the machine code selected for it symbolically into terms over the same inputs (the block's live-in values and memory), and compare them up to the RV32 bit-vector semantics: normalize both with the term library (`src/stdlib/term`) and the decision procedures round 5 added (`src/typed/rules/decide.ts`: polynomial normal forms over Z/2^32, shift congruence), with memory as a sequence of loads and stores.
> - Where the comparison cannot decide (a construct the normal forms do not cover), say so: the result is *inconclusive*, and the sampled check stays as the fallback for that block. Report the share of blocks decided.
> - A bug is located to the first instruction whose term differs.
> - **Normal forms over terms:** `polynomial` in `decide.ts` reads rule patterns (`Pat | Tpl`), not arbitrary terms, so you need a term-generic version (domain-independent parts in `src/stdlib/term`).
> - **Range facts are premises:** selection drops division-by-zero and overflow tests where value ranges prove them unnecessary, so the check is exact *relative to those facts*: record them as the check's premises (which analysis, which fact), not as silent assumptions.

**What I did.** Ran `node -v`, probed `docmgr ticket create-ticket --help`, then created the ticket and two documents.

**Why.** The pass runner already has the needed publication gate and analysis needs.

**What worked.** Node reported v24.18.0. Docmgr accepted the fixed date path template.

**What didn't work.** No failed commands.

**What I learned.** Prologue code precedes block labels and can define constant homes used later.

**What was tricky.** Instruction provenance can locate a mismatch but cannot be a premise for equality.

**What warrants a second pair of eyes.** The distinction between unequal normal forms and a proved error.

**Code review instructions.** Start with the sibling design note and the selection contract in steps.ts.
