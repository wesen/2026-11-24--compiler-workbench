#!/usr/bin/env python3
# IRWB-093: the cleanup lanes K1-K4 (shrink the framework before phases 2-4). The user, 2026-11-29: "ok, then cleanup now."
import json, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '12-write-briefs-p4b.py')).read()
src = src[: src.index("terms = brief(")]
ns = {'__file__': os.path.join(here, '12-write-briefs-p4b.py')}
exec(compile(src, '12-write-briefs-p4b.py', 'exec'), ns)
T, P, TK = ns['T'], ns['P'], ns['TK']
GUIDE = 'ttmp/2026/11/29/IRWB-093--consolidation-cleanup-shrink-the-framework-now-old-pass-spelling-labs-only-surface-dead-exports-duplicate-names-without-waiting-for-phases-2-4/design-doc/01-design-shrinking-the-framework-before-phases-2-4.md'
DESIGN = 'ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md'
ns['DIARY'] = (ns['DIARY'].replace(ns['GUIDE'], GUIDE)
               .replace('explains the system and this round, including your lane', 'is this cleanup\'s design (read sections 1-3 and your lane\'s part of section 4), with the census in its ticket\'s `various/`; the round\'s design is `' + DESIGN + '`')
               + ' **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket\'s `scripts/`,** numbered (`01-...`). '
               '**Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. '
               'This round does not use the GPU: do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file. '
               '**Protected:** `src/framework/strategy/chain.ts`, `src/framework/relation.ts`, `src/framework/check/*` and `src/framework/passes/outcome.ts` are phase 2\'s inputs: do not delete from them or remove their exports.')
brief = ns['brief']
brief.__globals__['DIARY'] = ns['DIARY']


ACC = ('- **Your evidence:** exported names in `src/framework` before and after (`node --test tests/framework/c0-laws.test.mjs` reports it); lines of `src/framework` before and after; for your files, the census\'s "nobody" count before and after (re-run the ticket\'s `scripts/01-census.mjs` into your own ticket); every changed test listed with what changed (names, imports and call shapes only, never what it asserts).')
k1 = brief('deletion lane with two cells', 'three hours', """## Your task: lane K1, delete the old pass spelling (design section 4, K1)
Delete `PassSpec`, `PassLike`, `asTransformation`, `definePass`, `applyPass`, `applyNativePassSync` and `gatedBy`, and port their users to `transformation` and `applyTransformation`/`applyTransformationSync`:
- **One source caller:** `src/tensor/index.ts:76`, `tixAlgorithm(pass: PassLike<Module>)`.
- **Two tools:** `tools/mutation-score.mjs` and `tools/mutation-score-candela.mjs`. Their output must stay identical: show it on a sample before and after.
- **Tests:** about 107 mentions in 27 files (`definePass` 19 in 5 files, `applyPass` 59 in 14, `applyNativePassSync` 29 in 8). Rewrite each mention, keeping what the test asserts.

`define-pass.ts`'s `publishAccepted` and `Held` stay, because the runner uses them. The bridge (`passes/bridge.ts`) takes a `Transformation` instead of a `PassLike`. If a test exercises behaviour that only the old spelling has, say so and keep it working under the new spelling. If that is impossible, stop and report.
""", ACC, 'This step must not change them.',
 '`src/framework/passes/define-pass.ts`, `transformation.ts` (the old spelling only), `index.ts`, `bridge.ts` (the parameter type only); `src/tensor/index.ts` (`tixAlgorithm` only); the two tools (the call sites only); the test files that mention the old names (those mentions only). Not `src/framework/contracts/`, `strategy/`, `core/`, `ir/` or `dataflow/`.')
k2 = brief('deletion lane with a decision point', 'four hours', """## Your task: lane K2, the labs-only contract surface out of the framework (design section 4, K2; decision D7)
Effects (`defineEffect`, `EffectDefinition`, `MemoryResources`, `ResourcePort`), objectives (`defineObjective`, `ObjectiveDefinition`, `evaluateObjective`) and the v6 transaction path have no domain user. The transaction path is `beginTransformation`, `beginFrom` (362 lines), `verifySteps` (162) and `TransformationTransaction`, in `src/framework/contracts/analysis-manager.ts`. Their users, by `grep`:
- `beginTransformation`: `src/labs/lab.ts`, `src/labs/conformance/03-strategy-contracts.ts`, `tests/framework/contracts.test.mjs`.
- `verifyTransformation`: `src/labs/lab.ts` and five test files.
- Effects and objectives: `src/labs/` and two framework tests.

The runner discharges contracts through `verifyTransformationSteps` and the publication handle (lane 1A), not through the transaction path. Confirm this before deleting.

1. **Move the surface out of the framework:** either into `src/labs/` with its users, or by porting labs' uses to the framework's current API (the runner, `contractCheck`) and deleting it. Properties and facts stay (D7).
2. **The tidy-up:** remove the `export`, or the name itself, of every `contracts/types.ts` and `definitions.ts` name that becomes unused, confirmed by `tsc`.
3. **Decision point:** if labs' experiments depend on the transaction path in a way the runner cannot express, keep the path, move only effects and objectives, and report exactly what blocked it.

Report `analysis-manager.ts`'s line count before and after. With the transaction path gone, it becomes the input to split S2 (IRWB-079 §12), which is not this lane's.
""", ACC, 'This step must not change them.',
 '`src/framework/contracts/analysis-manager.ts`, `definitions.ts`, `types.ts`, `effects.ts`, `index.ts`; `src/labs/*`; the tests that use the moved names (those uses only); `tests/labs/`. Not `contracts/differential.ts` or `src/framework/passes/`, `strategy/`, `core/`, `ir/`, `dataflow/`, `check/`.')
k3 = brief('interpreter refactor and deletion lane', 'three hours', """## Your task: lane K3, the strategy interpreter as a handler table, without the unused kinds (design section 4, K3; split S3)
`src/framework/strategy/interpreter.ts`'s `executeSteps` is 737 lines dispatching over 19 plan node kinds. Six have no domain builder: `conditional`, `forEach`, `scope`, `parallel`, `verify`, `checkpoint`. Their builders are used by tests and labs only (the census in the cleanup ticket's `various/`).

1. **A handler table:** turn the dispatch into a table of handlers, one function per kind, with the shared state passed explicitly. Every existing plan runs exactly as before; the strategy tests pass unchanged.
2. **The six kinds:** move their handlers, builders, IR types and validation to `src/labs/`, as an extension the interpreter accepts through the table. If labs do not use a kind, delete it with its tests.
3. **The unused types:** remove the `export` of `strategy/ir.ts`'s unused types wherever `tsc` allows. The census lists 19 with no user.
4. **Report** `executeSteps`' length and each handler's, before and after.
""", ACC, 'This step must not change them.',
 '`src/framework/strategy/interpreter.ts`, `ir.ts`, `builders.ts`, `validation.ts`, `editing.ts`, `index.ts` (not `chain.ts`, which is protected); new files under `src/labs/`; the strategy tests. Not `src/framework/contracts/`, `passes/`, `core/`, `ir/`, `dataflow/`, `check/`.')
k4 = brief('sweep lane with two cells', 'three hours', """## Your task: lane K4, dead exports, duplicate names and shims (design section 4, K4)
In `src/framework/core/`, `ir/`, `dataflow/` and `contracts/differential.ts`:
1. **Dead exports:** remove the `export` of every name no file outside its module imports, and delete code nothing uses at all. Work from the census in the cleanup ticket's `various/02-census.json` (its "nobody" rows), and confirm each with `tsc` and the suites. A tests-only name that a test uses as real coverage stays (for example `differentialStats`).
2. **Duplicate names:** rename the copy in your files of the four names declared twice with different meanings: `Derivation` (`core/types.ts`; the other copy is `ir/derivation.ts`), `Dependency` (`core/records.ts`), `VersionRef` (`ir/types.ts`) and `TransformationResult` (`ir/types.ts`). Choose names that say what each is.
3. **The shims:** delete `src/framework/dataflow/lattices.ts` and `solver.ts`, porting their importers to `src/stdlib`.
""", ACC, 'This step must not change them.',
 '`src/framework/core/*`, `ir/*`, `dataflow/*`, `contracts/differential.ts`; the import lines of importers anywhere (import lines only). Not `src/framework/contracts/` (other files), `passes/`, `strategy/`, `check/`, `relation.ts`.')
lanes = [('k1', k1, [('IRWB-094-A', 'sm', 'codex'), ('IRWB-094-B', 'g-h', 'pi')]),
         ('k2', k2, [('IRWB-095', 'op', 'claude')]),
         ('k3', k3, [('IRWB-096', 'am', 'codex')]),
         ('k4', k4, [('IRWB-097-A', 'g-h', 'pi'), ('IRWB-097-B', 'ds-x', 'pi')])]
MODEL = {'op': ('opus', 'default'), 'sm': ('gpt-6.2-sol', 'medium'), 'am': ('gpt-6.2-astra', 'medium'),
         'g-h': ('lunaroute/glm-5.3', 'high'), 'ds-x': ('lunaroute/deepseek-4.1-flash', 'xhigh')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
cells = []
for name, text, items in lanes:
    assert 'this round is ticket IRWB-059' in text
    text = text.replace('this round is ticket IRWB-059', 'this round is ticket IRWB-093')
    os.makedirs(f'{P}/k-{name}/claude', exist_ok=True)
    open(f'{P}/k-{name}/common.md', 'w').write(text)
    key = {}
    for item, cfg, harness in items:
        model, effort = MODEL[cfg]
        open(f'{P}/k-{name}/{item}.md', 'w').write('')
        rnd = f'k-{name}-{cfg}'
        key[item] = dict(task=f'k-{name}', config=cfg, model=model, effort=effort, round=rnd,
                         harness={'claude': 'claude-code-subagent'}.get(harness, harness))
        if harness == 'pi': key[item]['tools'] = 'read,bash,edit,write'
        if harness == 'claude':
            branch = f'{rnd}/{item.lower()}'; wt = f'{WT}/{rnd}-{item.lower()}'
            key[item].update(branch=branch, worktree=wt)
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/k-{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/k-{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/k-{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/k-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
