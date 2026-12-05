#!/usr/bin/env python3
# IRWB-083: consolidation phase 1, wave 1 briefs: 1A evidence in the framework (IRWB-084, Opus), 4A' a rewrite driver
# (IRWB-085-A/B), 4B SCC and one call graph (IRWB-086-A/B), 4C the error bound (IRWB-087-A/B); library lanes on Pi GLM
# 5.3 high and DeepSeek Flash xhigh. 4D deferred (guide finding 12). The user, 2026-11-28: "go ahead  as you suggest".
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

l1a = brief('framework lane', 'four hours', """## Your task: lane 1A, evidence in the framework (guide section 4; design 4.3, 4.5, 13.1, 13.2)
Phase 0's spike (IRWB-081-A) merged prototype types in `src/framework/check/` and showed that a function check, a differential and a v6 contract can all be one `Check`, with a publication handle. This lane makes that the framework's own evidence path, beside today's, with existing behaviour unchanged.

1. **Evidence:** `Verdict`, `Strength`, `Evidence`, `all`, `firstDecided` and `byParts` in `src/framework/check/`, with **the laws as phase 0 corrected them** (design 13.1, guide 2.6):
   - `all` on `fails` takes the strength of the **strongest** failing part. Add the missing test: `c0-laws.test.mjs` checks only the `holds` row (guide finding 6).
   - `firstDecided` is monotone under the order in which a lower-strength verdict lies below a higher one. State it, and test it.
2. **The differential returns `Evidence` with `counts`** (unit `case`). `CheckResult.ok` is derived from the verdict and keeps its shape. A property fact's id fingerprints its `CheckResult` (`analysis-manager.ts:1058-1064`): say in your report which fact ids change, if any.
3. **The runner records evidence for every obligation,** function obligations included (13.1, correction 4: a bare differential is recorded nowhere today).
4. **`Outcome` as a value:** a new generator beside `runTransformation` returns `Outcome` (`accepted | unchanged | ineligible | rejected | undecided`). **`runTransformation` keeps throwing,** because `strategy/chain.ts:195-205` calls it and catches `PassError('illegal')`. The existing drivers go through `orThrow`, so every caller behaves as today.
5. **The publication handle:** spike A's `contractCheck` and `Publication` become the runner's way to discharge a v6 contract as a `Check`. A contract's deferred execution commits at the one publication point and rolls back on any other exit.

**Rules:**
- Rename nothing in `check/`: `typed/backend/chain.ts:19-20`, `strategy/chain.ts:38-39` and the law tests import it.
- Do not add `check/` to the `contracts/` or `strategy/` barrels. `Check`, `Evidence` and `Relation` each exist twice (guide 4.6).
- **Decision point:** if the `Outcome` generator would duplicate most of `runTransformation`, factor the shared steps and say how in your design note.
""", '- **Your evidence:** `tests/framework/c1-evidence.test.mjs` (the corrected laws, evidence recorded for each obligation form, `Outcome` per status, `orThrow` equal to today\'s behaviour); the law tests still passing; the design note.',
 'This step must not change them.',
 '`src/framework/check/*`; `src/framework/contracts/differential.ts` (result types, `tally`, the invariant\'s `result`); `src/framework/contracts/types.ts` (`CheckResult` only); `src/framework/passes/transformation.ts`; `src/framework/passes/define-pass.ts` (`publishAccepted`, `PassResult`, `discardEvidence` only); new `src/framework/passes/outcome.ts` or a file under `check/`; new tests. Not `src/framework/strategy/`, `analysis-manager.ts`, `typed/backend/chain.ts`, `tensor/chain.ts`, any domain file or `src/stdlib/`. If you find you need one, stop and report.')

l4a = brief('library move with two cells', 'two hours', """## Your task: lane 4A′, a rewrite driver in `stdlib/term` (guide section 5)
`src/stdlib/term` matches rules but has no driver to "rewrite every matching site, children first". So `src/tensor/passes.ts` holds three copies of that loop, and `src/tensor/split-k.ts` holds a fourth, plus its own copy of the Tix term signature `exprSig`.

1. **The driver:** add `src/stdlib/term/rewrite.ts`, a children-first driver over any `Signature`, with its tests in `tests/stdlib/rewrite.test.mjs`. Port the four loops onto it.
2. **The signature:** export the Tix term signature from `passes.ts`, so `split-k.ts` stops copying it. **Keep today's behaviour exactly** (guide finding 7):
   - `split-k`'s private signature lacks the `:fused` suffix, so today it splits fused sums and drops their mark.
   - With the shared signature it would not match them at all.
   - No baseline or test covers `split-k` after `contract`, so add a test that pins today's behaviour.
   - Keep a separate matching signature for `split-k`, with a comment that names the choice, which belongs to a later lane (2C).
3. **The barrel:** export `poly.ts` and `rewrite.ts` from the term block of `src/stdlib/index.ts`.
""", '- **Your evidence:** the driver\'s tests; the four ports; the pinned test of `split-k` after `contract`; CUDA source and `optimizeTix` revisions unchanged (the baselines).',
 'This step must not change them.',
 '`src/stdlib/term/rewrite.ts` (new), `src/stdlib/index.ts` (term block only), `src/tensor/passes.ts`, `src/tensor/split-k.ts`, and new tests. Nothing else.')

l4b = brief('library move with two cells', 'two and a half hours', """## Your task: lane 4B, SCC and one call graph (guide section 6)
1. **Tarjan's SCC** goes into `src/stdlib/graph/scc.ts`, with tests, and `src/typed/backend/frequency.ts` uses it. Its block order (reverse postorder) must stay identical, because frequencies feed the allocator; the baselines check the images.
2. **One call graph in `src/typed/parts.ts`,** replacing the **five** walks:
   - the four set-valued ones (guide 6.1 lists them);
   - inline's call-site counter (`inline.ts:440-450`), which counts multiplicities.

   `mutate.ts`'s call-graph functions take a `Store`, and two tools call them (`tools/mutation-classify.mjs:71`, `tools/mutation-score-candela.mjs:151`). So the call graph needs a store variant, which must map function ids to names, because `ValueRec.fn` holds the id. Keep the tools working unchanged.
3. **Prove it is the same graph:** extend the guide's probe 01 (in the IRWB-083 ticket's `scripts/`) to compare callee sets **and call-site counts** on every corpus project, at r0 and after every pass of O2 and `speed`, before and after your change.
""", '- **Your evidence:** the SCC tests; the comparison of the graphs (sets and counts) on the corpus; images unchanged (the baselines).',
 'This step must not change them.',
 '`src/stdlib/graph/scc.ts` (new), `src/stdlib/index.ts` (graph block only), `src/typed/backend/frequency.ts`, `src/typed/parts.ts`, `src/typed/inline.ts`, `src/typed/passes.ts` (`dfe` only), `src/typed/mutate.ts` (`callGraph`, `affected`, `closure` only), and new tests and scripts. Not the tools.')

l4c = brief('library move with two cells', 'two hours', """## Your task: lane 4C, the error bound into `stdlib/num` (guide section 7.1; decision D4)
`src/tensor/error-bound.ts` is a running rounding-error bound (Higham) for binary32. It is standard theory, and round 7's tensor cores will need it for another format.

1. **Move it** to `src/stdlib/num/error-bound.ts` with a **format parameter** `{ u, eta, max, round }` (guide finding 11):
   - `round` is the format's rounding function, which today is `Math.fround` in `constantBound`.
   - Today's `U` is widened by 2^-26, so it is not binary32's unit roundoff. Keep the widening as part of the binary32 format value, and say why in a comment.
   - Include T11's `fmaBound` and `fusedSumBound`.
2. **The Tix side:** the tree walk stays in `tensor/evaluate.ts`. `tensor/error-bound.ts` becomes the binary32 instance and re-exports the same names, so `evaluate.ts` and `contract.ts` are unchanged.
3. **Test the format parameter** with a second format, for example binary16 or bfloat16's `u` and `max`: bounds must be valid upper bounds on random evaluations, checked against higher precision.
""", '- **Your evidence:** the library tests, including a second format; the Tix suites unchanged; the baselines.',
 'This step must not change them: bounds for binary32 are bit-identical.',
 '`src/stdlib/num/error-bound.ts` (new), `src/stdlib/index.ts` (num block only), `src/tensor/error-bound.ts`, and new tests. Not `src/tensor/evaluate.ts` or `contract.ts`.')

lanes = [('1a', l1a, [('IRWB-084', 'op', 'claude')]),
         ('4a', l4a, [('IRWB-085-A', 'g-h', 'pi'), ('IRWB-085-B', 'ds-x', 'pi')]),
         ('4b', l4b, [('IRWB-086-A', 'g-h', 'pi'), ('IRWB-086-B', 'ds-x', 'pi')]),
         ('4c', l4c, [('IRWB-087-A', 'g-h', 'pi'), ('IRWB-087-B', 'ds-x', 'pi')])]
MODEL = {'op': ('opus', 'default'), 'g-h': ('lunaroute/glm-5.3', 'high'), 'ds-x': ('lunaroute/deepseek-4.1-flash', 'xhigh')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
cells = []
for name, text, items in lanes:
    assert 'this round is ticket IRWB-059' in text
    text = text.replace('this round is ticket IRWB-059', 'this round is ticket IRWB-083')
    os.makedirs(f'{P}/c1-{name}/claude', exist_ok=True)
    open(f'{P}/c1-{name}/common.md', 'w').write(text)
    key = {}
    for item, cfg, harness in items:
        model, effort = MODEL[cfg]
        open(f'{P}/c1-{name}/{item}.md', 'w').write('')
        rnd = f'c1-{name}-{cfg}'
        key[item] = dict(task=f'c1-{name}', config=cfg, model=model, effort=effort, round=rnd,
                         harness={'claude': 'claude-code-subagent'}.get(harness, harness))
        if harness == 'pi': key[item]['tools'] = 'read,bash,edit,write'
        if harness == 'claude':
            branch = f'{rnd}/{item.lower()}'; wt = f'{WT}/{rnd}-{item.lower()}'
            key[item].update(branch=branch, worktree=wt)
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/c1-{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/c1-{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/c1-{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/c1-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
