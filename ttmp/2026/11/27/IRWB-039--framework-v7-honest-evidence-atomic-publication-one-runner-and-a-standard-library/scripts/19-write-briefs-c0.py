#!/usr/bin/env python3
# IRWB-079: consolidation round, phase 0 briefs: 0B census (IRWB-080), 0C spike on the core's types (IRWB-081-A/B/C),
# S1 evidence tables as JSON (IRWB-082). The user, 2026-11-28: "ok, create ticket and design doc if you haven't
# already, or update if you have, and then launch the subagents approprately". Cells: Opus (Agent tool, wrapper) and
# Codex Sol/Astra/Terra low (launcher 20-).
import json, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '12-write-briefs-p4b.py')).read()
src = src[: src.index("terms = brief(")]
ns = {'__file__': os.path.join(here, '12-write-briefs-p4b.py')}
exec(compile(src, '12-write-briefs-p4b.py', 'exec'), ns)
T, P, TK = ns['T'], ns['P'], ns['TK']
DESIGN = 'ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md'
ns['DIARY'] = (ns['DIARY'].replace(ns['GUIDE'], DESIGN)
               .replace('explains the system and this round, including your lane', 'is the design of this consolidation round: read sections 1-4 and 7, and the section your lane names')
               + ' **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket\'s `scripts/`,** numbered (`01-...`). '
               '**Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. '
               'This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file.')
brief = ns['brief']
brief.__globals__['DIARY'] = ns['DIARY']

census = brief('measurement lane (no source changes)', 'two hours', """## Your task: lane 0B, the usage census (design doc sections 3.4 and 7.2)
The design's inventory counted uses of the framework's exports by **word matches** (its probe `scripts/01-export-usage.mjs` in the IRWB-079 ticket), which over-counts. Phases 1 to 5 delete or move code by these counts, so they must be exact. Measure by **imports**, with the TypeScript parser (`typescript` is in `node_modules`), not by text search:

1. **Every exported name of `src/framework/**` and `src/stdlib/**`:** the files that import it (directly, or through a re-export such as `framework/contracts/index.ts`), grouped by area: `src/framework` (other modules), `src/stdlib`, `src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `src/conformance`, `tests/`, `tools/`. A name imported only by tests or only by labs is its own category.
2. **Strategy plan node kinds** (`src/framework/strategy/ir.ts`): which kinds any plan built outside `src/framework/` uses (`src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `tests/`), by the builders called and the literal `kind:` values.
3. **The v6 contract layer** (`src/framework/contracts/`): for each definition category (transformation, invariant, property, analysis, effect, objective, resource) and for `beginTransformation` and the transaction path, its users by area.
4. **The runtime** (`src/framework/core/runtime.ts`): which features (policies, hooks, extensions, `why`, `history`, `alternatives`, `explainCache`, `compare`) are used outside the framework.
5. **Compare** your counts with the design's: section 3.4's "262 of 404 names mentioned by neither domain" and the "six unused node kinds" of section 4.6, and say where they differ.

Write the tables into your report, and the raw data as JSON in your ticket. Your scripts must be re-runnable: the coordinator will run them again at the end of the round.
""", '- **Your evidence:** the five tables; the raw JSON; the comparison with the design; your scripts.',
 'This lane changes no source, so they cannot change.',
 'your ticket only (`ttmp/2026/11/28/IRWB-080-*/`). Nothing under `src/`, `tests/`, `tools/` or `BACKLOG.md`.')

spike = brief('research spike with three cells', 'four hours', """## Your task: lane 0C, the spike on the core's types (design doc sections 4 and 7.2)
The design proposes six concepts: Artifact, Query, Check, Relation, Transformation, Strategy (section 4.1). This spike tries the three new parts on two real chains before anything is migrated: **evidence** (`Verdict`, `Strength`, `Evidence`, `all`, `firstDecided`, `byParts`, section 4.3), **relations with an anchor** (`Relation`, `composeRelation`, section 4.4), and **`seq` with a certificate in two modes** (`run`, `seq`, `attempt`, `stepwise` and `fused`, section 4.6). Three cells work independently on this brief; the coordinator compares them, and the winner's prototype is the start of lanes 1A and 2A.

1. **Prototype the types additively:** new modules `src/framework/check/` and `src/framework/relation.ts`, and the strategy additions in a new file under `src/framework/strategy/`, re-exported from its `index.ts`. Existing code keeps working unchanged; you change no existing behaviour and delete nothing.
2. **Port two chains onto them**, beside today's code:
   - Tix: `inline ; split-sum ; lower-cuda` on `corpus/tensor/mlp`, with the lowering **left owed** (there is no GPU in this round): its certificate names the origin, its relation is `within` at the origin, its evidence is `unknown` with an owed reason.
   - Typed: the four backend steps (`src/typed/backend/steps.ts`) as one term, `backendChain(options)` exported from `src/typed/backend/index.ts`, run in both modes. `stepwise` must give the image of `lowerImageStepped`, and `fused` that of `lowerImageValidated`; both the same composed correspondence pairs and the same evidence. **J1's symbolic selection check** (`selection: 'symbolic'`, round 6) is `byParts` over blocks with `firstDecided(symbolic, sampled)`.
3. **The question to settle with evidence:** can a function check, a differential and a v6 contract definition all be one `Check` without losing what the analysis manager records today (executions, their checks, the correspondence requirement)? Show it on the chains, or show where it breaks.
4. **The law tests** in `tests/framework/c0-laws.test.mjs` (lane 0A) are written as `todo` against the sketch's names (section 4.7). Remove the `todo` option from each test your prototype satisfies. You may adapt **names and import paths** in them, and nothing else; list every change in your report. A law you think is wrong: leave its test as `todo` and argue it in the report.
5. **Measure the cost:** `stepwise` against `lowerImageStepped` and `fused` against `lowerImageValidated`, on every corpus project at r0. The gate is within 5% of today's time; report medians and the method.

**Report:** the API as built, with how it differs from section 4.7 and why; which laws hold, which tests you flipped and every change you made to them; the answer to item 3; the cost table; what lanes 1A and 2A should take from your prototype and what they should not.
""", '- **Your evidence:** the flipped law tests passing; the two chains in tests of your own; the cost table; the design note; the answer to item 3.',
 'This step must not change them: everything is additive, and images, CUDA source and revisions are byte-identical.',
 'new files under `src/framework/check/`, `src/framework/relation.ts`, a new file under `src/framework/strategy/` and its `index.ts` re-export lines, `src/typed/backend/chain.ts` (new) and `src/typed/backend/index.ts` (export lines), a new Tix chain module under `src/tensor/` if you need one, `tests/framework/c0-laws.test.mjs` (only as item 4 allows), and new tests. Not existing behaviour anywhere: no edits to `analysis-manager.ts`, `transformation.ts`, `differential.ts`, `steps.ts` or any other existing source file beyond the re-export lines.')

s1 = brief('mechanical move with a test that already exists', 'ninety minutes', """## Your task: lane S1, the evidence tables as JSON (design doc section 12)
`src/typed/rules/evidence.ts` (2,086 lines) and `src/typed/rules/evidence-algebra.ts` (1,496) are generated verification records ("do not edit by hand"). Each record names a rule, its version and the fingerprint of its canonical data; the tests in `tests/typed/rules.test.mjs`, `guards.test.mjs` and `eqsat.test.mjs` fail when a rule no longer matches its record. They are data stored as TypeScript, which inflates every measure of the source.

1. **Store each table as JSON** next to the rules (for example `src/typed/rules/evidence.json` and `evidence-algebra.json`), and replace each `.ts` file by a small typed loader with the same exports, so `passes.ts`, `rules/algebra.ts`, `rules/listing.ts` and the tests are unchanged or change only their import path. The JSON must reach `dist/` through the build (`npm run build`), and `node tools/build-site.mjs` must still build.
2. **The generators** write JSON from now on: `ttmp/2026/11/25/IRWB-006--*/scripts/04-verify-rules.mjs` and `ttmp/2026/11/28/IRWB-072-B--*/scripts/02-algebra-evidence.mjs`. Change only their output step. Do not re-run the verifier itself (it takes over an hour); convert the existing tables, and show that the records are identical (same keys, same values, by a script).
3. **Report** the line counts of `src/` before and after.
""", '- **Your evidence:** the identity check of the records; the three rule test files passing; line counts before and after.',
 'This step must not change them.',
 '`src/typed/rules/evidence.ts`, `evidence-algebra.ts`, the new JSON files, the importers\' import lines, `tsconfig.json` or the build script only if JSON needs it, and the output step of the two generator scripts named in item 2. Nothing else.')

lanes = [('census', census, [('IRWB-080', 'tl', 'codex')]),
         ('spike', spike, [('IRWB-081-A', 'op', 'claude'), ('IRWB-081-B', 'sl', 'codex'), ('IRWB-081-C', 'al', 'codex')]),
         ('s1', s1, [('IRWB-082', 'tl', 'codex')])]
MODEL = {'op': ('opus', 'default'), 'sl': ('gpt-6.2-sol', 'low'), 'al': ('gpt-6.2-astra', 'low'), 'tl': ('gpt-6.1-terra', 'low')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
cells = []
for name, text, items in lanes:
    assert 'this round is ticket IRWB-059' in text
    text = text.replace('this round is ticket IRWB-059', 'this round is ticket IRWB-079')
    os.makedirs(f'{P}/c0-{name}/claude', exist_ok=True)
    open(f'{P}/c0-{name}/common.md', 'w').write(text)
    key = {}
    for item, cfg, harness in items:
        model, effort = MODEL[cfg]
        open(f'{P}/c0-{name}/{item}.md', 'w').write('')
        rnd = f'c0-{name}-{cfg}'
        key[item] = dict(task=f'c0-{name}', config=cfg, model=model, effort=effort, round=rnd,
                         harness='codex' if harness == 'codex' else 'claude-code-subagent')
        if harness == 'claude':
            branch = f'{rnd}/{item.lower()}'; wt = f'{WT}/{rnd}-{item.lower()}'
            key[item].update(branch=branch, worktree=wt)
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/c0-{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/c0-{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/c0-{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/c0-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
