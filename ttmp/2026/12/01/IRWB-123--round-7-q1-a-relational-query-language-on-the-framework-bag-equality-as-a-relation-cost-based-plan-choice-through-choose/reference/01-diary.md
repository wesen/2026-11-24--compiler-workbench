---
Title: Diary
Ticket: IRWB-123
Status: active
Topics:
    - compiler
    - ir
    - framework
    - query
    - verification
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T05:24:58.767676469-05:00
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

## Step 1: the ticket; the guide writer launched

Round 7's second client (the decision and the user's prompt are in IRWB-122's diary, step 1). This ticket designs and builds a small relational query language on the framework. It is the test of whether the consolidated core is domain-independent: what the language has to reinvent locally is a finding against the framework.

### Prompt Context
> "ok, buid both. Create docmgr ticket and design documents if necessary, then impement, commit at appropriate intervals and keep a detailed diary as you work (using the diary format from the skill)" (context: IRWB-122 diary step 1)

### What I did
- Created IRWB-123 and this diary.
- Launched an Opus guide writer in parallel with T7's. T7's guide owns `choose`/`bind` and measured evidence; this guide states its requirements of them and designs the query domain: its syntax and IR, the reference semantics, the bag relation, the rewrites, lowering, and checking.
