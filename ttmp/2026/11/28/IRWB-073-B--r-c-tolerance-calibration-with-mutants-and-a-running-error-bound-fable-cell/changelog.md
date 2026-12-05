# Changelog

## 2026-11-28

- Initial workspace created
- Design note: mutant classes, case pools, the derivation of the running error bound
- `028cd08`: the bound (`src/tensor/error-bound.ts`), a tracked evaluation, `meaningGate(origin, relation, { rule })` with default `fixed`, the mutant generator, probe 1
- `7df9df7`: tests for the `running` rule; probes 2 to 4
- `adb3307`: results for six programs, the report, probe 5, the interpreter's untracked `op` case restored
- Result: on the gate's cases both rules miss the same 15 of 481 structural mutants (the softmax shift; a missing stream, not a tolerance); `running` misses 19.4 % of perturbations against 45.9 %, nothing whose effect exceeds the bound, and rejects no legal form on any input scale
