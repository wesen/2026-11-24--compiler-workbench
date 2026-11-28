/**
 * Two small decision procedures for rules the verifier's own methods only sample (IRWB-072-B), and the verifier
 * extended with them. Both are sound and incomplete: a pass is a proof for all 32-bit inputs, a miss says nothing.
 *
 *   symbolic-polynomial      Both sides are polynomials over the commutative ring Z/2^32 in the rule's variables
 *                            (`add`, `sub`, `mul`; `shl` by a constant is a multiplication by a power of two). Each
 *                            side is brought to its normal form, a sum of monomials with coefficients modulo 2^32;
 *                            equal normal forms denote equal functions. This generalizes the verifier's
 *                            `symbolic-linear` (degree one, constants enumerated) to products of variables and to
 *                            unrestricted constant variables, which stay symbols: `#k` for the constant, `2^k` for
 *                            the factor a shift by it multiplies with.
 *   shift-amount-congruence  A rule `sh(x, A) → sh(x, B)` for one shift operator and one variable `x`. A shift
 *                            reads its amount modulo 32. If every coefficient of the normal form of `A − B` is a
 *                            multiple of 32, then `A ≡ B (mod 32)` for all inputs (32 divides 2^32, so the
 *                            congruence survives wrapping), and the two shifts are the same function.
 *
 * `verifyAlgebraRule` runs `verifyRule` (the structural check, every method that applies, the 32-bit sample), then
 * these two; a rule that only they prove has strength `proof`.
 */
import type { Pat, Rule, Tpl } from './form.js';
import { verifyRule, type MethodResult, type RuleEvidence, type VerifyOptions } from './verify.js';

/** A polynomial over Z/2^32: monomial (sorted symbols joined by `·`, '' for the constant term) → coefficient. */
export type Poly = ReadonlyMap<string, number>;

const constant = (c: number): Poly => (c | 0 ? new Map([['', c | 0]]) : new Map());
const symbol = (name: string): Poly => new Map([[name, 1]]);
function plus(a: Poly, b: Poly, sign: 1 | -1): Poly {
  const out = new Map(a);
  for (const [m, c] of b) {
    const n = ((out.get(m) ?? 0) + sign * c) | 0;
    if (n) out.set(m, n);
    else out.delete(m);
  }
  return out;
}
function times(a: Poly, b: Poly): Poly {
  const out = new Map<string, number>();
  for (const [ma, ca] of a)
    for (const [mb, cb] of b) {
      const m = [...(ma ? ma.split('·') : []), ...(mb ? mb.split('·') : [])].sort().join('·');
      const n = ((out.get(m) ?? 0) + Math.imul(ca, cb)) | 0;
      if (n) out.set(m, n);
      else out.delete(m);
    }
  return out;
}

/** The normal form of one side of a rule, or null when it is not a polynomial this procedure reads. */
export function polynomial(n: Pat | Tpl, constVars: ReadonlySet<string>): Poly | null {
  if ('var' in n) return symbol(constVars.has(n.var) ? `#${n.var}` : n.var);
  if ('same' in n) return symbol(constVars.has(n.same) ? `#${n.same}` : n.same);
  if ('constVar' in n) return symbol(`#${n.constVar}`);
  if ('const' in n) {
    const c = n.const;
    if (typeof c === 'number') return constant(c);
    if ('log2' in c) return null;
    const [a, b] = c.args.map(x => symbol(`#${x}`));
    return c.eval === 'add' || c.eval === 'sub'
      ? plus(a, b, c.eval === 'add' ? 1 : -1)
      : c.eval === 'mul'
        ? times(a, b)
        : c.eval === 'shl'
          ? // the evaluator's a << k is a · 2^(k mod 32): the same symbol a shift by k in a pattern gets
            times(a, symbol(`2^${c.args[1]}`))
          : null;
  }
  const args = n.args as readonly (Pat | Tpl)[];
  if (n.op === 'shl') {
    const a = polynomial(args[0], constVars),
      k = args[1];
    if (!a) return null;
    // a shift by a constant multiplies by a power of two: a number for a literal, the symbol 2^k for a variable
    if ('const' in k && typeof k.const === 'number') return times(a, constant(1 << (k.const & 31)));
    const name = 'constVar' in k ? k.constVar : 'var' in k ? k.var : 'same' in k ? k.same : undefined;
    return name !== undefined && constVars.has(name) ? times(a, symbol(`2^${name}`)) : null;
  }
  if (n.op !== 'add' && n.op !== 'sub' && n.op !== 'mul') return null;
  const [a, b] = args.map(x => polynomial(x, constVars));
  if (!a || !b) return null;
  return n.op === 'mul' ? times(a, b) : plus(a, b, n.op === 'add' ? 1 : -1);
}

const polyText = (p: Poly): string =>
  p.size ? [...p].map(([m, c]) => (m ? `${c}·${m}` : String(c))).join(' + ') : '0';

function constVarsOf(r: Rule): Set<string> {
  const out = new Set<string>();
  const walk = (p: Pat) => {
    if ('constVar' in p) out.add(p.constVar);
    else if ('op' in p) p.args.forEach(walk);
  };
  walk(r.lhs);
  return out;
}

/** symbolic-polynomial: pass when the two sides have one normal form; n/a when a side is not a polynomial. */
export function polynomialMethod(r: Rule): MethodResult {
  const ks = constVarsOf(r);
  // a guard other than `pure` restricts the inputs; the normal forms are compared for all of them, which is
  // stronger, so guards need no reading here. A log2 template is not a polynomial (n/a above).
  const L = polynomial(r.lhs, ks),
    R = polynomial(r.rhs, ks);
  if (!L || !R) return { method: 'symbolic-polynomial', verdict: 'n/a', detail: 'not a polynomial' };
  const same = polyText(plus(L, R, -1)) === '0';
  return {
    method: 'symbolic-polynomial',
    verdict: same ? 'pass' : 'n/a',
    detail: same
      ? `one normal form over Z/2^32: ${polyText(L)}`
      : `normal forms differ: ${polyText(L)} and ${polyText(R)}`,
  };
}

const SHIFTS = new Set(['shl', 'shr', 'shru']);
/** shift-amount-congruence: pass when the rule is `sh(x, A) → sh(x, B)` and `A − B` is 0 modulo 32. */
export function shiftAmountMethod(r: Rule): MethodResult {
  const na: MethodResult = { method: 'shift-amount-congruence', verdict: 'n/a' };
  const rhs = r.rhs;
  if (!('op' in rhs) || rhs.op !== r.lhs.op || !SHIFTS.has(rhs.op)) return na;
  const [lx, la] = r.lhs.args,
    [rx, ra] = rhs.args;
  if (!('var' in lx) || !('var' in rx) || lx.var !== rx.var) return na;
  const ks = constVarsOf(r);
  const A = polynomial(la, ks),
    B = polynomial(ra, ks);
  if (!A || !B) return na;
  const diff = plus(A, B, -1);
  if (![...diff.values()].every(c => (c & 31) === 0))
    return { ...na, detail: `the amounts differ modulo 32: ${polyText(diff)}` };
  return {
    method: 'shift-amount-congruence',
    verdict: 'pass',
    detail: `the amounts differ by ${polyText(diff)}, a multiple of 32 for every input; ${rhs.op} reads its amount modulo 32`,
  };
}

/**
 * `verifyRule`, then the two decision procedures. A counterexample from any of the verifier's methods rejects the
 * rule as before; a rule the verifier could only sample and one of the procedures proves has strength `proof`.
 */
export function verifyAlgebraRule(r: Rule, opts: VerifyOptions = {}): RuleEvidence {
  const e = verifyRule(r, opts);
  if (e.verdict !== 'sound') return e;
  const extra = [polynomialMethod(r), shiftAmountMethod(r)];
  const proved = extra.some(m => m.verdict === 'pass');
  return {
    ...e,
    methods: [...e.methods, ...extra],
    ...(proved && e.strength === 'sampled' ? { strength: 'proof' as const } : {}),
    // the verifier's width argument is worded for negated comparisons; this table's comparison laws are others
    ...(e.strength === 'reduced-width+argument' ? { argument: COMPARISON_ARGUMENT } : {}),
  };
}

/** Why 8-bit exhaustive evidence transfers to 32 bits for this table's comparison laws. */
export const COMPARISON_ARGUMENT =
  'At every width w, lt/le/gt/ge are the strict and non-strict signed total orders on w-bit integers, eq/ne ' +
  'equality and its complement, and eqz(x) is 1 exactly when x is 0. gt is the converse of lt and ge of le, ' +
  'eq and ne are symmetric, and eqz(x) is eq(x, 0): laws of these relations that do not depend on w. The 8-bit ' +
  'exhaustive check confirms the operators implement the relations; the 32-bit sample checks the 32-bit ' +
  'operators directly.';
