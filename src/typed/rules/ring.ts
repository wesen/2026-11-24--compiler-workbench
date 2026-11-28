/**
 * A decision procedure for ring identities over Z/2^32 (IRWB-072-A): polynomial normal forms.
 *
 * i32 `add`, `sub` and `mul` are the operations of the commutative ring Z/2^32, and `shl` by a literal k is
 * multiplication by 2^k. Each side of a rule built from these, variables and integer literals denotes a polynomial
 * with coefficients in Z/2^32; evaluation is a ring homomorphism, so two sides with the same normal form (the same
 * coefficient for every monomial) are equal for every assignment. That is a proof, at every width the rule is read
 * at, and it covers what `verify.ts`'s `symbolic-linear` cannot: products of two variables (`x * y = y * x`,
 * `(x * y) * z = x * (y * z)`). The converse does not hold (x² + x and 0 are different polynomials but the same
 * function at width 1), so a different normal form proves nothing; the rule then keeps the strength its other
 * methods give.
 *
 * `verifyRingRule` runs `verifyRule` and, if every operator is one of these and the normal forms agree, adds the
 * method `symbolic-ring` and the strength `proof`. It is used for the algebra table only; the evidence of the
 * other tables is unchanged.
 */
import type { Pat, Rule, Tpl } from './form.js';
import { verifyRule, type MethodResult, type RuleEvidence, type VerifyOptions } from './verify.js';

/** A polynomial: monomial (variable names, sorted, with repetition, joined by `*`; '' for 1) to coefficient. */
type Poly = Map<string, number>;

const norm = (p: Poly): Poly => {
  for (const [k, c] of p) if ((c | 0) === 0) p.delete(k);
  return p;
};
const plus = (a: Poly, b: Poly, s: number): Poly => {
  const out = new Map(a);
  for (const [k, c] of b) out.set(k, ((out.get(k) ?? 0) + Math.imul(s, c)) | 0);
  return norm(out);
};
const times = (a: Poly, b: Poly): Poly => {
  const out: Poly = new Map();
  for (const [ka, ca] of a)
    for (const [kb, cb] of b) {
      const k = [...(ka ? ka.split('*') : []), ...(kb ? kb.split('*') : [])].sort().join('*');
      out.set(k, ((out.get(k) ?? 0) + Math.imul(ca, cb)) | 0);
    }
  return norm(out);
};

/** The normal form of one side, or null if it uses anything but add, sub, mul, shl by a literal and literals. */
export function polynomial(n: Pat | Tpl): Poly | null {
  if ('var' in n) return new Map([[n.var, 1]]);
  if ('same' in n) return new Map([[n.same, 1]]);
  if ('constVar' in n) return new Map([[n.constVar, 1]]);
  if ('const' in n) return typeof n.const === 'number' ? norm(new Map([['', n.const | 0]])) : null;
  const args = (n.args as readonly (Pat | Tpl)[]).map(polynomial);
  if (args.some(a => !a)) return null;
  const [a, b] = args as Poly[];
  switch (n.op) {
    case 'add':
      return plus(a, b, 1);
    case 'sub':
      return plus(a, b, -1);
    case 'mul':
      return times(a, b);
    case 'shl': {
      // only a literal shift amount is a multiplication
      const k = n.args[1];
      if (!('const' in k) || typeof k.const !== 'number') return null;
      return times(a, new Map([['', (1 << (k.const & 31)) | 0]]));
    }
  }
  return null;
}

const same = (a: Poly, b: Poly) => a.size === b.size && [...a].every(([k, c]) => b.get(k) === c);

/** `verifyRule`, plus the ring normal form for a rule `verifyRule` leaves only sampled. */
export function verifyRingRule(r: Rule, opts: VerifyOptions = {}): RuleEvidence {
  const e = verifyRule(r, opts);
  if (e.verdict !== 'sound' || e.strength !== 'sampled') return e;
  const t = performance.now();
  const L = polynomial(r.lhs),
    R = polynomial(r.rhs);
  if (!L || !R) return e;
  // the bound variables are the polynomial's indeterminates; a guard only restricts them, and a proof for all
  // values covers every restriction
  const method: MethodResult = same(L, R)
    ? {
        method: 'symbolic-ring',
        verdict: 'pass',
        detail: 'polynomial normal forms over Z/2^32 are equal',
        ms: Math.round(performance.now() - t),
      }
    : {
        method: 'symbolic-ring',
        verdict: 'n/a',
        detail: 'normal forms differ (no conclusion)',
        ms: Math.round(performance.now() - t),
      };
  return {
    ...e,
    methods: [...e.methods, method],
    ...(method.verdict === 'pass' ? { strength: 'proof' as const } : {}),
  };
}
