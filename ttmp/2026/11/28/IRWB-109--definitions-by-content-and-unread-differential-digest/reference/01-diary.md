---
Title: Diary
Ticket: IRWB-109
Status: active
---

# Diary

## 1. Orient and design

Read the requested phase guide, inspected registry and digest paths, created the ticket and wrote the design before code. The initial source census is 42,109 lines and 377 framework exports.

### Prompt Context

> Your task: lane 3C-1, definitions identified by content (guide section 7.2), and one unread digest
> 1. The registry rule: a second definition under an id and version the registry already holds is accepted when its descriptor's canonical text equals the first's; the registry keeps and returns the first, and registers the dependencies as today. A different descriptor still throws "cannot be redefined".
> 2. The unread digest: a reuse miss computes caseDigest(cases) every time, but its only reader is the hit path, which runs only when the spec declares no caseInputsKey. Compute it only in that case; behaviour must not change.

### What I did

Read guide sections 1–3, 7, 10–11 and inspected the implementation. Created the ticket with docmgr. Built with `npm run build`; counted with `find src/framework src/typed src/tensor -type f -name '*.ts' -print0 | xargs -0 wc -l` and `node tests/framework/c0-laws.test.mjs`.

### Why

The descriptor comparison has an explicit versioning assumption; measuring before edits makes the census comparable.

### What worked

Build succeeded; the direct test reports 377 exports and its expected future-target todo.

### What didn't work

Before building, `node --test tests/framework/c0-laws.test.mjs` reported `test failed`; after building it passed. The file-level test runner hides individual diagnostics, so direct execution exposed the count.

### What I learned

The case digest is only read without a case key. Descriptor schema replaces functions with a placeholder.

### What was tricky

Equal descriptors do not prove equal closure behavior; the version must name captured values.

### What warrants a second pair of eyes

Dependency registration on equal but distinct definitions and the closure-version inventory.

### Code review instructions

Read the design, then inspect the registry and differential changes and the accompanying tests.
