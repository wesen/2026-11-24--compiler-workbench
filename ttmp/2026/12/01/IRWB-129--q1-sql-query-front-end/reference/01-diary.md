---
Title: Diary
Ticket: IRWB-129
Status: active
Topics:
    - compiler
    - ir
    - query
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T06:10:38.696722042-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1. Read the brief and create the ticket

I read Q1 §§1–2, 3.1–3.2, 4–5 and the decision table, the coordinator's D6 entry, and Q0's model, validator and report before designing the front end.

### Prompt Context

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-123 (Q1)). Your step is one of them.
>
> Your ticket is IRWB-129. This is a **new-domain front-end lane**, in one session of up to four hours. Create your ticket with docmgr under `ttmp/2026/12/01/`. **Read the intern guide first:** `ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/design-doc/01-q1-intern-guide-a-relational-query-language.md` is Q1's intern guide (a relational query language, `src/query/`): read sections 1–2, section 3 for the parts your lane builds, section 4 (lanes, file ownership, waves) and section 5 (findings) in full; the decisions D1–D10 of its section 7 are taken as recommended there, with D6 (b): a plan view in the workbench in wave 3 (the coordinator's diary, `ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/reference/01-diary.md` step 2); its probes are in `ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/scripts/` (run them, do not edit them). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-122 and IRWB-123 tickets (their guides and probes). **A new domain must not change Typed's or Tix's behaviour:** the baselines must print `no differences`.
>
> ## Your task: lane Q-A, the front end (Q1 guide section 3.1 and section 4.1 "Q-A"; decisions D1, D2, D4)
> **Round 7, wave 1** runs six lanes at once (T7: 7A, 7M, 7C-1; Q1: Q-FW, Q-A, Q-B); they share only `src/framework/index.ts`, where each lane adds exactly the names it exports or imports, one per line (the public-API test requires every barrel name to be imported somewhere outside the framework, or used by a domain test, so add a name only together with its first importer or its test, and say which). Q0 (IRWB-124) has merged: `src/query/model.ts` and `src/query/ir.ts` are the types you produce; read them and its report first, and do not change them (report a needed change instead). Create `src/query/parser.ts` (the subset of 3.1: `CREATE TABLE`, `STATS`, `QUERY … AS SELECT …`; positions on every error), `src/query/bind.ts` (scopes and aliases; column ids `alias.column`; types and nullability under three-valued NULL (D2); `GROUP BY` validity; `HAVING` above the aggregate; `ORDER BY` by output name or expression with 3.1's tie-breaking keys appended, and `LIMIT` only under `ORDER BY` (D4); node ids `n1, n2, …` in post-order; statistics defaults), `src/query/print.ts` (the algebra tree of 2.3 for the logical IR), and `corpus/query/{shop,uni,graph}/main.sql` (about ten queries each, covering every construct of 3.1, the worked example of 2.3 among them). Every plan you build must pass `ir.ts`'s validator. Tests `tests/query/parser.test.mjs` and `bind.test.mjs` (the corpus plans printed and compared with expected trees; the binder's errors: unknown table, unknown column, ambiguous column, ungrouped column, aggregate in `WHERE`, `LIMIT` without `ORDER BY`).
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your tests:** as above.
> - **Your numbers:** framework declarations and the public barrel's size (`node --test tests/framework/c0-laws.test.mjs` prints both) and lines of `src/query` (and of any framework file you touch), before and after. Every test you add listed with what it checks.
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. A new domain cannot change them; run the check once at the end.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, `tests/labs/*.test.mjs`, `tests/query/*.test.mjs` (once it exists), and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `src/query/parser.ts`, `bind.ts`, `print.ts`, `corpus/query/`, `tests/query/parser.test.mjs`, `bind.test.mjs` (all new), `src/framework/index.ts` (only names you import). Not `src/query/model.ts`, `ir.ts`.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-129:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.
> ## Coordinator's note (before launch)
> Q0's report notes that an integral FLOAT literal (`3.0`) is the JavaScript number `3` in `Value`, so a bare literal's type cannot be read from the value. Type literals in the binder from their source spelling and context (the parser sees `3.0`). If a literal's type must be carried in the logical IR (for example for `SELECT 3.0 AS x`, whose output column is FLOAT), report it in your report with the case; do not change `model.ts`. The coordinator decides whether `lit` gains a type.

### What I did

Created IRWB-129 with `docmgr ticket create` and the diary and design with `docmgr doc add`. Checked the toolchain and starting line counts.

### Why

The Q0 validator and shared model define the exact data this lane may emit. Separate parser and binder stages follow the guide and preserve the ability to report positioned name/type errors.

### What worked

Docmgr created the ticket under `2026/12/01`. Node reported v24.18.0. Offline dependency installation succeeded with escalation.

### What didn't work

`npm ci --offline --no-audit --no-fund` failed in the sandbox with `Error: spawnSync …/node_modules/esbuild/bin/esbuild EPERM`. The same command succeeded with escalation and installed six packages.

### What I learned

The validator permits output FLOAT over an inferred INT, but integral float spelling is absent in the IR. No front-end step requires a new framework export.

### What was tricky

Sort and output must retain separate scopes. A sort without DISTINCT can read input columns absent from the visible output.

### What warrants a second pair of eyes

Check sort scope, DISTINCT identity, and the limit of what integral floats can communicate through the fixed model.

### Code review instructions

Read the design beside Q1 §§2.3 and 3.1 and compare it with `src/query/model.ts` and `src/query/ir.ts`.

## Step 2. Commit the design and establish the starting measurements

I committed the design as `8686e35` before creating source code. The starting framework census was 369 declarations and 192 exports. The query sources had 322 lines and the barrel had 304.

### Prompt Context

See step 1. The brief requires before and after measurements and the existing Q1 probes.

### What I did

Ran `npm run build` and `node --test --test-reporter=tap tests/framework/c0-laws.test.mjs`. Ran guide probes 01 through 05 as written from the worktree.

### Why

The census separates the effect of this lane from the starting branch. The probes check which framework concepts are already available and which later lanes need.

### What worked

The escalated census reported 12 passing tests and both counts. Probe 01 found nine missing names, none needed in Q-A. Probe 02 reproduced unknown relation composition. Probe 03 accepted the correct rewrite, rejected the wrong pushdown on 56/200 cases, and composed four correspondence pairs. Probe 04 checked 193,600 cases for its widest sound pushdown and found the NULL counterexample to excluded middle. Probe 05 measured 16×16 ratios of 0.98, 0.93, 0.87, 0.90 and 0.90 across repeated samples, versus 1.71 in the main table.

### What didn't work

The sandboxed `git add` and `git commit` both returned `fatal: Unable to create '…/.git/worktrees/r7-qa-sm-irwb-129/index.lock': Read-only file system`. Escalating the same scoped Git operation succeeded. The sandboxed Node reporter showed one passing file with no named subtests or census, so I repeated with TAP and process spawning enabled.

### What I learned

Q-A can use the existing logical adapter as the origin boundary. None of the guide's framework additions is needed in this lane.

### What was tricky

It would be easy to take the sandboxed one-file summary as test execution even though the required census output was absent.

### What warrants a second pair of eyes

Compare the after census with the same TAP output and verify that the barrel has no diff.

### Code review instructions

Inspect `8686e35` and reproduce the starting census on the corresponding source tree, if needed.

## Step 3. Add the positioned SQL parser

The parser keeps SQL syntax separate from binding. Every source diagnostic, including EOF, has a line and column. Numeric AST literals retain whether the spelling denoted FLOAT.

### Prompt Context

See step 1 and the SQL syntax in the design note.

### What I did

Implemented the lexer and recursive-descent grammar in `src/query/parser.ts`. Added left-associative arithmetic and logical precedence, aggregate calls and wildcard handling, and separate join chains inside comma products.

### Why

The binder can use source positions without reconstructing offsets from IR. Keeping explicit JOIN inside comma groups gives its ON condition exactly its two relation inputs.

### What worked

Prettier and `npm run check` completed after the parser was added. The precedence and literal spelling reached the typed binder through the AST.

### What didn't work

No parser build failure observed at this checkpoint.

### What I learned

Integral and nonintegral FLOAT syntax can both be identified during lexing, even when Number produces a safe integer.

### What was tricky

The lexer distinguishes wildcard and multiplication by parser position and distinguishes line comments from signed arithmetic at the token layer.

### What warrants a second pair of eyes

Review dollar-free integer/floating syntax, EOF, and the source coordinates assigned to malformed input.

### Code review instructions

Start at `tokenize` and `parseQuery`. Run `node --test tests/query/parser.test.mjs` after building.

## Step 4. Bind the query and print algebra trees

This step created the deterministic origin plan. The binder creates group output and aggregate ids before HAVING and ORDER expressions use them. Projection only carries through the input columns read by a non-DISTINCT sort.

### Prompt Context

See step 1 and decisions D1, D2 and D4.

### What I did

Added `bind.ts` and `print.ts`. Checked both the worked example's six nodes and the ordinary and DISTINCT sort shapes. Tested structural substitution for DISTINCT order keys constructed from a selected expression. The sort for `SELECT DISTINCT credits * 2 AS doubled FROM courses ORDER BY (credits * 2) + 1` needs one visible projection column and zero hidden columns.

### Why

DISTINCT applies to the row in its input, so a hidden sorting column could alter multiplicity. Using a selected expression as a sort input preserves equivalence and can avoid recomputation. The logical tree printer reflects original node ids and every key in the actual sort.

### What worked

`npm run build` completed for all three new modules. Binding and artifact validation succeeded for all initial corpus plans.

### What didn't work

Q0's validator infers STRING for a bare NULL SUM argument. A direct `SUM(NULL) + 1` would therefore fail numeric validation. Binding gives this numeric argument the equivalent result `NULL + 0`. For MIN/MAX of bare NULL, keep the aggregate grouping operation and use the constant NULL result.

### What I learned

The fixed model can retain a computed output's FLOAT type while losing the literal's type inside the expression. Expression matching within the binder consults literal spelling before emitting the model.

### What was tricky

Projected ids and aggregate ids can collide with explicit aliases like `n2`. The binder allocates a unique suffix when the candidate id matches an already produced column.

### What warrants a second pair of eyes

Review the DISTINCT sort substitution and consider runtime FLOAT typing in expressions such as `3.0 * a` when `a` is INT.

### Code review instructions

Start at `bindSelect` and compare the projection, aggregation and tie-break order with Q1 §2.3. Run the binder tests after a build.

## Step 5. Exercise the subset on three schemas

The shop, university and graph projects each contain ten queries. The graph and university schemas exercise joins with two through six inputs.

### Prompt Context

See step 1 and Q1 §§3.1 and 6.

### What I did

Added the SQL programs, the two test files and numbered script `01-corpus-trees.mjs`. Ran the script over all artifacts. Inspected the snapshots for projection identity, HAVING placement, alias resolution and all output tie keys.

### Why

The static tree expectations provide end-to-end regression evidence. Direct assertions cover output types, nullability, diagnostics and sort/limit fields that the printer cannot express fully.

### What worked

The fixture script validated 30 plans and confirmed all node ids through a post-order traversal. The revenue query matched the guide's six-node shape and showed all three appended ascending output keys.

### What didn't work

No fixture generation error observed.

### What I learned

The Q0 adapter can create an immutable artifact for the corpus using the ordinary framework entry point.

### What was tricky

Multiple output columns can share display names or ids. Sort binding reports ambiguity for duplicate output names, and the printer falls back to ids if a sort label would be ambiguous.

### What warrants a second pair of eyes

Review the expected trees in `bind.test.mjs` against the SQL and the independently prescribed worked example.

### Code review instructions

Run `node ttmp/2026/12/01/IRWB-129--q1-sql-query-front-end/scripts/01-corpus-trees.mjs` to emit the tree fixtures after building.

## Step 6. Fix test coordinates and the unterminated string edge case

The focused suite found a column offset in a new test expectation. I corrected the expected offsets after counting the SQL prefix. I also made a trailing doubled apostrophe report the opening quote when the token has no closing quote.

### Prompt Context

See step 1. The six binder diagnostics and parser errors must have positions.

### What I did

Ran the query TAP tests with process spawning enabled. Corrected the newly added binder test's column positions and added an unterminated escaped-quote case. Ran the build, focused files, and formatter again.

### Why

The positions are part of the user-facing diagnostics. A trailing doubled apostrophe is an escape, so it must be consumed before testing for a closing quote.

### What worked

`npm run build && node tests/query/bind.test.mjs && node tests/query/parser.test.mjs` passed all 13 new tests.

### What didn't work

`node --test --test-reporter=tap tests/query/*.test.mjs` initially reported `ERR_ASSERTION`, expected `2:25: unknown table missing` and actual `2:26: unknown table missing`. The actual coordinate points at the first character of `missing`. The first Prettier call for the ticket script reported `[error] No files matching the pattern were found: "/scripts/01-corpus-trees.mjs".` The shell variable was unset in that command, so I reran Prettier with the literal path.

### What I learned

The source coordinates are 1-based across the prefix, including the space following AS.

### What was tricky

The regex for literals needs to disallow closing immediately before a second apostrophe. Without that guard, the matcher can backtrack and interpret the first half of an escaped pair as a closing quote.

### What warrants a second pair of eyes

Review the lexer around quote-pair backtracking and the first-character positions in both diagnostic tests.

### Code review instructions

Run `npm run build`, then `node --test tests/query/*.test.mjs`.

## Step 7. Preserve aggregate calls in the origin

I committed the front end as `0654bf2`. On review I kept MIN/MAX of a bare NULL as aggregate calls, with Q0's STRING fallback, so an optimizer can see the original aggregate.

### Prompt Context

See step 1. Checked optimizations start from the bind result, and the binder must produce a validator-compatible origin.

### What I did

Removed the MIN/MAX constant substitution and assigned bare NULL its ordinary default type for these aggregate outputs. Kept the numeric binding for SUM and the independent FLOAT result of AVG. Updated the aggregate test to validate MAX(NULL) directly.

### Why

A local constant fold was unnecessary. Keeping the original operation preserves the plan shape and makes the type preference explicit.

### What worked

After correcting the fallback, `npm run build && node tests/query/bind.test.mjs` passed all ten binder tests. The corpus trees were identical.

### What didn't work

The first `npm run build && node tests/query/bind.test.mjs` after removing the fold failed with `Error: node n4: output type mismatch n2.m`. The binder still used the SUM-specific integer fallback for MAX. The corrected fallback separates SUM from MIN and MAX.

### What I learned

The validator's bare NULL aggregate result falls back to STRING except when COUNT or AVG has its fixed type. SUM needs its numeric input expressed explicitly in the current IR.

### What was tricky

The projected output test only exercises MAX's fallback if the call remains a real aggregate and carries its result id into the output.

### What warrants a second pair of eyes

Confirm NULL aggregate interpretation when Q-B's evaluator integrates and consider a typed literal in the shared IR.

### Code review instructions

Inspect the aggregate branch in `bindSelect` and run the global/grouped aggregate test in `tests/query/bind.test.mjs`.
