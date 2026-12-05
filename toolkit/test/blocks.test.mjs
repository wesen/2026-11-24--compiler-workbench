// blocks.test.mjs — building into an existing function (fn.builder) and removing blocks (fn.removeBlocks).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tk } from '../src/index.js';

const H = () =>
  tk
    .ir('h')
    .use(tk.frag.edges)
    .op('const', { attrs: { k: 'int' }, eval: (_, { k }) => k })
    .op('add', { args: 2, eval: ([a, b]) => (a + b) | 0 });

test('a builder on an existing function, and blocks removed with what is in them', () => {
  const mod = H().module();
  const f = mod.fn('f', ['x'], (b, x) => {
    const yes = b.block('yes'),
      no = b.block('no'),
      out = b.block('out');
    b.br(x, yes.to(), no.to());
    b.at(yes);
    b.jump(out.to(b.const(1)));
    b.at(no);
    b.jump(out.to(b.const(2)));
    b.at(out);
    const [r] = b.params(out, 1);
    b.ret(b.add(r, x));
  });
  assert.equal(mod.run('f', [1]), 2);

  // the branch on x becomes a jump to yes: built at the end of the entry once its terminator is gone
  const t = f.entry.terminator;
  t.erase();
  f.builder(f.entry).jump(f.block('yes').to());
  // and a value just before another one
  const ret = f.block('out').terminator;
  const k = f.builder(ret).const(10);
  ret.setArg(0, f.builder(ret).add(ret.args[0], k));
  assert.equal(mod.run('f', [1]), 12);

  // no is unreachable; out still receives from it, so out's parameter keeps a use there until no goes
  assert.throws(() => f.removeBlocks([f.entry]), /removeBlocks: entry is the entry of f/);
  assert.throws(() => f.block('yes').remove(), /removeBlocks: entry still branches to yes/);
  const before = f.cfgRevision;
  f.block('no').remove();
  assert.ok(f.cfgRevision > before);
  assert.deepEqual(
    f.blocks.map(b => b.name),
    ['entry', 'yes', 'out'],
  );
  assert.equal(mod.run('f', [0]), 11); // entry jumps to yes whatever x is: 1 + 0 + 10
  assert.equal(f.values('const').length, 2); // const 2 went with its block

  // a value used outside the blocks removed stops the removal, and nothing changes
  const g = mod.fn('g', ['x'], (b, x) => {
    const a = b.block('a'),
      c = b.block('c');
    b.jump(a.to());
    b.at(a);
    const one = b.const(1);
    b.jump(c.to());
    b.at(c);
    b.ret(b.add(one, x));
  });
  g.entry.terminator.erase();
  g.builder().jump(g.block('c').to());
  assert.throws(
    () => g.block('a').remove(),
    /eraseAll: %\d+ \(const\) is used by %\d+ \(add\), which is not erased with it/,
  );
  assert.equal(g.blocks.length, 3);
});

test('blocks added at a place; a block before the entry is the new entry', () => {
  const mod = H().module();
  const f = mod.fn('f', ['x'], (b, x) => {
    const out = b.block('out');
    b.jump(out.to());
    b.at(out);
    b.ret(x);
  });
  const mid = f.addBlock('mid', { after: f.entry });
  f.builder(mid).jump(f.block('out').to());
  const pre = f.addBlock('pre', { before: f.entry });
  assert.equal(f.entry, pre);
  f.builder(pre).jump(f.block('entry').to());
  assert.deepEqual(
    f.blocks.map(b => b.name),
    ['pre', 'entry', 'mid', 'out'],
  );
  assert.equal(mod.run('f', [7]), 7);
  assert.throws(() => f.addBlock('z', { after: 'out' }), /addBlock: the string 'out' is not a block of f/);
});

test('moveTo a place: before a value of another block, or within the same block', () => {
  const mod = H().module();
  const f = mod.fn('f', ['x'], (b, x) => {
    const out = b.block('out');
    const one = b.const(1);
    const two = b.const(2);
    const s = b.add(x, one);
    const t = b.add(s, two);
    b.jump(out.to());
    b.at(out);
    b.ret(t);
  });
  const [one, two, s, t] = f.entry.values();
  const out = f.block('out');
  t.moveTo(out, { before: out.terminator });
  s.moveTo(out, { before: t });
  assert.deepEqual(
    out.values().map(v => v.kind),
    ['add', 'add', 'ret'],
  );
  two.moveTo(f.entry, { before: one });
  assert.deepEqual(
    f.entry.values().map(v => v.attrs.k ?? v.kind),
    [2, 1, 'jump'],
  );
  assert.equal(mod.run('f', [7]), 10);
  assert.throws(() => one.moveTo(out, { before: two }), /moveTo: .* is not a value of block out/);
});

test('setAttr changes an attribute, checked; orderBlocks reorders the blocks, the entry first', () => {
  const mod = H().module();
  const f = mod.fn('f', ['x'], (b, x) => {
    const a = b.block('a');
    const c = b.block('c');
    b.jump(a.to());
    b.at(a);
    b.jump(c.to());
    b.at(c);
    b.ret(b.add(x, b.const(1)));
  });
  const k = f.values().find(v => v.kind === 'const');
  k.setAttr('k', 41);
  assert.equal(mod.run('f', [1]), 42);
  assert.match(k.history().join(' / '), /attr k set/);
  assert.throws(() => k.setAttr('kk', 1), /const has no attr 'kk'/);
  assert.throws(() => k.setAttr('k', 'one'), /const\.k is/);
  const [entry, a, c] = f.blocks;
  f.orderBlocks([entry, c, a]);
  assert.deepEqual(
    f.blocks.map(b => b.name),
    ['entry', 'c', 'a'],
  );
  assert.equal(mod.run('f', [1]), 42);
  assert.throws(() => f.orderBlocks([c, entry, a]), /the entry entry must stay first/);
  assert.throws(() => f.orderBlocks([entry, c]), /not an order of the blocks of f/);
});
