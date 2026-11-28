/**
 * Algebraic laws for equality saturation (IRWB-072-A): commutativity and associativity of the i32 ring and
 * bitwise operators, and subtraction as addition of a negation. Greedy first-match rewriting cannot use them —
 * each is its own inverse or loops with its mirror, and none is cheaper on its own — but in an e-graph they only
 * add equalities, and extraction decides. They let `fold` reach constants a tree keeps apart: `(x + 3) + 4` is
 * `x + (3 + 4)` is `x + 7`, and `(x + 5) - 3` is `x + (5 + -3)`.
 *
 * Effects: commutativity reorders its operands, so both are guarded `pure`; associativity and `sub-neg` keep every
 * variable once and in order, so they need no guard (the verifier's structural check says so). Every rule is
 * verified (`verifyRingRule`, ring.ts, recorded in evidence-algebra.ts): `proof` by `symbolic-linear` for add and
 * sub, `bitwise-w1` for and, or and xor, and `symbolic-ring` (polynomial normal forms) for mul.
 *
 * The table is used only by the eqsat variant this lane measures; no greedy pass runs it.
 */
import { c, op, rule, ruleSet, v, type Rule } from './form.js';
import type { ValueOp } from '../model.js';

const XY = { x: 'i32', y: 'i32' } as const,
  XYZ = { x: 'i32', y: 'i32', z: 'i32' } as const;
const AC: readonly ValueOp[] = ['add', 'mul', 'and', 'or', 'xor'];

const comm = (o: ValueOp): Rule =>
  rule(`comm-${o}`, XY, op(o, v('x'), v('y')), op(o, v('y'), v('x')), {
    where: [{ pure: 'x' }, { pure: 'y' }],
  });
const assocRight = (o: ValueOp): Rule =>
  rule(`assoc-${o}`, XYZ, op(o, op(o, v('x'), v('y')), v('z')), op(o, v('x'), op(o, v('y'), v('z'))));
const assocLeft = (o: ValueOp): Rule =>
  rule(`assoc-${o}-left`, XYZ, op(o, v('x'), op(o, v('y'), v('z'))), op(o, op(o, v('x'), v('y')), v('z')));

export const ALGEBRA_RULES = ruleSet(
  'algebra',
  'laws for saturation: commutativity and associativity of + * & | ^, and x - y as x + y * -1',
  [
    ...AC.map(comm),
    ...AC.map(assocRight),
    ...AC.map(assocLeft),
    rule('sub-neg', XY, op('sub', v('x'), v('y')), op('add', v('x'), op('mul', v('y'), c(-1)))),
  ],
  { property: 'every rule is an i32 law of the ring Z/2^32 or of the bitwise operators' },
);

export { ALGEBRA_EVIDENCE } from './evidence-algebra.js';
