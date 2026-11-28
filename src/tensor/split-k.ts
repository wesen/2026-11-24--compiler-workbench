import { transformation } from '../framework/passes/index.js';
import { firstMatch, indexRules, type Bindings, type Signature } from '../stdlib/term/terms.js';
import type { TermRule } from '../stdlib/term/types.js';
import { adapter, TixIR } from './ir.js';
import { mapExpr, type Expr, type Module } from './model.js';
import { tixMeaning } from './passes.js';
import { contractionForm } from './schedule.js';
import { chunkSum, warpTree } from './split-reduction.js';

const signature: Signature<Expr> = {
  op: e => (e.kind === 'reduce' ? 'reduce:' + e.op : e.kind),
  args: e => (e.kind === 'reduce' ? [e.body] : []),
};

export function splitK(width: number) {
  if (!Number.isSafeInteger(width) || width <= 0) throw Error('split-k needs a positive safe integer width');
  type Guard = { readonly dimensionBound: true };
  const rule = (row: boolean) => {
    const rhs = (_bindings: Bindings<Expr>, sum: Expr): Expr => {
      if (sum.kind !== 'reduce') throw Error('split-k expected a matched sum');
      return row && sum.axes.length === 1 ? warpTree(sum) : chunkSum(sum, width);
    };
    const pattern: TermRule<Guard, never, Expr> = {
      name: 'split-k',
      version: '1',
      lhs: { op: 'reduce:sum', args: [{ var: 'body' }] },
      where: [{ dimensionBound: true }],
      rhs,
    };
    return { patterns: indexRules([pattern]), rhs };
  };
  const contractionRule = rule(false),
    rowRule = rule(true);
  return transformation<Module>({
    id: 'tensor.split-k',
    version: '1',
    description: 'Split sums into contiguous chunks or explicit warp trees',
    ir: TixIR,
    adapter,
    writes: { entities: ['tensor'], relations: ['reads', 'contains'] },
    relation: 'tolerance',
    prepare: ({ before }) => ({
      native: {
        functions: before.value.functions.map(fn => ({
          ...fn,
          statements: fn.statements.map(s => {
            const { patterns, rhs } = typeof contractionForm(s) === 'string' ? rowRule : contractionRule;
            return {
              ...s,
              expr: mapExpr(s.expr, e => {
                const match = firstMatch(
                  patterns,
                  signature,
                  e,
                  (_guard, _bindings, term) =>
                    term.kind === 'reduce' && term.axes.every(a => a.extent.kind === 'dim'),
                );
                return match ? rhs(match.bindings, e) : e;
              }),
            };
          }),
        })),
      },
    }),
    obligations: {
      ensures: [
        {
          ...tixMeaning,
          check: ctx => tixMeaning.check({ ...ctx, inputs: { ...ctx.inputs, toleranceRule: 'running' } }),
        },
      ],
    },
  });
}
