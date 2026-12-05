#!/usr/bin/env python3
# IRWB-108: phase 3 (lean), wave 2: 3C-2, the memo maps deleted now that the registry accepts equal definitions (3C-1 merged).
# Base p3w2-base, tagged after this brief is committed.
import json, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '12-write-briefs-p4b.py')).read()
src = src[: src.index("terms = brief(")]
ns = {'__file__': os.path.join(here, '12-write-briefs-p4b.py')}
exec(compile(src, '12-write-briefs-p4b.py', 'exec'), ns)
T, P, TK = ns['T'], ns['P'], ns['TK']
TKT = 'ttmp/2026/11/29/IRWB-108--consolidation-phase-3-queries-3b-the-differential-s-cases-as-queries-3c-definitions-by-content-and-the-memo-maps-3d-tix-memos-as-queries-s2-analysis-manager-split'
GUIDE = TKT + '/design-doc/01-phase-3-intern-guide-caches-as-queries-on-the-runtime.md'
DESIGN = 'ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md'
ns['DIARY'] = (ns['DIARY'].replace(ns['GUIDE'], GUIDE)
               .replace('explains the system and this round, including your lane', 'is phase 3\'s intern guide: read sections 1-3, section 10 (file ownership), section 11 (findings) and your lane\'s section in full. **Phase 3 is lean by the user\'s choice:** deletions first; lanes 3R, 3B, 3D\'s queries and S2 are deferred, so where the guide assigns something to them, it is out of scope unless your brief says otherwise; its probes are in `' + TKT + '/scripts/`; the round\'s design is `' + DESIGN + '` (sections 4 and 13.1)')
               + ' **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket\'s `scripts/`,** numbered (`01-...`). '
               '**Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. '
               'Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. '
               '**Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-108 ticket (the guide and its probes; you may run the probes).')
brief = ns['brief']
brief.__globals__['DIARY'] = ns['DIARY']

NUM = ('- **Your numbers:** exported names in `src/framework` before and after (`node --test tests/framework/c0-laws.test.mjs` prints it; as you measure it at your base), and lines of `src/framework` + `src/typed` + `src/tensor` before and after (at your base, as you measure it). Every changed test listed with what changed and why. Phase 3 is a deletion phase: delete what your change makes unused.')

c32 = brief('domain deletion lane with two cells', 'three hours', """## Your task: lane 3C-2, the memo maps deleted (guide section 7.3)
Wave 1 merged 3C-1 (IRWB-109): the registry now accepts a second definition whose descriptor equals the first's and returns the first (`src/framework/contracts/registry.ts`). The definition memo maps in Typed existed only to hand the registry one object per id and version (guide 2.5: a hit costs nearly what a miss costs). Delete them, so each factory builds its definition on every call:
- `contracts` (`typed/passes.ts:277`), `strongChecks` and `contracts` (`typed/cases-strong.ts:361`, `:466`), `imageChecks` and `loweringContracts` (`typed/backend/run.ts:350`, `:418`), `machContracts` (`typed/backend/steps.ts:576`), `lowerings` (`typed/backend/compile.ts:535`);
- **and `meaningChecks` (`typed/evaluate.ts:582`):** the guide gives that file to 3B, which is deferred in this lean phase, so it is yours.
Keep `caseCache` (`cases-strong.ts:363`): it is a result cache, not a definition memo. Check the two side effects the guide names: a construction per call (measure one pipeline run before and after, the guide's probe 01 has the harness), and any `WeakMap` keyed by a definition object losing its entry between calls (`SPECS` in `differential.ts:145`, the worker's `differentialSpec(meaningKept(job.params))`). `tests/typed/meaning-memo.test.mjs:190` pins that repeated `meaningKept` calls return the same object: decide whether that identity is still needed (the registry no longer requires it) and either keep it by another means or change the test, saying which and why in your report.
**Verify each factory's version names every value its closures capture** (the registry's new rule is sound only then; guide 2.5 lists how each does it); report any that does not.
""", '- **Your tests:** a test that calling `optimizationContract(p)` twice on one manager, and `lowerImageChecked` twice with equal parameters, both succeed without a memo; `tests/typed/lowering.test.mjs`, `backend-chain.test.mjs`, `backend-steps.test.mjs`, `program.test.mjs`, `outcome-consumers.test.mjs`, `meaning-memo.test.mjs` pass (the last with the change you justify).\n' + NUM,
 'This lane must not change them: `lowerToImage` and `Program.pipeline` build these definitions, and a construction that differs from the memoized one would change an image or the census.',
 '`src/typed/passes.ts`, `cases-strong.ts`, `evaluate.ts`, `backend/run.ts`, `backend/steps.ts`, `backend/compile.ts` (the memo sites only); the tests named above. Not `src/framework/`, `src/tensor/`, other Typed code.')

lanes = [('c2', c32, [('IRWB-112-A', 'g-h', 'pi'), ('IRWB-112-B', 'ds-x', 'pi')])]
MODEL = {'op': ('opus', 'default'), 'sm': ('gpt-6.2-sol', 'medium'), 'am': ('gpt-6.2-astra', 'medium'),
         'tl': ('gpt-6.1-terra', 'low'), 'g-h': ('lunaroute/glm-5.3', 'high'), 'ds-x': ('lunaroute/deepseek-4.1-flash', 'xhigh')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
cells = []
for name, text, items in lanes:
    assert 'this round is ticket IRWB-059' in text
    text = text.replace('this round is ticket IRWB-059', 'this round is ticket IRWB-108')
    os.makedirs(f'{P}/p3-{name}/claude', exist_ok=True)
    open(f'{P}/p3-{name}/common.md', 'w').write(text)
    key = {}
    for item, cfg, harness in items:
        model, effort = MODEL[cfg]
        open(f'{P}/p3-{name}/{item}.md', 'w').write('')
        rnd = f'p3-{name}-{cfg}'
        key[item] = dict(task=f'p3-{name}', config=cfg, model=model, effort=effort, round=rnd,
                         harness={'claude': 'claude-code-subagent'}.get(harness, harness))
        if harness == 'pi': key[item]['tools'] = 'read,bash,edit,write'
        if harness == 'claude':
            branch = f'{rnd}/{item.lower()}'; wt = f'{WT}/{rnd}-{item.lower()}'
            key[item].update(branch=branch, worktree=wt)
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}, from tag p3w2-base). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/p3-{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/p3-{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/p3-{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/p3w2-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
