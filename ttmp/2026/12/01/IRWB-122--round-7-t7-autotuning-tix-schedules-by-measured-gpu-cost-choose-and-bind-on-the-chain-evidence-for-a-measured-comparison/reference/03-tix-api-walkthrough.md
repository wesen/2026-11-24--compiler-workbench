---
Title: Tix on the framework, one example through the API
Ticket: IRWB-122
DocType: reference
Topics: [framework, compiler, tensor]
Summary: Layernorm followed from Tix source to a checked CUDA unit, with the framework's transformation and term grammar written out as pseudocode and each construct shown in Tix's real code.
---

# Tix on the framework: one example through the API

This document follows one Tix program, `layernorm`, from source text to a checked CUDA unit. It shows at each stage
which framework construct does the work. The framework's API is small enough to write down as a grammar: one
record type for a pass, one for a check, and six term constructors that compose passes. Section 1 gives that
grammar in pseudocode. Sections 2 to 7 apply it to layernorm, quoting Tix's code, `src/tensor/`, at `r7-done`. The
printed values (the IR, the split program, the kernels and the relation) come from
`scripts/06-tix-showcase-artifacts.mjs`.

## 1. The grammar of the API (pseudocode)

A **transformation** is a record. The framework runs it; it never calls itself.

```text
Transformation ::= transformation({
    id, version, description,
    ir: IR, adapter: Adapter               -- same-IR pass
  | from: {ir, adapter}, to: {ir, adapter} -- cross-IR pass (a lowering)
    writes:      { entities: [kind…], relations: [kind…] }   -- what it may change
    relation:    'exact' | 'tolerance' | Relation             -- what its output keeps
    claims?:     (application) -> Relation                   -- what this application keeps (must refine `relation`)
    eligible?:   (application) -> { ok, reason? }             -- may it run on this input?
    prepare:     (application) -> { native, derivation?, edits? }  -- the candidate
    obligations: { ensures: [Check…] }                        -- what decides `relation`
  })

Check     ::= { id, check(application) -> Evidence }
Evidence  ::= { claim, verdict: holds | fails | unknown, strength: proved | sampled | declared, … }
Relation  ::= exact(observation, anchor)
            | within(observation, bound)          -- equal up to a named error bound
Decider   ::= { id, version, needs?: {analysis…}, decide(input, analyses) -> params }
```

A **term** composes transformations. There are six constructors:

```text
Term ::= step(Transformation, { relation?, observe?, params?, external?, also? })
       | seq(Term, Term, …)
       | attemptStep(step, { tolerate: [rejected | undecided | ineligible], refusedBy: [phase…] })
       | bind(Decider, Transformation, options)       -- params decided on the step's actual input
       | bind(Decider, (value, input) -> step)        -- dependent: the value chooses the whole step
       | choose(id, [{ name, term }…] | Proposer, Cost, { margin, alpha, looks })
       | eachPart(Parts, Term)                         -- the term on each independent part; product relation
```

**Running** a term (pseudocode of `run`/`runSync` in `src/framework/strategy/chain.ts`):

```text
run(term, input, { origin, inputs, manager }):
  for each step of term, in order:
    params    <- step.decider ? step.decider.decide(input, manager.analyses(step.decider.needs))
                              : step.params
    if not eligible(input, params):      outcome <- ineligible
    else
      candidate <- prepare(input, params)                  -- untrusted until checked
      evidence  <- all(ensures(input, candidate, relation, origin))
      outcome   <- holds   -> accepted (candidate published as a new revision)
                   fails   -> rejected
                   unknown -> undecided
    attemptStep turns a tolerated refusal into "keep the input and go on"
    choose runs every alternative to an outcome, drops the refused ones,
           measures the accepted ones with Cost, keeps the incumbent unless a challenger
           is faster with `holds`, and records a ChoiceRecord
  return { status, result, evidence, certificate }
  certificate = { steps, relation: compose(step relations), correspondence, choices }
```

The rest of this document is that grammar applied to one program.

## 2. Source and IR

Tix is index notation. A statement defines a tensor element by element. `sum(j)` reduces over an index:

```text
fn layernorm(x: f32[N,D], gamma: f32[D], beta: f32[D], eps: f32[1]): f32[N,D] {
  mean[i] = (sum(j) x[i,j]) / D;
  centered[i,j] = x[i,j] - mean[i];
  variance[i] = (sum(j) centered[i,j] * centered[i,j]) / D;
  y[i,j] = centered[i,j] / sqrt(variance[i] + eps[0]) * gamma[j] + beta[j];
  return y;
}
```

`compileTix(source)` parses it into a `TixProgram`: an `origin` artifact, a `current` artifact (equal to the origin
at first) and later a certificate. The value of the artifact is plain data. A statement has axes with extents, an
expression tree, and indices that are affine forms over the axes:

```text
Statement mean:
  axes:  [ i0 : dim(N) ]
  expr:  op('/', [ reduce(sum, axes: [ i1 : dim(D) ], body: load(x, [i0, i1])),
                   shape(D) ])
```

In JSON (abridged): `{ name: 'mean', axes: [{ id: 'i0', extent: { kind: 'dim', dim: N } }], expr: { kind: 'op', op:
'/', args: [{ kind: 'reduce', op: 'sum', axes: [{ id: 'i1', extent: { kind: 'dim', dim: D } }], body: { kind:
'load', name: 'x', indices: [i0, i1] } }, { kind: 'shape', name: 'D' }] } }`.

Every IR registers an **adapter** (`src/tensor/ir.ts`). The adapter names the IR's entities and relations, which
here are tensors and their `reads`/`contains`. The framework needs only the adapter to compute a correspondence, to
check that a pass touched only what it `writes`, and to render any IR in the workbench's plan view.

## 3. A pass: split-k

Split-k splits a sum over one axis into blocks of `width` elements. A GPU can then reduce each block in its own
lane and combine the partial sums. It is written in two layers: a **term-rewriting rule** over expressions (from the
stdlib's term library) and a **transformation** that applies the rule.

**The rule** (pseudocode of `splitRule` in `src/tensor/split-k.ts`):

```text
rule split-sum(width):
  lhs:   reduce:sum(body)                       -- any sum
  where: its one axis a has extent dim(D)       -- not already split
  rhs:   reduce:sum(a/chunk in blocks(D, width),
           reduce:sum(a/lane in tail(D of a/chunk, width),
             body[a := width * a/chunk + a/lane]))
```

Applied to `mean` with width 8, it gives:

```text
mean = (sum(i1/chunk in blocks(D, 8)) sum(i1/lane in tail(D of i1/chunk, 8)) x[i0, 8*i1/chunk + i1/lane]) / D
```

**The transformation** binds the rule to the Tix IR, declares what it may change and what it keeps, and names its
obligation:

```ts
function splitPassOf(op: 'sum' | 'max'): Transformation<Module, {}, SplitParams> {
  const name = op === 'sum' ? 'split-k' : 'split-max';
  return transformation<Module, {}, SplitParams>({
    id: 'tensor.' + name,
    version: op === 'sum' ? '2' : '1',
    description: `${name}: split each ${op} over one dimension into chunks of the given width`,
    ir: TixIR,
    adapter,
    writes: { entities: ['tensor'], relations: ['reads', 'contains'] },
    relation: op === 'sum' ? 'tolerance' : 'exact',     // a split sum is reassociated; a split max is not
    prepare: ({ before, params }) => {
      const p = checkParams(params);
      return { native: { functions: before.value.functions.map(fn => split(fn, op, p)) } };
    },
    obligations: { ensures: [tixMeaning] },
  });
}
export const splitKPass = splitPassOf('sum');
```

Neither layer contains checking code. `prepare` only builds the candidate. Whether the candidate is acceptable is
decided by the obligation, and the framework, not the pass, decides whether to publish it.

## 4. The check: the meaning gate

`tixMeaning` is the one obligation every Tix pass carries. It compares the candidate with a baseline on generated
inputs. For an `exact` pass the baseline is the input revision; for a `tolerance` pass it is the program's origin,
so that errors cannot accumulate across passes. Pseudocode of `meaningGate` (`src/tensor/contract.ts`):

```text
meaningGate(origin, relation, rule)(before, candidate) -> Evidence:
  if signature(candidate) != signature(origin): return fails/declared
  baseline <- relation == exact ? before : origin
  cases    <- generated shapes and values for each function (seeded), and for each case:
                reference <- evaluate(baseline, case)       -- the reference interpreter
                bound     <- per element: exact, or the running-sum error bound in binary32
  differential(baseline vs candidate over cases):
    an element differs beyond its bound      -> the case fails (a counterexample)
    an element too close to call             -> inconclusive
  holds if every case agrees; unknown if no case is conclusive; strength sampled
```

The check wraps the framework's `differential`, its generic engine for "run both sides on the same cases and
compare". It returns `Evidence` with a Kleene verdict and the counterexample when there is one.

## 5. A step: the pass in a term

A transformation becomes part of a pipeline through `step`. `tixStep` adds what is specific to Tix:
- the observation: the output's `f32` words;
- the tolerance rule that names the bound.

```ts
export const TIX_OBSERVATION = 'tix.f32-words';
export function tixStep<P>(pass: Transformation<Module, {}, P>, rule: ToleranceRule, params?: P) {
  return step(pass, { relation: relationOf(pass.relation, TIX_OBSERVATION, `tix.${rule}/binary32`), params });
}
```

Running a single step:

```text
runSync(seq(tixStep(splitKPass, 'running', { width: 8, statements: ['mean'] })),
        program.current, { origin: program.origin, inputs: { toleranceRule: 'running' } })

  -> status accepted, evidence holds/sampled
     relation { kind: within, observe: tix.f32-words, anchor: origin, bound: tix.running/binary32 }
```

The relation in the certificate is no longer the pass's bare `'tolerance'`. It now names the observation (the
output's `f32` words), the anchor (the origin) and the bound (a running sum in binary32): `within` that bound of the
origin.

## 6. The schedule: decided steps

Before lowering, a Tix function is scheduled: which statements fuse into one kernel, the loop order, and the warp
mapping. Each of the three is a **decision**: a rule proposes the parameters and a pass applies them. Since
round 7 the schedule is one term in which each decision is a `bind`, so every proposal is computed on the step's
actual input and recorded in the certificate:

```ts
export function scheduleTerm(plan: SchedulePlan = {}): SeqTerm {
  const { fusion = 'rule', loops = 'rule', split = false, warps = split ? 'rule' : 'none' } = plan;
  const fuse = bind({
    id: split ? 'tensor.schedule.decide-fuse-split' : 'tensor.schedule.decide-fuse',
    version: '1',
    decide: ({ value: { fn } }) =>
      fusion === 'rule' ? chooseFusion(fn, { split }) : fusion === 'unfused' ? unfusedChoice(fn) : fusion,
  }, fusePass);
  const terms = [fuse];
  if (loops === 'rule')
    terms.push(bind({ id: '…decide-loops', version: '1', decide: ({ value }) => chooseLoops(value, { split }) }, loopsPass));
  if (warps === 'rule')
    terms.push(bind({ id: 'tensor.schedule.decide-warp', version: '1', decide: ({ value }) => chooseWarps(value) }, warpPass));
  return seq(...terms);
}
```

As a term tree:

```text
seq(
  bind(decide-fuse  : fn -> FusionChoice,  fusePass),    -- layernorm: one block kernel k0 [mean,centered,variance,y]
  bind(decide-loops : fn -> LoopChoice,    loopsPass),
  bind(decide-warp  : fn -> WarpChoice,    warpPass))    -- only when the program has a split
```

A `SchedulePlan` can fix any of the three (`fusion: 'unfused'`, an explicit grouping, `split: true`). That is how
the autotuner proposes schedules other than the rule's.

## 7. The lowering, and the whole pipeline

The CUDA lowering is a **cross-IR** transformation. It maps a Tix module to a `CudaUnit`, which is the source text
plus a manifest of kernels. Its obligation, `tensor.cuda-meaning`, compiles the unit, runs it on the GPU and
compares the output words with the reference interpreter. The step marks the obligation `external: 'gpu'`:

```ts
const lower = (plan?: SchedulePlan) =>
  step(cudaLowering, {
    observe: TIX_OBSERVATION,
    external: 'gpu',
    params: { fn: 'layernorm', fuse: true, ...(plan && { schedule: plan }) },
  });
```

For layernorm the default lowering is one block kernel `k0 [mean, centered, variance, y]`. After `split mean=8` it
is still `k0`, with the `mean` loop nested in chunks and lanes:

```text
default:  for (I i1 = 0; i1 < end_i1; ++i1) { … }                       -- mean: one loop over D
mean=8:   for (I i1 = 0; i1 < end_i1; ++i1) { for (I i2 = 0; i2 < end_i2; ++i2) { … } }   -- chunk × lane
```

**The pipelines** are terms made from these parts.

The fixed optimizer, `optimizeTix(program, ['inline', 'split-sum'])`, attempts each pass. A pass whose meaning gate
refuses is skipped and its evidence is kept:

```text
seq(
  attemptStep(tixStep(inlinePass, rule), { tolerate: [rejected, undecided], refusedBy: [ensures] }),
  attemptStep(tixStep(splitPass,  rule), { tolerate: [rejected, undecided], refusedBy: [ensures] }))
then: lower()
```

The autotuner (`autotuneTix`, `src/tensor/autotune.ts`) turns the same parts into `choose`s. Each alternative is a
complete pipeline that ends at `lower`, because a GPU time exists only for a unit. The cost is `gpuTime`, a
`sampledCost` keyed by the unit's source, its manifest and the device. For layernorm:

```text
stage S = choose('tix.autotune.layernorm.schedule', [
            default        : lower()
            unfused+tiled  : lower({ fusion: 'unfused', loops: 'rule' })
            p:mean|…       : lower({ fusion: <partition>, loops: 'rule' })   -- up to 8 partitions
          ], gpuTime, { margin: 0.02, alpha: 0.05, looks: [5, 10, 15] })

stage W = for each reducing statement s in order (mean, variance):
          choose('tix.autotune.layernorm.width.' + s, [
            none   : lower(best.plan)
            s=8    : seq(tixStep(splitKPass, 'running', { width: 8,   statements: [s] }), lower(splitPlan))
            s=32   : seq(tixStep(splitKPass, 'running', { width: 32,  statements: [s] }), lower(splitPlan))
            s=64   : …
            s=256  : …
          ], gpuTime, policy)

final   = choose('tix.autotune.layernorm.final', [
            stage W's result : seq(<the chosen splits>, lower(best.plan))
            stage S's winner : lower(scheduled.plan)
          ], gpuTime, policy)
```

Every alternative is checked (the meaning gate for each split, `tensor.cuda-meaning` on the GPU for each unit)
before any of them is timed. An alternative that fails its check is recorded with its evidence and never measured.
Each `choose` leaves a `ChoiceRecord` in the certificate holding:
- the alternatives and their statuses;
- the observations (the timing samples);
- the comparisons at each look;
- the cost's provenance (device, shapes, protocol).

`replayChoice(record)` recomputes the winner from the record alone, without a GPU.

```mermaid
flowchart TD
  SRC["layernorm.tix"] -->|compileTix| T0["Tix module (origin)"]
  T0 --> S{"choose: schedule<br/>gpuTime"}
  S -->|default / unfused+tiled / partitions| L1["lower(plan)<br/>check on GPU"]
  T0 --> W{"choose: width.mean<br/>gpuTime"}
  W -->|none| L2["lower(best.plan)"]
  W -->|"mean=8, 32, 64, 256"| SP["tixStep(splitKPass, running)<br/>meaning gate"] --> L3["lower(splitPlan)<br/>check on GPU"]
  L1 --> F{"choose: final"}
  L3 --> F
  L2 --> F
  F --> U["CudaUnit + certificate<br/>(steps, relation, ChoiceRecords)"]
```

## 8. What the example shows about the API

- **A pass is a record, not a procedure.** `split-k` states its IR, what it writes, the relation it keeps and its
  obligation. The rewriting is in a rule, and the checking is in a shared check.
- **Relations are specific.** `tixStep` turns `'tolerance'` into `within(tix.f32-words, origin, tix.running/
  binary32)`, so every claim in a certificate names the observation, the anchor and the bound.
- **Decisions separate proposing from applying.** The fusion rule, the loop rule and the warp rule are deciders,
  and the passes that apply their proposals are ordinary transformations. Replacing a rule with a given plan or a
  measured choice changes the decider, not the passes.
- **The pipeline is data.** `optimizeTix`, `scheduleTerm` and the autotuner are terms built from `step`, `seq`,
  `attemptStep`, `bind` and `choose`. Running one returns a certificate that records what was done, why it was
  allowed, and what was chosen.
