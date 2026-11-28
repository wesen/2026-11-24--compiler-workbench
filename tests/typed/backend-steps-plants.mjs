// IRWB-071-B: backend bugs to plant, one per step function, for tests/typed/backend-steps.test.mjs and the ticket's
// planted-bug table. Each plant is `{ id, step, about, options, fns() }`: `fns()` gives `{ hit, fns }`, replacements
// for some of the step functions (`StepFunctions` in src/typed/backend/steps.ts), each the real function with one
// fault added; `step` is the step that makes the fault, so the step whose check must reject it.
// A plant sets `hit.at` to a description of where it struck, or leaves it null when the program gave it no place.
// It strikes one function (the first that gives it a place) and strikes it again whenever that function is compiled
// again, so a step applied twice to one program makes the same faulty code.

const isVirtual = r => r !== undefined && r >= 64;
/** A key for the function some code belongs to (the step functions on code are not told its name). */
const keyOf = code => `${code.length}/${code.find(m => m.covers.length)?.covers.join() ?? ''}`;
/** Whether the plant may strike the function `key`: none struck yet, or this one. */
const mine = (hit, key) => hit.key === undefined || hit.key === key;
const strike = (hit, key, at) => {
  hit.key = key;
  hit.at = at;
};
const without = (fin, i) => ({
  ...fin,
  code: fin.code.filter((_, k) => k !== i),
  origin: fin.origin.filter((_, k) => k !== i),
});

export function plants(B) {
  const real = B.stepFunctions;
  const make = (id, step, about, options, build) => ({
    id,
    step,
    about,
    options,
    fns() {
      const hit = { at: null, key: undefined };
      return { hit, fns: build(hit) };
    },
  });
  /** A plant on selected code: replace the first item `pick` accepts by `change(item)`. */
  const onSelect = (pick, change) => hit => ({
    select: ctx => {
      const sel = real.select(ctx);
      const i = mine(hit, ctx.f.name) ? sel.code.findIndex(pick) : -1;
      if (i < 0) return sel;
      strike(hit, ctx.f.name, `${ctx.f.name}: item ${i}`);
      return { ...sel, code: sel.code.map((m, k) => (k === i ? change(m) : m)) };
    },
  });
  /** A plant on the finished code: drop the first item `pick` accepts. */
  const onFinish = pick => hit => ({
    finishAllocated: (...args) => {
      const fin = real.finishAllocated(...args);
      const i = mine(hit, args[0].name) ? fin.code.findIndex(pick) : -1;
      if (i < 0) return fin;
      strike(hit, args[0].name, `${args[0].name}: item ${i} (${fin.code[i].note ?? fin.code[i].spill})`);
      return without(fin, i);
    },
  });
  const onEncode = (pick, encode) => hit => ({
    encodeOne: (m, pc, labels, entries) => {
      if (!mine(hit, pc) || !pick(m)) return real.encodeOne(m, pc, labels, entries);
      strike(hit, pc, `pc ${pc}`);
      return encode(m, pc, labels, entries);
    },
  });
  return [
    make(
      'select-wrong-opcode',
      'rv32.select',
      'a subtraction selected as an addition',
      {},
      onSelect(
        m => m.op === 'sub' && m.rs1 !== 0,
        m => ({ ...m, op: 'add' }),
      ),
    ),
    make(
      'select-wrong-branch',
      'rv32.select',
      'a fused branch with its condition inverted',
      {},
      onSelect(
        m => m.op === 'blt' || m.op === 'bge',
        m => ({ ...m, op: m.op === 'blt' ? 'bge' : 'blt' }),
      ),
    ),
    make(
      'coalesce-interfering',
      'rv32.coalesce',
      'a copy coalesced although its two registers interfere',
      { coalesce: true },
      hit => ({
        coalesceCopies: (sel, fr) => {
          const c = real.coalesceCopies(sel, fr);
          if (!mine(hit, keyOf(sel.code))) return c;
          // a copy the coalescer kept; later in its block one side is written again and then the other is read,
          // so the two hold different values at that read
          const code = c.sel.code;
          let pick = -1;
          for (let i = 0; i < code.length && pick < 0; i++) {
            const m = code[i];
            if (!(m.mv && isVirtual(m.rd) && isVirtual(m.rs1) && m.rd !== m.rs1)) continue;
            if (sel.fregs.has(m.rd) !== sel.fregs.has(m.rs1)) continue;
            let written = null;
            for (let k = i + 1; k < code.length && code[k].op !== 'label' && pick < 0; k++) {
              const x = code[k];
              const reads = r => x.rs1 === r || x.rs2 === r;
              if ((written === 'rd' && reads(m.rs1)) || (written === 'rs' && reads(m.rd))) pick = i;
              if (x.rd === m.rd) written = written === 'rs' ? 'both' : 'rd';
              else if (x.rd === m.rs1) written = written === 'rd' ? 'both' : 'rs';
              if (written === 'both' || ['j', 'jexit', 'ebreak'].includes(x.op)) break;
            }
          }
          if (pick < 0) return c;
          const { rd, rs1 } = code[pick];
          strike(hit, keyOf(sel.code), `item ${pick}: v${rd - 64} merged into v${rs1 - 64}`);
          const ren = r => (r === rd ? rs1 : r);
          const out = [],
            origin = [];
          code.forEach((m, k) => {
            if (k === pick) return;
            out.push(m.op === 'label' ? m : { ...m, rd: ren(m.rd), rs1: ren(m.rs1), rs2: ren(m.rs2) });
            origin.push(c.origin[k]);
          });
          return { ...c, sel: { ...c.sel, code: out }, removed: c.removed + 1, origin };
        },
      }),
    ),
    make('allocate-two-in-one', 'rv32.allocate', 'two live values given one register', {}, hit => ({
      allocate: (code, hints, o, leaf, fregs) => {
        const alloc = real.allocate(code, hints, o, leaf, fregs);
        if (!mine(hit, keyOf(code))) return alloc;
        // b is defined (not by a copy) while a, in another register, is still read later in the block
        for (let i = 0; i < code.length; i++) {
          const m = code[i],
            b = m.rd;
          if (m.op === 'label' || m.mv || !isVirtual(b) || !alloc.assign.has(b)) continue;
          const seen = new Set();
          for (let k = i - 1; k >= 0 && code[k].op !== 'label'; k--)
            for (const r of [code[k].rd, code[k].rs1, code[k].rs2]) if (isVirtual(r)) seen.add(r);
          for (let k = i + 1; k < code.length && code[k].op !== 'label'; k++) {
            const x = code[k];
            for (const a of [x.rs1, x.rs2]) {
              if (!isVirtual(a) || a === b || !seen.has(a) || !alloc.assign.has(a)) continue;
              if (fregs.has(a) !== fregs.has(b) || alloc.assign.get(a) === alloc.assign.get(b)) continue;
              if (m.rs1 === a || m.rs2 === a) continue;
              strike(
                hit,
                keyOf(code),
                `item ${i}: v${b - 64} given ${B.REGS[alloc.assign.get(a)]}, where v${a - 64} lives`,
              );
              const assign = new Map(alloc.assign);
              assign.set(b, alloc.assign.get(a));
              return { ...alloc, assign };
            }
            if (isVirtual(x.rd)) seen.delete(x.rd);
            if (['j', 'jexit', 'ebreak', 'call'].includes(x.op) || x.target) break;
          }
        }
        return alloc;
      },
    })),
    make(
      'allocate-caller-saved-across-call',
      'rv32.allocate',
      'a value live across a call in a caller-saved register',
      {},
      hit => ({
        allocate: (code, hints, o, leaf, fregs) => {
          const alloc = real.allocate(code, hints, o, leaf, fregs);
          const x = mine(hit, keyOf(code))
            ? alloc.intervals.find(
                x => x.crossesCall && alloc.assign.has(x.reg) && !fregs.has(x.reg) && x.uses > 2,
              )
            : null;
          if (!x) return alloc;
          strike(hit, keyOf(code), `v${x.reg - 64} moved from ${B.REGS[alloc.assign.get(x.reg)]} to t4`);
          const assign = new Map(alloc.assign);
          assign.set(x.reg, 29);
          return { ...alloc, assign };
        },
      }),
    ),
    make(
      'finish-dropped-reload',
      'rv32.allocate',
      'a spill reload dropped',
      { registers: 2 },
      onFinish(m => m.spill === 'reload'),
    ),
    make(
      'finish-dropped-store',
      'rv32.allocate',
      'a spill store dropped',
      { registers: 2 },
      onFinish(m => m.spill === 'store'),
    ),
    make(
      'finish-no-restore',
      'rv32.allocate',
      'a callee-saved register not restored',
      {},
      onFinish(m => /^restore s/.test(m.note ?? '')),
    ),
    make(
      'encode-wrong-word',
      'rv32.encode',
      'sub encoded as add',
      {},
      onEncode(
        m => m.op === 'sub',
        (m, pc, labels, entries) => real.encodeOne({ ...m, op: 'add' }, pc, labels, entries),
      ),
    ),
    make(
      'encode-wrong-target',
      'rv32.encode',
      'a branch encoded one instruction short',
      {},
      onEncode(
        m => ['beq', 'bne', 'blt', 'bge', 'bltu', 'bgeu'].includes(m.op),
        (m, pc, labels, entries) => real.encodeOne(m, pc + 4, labels, entries),
      ),
    ),
  ];
}
