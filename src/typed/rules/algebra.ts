/**
 * Algebraic laws for equality saturation (IRWB-072-B): the equations of the i32 operators that a first-match pass
 * cannot hold, because they do not shrink a tree (commutativity and associativity loop; distribution grows it).
 * In an e-graph (`src/typed/egraph.ts`) they are applied without choosing, and extraction keeps a result only when
 * the RV32 cost model says it is cheaper; together with `fold` they give what no rule states alone, for example
 * `((v + 1) << 1) + 1 = (v << 1) + 3` (distribute, fold, reassociate, fold).
 *
 * Every rule is an i32 law and passes the verifier's structural check: a variable that is dropped, duplicated or
 * moved past another is guarded `pure`, so a rule application never changes which effects a tree has, how often,
 * or in which order — the invariant the e-graph pass relies on (`src/typed/eqsat.ts`). A constant variable used
 * twice on the right carries a `pure` guard too (it is a constant, so the guard always holds); the structural
 * check asks for it because it compares the order of the variables it does not know to be pure.
 *
 * Evidence (`evidence-algebra.ts`, recorded by `verifyAlgebraRule` in `decide.ts`): the ring laws by the
 * polynomial normal form over Z/2^32, the bitwise laws at width 1, the comparison laws at 8 bits with the
 * verifier's width argument, the shift-amount law by congruence of the amounts modulo 32.
 */
import type { ValueOp } from '../model.js';
import { c, kv, op, rule, ruleSet, same, v, type Rule } from './form.js';

const XY = { x: 'i32', y: 'i32' } as const;
const XYZ = { x: 'i32', y: 'i32', z: 'i32' } as const;
const pure = (...names: string[]) => ({ where: names.map(n => ({ pure: n })) });

const commutative = (o: ValueOp): Rule =>
  rule(`${o}-comm`, XY, op(o, v('x'), v('y')), op(o, v('y'), v('x')), pure('x'));
const associative = (o: ValueOp): Rule[] => [
  rule(`${o}-assoc`, XYZ, op(o, op(o, v('x'), v('y')), v('z')), op(o, v('x'), op(o, v('y'), v('z')))),
  rule(`${o}-assoc-left`, XYZ, op(o, v('x'), op(o, v('y'), v('z'))), op(o, op(o, v('x'), v('y')), v('z'))),
];
/** `x · (y + z) = x·y + x·z` for a multiplication `m` over an addition `a`, both directions. */
const distributive = (m: ValueOp, a: ValueOp): Rule[] => [
  rule(
    `${m}-${a}-dist`,
    XYZ,
    op(m, op(a, v('x'), v('y')), v('z')),
    op(a, op(m, v('x'), v('z')), op(m, v('y'), v('z'))),
    pure('z'),
  ),
  rule(
    `${m}-${a}-factor`,
    XYZ,
    op(a, op(m, v('x'), v('z')), op(m, v('y'), same('z'))),
    op(m, op(a, v('x'), v('y')), v('z')),
    pure('z'),
  ),
];
const swapped = (a: ValueOp, b: ValueOp): Rule =>
  rule(`${a}-swap`, XY, op(a, v('x'), v('y')), op(b, v('y'), v('x')), pure('x'));
const shiftAmount = (o: ValueOp): Rule =>
  rule(
    `${o}-amount-32`,
    XY,
    op(o, v('x'), op('sub', c(32), v('y'))),
    op(o, v('x'), op('sub', c(0), v('y'))),
    {
      note: 'a shift reads its amount modulo 32',
    },
  );

export const ALGEBRA_RULES = ruleSet(
  'algebra',
  'laws for equality saturation: commutativity, associativity, distribution, subtraction as addition, swapped comparisons',
  [
    // the ring Z/2^32
    commutative('add'),
    commutative('mul'),
    ...associative('add'),
    ...associative('mul'),
    ...distributive('mul', 'add'),
    rule('sub-as-add', XY, op('sub', v('x'), v('y')), op('add', v('x'), op('mul', v('y'), c(-1)))),
    rule('add-as-sub', XY, op('add', v('x'), op('mul', v('y'), c(-1))), op('sub', v('x'), v('y'))),
    rule(
      'shl-add-dist',
      { x: 'i32', y: 'i32', k: 'i32' },
      op('shl', op('add', v('x'), v('y')), kv('k')),
      op('add', op('shl', v('x'), v('k')), op('shl', v('y'), v('k'))),
      pure('k'),
    ),
    rule(
      'shl-add-factor',
      { x: 'i32', y: 'i32', k: 'i32' },
      op('add', op('shl', v('x'), kv('k')), op('shl', v('y'), same('k'))),
      op('shl', op('add', v('x'), v('y')), v('k')),
      pure('k'),
    ),
    // the Boolean algebra of bits
    commutative('and'),
    commutative('or'),
    commutative('xor'),
    ...associative('and'),
    ...associative('or'),
    ...associative('xor'),
    ...distributive('and', 'xor'),
    ...distributive('and', 'or'),
    rule(
      'andn-as-xor',
      XY,
      op('and', op('xor', v('x'), c(-1)), v('y')),
      op('xor', v('y'), op('and', v('x'), v('y'))),
      pure('x', 'y'),
    ),
    rule('xor-self', { x: 'i32' }, op('xor', v('x'), same('x')), c(0), pure('x')),
    rule('and-self', { x: 'i32' }, op('and', v('x'), same('x')), v('x'), pure('x')),
    rule('or-self', { x: 'i32' }, op('or', v('x'), same('x')), v('x'), pure('x')),
    // comparisons
    swapped('lt', 'gt'),
    swapped('gt', 'lt'),
    swapped('le', 'ge'),
    swapped('ge', 'le'),
    swapped('eq', 'eq'),
    swapped('ne', 'ne'),
    rule('eqz-as-eq', { x: 'i32' }, op('eqz', v('x')), op('eq', v('x'), c(0))),
    rule('eq-zero-as-eqz', { x: 'i32' }, op('eq', v('x'), c(0)), op('eqz', v('x'))),
    // shift amounts
    shiftAmount('shl'),
    shiftAmount('shr'),
    shiftAmount('shru'),
  ],
  {
    property:
      'every rule is an i32 law that keeps the effects of its variables: their number and their order',
  },
);
