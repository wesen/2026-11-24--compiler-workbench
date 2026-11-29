---
Title: Diary
Ticket: IRWB-092-A
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T21:38:21.872377043-05:00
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

## Step 1: Read the guide and establish the lane

I read the intern guide and the relevant design references, then inventoried the current matches and outcome type. The consumer wrappers make this more than a direct call substitution.

**Prompt Context:** “Your task: lane 1D, consumers read `Outcome` ... Each site reads `Outcome`. It calls `applyOutcome` or `applyOutcomeSync` and switches on `status`. A real fault still throws.” The full task is the user request in this session.

**What I did:** Created IRWB-092-A and its design, diary and report with docmgr; searched the named paths and inspected the framework outcome and consumers.

**Why:** Establish scope and commit the design before editing code.

**What worked:** The guide confirms the tool and backend sites are in this lane. `Outcome` contains evidence, obligations and the original error.

**What didn't work:** The initial full-guide output was truncated; the named section 8.3 and sections 1–3 were visible.

**What I learned:** Several consumers call wrappers which throw rather than directly applying a transformation; checked lowering also takes an injectable throwing wrapper.

**What was tricky:** Preserving public behavior while exposing the outcome to those consumers.

**What warrants a second pair of eyes:** The wrapper boundary and evidence selection, especially rejected manager contracts.

**Code review instructions:** Read the design note and inspect `src/framework/passes/outcome.ts` and the named call sites.

## Step 2: Commit the design and convert the project pipeline

The design was committed before the implementation. I converted `runPipeline` to inspect the outcome, retaining the previous distinction between contract refusal and a preservation failure.

**Prompt Context:** See step 1.

**What I did:** Committed design as `39b2ddd`; changed `src/typed/project.ts`; formatted it; ran build, two existing tests, and the baseline check.

**Why:** The pipeline directly owns the transformation call and can consume the outcome without changing its public API.

**What worked:** `npm run build`; `node --test tests/typed/project-meta.test.mjs tests/typed/audit.test.mjs` (2 files pass); the baseline script printed `no differences`.

**What didn't work:** Initial commit `git add ... && git commit ...` failed with `fatal: Unable to create .../index.lock: Read-only file system`; an escalated retry succeeded. Initial `npm run check` failed with `Property 'result' does not exist on type ...`; TypeScript did not narrow the combined-status union, so I used the result property guard and rebuilt successfully. An exploratory `rg` with a nonexistent zsh glob failed with `zsh:1: no matches found: tests/typed/*pipeline*`; a directory-wide search worked.

**What I learned:** Rejected preservation and contract failures share status `rejected`; the failing obligation distinguishes the existing behavior. The workbench checked lowering injects a throwing wrapper implemented in `src/typed/backend/compile.ts`, outside the listed scope.

**What was tricky:** A status check alone would swallow a preservation failure that previously threw. The baseline was inadvertently started outside tmux; it completed and left no process running.

**What warrants a second pair of eyes:** The distinction based on obligation verdicts, and how to make the injectable checked lowering expose an outcome within the allowed file boundaries.

**Code review instructions:** Inspect `runPipeline` and compare its old catch with the new branches; run the two typed tests and baseline command above. Remaining consumer sites and their tests are unfinished.
