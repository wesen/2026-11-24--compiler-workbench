---
Title: Evidence JSON move
Ticket: IRWB-082
Status: active
Topics: [typed]
DocType: design-doc
---

# Evidence JSON move

The supported input is the existing generated rule evidence, consisting of options and rule-name keyed records containing JSON values. Preserve every key and value and all four existing exports.

Store options and records together in each JSON file. The loaders import JSON with an import attribute and annotate the records as `Readonly<Record<string, RuleEvidence>>`; the literal options stay in the loaders to preserve their inferred literal types, with an identity check against JSON options. The simpler alternative of keeping TypeScript data leaves source metrics inflated. An alternative build-time copy step is unnecessary: a minimal Node 24/TypeScript probe confirmed `resolveJsonModule` copies imported JSON to the output and Node loads it. The site bundler will be checked separately.

Convert existing values by importing the current compiled tables; compare the original compiled exports with the converted JSON by deep equality. Adjust only each verifier's final output step; do not run the verifiers. Run the requested fingerprint tests, CPU suites, baseline, TypeScript check, and site build. Count TypeScript and all source files separately so the movement of lines into JSON is visible.

Later: none. No compiler IR or pass changes are needed.
