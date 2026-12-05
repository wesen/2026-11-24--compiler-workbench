// IRWB-073-B: mutants of a Tix function, by bug class (BACKLOG T4). A mutant is the function with one change at one
// site; the function meant here is a corpus program's `split-sum` output, so each mutant is "a tolerance pass with
// one bug". Sites are enumerated in a fixed order (statement order, expression pre-order), so every count derived
// from the list is reproducible. `legal` variants are rewrites that are equal in real arithmetic: the tolerance
// gate should accept them.
import { add, substitute, variable, width } from '../../dist/tensor/model.js';

export const CLASSES = ['drop-term', 'dup-term', 'off-by-one', 'wrong-op', 'sign', 'swap', 'perturb'];
/** The exponents k of the `perturb` class: a value is multiplied by 1 + 2^-k (k = 23 is one ulp of 1). */
export const PERTURB = [23, 22, 20, 18, 16, 14, 12, 10, 8, 4];

const lit = x => ({ kind: 'literal', text: String(x) });
const op = (o, ...args) => ({ kind: 'op', op: o, args });
const constant = n => ({ constant: n, terms: [] });

/** The nodes of an expression in pre-order. */
function nodes(expr) {
  const out = [];
  (function walk(e) {
    out.push(e);
    if (e.kind === 'op') e.args.forEach(walk);
    if (e.kind === 'reduce') walk(e.body);
  })(expr);
  return out;
}
function loads(expr) {
  return nodes(expr).filter(e => e.kind === 'load');
}
/** A copy of `fn` with node `ni` of statement `si` replaced by `f(node)` (which may also edit the node's subtree). */
function at(fn, si, ni, f) {
  const copy = structuredClone(fn);
  const node = nodes(copy.statements[si].expr)[ni];
  const next = f(node);
  if (next !== node) {
    const fresh = structuredClone(next);
    for (const k of Object.keys(node)) delete node[k];
    Object.assign(node, fresh);
  }
  return copy;
}
const sumNode = e => e.kind === 'reduce' && e.op === 'sum';
/** Rewrite the coefficient of `block` in every read under a blocks reduction. */
function restride(e, f) {
  const block = e.axes[0].id;
  for (const l of loads(e.body))
    for (const ix of l.indices) {
      const lane = block.replace(/\/block$/, '/lane');
      const kb = ix.terms.find(([n]) => n === block)?.[1] ?? 0,
        kl = ix.terms.find(([n]) => n === lane)?.[1] ?? 0;
      if (!kb && !kl) continue;
      const [nb, nl] = f(kb, kl);
      ix.terms = [...ix.terms.filter(([n]) => n !== block && n !== lane), [block, nb], [lane, nl]]
        .filter(([, k]) => k !== 0)
        .sort(([x], [y]) => (x < y ? -1 : 1));
    }
  return e;
}

/** Every mutant of `fn`: `{ cls, op, site, k?, fn }`. */
export function mutants(fn) {
  const out = [];
  const ranks = new Map(fn.params.map(p => [p.name, p.shape.length]));
  fn.statements.forEach((s, si) => {
    const list = nodes(s.expr);
    const emit = (cls, name, ni, f, extra = {}) =>
      out.push({ cls, op: name, site: `${s.name}#${ni}`, ...extra, fn: at(fn, si, ni, f) });
    list.forEach((e, ni) => {
      if (e.kind === 'op') {
        if (e.op === '+') {
          emit('drop-term', 'drop-addend-left', ni, n => n.args[1]);
          emit('drop-term', 'drop-addend-right', ni, n => n.args[0]);
          emit('dup-term', 'dup-addend', ni, n => op('+', structuredClone(n), n.args[1]));
          emit('wrong-op', '+to-', ni, n => ({ ...n, op: '-' }));
        } else if (e.op === '-') {
          emit('drop-term', 'drop-subtrahend', ni, n => n.args[0]);
          emit('dup-term', 'dup-subtrahend', ni, n => op('-', structuredClone(n), n.args[1]));
          emit('wrong-op', '-to+', ni, n => ({ ...n, op: '+' }));
          emit('swap', 'swap-operands-', ni, n => ({ ...n, args: [n.args[1], n.args[0]] }));
        } else if (e.op === '*') {
          emit('drop-term', 'drop-factor-left', ni, n => n.args[1]);
          emit('drop-term', 'drop-factor-right', ni, n => n.args[0]);
          emit('wrong-op', '*to/', ni, n => ({ ...n, op: '/' }));
        } else if (e.op === '/') {
          emit('drop-term', 'drop-divisor', ni, n => n.args[0]);
          emit('wrong-op', '/to*', ni, n => ({ ...n, op: '*' }));
          emit('swap', 'swap-operands/', ni, n => ({ ...n, args: [n.args[1], n.args[0]] }));
        } else if (e.op === 'max' || e.op === 'min') {
          emit('wrong-op', 'max-min', ni, n => ({ ...n, op: n.op === 'max' ? 'min' : 'max' }));
        } else if (e.op === 'neg') {
          emit('sign', 'drop-neg', ni, n => n.args[0]);
        } else {
          emit('wrong-op', 'drop-' + e.op, ni, n => n.args[0]);
        }
      } else if (e.kind === 'reduce') {
        emit('wrong-op', e.op === 'sum' ? 'sum-to-max' : 'max-to-sum', ni, n => ({
          ...n,
          op: n.op === 'sum' ? 'max' : 'sum',
        }));
        e.axes.forEach((axis, ai) => {
          const kind = axis.extent.kind;
          if (kind === 'dim' && sumNode(e)) {
            emit('drop-term', 'extent-1', ni, n => {
              n.axes[ai].extent.dim = add(n.axes[ai].extent.dim, constant(-1));
              return n;
            });
            emit('dup-term', 'extent+1', ni, n => {
              n.axes[ai].extent.dim = add(n.axes[ai].extent.dim, constant(1));
              return n;
            });
          }
          if (kind === 'blocks') {
            emit('drop-term', 'blocks-floor', ni, n => {
              n.axes[ai].extent.rounding = 'floor';
              return n;
            });
            emit('dup-term', 'stride-3', ni, n => restride(n, (kb, kl) => [(kb / width) * 3, kl]));
            emit('off-by-one', 'stride-5', ni, n => restride(n, (kb, kl) => [(kb / width) * 5, kl]));
            emit('swap', 'swap-block-lane', ni, n => restride(n, (kb, kl) => [kl, kb]));
          }
          if (kind === 'tail')
            emit('off-by-one', 'tail-full', ni, n => {
              n.axes[ai].extent = { kind: 'dim', dim: constant(width) };
              return n;
            });
        });
        if (sumNode(e))
          for (const k of PERTURB)
            emit('perturb', 'scale-sum-body', ni, n => ({ ...n, body: op('*', n.body, lit(1 + 2 ** -k)) }), {
              k,
            });
      } else if (e.kind === 'load') {
        e.indices.forEach((ix, p) => {
          if (!ix.terms.length) return;
          for (const d of [1, -1])
            emit('off-by-one', d > 0 ? 'index+1' : 'index-1', ni, n => {
              n.indices[p] = add(n.indices[p], constant(d));
              return n;
            });
        });
        emit('sign', 'negate-read', ni, n => op('neg', structuredClone(n)));
        if (e.indices.length >= 2 && JSON.stringify(e.indices[0]) !== JSON.stringify(e.indices[1]))
          emit('swap', 'transpose-read', ni, n => {
            [n.indices[0], n.indices[1]] = [n.indices[1], n.indices[0]];
            return n;
          });
        for (const [name, rank] of ranks)
          if (name !== e.name && rank === e.indices.length)
            emit('swap', 'wrong-tensor', ni, n => ({ ...n, name }), { other: name });
      } else if (e.kind === 'literal') {
        emit('sign', 'negate-literal', ni, n => lit(-Number(n.text)));
        for (const k of PERTURB)
          emit('perturb', 'scale-literal', ni, n => lit(Number(n.text) * (1 + 2 ** -k)), { k });
      }
    });
    for (const k of PERTURB)
      emit('perturb', 'scale-statement', 0, n => op('*', structuredClone(n), lit(1 + 2 ** -k)), { k });
    ranks.set(s.name, s.shape.length);
  });
  return out;
}

/** `split-sum`'s rewrite of one sum node (the pass's own right-hand side, src/tensor/passes.ts SPLIT_SUM). */
function splitNode(e) {
  const [{ id, extent }] = e.axes;
  const block = id + '/block',
    lane = id + '/lane';
  const address = add(variable(lane), variable(block), width);
  const body = structuredClone(e.body);
  for (const l of loads(body)) l.indices = l.indices.map(a => substitute(a, new Map([[id, address]])));
  return {
    kind: 'reduce',
    op: 'sum',
    axes: [{ id: block, extent: { kind: 'blocks', dim: extent.dim, rounding: 'ceil' } }],
    body: { kind: 'reduce', op: 'sum', axes: [{ id: lane, extent: { kind: 'tail', dim: extent.dim, block } }], body },
  };
}
/**
 * Rewrites of `fn` that are equal in real arithmetic: `{ cls: 'legal', op, site, fn }`.
 *   - `split-one`: one sum split, as `split-sum` would (apply to the origin);
 *   - `reassoc+`, `reassoc*`: (a op b) op c to a op (b op c) and back;
 *   - `distribute/`: (sum body) / d to sum (body / d), d not depending on the sum's index.
 */
export function legal(fn) {
  const out = [];
  fn.statements.forEach((s, si) => {
    nodes(s.expr).forEach((e, ni) => {
      const emit = (name, f) => out.push({ cls: 'legal', op: name, site: `${s.name}#${ni}`, fn: at(fn, si, ni, f) });
      if (sumNode(e) && e.axes.length === 1 && e.axes[0].extent.kind === 'dim') emit('split-one', splitNode);
      if (e.kind === 'op' && (e.op === '+' || e.op === '*')) {
        const [a, b] = e.args;
        if (a.kind === 'op' && a.op === e.op)
          emit('reassoc' + e.op, n => op(n.op, n.args[0].args[0], op(n.op, n.args[0].args[1], n.args[1])));
        if (b.kind === 'op' && b.op === e.op)
          emit('reassoc' + e.op, n => op(n.op, op(n.op, n.args[0], n.args[1].args[0]), n.args[1].args[1]));
      }
      if (e.kind === 'op' && e.op === '/' && sumNode(e.args[0]))
        emit('distribute/', n => {
          const sum = structuredClone(n.args[0]);
          let inner = sum;
          while (sumNode(inner.body)) inner = inner.body;
          inner.body = op('/', inner.body, n.args[1]);
          return sum;
        });
    });
  });
  return out;
}
