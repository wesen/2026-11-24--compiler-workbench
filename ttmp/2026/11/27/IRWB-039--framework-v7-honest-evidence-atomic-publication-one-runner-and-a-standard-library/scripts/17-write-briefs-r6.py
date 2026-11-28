#!/usr/bin/env python3
# IRWB-074: round 6 briefs: J1 symbolic selection check, J2 meaning-check cost (F45, F46), T10 split-K, T11 FMA.
# Cells: Opus (Agent tool, wrapper prompts) and Codex Sol/Astra low (launcher 18-). The user, 2026-11-28: "ok, do 1, 2"
# and "cut down on fable, you can use sol / astra if needed".
import json, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '12-write-briefs-p4b.py')).read()
src = src[: src.index("terms = brief(")]
ns = {'__file__': os.path.join(here, '12-write-briefs-p4b.py')}
exec(compile(src, '12-write-briefs-p4b.py', 'exec'), ns)
T, P, TK, SYN = ns['T'], ns['P'], ns['TK'], ns['SYN']
GUIDE = 'ttmp/2026/11/28/IRWB-074--round-6-finish-the-justification-chain-symbolic-selection-check-meaning-check-cases-once-and-split-k-and-fma-under-the-derived-error-bound/design-doc/01-intern-guide-checking-instruction-selection-the-meaning-check-s-cost-split-k-and-fma-contraction.md'
ns['DIARY'] = (ns['DIARY'].replace(ns['GUIDE'], GUIDE).replace('this round, including your lane', 'this round (round 6), including your lane; the earlier guides and reports it points to explain the rest')
               + ' **Write your design note before you change code** and commit it first. **Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started.')
brief = ns['brief']
brief.__globals__['DIARY'] = ns['DIARY']
RESEARCH = ('This is a research lane with two cells working independently on the same brief; the coordinator compares them. '
            'Keep **existing pipelines, options and baselines unchanged**: new behaviour goes behind a new option, pass or pipeline. '
            'Your report states the question, the design, the measurements (with the commands that produced them), what held and what did not, and what you would do next.')
GPU = ('**The GPU** (an NVIDIA GB10 on a remote machine, reached by `tools/cuda-remote.mjs` over ssh) is shared with one other lane this round. '
       'Correctness runs may overlap; **every timing run must use `--timed`**, which holds an exclusive lock on the GPU for the run. Keep runs short, and do not run the whole GPU suite more than you need to.')

j1 = brief('research lane', 'five hours', RESEARCH + """

## Your task: J1, translation validation of instruction selection
Round 5 (IRWB-071-B, merged; `src/typed/backend/mach.ts`, `equations.ts`, `mach-interp.ts`, `steps.ts`) made each backend step a checked transformation. Coalescing, allocation and encoding are checked exactly on every run; **selection is checked only by sampling** (`rv32.mach-agrees`, against the evaluator through the machine-IR interpreter) and a bug is located to a statement, not an instruction.

**The question:** can selection be validated exactly per run, by symbolic evaluation per block (translation validation, Necula), and how much does it cost?
- Evaluate each `typed.blocks` block and the machine code selected for it symbolically into terms over the same inputs (the block's live-in values and memory), and compare them up to the RV32 bit-vector semantics: normalize both with the term library (`src/stdlib/term`) and the decision procedures round 5 added (`src/typed/rules/decide.ts`: polynomial normal forms over Z/2^32, shift congruence), with memory as a sequence of loads and stores.
- Where the comparison cannot decide (a construct the normal forms do not cover), say so: the result is *inconclusive*, and the sampled check stays as the fallback for that block. Report the share of blocks decided.
- A bug is located to the first instruction whose term differs.
- **Normal forms over terms:** `polynomial` in `decide.ts` reads rule patterns (`Pat | Tpl`), not arbitrary terms, so you need a term-generic version (domain-independent parts in `src/stdlib/term`).
- **Range facts are premises:** selection drops division-by-zero and overflow tests where value ranges prove them unnecessary, so the check is exact *relative to those facts*: record them as the check's premises (which analysis, which fact), not as silent assumptions.

**Acceptance:** images byte-identical; round 5's selection plants (inverted branch, `add` selected as `sub`, and others you add) rejected exactly and located to an instruction; the share of corpus blocks decided; the cost against selection and against the sampled check (round 5: the sampled check costs 13.5× `compileImage`). **Decision point:** if fewer than half the corpus blocks can be decided, report which constructs block it and keep the sampled check as the default.
""", '- **Your evidence:** the plant table (bug, located instruction); the decided-share table; the cost table; the design note.',
 'This step must not change them: images are byte-identical.',
 '`src/typed/backend/` (new modules for the symbolic check; `steps.ts` to plug it in), `src/typed/rules/decide.ts` (additions), `src/stdlib/term/` (additions only, domain-independent), and tests. Not `src/framework/`, `src/typed/evaluate.ts`, `src/typed/analyses.ts` or `src/tensor/`.')

j2 = brief('performance fix with a target', 'four hours', """## Your task: J2, the meaning check's cost (BACKLOG F45 and F46)
Round 5 (IRWB-069, merged) keyed Typed's analyses by function part through the core runtime, so an edit recomputes only the edited function's analyses (8–146× less per edit). But E1 (checking one edit, IRWB-066's benchmark; IRWB-069's copy in its ticket's `scripts/`) barely moved, because the meaning check dominates: `src/framework/contracts/differential.ts` `prepare` regenerates and digests every case of the program on every check (56% of the meaning check in a profile; 18–22 s of CPU per edit on Candela).

**What already exists (guide section on J2):** verdicts are replayed per call closure since IRWB-004. What grows with the program is `prepare` regenerating and digesting every case on each *reuse*, to check the reuse key (`differential.ts`, the `REUSE.get(key)` branch, about lines 233–236). Checking that once per key may give most of the factor on its own, so **do item 1, measure E1, then do item 3 only if E1 is still far from the target**, and report which item gave what.

1. **Cases once per revision:** generate and digest a program's cases once, keyed by what they depend on (the inputs' fingerprints), and reuse them across checks; compute the digest by parts or incrementally.
2. **F46:** the gated Candela 100-case check (`IRWB_CANDELA=1 node --test tests/typed/candela.test.mjs`) throws `RangeError: Invalid string length` in `caseDigest` (it fails at the base too; IRWB-069's `scripts/21-candela-100-case-check.mjs` reproduces it). Fix the digest so it does not build one giant string.
3. **The meaning check by call closure:** with F44's `separable` analyses (`analysis-manager.ts`), make the Typed meaning check separable by call closure, so an edit re-checks only the functions whose closure contains the edited function.
4. **Measure E1 again** on the real path, before and after: the target is the factor IRWB-066's prototype showed (Candela 684 against 18,454 ms per edit).
""", '- **Your evidence:** E1 before and after on chess and Candela; the Candela 100-case check passing; tests that an edit re-checks only its closure and that the cached cases equal regenerated ones.',
 'This step must not change them.',
 '`src/framework/contracts/differential.ts`, `src/framework/contracts/analysis-manager.ts`, `src/framework/core/` (only if the cache needs it), `src/typed/evaluate.ts` and `src/typed/cases-strong.ts` (case generation only), the Typed meaning-check definition, and tests. Not `src/typed/backend/`, `src/typed/rules/` or `src/tensor/`.')

t10 = brief('research lane on the GPU', 'five hours', RESEARCH + ' ' + GPU + """

## Your task: T10, split-K and parallel reductions (BACKLOG T10)
`split-sum` (`src/tensor/passes.ts`) reassociates a sum explicitly, checked under tolerance; since round 5 the tolerance can be the **derived bound** (`src/tensor/error-bound.ts`, `meaningGate(origin, relation, { rule: 'running' })` in `src/tensor/contract.ts`). A split-K GEMM is a split-sum program lowered with one block per partial sum; a warp-parallel tree reduction is a nested split.

**The split model (read before designing):** the split width is now **per extent** (`width` on `blocks`/`tail` extents, `extentWidth` in `src/tensor/model.ts`, checked by `ir.ts`; the default is still 4, so existing programs are unchanged; `tests/tensor/split-width.test.mjs`). `split-sum`'s guard accepts only a sum over one whole `dim` axis, so splits do not nest today, and `contractionForm` (`cuda-contraction.ts`) refuses split programs, so a split matmul falls back to scalar code. Write your `split-k` pass (any width, nested splits for tree reductions) **in its own module** under `src/tensor/`, not in `passes.ts`. The FMA lane changes one line of `cuda-contraction.ts` (the accumulation, `acc[i][j] = __fadd_rn(acc[i][j], __fmul_rn(a[i], b[j]))`, about line 264); leave that line to it.

**The question:** can the lowering choose block- and warp-level parallel reductions from the split structure alone, stay **exact against the split program**, and how much do attention's skinny GEMMs (1024×64×1024) and the row reductions gain?
- Lower split programs (through the schedule IR, `src/tensor/schedule.ts`, `strategy.ts`, `cuda-source.ts`, `cuda-contraction.ts`) to split-K and warp-shuffle or shared-memory tree reductions.
- The lowering is checked **exact** against the split program (the existing `tensor.cuda-meaning`); the split is checked against the origin under the derived bound.
- Behind an option or a new strategy entry: today's lowering and its CUDA source stay as they are.

**Measure:** GPU time (`--timed`, T6's harness and the timing protocol) on the skinny GEMMs and on the row reductions (softmax, layernorm where present) against today's kernels and cuBLAS; whether both relations hold on every corpus program.
""", '- **Your evidence:** the timing table (kernel, today, yours, cuBLAS where it applies); both relations hold on the corpus; the design note.',
 'This step must not change them: CUDA source of the existing lowering is byte-identical.',
 '`src/tensor/schedule.ts`, `src/tensor/strategy.ts`, `src/tensor/cuda-contraction.ts`, new reduction-lowering modules under `src/tensor/`, `src/tensor/cuda-source.ts` (the reduction emission only), and tests. Not `src/tensor/passes.ts`, `evaluate.ts`, `error-bound.ts`, `ir.ts` or `model.ts` (the FMA lane adds an operation there now; the per-extent split width you need is already there), the accumulation line of `cuda-contraction.ts` (the FMA lane), `src/framework/` or `src/typed/`.')

t11 = brief('research lane on the GPU', 'five hours', RESEARCH + ' ' + GPU + """

## Your task: T11, checked FMA contraction (BACKLOG T11)
A fused multiply-add rounds once where the f32 meaning rounds twice, so it changes results; it halves the instruction count of a multiply-add and is the last factor of about 2 between an exact kernel and cuBLAS on large matrices (T6).

1. **An `fma` operation** in Tix's IR and model (`src/tensor/ir.ts`, `model.ts`) with an **exact f32 meaning** in the evaluator (`src/tensor/evaluate.ts`): the product of two f32 values is exact in double, but adding a third rounds to double and then to f32, which can round twice; use an error-free transformation (TwoSum/TwoProduct, Dekker and Knuth) or a correct-rounding argument, and test it against exhaustive or adversarial cases.
2. **A `contract` pass** (`src/tensor/passes.ts`, a new pass) that marks multiply-add pairs as fused, checked against the origin under the derived bound. **The GEMM case has no `+` node:** in `sum(k) a[i,k] * b[k,j]` the addition is implicit in `reduce`, so contraction there is a *fused accumulation* (a marking of the reduction, or an equivalent form you design), not only an `fma` op for explicit `a*b + c`.
3. **The bound:** first settle, by a test, whether today's bound already admits FMA evaluations against the origin. The guide (section 8.3) argues it does, because the rounding model allows a product to round with zero error, which is what an FMA does; IRWB-073-B's report (section 6) says a rule is needed. An **FMA rule** in `src/tensor/error-bound.ts` (one rounding instead of two) is still needed to bound programs that *contain* `fma`.
4. **The lowering** emits `__fmaf_rn` exactly where marked, so it stays **exact against the contracted program**: the `fma` emission and the `sum` fold in `src/tensor/cuda-source.ts`, and the GEMM accumulation line in `src/tensor/cuda-contraction.ts` (`acc[i][j] = __fadd_rn(acc[i][j], __fmul_rn(a[i], b[j]))`, about line 264; the split-K lane owns the rest of that file).
5. Behind the new pass: existing pipelines and CUDA stay as they are.

**Measure:** TFLOP/s on T6's kernels with and without contraction (`--timed`); error against f64 and against the uncontracted f32 meaning; the derived bound's tightness on the contracted programs.
""", '- **Your evidence:** the exactness tests of the f32 `fma` meaning; the timing table; the error table; both relations hold on the corpus; the design note.',
 'This step must not change them: existing pipelines and CUDA source are byte-identical.',
 '`src/tensor/ir.ts`, `src/tensor/model.ts` (the `fma` operation), `src/tensor/evaluate.ts`, `src/tensor/error-bound.ts`, `src/tensor/passes.ts` (the new pass), `src/tensor/cuda-source.ts` (the `fma` emission and the `sum` fold only), `src/tensor/cuda-contraction.ts` (the accumulation line only), and tests. Not `src/tensor/schedule.ts`, `strategy.ts` or the rest of `cuda-contraction.ts` (the split-K lane changes those now), `src/framework/` or `src/typed/`.')

lanes = [('j1', j1, [('IRWB-075-A', 'op', 'claude'), ('IRWB-075-B', 'sl', 'codex')]),
         ('j2', j2, [('IRWB-076', 'al', 'codex')]),
         ('t10', t10, [('IRWB-077-A', 'op', 'claude'), ('IRWB-077-B', 'sl', 'codex')]),
         ('t11', t11, [('IRWB-078-A', 'op', 'claude'), ('IRWB-078-B', 'al', 'codex')])]
MODEL = {'op': ('opus', 'default'), 'sl': ('gpt-6.2-sol', 'low'), 'al': ('gpt-6.2-astra', 'low')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
cells = []
for name, text, items in lanes:
    assert 'this round is ticket IRWB-059' in text
    text = text.replace('this round is ticket IRWB-059', 'this round is ticket IRWB-074')
    os.makedirs(f'{P}/r6-{name}/claude', exist_ok=True)
    open(f'{P}/r6-{name}/common.md', 'w').write(text)
    key = {}
    for item, cfg, harness in items:
        model, effort = MODEL[cfg]
        open(f'{P}/r6-{name}/{item}.md', 'w').write('')
        rnd = f'r6-{name}-{cfg}'
        key[item] = dict(task=f'r6-{name}', config=cfg, model=model, effort=effort, round=rnd,
                         harness='codex' if harness == 'codex' else 'claude-code-subagent')
        if harness == 'claude':
            branch = f'{rnd}/{item.lower()}'; wt = f'{WT}/{rnd}-{item.lower()}'
            key[item].update(branch=branch, worktree=wt)
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/r6-{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/r6-{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/r6-{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/r6-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
