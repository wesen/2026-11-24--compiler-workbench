---
Title: Diary
Ticket: IRWB-139
Status: active
Topics:
    - compiler
    - framework
    - query
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T09:51:28.238073413-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Establish the lane and baseline

The Q1 adapters expose operator inputs as dependencies and keep module membership as separate relations. The existing site and compiler build in this worktree with the locked dependencies.

**Prompt Context**

> You are working in a git worktree of the IR Workbench repository (TypeScript, Node 24). It compiles two languages on one IR framework (`src/framework/`: `core`, `ir`, `contracts`, `passes`, `dataflow`, `strategy`):
> - **Typed,** a small statically typed language compiled to 32-bit RISC-V (`src/typed/`; the corpus in `corpus/projects/`);
> - **Tix,** an index-notation tensor language compiled to CUDA (`src/tensor/`; its corpus in `corpus/tensor/`).
>
> Every optimization is a checked pass: a meaning contract compares a pass's output with its input on generated cases, and every edit carries a correspondence back to the IR before it. The framework is being refactored in small steps (ticket `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/`, design doc `design-doc/01-...md`; this round is ticket IRWB-123 (Q1)). Your step is one of them.
>
> Your ticket is IRWB-139. This is a **workbench lane**, in one session of up to five hours. Create your ticket with docmgr under `ttmp/2026/12/01/`. **Read the intern guide first:** `ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/design-doc/01-q1-intern-guide-a-relational-query-language.md` is Q1's intern guide (a relational query language, `src/query/`): read sections 1–2, section 3 for the parts your lane builds, section 4 (lanes, file ownership, waves) and section 5 (findings) in full; the decisions D1–D10 of its section 7 are taken as recommended there, with D6 (b): a plan view in the workbench in wave 3 (the coordinator's diary, `ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/reference/01-diary.md` step 2); its probes are in `ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose/scripts/` (run them, do not edit them). Keep a **detailed diary** in your ticket (`reference/01-diary.md`) as you work, one step per significant action (a design decision, a change, a failure and its fix, a measurement, a commit), more often than you commit. Each step has: a short prose summary; Prompt Context (the task, quoted once in step 1); What I did; Why; What worked; What didn't work (exact commands and error text); What I learned; What was tricky; What warrants a second pair of eyes; Code review instructions. Write a short design note before you change code, and end with a report in the ticket. **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket's `scripts/`,** numbered (`01-...`). **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: this lane needs no GPU. **Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-122 and IRWB-123 tickets (their guides and probes). **A new domain must not change Typed's or Tix's behaviour:** the baselines must print `no differences`.
>
> ## Your task: lane Q-W, a generic plan view and a `query` project kind in the workbench (Q1 guide sections 3.9 option (b), 4.1 "Q-W"; decision D6 (b); finding 13)
> **What is merged at your base** (read these reports first): Q1 end to end (guide IRWB-123; lanes Q0, Q-A, Q-B, Q-D, Q-E1, Q-E2 and Q-F): `src/query/index.ts` (Q-F, IRWB-138) gives `compileQuery(source)`, `optimizeQuery(origin, options?)`, `runQuery(physical, query, db)` and `explain(result)`; `tools/query.mjs` is the CLI; the corpus is `corpus/query/{shop,uni,graph,star}/main.sql`. The logical and physical IRs have adapters (`logicalAdapter`, `physicalAdapter`); a certificate has steps (verdict, strength, method, counts), a composed relation, a correspondence and `choices` (`ChoiceRecord`s from `choose`). Read IRWB-138's report and guide sections 3.9 and 5 (finding 13: the workbench has no language abstraction). **Nothing else runs in this wave.** **The view is generic, not a query view.** Add `V.plan` to `site-src/views.js`: it renders any IR artifact through its adapter, with no knowledge of `src/query`: the artifact's entities as a tree built from the adapter's ordered `dependency` relations (roots first; a node reached twice is shown once and referenced), each node labelled by the adapter's `describe` with its attributes (and an estimate column when the artifact supplies one, as a plain attribute); beside it a certificate panel listing each step (pass id, status, verdict, strength, method, counts), the composed relation, and each `ChoiceRecord` (alternatives with their costs, the winner, the comparison's evidence); selecting a node highlights the nodes the correspondence maps it to in the other revision. A view gets its data from a plain function in `src/workbench/` (testable in Node), not from `src/query` imports in `site-src`. Tix's artifacts must be renderable by the same function (a test shows it on one Tix program's schedule artifact), though Tix gets no project kind here.
> **The `query` project kind.** `src/workbench/projects.ts`: `kindOf` gives `.sql` the kind `query`; `src/workbench/workbench.ts`: a project with `.sql` files compiles them with Q-F's `compileQuery` and `optimizeQuery` on the main thread (Q1 is synchronous and small; read how `.typed` projects compile and follow the same events), exposing the origin, each revision and the certificate to the view; a sample result (the first rows of `runQuery` on a generated database) is shown under the plan. Ship the four corpus schemas as built-in projects: `tools/build-site.mjs` includes `corpus/query/<schema>/` (add a minimal `project.json` per schema if the project model needs one; `main.sql` unchanged). Typed's and Candela's views and behaviour are unchanged.
> **Tests:** `tests/workbench/query.test.mjs` (new): the plan-data function on a corpus query's origin and optimized revisions (every entity appears once, children in dependency order, labels from `describe`); the certificate panel's data (steps, relation, choices) equals the certificate's; the correspondence lookup maps a logical join to the physical node implementing it; a Tix schedule artifact renders through the same function; a `.sql` project compiles through the workbench and emits the same events as a `.typed` one. Report the site bundle size (`app.js`) before and after. **The coordinator checks the view in a browser after the merge:** in your report, give the steps to open a query project and the plan view in the built site (`node tools/serve-site.mjs`), and what each panel should show for `star.coast_formats`.
>
> ## Acceptance (all of these, checked on your last commit)
> - **Your tests:** as above, and the workbench suite (35 tests at your base) still passes.
> - **Your numbers:** framework declarations and the public barrel's size (`node --test tests/framework/c0-laws.test.mjs` prints both) and lines of `src/query` (and of any framework file you touch), before and after. Every test you add listed with what it checks.
> - **The baselines:** `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` (after `npm run build`) prints `no differences`. It compares RV32 image hashes, instruction counts and edit records for every corpus project under r0, O2 and `speed`, and the CUDA source and `optimizeTix` revisions for every Tix program. A view must not change them: run the check once at the end.
> - **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, `tests/labs/*.test.mjs`, `tests/query/*.test.mjs` (once it exists), and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.
> - `npm run check` (tsc) is clean, and `node tools/build-site.mjs` builds if you changed `src/framework/`, `src/stdlib/` or `src/workbench/`.
>
> ## Repository facts
> - **Build and test:** build with `npm run build` (`tsc`, into `dist/`). Tests are `node --test tests/<dir>/<name>.test.mjs` and import from `../../dist/...`; on Node 24, pass files, not a bare directory. Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge. Prettier: 110 columns, single quotes; `npm run format:check` covers `src/**/*.ts`; run Prettier on the files you create or change that were formatted before.
> - **Existing tests:** do not weaken an assertion to make your change pass. If an existing test asserts behaviour your step is meant to change, update it and say which test and why in your report.
> - **The coordinator's files are read-only:** never modify anything under `ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/` (its baselines and scripts are the oracle). If the baselines differ, report the differences; do not re-record them.
> - **Scope:** `site-src/views.js`, `site-src/main.js` and `site-src/dsl.js` (only to register the view and the project kind), `src/workbench/projects.ts`, `src/workbench/workbench.ts`, a new `src/workbench/plan.ts` (the view's data function), `src/workbench/index.ts` (exports), `tools/build-site.mjs` (the query corpus as built-in projects), `corpus/query/<schema>/project.json` (new, if needed), `tests/workbench/query.test.mjs` (new), `src/framework/index.ts` (only names you import). Not `src/query/` (report a needed change), not `src/framework/` beyond the barrel, not `src/tensor/`.
> - **Scripts:** put every probe and temporary program you write in your ticket's `scripts/` directory, numbered (`01-name.mjs`), and commit them.
> - **Sandboxed sessions:** a test that spawns `node` can fail with EPERM. Request escalation for that command.
> - **Commits:** commit on your current branch with messages starting `IRWB-139:`, as you go, so that your last commit always holds working code. Do not push.
> - **Never use `git stash`:** every worktree of this repository shares one stash stack with other agents' worktrees. To set work aside, make a temporary commit.
> - **Outside your worktree,** use nothing.
>
> ## Final message
> - the ticket and report paths;
> - what you changed, file by file, in one line each;
> - the acceptance results: your tests, the baselines check output, the suites' pass/fail counts;
> - anything you left out or believe is wrong in the brief;
> - the last commit hash.

**What I did** — Read the Q1 guide, coordinator decision and Q-F report, inspected both adapters, project lifecycle, certificate and dock. Created this ticket using docmgr. Ran all five coordinator probes unmodified and built the base with Node 24.18.0.

**Why** — Record the starting measurements and identify the boundary between language compilation and the view before implementation.

**What worked** — Base app.js measures 3,677,946 bytes. The census reports 393 framework declarations and 202 barrel names. Query TypeScript occupies 6,211 lines. Probe 03 composed four pairs with holds/sampled evidence. Probe 04 found the NULL counterexample.

**What didn't work** — `npm ci --offline` failed with `spawnSync .../node_modules/esbuild/bin/esbuild EPERM`. The approved offline retry installed six packages. `node ttmp/2026/12/01/IRWB-123--*/scripts/02-relations.mjs` stopped with `Error: Pass probe.reverse must declare its relation`. It probes an older framework which still accepted unknown relations. In the sandbox the default test runner reported only one file-level result. `node --test --test-isolation=none tests/framework/c0-laws.test.mjs` exposed both census diagnostics.

**What I learned** — Q-F measures costs per module. A query selector can narrow the plans and sample while preserving the certificate’s module scope.

**What was tricky** — The adapter lists table entities first. Visiting in enumeration order alone would put dependencies before the operators that consume them.

**What warrants a second pair of eyes** — Mapping endpoints when unchanged steps occur, and leaving a SQL project for a Typed one.

**Code review instructions** — Read the sibling design note and compare its forest to the input/reads relations in src/query/ir.ts.

## Step 2 — Inspect a published chain

The design landed in commit 848b938 before implementation. A star module probe established which steps publish artifacts, which choices carry observations and how to show a reproducible sample.

**Prompt Context** — Step 1, the star example and revision correspondence.

**What I did** — Ran scripts/01-inspect-star.mjs on the base build. Compared the CLI seed with successive small-database seeds.

**Why** — A sample containing a row makes the browser check more informative. The singleton lowering choice has no cost measurement.

**What worked** — Origin plus five published revisions. Two choices. Seed 61 first produces a coast_formats row, with format a and units 3.

**What didn't work** — The initial git add and git commit failed with “Unable to create …/index.lock: Read-only file system”. The approved Git retry committed the design. Seed 138 produced zero rows and 30 work.

**What I learned** — The unchanged remove-distinct step has evidence but adds no selectable revision. Top-level step evidence can have counts in its parts.

**What was tricky** — A failed cost comparison can be a proved comparison supporting the incumbent.

**What warrants a second pair of eyes** — Choice costs apply to all ten queries together.

**Code review instructions** — Run the numbered probe and compare its observation values with the certificate table.

## Step 3 — Build the workbench data and SQL project path

The plan projection uses the framework graph and labels, and the project layer assembles SQL in manifest order. A SQL project owns its program through the project handle. Typed kernel operations retain their existing active-program slot.

**Prompt Context** — Step 1, plan data and project events.

**What I did** — Added the ordered traversal, reference rows, evidence projection and two-way trace, then routed SQL builds through the existing source signature, replay cache, overlays and program events. Added query estimates to the display rows and samples in output-column order.

**Why** — Reusing the chain and the source lifecycle avoids a second optimizer or a second event protocol.

**What worked** — npm run check and the initial npm run build succeeded. Both query adapters fit the same row projection.

**What didn't work** — No compiler diagnostic.

**What I learned** — The SQL integration can restrict the forest to the selected query root without encoding query id conventions in the view.

**What was tricky** — Correspondence changes direction when the user selects a node in the right-hand revision.

**What warrants a second pair of eyes** — Open, edit, failed compile and return to a Typed project.

**Code review instructions** — Trace programFor through build and inspect the generic planHistory and planData functions.

## Step 4 — Register the plan and package the corpus

The dock can place and remove a project-specific view through its existing placement API. An SQL file opens in the general editor.

**Prompt Context** — Step 1, site integration and unchanged existing views.

**What I did** — Added the plan, sample and certificate rendering, project picker manifests and the site build inputs. Updated the site test’s exact expected built-in count from 50 to 54.

**Why** — The expected count changes by exactly the four requested projects. Using project metadata lets the picker group them together.

**What worked** — The first integrated site build reports 54 projects and 17 chapters.

**What didn't work** — No build failure at this checkpoint.

**What I learned** — The dock’s narrow layout and desktop layout use different tab lists. Registering the plan with placeView makes it reachable in both.

**What was tricky** — A comparison without an observation needs a blank cost, distinct from a zero cost.

**What warrants a second pair of eyes** — The coordinator’s browser check, especially selecting repeated table references.

**Code review instructions** — Follow the query-star project through projectOpened, then inspect V.plan’s event handler and the selected revision’s trace.

## Step 5 — Verify the data and the project lifecycle

Six tests now cover the projection, certificate, trace, second domain and project lifecycle. The tests exercise both directions of the logical join selection and check the deterministic sample.

**Prompt Context** — Step 1, lane tests and the acceptance gate.

**What I did** — Compared every row with the adapter, every dependency with its ordered siblings and the exposed certificate values with the original. Ran the same open/edit sequence on SQL and Typed and checked manifest ordering and error recovery separately.

**Why** — The view needs a test that would detect silently interchanged join inputs, lost shared references or a stale plan after an edit.

**What worked** — All six tests passed under node --test --test-isolation=none tests/workbench/query.test.mjs.

**What didn't work** — The first run of that command gave “Error: noVendor: typedWasm is not loaded (see vendor/ds-js-os/VENDOR.json and setVendor)”. Importing the existing workbench test helper installed the same front end as the other Typed tests.

**What I learned** — The emitted trace is program/project, files, program/source, with the project id on each payload.

**What was tricky** — The workbench uses a separate snapshot cache for Typed scratch runs. The SQL path can use its ordinary synchronous compiler there.

**What warrants a second pair of eyes** — Per-suite pass and skip totals and the independent Typed/Tix oracle.

**Code review instructions** — Start with tests/workbench/query.test.mjs, then run the ticket’s scripts/02-acceptance.sh from the repository root.

## Step 6 — Run the site and acceptance gates

The seven CPU suites and the oracle completed. Chromium opened the built star project. Commit 3da2bfb contains the working implementation and the six new tests.

**Prompt Context** — Step 1, bundle measurements and post-merge review instructions.

**What I did** — Ran the acceptance script in a private tmux session, inspected each suite log, served the site on loopback and checked the hash route with Chromium. Ran the final workbench suite after registering an empty starter for new SQL files and hiding absent sample and comparison selectors. Stopped the exact site-server PID after the check.

**Why** — Checking the built site catches registration and bundling mistakes that a Node projection test cannot exercise.

**What worked** — Headless Chromium found the physical tree, sample panel, six revisions, the coast_formats option and certificate. All 1,059 eligible tests passed, with three opt-in skips. The single post-build oracle printed “no differences”. Final app.js measured 3,867,823 bytes. The independent census found 393 declarations and 202 public names again.

**What didn't work** — The sandboxed command `chromium-browser --headless --disable-gpu --disable-background-networking --no-first-run --user-data-dir=/tmp/irwb139-plan-check --dump-dom 'http://127.0.0.1:19139/#project-query-star'` returned “internal error, please report: running \"chromium\" failed: cannot track application process”. The approved retry loaded the local site. `npm run format:check` reported “[warn] Code style issues found in 3 files. Run Prettier with --write to fix.” Those files were src/framework/core/data.ts, src/framework/ir/store.ts and src/typed/candela-render.ts. Prettier passes on the touched TypeScript and new test.

**What I learned** — The final example has one row, a/3. The physical implementation of each coast_formats logical join keeps the corresponding entity id across the chain.

**What was tricky** — The estimate chooser ranks the entire module. The displayed sample is scoped to the selected query.

**What warrants a second pair of eyes** — Post-merge browser review of the highlights in both directions, narrow layout and editable source flow.

**Code review instructions** — Follow reference/02-report.md for the browser steps, expected costs, per-test coverage and full suite counts. The report links the oracle and final suite logs.
