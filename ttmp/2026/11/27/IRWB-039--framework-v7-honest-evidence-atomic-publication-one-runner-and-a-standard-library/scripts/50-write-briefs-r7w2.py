#!/usr/bin/env python3
# Round 7, wave 2: 7B choose and bind (two cells, blind review); Q-D rules and passes; Q-E1 physical IR, executor,
# lowering. Base r7w2-base, tagged after wave 1 merged and validated and these briefs are committed. Derived from 46-write-briefs-q1w0.py; T7 lanes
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


W1 = ('**Wave 1 has merged** (read the reports in `ttmp/2026/12/01/IRWB-125--*` to `IRWB-130--*` that concern you): 7A `src/framework/check/compare.ts` (`compareSampled`, `compareExact`, `hodgesLehmann`, `mannWhitneyCounts`), 7M `src/framework/measure/` (`Observation`, `Session`, `ObservationStore`, `memoryStore`, `Cost`, `exactCost`, `sampledCost`) and `src/framework/node.ts` (`fileStore`), 7C-1 `CudaLoweringParams.schedule`, Q-FW (`composeRelation` refuses unknown kinds; the differential\'s opt-in `exhaustive` and `soundCompare`; `rewriteInnermost` in `src/stdlib/term/rewrite.ts`), Q-A (`src/query/parser.ts`, `bind.ts`, `print.ts`, `corpus/query/`), Q-B (`src/query/values.ts`, `evaluate.ts`, `observe.ts`, `generate.ts`, `contract.ts`, `normal-form.ts`). The coordinator then moved `exactSum` and `BINARY64` into `src/stdlib/num/` and gave an integral FLOAT literal a `type: \'float\'` in the IR (`literalType` in `src/query/ir.ts`). '
      '**Wave 2 runs three lanes, four cells** (7B twice, Q-D, Q-E1); they share only `src/framework/index.ts`, where a lane adds exactly the names a domain or domain test of its own imports, one per line (the public-API test refuses a name nothing outside the framework imports). ')

b7 = tbrief('framework design lane (two cells are building this in parallel; a blind review chooses one)', 'five hours', """## Your task: lane 7B, `choose` and `bind` on the chain (T7 guide sections 6.2, 6.3, 6.6, 6.11, 7.6; decisions T7-1, T7-2, T7-5)
""" + W1 + """Build `ChooseTerm`, `choose`, `Alternative`, `Proposer`, `ChooseOptions`, `Decider`, `bind`, `ChoiceRecord`, `Certificate.choices` and `composeCertificate`'s concatenation in `src/framework/strategy/chain.ts`, with the decision in a new `src/framework/strategy/choose.ts` that uses 7A's comparisons and 7M's costs (an exact cost: least value, ties to the earlier alternative, margin 0, `proved` with the cost model as premise; a sampled cost: the incumbent stays unless a comparison `holds`, looks 5/10/15, alpha 0.05, margin 2 %). `flatten` must stop at a `choose`. Alternatives run as nested chains without a store and the winner is published once; a `choose` is a discharge point in fused mode; under `pending` the incumbent's pending outcome with reason `pending`.
**The interface agreed with IRWB-123** (the coordinator's diary, `ttmp/2026/12/01/IRWB-122--*/reference/01-diary.md` step 2, points 1–5), which this lane must meet:
1. each refused alternative's record carries its refusing **evidence** (`ChoiceRecord.alternatives[].evidence`), not only a reason string;
2. the certificate's relation is the chosen alternative's (law L1), and each alternative's relation is in the record;
3. `choose` runs under `runSync` when its cost is exact (no promise anywhere on that path); a sampled cost is async only, and `runSync` given one throws a clear error;
4. `bind` records the decided value in the step's report;
5. `step()` refuses a relation `transformation()` would refuse (IRWB-123 finding 2; Q-FW did the `composeRelation` half in `relation.ts`).
Tests `tests/framework/c7-choose.test.mjs`, on the CPU with toy or Typed transformations and scripted costs: the laws L1–L8 of 6.3, each a test; refusals of each kind dropped and recorded with evidence; none accepted; `pending`; the certificate (`choices` absent when no `choose` ran, so no existing certificate test changes); `bind`; point 5. Do not add barrel names (no domain imports these yet: 7T and Q-F will, with their first import). Two cells build this lane independently; write your report so a reviewer can compare designs: every choice you made where the guide left one open, and why.
""", '- **Your tests:** as above; every existing chain and driver test unchanged.\n' + NUM,
 'No existing term contains a `choose`, and `choices` is absent unless one ran: the baselines cannot move. Run the check after the change and at the end.',
 '`src/framework/strategy/chain.ts`, `src/framework/strategy/choose.ts` (new), `src/framework/strategy/index.ts`, `tests/framework/c7-choose.test.mjs` (new). Not `check/`, `measure/` (report a needed change), not any domain file, not `src/framework/index.ts`.')

qd = qbrief('new-domain rules lane', 'five hours', """## Your task: lane Q-D, rules and rewrite passes (Q1 guide section 3.5, 3.7 and section 4.1 "Q-D"; decision D8)
""" + W1 + """Create `src/query/rules.ts` (`PlanTerm`, `planSig`, `planRebuild`, the guards, rules R1–R9 of 3.5 with their side conditions, the module ↔ term conversion that keeps node ids and mints new ones), `src/query/passes.ts` (the four passes of 3.5 as framework transformations on the logical IR, run with `rewriteInnermost`; derivations from `onRewrite`; obligations `resultKept` from Q-B's `contract.ts`), `src/query/rules-verify.ts` (a `CaseSemantics` per rule; campaigns as `Evidence` with the linearity and genericity premises where they apply; use Q-FW's `exhaustive` option where a campaign covers a bounded domain), `src/query/rules-evidence.json` (generated, with fingerprints) and its generator in your ticket's `scripts/`.
**From wave 1's reports, which this lane must respect:** Q-B found the guide's normal form unsound in three places and guarded them (arithmetic in a block; pruning below `distinct`; a join reordered under a sort whose keys do not name every output column): a rule must not rely on the normal form where those guards answer `unknown`. Q-B's `resultKept` decides per query (normal form first, the differential only if it answers `unknown`). Q-B asked Q-A that sort keys name every output column so reorderings under a sort can be proved; check whether the binder does (`src/query/bind.ts`) and report it, without changing `bind.ts`. Q-B measured the differential's reuse cache at four entries (with six queries a rerun replays nothing): report its effect on your campaigns; do not change `differential.ts`.
Tests `tests/query/rules.test.mjs` (every rule's recorded evidence matches its fingerprint; every rule sound; the mutants of 3.7 that are rules refuted, each with its counterexample) and `passes.test.mjs` (every corpus query through each pass: accepted or unchanged; the certificate `exact` on `query.result`; the rules the guide names decided `proved` by the normal form, and every such decision in the corpus also run through the differential in the test, which must agree).
""", '- **Your tests:** as above.\n' + NUM,
 'A new domain cannot change them; run the check once at the end.',
 '`src/query/rules.ts`, `passes.ts`, `rules-verify.ts`, `rules-evidence.json`, `tests/query/rules.test.mjs`, `passes.test.mjs` (all new), `src/framework/index.ts` (only names you import). Not `src/query/contract.ts`, `observe.ts`, `normal-form.ts`, `bind.ts` (report a needed change; Q-E1 owns `contract.ts` and `observe.ts` this wave).')

qe1 = qbrief('new-domain execution lane', 'five hours', """## Your task: lane Q-E1, the physical IR, the executor and the lowering (Q1 guide sections 3.2 (physical), 3.3, 3.4, 3.8 and section 4.1 "Q-E1"; decisions D3, D5)
""" + W1 + """Create `src/query/physical.ts` (3.2's physical types, `PhysicalNode`, `PhysicalModule`, `PhysicalIR`, `physicalAdapter`, validator), `src/query/execute.ts` (the executor with its work count; `hashagg` summing FLOATs in arrival order, `sortagg` with `exactSum` from `src/stdlib/num/exact-sum.ts`; D3), `src/query/lower.ts` (`query.lower`, a cross-IR transformation from the logical to the physical IR whose parameter names a planner; `eligible` validating the planner's `PhysicalChoice`; enforcer sorts; correspondence entries `implements`/`enforces`; two fixed planners: `'naive'`, every join a nested loop, and `'rule'`, an equality join a hash join building on the right; Q-E2 adds `'cost'` in wave 3).
**From Q-B's report, which this lane must respect:** add the `query.physical` case to `observeQuery` in `src/query/observe.ts` and widen the check's subject port in `src/query/contract.ts` (you own both files this wave; Q-D does not edit them). Errors are strict in the reference semantics: a hash join that checks its residual condition only on key matches can disagree with the reference where the skipped rows would overflow, and INT SUM overflow is judged on the exact total. Decide how the executor meets that (evaluate the residual on every pair the reference would, or declare the error behaviour as part of the relation), and say which in your report.
Tests `tests/query/execute.test.mjs` (the executor against Q-B's evaluator on every corpus query and 100 generated databases: `exact`, or `within` for arrival-order FLOAT sums) and `lower.test.mjs` (accepted; the relation as 3.4's table says; the operator mutants of 3.7 refused).
""", '- **Your tests:** as above.\n' + NUM,
 'A new domain cannot change them; run the check once at the end.',
 '`src/query/physical.ts`, `execute.ts`, `lower.ts`, `tests/query/execute.test.mjs`, `lower.test.mjs` (all new), `src/query/observe.ts` and `contract.ts` (the physical case and the port only), `src/framework/index.ts` (only names you import). Not `src/query/model.ts` (report a needed change), `rules.ts`, `passes.ts`.')

lanes = [('r7-7b', b7, [('IRWB-131-A', 'op', 'claude'), ('IRWB-131-B', 'am', 'codex')]),
         ('r7-qd', qd, [('IRWB-132', 'op', 'claude')]),
         ('r7-qe1', qe1, [('IRWB-133', 'am', 'codex')])]
MODEL = {'op': ('opus', 'default'), 'sm': ('gpt-6.2-sol', 'medium'), 'am': ('gpt-6.2-astra', 'medium'),
         'tl': ('gpt-6.1-terra', 'low'), 'ds-x': ('lunaroute/deepseek-4.1-flash', 'xhigh')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
BASE = sys.argv[1] if len(sys.argv) > 1 else 'r7w2-base'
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
open(f'{T}/various/results/r7w2-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
