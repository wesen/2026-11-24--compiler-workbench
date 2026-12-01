#!/usr/bin/env python3
# IRWB-113: phase 5, wave 4: 5P-2 the import rewrite (rule R2), with applyOutcome* replaced and deleted first.
# Base p5w4-base, tagged after these briefs are committed. Derived from 42-write-briefs-p5w3.py.
import json, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '12-write-briefs-p4b.py')).read()
src = src[: src.index("terms = brief(")]
ns = {'__file__': os.path.join(here, '12-write-briefs-p4b.py')}
exec(compile(src, '12-write-briefs-p4b.py', 'exec'), ns)
T, P, TK = ns['T'], ns['P'], ns['TK']
TKT = 'ttmp/2026/11/30/IRWB-113--consolidation-phase-5-one-spelling-per-concept-5p-public-barrel-5b-one-runner-5d-evidence-only-5e-obligations-as-checks'
GUIDE = TKT + '/design-doc/01-phase-5-intern-guide-one-spelling-per-concept.md'
DESIGN = 'ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md'
ns['DIARY'] = (ns['DIARY'].replace(ns['GUIDE'], GUIDE)
               .replace('explains the system and this round, including your lane', 'is phase 5\'s intern guide: read sections 1-2, section 9 (file ownership and waves), section 10 (findings) and your lane\'s section in full; the round\'s design section 14 says what phase 5 is (one spelling per concept; the exported-name target is dropped); its probes are in `' + TKT + '/scripts/`; the round\'s design is `' + DESIGN + '` (sections 4 and 13.1)')
               + ' **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket\'s `scripts/`,** numbered (`01-...`). '
               '**Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. '
               'Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. '
               '**Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-113 ticket (the guide and its probes; you may run the probes). **The baselines script imports `applyTransformationSync` from `dist/framework/passes/index.js` and passes an `ensures` answering a `CheckResult`: neither may disappear in this phase**.')
brief = ns['brief']
brief.__globals__['DIARY'] = ns['DIARY']

NUM = ('- **Your numbers:** framework declarations and the public barrel\'s size (`node --test tests/framework/c0-laws.test.mjs` prints both, by the rule wave 1 added), and lines of `src/framework` + `src/typed` + `src/tensor`, before and after. Every changed test listed with what changed and why. **Remove from `src/framework/index.ts` every name your lane makes unused, and add the ones domains now need** (one name per line; the barrel must keep compiling).')



W3 = ('Waves 2 and 3 merged: 5E-2 (IRWB-117), 5B-2 (IRWB-118), 5B-3 (IRWB-119: `strategy/leaves.ts`, `bridge.ts` deleted, `PassResult` importers moved), 5D (IRWB-120: `evidenceOf`, the compatibility views deleted, `Check` → `CheckResultType`), and the coordinator folded `PassResult` into `TransformationResult` and deleted it. Line numbers in the guide predate these: find code by name.')

p2 = brief('framework refactor lane', 'four hours', """## Your task: lane 5P-2, the import rewrite (guide section 5.2 "5P-2", 5.4, rule R2 of section 3.3, decision 5P-5 (b)), preceded by one deletion
""" + W3 + """
**Part 1, first and in its own commit: `applyOutcome` and `applyOutcomeSync` deleted.** They are aliases in `strategy/chain.ts` with no caller left in `src/` (5B-3 and 5D moved them; `tools/audit-preservation.mjs` and `workbench/checked.ts` mention them in comments only: correct the comments). Replace their calls in the eight test files that still use them (`tests/framework/c1-evidence`, `c2-chain`, `c5-obligations`, `decision`, `tests/tensor/evidence`, `tolerance`, `tests/workbench/checked-lowering`, `outcome-consumers`) with `run`/`runSync` of the transformation, as 5B-3 did in `typed/program.ts` (read its report, `ttmp/2026/11/28/IRWB-119--*/`): `run(step(t, { params, also: ensures }), before, { manager, store, origin, inputs, pending })`; the outcome is the same plus a `certificate`, so a `deepEqual` on a whole outcome compares without the certificate. Each assertion keeps what it asserts. Then delete the two aliases, their lines in `passes/index.ts`, and the comment in `passes/outcome.ts` that names them.
**Part 2: the rewrite.** Regenerate `src/framework/index.ts` from the merged tree (rerun the guide's probes 02 and 04 in `ttmp/2026/11/30/IRWB-113--*/scripts/`; they are read-only, run them, copy them into your ticket's `scripts/` if they need changes). Rewrite the framework imports of every file in `src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `src/conformance`, `tools/`, `site-src/engine-worker.js` and the domain tests (every test outside `tests/framework/` and `tests/stdlib/`, rule R2) into one declaration per file from the barrel (`import { a, b, type C } from '…/framework/index.js'`, or `import type { … }` when every name is a type; tools' dynamic imports `await import('../dist/framework/index.js')`; `site-src/engine-worker.js` to `'../src/framework/index.ts'`). Under R2 the names only domain tests use enter the barrel in a commented group "used by domain tests", and the differential measurement hooks stay internal, reached through the one allow-listed path `dist/framework/contracts/differential.js`. Decision 5P-5 (b): delete `typed/backend/index.ts`'s re-exports of `correspondencePairs` and `traceBack`; `backend-chain.test.mjs` imports them from the barrel. Flip the two `todo: '5P-2'` tests in `tests/framework/public-api.test.mjs` and make them pass. Run prettier on every changed file.
**Keep:** the directory barrels (`passes/index.ts` and the rest; decision 5P-4 (a)); **the oracle imports `dist/framework/passes/index.js` (`applyTransformationSync`) and `dist/typed/strategies.js`, so both must keep working unchanged.** No framework module may import `src/framework/index.ts` (the public-api test checks it).
**Measure** the site bundle (`node tools/build-site.mjs`; the sizes it writes) before and after the rewrite, and report both.
""", '- **Your tests:** every suite passes with no assertion changed except the `applyOutcome` calls of part 1; `public-api.test.mjs` with its two tests no longer `todo`; `layering.test.mjs`.\n' + NUM,
 'This lane must not change them: part 1 is tests only, and part 2 changes import lines only. Run the check after each part.',
 'Part 1: `src/framework/strategy/chain.ts` (the two aliases only), `passes/index.ts`, `passes/outcome.ts` (a comment), comments in `workbench/checked.ts` and `tools/audit-preservation.mjs`, the eight test files named. Part 2: the import lines (and nothing else) of the files named, `src/framework/index.ts`, `src/typed/backend/index.ts` (two re-exports), `tests/framework/public-api.test.mjs` (the two `todo` flags and whatever they need to pass). Not any other line of `src/framework/`.')

lanes = [('p2', p2, [('IRWB-121', 'ds-x', 'pi')])]
MODEL = {'op': ('opus', 'default'), 'sm': ('gpt-6.2-sol', 'medium'), 'am': ('gpt-6.2-astra', 'medium'),
         'tl': ('gpt-6.1-terra', 'low'), 'g-h': ('lunaroute/glm-5.3', 'high'), 'ds-x': ('lunaroute/deepseek-4.1-flash', 'xhigh')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
cells = []
for name, text, items in lanes:
    assert 'this round is ticket IRWB-059' in text
    text = text.replace('this round is ticket IRWB-059', 'this round is ticket IRWB-113')
    os.makedirs(f'{P}/p5-{name}/claude', exist_ok=True)
    open(f'{P}/p5-{name}/common.md', 'w').write(text)
    key = {}
    for item, cfg, harness in items:
        model, effort = MODEL[cfg]
        open(f'{P}/p5-{name}/{item}.md', 'w').write('')
        rnd = f'p5-{name}-{cfg}'
        key[item] = dict(task=f'p5-{name}', config=cfg, model=model, effort=effort, round=rnd,
                         harness={'claude': 'claude-code-subagent'}.get(harness, harness))
        if harness == 'pi': key[item]['tools'] = 'read,bash,edit,write'
        if harness == 'claude':
            branch = f'{rnd}/{item.lower()}'; wt = f'{WT}/{rnd}-{item.lower()}'
            key[item].update(branch=branch, worktree=wt)
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}, from tag p5w4-base). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/p5-{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/p5-{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/p5-{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/p5w4-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
