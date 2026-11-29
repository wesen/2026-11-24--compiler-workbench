# Changelog

## 2026-11-28

- Initial workspace created
- 2026-11-28: created the lane 4B ticket; read the IRWB-083 guide, verified the clean start (baselines, probe 01)
- 2026-11-28: design note written and committed before any code (SCC input domain, the call graph's two forms)
- 2026-11-28: `src/stdlib/graph/scc.ts` added; `frequency.ts` on the library SCC and `depthFirst(...).rpo`
- 2026-11-28: one call graph in `parts.ts` (`callGraph`, `callGraphOf`), adopted by inline, dfe and mutate
- 2026-11-28: `tests/stdlib/scc.test.mjs`, `tests/typed/call-graph.test.mjs`; probes 01 (sets and counts), 02 (SCC and rpo), 03 (cost)
- 2026-11-28: probes 01 and 02 show 0 differences on both pipelines; baselines `no differences`; 686 suite tests pass
- 2026-11-28: report written (`reference/02-report.md`)
