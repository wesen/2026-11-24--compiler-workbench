#!/usr/bin/env python3
# Round 7, wave 1 (IRWB-122 T7 and IRWB-123 Q1 together): 7A, 7M, 7C-1 (T7); Q-FW, Q-A, Q-B (Q1).
# Base r7w1-base, tagged after Q0 merged and these briefs are committed. Derived from 46-write-briefs-q1w0.py; T7 lanes
# get the T7 guide in their diary paragraph (DIARY is swapped per brief).
import json, os, sys
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '12-write-briefs-p4b.py')).read()
src = src[: src.index("terms = brief(")]
ns = {'__file__': os.path.join(here, '12-write-briefs-p4b.py')}
exec(compile(src, '12-write-briefs-p4b.py', 'exec'), ns)
T, P, TK = ns['T'], ns['P'], ns['TK']
QT = 'ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose'
QG = QT + '/design-doc/01-q1-intern-guide-a-relational-query-language.md'
ns['DIARY'] = (ns['DIARY'].replace('under `ttmp/2026/11/28/`', 'under `ttmp/2026/12/01/`').replace(ns['GUIDE'], QG)
               .replace('explains the system and this round, including your lane', 'is Q1\'s intern guide (a relational query language, `src/query/`): read sections 1–2, section 3 for the parts your lane builds, section 4 (lanes, file ownership, waves) and section 5 (findings) in full; the decisions D1–D10 of its section 7 are taken as recommended there, with D6 (b): a plan view in the workbench in wave 3 (the coordinator\'s diary, `' + QT + '/reference/01-diary.md` step 2); its probes are in `' + QT + '/scripts/` (run them, do not edit them)')
               + ' **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket\'s `scripts/`,** numbered (`01-...`). '
               '**Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. '
               'Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. '
               '**Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-122 and IRWB-123 tickets (their guides and probes). **A new domain must not change Typed\'s or Tix\'s behaviour:** the baselines must print `no differences`.')
brief = ns['brief']
brief.__globals__['DIARY'] = ns['DIARY']
SUITES_OLD = '- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.'
SUITES_NEW = '- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, `tests/labs/*.test.mjs`, `tests/query/*.test.mjs` (once it exists), and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.'
def qbrief(*a):
    t = brief(*a)
    assert SUITES_OLD in t
    return t.replace(SUITES_OLD, SUITES_NEW).replace('this round is ticket IRWB-059', 'this round is ticket IRWB-123 (Q1)')

NUM = ('- **Your numbers:** framework declarations and the public barrel\'s size (`node --test tests/framework/c0-laws.test.mjs` prints both) and lines of `src/query` (and of any framework file you touch), before and after. Every test you add listed with what it checks.')


Q_DIARY = ns['DIARY']
AT = 'ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison'
AG = AT + '/design-doc/01-t7-intern-guide-autotuning-by-measured-cost.md'
T_DIARY = (Q_DIARY.replace(QG, AG)
           .replace("is Q1's intern guide (a relational query language, `src/query/`): read sections 1–2, section 3 for the parts your lane builds, section 4 (lanes, file ownership, waves) and section 5 (findings) in full; the decisions D1–D10 of its section 7 are taken as recommended there, with D6 (b): a plan view in the workbench in wave 3 (the coordinator's diary, `" + QT + "/reference/01-diary.md` step 2); its probes are in `" + QT + "/scripts/` (run them, do not edit them)",
                    "is T7's intern guide (autotuning Tix schedules by measured GPU cost; `choose`, `bind` and measured evidence in the framework): read sections 1–3, section 6 for the design your lane builds, section 7 (lanes, ownership, waves) and section 8 (findings) in full; the decisions T7-1–T7-10 of its section 7.10 are taken as recommended there, with T7-4 (a): no per-kernel timing this round, and the interface reconciled with IRWB-123 (the coordinator's diary, `" + AT + "/reference/01-diary.md` step 2); its probes are in `" + AT + "/scripts/` (run the CPU ones if useful; do not edit them)"))
assert T_DIARY != Q_DIARY and AG in T_DIARY
def tbrief(*a):
    brief.__globals__['DIARY'] = T_DIARY
    try: return qbrief(*a).replace('this round is ticket IRWB-123 (Q1)', 'this round is ticket IRWB-122 (T7)')
    finally: brief.__globals__['DIARY'] = Q_DIARY

WAVE = ('**Round 7, wave 1** runs six lanes at once (T7: 7A, 7M, 7C-1; Q1: Q-FW, Q-A, Q-B); they share only `src/framework/index.ts`, where each lane adds exactly the names it exports or imports, one per line (the public-API test requires every barrel name to be imported somewhere outside the framework, or used by a domain test, so add a name only together with its first importer or its test, and say which). ')

a7 = tbrief('framework library lane', 'three hours', """## Your task: lane 7A, the measured comparison (T7 guide sections 6.4, 6.11, 7.2)
""" + WAVE + """Create `src/framework/check/compare.ts`: `compareSampled`, `compareExact`, `hodgesLehmann` (the speedup estimate with Moses' interval), `mannWhitneyCounts`, the exact Mann–Whitney null distribution for up to 30 samples per side (the recursion of 7.2; probe 02's `uCounts` is a reference) and the normal approximation with tie correction above; results as framework `Evidence` (`claim`, `verdict`, strength `sampled` for a sampled comparison, `proved` with the cost model as premise for an exact one, `counts`, `detail` with the estimate, interval, margin and confidence). Export through `src/framework/check/index.ts` and the barrel. Tests `tests/framework/c7-compare.test.mjs` as listed in 7.2 (published table values; Moses' k; `compareSampled(x, x)` fails with speedup [1, 1]; a 20 % shift holds; a 1 % shift under a 2 % margin fails; interleaved samples unknown; ties; `compareExact`). Rerun probe 02's power table against your function in a script in your ticket's `scripts/` and report the comparison.
""", '- **Your tests:** `tests/framework/c7-compare.test.mjs`.\n' + NUM,
 'A new module with no caller cannot change them; run the check once at the end.',
 '`src/framework/check/compare.ts` (new), `src/framework/check/index.ts`, `src/framework/index.ts` (your names), `tests/framework/c7-compare.test.mjs` (new). Nothing else.')

m7 = tbrief('framework library lane', 'three hours', """## Your task: lane 7M, observations, costs and stores (T7 guide sections 6.5, 6.11, 7.3; decision T7-3 (c))
""" + WAVE + """Create `src/framework/measure/observations.ts`, `cost.ts`, `index.ts` (`Observation`, `Session`, `ObservationStore`, `memoryStore`, `sessionKey`, `Cost`, `exactCost`, `sampledCost` with `observe(candidates, n)` exactly as 7.3 describes: identical keys measured once; a session per sorted key set; rounds in a seeded shuffled order, recorded; `fresh` ignores the store), `src/framework/measure/file-store.ts` and the Node-only entry `src/framework/node.ts` (`fileStore(dir)`; atomic writes so two concurrent writers leave one whole session). Teach `tests/framework/public-api.test.mjs` the rule of 7.3: a Node-only module (`src/tensor/autotune.ts` later, `tools/`) may import `src/framework/node.ts`; nothing reachable from `site-src` may. Tests `tests/framework/c7-measure.test.mjs` as 7.3 lists, with a scripted sampler. Do not use the GPU; nothing here measures anything real.
""", '- **Your tests:** `tests/framework/c7-measure.test.mjs`; `public-api.test.mjs` with the new rule.\n' + NUM,
 'New modules with no caller cannot change them; run the check once at the end.',
 '`src/framework/measure/` (new), `src/framework/node.ts` (new), `src/framework/index.ts` (your names), `tests/framework/public-api.test.mjs` (the Node-only rule only), `tests/framework/c7-measure.test.mjs` (new). Nothing else.')

c71 = tbrief('domain lane with a byte-identity acceptance', 'three hours', """## Your task: lane 7C-1, the lowering takes a schedule plan (T7 guide sections 6.10, 7.4; finding 1; decision T7-10)
""" + WAVE + """Add `CudaLoweringParams.schedule?: SchedulePlan` (`src/tensor/cuda-contract.ts`) and `LoweringOptions.schedule` (`src/tensor/index.ts`), with `SchedulePlan` as 6.10 defines it (the fusion choice: the rule, unfused, or a given `FusionChoice`; loops: the rule or none; warps: the rule or none; split widths per statement where 6.10 says). `lowerTix` builds the schedule from the plan when one is given and calls `scheduleFunction` exactly as today when none is (finding 1: today `fuse: false` also turns tiling off, `strategy.ts:285`; with a plan the two are independent). An ineligible `FusionChoice` is an `ineligible` outcome with `fusionEligible`'s reason, not a throw. `split-lowering.ts` passes its plan the same way. Measure scheduling time per corpus function (a script in your ticket's `scripts/`): under 1 ms, delete the schedule memo (`strategy.ts:268`); otherwise key it by `canonical([fn, plan])` (decision T7-10). The lowering's version stays `'5'` (no plan is today's behaviour). Tests `tests/tensor/schedule-plan.test.mjs` as 7.4 lists: for every corpus program `{ fusion: 'rule', loops: 'rule', warps: 'rule' }` gives today's source byte for byte; `{ fusion: 'unfused', loops: 'rule' }` gives tiled contraction kernels; an ineligible choice gives `ineligible`.
""", '- **Your tests:** `tests/tensor/schedule-plan.test.mjs`; every existing tensor test unchanged.\n' + NUM,
 'This lane must not change them: the baselines print `cudaSource` with no plan. Run the check after the change and at the end.',
 '`src/tensor/cuda-contract.ts` (`CudaLoweringParams`, `lowerTix`), `src/tensor/strategy.ts` (`scheduleWith` with a plan; the memo), `src/tensor/index.ts` (`LoweringOptions.schedule`), `src/tensor/split-lowering.ts`, `tests/tensor/schedule-plan.test.mjs` (new). Not `src/framework/`.')

qfw = qbrief('framework and library lane', 'three hours', """## Your task: lane Q-FW, framework and library additions for a third domain (Q1 guide section 4.1 "Q-FW" with 3.4, 3.5, 3.7; findings 2, 7, 8; decisions D8, D9, D10)
""" + WAVE + """Three domain-independent, opt-in additions; Typed and Tix must be unchanged:
1. **Relations** (`src/framework/relation.ts` only): `composeRelation` returns `undefined` for a kind it does not know instead of treating it as `exact` (finding 2). The other half, `step()` refusing a relation `transformation()` would refuse, belongs to IRWB-122's lane 7B, which owns `strategy/chain.ts` this round (D9): do not edit `chain.ts`.
2. **Differential strength** (`src/framework/contracts/differential.ts`, the tally): `DifferentialSpec.exhaustive?: { domain: string }` (a differential whose cases cover a declared bounded domain reports `proved` with the domain as premise) and `soundCompare?: true` (a disagreement found by a sound comparison is a proved failure, `fails/proved`, with the witness), both defaulting to today's tally byte for byte (finding 7, D10).
3. **`rewriteInnermost`** (`src/stdlib/term/rewrite.ts`, exported from `src/stdlib/index.ts`): a fixpoint innermost rewrite driver over `stdlib/term`'s rules, with a step bound and an `exhausted` result (section 3.5, finding 8, D8).
Do **not** add barrel names that no domain imports yet (the public-API test refuses them); Q1's lanes add the names they import. Tests: `tests/framework/c7-relations.test.mjs` (unknown kinds not composed; existing kinds unchanged), additions to the differential's tests (both options; absent options give byte-identical tallies), `tests/stdlib/rewrite-innermost.test.mjs` (fixpoint, the bound, `exhausted`).
""", '- **Your tests:** as above.\n' + NUM,
 'The baselines record no evidence, so the strength options cannot move them; run the check once at the end.',
 '`src/framework/relation.ts`, `src/framework/contracts/differential.ts` (the tally and the spec type), `src/stdlib/term/rewrite.ts`, `src/stdlib/index.ts`, the new tests, and the differential\'s existing test file for additions. Not `strategy/chain.ts`, not `src/framework/index.ts` unless a test of yours imports a name through it.')

qa = qbrief('new-domain front-end lane', 'four hours', """## Your task: lane Q-A, the front end (Q1 guide section 3.1 and section 4.1 "Q-A"; decisions D1, D2, D4)
""" + WAVE + """Q0 (IRWB-124) has merged: `src/query/model.ts` and `src/query/ir.ts` are the types you produce; read them and its report first, and do not change them (report a needed change instead). Create `src/query/parser.ts` (the subset of 3.1: `CREATE TABLE`, `STATS`, `QUERY … AS SELECT …`; positions on every error), `src/query/bind.ts` (scopes and aliases; column ids `alias.column`; types and nullability under three-valued NULL (D2); `GROUP BY` validity; `HAVING` above the aggregate; `ORDER BY` by output name or expression with 3.1's tie-breaking keys appended, and `LIMIT` only under `ORDER BY` (D4); node ids `n1, n2, …` in post-order; statistics defaults), `src/query/print.ts` (the algebra tree of 2.3 for the logical IR), and `corpus/query/{shop,uni,graph}/main.sql` (about ten queries each, covering every construct of 3.1, the worked example of 2.3 among them). Every plan you build must pass `ir.ts`'s validator. Tests `tests/query/parser.test.mjs` and `bind.test.mjs` (the corpus plans printed and compared with expected trees; the binder's errors: unknown table, unknown column, ambiguous column, ungrouped column, aggregate in `WHERE`, `LIMIT` without `ORDER BY`).
""", '- **Your tests:** as above.\n' + NUM,
 'A new domain cannot change them; run the check once at the end.',
 '`src/query/parser.ts`, `bind.ts`, `print.ts`, `corpus/query/`, `tests/query/parser.test.mjs`, `bind.test.mjs` (all new), `src/framework/index.ts` (only names you import). Not `src/query/model.ts`, `ir.ts`.')

qb = qbrief('new-domain semantics lane', 'five hours', """## Your task: lane Q-B, semantics and checks (Q1 guide sections 3.3, 3.4, 3.7 and section 4.1 "Q-B"; decisions D2, D3, D4)
""" + WAVE + """Q0 (IRWB-124) has merged: `src/query/model.ts` and `src/query/ir.ts` are the types you evaluate; read them and its report first, and do not change them (report a needed change instead). Create `src/query/values.ts` (three-valued logic, comparison, ordering with NULLs first ascending, `exactSum`), `evaluate.ts` (the definitional interpreter of the logical IR over in-memory tables, `QueryError`), `observe.ts` (outcomes, canonical rows, the bag or list observation `query.result`, `sameOutcomes` with 3.4's float-aggregate pairing), `generate.ts` (random and exhaustive-small databases respecting keys and nullability, reproducible by seed), `contract.ts` (`resultInvariant`, `resultAgrees` as a `differentialCheck` comparing observations, the per-query `byParts` wrapper, `resultKept`), `normal-form.ts` (`skeleton`, `spjNormalForm`; a normal-form comparison answers `holds/proved` or `unknown`, never `fails`). Build test plans by hand from `model.ts`; you do not need the parser (Q-A writes it in parallel). Do not wait for Q-FW: `differentialCheck`'s `bind` callback takes `{ origin, candidate }` structurally. Tests as 4.1 lists: `values` (truth tables; `exactSum` against an exact rational sum as BigInt fractions), `evaluate` (hand-computed results, 2.3's database and query: `[(Bergen, 3, 17), (Tromsø, 1, 8)]`), `observe`, `generate`, `contract` (probe 03's wrong pushdown refused with a witness; a correct one accepted), `normal-form`.
""", '- **Your tests:** as above.\n' + NUM,
 'A new domain cannot change them; run the check once at the end.',
 '`src/query/values.ts`, `evaluate.ts`, `observe.ts`, `generate.ts`, `contract.ts`, `normal-form.ts`, their six test files in `tests/query/` (all new), `src/framework/index.ts` (only names you import). Not `src/query/model.ts`, `ir.ts`.')

lanes = [('r7-7a', a7, [('IRWB-125', 'sm', 'codex')]),
         ('r7-7m', m7, [('IRWB-126', 'tl', 'codex')]),
         ('r7-7c1', c71, [('IRWB-127', 'ds-x', 'pi')]),
         ('r7-qfw', qfw, [('IRWB-128', 'sm', 'codex')]),
         ('r7-qa', qa, [('IRWB-129', 'sm', 'codex')]),
         ('r7-qb', qb, [('IRWB-130', 'op', 'claude')])]
MODEL = {'op': ('opus', 'default'), 'sm': ('gpt-6.2-sol', 'medium'), 'am': ('gpt-6.2-astra', 'medium'),
         'tl': ('gpt-6.1-terra', 'low'), 'ds-x': ('lunaroute/deepseek-4.1-flash', 'xhigh')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
BASE = sys.argv[1] if len(sys.argv) > 1 else 'r7w1-base'
cells = []
for name, text, items in lanes:
    os.makedirs(f'{P}/{name}/claude', exist_ok=True)
    open(f'{P}/{name}/common.md', 'w').write(text)
    key = {}
    for item, cfg, harness in items:
        model, effort = MODEL[cfg]
        open(f'{P}/{name}/{item}.md', 'w').write('')
        rnd = f'{name}-{cfg}'
        key[item] = dict(task=name, config=cfg, model=model, effort=effort, round=rnd,
                         harness={'claude': 'claude-code-subagent'}.get(harness, harness))
        if harness == 'pi': key[item]['tools'] = 'read,bash,edit,write'
        if harness == 'claude':
            branch = f'{rnd}/{item.lower()}'; wt = f'{WT}/{rnd}-{item.lower()}'
            key[item].update(branch=branch, worktree=wt)
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}, from tag {BASE}). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/r7w1-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
