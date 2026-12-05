#!/usr/bin/env node
// IRWB-089-A probe 01: line and export counts, before and after the lane.
//   node scripts/01-counts.mjs            (from the repository root)
// Prints: the lines of src/framework + src/typed + src/tensor (the guide's count, section 3.2); the exported names of
// src/framework (the diagnostic of tests/framework/c0-laws.test.mjs, same regular expressions); and, for each file
// this lane owns, its lines and exported names.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const walk = (d, out = []) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.ts')) out.push(p);
  }
  return out;
};
const lines = f => readFileSync(f, 'utf8').split('\n').length - 1;
const exported = f => {
  const s = readFileSync(f, 'utf8');
  const names = new Set();
  for (const m of s.matchAll(
    /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:const|let|function\*?|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm,
  ))
    names.add(m[1]);
  for (const m of s.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm))
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()?.replace(/^type\s+/, '');
      if (name) names.add(name);
    }
  return names;
};
const sum = (fs, g) => fs.reduce((n, f) => n + g(f), 0);
const three = ['src/framework', 'src/typed', 'src/tensor'].flatMap(d => walk(d));
console.log(`lines src/framework + src/typed + src/tensor: ${sum(three, lines)}`);
console.log(`exported names in src/framework: ${sum(walk('src/framework'), f => exported(f).size)}`);
const owned = [
  'src/typed/rules/verify.ts',
  'src/typed/rules/decide.ts',
  'src/typed/program.ts',
  'src/typed/mutate.ts',
  'src/typed/backend/steps.ts',
  'src/typed/backend/chain.ts',
  'src/typed/rules/listing.ts',
  'src/typed/rules/evidence.ts',
  'src/typed/rules/evidence-algebra.ts',
  'src/typed/rules/evidence-identities.ts',
];
for (const f of owned) console.log(`${f}: ${lines(f)} lines, ${exported(f).size} exports: ${[...exported(f)].join(' ')}`);
