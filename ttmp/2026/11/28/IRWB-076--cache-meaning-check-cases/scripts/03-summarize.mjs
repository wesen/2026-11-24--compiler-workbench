// Run at the repository root after scripts/01 and scripts/02.
import { readFileSync, readdirSync } from 'node:fs';

const rows = new Map();
let current;
for (const line of readFileSync(new URL('../reference/e1.jsonl', import.meta.url), 'utf8').trim().split('\n')) {
  const row = JSON.parse(line);
  if (row.id) {
    current = `${row.id}/${row.functions}`;
    rows.set(current, []);
  } else {
    rows.get(current).push(row);
  }
}
for (const [name, edits] of rows) {
  const mean = arm => edits.reduce((sum, e) => sum + e[arm].a3Ms + e[arm].meaningMs, 0) / edits.length;
  console.log(`${name}: ${edits.length} edits, ${mean('base').toFixed(1)} -> ${mean('new').toFixed(1)} ms, ${(mean('base') / mean('new')).toFixed(2)}x`);
}
for (const dir of ['typed', 'framework', 'workbench', 'stdlib', 'tensor']) {
  const totals = { pass: 0, fail: 0, skipped: 0, cancelled: 0, todo: 0 };
  const files = readdirSync(`tests/${dir}`).filter(f => f.endsWith('.test.mjs') && !f.endsWith('-gpu.test.mjs'));
  for (const file of files) {
    const tap = readFileSync(`out/suites/${dir}-${file}.tap`, 'utf8');
    for (const field of Object.keys(totals)) {
      const match = tap.match(new RegExp(`^# ${field} (\\d+)$`, 'm'));
      if (!match) throw new Error(`missing ${field} summary for ${file}`);
      totals[field] += Number(match[1]);
    }
  }
  console.log(dir, files.length, totals);
}
