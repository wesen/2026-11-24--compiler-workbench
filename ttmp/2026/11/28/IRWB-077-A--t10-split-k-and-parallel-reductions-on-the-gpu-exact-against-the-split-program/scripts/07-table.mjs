// IRWB-077-A script 07: one line per bench row of script 05's .jsonl outputs: medians, digests per side, checks.
//   node 07-table.mjs file.jsonl ...
import { readFileSync } from 'node:fs';
for (const f of process.argv.slice(2))
  for (const line of readFileSync(f, 'utf8').trim().split('\n')) {
    let o;
    try { o = JSON.parse(line); } catch { console.log('(not json) ' + line.slice(0, 200)); continue; }
    const sides = Object.entries(o).filter(([, v]) => v && v.median !== undefined);
    const checks = Object.values(o.checks).every(c => c === 'exact') ? 'all exact' : JSON.stringify(o.checks);
    console.log(`${o.name} sums=${o.sums ?? o.width} maxes=${o.maxes ?? o.maxWidth ?? '-'} | ${sides.map(([k, v]) => `${k} ${v.median}`).join(' | ')} | digests ${[...new Set(sides.flatMap(([k, v]) => v.digests.map(d => k + ':' + d)))].join(' ')} | ${checks}`);
  }
