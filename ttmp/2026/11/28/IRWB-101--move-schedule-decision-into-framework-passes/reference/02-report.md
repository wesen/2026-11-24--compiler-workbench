---
Title: Report
Ticket: IRWB-101
Status: active
Topics: [framework, tensor]
DocType: reference
---

# Report

Moved the plan decision constructor to the framework. `decision` builds a same-IR exact transformation, checks eligibility and conformance through the existing runner, and accepts an optional conformance ID. The three tensor passes retain their IDs, parameters, callback shapes, writes, and `tensor.schedule.conforms` obligation. Typed variants and tensor strategy remain untouched, as directed.

Changes: `src/framework/passes/decision.ts` adds the constructor; `src/framework/passes/index.ts` exports it; `src/tensor/schedule.ts` adopts it and removes `planPass`; `tests/framework/decision.test.mjs` adds a toy IR test of refusal, rogue candidate rejection and acceptance. No existing test changed, including `split-k.test.mjs:191`.

On the base `3879b3f`, the framework census was 384 exported names and the three source trees had 42,220 TypeScript lines. After the move these are 385 and 42,243 respectively. The added export accounts for the name increase; the explicit generic API and three call-site specifications account for the line increase. Census: `node tests/framework/c0-laws.test.mjs`; line count: `find src/framework src/typed src/tensor -type f -name '*.ts' -print0 | xargs -0 wc -l`.

Focused test files all pass: decision, tensor schedule, plans, split-k, and staged-choice (5 files, 0 failed). `npm run check` and `node tools/build-site.mjs` pass. Prettier on all changed source files reported unchanged; it formatted the new test. `npm run format:check` reports six pre-existing out-of-scope files: framework/core/data.ts, framework/ir/store.ts, typed/candela-render.ts, typed/evaluate.ts, typed/ir.ts and typed/model.ts.

The baseline oracle printed `no differences`. The requested non-GPU suite initially reported 113 passing and 4 failing files out of 117: subprocess spawning was denied by the sandbox. Individual runs showed `spawnSync ... EPERM` in format, workbench Candela and site, and empty subprocess output caused `Unexpected end of JSON input` in reference-check. Rerunning those four files with escalation passed: 15 tests passed, 0 failed, 1 existing optional test skipped. Thus all 117 files passed across the initial run and rerun. No GPU tests were run.

Later: a measured T7 choice can adopt the constructor when it has a same-IR plan and conformance check. GPU tests were deliberately left to the coordinator, as requested. No temporary program or probe was needed.
