// frag.js — the built-in fragments: control flow (blocks and terminators), SSA (phis), and machine IRs (registers and
// assembly templates). Each is an ordinary tk.fragment: an IR takes what it needs with .use(...).

import { Fragment } from './ir.js';
import { TkError } from './diag.js';
import { currentBy } from './context.js';

/** physical registers chosen by a register allocator; a value without one prints as its virtual name */
export const REGS = new WeakMap();

function target(b, t) {
  if (!t || t.fn !== b.fn)
    throw new TkError(`branch target ${t && t.name ? t.name : String(t)} is not a block of ${b.fn.name}`);
  return t;
}

/** blocks, and the terminators br, cbr and ret; their control lambdas drive the interpreter */
export const cfg = new Fragment('cfg')
  .define(ir => {
    ir.hasBlocks = true;
    ir.op('br', { terminator: true, control: (_, [t]) => t });
    ir.op('cbr', { args: 1, terminator: true, control: ([c], [t, e]) => (c ? t : e) });
    ir.op('ret', { args: 1, terminator: true, control: ([v]) => ({ ret: v }) });
  })
  .builder({
    br(to) {
      this._make(this.ir.ops.get('br'), [], { targets: [target(this, to)] });
      return this.self;
    },
    cbr(cond, then, otherwise) {
      this._make(this.ir.ops.get('cbr'), [cond], { targets: [target(this, then), target(this, otherwise)] });
      return this.self;
    },
    ret(v) {
      this._make(this.ir.ops.get('ret'), [v]);
      return this.self;
    },
  });

/** phis: a phi gets its inputs one edge at a time with phi.incoming(block, value) */
export const ssa = new Fragment('ssa')
  .define(ir => ir.op('phi', { args: '*' }))
  .builder({
    phi() {
      return this._make(this.ir.ops.get('phi'), []);
    },
  })
  .op({
    incoming(block, v) {
      if (this.kind !== 'phi') throw new TypeError(`incoming(…) is for phis; ${this.ref} is a ${this.kind}`);
      if (v.fn !== this.fn) throw new TkError(`incoming: ${v.ref} belongs to another function`);
      this.args.push(v);
      this.incomingBlocks.push(block);
      v.uses.push(this);
      this.fn._log(currentBy(), 'set-arg', this);
      return this;
    },
  });

/** virtual registers (a value's own name, or what a 'reg' side table says) and assembly templates for the cfg ops */
export const machine = new Fragment('machine')
  .define(ir => {
    ir.machine = { asm: { br: 'j {t0}', cbr: ['bnez {0}, {t0}', 'j {t1}'], ret: ['mv a0, {0}', 'ret'] } };
  })
  .op({
    get reg() {
      return REGS.get(this) ?? this.ref;
    },
  });
