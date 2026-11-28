// Tix mutants by bug class (IRWB-073-A, BACKLOG T4): candidates for the tolerance gate, built from a corpus
// program's inlined module. Used by tests/tensor/tolerance.test.mjs and by the ticket's mutant-table script.
//
// - programMutants(module): one change at one site of the inlined program; the caller applies the correct
//   split-sum to it, so every candidate also carries the reassociation the tolerance exists for.
// - passMutants(splitModule): split-sum's rewrite done wrongly, at every site it rewrote (a buggy pass).
// - legalMutants(module): changes that are exact in real arithmetic (equivalent mutants), before split-sum.
//
// Each yields { cls, site, module }. Modules are plain data (structuredClone of the IR value).

const clone = v => structuredClone(v);
const affine = (constant, terms = []) => ({ constant, terms });
const shift = (a, k) => ({ ...a, constant: a.constant + k });
const literal = x => ({ kind: 'literal', text: String(x) });

/** Every node of every statement expression, with a function that rebuilds the module with that node replaced. */
function* sites(module) {
  for (const [fi, fn] of module.functions.entries())
    for (const [si, st] of fn.statements.entries()) {
      function* walk(e, path) {
        yield {
          node: e,
          where: `${fn.name}/${st.name}@${path.join('.') || 'root'}`,
          replace: next => {
            const m = clone(module);
            const s = m.functions[fi].statements[si];
            if (!path.length) s.expr = next;
            else {
              let parent = s.expr;
              for (const k of path.slice(0, -1)) parent = k === 'body' ? parent.body : parent.args[k];
              const last = path.at(-1);
              if (last === 'body') parent.body = next;
              else parent.args[last] = next;
            }
            return m;
          },
        };
        if (e.kind === 'op') for (const [k, x] of e.args.entries()) yield* walk(x, [...path, k]);
        if (e.kind === 'reduce') yield* walk(e.body, [...path, 'body']);
      }
      yield* walk(st.expr, []);
    }
}

/** `e` with every load index rewritten by `f(affine)`. */
function mapIndices(e, f) {
  if (e.kind === 'load') return { ...e, indices: e.indices.map(f) };
  if (e.kind === 'op') return { ...e, args: e.args.map(x => mapIndices(x, f)) };
  if (e.kind === 'reduce') return { ...e, body: mapIndices(e.body, f) };
  return e;
}
/** Substitute index variable `id` by `id + k` (k a number) or by the constant 0 (k = 'zero'). */
function substituteIndex(e, id, k) {
  return mapIndices(e, a => {
    const hit = a.terms.find(([n]) => n === id);
    if (!hit) return a;
    return k === 'zero'
      ? { constant: a.constant, terms: a.terms.filter(([n]) => n !== id) }
      : { ...a, constant: a.constant + hit[1] * k };
  });
}
/** One ulp of x in f32 (for a normal x). */
const ulp32 = x => 2 ** (Math.floor(Math.log2(Math.abs(x))) - 23);
/** The perturbations in f32 ulps: 1 and 8 are below the fixed bound's relative term (2e-5 ≈ 168 ulps), 512 above. */
const ULPS = [1, 8, 64, 512];
const SWAP = { '+': '-', '-': '+', '*': '/', '/': '*', max: 'min', min: 'max' };

export function* programMutants(module) {
  for (const { node: e, where, replace } of sites(module)) {
    if (e.kind === 'reduce') {
      for (const [ai, ax] of e.axes.entries()) {
        if (ax.extent.kind !== 'dim') continue;
        const withExtent = (k, body = e.body) => {
          const axes = clone(e.axes);
          axes[ai].extent.dim = shift(axes[ai].extent.dim, k);
          return replace({ ...e, axes, body });
        };
        yield { cls: 'drop-last-term', site: `${where} axis ${ax.id}`, module: withExtent(-1) };
        yield {
          cls: 'drop-first-term',
          site: `${where} axis ${ax.id}`,
          module: withExtent(-1, substituteIndex(e.body, ax.id, 1)),
        };
        yield { cls: 'extent+1', site: `${where} axis ${ax.id}`, module: withExtent(1) };
      }
      if (e.op === 'sum') {
        let first = e.body;
        for (const ax of e.axes) first = substituteIndex(first, ax.id, 'zero');
        yield {
          cls: 'duplicate-term',
          site: where,
          module: replace({ kind: 'op', op: '+', args: [e, first] }),
        };
      }
      yield {
        cls: 'swapped-accumulator',
        site: where,
        module: replace({ ...e, op: e.op === 'sum' ? 'max' : 'sum' }),
      };
    }
    if (e.kind === 'load') {
      for (const [k] of e.indices.entries())
        for (const d of [1, -1]) {
          const indices = e.indices.map((a, j) => (j === k ? shift(a, d) : a));
          yield {
            cls: 'off-by-one-index',
            site: `${where} [${k}]${d > 0 ? '+1' : '-1'}`,
            module: replace({ ...e, indices }),
          };
        }
      for (let k = 0; k + 1 < e.indices.length; k++) {
        const indices = [...e.indices];
        [indices[k], indices[k + 1]] = [indices[k + 1], indices[k]];
        if (JSON.stringify(indices) !== JSON.stringify(e.indices))
          yield {
            cls: 'transposed-read',
            site: `${where} [${k},${k + 1}]`,
            module: replace({ ...e, indices }),
          };
      }
      yield { cls: 'sign-error', site: where, module: replace({ kind: 'op', op: 'neg', args: [e] }) };
      // a read off by a relative k·2⁻²³ (a wrong scale factor, an approximate conversion): the class a relative
      // tolerance is most likely to hide
      for (const k of ULPS)
        yield {
          cls: `scaled-read+${k}ulp`,
          site: where,
          module: replace({ kind: 'op', op: '*', args: [e, literal(Math.fround(1 + k * 2 ** -23))] }),
        };
    }
    if (e.kind === 'op') {
      if (SWAP[e.op])
        yield {
          cls: 'wrong-operator',
          site: `${where} ${e.op}->${SWAP[e.op]}`,
          module: replace({ ...e, op: SWAP[e.op] }),
        };
      if (e.op === '+' || e.op === '-')
        for (const k of [0, 1])
          yield { cls: 'dropped-operand', site: `${where} keep ${k}`, module: replace(e.args[k]) };
    }
    if (e.kind === 'literal') {
      const x = Math.fround(Number(e.text));
      if (x !== 0 && Number.isFinite(x))
        for (const k of ULPS)
          yield {
            cls: `constant+${k}ulp`,
            site: where,
            module: replace(literal(Math.fround(x + k * ulp32(x)))),
          };
    }
    if (e.kind === 'shape')
      yield { cls: 'shape+1', site: where, module: replace({ kind: 'op', op: '+', args: [e, literal(1)] }) };
  }
}

/** The nested reductions split-sum produced: `sum` over `blocks` of `sum` over `tail`. */
const isSplit = e =>
  e.kind === 'reduce' &&
  e.axes.length === 1 &&
  e.axes[0].extent.kind === 'blocks' &&
  e.body.kind === 'reduce' &&
  e.body.axes.length === 1 &&
  e.body.axes[0].extent.kind === 'tail';
function rewriteSplits(module, f) {
  const m = clone(module);
  const walk = e => {
    if (e.kind === 'op') e = { ...e, args: e.args.map(walk) };
    if (e.kind === 'reduce') e = { ...e, body: walk(e.body) };
    return isSplit(e) ? f(e) : e;
  };
  for (const fn of m.functions) for (const s of fn.statements) s.expr = walk(s.expr);
  return m;
}
/** Rewrite the address `lane + 4·block` in a split's inner body. */
const readdress = (outer, f) => {
  const block = outer.axes[0].id,
    lane = outer.body.axes[0].id;
  const body = mapIndices(outer.body.body, a => (a.terms.some(([n]) => n === block) ? f(a, block, lane) : a));
  return { ...outer, body: { ...outer.body, body } };
};
const PASS_MUTANTS = {
  // the block count rounded down: the partial tail block is dropped
  'split-floor-blocks': o => ({
    ...o,
    axes: [{ ...o.axes[0], extent: { ...o.axes[0].extent, rounding: 'floor' } }],
  }),
  // the tail's extent one short: the last term is dropped
  'split-short-tail': o => {
    const inner = clone(o.body);
    inner.axes[0].extent.dim = shift(inner.axes[0].extent.dim, -1);
    return { ...o, body: inner };
  },
  // no tail clamp: every block has 4 lanes, so the last block reads past the end of the axis
  'split-unclamped-tail': o => ({
    ...o,
    body: { ...o.body, axes: [{ id: o.body.axes[0].id, extent: { kind: 'dim', dim: affine(4) } }] },
  }),
  // stride 3 instead of 4: blocks overlap, so terms are duplicated and the last ones dropped
  'split-wrong-stride': o =>
    readdress(o, (a, block) => ({
      ...a,
      terms: a.terms.map(([n, k]) => (n === block ? [n, (k * 3) / 4] : [n, k])),
    })),
  // the block offset forgotten: every block re-reads the first block's lanes
  'split-no-block-offset': o =>
    readdress(o, (a, block) => ({ ...a, terms: a.terms.filter(([n]) => n !== block) })),
  // the block and lane roles swapped in the address: block + 4·lane
  'split-swapped-address': o =>
    readdress(o, (a, block, lane) => ({
      ...a,
      terms: a.terms.map(([n, k]) => (n === block ? [lane, k] : n === lane ? [block, k] : [n, k])),
    })),
  // the outer accumulator is a max, not a sum
  'split-max-accumulator': o => ({ ...o, op: 'max' }),
};
export function* passMutants(splitModule) {
  for (const [cls, f] of Object.entries(PASS_MUTANTS)) {
    const module = rewriteSplits(splitModule, f);
    if (JSON.stringify(module) !== JSON.stringify(splitModule)) yield { cls, site: 'every split', module };
  }
}

/** Changes exact in real arithmetic. The caller applies split-sum after each. */
export function* legalMutants(module) {
  for (const { node: e, where, replace } of sites(module)) {
    if (e.kind === 'reduce' && e.axes.length > 1)
      yield {
        cls: 'legal-permuted-axes',
        site: where,
        module: replace({ ...e, axes: [...e.axes].reverse() }),
      };
    if (e.kind === 'op' && (e.op === '+' || e.op === '*')) {
      yield { cls: 'legal-commuted', site: where, module: replace({ ...e, args: [e.args[1], e.args[0]] }) };
      const [x, y] = e.args;
      // (a ∘ b) ∘ c → a ∘ (b ∘ c), and a ∘ (b ∘ c) → (a ∘ b) ∘ c
      if (x.kind === 'op' && x.op === e.op)
        yield {
          cls: 'legal-reassociated-op',
          site: where,
          module: replace({ ...e, args: [x.args[0], { kind: 'op', op: e.op, args: [x.args[1], y] }] }),
        };
      if (y.kind === 'op' && y.op === e.op)
        yield {
          cls: 'legal-reassociated-op',
          site: where,
          module: replace({ ...e, args: [{ kind: 'op', op: e.op, args: [x, y.args[0]] }, y.args[1]] }),
        };
    }
  }
}
