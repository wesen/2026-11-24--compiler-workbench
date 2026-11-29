# Changelog

## 2026-11-29

- Initial workspace created

- Design note written and committed first (26 nobody names with their action, the four renames, the eight shim
  importers, the two tests that assert the shims exist)
- Dead exports: 24 names de-exported, `finite`/`positive` deleted, one dead import removed; `CacheExplanation` stays
  exported (tsc TS4053: two public methods return it with an inferred type)
- Duplicate names: `Derivation` → `DerivationEdge`, `Dependency` → `InvocationDependency`, `VersionRef` →
  `NamedVersion`, `TransformationResult` → `EditResult`; six labs import lines alias the new names
- The two dataflow re-export shims deleted; `dataflow/index.ts`, `dataflow/analysis.ts`, `typed/analyses.ts`,
  `workbench/workbench.ts` and four test files ported to `src/stdlib`
- Evidence: exported names 459 → 433, lines 13181 → 13158, nobody rows in these files 26 → 1; baselines
  `no differences`; all five suites green; site builds
