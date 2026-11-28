---
Title: Diary
Ticket: IRWB-081-C
Status: active
Topics:
    - compiler
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T16:29:06.508795914-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## 1. Choose the experiment

The two reference backend implementations use different observations for selection. Sharing their summaries would obscure that difference.

**Prompt Context.** “can a function check, a differential and a v6 contract definition all be one `Check` without losing what the analysis manager records today (executions, their checks, the correspondence requirement)?” The requested evidence includes both chains, the coordinator's laws, r0 timings, the CPU suites and byte-identical baselines.

**What I did.** Read the consolidation guide, the law fixtures, backend checks and the runner's deferred verification. Created the ticket and design. Probed Node (v24.18.0), docmgr's path template and offline dependency installation (six packages installed).
**Why.** The existing runner owns correspondence restriction and publication.
**What worked.** Existing manager verification supports deferCommit.
**What didn't work.** `rg ... src/typed/backend/validate-selection.ts` reported “No such file or directory”. The module is select-check.ts.
**What I learned.** Tix defaults to fixed tolerance. The certificate must name whichever rule actually ran.
**What was tricky.** The strategy index already exports attempt with a different signature.
**What warrants a second pair of eyes.** The transaction boundary around the selected intermediate.
**Code review instructions.** Compare the design with runTransformation's ensures and publication phases.
