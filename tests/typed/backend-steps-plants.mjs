// IRWB-071-A: planted backend bugs, one per step, for tests/typed/backend-steps.test.mjs and the lane's probe 05.
// Each plant mutates one step's output (steps.ts `Plant`), chosen by the code's structure, never by the validator.
import { intervals } from '../../dist/typed/backend/regalloc.js';
import { decode, fromBase64, toBase64 } from '../../dist/typed/backend/index.js';

/** The image with instruction `index`'s word replaced, its record kept self-consistent (validateImage). */
const rewordAt = (image, index, word) => {
  const code = fromBase64(image.code),
    m = image.insns[index];
  new DataView(code.buffer, code.byteOffset, code.byteLength).setUint32(m.offset, word >>> 0, true);
  const text = decode(word >>> 0, m.offset).text;
  return {
    ...image,
    code: toBase64(code),
    insns: image.insns.map((x, i) => (i === index ? { ...x, word: word >>> 0, text } : x)),
  };
};

const INVERT = { beq: 'bne', bne: 'beq', blt: 'bge', bge: 'blt', bltu: 'bgeu', bgeu: 'bltu' };
const isVCopy = m => m.mv && m.rd >= 64 && m.rs1 >= 64 && m.rd !== m.rs1;

/** Rewrite one instruction of one function (the first `pick` matches) with `change`. */
const once = (fname, pick, change) => (fn, code) => {
  if (fname && fn !== fname) return code;
  const i = code.findIndex(pick);
  return i < 0 ? code : code.map((m, k) => (k === i ? change(m) : m));
};

export const PLANTS = [
  {
    bug: 'wrong selection: the loop branch inverted',
    project: 'gcd',
    options: {},
    step: 'typed.select',
    plant: {
      select: once(
        null,
        m => m.op in INVERT,
        m => ({ ...m, op: INVERT[m.op] }),
      ),
    },
  },
  {
    bug: 'wrong selection: add selected as sub',
    project: 'checksum',
    options: {},
    step: 'typed.select',
    plant: {
      select: once(
        null,
        m => m.op === 'add' && m.rs2 !== undefined,
        m => ({ ...m, op: 'sub' }),
      ),
    },
  },
  {
    // the coalescer kept this copy because its two sides interfere; merge them anyway
    bug: 'coalescing: an interfering copy merged',
    project: 'gcd',
    options: { coalesce: true },
    step: 'typed.coalesce',
    plant: {
      coalesce: (fn, code) => {
        const c = code.find(isVCopy);
        if (!c) return code;
        const ren = r => (r === c.rd ? c.rs1 : r);
        return code
          .filter(m => m !== c)
          .map(m => (m.op === 'label' ? m : { ...m, rd: ren(m.rd), rs1: ren(m.rs1), rs2: ren(m.rs2) }))
          .map(m => Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined)));
      },
    },
  },
  {
    bug: 'allocation: a spill reload dropped',
    project: 'pressure',
    options: { registers: 1 },
    step: 'typed.allocate',
    // the last reload of the function: a reload just before the use, not a value already in the scratch register
    plant: {
      allocated: (fn, code) => {
        const i = code.findLastIndex(m => m.spill === 'reload');
        return i < 0 ? code : code.filter((_, k) => k !== i);
      },
    },
  },
  {
    bug: 'allocation: two live values in one register',
    project: 'pressure',
    options: {},
    step: 'typed.allocate',
    // the first pair of overlapping intervals (the allocator's own) in different registers of one class: the later
    // one is given the earlier one's register
    plant: {
      allocate: (fn, alloc, code) => {
        const list = intervals(code).list.filter(x => alloc.assign.has(x.reg));
        const cls = r => (alloc.assign.get(r) >= 32 ? 'f' : 'x');
        for (const a of list)
          for (const b of list) {
            const ra = alloc.assign.get(a.reg);
            if (
              b.start > a.start &&
              b.start < a.end &&
              ra !== alloc.assign.get(b.reg) &&
              cls(a.reg) === cls(b.reg)
            )
              return {
                ...alloc,
                assign: new Map([...alloc.assign].map(([v, r]) => [v, v === b.reg ? ra : r])),
              };
          }
        return alloc;
      },
    },
  },
  {
    bug: 'allocation: a value live across a call in a caller-saved register',
    project: 'calls',
    options: {},
    step: 'typed.allocate',
    // the first x interval that spans a call (the allocator gave it a callee-saved register) is given a
    // caller-saved register no other value of the function uses, so only the call can destroy it
    plant: {
      allocate: (fn, alloc, code) => {
        const x = intervals(code).list.find(x => x.crossesCall && alloc.assign.get(x.reg) < 32);
        const used = new Set(alloc.assign.values());
        const r = [5, 6, 7, 28, 29].find(r => !used.has(r));
        return x && r
          ? { ...alloc, assign: new Map([...alloc.assign].map(([v, q]) => [v, v === x.reg ? r : q])) }
          : alloc;
      },
    },
  },
  {
    // an encoder that swaps the rs1 and rs2 fields of a conditional branch (a wrong comparison direction)
    bug: 'encoding: the register fields of a branch swapped',
    project: 'sort',
    options: {},
    step: 'typed.encode',
    plant: {
      encoded: image => {
        const i = image.insns.findIndex(m => ['blt', 'bge', 'bltu', 'bgeu'].includes(m.op));
        if (i < 0) return image;
        const w = image.insns[i].word,
          rs1 = (w >>> 15) & 31,
          rs2 = (w >>> 20) & 31;
        return rewordAt(image, i, (w & ~(0x3ff << 15)) | (rs2 << 15) | (rs1 << 20));
      },
    },
  },
];
