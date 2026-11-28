import { wordAtom, wordPolynomial, type WordPolynomial } from '../../stdlib/term/polynomial.js';
import type { Signature } from '../../stdlib/term/terms.js';
import { binop } from '../evaluate.js';
import { f32Op } from '../f32.js';

export interface Term {
  readonly id: number;
  readonly op: string;
  readonly args: readonly Term[];
  readonly data?: string | number;
  readonly poly?: WordPolynomial;
}

const signature: Signature<Term> = {
  op: t => t.op,
  args: t => t.args,
  constant: t => (t.op === 'word' ? Number(t.data) : undefined),
};

export const binary = new Set(['add', 'sub', 'mul', 'and', 'or', 'xor', 'shl', 'shr', 'shru', 'div', 'rem']);

export function compute(op: string, a: number, b: number): number | undefined {
  if (op === 'eq') return +(a === b);
  if (op === 'lt' || op === 'ltu' || (binary.has(op) && op !== 'div' && op !== 'rem')) return binop(op, a, b);
  if (op === 'div') return b === 0 ? -1 : (a / b) | 0;
  if (op === 'rem') return b === 0 ? a : a % b | 0;
  if (op === 'mulh') return Number((BigInt(a) * BigInt(b)) >> 32n);
  if (op === 'not') return +(a === 0);
  if (op === 'both') return +(a !== 0 && b !== 0);
  if (op === 'amount') return a & 31;
  return f32Op(op, a, b);
}

/** A block-local term arena. Opaque operators are atoms to the polynomial normalizer. */
export class Terms {
  private readonly keys = new Map<string, Term>();
  readonly nodes: Term[] = [];

  node(op: string, args: readonly Term[] = [], data?: string | number, poly?: WordPolynomial): Term {
    const key = JSON.stringify([op, data, args.map(t => t.id)]);
    const existing = this.keys.get(key);
    if (existing) return existing;
    const term = { id: this.nodes.length, op, args, data, poly };
    this.keys.set(key, term);
    this.nodes.push(term);
    return term;
  }

  word(n: number): Term {
    return this.node('word', [], n | 0);
  }

  private polynomial(t: Term): WordPolynomial {
    return (
      t.poly ??
      (t.op === 'word'
        ? wordPolynomial(
            signature,
            t,
            () => null,
            () => null,
          )!
        : wordAtom(String(t.id)))
    );
  }

  private normalized(poly: WordPolynomial, mask = -1): Term {
    const entries = [...poly]
      .map(([m, c]) => [m, c & mask] as const)
      .filter(([, c]) => c !== 0)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    if (!entries.length || (entries.length === 1 && !entries[0][0])) return this.word(entries[0]?.[1] ?? 0);
    if (mask === -1 && entries.length === 1 && entries[0][1] === 1 && /^\d+$/.test(entries[0][0]))
      return this.nodes[Number(entries[0][0])];
    return this.node(mask === -1 ? 'polynomial' : 'amount', [], JSON.stringify(entries), new Map(entries));
  }

  bool(t: Term): Term {
    return ['eq', 'lt', 'ltu', 'not', 'both', 'feq', 'flt', 'fle'].includes(t.op)
      ? t
      : this.make('not', this.make('eq', t, this.word(0)));
  }

  make(op: string, ...args: Term[]): Term {
    let [a, b] = args;
    if (op === 'gt' || op === 'gtu' || op === 'fgt' || op === 'fge')
      return this.make({ gt: 'lt', gtu: 'ltu', fgt: 'flt', fge: 'fle' }[op], b, a);
    if (op === 'ge' || op === 'geu' || op === 'le' || op === 'leu' || op === 'ne' || op === 'fne') {
      const less = op.startsWith('le');
      const base = op === 'ne' ? 'eq' : op === 'fne' ? 'feq' : op.endsWith('u') ? 'ltu' : 'lt';
      return this.make('not', this.make(base, ...(less ? [b, a] : [a, b])));
    }
    if (op === 'eqz') return this.make('eq', a, this.word(0));
    if (op === 'not' && a.op === 'not') return a.args[0];
    if (op === 'ltu' && a === this.word(0)) return this.bool(b);
    if (op === 'ltu' && b === this.word(1)) return this.make('eq', a, this.word(0));
    if (op === 'eq' && (a === this.word(0) || b === this.word(0))) {
      const other = a === this.word(0) ? b : a;
      if (['eq', 'lt', 'ltu', 'not', 'both', 'feq', 'flt', 'fle'].includes(other.op))
        return this.make('not', other);
      if (other.op === 'xor') return this.make('eq', ...other.args);
    }
    if (op === 'xor' && (a === this.word(1) || b === this.word(1))) {
      const other = a === this.word(1) ? b : a;
      if (['eq', 'lt', 'ltu', 'not', 'both', 'feq', 'flt', 'fle'].includes(other.op))
        return this.make('not', other);
      // Equality tiles may compare (word xor 1) with zero. Keep this xor until its use is known.
    }
    if (op === 'eq' && a === b) return this.word(1);
    if (op === 'lt' && b.op === 'word' && a.op !== 'word') {
      // Signed x < k is the complement of k-1 < x, except at the minimum.
      if (b.data === -2147483648) return this.word(0);
      return this.make('not', this.make('lt', this.word(Number(b.data) - 1), a));
    }
    if (args.length && args.every(t => t.op === 'word')) {
      const value = compute(op, Number(a.data), Number(b?.data));
      if (value !== undefined) return this.word(value);
    }
    if (op === 'both') {
      if (a === this.word(0) || b === this.word(0)) return this.word(0);
      if (a === this.word(1)) return b;
      if (b === this.word(1)) return a;
    }
    if (op === 'shl' || op === 'shr' || op === 'shru') {
      if (b.op === 'and' && b.args.includes(this.word(31)))
        b = b.args.find(x => x !== this.word(31)) ?? this.word(31);
      b = b.op === 'amount' ? b : this.normalized(this.polynomial(b), 31);
      if (b === this.word(0)) return a;
      args = [a, b];
    }
    if (['eq', 'xor', 'or', 'and', 'both'].includes(op) && a.id > b.id) args = [b, a];
    const form = wordPolynomial(
      signature,
      { id: -1, op, args },
      t => this.polynomial(t),
      () => null,
    );
    return form ? this.normalized(form) : this.node(op, args);
  }

  /** The assignment is a candidate counterexample. Opaque memory and calls have no concrete evaluator here. */
  evaluate(t: Term, inputs: readonly number[]): number | string | undefined {
    if (t.op === 'word' || t.op === 'target') return t.data;
    if (t.op === 'local') return inputs[Number(t.data)];
    if (t.poly) {
      let sum = 0;
      for (const [m, c] of t.poly) {
        let product = c;
        for (const atom of m ? m.split('·') : []) {
          const value = this.evaluate(this.nodes[Number(atom)], inputs);
          if (typeof value !== 'number') return undefined;
          product = Math.imul(product, value);
        }
        sum = (sum + product) | 0;
      }
      return t.op === 'amount' ? sum & 31 : sum;
    }
    const a = t.args[0] && this.evaluate(t.args[0], inputs);
    if (typeof a !== 'number') return undefined;
    if (t.op === 'choose') return this.evaluate(t.args[a ? 1 : 2], inputs);
    const b = t.args[1] && this.evaluate(t.args[1], inputs);
    if (t.args[1] && typeof b !== 'number') return undefined;
    return compute(t.op, a, b as number);
  }
}
