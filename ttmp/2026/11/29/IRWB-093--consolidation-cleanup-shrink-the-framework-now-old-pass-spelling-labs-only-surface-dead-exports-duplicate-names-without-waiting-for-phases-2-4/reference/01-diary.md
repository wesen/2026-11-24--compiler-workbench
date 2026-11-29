---
Title: Diary
Ticket: IRWB-093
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
Summary: ""
LastUpdated: 2026-11-29T10:21:44.499560463-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Goal

<!-- What is the purpose of this reference document? -->

## Context

<!-- Provide background context needed to use this reference -->

## Quick Reference

<!-- Provide copy/paste-ready content, API contracts, or quick-look tables -->

## Usage Examples

<!-- Show how to use this reference in practice -->

## Related

<!-- Link to related documents or resources -->

## Step 1: why the framework can shrink now; the cleanup's design and lanes

### Prompt Context
> "can we shrink the framework already? or are phase 2-4 necessary first?"

> "ok, then cleanup now."

### What I did
- **The census on the merged branch:** I ran a copy of IRWB-080's census script (`scripts/01-census.mjs`, writing into this ticket's `various/` so IRWB-080's evidence is not overwritten). The classification is in the design's section 2.
- **The design doc** (`design-doc/01-…`):
  - which of phase 5's deletions are independent of phases 2–4 (the old pass spelling, the labs-only contract surface, the six unused plan node kinds, dead exports, duplicate names, the shims), and which are not (the bridge and `run`, the compatibility views, the caches and memos, the hand compositions);
  - a protected list: phase 2's inputs, and tests-only names that test real behaviour;
  - rules, four lanes with disjoint source files, and the cells.
- **Usage measured before the briefs:**
  - the old spelling has 1 source caller (`tensor/index.ts:76`), 2 tools, and about 107 test mentions in 27 files;
  - the transaction path, effects and objectives are used only by labs and tests;
  - `analysis-manager.ts` is 2,143 lines.
- **Briefs:** `IRWB-039/scripts/27-write-briefs-k.py`, launcher `28-launch-k.sh`, base `k-base`.

  | Lane | Ticket | Cells |
  |---|---|---|
  | K1, the old spelling | IRWB-094 | Sol medium; GLM high |
  | K2, the labs-only contract surface | IRWB-095 | Opus |
  | K3, the interpreter as a handler table, without the six kinds | IRWB-096 | Astra medium |
  | K4, dead exports, duplicate names, shims | IRWB-097 | GLM high; DeepSeek xhigh |

### Why
- **Delete before phases 2–4 only what nothing still has to replace.** The other half of phase 5 is the payoff of phases 2 and 3 and stays there.
- **Disjoint source files per lane;** test files may conflict, and I resolve those at merge.
