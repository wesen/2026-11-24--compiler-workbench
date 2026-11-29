#!/usr/bin/env python3
# IRWB-083: consolidation phase 1, wave 2 briefs, on the merge of wave 1 (1A, 4A', 4B, 4C): 1B Typed adopts evidence
# (IRWB-089-A Opus, -B Sol medium), 1C Tix adopts with D5 (IRWB-090-A GLM high, -B DeepSeek xhigh), 3A the runtime
# additions and renames with S4's phase split (IRWB-091, Astra medium). The user, 2026-11-28: "go ahead  as you suggest".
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


MERGED = ('**What wave 1 merged** (read its reports in `ttmp/2026/11/28/IRWB-084-*`, `IRWB-085-A-*`, `IRWB-086-*`, `IRWB-087-B-*`): '
          '1A made evidence the framework\'s own (`src/framework/check/`, `passes/outcome.ts`: `Outcome`, `orThrow`, `applyOutcome`; `ObligationEvidence.check` for every obligation; '
          '`DifferentialEvidence extends Evidence`; `CheckResult.verdict`; `toCheckResult`, `verdictOf`; the runner\'s `Application` carries `facts`); '
          '4A\' added `rewriteBottomUp` in `stdlib/term/rewrite.ts` and exported Tix\'s `exprSig`; 4B added SCC in `stdlib/graph` and one call graph in `typed/parts.ts`; '
          '4C moved the error bound to `stdlib/num/error-bound.ts` with a `FloatFormat`.')

l1b = brief('framework adoption lane with two cells', 'four hours', MERGED + """

## Your task: lane 1B, Typed adopts evidence (guide section 8.1; design 7.2)
Typed has its own vocabularies for verdicts and strengths. This lane replaces them with the framework's `Evidence`, so that every Typed check says what it established and how strongly. Behaviour, images and every published revision stay unchanged.

1. **The rule verifier** (`typed/rules/verify.ts`):
   - `MethodResult`'s verdicts `'pass' | 'fail' | 'n/a'` (`:59`) become `Verdict`.
   - Its five-valued `Strength` (`:74`) maps onto the three strengths (D2): `reduced-width+argument` is `proved` with the width argument as a **premise**. State the whole mapping in your design note.
   - `verifyAlgebraRule` (`decide.ts`) is a hand-written `firstDecided`: make it one.
   - **The recorded evidence tables** (`typed/rules/evidence.json`, `evidence-algebra.json`) are **not regenerated** (the verifier takes over an hour). Read old records through the mapping, and keep the fingerprint tests passing unchanged.
2. **The backend's validators** report `proved`: `rv32.equations` and `rv32.decodes` (`typed/backend/steps.ts`), as function obligations whose evidence says so.
3. **J1's sampled fallback** repeats `firstDisagreement`'s loop (`steps.ts`, about `:1016`). Replace it with `byParts(firstDecided(symbolic, sampled))` over blocks, as the spike's `symbolicSelection` does (`typed/backend/chain.ts`). If the runner's `Application.facts` reach the check, drop the `selectedWith` `WeakMap` (`steps.ts`, about `:684`). If they do not, say why.
4. **The tallies:** `Program.check` (`typed/program.ts`) and `mutate.ts`'s `compareOn` use the differential's evidence and its `counts` instead of their own counts.
5. **Report:** each vocabulary you removed (name, file, its replacement); line and export counts before and after.
""", '- **Your evidence:** tests that each Typed check reports the right verdict and strength (a proof, a sampled pass, a counterexample, an inconclusive case); the strength mapping; the rule-record fingerprint tests unchanged; the design note.',
 'This step must not change them.',
 '`src/typed/rules/verify.ts`, `src/typed/rules/decide.ts`, `src/typed/program.ts`, `src/typed/mutate.ts`, `src/typed/backend/steps.ts`, `src/typed/backend/chain.ts`, and new tests. Not `src/framework/` (if the framework is missing something you need, stop and report it), `src/tensor/`, `src/workbench/` or the evidence JSON files.')

l1c = brief('domain adoption lane with two cells', 'three hours', MERGED + """

## Your task: lane 1C, Tix adopts evidence, with D5 (guide section 8.2; design 7.2 and D5)
1. **The meaning gate** (`tensor/contract.ts`) returns `Evidence`:
   - An inconclusive element is `unknown`. Today it counts as agreeing (`contract.ts`, about `:144`, where only `'differ'` rejects).
   - A program with no conclusive case is `unknown` under the `running` rule (**D5**). A transformation whose check is `unknown` is not published, so published revisions do not change.
   - The test that pins today's rejection is `tests/tensor/tolerance.test.mjs:132-142`, the all-NaN program `(sum)/(x-x)`. Update it to the new verdict, and name every other test you change, with the before and after of each assertion.
   - The ill-conditioned F15 test (`:103-120`) need not change under `running`. Confirm it.
2. **The GPU check** (`tensor/cuda-contract.ts`, about `:402`): a check that cannot run ("CUDA evidence unavailable") is `undecided`, not a rejection.
3. **`optimizeTix`** (`tensor/index.ts`) returns each step's evidence next to today's `{ pass, accepted, changed }`.
4. **`tixMeaning`** (`tensor/passes.ts:197-205`), if its result type changes.

There is no GPU in this round. Test the GPU check's `undecided` path with a check runner that fails to run, not with the machine.
""", '- **Your evidence:** tests of the gate\'s verdicts (agree, differ, inconclusive element, no conclusive case) under both rules; the GPU check\'s `undecided` path; `optimizeTix`\'s evidence; the list of changed tests; published revisions unchanged (the baselines).',
 'This step must not change them.',
 '`src/tensor/contract.ts`, `src/tensor/cuda-contract.ts`, `src/tensor/index.ts`, `src/tensor/passes.ts` (`tixMeaning` only), `tests/tensor/tolerance.test.mjs` (as item 1 says), and new tests. Not `src/framework/`, `src/typed/` or any other tensor file.')

l3a = brief('framework runtime lane', 'three hours', MERGED + """

## Your task: lane 3A, runtime additions and renames, with S4's phase split (guide section 8.4; design 4.2, 7.2, 12.3; D8)
The core runtime (`src/framework/core/runtime.ts`) caches tasks with early cutoff. Phase 3 will put every cache of the meaning check on it (3B). This lane prepares the runtime for that, and cleans it up.

1. **A query body as steps:** a task's body may be written as a `Steps` generator (`core/steps.ts`) and run under both drivers, as the transformation runner already does. Today an asynchronous part is refused (`analysis-manager.ts`, about `:288-294`, the `separable` path). Test a steps-bodied task under the synchronous and the asynchronous driver.
2. **One evaluation in flight per key** already exists (`runtime.ts:595-615`, guide finding 16). Verify it with a test of concurrent requests; do not rebuild it.
3. **The renames (D8):** `Pass` → `QueryDefinition` and `Compiler` → `QueryRuntime`, in `core/`. `Pass` is also declared in `passes/transformation.ts` with another meaning, which is the clash this removes. Update every importer: `analysis-manager.ts:3`, `src/labs/lab.ts`, `src/conformance/01-runtime.ts`, and the test files. Do not keep the old names as aliases.
4. **S4, the phase split:** the runtime's `executeSteps` is 446 lines doing every phase of running a task. Split it into named phase functions: replay check, policy, hooks, dependencies, canonicalization, derivations, storage. It is a move, not a rewrite: the runtime's tests and the conformance check pass unchanged.
""", '- **Your evidence:** the steps-bodied task under both drivers; the in-flight test; the renames complete (`grep` for the old names in `src/` and `tests/` finds none outside comments that explain the history); the runtime and conformance tests unchanged; the length of `executeSteps` and of each phase function before and after.',
 'This step must not change them.',
 '`src/framework/core/*`, `src/framework/contracts/analysis-manager.ts` (the import line and the `separable` path only), `src/labs/lab.ts` and `src/conformance/01-runtime.ts` (the renames only), the test files that name the old types (the renames only), and new tests. Not `src/framework/check/`, `src/framework/passes/`, `src/typed/` or `src/tensor/`.')

lanes = [('1b', l1b, [('IRWB-089-A', 'op', 'claude'), ('IRWB-089-B', 'sm', 'codex')]),
         ('1c', l1c, [('IRWB-090-A', 'g-h', 'pi'), ('IRWB-090-B', 'ds-x', 'pi')]),
         ('3a', l3a, [('IRWB-091', 'am', 'codex')])]
MODEL = {'op': ('opus', 'default'), 'sm': ('gpt-6.2-sol', 'medium'), 'am': ('gpt-6.2-astra', 'medium'),
         'g-h': ('lunaroute/glm-5.3', 'high'), 'ds-x': ('lunaroute/deepseek-4.1-flash', 'xhigh')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
cells = []
for name, text, items in lanes:
    assert 'this round is ticket IRWB-059' in text
    text = text.replace('this round is ticket IRWB-059', 'this round is ticket IRWB-083')
    os.makedirs(f'{P}/c1w2-{name}/claude', exist_ok=True)
    open(f'{P}/c1w2-{name}/common.md', 'w').write(text)
    key = {}
    for item, cfg, harness in items:
        model, effort = MODEL[cfg]
        open(f'{P}/c1w2-{name}/{item}.md', 'w').write('')
        rnd = f'c1w2-{name}-{cfg}'
        key[item] = dict(task=f'c1w2-{name}', config=cfg, model=model, effort=effort, round=rnd,
                         harness={'claude': 'claude-code-subagent'}.get(harness, harness))
        if harness == 'pi': key[item]['tools'] = 'read,bash,edit,write'
        if harness == 'claude':
            branch = f'{rnd}/{item.lower()}'; wt = f'{WT}/{rnd}-{item.lower()}'
            key[item].update(branch=branch, worktree=wt)
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/c1w2-{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/c1w2-{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/c1w2-{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/c1w2-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
