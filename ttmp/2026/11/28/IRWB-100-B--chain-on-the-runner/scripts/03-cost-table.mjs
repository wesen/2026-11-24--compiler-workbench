import { readFileSync } from 'node:fs';

const output = readFileSync(process.argv[2], 'utf8');
const pattern =
  /^(\S+)\s+stepped\s+(\d+)\s+stepwise\s+(\d+)\s+\(([\d.]+)\)\s+validated\s+(\d+)\s+fused\s+(\d+)\s+\(([\d.]+)\)$/gm;
const rows = [...output.matchAll(pattern)];
if (rows.length !== 50) throw new Error(`Expected 50 projects, got ${rows.length}`);
const ratio = value => (Number(value) > 1.5 ? `**${value}×**` : `${value}×`);
console.log('| Project | Stepped ms | Stepwise ms | Ratio | Validated ms | Fused ms | Ratio |');
console.log('|---|---:|---:|---:|---:|---:|---:|');
for (const [, project, stepped, stepwise, step, validated, fused, fuse] of rows)
  console.log(
    `| ${project} | ${stepped} | ${stepwise} | ${ratio(step)} | ${validated} | ${fused} | ${ratio(fuse)} |`,
  );
