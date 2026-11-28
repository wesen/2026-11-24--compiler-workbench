// Probe (before any change): per corpus program, today's gate on inline then split-sum: verdict, case count,
// time, and the headroom of the fixed bound (max |c - r| / (2e-6 + 2e-5|r|) over the cases' elements).
// Run from the worktree root after `npm run build`: node <ticket>/scripts/01-gate-probe.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
const root = process.cwd();
const T = await import(resolve(root, 'dist/tensor/index.js'));
const { meaningGate } = await import(resolve(root, 'dist/tensor/contract.js'));
const { evaluate } = await import(resolve(root, 'dist/tensor/evaluate.js'));
const { inlinePass, splitPass } = await import(resolve(root, 'dist/tensor/passes.js'));
const { applyNativePassSync } = await import(resolve(root, 'dist/framework/passes/index.js'));
const dir = resolve(root, 'corpus/tensor');
for (const name of readdirSync(dir).sort()) {
  const p = T.compileTix(readFileSync(resolve(dir, name, 'main.tix'), 'utf8'));
  const inl = applyNativePassSync(inlinePass, p.current, meaningGate(p.origin, 'exact')).artifact;
  const t0 = performance.now();
  const r = applyNativePassSync(splitPass, inl, meaningGate(p.origin, 'tolerance'));
  const ms = performance.now() - t0;
  const ev = r.evidence?.find?.(e => e.invariant) ?? r.evidence;
  console.log(name, JSON.stringify({ changed: r.artifact !== inl, ms: +ms.toFixed(1) }), JSON.stringify(Object.keys(r)));
}
