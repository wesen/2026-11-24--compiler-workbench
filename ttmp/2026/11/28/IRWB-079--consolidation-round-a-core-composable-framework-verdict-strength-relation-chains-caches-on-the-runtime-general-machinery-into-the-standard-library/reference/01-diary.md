---
Title: Diary
Ticket: IRWB-079
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
    - performance
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Investigation diary of the design agent for the consolidation round: what was read, the three probes, which of the coordinator's six leads the code confirmed, refined or overturned, and what could not be verified."
LastUpdated: 2026-11-28T16:30:00-05:00
WhatFor: "Checking where a claim in the design doc comes from, and what was not checked."
WhenToUse: "Reviewing design-doc/01, or continuing the design after round 6 merges."
---

# Diary

## Goal

This is the working record of the design agent (a Claude Code subagent, Fable 5.2) that wrote `design-doc/01-design-consolidating-around-a-core-composable-framework.md`. It says what was read, what was run, what the code showed, where the agent's first reading was wrong, and which claims in the design rest on source reading only.

No file under `src/` or `tests/` was changed, nothing was committed, and nothing under `.claude/worktrees/` was read or written. The round 6 cells' code was therefore not inspected: everything the design says about J1, J2, T10 and T11 comes from the round 6 guide (IRWB-074), not from their branches.

## Step 1: Reading the process and the plan documents

The task is a design for a consolidation round: find the smallest set of composable concepts that expresses what the two domains do, state their laws, and plan a migration that keeps the baselines byte-identical. I started with the documents the brief names, because they fix the vocabulary (lane, cell, baseline, admission rule) and the constraints the plan has to respect.

### Prompt Context

**User prompt (verbatim):** The brief from the coordinating agent, quoted in full at its first use here:

> You are writing the design for a consolidation round of the IR Workbench, a TypeScript compiler-research repository at /home/manuel/code/wesen/2026-11-24--compiler-workbench (branch research/r5). The goal, in the user's words: "a proper pass on consolidation around a core composable elegant framework". This is design only. Do not change anything under src/ or tests/. The round runs after round 6 (currently in progress in other worktrees) merges. [...] The coordinator's leads, to verify and to challenge. These are hypotheses from a quick survey, not conclusions. [...] 1. General machinery inside domains [...] 2. "Inconclusive" verdicts handled ad hoc [...] 3. No relation composition along chains [...] 4. Caches outside the core runtime [...] 5. Duplicates [...] 6. Overlapping concepts [...]

The elisions are the brief's lists of what exists, what to read, the required contents of the design, the form and the rules; they are not reproduced because the brief is the coordinator's and is in the coordinator's session. The only words of the user in it are "a proper pass on consolidation around a core composable elegant framework".

**Assistant interpretation:** Write one design document (8,000–12,000 words, intern-guide style) with an inventory, a proposed core with laws and an API sketch, a standard-library rule, a phased migration split into agent lanes, and risks and decisions; keep this diary; verify the six leads against the code.

**Inferred user intent:** Fewer concepts, each used by both domains, with general machinery in the library and the end-to-end claim of a compilation readable from records. The user's standing rules (framework first, grounded in theory, two clients before admission) apply to every proposal.

### What I did
- Read `ttmp/2026/11/27/IRWB-039--*/design-doc/01-*.md` and `reference/02-handoff.md` in full.
- Read `BACKLOG.md` sections 3 and 4 (F1–F51, M1–M6).
- Read the round 6 guide, `ttmp/2026/11/28/IRWB-074--*/design-doc/01-*.md`, in full (573 lines).
- Read the headings of the two vault reports of 2026-11-28, and in full: round 5 §4.5, §4.6, §5.6, §9; v7 §8. Read the playbook's §1 (policy), §2 (brief), §4 (which agent), §5, §6.
- Read `/home/manuel/.claude/skills/textbook-authoring/SKILL.md`, the diary skill and its investigation format, and the design-guide writing guidance the textbook skill points to.

### Why
- The handoff's "standing rules" and the playbook's working rules decide how a lane must be shaped (a test that must flip, a baseline that must not move, disjoint files), so the migration plan had to be written against them.

### What worked
- The round 5 report's §4.6 and §9 list framework concepts the R-A cells asked for (the step's correspondence in `EnsuresContext`, relational equality of correspondences, a backward trace, "the input specification as part of a check"). These are independent evidence for two of the proposed concepts and are cited in the design.

### What didn't work
- No failures in this step.

### What I learned
- The library's admission rule ("a named algorithm or law, two clients, an executable test", `src/stdlib/index.ts:1-9`) is stricter than the brief's "two uses in different domains or different lanes": the brief counts two lanes of one domain. The design states which reading each proposed move satisfies.
- F27 (v7 phase 1) *made* `optimizeTix` run a strategy plan on purpose. Lead 5's "builds a strategy plan just to run passes in order" therefore questions an earlier decision, not an accident.

### What was tricky to build
- N/A (reading).

### What warrants a second pair of eyes
- I read the vault reports selectively (headings, then five sections). A finding in a section I skipped could contradict the design.

### What should be done in the future
- N/A.

### Code review instructions
- N/A.

### Technical details
- Working branch `research/r5`, HEAD `d931a3e` when the reading started.

## Step 2: Reading the framework and checking the leads against it

I read the framework's load-bearing modules myself and sent two read-only search agents over the domains to build the mechanism table. The intent was to check each of the coordinator's six leads against code before designing anything. Most of the leads held in a sharper form than stated; two were partly wrong.

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Assistant interpretation:** Verify, overturn or refine the six leads, and look past them.
**Inferred user intent:** A design grounded in what the code does today.

### What I did
- Read in full: `src/framework/core/steps.ts`, `core/types.ts`, `passes/transformation.ts`, `passes/bridge.ts`, `contracts/types.ts`, `contracts/differential.ts`, `contracts/registry.ts`, `src/tensor/index.ts`, `tensor/error-bound.ts`, `tensor/contract.ts`, `typed/rules/decide.ts`, `workbench/checked.ts`, `stdlib/index.ts`, `stdlib/flow/solve-for.ts`.
- Read parts of: `contracts/analysis-manager.ts` (100–360: `separable` and the runtime queries), `ir/correspondence.ts` (1–50, 160–235), `ir/derivation.ts` (1–110), `typed/backend/steps.ts` (925–1131), `tensor/cuda-contract.ts` (300–410), `tensor/passes.ts` (180–263), `tensor/strategy.ts` (150–225), `tensor/schedule.ts` (300–345), `typed/program.ts` (255–345), `typed/project.ts` (120–150), `typed/strategy.ts`, `typed/evaluate.ts` (590–643), `typed/egraph.ts` (1–60), `typed/eqsat.ts` (1–50), `stdlib/term/terms.ts` (1–60), `stdlib/term/types.ts`.
- Listed every `export` of every framework module with `grep`, and counted call sites of each entry point per area.
- Launched two Explore agents (read-only) for the Typed and the tensor/labs/workbench mechanism inventories; their tables were spot-checked against the files above before use (Step 4).

### Why
- A lead from a quick survey can be true of one file and false of the system. Each lead needed the defining file and at least one consumer.

### What worked
- **Lead 2 (verdicts) is partly overturned.** The framework already has a three-valued case verdict (`Decided`, `differential.ts:84`) and an `Assurance` scale (`contracts/types.ts:169`, six values). Every step-limit "inconclusive" in Typed goes through `DifferentialSpec.inconclusive` (`typed/evaluate.ts:621`, `backend/steps.ts:557`, `backend/run.ts:402`, `cases-strong.ts:445`), which is reuse of a framework concept. What is missing is narrower: `CheckResult` is `{ ok: boolean }` (`contracts/types.ts:26`), so the third value is lost at the check boundary; a function `ensures` records no assurance at all; and nothing combines two checks.
- **Lead 5 (two solver result types) is overturned as a duplicate.** `Solution<V>` (`stdlib/flow/solve.ts:47`) is facts per block at entry and exit; `Solution<K, V>` (`solve-for.ts:16`) is values per unknown with a status. They answer different questions. The real inconsistency is how each reports non-termination: `solve` throws `DataflowError('noFixpoint')`, `solveFor` returns `status: 'exhausted'`.
- **Lead 5 (`optimizeTix`) is refined.** `passSequence` (`strategy/builders.ts:115`) has two clients, `typed/strategy.ts:33` and `tensor/index.ts:53`. The duplicate is on the Typed side: `runPipeline` (`typed/project.ts:131-150`) and `TypedProgram.apply` (`typed/program.ts:271-322`) are hand loops over `applyTransformation`, and `typed/strategy.ts` is imported by one test only.
- **Lead 4 (caches) is wider than stated.** Besides `REUSE`, `IN_FLIGHT` and `SPECS`, I found module-level maps in the domains that memoize a definition object per parameter set (five at this point; the Typed inventory of Step 4 raised it to nine), because `ContractRegistry.register` rejects a second object with the same id and version (`registry.ts:9-10`); and three in tensor: `memo` in `tensor/strategy.ts:201`, `manifests` in `tensor/cuda-source.ts:184`, `checkers` in `tensor/index.ts:134`.
- **Lead 3 (relation composition) holds, and the anchor is the missing piece.** `Relation` is the string `'exact' | 'tolerance'` (`passes/transformation.ts:71`). `meaningGate` chooses the reference from that string: `const baseline = relation === 'exact' ? before : origin` (`tensor/contract.ts:172`). The origin reaches the check through an untyped bag (`inputs.origin`), in both domains.

### What didn't work
- My first call-site count used fixed strings and reported `transformation(: typed=0 tensor=0`. That was wrong: the domains write `transformation<Module>({...})` with a type argument. The corrected count (regular expression allowing `<...>`) is typed 6, tensor 3. The first table is not used anywhere in the design.
- The same fixed-string count reported `solve(: typed=3`, which matched `resolve(`. Corrected: Typed calls `solve` once, in `backend/equations.ts`, and reaches it otherwise through `dataflow()`.

### What I learned
- There are two "transformation" definitions, and every checked lowering is written with both: a v6 `TransformationDefinition` (ports, conditions, effects; `contracts/types.ts:135`) and a v7 `Transformation` or `CrossTransformation` (`passes/transformation.ts:123`, `:164`) with the same id, the first listed among the second's `ensures` (`tensor/cuda-contract.ts:318` and `:350`). This was not among the leads.
- Expected outcomes travel as exceptions. A rejection is a thrown `PassError('contractRejected')`; three consumers then recover the verdict from records: `manager.snapshot().executions` in `workbench/checked.ts:73-79` and `tensor/cuda-contract.ts:394`, and `r.contract.execution.checks` in `typed/program.ts:305-313`.
- Staged choice (`LaunchSelect`) is defined in `src/tensor/schedule.ts:96`, not in the framework. The brief lists it among framework concepts.

### What was tricky to build
- N/A (reading).

### What warrants a second pair of eyes
- Whether Typed's `exact` relation is an equivalence. `agrees` treats any two traps as agreeing and a step limit as inconclusive (BACKLOG F8), so "exact" composes only up to that observation. The design's composition law for `exact` assumes an equivalence and says so.

### What should be done in the future
- N/A.

### Code review instructions
- Start with `src/framework/passes/transformation.ts:311-604` (the runner) and `src/framework/contracts/differential.ts:224-251` (`prepare`).

### Technical details
- Name clashes found by `grep -rnE "^export (interface|type|class) (VersionRef|Dependency|Derivation|Pass|TransformationResult)\b" src`: `VersionRef` twice (`ir/types.ts:2`, `contracts/types.ts:3`), `Dependency` twice (`core/records.ts:25`, `contracts/types.ts:192`), `Derivation` twice (`core/types.ts:52`, `ir/derivation.ts:54`), `Pass` twice (`core/types.ts:85`, `passes/transformation.ts:131`), `TransformationResult` twice (`ir/types.ts:177`, `passes/transformation.ts:301`).

## Step 3: Three probes

Three claims carried enough of the argument to deserve a program. All three probes read the built `dist/` or source text only; none needs the GPU, and each runs in under five seconds. `dist/` was current (no file under `src/` newer than `dist/framework/passes/transformation.js`), so no build was run.

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Assistant interpretation:** Probes are allowed in this ticket's `scripts/`, numbered, against `dist/`.
**Inferred user intent:** Claims that carry the design should be checked by running something.

### What I did
- `scripts/01-export-usage.mjs` → `01-export-usage.out.txt`: for every exported name of `src/framework/**` and `src/stdlib/**`, count the files in each area that mention the name as a word.
- `scripts/02-chain-claim.mjs mlp` → `02-chain-claim.out.txt`: `inline`, then `split-sum` through the runner, then the pending CUDA lowering, printing what each result records.
- `scripts/03-verdict-vocabularies.mjs` → `03-verdict-vocabularies.out.txt`: every declared union of string literals in `src/` that contains a verdict, strength or outcome word.

### Why
- Probe 01 turns "what gets deleted" into a count. Probe 02 tests lead 3 on real records. Probe 03 tests lead 2 across the whole tree.

### What worked
- **Probe 01:** 404 exported names in the framework; 58 are mentioned by both domains, 84 by exactly one, 262 by neither. Of the 262, 75 are mentioned by no other file at all and 23 only by tests. `contracts/types.ts`: 45 names, 40 used by neither domain. `strategy/ir.ts`: 46 names, 36 by neither.
- **Probe 02:** the `split-sum` result has `relation: 'tolerance'` and evidence `{ method: 'sampled', invariant: 'tensor.meaning.tolerance', total: 30, agree: 30, inconclusive: 0 }`; no field of the result names the origin revision. The lowering result has `relation: 'exact'` and one pending obligation. `composeCorrespondence(split, lower)` succeeds (8 entries). `optimizeTix` returns `steps: [{ pass, accepted, changed }]` with no evidence and no relation. No export of `framework/passes` has "compose" or "chain" in its name.
- **Probe 03:** 22 distinct vocabularies in 25 declarations, among them `Decided`, `DifferentialEvidence.status`, `Assurance`, the analysis record's `assurance`, `ContractExecution.status`, `ExecutionStatus`, tensor's `Verdict`, the rule verifier's `verdict`, `Strength`, `solveFor`'s `status` and the workbench's `ImageVerdict.status`.

### What didn't work
- Probe 02's first version used `matmul`, where the program that `split-sum` receives *is* the origin. Its line "split result mentions the origin revision outside `before`: true" was therefore meaningless (the two revisions are equal). I changed the probe to run `inline` first on `mlp`, so the origin (`b9c0b911`) and the split's input (`a5ab646c`) differ; the line then prints `false`.

### What I learned
- The tolerance claim's reference exists only as a closure argument: the record of a tolerance step does not say what the result is within tolerance *of*.

### What was tricky to build
- Probe 01 is a word match, so it over-counts uses (a domain that has its own `walk` counts as a user of the framework's `walk`). The "used by neither" figures are therefore lower bounds on unused names, which is the safe direction for a deletion argument. It also cannot see a type that a domain uses only through inference.

### What warrants a second pair of eyes
- Probe 03's regular expression misses unions written across object-type members (for example `CudaRun.lowering` in `tensor/index.ts:111-117` and `PassError`'s codes). The true count is higher than 22.

### What should be done in the future
- Phase 0 of the plan turns probe 01 into a test with an allow-list, so that deletions are checked mechanically.

### Code review instructions
- `node ttmp/2026/11/28/IRWB-079--*/scripts/01-export-usage.mjs`, `node .../02-chain-claim.mjs mlp`, `node .../03-verdict-vocabularies.mjs`, after `npm run -s build`.

### Technical details
- Probe 02 output, abridged: `origin b9c0b911 current (after inline) a5ab646c`; `split-sum relation: tolerance | obligations: [ 'ensures:tix.meaning-gate' ]`; `lower-cuda relation: exact | pending: the unit only; tensor.cuda-meaning runs on the GPU in checkLowering`.

## Step 4: The domain inventories, and what I checked of them

The two search agents returned tables for Typed and for tensor, labs and the workbench. I used them for section 3.2 and 3.3 of the design, after checking the entries the argument depends on. They added several findings I had not seen, and corrected one thing in the brief.

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Assistant interpretation:** "A table of every domain mechanism, showing which framework concept it uses and where it bypasses or duplicates one."
**Inferred user intent:** The inventory is the evidence for the core; it has to be right where it is cited.

### What I did
- Read both agents' reports in full.
- Checked fourteen entries against the source myself: `tensor/contract.ts:37` (`fixedVerdict` has no caller: `grep -rn fixedVerdict src tests tools` gives only its definition), `contract.ts:144` and `:172` and `:180`, `tensor/strategy.ts:201`, `tensor/index.ts:58-71` and `:134`, `tensor/cuda-contract.ts:318`, `:350`, `:394`, `:402`, `typed/backend/regalloc.ts:172-185` (the hand fixpoint), `typed/program.ts:636-647` (the hand tally), `typed/sccp.ts:234-250` (`runPasses`), `typed/evaluate.ts:581` and `:621`, the call-graph definitions at `inline.ts:91`, `mutate.ts:416`, `parts.ts:123`, `passes.ts:978`, and the count of `contractRejected` matches (13 in `src/typed`, `src/tensor`, `src/workbench`; 8 in `src/typed`).

### Why
- A subagent's table is a second-hand reading. The design cites line numbers from it, so the ones that carry a claim were re-read.

### What worked
- All fourteen matched.
- New from the Typed agent: `Program.check`, `compareOn` and `firstDisagreement` are three more hand tallies beside the differential's; `sccp.ts:152` ignores `solveFor`'s status; `frequency.ts` has its own Tarjan SCC and sweep; the facts are computed outside the manager in `backend/compile.ts:377-380`; nine definition memos, not five.
- New from the tensor agent: under `running`, an inconclusive element counts as agreeing (`contract.ts:144`), while "no conclusive case" for a function is a rejection (`:180`); tensor never supplies the differential's `inconclusive` hook, so its evidence always says `inconclusive: 0`; `meaningGate` has no `baselineKey`.
- A stricter count than probe 01, by import statement: 204 of 384 framework names are imported by nobody outside `src/framework`.

### What didn't work
- Both agents reported that no framework `select` for staged choice exists; the brief lists "a launch-time `select` (staged choice)" under the framework. I confirmed it: `LaunchSelect` is `src/tensor/schedule.ts:96`. The design says so in section 3.1.
- My own regular expression for call sites missed `dataflow<TypedBlocks, ReadonlySet<number>, FnContext>(` because of the nested angle brackets, and reported that Typed does not call `dataflow`. It does, three times (`analyses.ts:365`, `:422`, `:579`). The per-area counts from that expression are not used in the design.

### What I learned
- The step-limit path is the place where Typed *does* reuse the framework concept, and the tolerance path is where Tix does not. The lead "inconclusive is ad hoc in four Typed files" had it the wrong way round for three of the four.

### What was tricky to build
- N/A.

### What warrants a second pair of eyes
- The Typed agent did not open `select.ts`, `encode.ts` or `regalloc.ts` beyond the lines it cites. Mechanisms inside the selector that duplicate a library function would not be in the table.
- The two "unused" counts differ (262 of 404 by word, 204 of 384 by import) because they count different things: mine includes names used only inside the framework, the agent's excludes re-exported library names. Neither is a census; lane 0B is.

### What should be done in the future
- Lane 0B (the census) before any deletion.

### Code review instructions
- Compare section 3.2 and 3.3 of the design with the files in their second column.

### Technical details
- Sizes at `d931a3e`: `src/framework` 11,639 lines, `src/stdlib` 1,788, `src/typed` 25,947, `src/tensor` 4,488.

## Step 5: Writing the design, and the second reading pass

I wrote the design in three parts (inventory; core and library; migration and decisions), then reread it whole as a reader who has only this document. The reread found six things, which were fixed in place.

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Assistant interpretation:** Follow the textbook skill, including its second reading pass.
**Inferred user intent:** A document an intern, or an agent with only a brief, can act on.

### What I did
- Wrote `design-doc/01-design-consolidating-around-a-core-composable-framework.md`.
- Second pass, diagnosis first. Comprehension gaps: (1) the opening's map of sections did not mention section 5; (2) "lane" and "cell" were used in section 7 without a definition; (3) "edit censuses" was jargon for "the number of edit records per pass". Technical corrections: (4) "a counterexample is a proof of failure" is false under Tix's `fixed` tolerance rule, which can reject a correct pass (F15), so the text now restricts it to sound comparisons; (5) the prose said phases 2, 3 and 4 follow phase 1 while the diagram had phase 4 after phase 0, and the diagram is right; (6) two counts were wrong in the draft: "nine sites match the code as a string" (13, eight in Typed) and "seven `defineTransformation` blocks" (five: `passes.ts:282`, `cases-strong.ts:468`, `run.ts:424`, `steps.ts:523`, `cuda-contract.ts:318`).
- Updated `index.md`, `tasks.md` and `changelog.md` of this ticket.

### Why
- The design makes claims about laws; a law stated loosely is worse than none, so the reread concentrated on sections 4.3, 4.4 and 4.6.

### What worked
- The chain of section 2 carries through the document: its four gaps are the four proposed changes, and its certificate is written out in 4.6.

### What didn't work
- The document is about 12,700 words by `wc -w`, above the brief's 8,000–12,000. `wc` counts table cells and code; I did not cut further, because the inventory tables are the part the brief asks to be complete.

### What I learned
- The relation algebra is small because of a choice the tensor domain already made: every tolerance step is judged against the origin. That makes `within` absorb what comes before it, so composition never adds bounds.

### What was tricky to build
- Deciding the strength of a `fails`. A counterexample proves failure only if the comparison is itself sound, which separates `running` from `fixed`.

### What warrants a second pair of eyes
- Section 4.4's claim that `within ; exact = within` needs the two steps to share an observation. For Tix both are f32 words, with NaN compared as a class in the lowering and treated as inconclusive in the gate. Whether that difference can make the composed claim false for a NaN-producing program was reasoned, not tested.
- Section 4.6's distribution law for `seq` over `orElse` is stated from the theory; no test of the interpreter was written.
- The recommendation on D3 (the e-graph stays) goes against the coordinator's F47.

### What should be done in the future
- After round 6 merges: reread section 7.3 against what the cells built, and re-run the three probes.

### Code review instructions
- Read sections 2, 4.3, 4.4 and 4.6 of the design first; then 7.2 and 9.

### Technical details
- Not run: any suite, the baselines check, any timing. This step changed only files in this ticket.

## Step 6 (coordinator): the file-structure track, the law tests, and phase 0's launch

Steps 1–5 were Fable's, writing the design. From here the coordinator keeps this diary for the round. After explaining the design, I answered the user's question about the large files. They asked: "what large filesl could be split and how, and why are they so big, and do they need to be that big?" Then they asked for it as a ticket update and a launch:

> "ok, create ticket and design doc if you haven't already, or update if you have, and then launch the subagents approprately, commit at appropriate intervals and keep a detailed diary as you work (using the diary format from the skill) (for each subagent too), and write a vault report  write a detailed project report for the obsidian vault as a deep dive technical analysis blog post using a textbook writing style (no analogies, see skill). Commit and push the bsidian vault when done (go-go-parc vault). when they come back"

### What I did
- **Measured the files.** `wc -l` over `src/`: 56,514 lines in 184 files, the ten largest 13,807. Then a parser-based probe, `scripts/04-function-lengths.mjs` (TypeScript's `createSourceFile`, every function-like node with a body). Its output at 120 lines is in `scripts/04-function-lengths.out.txt`.
  - Longest functions: `createWb` 1,082 lines, the strategy interpreter's `executeSteps` 737, `select` 728, `runIRLab` 659, `makeProjects` 571, `makeProgramHandle` 474, the runtime's `executeSteps` 446.
  - In `analysis-manager.ts`, the transaction path's `beginFrom` is 362 lines and `verifySteps` 162.
- **Design doc §12, the file-structure track.** Four causes of size (generated data stored as source, one class per layer, factory functions, interpreters with one dispatch), and two rules: delete before splitting, and split early only where it removes an ordering between lanes or the file is data. Six lanes, S1–S6; `select.ts` and `equations.ts` are left alone.
- **Design doc §13, phase 0 as launched.** Section 9's recommendations are the working defaults. Phase 0 depends only on D2 and D9, and phases 1–5 wait until the user has seen the spike.
- **Lane 0A,** `tests/framework/c0-laws.test.mjs`: 10 `todo` tests in the names of the §4.7 sketch, plus one passing test that reports the surface.
  - `all`: Kleene conjunction; weakest strength; associative, commutative and idempotent over every verdict and strength pair and triple.
  - `firstDecided`: stops at the first decided check, and later checks never run.
  - `byParts`: reports counts.
  - `composeRelation`: the five-row table, undefined across observations, associative where defined.
  - The Tix chain: a certificate with the lowering owed.
  - The Typed backend: the same artifact, pairs and evidence in both modes, equal to today's stepped image.
  - The surface: **405** exported names now (Fable's probe said 404 before round 6); target at most 269, as `todo`.
- **Briefs,** `IRWB-039/scripts/19-write-briefs-c0.py`, reusing the helpers of `12-` as `17-` did:
  - 0B census (IRWB-080, Terra low): by imports, five tables, re-runnable scripts.
  - 0C spike (IRWB-081-A Opus, -B Sol low, -C Astra low): additive prototypes; two chains; the "one `Check`" question; flip the law tests it satisfies, adapting only names and paths; the 5% cost gate.
  - S1 (IRWB-082, Terra low): the evidence tables as JSON, the generators' output step only, records proved identical.

  Every brief points at this design doc and asks for its own investigation-format diary. Each also has the rules: design note first, scripts in the ticket's `scripts/`, no broad kills, no background processes left, no `git stash`, no GPU.
- **Launcher** `20-launch-c0-codex.sh`: a copy of `18-` with `BASE=c0-base` and no network access.

### Why
- **A test-first spike:** the law tests come before the spike so that it is judged on the laws, not on its own tests. They are `todo` against the sketch's names, so the spike can rename what's needed and must say so.
- **The lowering left owed:** this keeps the round off the GPU, which nothing else needs now, and exercises the certificate's `unknown` case.
- **S1 now:** it is the only split lane that is pure data with an existing test. The other split lanes wait for the deletions they depend on (§12.2).

### What didn't work
- **zsh word splitting (again):** `$fs` doesn't split in zsh, so suite loops go through `bash -c` (as in IRWB-074 step 2).
- **`--include=*.ts` in zsh:** the glob fails with "no matches found" unless quoted. I used plain `grep -rln` instead.

### What warrants a second pair of eyes
- **The surface count:** my test's regex count (405) and Fable's probe (404) use different methods that agree within the one export round 6 added. The census (0B) gives the exact, import-based number.
- **Provisional names:** the law tests fix the sketch's names (`all`, `firstDecided`, `byParts`, `composeRelation`, `run`, `seq`, `attempt`, `backendChain`). The spike's renames must be reviewed when it is merged.

## Step 7 (coordinator): phase 0 scored, compared and merged (census, S1, spike A)

All five phase 0 cells finished. The four Codex cells (Terra low ×2, Sol low, Astra low) took under two hours; the Opus spike took 48 minutes of agent time. Every cell scored clean on its last commit against `c0-base`:

| Check | Result for every cell |
|---|---|
| Build, `tsc` | clean |
| New format issues | none |
| Baselines | 0 differences |
| Suites | all passing |
| Oracle files touched | none |
| Uncommitted files | none |

No cell left a background process. The only processes that matched were my own `pgrep` shells.

### What I did
- **Scored** the five cells with `BASEREF=c0-base bash 07-score-lanes.sh …`, one at a time.
- **Read the reports:** the census, S1 and the three spikes. The spike comparison table is in design §13.1.
- **Merged** by cherry-pick onto `research/r5`, in the order census (3 commits), S1 (3), spike A (7). No conflicts. B and C were not merged.
- **Checked S1 on the merged branch:** the JSON reaches `dist/typed/rules/`, and the rule tests (`rules`, `guards`, `eqsat`) pass 36/36.
- **Validated** after the spike merge:

  | Check | Result |
  |---|---|
  | Build, `tsc` | clean |
  | typed | 248/248 |
  | framework | 232, plus 1 todo (the phase 5 surface target) |
  | workbench | 31/31 |
  | tensor CPU | 94/94 |
  | stdlib | 70/70 |
  | labs | 67/67 |
  | Baselines | `no differences` |
  | Surface | **448** exported names (405 at `c0-base`; the prototype adds 43) |

- **Design §13.1:** what phase 0 found. It gives the spike comparison and five corrections to section 4: `firstDecided`'s monotonicity order; `all`'s strength on failure; the precondition of the mode law; a bare differential not being recorded; `owed` for external steps only. It also records the fused cost's cause, and the census and S1 results.

### Why A
- **The deciding question:** A is the only cell that answered "can all three obligation forms be one `Check`" with a mechanism, the publication handle, while keeping every record the manager makes. A test proves it.
- **Its numbers are the better ones:** a no-slower stepwise mode (0.90×), and a fused overhead measured with the same checks on both sides (1.25× geometric mean). B and C compared fused against today's validated lowering with different checks (+55% and +60% medians).

### What didn't work
- **The cost gate:** fused mode failed it in all three cells. A's profile puts the cause in representation, not checking: stages become artifacts with completed correspondences. The fix is lane 2A's (lazy correspondence, stages as values). Phase 1 does not depend on it.
- **The surface number moved the wrong way,** 405 → 448. That is expected for an additive spike, but it means phases 1–5 must delete about 180 names to reach the target of 269.

### What warrants a second pair of eyes
- **A's size:** +1,000 lines in `src/framework/`, against B's 382 and C's 420. Lane 1A should take A's mechanism (the publication handle, `contractCheck`) and review whether all of `strategy/chain.ts` is needed before the strategy operators are built in 2A.
- **The census's precision:** it calls itself preliminary. Lane 5C must review its rows before deleting anything by them.

## Step 8 (coordinator): the phase 0 vault report; seven corrections to my records

An Opus agent wrote report 17, about 14,940 words. It traced every number to the cells' own reports, diaries, code and tests, and listed seven disagreements with my records. I checked the one that changes a later lane's scope. `PassLike` is still imported by `src/tensor/index.ts:76`, and `applyPass` by `tools/mutation-score-candela.mjs:33`; grep confirms both. Then I applied all seven:
- **Design §13.2:** stepwise did not pass the gate in B and C (13 of 50 and 23 of 50 projects over 5%); B's rename is `attemptChain`; the old spelling's two remaining callers (lane 5A must port them); A's certificate names the `fixed` bound because it kept `optimizeTix`'s default rule; the project count is 50, not 40.
- **BACKLOG F48 and F51:** they repeated my first leads, which design §3.4 had already corrected (Typed's step-limit inconclusive cases use the hook; the solver types differ in shape; nine entry points). Both are now corrected.
- **Step 7 of this diary:** "fused mode failed it in all three cells" was true but incomplete, for the stepwise reason above.

### What didn't work
- **Over-reading a summary:** my step 7 summary read each cell's cost section only for its headline median, so I missed B's and C's per-project stepwise misses. Next time I'll check a gate per project, the way its brief defined it.
