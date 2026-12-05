#!/usr/bin/env python3
# IRWB-108: phase 3 (lean, the user's choice: deletions first), wave 1: 3C-1 registry content identity; 3E two checks of one claim;
# 3D' Tix deletions (manifest table, per-host checkers, host in the CUDA verdict key). Base p3-base, tagged after these briefs are committed.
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

NUM = ('- **Your numbers:** exported names in `src/framework` before and after (`node --test tests/framework/c0-laws.test.mjs` prints it; 377 at `p3-base`), and lines of `src/framework` + `src/typed` + `src/tensor` before and after (42,109 at `p3-base`). Every changed test listed with what changed and why. Phase 3 is a deletion phase: delete what your change makes unused.')

c31 = brief('small framework lane', 'two hours', """## Your task: lane 3C-1, definitions identified by content (guide section 7.2), and one unread digest
1. **The registry rule** (`src/framework/contracts/registry.ts`): a second definition under an id and version the registry already holds is **accepted when its descriptor's canonical text equals the first's** (`describeDefinition`, `definitions.ts:228-237`); the registry keeps and returns the first, and registers the dependencies as today. A different descriptor still throws "cannot be redefined". Guide 7.2 has the sketch. `tests/framework/contracts.test.mjs:18` asserts that `register({ ...positive })` throws: change it to a definition with a different description or schema, which must still throw, and add a test that an equal-descriptor copy is accepted and returns the first object.
2. **The unread digest** (`src/framework/contracts/differential.ts:248`): a reuse miss computes `caseDigest(cases)` every time, but its only reader is the hit path at `:239`, which runs only when the spec declares no `caseInputsKey`. Compute it only in that case (store it lazily or only when `caseKey === undefined`); behaviour must not change.
Note for the report, not to build: `createCudaLowering` (`cuda-contract.ts:315`) builds `tensor.cuda-meaning@2` without the profile in its version; under the new rule that would be unsound if it were ever registered twice in one manager (it is not today, guide finding 12). Say whether you see any other factory whose version does not name what its closures capture.
""", '- **Your tests:** the changed and the new registry test; `tests/framework/contracts.test.mjs`, `tests/typed/meaning-memo.test.mjs` (`:190` pins identity: say what it pins and whether it still holds) and the differential tests pass.\n' + NUM,
 'This lane must not change them: the rule only accepts more, and no baselined path registers a second, different object under one id and version.',
 '`src/framework/contracts/registry.ts`, `src/framework/contracts/differential.ts` (the digest only); `tests/framework/contracts.test.mjs`. Not `definitions.ts`, `analysis-manager.ts`, or any domain file.')

e3 = brief('framework design lane', 'three hours', """## Your task: lane 3E, two checks of one claim (guide section 9.1)
Under selection by elimination, `lowerImageValidated`'s certificate reads `holds/declared` although its spanning end-to-end check established the chain's claim at `sampled` (guide probe 03, item 2): the chain combines step parts and spanning evidence with `all`, whose strength is the weakest part's. Evidence for one claim from the composed steps and from a direct check of that claim are alternatives, not conjuncts.
1. **`either(claim, ...parts)`** in `src/framework/check/evidence.ts`: fails if any part fails (at the strongest failing strength); else holds at the strongest holding strength; else unknown. State and test its laws (commutative, associative, idempotent; how `unknown` behaves); show or refute monotonicity in the graded order used by `firstDecided` (`evidence.ts:121-131`) and say which.
2. **The chain** (`src/framework/strategy/chain.ts`): a spanning check may declare the relation it establishes (`spanning(term, ...)` with an `establishes` relation, or a field on the check; your design, stated in your note). When every spanning check establishes the chain's composed relation (same kind, observation, anchor at the chain's input, and bound for `within`), the certificate's evidence is `either('chain', all('steps', ...stepParts), all('spanning', ...spanParts))`; otherwise today's `all`. Keep the parts visible for premises.
3. **Typed's backend** (`src/typed/backend/chain.ts`): the end-to-end spanning check declares that it establishes `exact(typed.run)` at the input.
**The coordinator accepts the consequence the guide names:** with symbolic selection on a fully decided program, the certificate rises from `holds/sampled` to `holds/proved`. Say in your report which tests, if any, saw a strength change, and why it is correct.
""", '- **Your tests:** `either`\'s laws in `tests/framework/c0-laws.test.mjs` (or a new `c3-either.test.mjs`); in `tests/framework/c2-chain.test.mjs`, a spanning check that establishes the composed relation gives `either`, one that does not (or a different observation) gives today\'s `all`; in `tests/typed/backend-chain.test.mjs`, the elimination certificate reads `holds/sampled`. Write them as `todo` first, in a commit before the implementation, then pass them.\n' + NUM,
 'This lane should not change them (no baselined path reads a certificate); run the check anyway.',
 '`src/framework/check/evidence.ts`, `src/framework/strategy/chain.ts`, `src/typed/backend/chain.ts` (the spanning check\'s declaration only); the tests named above. Not `passes/`, `contracts/`, other Typed files.')

d3 = brief('domain deletion lane', 'three hours', """## Your task: lane 3D', Tix's side tables deleted and the CUDA verdict keyed by host (guide sections 2.6 and 8.2, the deletion half only)
1. **The manifest side table** (`src/tensor/cuda-source.ts:184-188`, `:906`): delete `manifests` and `emittedKernels`; `runCudaBatch`'s `kernels` becomes required (`cuda-runtime.ts:120-126`), with a clear error if absent. Every caller in `src/` already passes them. Port the tests that rely on the table or the fallback (`terms-gpu.test.mjs:87`, `plans.test.mjs:297`, `:318`, `:321`, `fusion.test.mjs:322`, `:334`) to the manifest `emitScheduleProgram` returns, keeping what they assert.
2. **The per-host checkers and the host in the verdict key** (`src/tensor/index.ts:164-176`; guide finding 18): today `checkerFor(host)` keeps one checked lowering per host, but all share the profile string, and the CUDA spec's `subjectKey` is `[subject.revision, profile]` (`cuda-contract.ts:351`), so a verdict decided on one host is replayed for another. Make the batch function take the host from the options it is given, let the default checker serve every host, put the host into `subjectKey` (and into whatever else keys a CUDA verdict), and delete `checkerFor` and `checkers`.
**Not in scope** (deferred with 3R): the schedule memo as a query, the gate's references as a query.
""", '- **Your tests:** `runCudaBatch` without `kernels` throws the clear error; a CPU test that two hosts give two different verdict keys for one subject (no GPU needed: test the key, or the spec\'s `subjectKey`); the ported tests pass on CPU (`plans.test.mjs`, `fusion.test.mjs`); the GPU files you change (`terms-gpu.test.mjs`) are left for the coordinator to run.\n' + NUM,
 'This lane must not change them: the CUDA sources and `optimizeTix` revisions stay identical.',
 '`src/tensor/cuda-source.ts`, `cuda-runtime.ts`, `index.ts` (`checkerFor`, `checkers` and their callers only), `cuda-contract.ts` (`subjectKey`, the batch function\'s host, `createCudaLowering`\'s signature if needed); the tests named above. Not `tensor/strategy.ts`, `contract.ts`, `passes.ts`, `src/framework/`, `src/typed/`.')

lanes = [('c1', c31, [('IRWB-109', 'tl', 'codex')]),
         ('e', e3, [('IRWB-110', 'sm', 'codex')]),
         ('d', d3, [('IRWB-111', 'ds-x', 'pi')])]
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
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}, from tag p3-base). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/p3-{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/p3-{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/p3-{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/p3w1-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
