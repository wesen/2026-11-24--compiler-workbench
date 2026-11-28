/**
 * IRWB-071-A: `rv32.encoding-faithful`, the encode step's exact check. For every function, the image's words,
 * read back by the disassembler (`decode`, written independently of the encoder `encodeOne`), must say what the
 * physical machine code says: the same operation, registers, immediate and rounding mode, with every branch, jump
 * and call target resolved to the address the code's labels and the image's entries give. A branch the relaxation
 * expanded must read as the inverted branch over the next instruction followed by `jal zero` to its target.
 *
 * Addresses come from the code, not from the image: a label is at the address of the first instruction after it,
 * each instruction takes 4 bytes, and an expanded branch 8. So a wrong word, a wrong offset or a wrong layout is
 * rejected; the check trusts only the disassembler and the image's own self-consistency (`validateImage`).
 */
import { INVERT, REGS, decode, type MInsn } from './encode.js';
import type { Rv32Image } from './image.js';

const ROUNDING = ['rne', 'rtz', 'rdn', 'rup', 'rmm'];
const hex = (n: number) => '0x' + n.toString(16);
const R = (r: number | undefined) => REGS[r ?? 0];

/** The disassembler's text for one machine instruction at `pc`, targets resolved by `at` (labels) and `entries`. */
export function expectedText(
  m: MInsn,
  pc: number,
  at: ReadonlyMap<string, number>,
  entries: Readonly<Record<string, number>>,
): string | undefined {
  const fmt = (op: string, ...args: (string | number)[]) => op + ' ' + args.join(', ');
  const rounded = (op: string, ...args: string[]) =>
    m.rm === undefined || m.rm === 7 ? fmt(op, ...args) : fmt(op, ...args, ROUNDING[m.rm]);
  const target = (t: string | undefined) => (t !== undefined && at.has(t) ? hex(at.get(t)!) : undefined);
  switch (m.op) {
    case 'ret':
      return 'ret';
    case 'ebreak':
      return 'ebreak';
    case 'j': {
      const t = target(m.target);
      return t && fmt('jal', 'zero', t);
    }
    case 'call':
      return m.callee !== undefined && m.callee in entries
        ? fmt('jal', 'ra', hex(entries[m.callee]))
        : undefined;
    case 'lui':
      return fmt('lui', R(m.rd), hex(m.imm! & 0xfffff));
    case 'lw':
    case 'lh':
    case 'lhu':
    case 'lb':
    case 'lbu':
    case 'flw':
      return fmt(m.op, R(m.rd), `${m.imm ?? 0}(${R(m.rs1)})`);
    case 'sw':
    case 'sh':
    case 'sb':
    case 'fsw':
      return fmt(m.op, R(m.rs2), `${m.imm ?? 0}(${R(m.rs1)})`);
    case 'fadd.s':
    case 'fsub.s':
    case 'fmul.s':
    case 'fdiv.s':
      return rounded(m.op, R(m.rd), R(m.rs1), R(m.rs2));
    case 'fsqrt.s':
      return rounded(m.op, R(m.rd), R(m.rs1));
    case 'fcvt.w.s':
    case 'fcvt.wu.s':
    case 'fcvt.s.w':
    case 'fcvt.s.wu':
      return rounded(m.op, R(m.rd), R(m.rs1));
    case 'fsgnj.s':
    case 'fsgnjn.s':
    case 'fsgnjx.s':
      return m.rs1 === m.rs2
        ? fmt({ 'fsgnj.s': 'fmv.s', 'fsgnjn.s': 'fneg.s', 'fsgnjx.s': 'fabs.s' }[m.op]!, R(m.rd), R(m.rs1))
        : fmt(m.op, R(m.rd), R(m.rs1), R(m.rs2));
    case 'fmv.x.w':
    case 'fmv.w.x':
    case 'fclass.s':
      return fmt(m.op, R(m.rd), R(m.rs1));
  }
  if (m.op in INVERT) {
    const t = target(m.target);
    return t && fmt(m.op, R(m.rs1), R(m.rs2), t);
  }
  if (m.rs2 !== undefined) return fmt(m.op, R(m.rd), R(m.rs1), R(m.rs2));
  if (m.imm !== undefined && m.rs1 !== undefined) return fmt(m.op, R(m.rd), R(m.rs1), m.imm);
  return undefined;
}

export interface EncodingFailure {
  readonly fn: string;
  /** The image instruction (`insn:f+0x..`) that does not read as its machine instruction, or the function. */
  readonly at: string;
  /** The physical machine instruction's index in the function's code. */
  readonly index?: number;
  readonly want?: string;
  readonly got?: string;
  readonly why: string;
}

/**
 * Check an image against the physical code of every function (in `fnOrder`). Returns the first failure, or null.
 * `code` is each function's physical code before relaxation.
 */
export function checkEncoding(
  fnOrder: readonly string[],
  code: Readonly<Record<string, readonly MInsn[]>>,
  image: Rv32Image,
): EncodingFailure | null {
  // the image's functions are laid out in the code's order, contiguously (validateImage checks the image itself)
  if (image.fnOrder.join() !== fnOrder.join())
    return { fn: fnOrder[0] ?? '', at: 'image', why: 'the image lays out other functions or another order' };
  // each function's instructions are contiguous from its entry (validateImage)
  for (const name of fnOrder) {
    const fn = image.fns[name];
    const insns = image.insns.slice(fn.entry / 4, fn.entry / 4 + fn.insns);
    // relaxation decides per branch whether it is expanded; read it off the image (an expanded branch is followed by
    // a jal zero) and check below that the reading is what the words say
    const list = code[name];
    let pc = fn.entry,
      k = 0;
    const at = new Map<string, number>(),
      pcs: number[] = [],
      expanded: boolean[] = [];
    for (const m of list) {
      if (m.op === 'label') {
        at.set(m.name!, pc);
        continue;
      }
      const here = insns[k];
      const next = insns[k + 1];
      const far =
        m.op in INVERT &&
        !!here &&
        !!next &&
        here.op === INVERT[m.op] &&
        next.op === 'j' &&
        decode(here.word, here.offset).text.endsWith(hex(here.offset + 8));
      pcs.push(pc);
      expanded.push(far);
      pc += far ? 8 : 4;
      k += far ? 2 : 1;
    }
    if (pc !== fn.entry + fn.bytes)
      return {
        fn: name,
        at: `fn:${name}`,
        why: `the code takes ${pc - fn.entry} bytes, the image ${fn.bytes}`,
      };
    k = 0;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (m.op === 'label') continue;
      const p = pcs[n],
        far = expanded[n];
      n++;
      const here = insns[k];
      if (!here || here.offset !== p)
        return {
          fn: name,
          at: here?.id ?? `fn:${name}`,
          index: i,
          why: `the instruction is at ${here?.offset}, the code puts it at ${p}`,
        };
      const got = decode(here.word, p).text;
      if (far) {
        const want = expectedText(
          { ...m, op: INVERT[m.op], target: '\0over' },
          p,
          new Map([['\0over', p + 8]]),
          {},
        );
        const jal = insns[k + 1];
        const wantJ = expectedText({ op: 'j', target: m.target, covers: [] }, p + 4, at, image.entries);
        const gotJ = decode(jal.word, p + 4).text;
        if (got !== want || gotJ !== wantJ)
          return {
            fn: name,
            at: here.id,
            index: i,
            want: `${want}; ${wantJ}`,
            got: `${got}; ${gotJ}`,
            why: 'an expanded branch does not read as its branch',
          };
        k += 2;
        continue;
      }
      const want = expectedText(m, p, at, image.entries);
      if (want === undefined)
        return {
          fn: name,
          at: here.id,
          index: i,
          got,
          why: `no reading for ${m.op} (an unknown target or operation)`,
        };
      if (got !== want)
        return {
          fn: name,
          at: here.id,
          index: i,
          want,
          got,
          why: 'the word does not read as its instruction',
        };
      k++;
    }
  }
  return null;
}
