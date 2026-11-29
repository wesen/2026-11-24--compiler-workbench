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
 * `verifyAlgebraRule` is `firstDecided` over the verifier and these two (IRWB-089-A): the verifier's decision when it
 * is proved (a proof, or a counterexample), else these two in order, else the verifier's 32-bit sample. A rule that
 * only they prove is proved by them; they do not run when the verifier proved the rule.
 */
import {
  polyModulo,
  polynomialOf,
  polyPlus,
  polySymbol,
  polyText as polyTextOf,
  type Poly,
} from '../../stdlib/term/poly.js';
import { firstDecided, type Check, type Evidence } from '../../framework/check/evidence.js';
import type { Signature } from '../../stdlib/term/terms.js';
import type { Pat, Rule, Tpl } from './form.js';
import { verifyRule, type MethodResult, type RuleEvidence, type VerifyOptions } from './verify.js';

/** A polynomial over Z/2^32: monomial (sorted symbols joined by `·`, '' for the constant term) → coefficient. */
export type { Poly };

const symbol = polySymbol;
const plus = polyPlus;

/** A computed constant `{eval, args}` read as an operator over the constant variables it names. */
type Node = Pat | Tpl | { readonly op: string; readonly args: readonly Node[] };
const nameOf = (n: Node): string | undefined =>
  'constVar' in n ? n.constVar : 'var' in n ? n.var : 'same' in n ? n.same : undefined;
/** Rule patterns and templates as terms (IRWB-075-A): the signature `polynomialOf` reads them through. */
const PATTERN_TERMS: Signature<Node> = {
  op: n =>
    'op' in n ? n.op : 'const' in n && typeof n.const === 'object' && 'eval' in n.const ? n.const.eval : '',
  args: n =>
    'op' in n
      ? (n.args as readonly Node[])
      : 'const' in n && typeof n.const === 'object' && 'eval' in n.const
        ? n.const.args.map(x => ({ constVar: x }))
        : [],
  constant: n => ('const' in n && typeof n.const === 'number' ? n.const : undefined),
};

/**
 * The normal form of one side of a rule, or null when it is not a polynomial this procedure reads: `polynomialOf`
 * over the rule's terms, a variable as its symbol (`#k` for a constant variable), a shift by a constant variable
 * `k` as the symbol `2^k` (the evaluator's a << k is a · 2^(k mod 32): the same symbol a shift by k in a pattern
 * gets).
 */
export function polynomial(n: Pat | Tpl, constVars: ReadonlySet<string>): Poly | null {
  return polynomialOf<Node>(PATTERN_TERMS, n, {
    ring: { add: 'add', sub: 'sub', mul: 'mul', shl: 'shl' },
    atom: x => {
      if ('constVar' in x) return symbol(`#${x.constVar}`);
      const name = 'var' in x ? x.var : 'same' in x ? x.same : undefined;
      return name === undefined ? null : symbol(constVars.has(name) ? `#${name}` : name);
    },
    shiftFactor: k => {
      const name = nameOf(k);
      return name !== undefined && constVars.has(name) ? symbol(`2^${name}`) : null;
    },
  });
}

const polyText = polyTextOf;

function constVarsOf(r: Rule): Set<string> {
  const out = new Set<string>();
  const walk = (p: Pat) => {
    if ('constVar' in p) out.add(p.constVar);
    else if ('op' in p) p.args.forEach(walk);
  };
  walk(r.lhs);
  return out;
}

/** symbolic-polynomial: holds when the two sides have one normal form; else unknown (the procedure is incomplete). */
export function polynomialMethod(r: Rule): MethodResult {
  const ks = constVarsOf(r);
  // a guard other than `pure` restricts the inputs; the normal forms are compared for all of them, which is
  // stronger, so guards need no reading here. A log2 template is not a polynomial (n/a above).
  const L = polynomial(r.lhs, ks),
    R = polynomial(r.rhs, ks);
  if (!L || !R) return { method: 'symbolic-polynomial', verdict: 'unknown', detail: 'not a polynomial' };
  const same = polyText(plus(L, R, -1)) === '0';
  return {
    method: 'symbolic-polynomial',
    verdict: same ? 'holds' : 'unknown',
    detail: same
      ? `one normal form over Z/2^32: ${polyText(L)}`
      : `normal forms differ: ${polyText(L)} and ${polyText(R)}`,
  };
}

const SHIFTS = new Set(['shl', 'shr', 'shru']);
/** shift-amount-congruence: holds when the rule is `sh(x, A) → sh(x, B)` and `A − B` is 0 modulo 32; else unknown. */
export function shiftAmountMethod(r: Rule): MethodResult {
  const na: MethodResult = { method: 'shift-amount-congruence', verdict: 'unknown' };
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
  if (polyModulo(diff, 32).size) return { ...na, detail: `the amounts differ modulo 32: ${polyText(diff)}` };
  return {
    method: 'shift-amount-congruence',
    verdict: 'holds',
    detail: `the amounts differ by ${polyText(diff)}, a multiple of 32 for every input; ${rhs.op} reads its amount modulo 32`,
  };
}

/** A decision procedure's result as evidence for the rule's claim: a pass is a proof for all 32-bit inputs. */
const procedure = (claim: string, m: MethodResult): Evidence => ({
  claim,
  verdict: m.verdict === 'holds' ? 'holds' : 'unknown',
  strength: 'proved',
  method: m.method,
  premises: [],
  ...(m.verdict !== 'holds' ? { reason: m.detail ?? 'does not apply' } : {}),
  detail: m,
});

/**
 * The rule verified as `firstDecided` over four checks of its claim, strongest first: the verifier when its decision
 * is proved (a proof or a counterexample), `symbolic-polynomial`, `shift-amount-congruence`, then the verifier's own
 * answer (its 32-bit sample). The verifier runs once. The evidence is the deciding check's; its `methods` are the
 * verifier's followed by the procedures that ran. The verifier's width argument is worded for negated comparisons,
 * so a rule it proves at 8 bits rests on this table's (`COMPARISON_ARGUMENT`).
 */
export function verifyAlgebraRule(r: Rule, opts: VerifyOptions = {}): RuleEvidence {
  let verified: RuleEvidence | undefined;
  const verifier = (): RuleEvidence => {
    if (!verified) {
      const e = verifyRule(r, opts);
      verified = e.method === 'exhaustive-w8' ? { ...e, premises: [COMPARISON_ARGUMENT] } : e;
    }
    return verified;
  };
  const claim = verifier().claim;
  const ran: MethodResult[] = [];
  const run = (method: (r: Rule) => MethodResult): Check<Rule> => ({
    id: method === polynomialMethod ? 'symbolic-polynomial' : 'shift-amount-congruence',
    version: '1',
    run: rule => {
      const m = method(rule);
      ran.push(m);
      return procedure(claim, m);
    },
  });
  // every check answers a value, so the combinator does
  const decided = firstDecided<Rule>(
    claim,
    {
      id: 'verifier:proved',
      version: '1',
      run: () => {
        const e = verifier();
        return e.strength === 'proved'
          ? e
          : { ...e, verdict: 'unknown', reason: 'the verifier only sampled this rule' };
      },
    },
    run(polynomialMethod),
    run(shiftAmountMethod),
    { id: 'verifier', version: '1', run: verifier },
  ).run(r) as Evidence;
  const v = verifier();
  return {
    ...v,
    verdict: decided.verdict,
    strength: decided.strength,
    method: decided.method,
    premises: decided.premises,
    ...(decided.reason !== undefined && decided.verdict !== 'holds' ? { reason: decided.reason } : {}),
    parts: decided.parts,
    methods: [...v.methods, ...ran],
  };
}

/** Why 8-bit exhaustive evidence transfers to 32 bits for this table's comparison laws. */
export const COMPARISON_ARGUMENT =
  'At every width w, lt/le/gt/ge are the strict and non-strict signed total orders on w-bit integers, eq/ne ' +
  'equality and its complement, and eqz(x) is 1 exactly when x is 0. gt is the converse of lt and ge of le, ' +
  'eq and ne are symmetric, and eqz(x) is eq(x, 0): laws of these relations that do not depend on w. The 8-bit ' +
  'exhaustive check confirms the operators implement the relations; the 32-bit sample checks the 32-bit ' +
  'operators directly.';
