# Diary

## Step 1: Establish scope and measurement approach

Read the consolidation guide sections 1–4 and 7 and selected parser-based symbol resolution for the census. Created the ticket and wrote the design before writing scripts.

### Prompt Context
**User prompt (verbatim):** “Your task: lane 0B, the usage census (design doc sections 3.4 and 7.2) ... Measure by imports, with the TypeScript parser ... Write the tables into your report, and the raw data as JSON in your ticket. Your scripts must be re-runnable.” The complete authored request is the conversation's preceding user message.
**Assistant interpretation:** Measure framework and stdlib usage without changing source, and run the specified acceptance checks.
**Inferred user intent:** Give deletion lanes reproducible, precise evidence.

### What I did
- Read the guide, docmgr and diary instructions; created IRWB-080 with docmgr.
- Probed `node -e "const ts=require('typescript'); console.log(ts.version, typeof ts.createProgram)"`: `5.9.3 function`.
- Wrote the measurement design.

### Why
- Symbol resolution follows re-exports and avoids word-match false positives.

### What worked
- The TypeScript parser is installed and docmgr created the requested dated ticket.

### What didn't work
- `cat AGENTS.md` returned `cat: AGENTS.md: No such file or directory`; the user-supplied global instructions apply.

### What I learned
- The earlier counts were explicitly upper bounds on use, taken before later merges.

### What was tricky
- Static usage and runtime use are different claims, especially for namespace or computed access.

### What warrants a second pair of eyes
- Whether symbol aliases and namespace access are attributed to the intended definition.

### Code review instructions
- Read `design-doc/01-measurement-design.md`, then review the script and its emitted locations.
