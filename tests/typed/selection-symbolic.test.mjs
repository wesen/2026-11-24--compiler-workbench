import assert from 'node:assert/strict';
import test from 'node:test';
import { installVendor } from '../../tools/node-vendor.mjs';
import { plants } from './backend-steps-plants.mjs';
import { AnalysisManager } from '../../dist/framework/contracts/index.js';
import { IRStore } from '../../dist/framework/ir/index.js';
import { Program } from '../../dist/typed/program.js';
import * as B from '../../dist/typed/backend/index.js';

await installVendor();

const source = (name, body) => new Program(name, `function f(x: i32, y: i32): i32 { ${body} }`).artifact();
const selectionPlants = plants(B).filter(p => p.step === 'rv32.select');
const mutate = (pick, change) => {
  let hit;
  return {
    fns: {
      select(ctx) {
        const selection = B.stepFunctions.select(ctx);
        const i = selection.code.findIndex(pick);
        assert.ok(i >= 0);
        const code = [...selection.code];
        hit = `${ctx.f.name}: item ${i}`;
        code[i] = change(code[i]);
        return { ...selection, code };
      },
    },
    get hit() {
      return hit;
    },
  };
};

for (const [name, body, build] of [
  [
    'wrong-opcode',
    'return x - y;',
    () => {
      const { fns, hit } = selectionPlants[0].fns();
      return {
        fns,
        get hit() {
          return hit.at;
        },
      };
    },
  ],
  [
    'wrong-branch',
    'if (x < y) { return x; } return y;',
    () => {
      const { fns, hit } = selectionPlants[1].fns();
      return {
        fns,
        get hit() {
          return hit.at;
        },
      };
    },
  ],
  [
    'wrong-immediate',
    'return x + 9;',
    () =>
      mutate(
        m => m.op === 'addi' && m.imm === 9,
        m => ({ ...m, imm: 10 }),
      ),
  ],
  [
    'wrong-shift',
    'return x * 8;',
    () =>
      mutate(
        m => m.op === 'slli' && m.imm === 3,
        m => ({ ...m, imm: 4 }),
      ),
  ],
  [
    'missing-zero-guard',
    'return x / y;',
    () =>
      mutate(
        m => m.op === 'bne' && m.why === 'division by zero',
        m => ({ ...m, rs1: 0, op: 'beq' }),
      ),
  ],
]) {
  test(`symbolic selection locates ${name} before publication`, async t => {
    const art = source(name, body);
    for (const lower of [B.lowerImageStepped, B.lowerImageValidated]) {
      const plant = build();
      const store = new IRStore();
      await assert.rejects(
        lower(
          art,
          {},
          {
            manager: new AnalysisManager(),
            symbolicSelection: true,
            endToEnd: false,
            fns: plant.fns,
            store,
          },
        ),
        error => {
          assert.ok(error instanceof B.StepRejected, error.stack);
          assert.equal(error.check, 'rv32.symbolic-selection');
          assert.equal(error.step, 'rv32.select');
          const problem = error.traces[0].problem;
          const [fn, item] = plant.hit.split(': item ');
          assert.match(problem.message, new RegExp(`instruction ${item} `));
          assert.equal(problem.fn, fn);
          if (lower === B.lowerImageStepped) t.diagnostic(problem.message);
          return true;
        },
      );
      assert.equal(store.revisions(`img:${art.value.program}`).length, 0);
    }
  });
}

test('range premises are recorded and normalized shift amounts agree', async () => {
  const art = source('premises', 'if (y > 0) { return (x / y) << (y + 32); } return 0;');
  const lowered = await B.lowerImageStepped(
    art,
    {},
    { symbolicSelection: true, manager: new AnalysisManager() },
  );
  const evidence = lowered.steps[0].result.obligations.find(e => e.id === 'rv32.symbolic-selection').evidence;
  assert.equal(evidence.method, 'exact');
  assert.equal(evidence.exact, evidence.blocks.length);
  assert.ok(evidence.blocks.some(b => b.premises.some(p => p.excludes === 0 && p.interval[0] > 0)));
  assert.deepEqual(lowered.image.value, B.compileImage(art));
});

test('fallback samples unresolved functions and retains exact block evidence', async () => {
  const art = new Program(
    'fallback',
    `
    function quot(x: i32): i32 { return x / 7; }
    function add(x: i32): i32 { return x + 1; }
  `,
  ).artifact();
  const lowered = await B.lowerImageStepped(
    art,
    {},
    { symbolicSelection: true, manager: new AnalysisManager() },
  );
  const evidence = lowered.steps[0].result.obligations.find(e => e.id === 'rv32.symbolic-selection').evidence;
  assert.equal(evidence.method, 'sampled');
  assert.deepEqual(evidence.fallback, ['quot']);
  assert.equal(evidence.sampled.total, 40);
  assert.equal(evidence.exact, 1);
  assert.deepEqual(lowered.image.value, B.compileImage(art));
});

test('a change of 32 in a variable shift amount is accepted exactly', async () => {
  const art = source('shift-congruence', 'return x << (y + 32);');
  const { fns } = mutate(
    m => m.op === 'addi' && m.imm === 32,
    m => ({ ...m, imm: 0 }),
  );
  const lowered = await B.lowerImageStepped(
    art,
    {},
    {
      manager: new AnalysisManager(),
      symbolicSelection: true,
      fns,
    },
  );
  assert.equal(lowered.steps[0].result.obligations[0].evidence.method, 'exact');
});

test('power-of-two division records the premise for the unbiased shift', async () => {
  const art = source('nonnegative-division', 'if (x >= 0) { return x / 8; } return x / 8;');
  const lowered = await B.lowerImageStepped(
    art,
    {},
    {
      manager: new AnalysisManager(),
      symbolicSelection: true,
    },
  );
  const { blocks, method } = lowered.steps[0].result.obligations[0].evidence;
  assert.equal(method, 'exact');
  assert.ok(blocks.some(b => b.premises.some(p => p.nonnegative && p.interval[0] >= 0)));
  assert.deepEqual(lowered.image.value, B.compileImage(art));
});
