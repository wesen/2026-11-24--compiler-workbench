# Tasks

## TODO

- [ ] Coordinator: run the GPU suites at merge (this lane changes no Tix or GPU code; expected unaffected).
- [ ] Coordinator: decide lane 3C's remainder — the five paired v6 contracts (guide finding 13) — which the guide
      recommends for phase 5 and which this lane does not touch.
- [ ] Later (whoever adds a third lowering): give `imageLowering` a version that names its facts mode and its check
      (report section 5).
- [ ] Later (framework owner): add the `category: 'cross'` branch to `ContractRegistry.dependencies`, or refuse a
      cross transformation with a clear message (report section 6).

## DONE

- [x] Read the IRWB-108 intern guide (sections 1–3, 7, 10, 11) and create this ticket under `ttmp/2026/11/28/`.
- [x] Write the design note before the code and commit it first (`0cdfb7c`).
- [x] Measure the base: 378 framework names, 42,175 lines, the eight maps' get/hit counts and hit/miss costs.
- [x] Delete the eight definition memo maps from Typed; keep `caseCache`.
- [x] Verify each factory's version names the values its closures capture; report `imageLowering`.
- [x] Check the two side effects: a construction per call (measured) and `SPECS`/`REUSE` across definition objects.
- [x] Replace the five identity assertions in four tests with content assertions; add the acceptance test.
- [x] Run the baselines (`no differences`), the five CPU suites (760 tests, 0 fail) and `npm run check`.
- [x] Measure after: 378 framework names, 42,142 lines; write the diary and the report.
