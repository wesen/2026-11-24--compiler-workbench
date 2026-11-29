# Tasks

## TODO

- [x] Read the cleanup design (IRWB-093 §1–§4) and the lane's part; create the ticket and the design note first
- [x] Census the lane's files and measure the before numbers (exported names, lines, "nobody" rows)
- [x] Dead exports: remove the `export` of the 24 nobody names, delete `finite`/`positive`, remove the dead
      `CacheExplanation` import
- [x] Rename this lane's copies of `Derivation`, `Dependency`, `VersionRef`, `TransformationResult`
      (`DerivationEdge`, `InvocationDependency`, `NamedVersion`, `EditResult`), aliasing the six labs import lines
- [x] Delete `src/framework/dataflow/lattices.ts` and `solver.ts`, port the two framework and two domain importers
- [x] Update the four test files that imported through the shims (and the two tests that asserted the shims exist)
- [x] Verify: build, `npm run check`, the five suites, the baselines oracle, `node tools/build-site.mjs`, Prettier
- [x] After numbers, report and diary

## DONE

- Design note: `design-doc/01-design-note-dead-exports-duplicate-names-and-the-two-dataflow-shims-lane-k4.md`
- Report: `reference/02-report.md`; diary: `reference/01-diary.md`
