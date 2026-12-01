---
Title: Diary
Ticket: IRWB-122
Status: active
Topics:
    - compiler
    - tensor
    - gpu
    - framework
    - autotuning
    - performance
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T05:24:57.967181894-05:00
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

## Step 1: round 7 begins; two clients, T7 first; a guide for each before any lane

Phase 5 closed at `p5-done` (IRWB-113, steps 7–8). Design §14.4 stops consolidating: round 7's clients pull in the deferred work. The user asked what comes next, considered a third language (I suggested a small relational query language as the test of domain independence) against T7, T12 and B2. I recommended T7 first and the query language second, because the query language's cost-based plan choice is a second user of the `choose` that T7 has to build. The user chose both.

### Prompt Context
> "what do you think is most interesting? adding new languages maybe? i remember you said something about a query language and oother things"

> "or the things you suggested above? T7 T12 etc..."

> "what's T7?"

> "ok, buid both. Create docmgr ticket and design documents if necessary, then impement, commit at appropriate intervals and keep a detailed diary as you work (using the diary format from the skill)"

### What I did
- **Two tickets.** IRWB-122 (this one): T7, autotuning Tix schedules by measured GPU cost, with `choose` and `bind` on the chain and evidence for a measured comparison. IRWB-123: Q1, a relational query language on the framework, with bag equality as a relation and cost-based plan choice through `choose`. Two new topics in the vocabulary: `autotuning`, `query`.
- **A guide for each before any lane,** written by an Opus guide writer, as in phases 1–5. Every earlier guide changed the scope of several lanes.

### Why this order and split
- **T7's guide owns the framework additions** (`choose`, `bind`, evidence for "A is faster than B", cached measurements). Q1's guide states what it needs from them as requirements and designs only its own domain and the bag relation. The two guides are written in parallel; I reconcile the framework interface between them before briefing lanes.
- **Framework first, theory-grounded** (standing rule): each addition must be domain-independent and come from standard theory: statistical comparison of noisy timings; relational algebra with bag semantics; cost-based plan selection.
- **The GPU is exclusive.** Only T7's guide writer may run GPU work, one job at a time.
