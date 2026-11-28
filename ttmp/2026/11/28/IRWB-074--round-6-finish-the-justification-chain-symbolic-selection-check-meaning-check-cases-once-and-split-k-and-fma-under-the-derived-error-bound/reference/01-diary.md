---
Title: Diary
Ticket: IRWB-074
Status: active
Topics:
    - verification
    - tensor
    - gpu
    - research
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T13:39:16.249530977-05:00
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

## Step 1: round 6 opened: ticket, guide delegated, briefs, launcher; one incident of my own

Round 6 covers the user's items 1 and 2: finishing the justification chain, then split-K and FMA under the derived bound. I created the ticket, delegated the guide to a fork, and wrote the briefs and a launcher for the Codex cells. Writing the brief generator, I let the shell execute four backtick-quoted words as commands, two of them `pkill -f` and `killall`. Neither had an argument, and both did nothing.

### Prompt Context
**User prompts (verbatim):**
- "ok, do 1, 2, then : - the tensor stages (split-K, FMA, autotuning, tensor cores), all now unblocked by the error bound; - specializing Candela (B2)."
- Earlier: "cut down on fable, you can use sol / astra if needed".

**Assistant interpretation:** Round 6 is 1 (symbolic selection check; meaning-check cost, F45 and F46) and 2 (T10 split-K, T11 FMA). Round 7 is T7 autotuning, T12 tensor cores and B2. Cells are Opus plus Codex Sol or Astra at low effort, with no Fable.

### What I did
- `docmgr ticket create-ticket --ticket IRWB-074 …`, with the guide and diary documents and 8 tasks. A fork writes the guide; another fork writes the round 5 vault report.
- `scripts/17-write-briefs-r6.py` writes the briefs, config keys `r6-<lane>-config-key.json`, and wrappers for the Opus cells, listed in `r6-claude-cells.tsv`. Every brief now says to write the design note before code and never to kill processes by name or pattern.

  | Lane | Ticket | Cells |
  |---|---|---|
  | J1 symbolic selection check | IRWB-075 | Opus (A), Sol low (B) |
  | J2 meaning-check cost, F45 and F46 | IRWB-076 | Astra low |
  | T10 split-K and parallel reductions | IRWB-077 | Opus (A), Sol low (B) |
  | T11 checked FMA contraction | IRWB-078 | Opus (A), Astra low (B) |

- `scripts/18-launch-r6-codex.sh` copies the earlier launcher with `BASE=r6-base`, and gives the GPU lanes' Codex cells network access (`CODEX_EXTRA="-c sandbox_workspace_write.network_access=true"`), because ssh to bling needs it in the sandbox.
- **The GPU is shared by T10 and T11:** `tools/cuda-remote.mjs --timed` already takes an exclusive `flock` (`~/irwb-cuda/.gpu.lock`) on the GPU machine, so timing runs serialize and correctness runs may overlap. Both briefs say to time only under `--timed`.

### What didn't work
- I wrote `17-write-briefs-r6.py` through an **unquoted** heredoc, so that `$G` would expand to the guide path. Two strings in it held plain backticks, and the shell executed their contents as command substitutions. The output:
  ```text
  pkill: no matching criteria specified
  Usage: killall [OPTION]... [--] NAME...
  (eval):1: permission denied: tools/cuda-remote.mjs
  (eval):1: command not found: --timed
  ```
  - `pkill` with no pattern and `killall` with no name kill nothing; both only printed their errors. No process was affected.
  - Effect on the file: the strings `(\`pkill -f\`, \`killall\`)`, `` `tools/cuda-remote.mjs` `` and `` `--timed` `` became empty.
  - Fix: I repaired the three strings through a quoted heredoc and regenerated the briefs. I checked that no `(, )`, `` `` `` or emptied phrases remain, and that every brief names `pkill -f`, `--timed` and `tools/cuda-remote.mjs`.

### What I learned
- Any heredoc that writes a program must be quoted (`<<'EOF'`), with values passed by argument or environment. I used `\`` escapes for most backticks and missed two strings. The same unquoted-heredoc mistake caused the IRWB-064 anchor failure in step 2 of that ticket. From now on, generator scripts are written with quoted heredocs only.
