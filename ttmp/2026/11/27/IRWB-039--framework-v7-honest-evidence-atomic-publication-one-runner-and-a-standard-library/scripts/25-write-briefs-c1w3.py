#!/usr/bin/env python3
# IRWB-083: consolidation phase 1, wave 3 brief, on the merge of waves 1 and 2: 1D consumers read Outcome
# (IRWB-092-A Terra low, -B GLM 5.3 high). The user, 2026-11-28: "go ahead  as you suggest".
import json, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '12-write-briefs-p4b.py')).read()
src = src[: src.index("terms = brief(")]
ns = {'__file__': os.path.join(here, '12-write-briefs-p4b.py')}
exec(compile(src, '12-write-briefs-p4b.py', 'exec'), ns)
T, P, TK = ns['T'], ns['P'], ns['TK']
GUIDE = 'ttmp/2026/11/28/IRWB-083--consolidation-phase-1-evidence-in-the-framework-1a-the-library-moves-beside-it-4a-rewrite-driver-4b-scc-and-one-call-graph-4c-error-bound-4d-solver-statuses-then-adoption-1b-1c-1d/design-doc/01-intern-guide-evidence-in-the-framework-and-the-library-moves-of-phase-1.md'
DESIGN = 'ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md'
ns['DIARY'] = (ns['DIARY'].replace(ns['GUIDE'], GUIDE)
               .replace('explains the system and this round, including your lane', 'explains phase 1 of the consolidation round, including your lane (sections 1-3 and your lane\'s section); the round\'s design is `' + DESIGN + '`')
               + ' **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket\'s `scripts/`,** numbered (`01-...`). '
               '**Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. '
               'This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file. '
               '**`src/stdlib/index.ts` is shared** by the library lanes: add your export lines only in your directory\'s block (term, graph, num), and have your new tests import your module\'s path directly (`dist/stdlib/<dir>/<module>.js`), not the barrel; the coordinator resolves the barrel at merge.')
brief = ns['brief']
brief.__globals__['DIARY'] = ns['DIARY']



MERGED = ('**What waves 1 and 2 merged** (their reports are in `ttmp/2026/11/28/IRWB-084-*` to `IRWB-091-*`): '
          'evidence is the framework\'s own (`src/framework/check/`; `passes/outcome.ts`: `Outcome`, `orThrow`, `applyOutcome`, `applyOutcomeSync`); '
          'Typed\'s and Tix\'s checks report `Evidence` (1B, 1C); the runtime\'s `Pass`/`Compiler` are `QueryDefinition`/`QueryRuntime` (3A).')

l1d = brief('mechanical adoption lane with two cells', 'two hours', MERGED + """

## Your task: lane 1D, consumers read `Outcome` (guide section 8.3; design 4.5 and 7.2)
Expected outcomes of a transformation are still thrown as `PassError` codes, matched as strings, and some consumers dig the verdict out of the manager's records. With `Outcome` in the framework (`applyOutcome`, `applyOutcomeSync`), a consumer asks for the outcome as a value.

**The sites** (from a `grep` on the merged branch, `88c1a88`+; recheck them):
- **`'contractRejected'` matched as a string:**
  - `src/typed/sccp.ts:246`, `src/typed/program.ts:386`, `src/typed/project.ts:152`;
  - `src/typed/backend/steps.ts:1087`, `:1231`, `:1253`, `:1381`;
  - `src/workbench/checked.ts:69`, `src/workbench/programs.ts:729`;
  - `src/tensor/cuda-contract.ts:404`;
  - `tools/mutation-score.mjs:107`.
- **`'preserveViolated'`:** `tools/audit-preservation.mjs:20`.
- **Verdicts dug out of records:**
  - `src/workbench/checked.ts:77` (`record?.checks.find(c => c.phase === 'ensures')`);
  - `src/tensor/cuda-contract.ts:411` (`manager.snapshot().executions.at(-1)?.checks`).

**Out of scope:** `src/framework/strategy/chain.ts:203` (lane 2A's), and the framework's own files.

**What to do:**
1. **Each site reads `Outcome`.** It calls `applyOutcome` or `applyOutcomeSync` and switches on `status`. A real fault still throws.
2. **Verdict and strength travel together.** A consumer that reports a verdict reports its strength too (design §8, risk 4).
3. **Nothing changes for a user.** Every message and every published revision stays as it is. Where a tool's output wording depended on the error message (`mutation-score.mjs` reads `/no decided case/`), keep its output identical.
4. **Report** each site before and after, with the count of string matches left in `src/` and `tools/`: zero outside `src/framework/`.
""", '- **Your evidence:** each site\'s tests passing unchanged; a test per consumer of its non-accepted outcomes (rejected, undecided, ineligible); the two tools\' output identical on a sample (show the commands); the `grep` counts before and after.',
 'This step must not change them.',
 'the files listed above (only the code at and around each site), and new tests. Not `src/framework/`, `src/stdlib/`, or any other file. If a site needs a framework change, stop and report it.')

lanes = [('1d', l1d, [('IRWB-092-A', 'tl', 'codex'), ('IRWB-092-B', 'g-h', 'pi')])]
MODEL = {'tl': ('gpt-6.1-terra', 'low'), 'g-h': ('lunaroute/glm-5.3', 'high')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
cells = []
for name, text, items in lanes:
    assert 'this round is ticket IRWB-059' in text
    text = text.replace('this round is ticket IRWB-059', 'this round is ticket IRWB-083')
    os.makedirs(f'{P}/c1w3-{name}/claude', exist_ok=True)
    open(f'{P}/c1w3-{name}/common.md', 'w').write(text)
    key = {}
    for item, cfg, harness in items:
        model, effort = MODEL[cfg]
        open(f'{P}/c1w3-{name}/{item}.md', 'w').write('')
        rnd = f'c1w3-{name}-{cfg}'
        key[item] = dict(task=f'c1w3-{name}', config=cfg, model=model, effort=effort, round=rnd,
                         harness={'claude': 'claude-code-subagent'}.get(harness, harness))
        if harness == 'pi': key[item]['tools'] = 'read,bash,edit,write'
        if harness == 'claude':
            branch = f'{rnd}/{item.lower()}'; wt = f'{WT}/{rnd}-{item.lower()}'
            key[item].update(branch=branch, worktree=wt)
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/c1w3-{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/c1w3-{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/c1w3-{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/c1w3-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
