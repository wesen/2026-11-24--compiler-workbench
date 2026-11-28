# Diary — IRWB-087-A (lane 4C: the error bound into `stdlib/num`)

## Step 1 — the brief, the guide, and the ticket

**Summary.** Read the lane brief, the intern guide's sections 1-3 and 7.1, and the current code;
created this ticket with docmgr; wrote the design note; verified the pre-change state (build,
baselines, tolerance-test timing).

**Prompt Context.** The task (quoted once, as given):

> Your ticket is IRWB-087-A. This is a **library move with two cells**, in one session of up to two hours. […]
> ## Your task: lane 4C, the error bound into `stdlib/num` (guide section 7.1; decision D4)
> `src/tensor/error-bound.ts` is a running rounding-error bound (Higham) for binary32. It is standard theory, and round 7's tensor cores will need it for another format.
> 1. **Move it** to `src/stdlib/num/error-bound.ts` with a **format parameter** `{ u, eta, max, round }` (guide finding 11):
>    - `round` is the format's rounding function, which today is `Math.fround` in `constantBound`.
>    - Today's `U` is widened by 2^-26, so it is not binary32's unit roundoff. Keep the widening as part of the binary32 format value, and say why in a comment.
>    - Include T11's `fmaBound` and `fusedSumBound`.
> 2. **The Tix side:** the tree walk stays in `tensor/evaluate.ts`. `tensor/error-bound.ts` becomes the binary32 instance and re-exports the same names, so `evaluate.ts` and `contract.ts` are unchanged.
> 3. **Test the format parameter** with a second format, for example binary16 or bfloat16's `u` and `max`: bounds must be valid upper bounds on random evaluations, checked against higher precision.

**What I did.** Read the intern guide (sections 1-3, 7.1, 9, 10) and the design's lane table as it
applies to 4C; read `src/tensor/error-bound.ts` (all 115 lines), its callers (`evaluate.ts`'s tree
walk, the tests' imports, `contract.ts`'s comment), the library barrel's num block and the layering
test; created the ticket; wrote the design note (committed first, as the brief requires); probed
Node 24 for `Float16Array` and timed the tolerance test before any change.

**Why.** The brief names the guide as required reading and the design note as the first artefact;
the pre-change measurements (baselines, timing) only mean something if taken before the change.

**What worked.** `node -e "…new Float16Array([65520])[0]"` → `Infinity`, `1.1` → `1.099609375`:
Node v24.18.0 has `Float16Array` with round-to-nearest-even, so binary16 rounding needs no
hand-rolled bit-twiddling. Pre-change state: `npm run build` clean;
`node …/02-baselines.mjs check` → `no differences`; `tests/tensor/tolerance.test.mjs` passes,
wall ~2.2-2.3s (`duration_ms` 2198, 2188 on two runs).

**What didn't work.** Nothing yet.

**What I learned.** Guide findings 12 and 13 were both right by inspection: `constantBound` calls
`Math.fround` (so the format needs `round`), and the `fma` move is already done
(`src/stdlib/num/fma.ts`, barrel line 47). `contract.ts` only mentions the bound in a comment at
line 27, so keeping `tensor/error-bound.ts`'s exported names really does leave both it and
`evaluate.ts` untouched. The current file's only import is the `Op` type — but the library may
import nothing from a domain, so the library must spell out its own `BoundOp` union (exactly
`Exclude<Op, 'fma'>`).

**What was tricky.** The brief's "keep the widening as part of the binary32 format value" reads
two ways (widen the library's `BINARY32.u`, or keep the widened `u` in Tix's format value); the
guide's 7.1 resolves it: the library's `BINARY32` holds the plain `2^-24`, Tix's `CHECKING`
carries the widening with today's comment, and "BINARY32 differs from that format only in `u`"
is the acceptance test. I followed the guide.

**What warrants a second pair of eyes.** The binary16 test's rounding path: `round16(y)` via
`Float16Array` is a double rounding (binary64 → binary16), innocuous because 53 ≥ 2·11 + 2 — but
only for the single-rounding rules the bound models; the test asserts against it anyway, which is
the point.

**Code review instructions.** Read the design note (`design-doc/01-….md`) against guide 7.1:
check that every exported name the tests import survives in `tensor/error-bound.ts` with the
same signature, that the library module imports nothing, and that the binary16 constants are
right (`u = 2^-11`, `eta = 2^-25` = half of the smallest subnormal `2^-24`,
`max = (2 - 2^-10) * 2^15 = 65504`).
