# Changelog

## 2026-11-28

- Ticket created (docmgr), design note written and committed first.
- `src/stdlib/num/error-bound.ts`: the five running-error-bound rules moved from
  `src/tensor/error-bound.ts`, over a `FloatFormat { u, eta, max, round }` parameter; `BINARY32`
  (plain `u = 2^-24`); `BoundOp` spelled in the library (no imports).
- `src/tensor/error-bound.ts`: now the binary32 binding (widened `U` kept, with its comment; every
  exported name and signature kept). `evaluate.ts` and `contract.ts` untouched.
- `src/stdlib/index.ts`: num-block export lines + the "What exists now" num line.
- `tests/stdlib/error-bound.test.mjs`: bit-identity with the binding; `BINARY32` vs the checking
  format; binary16 (`Float16Array`) validity of every rule against binary64.
- Probes: `scripts/01-float16-probe.mjs` (binary16 rounding semantics), `scripts/02-timing-ab.mjs`
  (old bodies vs new binding, interleaved A/B: ~110 -> ~145 ns per bound call, bit-identical).
- Acceptance: baselines `no differences`; all suites pass; `npm run check` clean; site builds.
  Report: `reference/02-report.md`.
