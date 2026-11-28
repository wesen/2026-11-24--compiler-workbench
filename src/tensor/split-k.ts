// IRWB-077-A (T10): split a reduction into chunks of a chosen width, so that the lowering can compute the chunks'
// partials in parallel and fold them in order (split-k.ts states the order; split-lowering.ts lowers it exactly).
//
//   split-k(C):    sum(k in 0..K) body   ->  sum(s in blocks(K, ceil, C)) sum(l in tail(K, s, C)) body[k := C*s + l]
//   split-max(C):  the same rewrite of a max.
//
// A split sum rounds differently from the original, so `split-k` declares relation `tolerance`. Under the running
// rule (`inputs.toleranceRule = 'running'`) the gate's bound holds for every order of the additions (error-bound.ts,
// `sumBound`), so the split is checked soundly whatever C is. A split max is exact: f32 `maximum` (IEEE 754-2019,
// NaN absorbing, -0 below +0) is associative, commutative and idempotent, so `split-max` declares relation `exact`.
//
// Only one level of split is expressible: a second level would split a lane axis, whose length min(C, K - C*s) is
// not an affine form over the shape symbols that an extent's `dim` must be (ir.ts). A statement named for a split
// whose reduction is already split is rejected with an error (design note, section 7: the extent it would need).
import { transformation, type Transformation } from '../framework/passes/index.js';
import { indexRules, type Bindings, type Signature } from '../stdlib/term/terms.js';
import { rewriteBottomUp } from '../stdlib/term/rewrite.js';
import type { TermRule } from '../stdlib/term/types.js';
import { adapter, TixIR } from './ir.js';
import {
  add,
  mapExpr,
  substitute,
  variable,
  visit,
  type Affine,
  type Expr,
  type Fn,
  type Module,
} from './model.js';
import { exprRebuild, exprSig, tixMeaning } from './passes.js';

/** The width of every split this application makes, and the statements it splits (default: every statement). */
export interface SplitParams {
  readonly width: number;
  readonly statements?: readonly string[];
}

/**
 * The signature this pass matches through: Tix's, except that a fused sum is named `reduce:sum` rather than
 * `reduce:sum:fused` (IRWB-085-B, IRWB-083 guide finding 7, decision 4A-1(a)). So `split-k` still splits a sum the
 * `contract` pass marked, and its right-hand side builds a fresh unfused reduction, dropping the mark. Adopting the
 * shared signature — leaving fused sums alone — is a semantic choice for the T10/T11 follow-up (lane 2C); until
 * then `tests/tensor/split-k.test.mjs` pins this behaviour on purpose.
 */
const splitSig: Signature<Expr> = {
  ...exprSig,
  op: e => (e.kind === 'reduce' ? `reduce:${e.op}` : exprSig.op(e)),
};

type Guard = { readonly oneDimAxis: true };
const holds = (_g: Guard, _b: Bindings<Expr>, t: Expr) =>
  t.kind === 'reduce' && t.axes.length === 1 && t.axes[0].extent.kind === 'dim';

function replaceIndices(expr: Expr, bindings: Map<string, Affine>): Expr {
  return mapExpr(expr, e =>
    e.kind === 'load' ? { ...e, indices: e.indices.map(a => substitute(a, bindings)) } : e,
  );
}

/** The split rule for `op` at width `width`: the right-hand side substitutes the axis (a binder), as split-sum's does. */
function splitRule(op: 'sum' | 'max', width: number): TermRule<Guard, never, Expr> {
  return {
    name: `split-${op}`,
    version: '1',
    lhs: { op: `reduce:${op}`, args: [{ var: 'body' }] },
    where: [{ oneDimAxis: true }],
    rhs: (b, matched) => {
      if (matched.kind !== 'reduce' || matched.axes.length !== 1 || matched.axes[0].extent.kind !== 'dim')
        throw Error(`split-${op}: the guard admits one-axis dimension-bound reductions only`);
      const [{ id, extent }] = matched.axes;
      const { dim } = extent;
      const chunk = id + '/chunk',
        lane = id + '/lane';
      const body = replaceIndices(
        b.get('body')!,
        new Map([[id, add(variable(lane), variable(chunk), width)]]),
      );
      return {
        kind: 'reduce',
        op,
        axes: [{ id: chunk, extent: { kind: 'blocks', dim, rounding: 'ceil', width } }],
        body: {
          kind: 'reduce',
          op,
          axes: [{ id: lane, extent: { kind: 'tail', dim, block: chunk, width } }],
          body,
        },
      };
    },
  };
}

function split(fn: Fn, op: 'sum' | 'max', { width, statements }: SplitParams): Fn {
  const index = indexRules([splitRule(op, width)]);
  return {
    ...fn,
    statements: fn.statements.map(s => {
      if (statements && !statements.includes(s.name)) return s;
      let sites = 0,
        nested = false;
      const expr = rewriteBottomUp(splitSig, exprRebuild, index, s.expr, {
        holds,
        onRewrite: () => sites++,
        // a node the rule did not take: a reduction of this kind whose axes are already split
        onVisit: e => {
          if (e.kind === 'reduce' && e.op === op && e.axes.some(a => a.extent.kind !== 'dim')) nested = true;
        },
      });
      if (statements && !sites && nested)
        throw Error(
          `split-${op === 'sum' ? 'k' : 'max'}: ${fn.name}/${s.name}'s ${op} is already split; a nested split needs ` +
            "an extent whose length is the enclosing lane axis's, which the model does not have",
        );
      return sites ? { ...s, expr } : s;
    }),
  };
}

function checkParams(p: SplitParams | undefined): SplitParams {
  if (!p || !Number.isInteger(p.width) || p.width < 1)
    throw Error('split-k: the width must be a positive integer');
  return p;
}

function splitPassOf(op: 'sum' | 'max'): Transformation<Module, {}, SplitParams> {
  const name = op === 'sum' ? 'split-k' : 'split-max';
  return transformation<Module, {}, SplitParams>({
    id: 'tensor.' + name,
    version: '1',
    description: `${name}: split each ${op} over one dimension into chunks of the given width`,
    ir: TixIR,
    adapter,
    writes: { entities: ['tensor'], relations: ['reads', 'contains'] },
    relation: op === 'sum' ? 'tolerance' : 'exact',
    prepare: ({ before, params }) => {
      const p = checkParams(params);
      return { native: { functions: before.value.functions.map(fn => split(fn, op, p)) } };
    },
    obligations: { ensures: [tixMeaning] },
  });
}

/** `tensor.split-k`: sums split by `params.width`, checked against the origin under tolerance. */
export const splitKPass = splitPassOf('sum');
/** `tensor.split-max`: maxes split by `params.width`, checked exactly (a max reassociates exactly). */
export const splitMaxPass = splitPassOf('max');

/** Whether `fn` has a split reduction (an extent other than `dim`), for callers that pick a lowering. */
export function hasSplit(fn: Fn): boolean {
  let found = false;
  for (const s of fn.statements)
    visit(s.expr, e => {
      if (e.kind === 'reduce' && e.axes.some(a => a.extent.kind !== 'dim')) found = true;
    });
  return found;
}
