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

## Step 2: Implement and measure the parser census

Implemented a TypeScript compiler API probe, emitted symbol and location evidence, and compared it with the earlier inventory. The initial commit is `7a6166b`.

### Prompt Context
See Step 1. The user requires reproducible import evidence and a comparison with the earlier word counts.

### What I did
- Wrote `scripts/01-census.mjs`; it resolves aliases and maps test imports of `dist` to `src`.
- Generated `reference/02-census.json` and `reference/03-report.md`.
- Started the requested build, baseline, type check, and non-GPU suites.

### Why
- Symbol identities connect barrel imports to definitions; retaining locations makes questionable cases reviewable.

### What worked
- The first successful run found 516 defining symbols, 348 without a domain import, across 328 files.

### What didn't work
- `git add ... && git commit -m 'IRWB-080: design import usage census'` failed with `fatal: Unable to create .../index.lock: Read-only file system`; retrying the same Git operation with escalation succeeded.
- The first `node .../scripts/01-census.mjs` failed with `TypeError: special[name.text].push is not a function` at line 75. Inherited object properties collided with member names; checking `Object.hasOwn` fixed it.

### What I learned
- Six node kinds unused by the domains are not necessarily unused in tests or labs. Literal `kind` values can be unrelated to strategy nodes.

### What was tricky
- JavaScript tests reference built JS whereas the census must identify source declarations. The resolver substitutes source paths for dist paths.

### What warrants a second pair of eyes
- Verify dynamic imports and computed namespace accesses before using absence as deletion evidence; member-name candidates require receiver checks.

### Code review instructions
- Run `node ttmp/2026/11/28/IRWB-080--import-usage-census/scripts/01-census.mjs`, inspect JSON and report against representative imports and call sites.
