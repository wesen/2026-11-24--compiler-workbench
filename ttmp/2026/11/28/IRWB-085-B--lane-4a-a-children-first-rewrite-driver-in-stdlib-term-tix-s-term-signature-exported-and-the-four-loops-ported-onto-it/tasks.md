# Tasks

## TODO

- [ ] (lane 2C) decide what `split-k` should do with a fused sum: keep splitting and dropping the mark (today,
      pinned), leave fused sums alone (the shared `exprSig`), or split and keep the mark. Change
      `tests/tensor/split-k.test.mjs`'s last test with it.
- [ ] (coordinator, at merge) resolve the term block of `src/stdlib/index.ts` against lanes 4B, 4C and 4D.

## DONE

- [x] Read the IRWB-083 intern guide (section 5 and finding 7) and the five code sites this lane replaces.
- [x] Design note, committed before any code (`design-doc/01-…`, commit 6feab44).
- [x] `src/stdlib/term/rewrite.ts`: `rewriteBottomUp`, `Rebuild`, `RewriteOptions`; `bottomup(try(s))`.
- [x] `tests/stdlib/rewrite.test.mjs`: the strategy clause by clause (7 tests).
- [x] Port `rewriteWith`, `inline`'s substitution and `contractExpr` in `src/tensor/passes.ts`.
- [x] Export `exprSig` and `exprRebuild` from `src/tensor/passes.ts`.
- [x] Port `split` in `src/tensor/split-k.ts`; delete its copy of the signature; derive `splitSig` and name the
      choice and its owner (2C).
- [x] Pin today's `split-k`-after-`contract` behaviour, and check the test fails under the shared signature.
- [x] Export `poly.ts` and `rewrite.ts` from the term block of `src/stdlib/index.ts`.
- [x] Acceptance: baselines `no differences`; 683 tests in 106 files; `npm run check` clean; `build-site` builds.
- [x] Report (`reference/02-report-…md`).
