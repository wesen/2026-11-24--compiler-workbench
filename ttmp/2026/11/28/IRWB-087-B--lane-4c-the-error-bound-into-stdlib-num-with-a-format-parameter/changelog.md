# Changelog

## 2026-11-28

- Initial workspace created

## 2026-11-28

Lane 4C landed: src/stdlib/num/error-bound.ts (FloatFormat { u, eta, max, round }; BINARY32 = plain 2^-24); src/tensor/error-bound.ts is Tix's binary32 instance (widened U), evaluate.ts and contract.ts unchanged; tests/stdlib/error-bound.test.mjs tests binary16 and binary32 against binary64; baselines no differences, 683 tests pass, tsc and build-site clean

## 2026-11-28

Probe 01 (format mutants) showed the random validity check sees only u and eta; added per-format overflow pins for max and round. Probes 02/03: ~13-24 ns per bound call, no measurable end-to-end cost on the tensor corpus

## 2026-11-28

Decision 4C-C: the 2^-26 widening of U stays in Tix's checking format (guide finding 12), not in the library's BINARY32.u; the test asserts TIX_U === BINARY32.u * (1 + 2^-26)
