// IRWB-112-B probe 03: does each factory's version name every value its closures capture (guide 2.5, finding 12),
// and does the registry accept a second construction with equal parameters (3C-1's rule)?
//    node 03-version-names-captures.mjs      (run after npm run build)
// Three parts:
//   (1) per factory: two calls with equal parameters give the same version and an equal descriptor; each parameter,
//       varied one at a time, gives a different version.
//   (2) the registry: two equal-parameter constructions registered on one ContractRegistry, and what it keeps.
//   (3) what two `lowerImageChecked` calls with equal parameters on one manager actually register: id, version,
//       category, and whether the object was new to the registry.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const C = await imp('dist/framework/contracts/index.js');
const { canonical } = await imp('dist/framework/core/data.js');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const P = await imp('dist/typed/passes.js');
const E = await imp('dist/typed/evaluate.js');
const CS = await imp('dist/typed/cases-strong.js');
const R = await imp('dist/typed/backend/run.js');
const S = await imp('dist/typed/backend/steps.js');
const K = await imp('dist/typed/backend/compile.js');

const src = projectSource('chess-search', projectFiles('chess-search'));
const program = Program.fromProject(src);
const inputs = program.inputs;
const one = Object.keys(inputs)[0];
const variant = (name, base) => {
  switch (name) {
    case 'count':
    case 'extra':
      return { ...base, [name]: base[name] + 1 };
    case 'seed':
      return { ...base, seed: base.seed + 1 };
    case 'limit':
    case 'imageLimit':
    case 'divergence':
      return { ...base, [name]: base[name] + 1 };
    case 'inputs':
      return { ...base, inputs: { ...base.inputs, [one]: { ...(base.inputs[one] ?? {}), y: [1, 4] } } };
    case 'roots':
      return { ...base, roots: [one] };
    case 'coverage':
      return { ...base, coverage: !base.coverage };
    case 'layout':
      return { ...base, layout: base.layout === 'keys' ? 'offset' : 'keys' };
    default:
      throw new Error(name);
  }
};
const base = {
  meaningKept: { count: 40, seed: 7, inputs, limit: 2e4, roots: undefined },
  optimizationContract: { count: 40, seed: 7, inputs, limit: 2e4 },
  meaningKeptStrong: {
    count: 40, seed: 7, inputs, limit: 2e4, coverage: false, divergence: 10, layout: 'offset', roots: undefined,
  },
  strongOptimizationContract: { count: 40, seed: 7, inputs, limit: 2e4, coverage: false, divergence: 10 },
  imageAgrees: { count: 40, seed: 7, inputs, limit: 2e4, imageLimit: 2e5 },
  loweringContract: { count: 40, seed: 7, inputs, limit: 2e4, imageLimit: 2e5 },
  selectionContract: { count: 40, seed: 7, inputs, limit: 2e4, imageLimit: 2e5 },
};
const factory = {
  meaningKept: E.meaningKept,
  optimizationContract: P.optimizationContract,
  meaningKeptStrong: CS.meaningKeptStrong,
  strongOptimizationContract: CS.strongOptimizationContract,
  imageAgrees: R.imageAgrees,
  loweringContract: R.loweringContract,
  selectionContract: S.selectionContract,
};
console.log(`(1) versions and descriptors on chess-search's inputs (${Object.keys(inputs).length} input groups)\n`);
console.log('factory'.padEnd(28), 'equal params'.padEnd(22), 'descriptor'.padEnd(11), 'varies');
for (const [name, make] of Object.entries(factory)) {
  const p = base[name];
  const a = make(p), b = make(p);
  const equal = a.version === b.version;
  const same = canonical(C.describeDefinition(a)) === canonical(C.describeDefinition(b));
  const moved = Object.keys(p)
    .map(k => {
      const v = make(variant(k, p));
      return `${k}${v.version === a.version ? ':SAME!!' : ''}`;
    })
    .join(' ');
  console.log(
    name.padEnd(28),
    (equal ? 'same version' : 'DIFFERENT!!').padEnd(22),
    same ? 'equal' : 'DIFFERS!!',
    ` ${moved}`,
  );
}
// the two that take a check and a facts mode
for (const [label, make] of [
  ['imageLowering(own)', () => K.imageLowering({}, 'own')],
  ['imageLowering(needs)', () => K.imageLowering({}, 'needs')],
  ['loweringContract+count', () => R.loweringContract({ count: 3 })],
]) {
  const a = make(), b = make();
  console.log(
    label.padEnd(28),
    `version ${a.version} vs ${b.version}: ${a.version === b.version ? 'same' : 'DIFFERENT'};`,
    `descriptor ${canonical(C.describeDefinition(a)) === canonical(C.describeDefinition(b)) ? 'equal' : 'DIFFERS'}`,
  );
}

console.log('\n(2) the registry');
{
  const registry = new C.ContractRegistry();
  const a = R.imageAgrees({ inputs });
  const b = R.imageAgrees({ inputs });
  const kept = registry.register(a);
  let threw = '';
  let accepted;
  try {
    accepted = registry.register(b);
  } catch (e) {
    threw = e.message;
  }
  console.log(`  rv32.image-agrees@${a.version}: first register -> ${kept === a ? 'a' : '?'};`);
  console.log(
    threw
      ? `  second register threw: ${threw}`
      : `  second register -> ${accepted === a ? 'the first (kept)' : accepted === b ? 'the second' : '?'}`,
  );
  const c = R.imageAgrees({ inputs, seed: 8 });
  console.log(`  a different parameter set (@${c.version}) registers: ${registry.register(c) === c ? 'yes' : 'no'}`);
}
{
  // a cross transformation is never registered; two different facts modes share id@1 and one descriptor differs
  const registry = new C.ContractRegistry();
  const a = K.imageLowering({}, 'own'), b = K.imageLowering({}, 'needs');
  console.log(
    `  imageLowering: both are category ${a.category} with version ${a.version}; descriptors ` +
      `${canonical(C.describeDefinition(a)) === canonical(C.describeDefinition(b)) ? 'equal' : 'differ'}`,
  );
  for (const [label, d] of [['own', a], ['needs', b]]) {
    try {
      registry.register(d);
      console.log(`  register(${label}) -> accepted`);
    } catch (e) {
      console.log(`  register(${label}) -> threw: ${e.message}`);
    }
  }
}

console.log('\n(3) what two lowerImageChecked calls with equal parameters register on one manager');
{
  const B = await imp('dist/typed/backend/index.js');
  const m = new C.AnalysisManager();
  const seen = [];
  const register = m.registry.register.bind(m.registry);
  m.registry.register = d => {
    const before = m.registry.has({ id: d.id, version: d.version });
    const out = register(d);
    seen.push([d.category, `${d.id}@${d.version}`, before ? `kept the first` : 'new', out === d ? 'returned it' : 'returned another']);
    return out;
  };
  for (let i = 0; i < 2; i++) {
    seen.push(['---', `call ${i + 1}`, '', '']);
    await B.lowerImageChecked(program.artifact(), {}, { manager: m, check: {} });
  }
  for (const [cat, id, was, got] of seen)
    console.log(cat === '---' ? `  ${id}` : `  ${cat.padEnd(14)} ${id.padEnd(30)} ${was.padEnd(14)} ${got}`);
  const kinds = [...new Set(seen.filter(s => s[0] !== '---').map(s => s[0]))];
  console.log(`  categories registered: ${kinds.join(', ')}`);
  console.log(`  the cross transformation (category 'cross') appears: ${kinds.includes('cross')}`);
}
