---
Title: Diary
Ticket: IRWB-113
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
LastUpdated: 2026-11-30T16:23:19.464801246-05:00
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

## Step 1: the target dropped, the design revised, the phase 5 ticket; a guide before the briefs

Phase 3 ended with both measures slightly up (IRWB-108 step 4), so the stop rule applied. The user confirmed phase 4 is done and said the 269 target was arbitrary; I recommended dropping the exported-name count as the measure (it can be lowered by unexporting public vocabulary types, and 153 of 378 names are framework-internal wiring) and replacing it with a public barrel and an inventory of duplicate paths, making phase 5 the unification of the three concepts that still have two spellings, and stopping consolidation after it for round 7's clients. The user agreed.

### Prompt Context
> "phase 4 is mostly done, right? phase 5 is about reducing the exports. What do you thinik? the 269 was whatever, just an arbitrary target from a while ago. What wouldl you do ?"

> "ok, update design doc, and implement"

### What I did
- **Design section 14** (IRWB-079, commit `c6fa016`): where the round stands (phases 2–4 as run, with numbers); the measure revised (the public barrel `src/framework/index.ts` with an import test, and duplicate paths: two runners, two result shapes, two ways to state an obligation); phase 5 revised to lanes 5P (barrel), 5B (one runner), 5D (evidence only), 5E (obligations as `Check`s, the five paired v6 contracts, moved from phase 3); after phase 5, stop consolidating and build T7, T12, B2, which pull in the deferred work.
- **IRWB-113** with the guide document and this diary.
- **The guide writer** (Opus) launched against `c6fa016`: the barrel inventory (every framework name each domain imports and from where), the duplicate-path inventory (every spelling, its callers, what each does that the other does not, baseline exposure), the four lanes with files, waves and findings.

### Why
- **The guide first,** as in phases 1–3; each guide changed the scope of several lanes.
- **DeepSeek for specified moves** in the brief's cell matrix: it finished phase 3's 3C-2 in 26 minutes, while GLM timed out on its provider.

## Step 2: the guide's 32 findings; decisions; wave 1 briefed

The guide (Opus, 20,676 words, five probes) inventoried the barrel (186 framework names imported by the domains: 125 by Typed, Tix, the workbench or tools, 61 by labs only; 66 of them through two paths) and the duplicate paths, and found 32 issues, 8 blocking.

### The findings that changed the plan
- **5B cannot delete the plan registries or fold `execute*` into `run`** (finding 1): plans are data with operators the chain lacks (`fork`/`chooseBest`, `repeatUntilStable`, `require`/`binding`). The plan interpreter stays; only the bridge moves onto the chain (5B-3).
- **The oracle uses the framework** (finding 2): the baselines script imports `applyTransformationSync` and answers a `CheckResult`. Both stay: `applyTransformation*` become aliases of a one-step chain (5B-2), and `CheckResult` stays as the input shape of a hand-written check (5D, finding 24). Every brief says so.
- **A one-step chain is not yet its step** (finding 3, probe 03): four fields differ. The unit law (5B-1) comes before the aliases.
- **5P done first would collide with every lane** (finding 4): split into 5P-1 (barrel and tests, wave 1) and 5P-2 (the import rewrite, wave 4).
- **The counting rule double-counts re-exports** (finding 8): replaced by framework declarations plus the barrel's size.
- **5E needs two framework checks first** (findings 11–18): `differentialCheck`, `coverage`, one `tallyOf`, and `byCause` reading the outcome's status (5E-1, then 5E-2).
- **§14.2 missed six concepts with two spellings** (finding 27) and two entry points (finding 28); the guide lists them for the phase's last census.

### Decisions (the guide's recommendations)
5P: split (b), tests import by rule R2, counting rule (b), directory barrels kept. 5B-1 (a), the step's own outcome. 5B-2 (b), `applyTransformation*` kept as throwing aliases, `applyOutcome*` replaced. 5B-3 (ii), the bridge to `strategy/leaves.ts` on the chain. 5B-4 (a), `execute*` stays the plan language's entry. 5E-1 (a), `differentialCheck` beside the spec. 5E-2 (a), a `coverage` check. 5E-4 (a), the claim is the paired contract's id. 5E-5 (a), an unreachable executor is `unknown`.

### Waves (guide section 9)
| Wave | Lane | Ticket | Cell |
|---|---|---|---|
| 1 | 5P-1, the barrel, its test, the counting rule | IRWB-114 | Codex Terra low |
| 1 | 5B-1, the unit law | IRWB-115 | Codex Sol medium |
| 1 | 5E-1, two `Check`s, `onUnavailable`, `tallyOf`, `Ensures` | IRWB-116-A, -B | Opus; Codex Astra medium; blind review |
| 2 | 5E-2, the five paired contracts deleted; 5B-2, the drivers as aliases | — | Opus; Sol medium |
| 3 | 5B-3, the bridge on the chain; 5D, evidence only | — | DeepSeek xhigh; Astra medium |
| 4 | 5P-2, the import rewrite; census and cleanup | — | DeepSeek xhigh; coordinator |

Generator `IRWB-039/scripts/38-write-briefs-p5w1.py`; launcher `39-launch-p5w1.sh`; base `p5-base` on the commit holding these briefs; the Opus cell's worktree made by me at the tag.
