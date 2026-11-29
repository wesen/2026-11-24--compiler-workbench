import type { Artifact } from '../framework/core/types.js';
import { relationOf } from '../framework/relation.js';
import { step } from '../framework/strategy/chain.js';
import { transformation, type EnsuresCheck, type Transformation } from '../framework/passes/index.js';
import { makeDerivation, type Derivation, type DerivationStep } from '../framework/ir/derivation.js';
import {
  indexRules as termIndexRules,
  type Bindings,
  type Build,
  type Signature,
} from '../stdlib/term/terms.js';
import { rewriteBottomUp, type Rebuild } from '../stdlib/term/rewrite.js';
import type { TermRule } from '../stdlib/term/types.js';
import { meaningGate, type Relation, type ToleranceRule } from './contract.js';
import { adapter, TixIR } from './ir.js';
import {
  add,
  mapExpr,
  substitute,
  variable,
  visit,
  width,
  type Affine,
  type Expr,
  type Fn,
  type Module,
  type Op,
} from './model.js';

function replaceIndices(expr: Expr, bindings: Map<string, Affine>): Expr {
  return mapExpr(expr, e =>
    e.kind === 'load' ? { ...e, indices: e.indices.map(a => substitute(a, bindings)) } : e,
  );
}

// ---------- the rules (IRWB-060-A: both passes are rules over Tix's expression signature) ----------
/** Tix expressions as the term library sees them: the kind (with the operator folded into it) is the operator. */
export const exprSig: Signature<Expr> = {
  op: e =>
    e.kind === 'load'
      ? `load:${e.name}`
      : e.kind === 'reduce'
        ? // IRWB-078-A: a fused sum is another operator, so rules over `reduce:sum` (split-sum) do not drop the mark
          `reduce:${e.op}${e.fused ? ':fused' : ''}`
        : e.kind === 'op'
          ? e.op
          : e.kind,
  // a reduction's child is its body; a load's indices are its own data, not children
  args: e => (e.kind === 'op' ? e.args : e.kind === 'reduce' ? [e.body] : []),
  constant: e => (e.kind === 'literal' ? Number(e.text) : undefined),
  attr: e =>
    e.kind === 'load'
      ? JSON.stringify(e.indices)
      : e.kind === 'reduce'
        ? JSON.stringify(e.axes)
        : e.kind === 'shape'
          ? e.name
          : e.kind === 'literal'
            ? e.text
            : '',
};

/**
 * How Tix rebuilds a term with new children (the rewrite driver's `Rebuild`): an `op` takes new `args`, a `reduce`
 * its body as the one child; anything else is a leaf, so the driver never rebuilds it.
 */
export const exprRebuild: Rebuild<Expr> = {
  withArgs: (e, args) =>
    e.kind === 'op' ? { ...e, args: [...args] } : e.kind === 'reduce' ? { ...e, body: args[0] } : e,
};

/** A split-sum side condition, checked against the matched term. */
type SplitGuard = { readonly splitAxis: true };
const splitGuardHolds = (g: SplitGuard, _b: Bindings<Expr>, t: Expr): boolean => {
  if (!g.splitAxis) return true;
  if (t.kind !== 'reduce') return false;
  return t.axes.length === 1 && t.axes[0].extent.kind === 'dim';
};

/**
 * `split-sum` as a rule: a `sum` over exactly one `dim`-bound axis becomes a sum over blocks of a sum over
 * lanes. The library matches the pattern; the right-hand side is the domain's function, because it substitutes
 * the axis's index in the body — a binder, which the library knows nothing of.
 */
const SPLIT_SUM: TermRule<SplitGuard, never, Expr> = {
  name: 'split-sum',
  version: '1',
  lhs: { op: 'reduce:sum', args: [{ var: 'body' }] },
  where: [{ splitAxis: true }],
  rhs: (b, matched) => {
    if (matched.kind !== 'reduce' || matched.axes.length !== 1 || matched.axes[0].extent.kind !== 'dim')
      throw Error('split-sum: the guard admits one-axis dimension-bound sums only');
    const [{ id, extent }] = matched.axes;
    const { dim } = extent;
    const block = id + '/block',
      lane = id + '/lane';
    const address = add(variable(lane), variable(block), width);
    const body = replaceIndices(b.get('body')!, new Map([[id, address]]));
    return {
      kind: 'reduce',
      op: 'sum',
      axes: [{ id: block, extent: { kind: 'blocks', dim, rounding: 'ceil' } }],
      body: {
        kind: 'reduce',
        op: 'sum',
        axes: [{ id: lane, extent: { kind: 'tail', dim, block } }],
        body,
      },
    };
  },
};

/** Every matching site of `rule` in `expr`, rewritten by its right-hand side (the library's children-first driver). */
function rewriteWith(rule: TermRule<SplitGuard, never, Expr>, expr: Expr): Expr {
  return rewriteBottomUp(exprSig, exprRebuild, termIndexRules([rule]), expr, { holds: splitGuardHolds });
}

function split(fn: Fn): Fn {
  return {
    ...fn,
    statements: fn.statements.map(s => ({ ...s, expr: rewriteWith(SPLIT_SUM, s.expr) })),
  };
}

// ---------- inline: one rule instance per substituted producer ----------
/**
 * `inline`'s rule instance for one producer statement: any read of the producer becomes its expression with the
 * read's indices substituted (again the domain's function: the indices are binders). The pointwise, single-use
 * and not-the-result conditions are facts about the statement list, so the driver checks them before it builds
 * the instance — they are not guards of the term pattern.
 */
function inlineRule(p: {
  name: string;
  axes: readonly { id: string }[];
  expr: Expr;
}): TermRule<never, never, Expr> {
  return {
    name: 'inline',
    version: '1',
    lhs: { op: `load:${p.name}`, args: [] },
    rhs: (_b, load) => {
      if (load.kind !== 'load') throw Error('inline: the pattern admits reads only');
      return replaceIndices(p.expr, new Map(p.axes.map((a, k) => [a.id, load.indices[k]])));
    },
  };
}

/** One merge `inline` made: the statement `from` was substituted into the statement `into`, which then removed it. */
export interface Merge {
  readonly fn: string;
  readonly from: string;
  readonly into: string;
}

/** `inline`'s output and the merges it made, in the order it made them (IRWB-056-B: a derivation step each). */
function inline(fn: Fn): { fn: Fn; merges: readonly { from: string; into: string }[] } {
  const statements = [...fn.statements];
  const merges: { from: string; into: string }[] = [];
  for (let i = 0; i < statements.length; i++) {
    const p = statements[i];
    if (p.name === fn.result) continue;
    let pointwise = true;
    visit(p.expr, e => {
      if (e.kind === 'reduce') pointwise = false;
    });
    if (!pointwise) continue;
    let uses = 0,
      consumer = -1;
    for (let j = i + 1; j < statements.length; j++)
      visit(statements[j].expr, e => {
        if (e.kind === 'load' && e.name === p.name) {
          uses++;
          consumer = j;
        }
      });
    if (uses !== 1) continue;
    const s = statements[consumer];
    const rule = inlineRule(p);
    const index = termIndexRules([rule]);
    statements[consumer] = { ...s, expr: rewriteBottomUp(exprSig, exprRebuild, index, s.expr) };
    statements.splice(i--, 1);
    merges.push({ from: p.name, into: s.name });
  }
  return { fn: { ...fn, statements }, merges };
}

export type TixPass = Transformation<Module>;

export const TIX_OBSERVATION = 'tix.f32-words';
/** The application's rule fixes the bound of a tolerance pass. Exact passes keep their input anchor. */
export function tixStep<P>(pass: Transformation<Module, {}, P>, rule: ToleranceRule, params?: P) {
  return step(pass, { relation: relationOf(pass.relation, TIX_OBSERVATION, `tix.${rule}/binary32`), params });
}

/**
 * The Tix meaning gate, as the obligation every Tix pass carries (F27; the one encoding of the gate since
 * IRWB-052). It reads the relation the pass declares and the origin the application supplies, so
 * no caller builds the gate from the pass's name, and it runs wherever the pass does: `optimizeTix`, a strategy
 * plan, either driver. `inputs.toleranceRule` (optional) is the tolerance rule: `'fixed'` or `'running'`.
 *
 * IRWB-090-A (D5): the gate's answer is three-valued — its `CheckResult` carries the verdict, and under the
 * running rule a function with no conclusive case is `unknown`, so the runner answers `undecided` while today's
 * drivers throw the same `PassError` they always did. The result type itself does not change.
 */
export const tixMeaning: EnsuresCheck<Module, unknown> = {
  id: 'tix.meaning-gate',
  check({ before, candidate, relation, origin, inputs }) {
    // `inputs.toleranceRule` selects how a tolerance pass is judged (contract.ts); absent, the fixed bound
    const rule = inputs.toleranceRule as ToleranceRule | undefined;
    return meaningGate((origin ?? inputs.origin) as Artifact<Module>, relation, { rule })(before, candidate);
  },
};
function pass(name: string, relation: Relation, transform: (fn: Fn) => Fn): TixPass {
  return transformation<Module>({
    id: 'tensor.' + name,
    version: '1',
    description: name,
    ir: TixIR,
    adapter,
    writes: { entities: ['tensor'], relations: ['reads', 'contains'] },
    relation,
    prepare: ({ before }) => ({ native: { functions: before.value.functions.map(transform) } }),
    obligations: { ensures: [tixMeaning] },
  });
}
/**
 * `inline`, with the merge it made for every statement it substituted: `f/a` was merged into `f/b`. The step's
 * relation is `merged`, and the correspondence it implies is the one the two projections give (the merged statement
 * is gone, its consumer stays and was updated): what the derivation adds is the link the correspondence cannot state,
 * which `derivationOf`/`mergedInto` answer from the steps.
 */
export const inlinePass: TixPass = {
  ...pass('inline', 'exact', fn => inline(fn).fn),
  prepare({ before }) {
    const merges: Merge[] = [];
    const functions = before.value.functions.map(fn => {
      const out = inline(fn);
      for (const m of out.merges) merges.push({ fn: fn.name, ...m });
      return out.fn;
    });
    return {
      native: { functions },
      ...(merges.length
        ? {
            derivation: makeDerivation(
              'inline',
              merges.map(
                (m): DerivationStep => ({
                  by: { decision: 'inline.merge' },
                  consumes: [`${m.fn}/${m.from}`],
                  produces: [`${m.fn}/${m.into}`],
                  premises: [],
                  relation: 'merged',
                  note: `${m.fn}/${m.from} is substituted into ${m.fn}/${m.into}, which returns its result`,
                }),
              ),
            ),
          }
        : {}),
      edits: merges.length * 2,
    };
  },
};

/** The statement each removed Tix entity was merged into, from a pass application's derivation (empty without one). */
export function mergedInto(derivation: Derivation | undefined): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  for (const step of derivation?.steps ?? [])
    if (step.relation === 'merged' && step.consumes.length && step.produces.length)
      out.set(step.consumes[0], step.produces[0]);
  return out;
}

export const splitPass = pass('split-sum', 'tolerance', split);
export const inlineStep = tixStep(inlinePass, 'fixed');
export const splitStep = tixStep(splitPass, 'fixed');

// ---------- contract: FMA contraction (IRWB-078-A, BACKLOG T11) ----------
const product = { op: '*', args: [{ var: 'x' }, { var: 'y' }] } as const;
/** How a template over `exprSig` builds Tix expressions: an operator node is an `op`. */
const exprBuild: Build<Expr, never, Expr> = {
  ref: e => e,
  value: () => {
    throw Error('contract: the templates have no constants');
  },
  constant: () => {
    throw Error('contract: the templates have no constants');
  },
  make: (op, args) => ({ kind: 'op', op: op as Op, args: [...args] }),
};
/**
 * `contract`'s rules. `x * y + z` (and `z + x * y`: IEEE addition is commutative) becomes `fma(x, y, z)`; a sum
 * whose body is a product becomes a fused sum (`acc = fma(x, y, acc)` per term, the GEMM case, where the addition
 * is the reduction's and there is no `+` node). In f64 both forms are the same binary64 operations as before, so
 * the pass changes only how often f32 rounds: one rounding instead of two per multiply-add.
 */
const CONTRACT: readonly TermRule<never, never, Expr>[] = [
  {
    name: 'fma-add',
    version: '1',
    lhs: { op: '+', args: [product, { var: 'z' }] },
    rhs: { op: 'fma', args: [{ var: 'x' }, { var: 'y' }, { var: 'z' }] },
  },
  {
    name: 'fma-add',
    version: '1',
    lhs: { op: '+', args: [{ var: 'z' }, product] },
    rhs: { op: 'fma', args: [{ var: 'x' }, { var: 'y' }, { var: 'z' }] },
  },
  {
    name: 'fused-sum',
    version: '1',
    lhs: { op: 'reduce:sum', args: [product] },
    // the reduction's axes are binders the library knows nothing of: the domain marks the matched node
    rhs: (_b, matched) => ({ ...(matched as Extract<Expr, { kind: 'reduce' }>), fused: true }),
  },
];
const contractIndex = termIndexRules(CONTRACT);
function contractExpr(expr: Expr): Expr {
  return rewriteBottomUp(exprSig, exprRebuild, contractIndex, expr, { build: exprBuild });
}
function contract(fn: Fn): Fn {
  return { ...fn, statements: fn.statements.map(s => ({ ...s, expr: contractExpr(s.expr) })) };
}
/**
 * `contract`: fuse multiply-add pairs (relation `tolerance`, checked against the origin like `split-sum`). It is in
 * no default pipeline; the lowering emits `__fmaf_rn` exactly at its marks.
 */
export const contractPass = pass('contract', 'tolerance', contract);
