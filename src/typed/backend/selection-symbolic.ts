import { livenessAnalysis, liveView, rangesAnalysis, rangeView, type RangeView } from '../analyses.js';
import { argumentLocations, resultLocations, type Location } from '../ilp32f.js';
import { storeOf } from '../ir.js';
import type { BlockRec, StmtRec, Store, TypedBlocks, ValueRec, WorkFn } from '../model.js';
import { type BackendFacts } from './compile.js';
import { operandClasses, physClass, RNE, RTZ, type MInsn } from './encode.js';
import { machId, type MachFn, type Rv32Mach } from './mach.js';
import { binary, Terms, type Term } from './selection-terms.js';

class Unmodeled extends Error {}
function unresolved(reason: string): never {
  throw new Unmodeled(reason);
}

const MIN = -2147483648;
const MAX = 2147483647;
const registers = (locations: readonly Location[]): number[] =>
  locations.map(l => (l.cls === 'stack' ? unresolved('stack ABI') : l.reg + (l.cls === 'f' ? 32 : 0)));
const argsOf = (f: WorkFn) => registers(argumentLocations(f.params));
const resultsOf = (f: WorkFn) => registers(resultLocations(f.results ?? [f.result]));

type Premise = {
  readonly analysis: string;
  readonly statement: string;
  readonly value: string;
  readonly interval: readonly [number, number];
} & ({ readonly excludes: number } | { readonly nonnegative: true });

interface Refinement {
  readonly term: Term;
  readonly premise: Premise;
}

interface BlockResult {
  readonly fn: string;
  readonly block: string;
  readonly status: 'exact' | 'inconclusive' | 'different';
  readonly reason?: string;
  readonly premises: readonly Premise[];
  readonly instruction?: number;
  readonly witness?: readonly number[];
}

export interface SelectionEvidence {
  readonly blocks: readonly BlockResult[];
  readonly exact: number;
  readonly fallback: readonly string[];
  readonly problems: readonly {
    fn: string;
    message: string;
    output: string;
    covers: readonly string[];
  }[];
}

interface Effect {
  readonly term: Term;
  readonly at: number;
}

class State {
  readonly effects: Effect[] = [];
  memory: Term;
  leaves: Term[] = [];
  constructor(readonly terms: Terms) {
    this.memory = terms.node('memory');
  }

  load(address: Term, width: number, at: number): Term {
    const term = this.terms.node('load', [this.memory, address], width);
    this.effects.push({ term, at });
    return term;
  }

  store(address: Term, value: Term, width: number, at: number): void {
    if (width === 2) value = this.terms.make('and', value, this.terms.word(65535));
    this.memory = this.terms.node('store', [this.memory, address, value], width);
    this.effects.push({ term: this.memory, at });
  }

  call(name: string, args: Term[], results: number, at: number): void {
    const call = this.terms.node('call', [this.memory, ...args], name);
    this.effects.push({ term: call, at });
    this.memory = this.terms.node('call-memory', [call]);
    this.leaves = Array.from({ length: results }, (_, i) => this.terms.node('call-result', [call], i));
  }

  guard(fail: Term, at: number): Effect | undefined {
    if (fail === this.terms.word(0)) return;
    const effect = { term: this.terms.node('guard', [fail]), at };
    this.effects.push(effect);
    return effect;
  }
}

const BRANCH: Readonly<Record<string, string>> = {
  beq: 'eq',
  bne: 'ne',
  blt: 'lt',
  bge: 'ge',
  bltu: 'ltu',
  bgeu: 'geu',
};
const WORD_OP: Readonly<Record<string, string>> = {
  addi: 'add',
  andi: 'and',
  ori: 'or',
  xori: 'xor',
  slti: 'lt',
  sltiu: 'ltu',
  slt: 'lt',
  sltu: 'ltu',
  slli: 'shl',
  sll: 'shl',
  srai: 'shr',
  sra: 'shr',
  srli: 'shru',
  srl: 'shru',
};
const FLOAT_OP: Readonly<Record<string, readonly [string, number?]>> = {
  'fadd.s': ['fadd', RNE],
  'fsub.s': ['fsub', RNE],
  'fmul.s': ['fmul', RNE],
  'fdiv.s': ['fdiv', RNE],
  'fsqrt.s': ['fsqrt', RNE],
  'fmin.s': ['fmin'],
  'fmax.s': ['fmax'],
  'feq.s': ['feq'],
  'flt.s': ['flt'],
  'fle.s': ['fle'],
  'fsgnj.s': ['fcopysign'],
  'fcvt.w.s': ['f2i', RTZ],
  'fcvt.wu.s': ['f2u', RTZ],
  'fcvt.s.w': ['i2f', RNE],
  'fcvt.s.wu': ['u2f', RNE],
};
const IMMEDIATE = new Set(['addi', 'andi', 'ori', 'xori', 'slti', 'sltiu', 'slli', 'srai', 'srli']);
const FLOAT_UNARY = new Set(['fsqrt', 'f2i', 'f2u', 'i2f', 'u2f']);

function choose(t: Terms, condition: Term, yes: Term, no: Term): Term {
  if (condition.op === 'not') return choose(t, condition.args[0], no, yes);
  if (yes === no) return yes;
  if (condition.op === 'word') return condition.data ? yes : no;
  return t.node('choose', [condition, yes, no]);
}

function address(t: Terms, base: Term, offset: number): Term {
  // Below this bound, signed underflow cannot wrap into guest memory under the experiment's memory domain.
  if (offset < -2048 || offset > MAX) unresolved('memory displacement outside supported domain');
  return t.make('add', base, t.word(offset));
}

function evalSource(
  st: Store,
  b: BlockRec,
  state: State,
  locals: Map<number, Term>,
  divmagic: boolean,
  ranges?: RangeView,
) {
  const t = state.terms;
  const valueTerms = new Map<string, Term>();
  const optional = new Map<Effect, Refinement>();
  const arithmetic: Refinement[] = [];
  const target = (name: string) => t.node('target', [], name);
  let exit = target(b.succ[0] ?? '<fell off>');
  let returned: Term[] = [];
  let sid = '';
  const excluded = (id: string, term: Term, n: number) => {
    if (term.op === 'word' || !ranges) return;
    const interval = ranges.of(sid, id);
    if (interval[0] <= n && n <= interval[1]) return;
    const premise = { analysis: rangesAnalysis.id, statement: sid, value: id, interval, excludes: n };
    return { term, premise };
  };
  // Truncation toward zero equals floor after adding 2^k - 1 to negative inputs.
  // A nonnegative dividend permits a bare arithmetic shift relative to its source interval.
  function powerOfTwo(dividend: string, a: Term, divisor: number): Term | undefined {
    const shift = Math.log2(Math.abs(divisor));
    if (!Number.isInteger(shift) || shift <= 0) return;
    const interval = a.op === 'word' ? undefined : ranges?.of(sid, dividend);
    let adjusted = a;
    if (interval && interval[0] >= 0) {
      arithmetic.push({
        term: a,
        premise: {
          analysis: rangesAnalysis.id,
          statement: sid,
          value: dividend,
          interval,
          nonnegative: true,
        },
      });
    } else if (a.op !== 'word' || Number(a.data) < 0) {
      const bias = t.make('shru', t.make('shr', a, t.word(31)), t.word(32 - shift));
      adjusted = t.make('add', a, bias);
    }
    const quotient = t.make('shr', adjusted, t.word(shift));
    return divisor < 0 ? t.make('sub', t.word(0), quotient) : quotient;
  }
  function value(id: string): Term {
    const v = st.get(id) as ValueRec;
    if (v.op === 'const') return t.word(Number(v.imm));
    if (v.op === 'get') return locals.get(Number(v.imm)) ?? unresolved('source get outside live inputs');
    const args = v.args.map(value);
    const [a, b] = args;
    let result: Term;
    switch (v.op) {
      case 'load':
      case 'load16u':
        result = state.load(address(t, a, Number(v.imm ?? 0)), v.op === 'load' ? 4 : 2, -1);
        break;
      case 'caddr':
        state.guard(t.make('geu', b, state.load(a, 4, -1)), -1);
        result = t.make('add', a, t.make('shl', b, t.word(1)));
        break;
      case 'aaddr':
        return unresolved('frame array');
      case 'call': {
        const name = String(v.imm);
        const callee = st.fn(name);
        argsOf(callee);
        state.call(name, args, resultsOf(callee).length, -1);
        result = callee.results ? t.word(0) : state.leaves[0];
        break;
      }
      case 'result':
        result = state.leaves[Number(v.imm)] ?? unresolved('result outside call block');
        break;
      case 'div':
      case 'rem': {
        const zero = state.guard(t.make('eq', b, t.word(0)), -1);
        const nonzero = zero && excluded(v.args[1], b, 0);
        if (zero && nonzero) optional.set(zero, nonzero);
        if (v.op === 'div') {
          const overflow = state.guard(
            t.make('both', t.make('eq', b, t.word(-1)), t.make('eq', a, t.word(MIN))),
            -1,
          );
          const safe = overflow && (excluded(v.args[1], b, -1) ?? excluded(v.args[0], a, MIN));
          if (overflow && safe) optional.set(overflow, safe);
        }
        const divisor = st.get(v.args[1]) as ValueRec;
        result =
          (v.op === 'div' && divmagic && divisor.op === 'const'
            ? powerOfTwo(v.args[0], a, Number(divisor.imm))
            : undefined) ?? t.make(v.op, a, b);
        break;
      }
      case 'ffloor':
      case 'fceil':
      case 'ftrunc':
        return unresolved('float rounding control flow');
      case 'bits2f':
      case 'f2bits':
        result = a;
        break;
      default:
        result = t.make(v.op, ...args);
    }
    valueTerms.set(JSON.stringify([sid, id]), result);
    return result;
  }
  for (sid of b.stmts) {
    const s = st.get(sid) as StmtRec;
    switch (s.op) {
      case 'eval':
        value(s.value!);
        break;
      case 'set':
        locals.set(s.local!, value(s.value!));
        break;
      case 'store': {
        const base = value(s.addr!);
        state.store(address(t, base, s.offset ?? 0), value(s.value!), s.width === 16 ? 2 : 4, -1);
        break;
      }
      case 'zero':
        return unresolved('frame zeroing');
      case 'br':
        exit = target(s.to!);
        return { exit, returned, optional, arithmetic, valueTerms };
      case 'br_if':
        exit = choose(t, t.bool(value(s.cond!)), target(s.then!), target(s.else!));
        return { exit, returned, optional, arithmetic, valueTerms };
      case 'return': {
        const rv = st.get(s.value!) as ValueRec;
        returned = rv.op === 'tuple' ? rv.args.map(value) : [value(s.value!)];
        exit = target('<return>');
        return { exit, returned, optional, arithmetic, valueTerms };
      }
      case 'trap':
        exit = target('<trap>');
        return { exit, returned, optional, arithmetic, valueTerms };
    }
  }
  return { exit, returned, optional, arithmetic, valueTerms };
}

interface Binding {
  readonly term: Term;
  readonly at: number;
}

class Machine {
  readonly writes: Binding[] = [];
  readonly guardSites: number[] = [];
  readonly regs = new Map<number, Binding>();
  private readonly floats: ReadonlySet<number>;
  constructor(
    readonly state: State,
    readonly st: Store,
    readonly fn: MachFn,
  ) {
    this.floats = new Set(fn.fregs);
  }

  registerClasses(m: MInsn): void {
    const fields = [m.rd, m.rs1, m.rs2];
    if (
      operandClasses(m.op).some((cls, i) => {
        const r = fields[i];
        return cls && r !== undefined && (r < 64 ? physClass(r) : this.floats.has(r) ? 'f' : 'x') !== cls;
      })
    )
      unresolved('machine register class');
  }

  read(r: number | undefined): Term {
    if (r === 0) return this.state.terms.word(0);
    return this.regs.get(r!)?.term ?? unresolved('read outside modeled register inputs');
  }

  write(r: number | undefined, term: Term, at: number): void {
    if (r === undefined) unresolved('missing destination register');
    if (r === 0) return;
    if (r! < 64 && !((r! >= 10 && r! <= 17) || (r! >= 42 && r! <= 49)))
      unresolved('write outside virtual registers and ABI value registers');
    const binding = { term, at };
    this.writes.push(binding);
    this.regs.set(r!, binding);
  }

  checkImmediate(m: MInsn): void {
    if (m.caller) unresolved('stack ABI');
    if (m.imm === undefined) return;
    const [lo, hi] =
      m.op === 'lui' ? [0, 0xfffff] : ['slli', 'srai', 'srli'].includes(m.op) ? [0, 31] : [-2048, 2047];
    if (m.imm < lo || m.imm > hi || !Number.isInteger(m.imm)) unresolved('non-encodable immediate');
  }

  step(m: MInsn, at: number, pure: boolean): void {
    const t = this.state.terms;
    const a = () => this.read(m.rs1);
    const b = () => this.read(m.rs2);
    const write = (term: Term) => this.write(m.rd, term, at);
    this.checkImmediate(m);
    this.registerClasses(m);
    if (m.op === 'lui') return write(t.word((m.imm ?? unresolved('missing upper immediate')) << 12));
    if (m.op in WORD_OP || binary.has(m.op) || m.op === 'mulh') {
      if (pure && (m.op === 'div' || m.op === 'rem')) unresolved('division in setup or guard');
      return write(
        t.make(
          WORD_OP[m.op] ?? m.op,
          a(),
          IMMEDIATE.has(m.op) ? t.word(m.imm ?? unresolved('missing immediate')) : b(),
        ),
      );
    }
    if (m.op === 'fmv.w.x' || m.op === 'fmv.x.w') return write(a());
    if (m.op in FLOAT_OP) {
      const [op, rm] = FLOAT_OP[m.op];
      if (m.rm !== rm) unresolved('float rounding mode');
      if (m.op === 'fsgnj.s' && m.rs1 === m.rs2) return write(a());
      return write(FLOAT_UNARY.has(op) ? t.make(op, a()) : t.make(op, a(), b()));
    }
    if (m.op === 'fsgnjn.s' && m.rs1 === m.rs2) return write(t.make('fneg', a()));
    if (m.op === 'fsgnjx.s' && m.rs1 === m.rs2) return write(t.make('fabs', a()));
    if (pure) unresolved('effect in setup or guard');
    if (['lw', 'flw', 'lhu'].includes(m.op))
      return write(this.state.load(address(t, a(), m.imm ?? 0), m.op === 'lhu' ? 2 : 4, at));
    if (['sw', 'fsw', 'sh'].includes(m.op))
      return this.state.store(address(t, a(), m.imm ?? 0), b(), m.op === 'sh' ? 2 : 4, at);
    if (m.op === 'call') {
      const callee = this.st.fns.get(m.callee!);
      if (!callee) return unresolved('unknown callee');
      const argRegs = argsOf(callee);
      const args = argRegs.map(r => this.read(r));
      const results = resultsOf(callee);
      if (
        m.argc !== args.length ||
        argRegs.some(r => !m.uses?.includes(r)) ||
        results.some(r => !m.defs?.includes(r))
      )
        unresolved('call convention');
      for (const r of m.uses ?? []) this.read(r);
      this.state.call(m.callee!, args, results.length, at);
      for (const r of this.regs.keys()) if (r < 64) this.regs.delete(r);
      results.forEach((r, i) => this.write(r, this.state.leaves[i], at));
      return;
    }
    unresolved('machine opcode ' + m.op);
  }
}

function evalMachine(
  machine: Machine,
  start: number,
  end: number,
  labels: ReadonlyMap<string, number>,
  fallthrough: string,
  returns: readonly number[],
) {
  const { state, fn } = machine;
  const t = state.terms;
  const target = (name: string) => t.node('target', [], name);
  const branch = (m: MInsn) => {
    machine.registerClasses(m);
    return t.make(BRANCH[m.op], machine.read(m.rs1), machine.read(m.rs2));
  };
  const external = (name: string): Term => {
    const at = labels.get(name);
    if (at === undefined || fn.code[at].block !== name) unresolved('exit outside block labels');
    return target(name);
  };
  for (let at = start; at < end; at++) {
    const m = fn.code[at];
    if (m.op in BRANCH) {
      const condition = branch(m);
      const label = labels.get(m.target!);
      if (label === undefined) return unresolved('missing branch label');
      if (label >= start && label < end && !fn.code[label].block) {
        if (label <= at || fn.code[label - 1].op !== 'ebreak') return unresolved('internal branch');
        // All taken edges skip the trap. Only pure writes are allowed on the path to it.
        let fail = t.make('not', condition);
        const clobbered: number[] = [];
        for (let i = at + 1; i < label - 1; i++) {
          const inner = fn.code[i];
          if (inner.op in BRANCH && inner.target === m.target)
            fail = t.make('both', fail, t.make('not', branch(inner)));
          else {
            machine.step(inner, i, true);
            if (inner.rd !== undefined) clobbered.push(inner.rd);
          }
        }
        for (const r of clobbered) machine.regs.delete(r);
        machine.guardSites.push(at);
        state.guard(fail, at);
        at = label;
        continue;
      }
      const tail = fn.code.slice(at + 1, end);
      if (tail.length > 1 || (tail.length === 1 && tail[0].op !== 'j'))
        return unresolved('instructions after exit branch');
      return {
        exit: choose(
          t,
          condition,
          external(m.target!),
          tail.length ? external(tail[0].target!) : target(fallthrough),
        ),
        returned: [],
        at,
      };
    }
    if (m.op === 'j') return { exit: external(m.target!), returned: [], at };
    if (m.op === 'ebreak') return { exit: target('<trap>'), returned: [], at };
    if (m.op === 'jexit') {
      if (returns.some(r => !m.uses?.includes(r))) return unresolved('return convention');
      for (const r of m.uses ?? []) machine.read(r);
      return { exit: target('<return>'), returned: returns.map(r => machine.read(r)), at };
    }
    machine.step(m, at, false);
  }
  return { exit: target(fallthrough), returned: [], at: end - 1 };
}

function witness(
  terms: Terms,
  source: State,
  target: State,
  left: readonly Term[],
  right: readonly Term[],
  refinements: readonly Refinement[],
  locals: number,
): number[] | undefined {
  function outcome(state: State, boundary: readonly Term[], inputs: number[]): string | undefined {
    for (const { term } of state.effects) {
      if (term.op !== 'guard') return undefined;
      const fail = terms.evaluate(term.args[0], inputs);
      if (fail === undefined) return undefined;
      if (fail) return 'trap';
    }
    const values = boundary.map(term => terms.evaluate(term, inputs));
    if (values.some(v => v === undefined)) return undefined;
    return values[0] === '<trap>' ? 'trap' : JSON.stringify(values);
  }
  // Identity, unit, sign and overflow inputs, plus different values for distinct locals.
  const values = [0, 1, -1, 2, MIN, MAX];
  const candidates = values.map(n => Array<number>(locals).fill(n));
  for (let i = 0; i < locals; i++)
    for (const n of values.slice(1))
      candidates.push(Array.from({ length: locals }, (_, j) => (i === j ? n : 0)));
  for (const inputs of candidates) {
    if (
      refinements.some(({ term, premise }) => {
        const value = terms.evaluate(term, inputs);
        return typeof value !== 'number' || value < premise.interval[0] || value > premise.interval[1];
      })
    )
      continue;
    const a = outcome(source, left, inputs);
    const b = outcome(target, right, inputs);
    if (a !== undefined && b !== undefined && a !== b) return inputs;
  }
}

function checkBlock(
  st: Store,
  f: WorkFn,
  m: MachFn,
  block: BlockRec,
  layout: { start: number; end: number; next: string },
  labels: ReadonlyMap<string, number>,
  setup: readonly (readonly [number, number])[],
  liveIn: ReadonlySet<number>,
  liveOut: ReadonlySet<number>,
  returns: readonly number[],
  divmagic: boolean,
  ranges?: RangeView,
): BlockResult {
  const base = { fn: f.name, block: block.id };
  const terms = new Terms();
  const source = new State(terms);
  const target = new Machine(new State(terms), st, m);
  const locals = new Map<number, Term>();
  for (const [reg, word] of setup) target.write(reg, terms.word(word), -1);
  for (const l of liveIn) {
    const input = terms.node('local', [], l);
    locals.set(l, input);
    target.write(m.localReg[l], input, -1);
  }
  let premises: readonly Premise[] = [];
  try {
    const a = evalSource(st, block, source, locals, divmagic, ranges);
    const b = evalMachine(target, layout.start, layout.end, labels, layout.next, returns);
    const refinements = [...a.arithmetic];
    // Prefer an identical target guard. Only an omitted source guard consumes a range fact, at its own effect site.
    let j = 0;
    for (let i = 0; i < source.effects.length; i++) {
      const effect = source.effects[i];
      if (effect.term === target.state.effects[j]?.term) {
        j++;
        continue;
      }
      const fact = a.optional.get(effect);
      if (!fact) break;
      refinements.push(fact);
      source.effects.splice(i--, 1);
    }
    premises = refinements.map(fact => fact.premise);
    const terminal = (term: Term) =>
      term.op === 'target' && ['<return>', '<trap>'].includes(String(term.data));
    const left = [a.exit, ...a.returned];
    const right = [b.exit, ...b.returned];
    const origins = [b.at, ...returns.slice(0, b.returned.length).map(r => target.regs.get(r)?.at ?? b.at)];
    if (!terminal(a.exit))
      for (const l of liveOut) left.push(locals.get(l) ?? unresolved('source live-out without value'));
    if (!terminal(b.exit))
      for (const l of liveOut) {
        right.push(target.read(m.localReg[l]));
        origins.push(target.regs.get(m.localReg[l])?.at ?? b.at);
      }
    const sameEffects =
      source.effects.length === target.state.effects.length &&
      source.effects.every((effect, i) => effect.term === target.state.effects[i].term);
    const mismatch = left.findIndex((term, i) => term !== right[i]);
    if (sameEffects && mismatch < 0 && left.length === right.length)
      return { ...base, status: 'exact', premises };
    const inputs = witness(terms, source, target.state, left, right, refinements, f.locals.length);
    if (inputs) {
      const lastWrite = new Map<string, Binding>();
      for (const write of target.writes)
        if (write.at >= layout.start) {
          const covers = m.code[write.at].covers;
          if (covers.length >= 2) {
            const key = JSON.stringify([covers.at(-1), covers[0]]);
            // A final ABI copy or local copy preserves the completed term and its producer.
            if (lastWrite.get(key)?.term !== write.term) lastWrite.set(key, write);
          }
        }
      const differs = (x: Term, y: Term) => {
        const a = terms.evaluate(x, inputs);
        const b = terms.evaluate(y, inputs);
        return a !== undefined && b !== undefined && a !== b;
      };
      const candidates: number[] = [];
      for (const [key, write] of lastWrite) {
        const expected = a.valueTerms.get(key);
        if (expected && differs(expected, write.term)) candidates.push(write.at);
      }
      for (let i = 0; i < Math.min(left.length, right.length); i++)
        if (differs(left[i], right[i])) candidates.push(origins[i]);
      if (!sameEffects) {
        let i = 0;
        while (i < source.effects.length && source.effects[i].term === target.state.effects[i]?.term) i++;
        const previous = target.state.effects[i - 1]?.at ?? layout.start - 1;
        const next = target.state.effects[i]?.at ?? b.at;
        const guard =
          source.effects[i]?.term.op === 'guard'
            ? target.guardSites.find(at => at > previous && at <= next)
            : undefined;
        candidates.push(
          guard ??
            target.state.effects[i]?.at ??
            target.writes.find(w => w.at > previous && ['div', 'rem'].includes(m.code[w.at].op))?.at ??
            b.at,
        );
      }
      const instruction = Math.min(
        ...candidates.filter(i => i >= layout.start),
        Math.max(layout.start - 1, b.at),
      );
      return {
        ...base,
        status: 'different',
        reason: 'block observation differs',
        premises,
        instruction,
        witness: inputs,
      };
    }
    const division = m.code.slice(layout.start, layout.end).some(i => i.op === 'mulh' || i.op === 'srai');
    return {
      ...base,
      status: 'inconclusive',
      premises,
      reason: division
        ? 'unmatched terms (shift or constant division)'
        : sameEffects
          ? 'unmatched boundary terms'
          : 'unmatched ordered effects',
    };
  } catch (error) {
    if (!(error instanceof Unmodeled)) throw error;
    return { ...base, status: 'inconclusive', reason: error.message, premises };
  }
}

/** Validate the register-only, fixed-width block model. Unsupported constructs retain sampled evidence. */
export function validateSelection(
  blocks: TypedBlocks,
  mach: Rv32Mach,
  facts: BackendFacts,
): SelectionEvidence {
  const st = storeOf(blocks);
  const output: BlockResult[] = [];
  const problems: SelectionEvidence['problems'][number][] = [];
  const machines = new Map(mach.fns.map(m => [m.name, m]));
  for (const f of st.fns.values()) {
    const m = machines.get(f.name);
    try {
      if (!m || mach.stage !== 'selected' || !facts.liveness)
        unresolved('missing selected function or liveness');
      if (m!.arrays || f.arrayBytes) unresolved('frame arrays');
      if (m!.outgoing) unresolved('stack ABI');
      const terms = new Terms();
      const setup = new Machine(new State(terms), st, m!);
      const returns = resultsOf(f);
      const inRegs = argsOf(f);
      const live = liveView(facts.liveness!, st, f.name);
      const ranges = facts.ranges && mach.options.useRanges ? rangeView(facts.ranges, st, f.name) : undefined;
      const labels = new Map<string, number>();
      const order: number[] = [];
      m!.code.forEach((insn, i) => {
        if (insn.op !== 'label') return;
        if (!insn.name || labels.has(insn.name)) unresolved('duplicate or missing label');
        labels.set(insn.name, i);
        if (insn.block) order.push(i);
      });
      if (
        order.length !== f.blocks.length ||
        m!.code[order[0]]?.block !== f.blocks[0].id ||
        m!.code[0]?.op !== 'label' ||
        m!.code[0].name !== 'entry'
      )
        unresolved('block label layout');
      if (
        m!.localReg.length !== f.locals.length ||
        new Set(m!.localReg).size !== f.locals.length ||
        m!.localReg.some(r => r < 64 || r >= 64 + m!.vregs)
      )
        unresolved('local register mapping');
      const entry = live.liveIn(f.blocks[0].id);
      const params = inRegs.map((r, i) => {
        const term = terms.node('parameter', [], i);
        setup.write(r, term, -1);
        return term;
      });
      for (let i = 1; i < order[0]; i++) setup.step(m!.code[i], i, true);
      for (const l of entry)
        if (setup.read(m!.localReg[l]) !== (params[l] ?? terms.word(0))) unresolved('entry setup differs');
      const overwritten = new Set(m!.code.slice(order[0]).map(i => i.rd));
      const localRegisters = new Set(m!.localReg);
      const constants: [number, number][] = [];
      for (const [r, { term }] of setup.regs)
        if (r >= 64 && !localRegisters.has(r) && !overwritten.has(r) && term.op === 'word')
          constants.push([r, Number(term.data)]);
      const layout = new Map(
        order.map((at, i) => {
          const name = m!.code[at].block!;
          if (m!.code[at].name !== name) unresolved('block label name');
          const end = order[i + 1] ?? m!.code.length;
          return [name, { start: at + 1, end, next: m!.code[end]?.block ?? '<fell off>' }] as const;
        }),
      );
      if (f.blocks.some(b => !layout.has(b.id))) unresolved('missing block layout');
      for (const b of f.blocks) {
        const checked = checkBlock(
          st,
          f,
          m!,
          st.get(b.id) as BlockRec,
          layout.get(b.id)!,
          labels,
          constants,
          live.liveIn(b.id),
          live.liveOut(b.id),
          returns,
          mach.options.divmagic,
          ranges,
        );
        output.push(checked);
        if (checked.status === 'different') {
          const index = checked.instruction!;
          const insn = m!.code[index];
          problems.push({
            fn: f.name,
            message: `${b.id}, instruction ${index} (${insn.op}): ${checked.reason}`,
            output: machId('selected', f.name, index),
            covers: insn.covers,
          });
        }
      }
    } catch (error) {
      if (!(error instanceof Unmodeled)) throw error;
      for (const b of f.blocks)
        output.push({ fn: f.name, block: b.id, status: 'inconclusive', reason: error.message, premises: [] });
    }
  }
  return {
    blocks: output,
    exact: output.filter(b => b.status === 'exact').length,
    fallback: [...new Set(output.filter(b => b.status === 'inconclusive').map(b => b.fn))],
    problems,
  };
}
