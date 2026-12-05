// IRWB-075-A: selection bugs for the symbolic selection check (src/typed/backend/select-check.ts), round 5's two
// (backend-steps-plants.mjs) and six more. Each plant is `{ id, about, fns() }`; `fns()` gives `{ hit, fns }`, a
// replacement `select` that makes the real selection and changes one item of the first function that has a place
// for it. `hit` records the function, the block and the index (in the changed code) of the instruction the check
// should blame: the changed one, or for a removal the instruction that needed what was removed.

const SP = 2;
const program = m => !m.caller && m.rs1 !== SP;
export function symbolicPlants(B) {
  const real = B.stepFunctions.select;
  /** Change (or, with `drop`, remove `drop` items at) the first item `pick` accepts; `blame` maps the changed code. */
  const plant = (id, about, pick, change, { drop = 0, blame = (_code, i) => i } = {}) => ({
    id,
    about,
    fns() {
      const hit = { fn: null, at: null };
      return {
        hit,
        fns: {
          select: ctx => {
            const sel = real(ctx);
            if (hit.fn && hit.fn !== ctx.f.name) return sel;
            const i = sel.code.findIndex((m, k) => pick(m, k, sel.code));
            if (i < 0) return sel;
            const code = drop
              ? sel.code.filter((_, k) => k < i || k >= i + drop)
              : sel.code.map((m, k) => (k === i ? change(m) : m));
            hit.fn = ctx.f.name;
            hit.at = blame(code, i, sel.code[i]);
            return { ...sel, code };
          },
        },
      };
    },
  });
  return [
    plant(
      'select-wrong-opcode',
      'a subtraction selected as an addition',
      m => m.op === 'sub' && m.rs1 !== 0,
      m => ({ ...m, op: 'add' }),
    ),
    plant(
      'select-wrong-branch',
      'a fused branch with its condition inverted',
      m => m.op === 'blt' || m.op === 'bge',
      m => ({
        ...m,
        op: m.op === 'blt' ? 'bge' : 'blt',
      }),
    ),
    plant(
      'addi-wrong-immediate',
      'an addi immediate off by one',
      m => m.op === 'addi' && !m.mv && m.rs1 !== 0 && m.rs1 !== SP && m.rd >= 64,
      m => ({
        ...m,
        imm: m.imm + 1,
      }),
    ),
    plant(
      'wrong-shift-amount',
      'a shift by a constant off by one',
      m => ['slli', 'srli', 'srai'].includes(m.op) && m.imm > 0 && m.imm < 30,
      m => ({
        ...m,
        imm: m.imm + 1,
      }),
    ),
    plant(
      'lw-offset',
      'a load four bytes off',
      m => m.op === 'lw' && program(m),
      m => ({ ...m, imm: m.imm + 4 }),
    ),
    plant(
      'slt-unsigned',
      'a signed comparison selected unsigned',
      m => m.op === 'slt',
      m => ({ ...m, op: 'sltu' }),
    ),
    // the zero test of a division (bne b, zero, L; ebreak; L:) removed where no range fact excuses it: blame the div
    plant(
      'dropped-division-test',
      'a division-by-zero test dropped without a range fact',
      m => m.op === 'bne' && m.why === 'division by zero',
      null,
      {
        drop: 3,
        blame: (code, i) => code.findIndex((m, k) => k >= i && (m.op === 'div' || m.op === 'rem')),
      },
    ),
    // a store removed: blame the first instruction of its statement still there (its address or value)
    plant(
      'dropped-store',
      'a store to program memory dropped',
      m => (m.op === 'sw' || m.op === 'sh') && program(m) && !m.why,
      null,
      {
        drop: 1,
        blame: (code, i, removed) => code.findIndex(m => m.covers.includes(removed.covers.at(-1))),
      },
    ),
  ];
}
