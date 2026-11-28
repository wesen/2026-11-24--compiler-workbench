/**
 * IRWB-075-A: `rv32.select-symbolic`, a translation validator for instruction selection (Necula, PLDI 2000), per
 * block, by symbolic evaluation (King, CACM 1976). See the ticket's design note for the argument; in short:
 *
 *   for each function: the entry code puts each parameter and each zeroed local in its register (liveness says
 *   which locals need it: a premise), and every block, from the state "local i holds L<i> in both, memory is M0,
 *   the constant homes hold what the entry code gave them", has on both sides the same calls (callee, arguments,
 *   memory), the same trap condition between calls, the same loads and stores, the same successor under the same
 *   condition, and the same live-out locals (or returned values).
 *
 * Both sides are evaluated into raw terms (symbolic.ts), normalized, and compared. Each block's outcome is
 * `equal`, `different` (only with a counterexample valuation of the block's entry state that satisfies its range
 * facts, located to an instruction), or `inconclusive` (a construct outside the fragment, or normal forms that
 * differ with no counterexample found): the sampled check stays the evidence for that block's function. Range facts
 * the comparison needed are premises, recorded on the block's derivation step.
 */
import {
  checkCoverage,
  makeDerivation,
  type Derivation,
  type DerivationStep,
} from '../../framework/ir/index.js';
import type { Artifact } from '../../framework/core/types.js';
import type { DataflowResult } from '../../framework/dataflow/index.js';
import { liveView, rangeView, MAX as RMAX, MIN as RMIN, type RangeView } from '../analyses.js';
import { argumentLocations, resultLocations, type Location } from '../ilp32f.js';
import { storeOf } from '../ir.js';
import {
  typeClass,
  type BlockRec,
  type StmtRec,
  type Store,
  type TypedBlocks,
  type ValueRec,
} from '../model.js';
import { A0, BR, FA0, RNE, RTZ, SP, ZERO, type MInsn } from './encode.js';
import { machId, showInsn, type MachFn, type Rv32Mach } from './mach.js';
import {
  Normalizer,
  Terms,
  evaluateRaw,
  showSym,
  valuation,
  MIN,
  type RangeFact,
  type Sym,
} from './symbolic.js';

export type BlockOutcome =
  | {
      readonly outcome: 'equal';
      readonly fn: string;
      readonly block: string;
      readonly premises: readonly string[];
    }
  | {
      readonly outcome: 'different';
      readonly fn: string;
      readonly block: string;
      /** The instruction blamed (its index in the function's selected code), and what it covers. */
      readonly at: number;
      readonly covers: readonly string[];
      readonly message: string;
    }
  | {
      readonly outcome: 'inconclusive';
      readonly fn: string;
      readonly block: string;
      readonly reason: string;
    };

export interface SelectionValidation {
  /** One outcome per block of every function, the entry code of each function first (block `<fn id>:entry`). */
  readonly blocks: readonly BlockOutcome[];
  /** One step per decided block, with the facts it relied on as premises. */
  readonly derivation: Derivation;
  /** `checkCoverage` of the decided blocks over all blocks (policy `source`): undefined when every one is decided. */
  readonly coverage: 'empty' | 'source' | 'target' | undefined;
}

export interface SelectionFacts {
  readonly liveness: DataflowResult;
  readonly ranges: DataflowResult;
}

class Inconclusive extends Error {
  constructor(
    readonly reason: string,
    readonly at?: number,
  ) {
    super(reason);
  }
}

const physOf = (l: Location): number => (l.cls === 'f' ? 32 + l.reg : l.cls === 'x' ? l.reg : -1);
const BRANCH: Readonly<Record<string, string>> = {
  beq: 'eq',
  bne: 'ne',
  blt: 'lt',
  bge: 'ge',
  bltu: 'ltu',
  bgeu: 'geu',
};
const R_TYPE: Readonly<Record<string, string>> = {
  add: 'add',
  sub: 'sub',
  mul: 'mul',
  and: 'and',
  or: 'or',
  xor: 'xor',
  sll: 'shl',
  srl: 'shru',
  sra: 'shr',
  slt: 'lt',
  sltu: 'ltu',
  mulh: 'mulh',
  div: 'divm',
  rem: 'remm',
};
const I_TYPE: Readonly<Record<string, string>> = {
  addi: 'add',
  slti: 'lt',
  sltiu: 'ltu',
  xori: 'xor',
  ori: 'or',
  andi: 'and',
  slli: 'shl',
  srli: 'shru',
  srai: 'shr',
};
/** f32 instructions: the operator they compute and the rounding mode it needs (none: exact). */
const F_TYPE: Readonly<Record<string, readonly [string, number?]>> = {
  'fadd.s': ['fadd', RNE],
  'fsub.s': ['fsub', RNE],
  'fmul.s': ['fmul', RNE],
  'fdiv.s': ['fdiv', RNE],
  'fsqrt.s': ['fsqrt', RNE],
  'fmin.s': ['fmin'],
  'fmax.s': ['fmax'],
  'fsgnj.s': ['fsgnj'],
  'fsgnjn.s': ['fsgnjn'],
  'fsgnjx.s': ['fsgnjx'],
  'feq.s': ['feq'],
  'flt.s': ['flt'],
  'fle.s': ['fle'],
  'fcvt.w.s': ['f2i', RTZ],
  'fcvt.wu.s': ['f2u', RTZ],
  'fcvt.s.w': ['i2f', RNE],
  'fcvt.s.wu': ['u2f', RNE],
  'fmv.x.w': ['f2bits'],
  'fmv.w.x': ['bits2f'],
};

/** A trap guard of the source: the condition under which it traps, and the range fact that excludes it, if any. */
interface Guard {
  readonly cond: Sym;
  readonly stmt: string;
  readonly value: string;
  readonly premise?: string;
}
interface SourceCall {
  readonly callee: string;
  readonly args: readonly Sym[];
  readonly mem: Sym;
  readonly stmt: string;
  readonly value: string;
}
interface SourceRun {
  readonly locals: Sym[];
  readonly mem: Sym;
  readonly calls: SourceCall[];
  readonly segments: { traps: Guard[]; loads: Sym[] }[];
  /** Successor block (or 'return') → the condition, given no trap. */
  readonly exits: Map<string, Sym>;
  readonly returned?: readonly Sym[];
  readonly values: Map<string, Sym>;
  readonly facts: RangeFact[];
  readonly stores: { stmt: string; addr: Sym; val: Sym }[];
}
interface MState {
  regs: Map<number, Sym>;
  mem: Sym;
  out: Map<number, Sym>;
  ret: Map<number, Sym>;
  cond: Sym;
}
interface MachineCall {
  readonly at: number;
  readonly callee: string;
  readonly args: readonly Sym[];
  readonly mem: Sym;
}
interface ExitPath {
  readonly target: string;
  readonly at: number;
  readonly state: MState;
}
interface MachineRun {
  /** Per segment (between calls): each trap's condition given that no earlier trap happened, and where it is. */
  readonly segments: { traps: { cond: Sym; at: number }[]; loads: Sym[] }[];
  readonly calls: MachineCall[];
  readonly exits: ExitPath[];
  /** The raw term each executed instruction with a destination wrote. */
  readonly terms: Map<number, Sym>;
  readonly stores: { at: number; addr: Sym; val: Sym }[];
}

/** What one function's checks share: the store, the code, the terms table, the facts' views. */
class FnContext {
  readonly terms = new Terms();
  readonly labels = new Map<string, number>();
  readonly one: Sym;
  readonly zero: Sym;
  readonly sp: Sym;
  readonly arrayBase: number;
  constructor(
    readonly st: Store,
    readonly f: MachFn,
    readonly ranges: RangeView,
    readonly rev: string,
  ) {
    f.code.forEach((m, i) => m.op === 'label' && this.labels.set(m.name!, i));
    this.one = this.terms.c(1);
    this.zero = this.terms.c(0);
    this.arrayBase = 4 * f.outgoing;
    // the frame arrays start arrayBase above sp: sp is FP − arrayBase, so both sides address an array as FP + c
    this.sp = this.terms.make('add', [this.terms.sym('FP'), this.terms.c(-this.arrayBase)]);
  }
  mk(op: string, ...args: Sym[]): Sym {
    return this.terms.make(op, args);
  }
  or(cs: readonly Sym[]): Sym {
    return cs.length ? cs.reduce((a, b) => this.mk('or', a, b)) : this.zero;
  }
  mem(name: string): Sym {
    return this.terms.make('mem', [], name);
  }
}

// ------------------------------------------------------------------------------------------------ the source side
function runSource(cx: FnContext, b: BlockRec): SourceRun {
  const { st, terms } = cx;
  const fn = st.fn(cx.f.name);
  const locals = fn.locals.map((_, i) => terms.sym(`L${i}`));
  let mem = cx.mem('M0');
  const calls: SourceCall[] = [],
    segments: SourceRun['segments'] = [{ traps: [], loads: [] }],
    exits = new Map<string, Sym>(),
    values = new Map<string, Sym>(),
    facts: RangeFact[] = [],
    stores: SourceRun['stores'] = [];
  let results: Sym[] | null = null,
    returned: Sym[] | undefined,
    stmt = '';
  const seg = () => segments[segments.length - 1];
  const factOf = (id: string, t: Sym): [number, number] => {
    const r = cx.ranges.of(stmt, id);
    const premise = `fact:ranges(${cx.f.name})@${cx.rev}: ${id} in [${r[0]}, ${r[1]}] before ${stmt}`;
    if (r[0] !== RMIN || r[1] !== RMAX) facts.push({ term: t, lo: r[0], hi: r[1], premise });
    return r;
  };
  const premiseOf = (id: string, r: [number, number]) =>
    `fact:ranges(${cx.f.name})@${cx.rev}: ${id} in [${r[0]}, ${r[1]}] before ${stmt}`;
  const ev = (id: string): Sym => {
    const v = st.get(id) as ValueRec;
    const t = value(v, id);
    values.set(`${stmt}|${id}`, t);
    return t;
  };
  const value = (v: ValueRec, id: string): Sym => {
    switch (v.op) {
      case 'const':
        return terms.c(v.imm as number);
      case 'get':
        return locals[v.imm as number];
      case 'eqz':
        return cx.mk('eqz', ev(v.args[0]));
      case 'load':
      case 'load16u': {
        const a = cx.mk('add', ev(v.args[0]), terms.c((v.imm as number) || 0));
        const t = cx.mk(v.op === 'load' ? 'load32' : 'load16u', mem, a);
        seg().loads.push(t);
        return t;
      }
      case 'call': {
        const args = v.args.map(ev);
        const k = calls.length,
          callee = st.fn(v.imm as string);
        calls.push({ callee: callee.name, args, mem, stmt, value: id });
        segments.push({ traps: [], loads: [] });
        mem = cx.mem(`CM${k}`);
        if (callee.results) {
          results = callee.results.map((_, j) => terms.sym(`R${k}.${j}`));
          return terms.c(0);
        }
        return terms.sym(`R${k}`);
      }
      case 'result': {
        const r = results?.[v.imm as number];
        if (!r) throw new Inconclusive(`${id} reads a result leaf of a call in another block`);
        return r;
      }
      case 'caddr': {
        const r = ev(v.args[0]),
          p = ev(v.args[1]);
        const cap = cx.mk('load32', mem, r);
        seg().loads.push(cap);
        seg().traps.push({ cond: cx.mk('geu', p, cap), stmt, value: id });
        return cx.mk('add', r, cx.mk('shl', p, terms.c(1)));
      }
      case 'aaddr':
        return cx.mk('add', terms.sym('FP'), terms.c(v.imm as number));
      case 'tuple':
        throw new Inconclusive(`a tuple (${id}) outside a return`);
    }
    if (v.args.length === 1) return cx.mk(v.op, ev(v.args[0]));
    const a = ev(v.args[0]),
      b = ev(v.args[1]);
    if (v.op === 'div' || v.op === 'rem') {
      // the evaluator traps on b = 0 (and div on MIN / −1); otherwise it is RISC-V's total division
      const rb = factOf(v.args[1], b),
        ra = factOf(v.args[0], a);
      seg().traps.push({
        cond: cx.mk('eq', b, cx.zero),
        stmt,
        value: id,
        ...(rb[0] > 0 || rb[1] < 0 ? { premise: premiseOf(v.args[1], rb) } : {}),
      });
      if (v.op === 'div')
        seg().traps.push({
          cond: cx.mk('and', cx.mk('eq', a, terms.c(MIN)), cx.mk('eq', b, terms.c(-1))),
          stmt,
          value: id,
          ...(rb[0] > -1 || rb[1] < -1
            ? { premise: premiseOf(v.args[1], rb) }
            : ra[0] > MIN
              ? { premise: premiseOf(v.args[0], ra) }
              : {}),
        });
      return cx.mk(v.op === 'div' ? 'divm' : 'remm', a, b);
    }
    return cx.mk(v.op, a, b);
  };
  let ended = false;
  for (const sid of b.stmts) {
    stmt = sid;
    const s = st.get(sid) as StmtRec;
    switch (s.op) {
      case 'set':
        locals[s.local!] = ev(s.value!);
        break;
      case 'eval':
        ev(s.value!);
        break;
      case 'store': {
        const a = cx.mk('add', ev(s.addr!), terms.c(s.offset ?? 0)),
          v = ev(s.value!);
        mem = cx.mk(s.width === 16 ? 'st16' : 'st32', mem, a, v);
        stores.push({ stmt: sid, addr: a, val: v });
        break;
      }
      case 'zero': {
        const n = s.bytes ?? 0;
        if (n % 4) throw new Inconclusive(`zero of ${n} bytes`);
        for (let k = 0; k < n; k += 4)
          mem = cx.mk('st32', mem, cx.mk('add', terms.sym('FP'), terms.c((s.offset ?? 0) + k)), cx.zero);
        break;
      }
      case 'br':
        exits.set(s.to!, cx.one);
        ended = true;
        break;
      case 'br_if': {
        const c = cx.mk('ne', ev(s.cond!), cx.zero);
        if (s.then === s.else) exits.set(s.then!, cx.one);
        else {
          exits.set(s.then!, c);
          exits.set(s.else!, cx.mk('eqz', c));
        }
        ended = true;
        break;
      }
      case 'return': {
        const rv = s.value ? (st.get(s.value) as ValueRec) : null;
        returned = rv?.op === 'tuple' ? rv.args.map(ev) : s.value ? [ev(s.value)] : [];
        exits.set('return', cx.one);
        ended = true;
        break;
      }
      case 'trap':
        seg().traps.push({ cond: cx.one, stmt: sid, value: sid });
        ended = true;
        break;
      default:
        throw new Inconclusive(`statement ${s.op}`);
    }
    if (ended) break;
  }
  if (!ended) {
    if (b.succ[0]) exits.set(b.succ[0], cx.one);
    else seg().traps.push({ cond: cx.one, stmt, value: b.id });
  }
  return { locals, mem, calls, segments, exits, ...(returned ? { returned } : {}), values, facts, stores };
}

// ----------------------------------------------------------------------------------------------- the machine side
function runMachine(
  cx: FnContext,
  start: number,
  end: number,
  init: MState,
  opts: { entry?: Map<number, Sym>; homes?: ReadonlySet<number>; norm: Normalizer },
): MachineRun {
  const { f, terms } = cx,
    code = f.code;
  const segments: MachineRun['segments'] = [{ traps: [], loads: [] }];
  const calls: MachineCall[] = [],
    exits: ExitPath[] = [],
    recorded = new Map<number, Sym>(),
    stores: MachineRun['stores'] = [];
  const pending = new Map<number, MState[]>([[start + 1, [init]]]);
  const push = (i: number, s: MState) => {
    const list = pending.get(i);
    if (list) list.push(s);
    else pending.set(i, [s]);
  };
  const copy = (s: MState, cond: Sym): MState => ({
    regs: new Map(s.regs),
    mem: s.mem,
    out: new Map(s.out),
    ret: new Map(s.ret),
    cond,
  });
  const mergeMaps = (c: Sym, a: Map<number, Sym>, b: Map<number, Sym>): Map<number, Sym> => {
    const out = new Map<number, Sym>();
    for (const [k, x] of a) {
      const y = b.get(k);
      if (y !== undefined) out.set(k, x === y ? x : cx.mk('ite', c, x, y));
    }
    return out;
  };
  const merge = (states: MState[], at: number): MState =>
    states.reduce((a, b) => {
      if (a.mem !== b.mem) throw new Inconclusive('the memory differs between two paths that meet', at);
      return {
        regs: mergeMaps(a.cond, a.regs, b.regs),
        out: mergeMaps(a.cond, a.out, b.out),
        ret: mergeMaps(a.cond, a.ret, b.ret),
        mem: a.mem,
        cond: cx.mk('or', a.cond, b.cond),
      };
    });
  /**
   * An effect must happen on every path through the block that has not trapped. It does when the state making it is
   * the only one: no other path is pending at a later instruction and none has left the block. (Conditions are kept
   * given that no trap happened: a trap guard does not split the state, see `guard` below.)
   */
  const full = (_s: MState, at: number, what: string) => {
    if (pending.size || exits.length)
      throw new Inconclusive(`${what} happens only on some paths through the block`, at);
  };
  /**
   * A trap guard: a branch to a local label L whose code up to L only computes (into registers defined there) and
   * branches to L, and ends in `ebreak` just before L. The trap happens when no branch to L is taken: the product
   * of their negated conditions (each on the registers as the region computes them). The state goes on at L,
   * unchanged, given that the trap did not happen.
   */
  const guard = (s: MState, i: number): number | undefined => {
    const m0 = code[i];
    const L = m0.target === undefined ? undefined : cx.labels.get(m0.target);
    if (L === undefined || code[L].block || L <= i + 1 || code[L - 1].op !== 'ebreak') return undefined;
    const regs = new Map(s.regs),
      written = new Set<number>(),
      conds: Sym[] = [];
    const get = (r: number | undefined) =>
      r === ZERO ? cx.zero : r === SP ? cx.sp : r === undefined ? undefined : regs.get(r);
    for (let j = i; j < L - 1; j++) {
      const m = code[j];
      if (m.op in BR) {
        const a = get(m.rs1),
          b = get(m.rs2);
        if (m.target !== m0.target || !a || !b) return undefined;
        conds.push(cx.mk('eqz', cx.mk(BRANCH[m.op], a, b)));
        continue;
      }
      let t: Sym | undefined;
      if (m.op === 'lui') t = terms.c((m.imm ?? 0) << 12);
      else if (m.op in I_TYPE) {
        const a = get(m.rs1);
        const k = m.op === 'slli' || m.op === 'srli' || m.op === 'srai' ? (m.imm ?? 0) & 31 : (m.imm ?? 0);
        t = a && cx.mk(I_TYPE[m.op], a, terms.c(k));
      }
      if (!t || m.rd === undefined || s.regs.has(m.rd)) return undefined;
      regs.set(m.rd, t);
      written.add(m.rd);
    }
    const cond = conds.reduce((a, b) => cx.mk('and', a, b));
    segments[segments.length - 1].traps.push({
      cond: s.cond === cx.one ? cond : cx.mk('and', s.cond, cond),
      at: i,
    });
    return L;
  };
  const show = (m: MInsn) => showInsn(m, f.fregs);
  for (let i = start + 1; i <= end; i++) {
    const list = pending.get(i);
    if (!list) continue;
    pending.delete(i);
    let s = merge(list, i);
    if (i === end) {
      const m = code[end];
      if (!m || m.op !== 'label' || !m.block) throw new Inconclusive('the code runs past its function', i);
      exits.push({ target: m.block, at: end, state: s });
      continue;
    }
    const m = code[i];
    const get = (r: number | undefined): Sym => {
      if (r === undefined) throw new Inconclusive(`\`${show(m)}\` lacks an operand`, i);
      if (r === ZERO) return cx.zero;
      if (r === SP) return cx.sp;
      const x = s.regs.get(r);
      if (!x) throw new Inconclusive(`\`${show(m)}\` reads a register not defined on every path`, i);
      return x;
    };
    const set = (r: number | undefined, t: Sym) => {
      if (r === undefined || r === ZERO) return;
      if (opts.homes?.has(r)) throw new Inconclusive(`\`${show(m)}\` writes a constant home`, i);
      s.regs.set(r, t);
      if (!recorded.has(i)) recorded.set(i, t);
    };
    const imm = () => terms.c(m.imm ?? 0);
    const label = (name: string | undefined): number => {
      const k = name === undefined ? undefined : cx.labels.get(name);
      if (k === undefined) throw new Inconclusive(`no label ${name}`, i);
      return k;
    };
    /** Jump under `cond`: an exit to a block, or forward to a local label. */
    const jump = (target: string | undefined, cond: Sym) => {
      const k = label(target);
      const block = code[k].block;
      if (block) exits.push({ target: block, at: i, state: copy(s, cond) });
      else if (k <= i) throw new Inconclusive('a backward branch inside the block (a loop)', i);
      else push(k, copy(s, cond));
    };
    const op = m.op;
    let next = true;
    const guarded = op in BR ? guard(s, i) : undefined;
    if (guarded !== undefined) {
      push(guarded, s);
      next = false;
    } else if (op === 'label') {
      // a local label: the merge happened above
    } else if (op in I_TYPE) {
      const k = op === 'slli' || op === 'srli' || op === 'srai' ? terms.c((m.imm ?? 0) & 31) : imm();
      set(m.rd, cx.mk(I_TYPE[op], get(m.rs1), k));
    } else if (op in R_TYPE) set(m.rd, cx.mk(R_TYPE[op], get(m.rs1), get(m.rs2)));
    else if (op === 'lui') set(m.rd, terms.c((m.imm ?? 0) << 12));
    else if (op in F_TYPE) {
      const [name, rm] = F_TYPE[op];
      const fop = rm === undefined || m.rm === rm ? name : `${op}:rm${m.rm}`;
      const two =
        m.rs2 !== undefined &&
        op !== 'fmv.x.w' &&
        op !== 'fmv.w.x' &&
        !op.startsWith('fcvt') &&
        op !== 'fsqrt.s';
      set(m.rd, two ? cx.mk(fop, get(m.rs1), get(m.rs2)) : cx.mk(fop, get(m.rs1)));
    } else if (op === 'lw' || op === 'flw' || op === 'lhu') {
      const off = m.imm ?? 0;
      if (m.caller) {
        const x = opts.entry?.get(off >> 2);
        if (!x) throw new Inconclusive(`\`${show(m)}\` reads the caller's area outside the entry code`, i);
        set(m.rd, x);
      } else if (m.rs1 === SP && off >= 0 && off < cx.arrayBase) {
        const x = s.out.get(off >> 2);
        if (!x) throw new Inconclusive(`\`${show(m)}\` reads an outgoing word no call wrote`, i);
        set(m.rd, x);
      } else {
        full(s, i, 'a load');
        const t = cx.mk(op === 'lhu' ? 'load16u' : 'load32', s.mem, cx.mk('add', get(m.rs1), imm()));
        segments[segments.length - 1].loads.push(t);
        set(m.rd, t);
      }
    } else if (op === 'sw' || op === 'fsw' || op === 'sh') {
      const off = m.imm ?? 0,
        x = get(m.rs2);
      if (m.caller) s.ret.set(off >> 2, x);
      else if (m.rs1 === SP && off >= 0 && off < cx.arrayBase) s.out.set(off >> 2, x);
      else {
        full(s, i, 'a store');
        const addr = cx.mk('add', get(m.rs1), imm());
        s.mem = cx.mk(op === 'sh' ? 'st16' : 'st32', s.mem, addr, x);
        stores.push({ at: i, addr, val: x });
      }
    } else if (op in BR) {
      const c = cx.mk(BRANCH[op], get(m.rs1), get(m.rs2));
      jump(m.target, cx.mk('and', s.cond, c));
      s.cond = cx.mk('and', s.cond, cx.mk('eqz', c));
    } else if (op === 'j') {
      jump(m.target, s.cond);
      next = false;
    } else if (op === 'ebreak') {
      segments[segments.length - 1].traps.push({ cond: s.cond, at: i });
      next = false;
    } else if (op === 'jexit') {
      exits.push({ target: 'return', at: i, state: s });
      next = false;
    } else if (op === 'call') {
      full(s, i, 'a call');
      const callee = cx.st.fn(m.callee!);
      const args = argumentLocations(callee.params).map(l => {
        const x = l.cls === 'stack' ? s.out.get(l.word) : s.regs.get(physOf(l));
        if (!x) throw new Inconclusive(`\`${show(m)}\`: an argument location holds no value`, i);
        return x;
      });
      const k = calls.length;
      calls.push({ at: i, callee: callee.name, args, mem: s.mem });
      for (const r of [...s.regs.keys()]) if (r < 64) s.regs.delete(r);
      if (callee.results)
        resultLocations(callee.results).forEach((l, j) => {
          const x = terms.sym(`R${k}.${j}`);
          if (l.cls === 'stack') s.out.set(l.word, x);
          else s.regs.set(physOf(l), x);
        });
      else s.regs.set(typeClass(callee.result) === 'f32' ? FA0 : A0, terms.sym(`R${k}`));
      s.mem = cx.mem(`CM${k}`);
      s.cond = cx.one;
      segments.push({ traps: [], loads: [] });
    } else throw new Inconclusive(`no meaning for \`${show(m)}\``, i);
    if (next) push(i + 1, s);
  }
  if (pending.size) throw new Inconclusive('a path leaves the block other than at its end', start);
  return { segments, calls, exits, terms: recorded, stores };
}
// --------------------------------------------------------------------------------------------- the comparison
interface Mismatch {
  readonly src: Sym;
  readonly mach: Sym;
  readonly at: number;
  readonly what: string;
  /** Not a reason to reject: a local the block's successors do not read (liveness). */
  readonly dead?: boolean;
}

function compare(
  cx: FnContext,
  src: SourceRun,
  mach: MachineRun,
  localReg: readonly number[],
  liveOut: ReadonlySet<number>,
  n: Normalizer,
  discharge: boolean,
  blockAt: number,
): { mismatches: Mismatch[]; premises: Set<string> } {
  const out: Mismatch[] = [],
    premises = new Set<string>();
  const eq = (a: Sym, b: Sym) => n.norm(a) === n.norm(b);
  const check = (a: Sym, b: Sym, at: number, what: string, dead = false) => {
    if (!eq(a, b)) out.push({ src: a, mach: b, at, what, ...(dead ? { dead } : {}) });
  };
  const callAt = (k: number) => mach.calls[k]?.at ?? blockAt;
  if (src.calls.length !== mach.calls.length) {
    const k = Math.min(src.calls.length, mach.calls.length);
    throw new Different(
      callAt(k),
      `the block makes ${src.calls.length} calls, its code ${mach.calls.length}`,
    );
  }
  src.calls.forEach((c, k) => {
    const m = mach.calls[k];
    if (c.callee !== m.callee) throw new Different(m.at, `call ${k} is to ${m.callee}, not ${c.callee}`);
    c.args.forEach((a, j) => check(a, m.args[j], m.at, `argument ${j} of the call to ${c.callee}`));
    check(c.mem, m.mem, m.at, `the memory at the call to ${c.callee}`);
  });
  // per segment: the trap condition (an or of the guards) and the loads
  src.segments.forEach((sg, k) => {
    const ms = mach.segments[k];
    const at = k < mach.calls.length ? mach.calls[k].at : blockAt;
    // the traps as sets of conditions, each given no earlier trap: equal sets have one disjunction. A source guard
    // the code lacks is accepted when a range fact excludes it (a premise); a constant-false guard is no trap.
    const id = (c: Sym) => n.norm(c).id;
    const machSet = new Map<number, number>();
    for (const t of ms.traps)
      if (n.norm(t.cond).op !== 'c' || n.norm(t.cond).imm !== 0) machSet.set(id(t.cond), t.at);
    const srcSet = new Set<number>();
    for (const g of sg.traps) {
      const c = n.norm(g.cond);
      if (c.op === 'c' && c.imm === 0) continue;
      srcSet.add(c.id);
      if (machSet.has(c.id)) continue;
      if (discharge && g.premise) premises.add(g.premise);
      else
        out.push({
          src: g.cond,
          mach: cx.or(ms.traps.map(t => t.cond)),
          at: lastCovering(cx.f, blockAt, g.value) ?? at,
          what: `the trap condition (the source traps when ${showSym(c)})`,
        });
    }
    for (const [c, tAt] of machSet)
      if (!srcSet.has(c)) {
        const t = ms.traps.find(x => id(x.cond) === c)!;
        out.push({
          src: cx.or(sg.traps.map(g => g.cond)),
          mach: t.cond,
          at: tAt,
          what: 'a trap the source does not have',
        });
      }
    const keys = (xs: Sym[]) => [...new Set(xs.map(x => n.norm(x).id))].sort((a, b) => a - b).join();
    // a load only one side makes is observable only through a trap on its address: no counterexample is sought
    if (keys(sg.loads) !== keys(ms.loads))
      out.push({ src: cx.zero, mach: cx.zero, at, what: 'the set of loads' });
  });
  // exits: each successor under its condition, given that no trap happened (on both sides: the traps are compared)
  const targets = new Set([...src.exits.keys(), ...mach.exits.map(e => e.target)]);
  const branchAt =
    mach.exits.filter(e => cx.f.code[e.at]?.op in BR).map(e => e.at)[0] ?? mach.exits[0]?.at ?? blockAt;
  for (const t of targets) {
    const m = cx.or(mach.exits.filter(e => e.target === t).map(e => e.state.cond));
    check(src.exits.get(t) ?? cx.zero, m, branchAt, `the condition of going to ${t}`);
  }
  for (const e of mach.exits) {
    check(src.mem, e.state.mem, e.at, `the memory at the exit to ${e.target}`);
    if (e.target === 'return') {
      const fn = cx.st.fn(cx.f.name);
      const locs = fn.results
        ? resultLocations(fn.results)
        : [{ cls: typeClass(fn.result) === 'f32' ? ('f' as const) : ('x' as const), reg: 10 }];
      (src.returned ?? []).forEach((v, j) => {
        const l = locs[j];
        const x = l && (l.cls === 'stack' ? e.state.ret.get(l.word) : e.state.regs.get(physOf(l)));
        if (!x) throw new Different(e.at, `returned value ${j} is not where the convention puts it`);
        check(v, x, e.at, `returned value ${j}`);
      });
    } else
      src.locals.forEach((v, i) => {
        const x = e.state.regs.get(localReg[i]);
        if (!x) throw new InconclusiveCompare(`local ${i} has no register at the exit to ${e.target}`, e.at);
        check(
          v,
          x,
          e.at,
          `local ${cx.st.fn(cx.f.name).locals[i].name} at the exit to ${e.target}`,
          !liveOut.has(i),
        );
      });
  }
  for (const p of n.used) premises.add(p);
  return { mismatches: out, premises };
}
class Different extends Error {
  constructor(
    readonly at: number,
    message: string,
  ) {
    super(message);
  }
}
class InconclusiveCompare extends Error {
  constructor(
    readonly reason: string,
    readonly at: number,
  ) {
    super(reason);
  }
}
/** The last instruction of the block at `blockAt` that writes a register and covers `value`. */
function lastCovering(f: MachFn, blockAt: number, value: string): number | undefined {
  let found: number | undefined;
  for (let i = blockAt + 1; i < f.code.length && !(f.code[i].op === 'label' && f.code[i].block); i++)
    if (
      f.code[i].covers[0] === value &&
      !f.code[i].mv &&
      (f.code[i].rd !== undefined || f.code[i].op === 'call')
    )
      found = i;
  return found;
}

// ------------------------------------------------------------------------------------------ counterexamples
/** 256 valuations: a difference that shows only at one symbol's 0 is missed with probability (15/16)^256 < 1e-7. */
const TRIALS = 256;
type Witness = { readonly trial: number; readonly src: string; readonly mach: string };
function witness(src: Sym, mach: Sym, facts: readonly RangeFact[]): Witness | undefined {
  try {
    for (let trial = 0; trial < TRIALS; trial++) {
      const v = valuation(trial),
        memo = new Map();
      if (
        !facts.every(f => {
          const x = evaluateRaw(f.term, v, memo) as number;
          return x >= f.lo && x <= f.hi;
        })
      )
        continue;
      const a = evaluateRaw(src, v, memo),
        b = evaluateRaw(mach, v, memo);
      if (typeof a === 'number' || typeof b === 'number') {
        if (a !== b) return { trial, src: String(a), mach: String(b) };
        continue;
      }
      if (a.base !== b.base) return { trial, src: `memory ${a.base}`, mach: `memory ${b.base}` };
      for (const at of new Set([...a.bytes.keys(), ...b.bytes.keys()])) {
        const x = a.bytes.get(at) ?? (v.word(a.base, at & ~3) >>> (8 * (at & 3))) & 255,
          y = b.bytes.get(at) ?? (v.word(b.base, at & ~3) >>> (8 * (at & 3))) & 255;
        if (x !== y) return { trial, src: `byte ${at} = ${x}`, mach: `byte ${at} = ${y}` };
      }
    }
  } catch {
    // an operator without a meaning (a rounding mode not modelled): no counterexample
  }
  return undefined;
}

// ----------------------------------------------------------------------------------------------- the validator
/**
 * Validate the selected code `mach` of the revision `blocks`, given the liveness and range facts selection read.
 * Every block of every function gets an outcome; nothing here runs a case.
 */
export function validateSelection(
  blocks: Artifact<TypedBlocks>,
  mach: Rv32Mach,
  facts: SelectionFacts,
): SelectionValidation {
  const st = storeOf(blocks.value),
    rev = String(blocks.revision).slice(0, 12);
  const outcomes: BlockOutcome[] = [],
    steps: DerivationStep[] = [];
  for (const f of mach.fns) {
    const fn = st.fn(f.name),
      live = liveView(facts.liveness, st, f.name);
    const cx = new FnContext(st, f, rangeView(facts.ranges, st, f.name), rev);
    const entryId = `${fn.id}:entry`;
    // the entry code: parameters into their registers, the live-in locals zeroed, the constant homes built
    let homes = new Map<number, Sym>();
    const firstLabel = f.code.findIndex(m => m.op === 'label' && m.block);
    try {
      if (f.code[0]?.op !== 'label' || f.code[0].name !== 'entry' || firstLabel < 0)
        throw new Inconclusive('the code does not start with the entry label and a block');
      const args = new Map<number, Sym>(),
        regs = new Map<number, Sym>();
      argumentLocations(fn.params).forEach((l, i) => {
        if (l.cls === 'stack') args.set(l.word, cx.terms.sym(`A${i}`));
        else regs.set(physOf(l), cx.terms.sym(`A${i}`));
      });
      const run = runMachine(
        cx,
        0,
        firstLabel,
        { regs, mem: cx.mem('M0'), out: new Map(), ret: new Map(), cond: cx.one },
        { entry: args, norm: new Normalizer() },
      );
      if (
        run.calls.length ||
        run.exits.length !== 1 ||
        run.segments[0].traps.length ||
        run.exits[0].state.mem !== cx.mem('M0')
      )
        throw new Inconclusive('the entry code calls, stores, traps or branches');
      const exit = run.exits[0];
      if (exit.target !== fn.blocks[0].id)
        throw new Different(
          firstLabel,
          `the entry code falls into ${exit.target}, not the entry block ${fn.blocks[0].id}`,
        );
      const liveIn = live.liveIn(fn.blocks[0].id);
      const n = new Normalizer();
      fn.locals.forEach((l, i) => {
        const want = l.param ? cx.terms.sym(`A${i}`) : liveIn.has(i) ? cx.zero : undefined;
        const got = exit.state.regs.get(f.localReg[i]);
        if (want && (!got || n.norm(got) !== n.norm(want)))
          throw new Different(
            [...run.terms.keys()].find(k => f.code[k].rd === f.localReg[i]) ?? firstLabel,
            `the entry code leaves ${l.name} as ${got ? showSym(got) : 'undefined'}, not ${showSym(want)}`,
          );
      });
      const lr = new Set(f.localReg);
      for (const [r, t] of exit.state.regs) if (r >= 64 && !lr.has(r)) homes.set(r, t);
      const unzeroed = fn.locals.filter((l, i) => !l.param && !liveIn.has(i)).map(l => l.name);
      const premises = unzeroed.length
        ? [`fact:liveness(${f.name})@${rev}: ${unzeroed.join(', ')} not live into ${fn.blocks[0].id}`]
        : [];
      outcomes.push({ outcome: 'equal', fn: f.name, block: entryId, premises });
      steps.push({
        by: { rule: 'symbolic-equal', table: 'rv32.select' },
        consumes: [fn.id],
        produces: [machId('selected', f.name, 0)],
        premises,
        relation: 'retained',
      });
    } catch (e) {
      outcomes.push(failure(e, f, entryId));
      homes = new Map();
    }
    // every block: its label to the next block label
    const starts = new Map<string, number>();
    f.code.forEach((m, i) => m.op === 'label' && m.block && starts.set(m.block, i));
    for (const b of fn.blocks) {
      const at = starts.get(b.id);
      if (at === undefined) {
        outcomes.push({
          outcome: 'different',
          fn: f.name,
          block: b.id,
          at: 0,
          covers: [b.id],
          message: `block ${b.id} has no code`,
        });
        continue;
      }
      let end = at + 1;
      while (end < f.code.length && !(f.code[end].op === 'label' && f.code[end].block)) end++;
      try {
        outcomes.push(checkBlock(cx, b, at, end, homes, live.liveOut(b.id), steps));
      } catch (e) {
        outcomes.push(failure(e, f, b.id));
      }
    }
  }
  const all = outcomes.map(o => o.block);
  const decided = outcomes.filter(o => o.outcome !== 'inconclusive').map(o => ({ from: [o.block], to: [] }));
  return {
    blocks: outcomes,
    derivation: makeDerivation('rv32.select-symbolic', steps),
    coverage: checkCoverage({ sourceEntities: all, targetEntities: [], entries: decided }, 'source'),
  };
}

function failure(e: unknown, f: MachFn, block: string): BlockOutcome {
  if (e instanceof Different)
    return {
      outcome: 'different',
      fn: f.name,
      block,
      at: e.at,
      covers: f.code[e.at]?.covers ?? [],
      message: e.message,
    };
  if (e instanceof Inconclusive || e instanceof InconclusiveCompare)
    return { outcome: 'inconclusive', fn: f.name, block, reason: e.reason };
  throw e;
}

function checkBlock(
  cx: FnContext,
  b: BlockRec,
  at0: number,
  end: number,
  homes: ReadonlyMap<number, Sym>,
  liveOut: ReadonlySet<number>,
  steps: DerivationStep[],
): BlockOutcome {
  const f = cx.f;
  const src = runSource(cx, b);
  const regs = new Map<number, Sym>(homes);
  f.localReg.forEach((r, i) => regs.set(r, cx.terms.sym(`L${i}`)));
  const plain = new Normalizer();
  const mach = runMachine(
    cx,
    at0,
    end,
    { regs, mem: cx.mem('M0'), out: new Map(), ret: new Map(), cond: cx.one },
    { homes: new Set(homes.keys()), norm: plain },
  );
  let n = plain,
    r = compare(cx, src, mach, f.localReg, liveOut, plain, false, at0);
  if (r.mismatches.length) {
    // again with the range facts: the rules that hold under them, and the guards they exclude
    n = new Normalizer(src.facts);
    r = compare(cx, src, mach, f.localReg, liveOut, n, true, at0);
  }
  if (!r.mismatches.length) {
    const premises = [...r.premises].sort();
    steps.push({
      by: { rule: 'symbolic-equal', table: 'rv32.select' },
      consumes: [b.id],
      produces: [machId('selected', f.name, at0)],
      premises,
      relation: 'retained',
    });
    return { outcome: 'equal', fn: f.name, block: b.id, premises };
  }
  // a rejection needs a counterexample: a valuation of the entry state, within the facts, where the sides differ
  const live = r.mismatches.filter(x => !x.dead);
  const found = live.map(x => ({ x, w: witness(x.src, x.mach, src.facts) })).find(y => y.w);
  if (!found) {
    const first = r.mismatches[0];
    return {
      outcome: 'inconclusive',
      fn: f.name,
      block: b.id,
      reason: `${first.dead ? 'a dead local differs: ' : 'no counterexample for a difference in '}${first.what}: ${showSym(n.norm(first.src))} and ${showSym(n.norm(first.mach))}`,
    };
  }
  if (found.x.what.startsWith('the memory')) {
    // a store: the first in the two sequences whose address or value differs, or that one side lacks
    const k = src.stores.findIndex(
      (x, j) =>
        !mach.stores[j] ||
        n.norm(x.addr) !== n.norm(mach.stores[j].addr) ||
        n.norm(x.val) !== n.norm(mach.stores[j].val),
    );
    const j = k < 0 ? src.stores.length : k;
    const at =
      mach.stores[j]?.at ??
      f.code.findIndex((m, i) => i > at0 && m.covers.includes(src.stores[j]?.stmt ?? ''));
    if (at >= 0)
      return {
        outcome: 'different',
        fn: f.name,
        block: b.id,
        at,
        covers: f.code[at]?.covers ?? [],
        message: `store ${j} of the block differs or is missing (${found.w!.src} against ${found.w!.mach} in valuation ${found.w!.trial})`,
      };
  }
  // locate: the first instruction, in code order, that is the last of its value's tile and computes another value
  let blame = found.x.at,
    why = `${found.x.what} differs (source ${found.w!.src}, code ${found.w!.mach} in valuation ${found.w!.trial})`;
  const final = new Map<string, number>();
  for (const [i] of [...mach.terms].sort((p, q) => p[0] - q[0])) {
    const m = f.code[i];
    if (m.rd === undefined || m.rd < 64 || !m.covers[0]) continue;
    final.set(`${m.covers[1]}|${m.covers[0]}`, i);
  }
  for (const [key, i] of [...final].sort((p, q) => p[1] - q[1])) {
    const want = src.values.get(key);
    if (!want || n.norm(want) === n.norm(mach.terms.get(i)!)) continue;
    const w = witness(want, mach.terms.get(i)!, src.facts);
    if (!w) continue;
    if (i < blame || blame === found.x.at) {
      blame = i;
      why = `\`${showInsn(f.code[i], f.fregs)}\` computes ${showSym(n.norm(mach.terms.get(i)!))}, the source ${showSym(n.norm(want))} (${w.mach} and ${w.src} in valuation ${w.trial}); ${found.x.what} differs`;
    }
    break;
  }
  return {
    outcome: 'different',
    fn: f.name,
    block: b.id,
    at: blame,
    covers: f.code[blame]?.covers ?? [],
    message: why,
  };
}
