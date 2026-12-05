# Changelog

## 2026-11-28

- Initial workspace created

## 2026-11-28

E-graph (src/typed/egraph.ts), pass eqsat, algebra table (40 laws, 32 proof, 8 reduced-width+argument), two decision procedures, pipelines O2+egraph and speed+egraph. Result: -1.54% / -1.39% instructions against O2, -0.99% / -0.84% against speed; existing rules alone -0.02%; a directed greedy table gets 80% (O2) and 51% (speed) of the gain.

### Related Files

- src/typed/egraph.ts — the e-graph
- src/typed/eqsat.ts — the pass and the cost model
- src/typed/rules/algebra.ts — the laws
- src/typed/rules/decide.ts — the decision procedures
