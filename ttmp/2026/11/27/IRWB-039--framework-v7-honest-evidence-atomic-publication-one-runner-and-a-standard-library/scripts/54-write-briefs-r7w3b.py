#!/usr/bin/env python3
# Round 7, wave 3b: 7C-2 Tix's schedule as a chain term; 7T the autotuner (may use the GPU, alone).
# Base r7w3b-base, tagged after 7B-P merged and the GPU validation passed and these briefs are committed. Derived from 46-write-briefs-q1w0.py; T7 lanes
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
               'GPU_RULE'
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




W3 = ('**`choose` and `bind` are merged and reviewed:** lane 7B (IRWB-131-B, chosen by a blind review, `ttmp/2026/12/01/IRWB-122--*/scripts/review-7b/90-review.md`) and its port 7B-P (IRWB-134): `choose(id, alternatives | proposer, cost, options?)`, `bind(decider, t)`, `ChoiceRecord` in `Certificate.choices`, `decide`/`rank` in `strategy/choose.ts`; a sampled `choose` runs under `run`, and under `runSync` only with `pending`. 7A\'s `compareSampled` and 7M\'s `sampledCost`, `memoryStore` and `fileStore` (`src/framework/node.ts`, Node-only) are in the framework; 7C-1 gave the lowering `CudaLoweringParams.schedule` (read its report: `{fusion, loops, warps: \'rule\'}` equals today\'s source as written, not after `inline` + `split-sum`, where `warps: \'rule\'` adds lanes today\'s plain strategy never asks for). Read the reports of IRWB-131-B, IRWB-134 and IRWB-127 first. '
      '**Wave 3b runs two lanes** (7C-2, 7T) that share no file except `src/framework/index.ts`; 7T calls the lowering only through `CudaLoweringParams.schedule`, which 7C-2 keeps. ')
NOGPU = 'Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. '
GPU = ('**The GPU is yours alone in this wave** (the GB10 through `tools/cuda-remote.mjs`): run one GPU job at a time, keep shapes small while developing (the guide\'s probe 01 measured 2–4 s per call), never run GPU work in parallel with itself, and record every GPU command and its numbers in your diary. Run `tests/tensor/autotune-gpu.test.mjs` yourself once at the end; the coordinator reruns every GPU suite at merge. ')
def tb(gpu, *a):
    t = tbrief(*a)
    assert "GPU_RULE" in t
    return t.replace("GPU_RULE", GPU if gpu else NOGPU)

c72 = tb(False, 'domain refactor lane with a byte-identity acceptance', 'four hours', """## Your task: lane 7C-2, Tix's schedule as a chain term (T7 guide sections 6.6, 6.7, 7.7; decision T7-6 (b); finding 15)
""" + W3 + """Write `scheduleTerm(plan?)` in `src/tensor/strategy.ts`: `seq(bind(fuseDecider(plan), fusePass), bind(loopsDecider(plan), loopsPass), bind(warpDecider(plan), warpPass))`, the deciders being today's rules (`chooseFusion`, `chooseLoops`, `chooseWarps`) or the plan's given values. `scheduleWith` runs it with `runSync`; `Scheduled.results` comes from the certificate's steps; `Scheduled.execution` goes. `lowerTix` (`src/tensor/cuda-contract.ts`) calls the term. Delete `schedulePlan`, `splitSchedulePlan`, `makeScheduleRegistry`, `scheduleRegistry`, the five decision algorithms and `Scheduled.execution`. **Today's schedules must come out byte for byte** (finding 15: every CUDA hash in the baselines depends on them): the plain strategy today never runs a warp decision where `schedulePlan` has no warp node, so the term must reproduce today's choice exactly in each case 7C-1's report describes, not 7C-1's independent knob. Keep the schedule memo keyed by the plan (7C-1 measured it worth keeping). Tests: `plans.test.mjs:198-214` (serializes `schedulePlan` and reruns it) and `:158-166` (reads decisions from the execution records) rewritten to assert the same schedules from `scheduleTerm`, or deleted with a line in your report saying why; `schedule.test.mjs:60-61`; `r3-tix-in-plans.test.mjs` (pins `tixAlgorithm`, which stays) unchanged.
""", '- **Your tests:** as above; every other tensor test unchanged.\n' + NUM,
 'This lane must not change them: run the check after the change and at the end, and treat any difference as a bug in the lane.',
 '`src/tensor/strategy.ts`, `src/tensor/cuda-contract.ts` (`lowerTix`\'s call), `tests/tensor/plans.test.mjs`, `tests/tensor/schedule.test.mjs` (the lines named), `src/framework/index.ts` (only names you import). Not `src/tensor/index.ts`, not any `autotune` file.')

t7 = tb(True, 'domain lane with GPU measurement', 'six hours', """## Your task: lane 7T, the Tix autotuner (T7 guide sections 5, 6.4, 6.5, 6.10, 7.8, 9; decisions T7-4 (a), T7-8, T7-9)
""" + W3 + """Create `src/tensor/autotune.ts` as 6.10 designs it: `gpuTime`, a `sampledCost` whose `key` is the unit's source hash and manifest plus the device string, and whose `sample` runs interleaved `runCudaBatch` rounds (five cases per call, T7-9); the search's stage S (schedule alternatives, the default first, as the incumbent) and stage W (split widths one reduction statement at a time, coordinate descent; T7-4 (a), no per-kernel timing), each a `choose` whose alternatives are complete pipelines ending at the lowering (law L5: a GPU time exists only for a unit); and `autotuneTix(program, fn, options)`, returning the chosen program, plan, unit and certificate with every `ChoiceRecord`. Every candidate passes `tensor.cuda-meaning` before it is timed (an alternative refused by the check is dropped and recorded). The device string comes from one `nvidia-smi --query-gpu=name,driver_version --format=csv,noheader` over ssh per session (you may add a `--describe` flag to `tools/cuda-remote.mjs` instead; that file is then yours). Use `fileStore` (`src/framework/node.ts`) under a directory the caller names; `autotune.ts` is Node-only and must not be reachable from `site-src`. Add to `src/tensor/index.ts` the exports and to `src/framework/index.ts` exactly the framework names you import.
Tests: `tests/tensor/autotune.test.mjs` (CPU: a scripted `Cost`, and the check through `createCudaLowering`'s injectable `executeBatch` fed by the reference interpreter: the search proposes 6.10's alternatives for softmax and attention, never measures a refused one, and returns the incumbent when the scripted times are equal; replay of a recorded `ChoiceRecord` from its observations gives the same choice) and `tests/tensor/autotune-gpu.test.mjs` (softmax and attention at reduced shapes, `[1024, 256]` and `[256, 64]`: the chosen unit is checked; every switch has a `holds` comparison; replaying the record gives the same choice). The acceptance script of section 9 goes in your ticket's `scripts/` (the coordinator runs it on the full corpus shapes at the end of the round); run it yourself on two programs at reduced shapes and report the numbers.
""", '- **Your tests:** as above.\n' + NUM,
 'Nothing calls the autotuner from the baselined paths: they cannot move. Run the check once at the end.',
 '`src/tensor/autotune.ts` (new), `src/tensor/index.ts` (exports), `tests/tensor/autotune.test.mjs`, `autotune-gpu.test.mjs` (new), `tools/cuda-remote.mjs` (only a `--describe` flag, if you add it), `src/framework/index.ts` (only names you import). Not `src/tensor/strategy.ts`, `cuda-contract.ts` (7C-2 owns them; report a needed change).')

lanes = [('r7-7c2', c72, [('IRWB-136', 'sm', 'codex')]),
         ('r7-7t', t7, [('IRWB-137', 'op', 'claude')])]
MODEL = {'op': ('opus', 'default'), 'sm': ('gpt-6.2-sol', 'medium'), 'am': ('gpt-6.2-astra', 'medium'),
         'tl': ('gpt-6.1-terra', 'low'), 'ds-x': ('lunaroute/deepseek-4.1-flash', 'xhigh')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
BASE = sys.argv[1] if len(sys.argv) > 1 else 'r7w3b-base'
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
open(f'{T}/various/results/r7w3b-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
