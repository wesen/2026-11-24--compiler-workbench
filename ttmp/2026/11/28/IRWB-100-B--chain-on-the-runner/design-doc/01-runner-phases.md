---
Title: Runner phases for strategy chains
Ticket: IRWB-100-B
DocType: design-doc
Status: active
Topics: [framework]
---

# Runner phases for strategy chains

This lane supports the existing transformation forms, their checks, and finite strategy terms on valid artifacts. A prepared application owns the check context, pending records, rollback and publication metadata. The single-application entry points compose the phases. The term runner decides when to prepare, discharge and publish. Keeping the prototype's pending run plus its own check loop would duplicate the application lifecycle and omit records.

Stepwise publishes each accepted step. Fused prepares candidates and publishes the final one with the accumulated records. Stepwise can skip an explicitly tolerated check refusal. A fused run with a check refusal stops because its descendants already depend on the refused stage. This preserves the prototype boundary pinned by the Tix test. Default attempts tolerate ineligibility. The chain returns the runner outcome with a certificate. Keeping a second result shape would preserve duplicate status and revision declarations.

Fused cross-IR intermediates expose their value through the existing artifact type. Identity and metadata reads materialize the artifact. Views and completed correspondences are deferred to their readers. Native transforms and edits that need the IR transaction and writes checks still do that work in preparation. An alternate context of raw stage values would require changing existing checks. Compare both modes with the guide's interleaved CPU pairing and profile chess-search before implementation.

An object relation determines the claim and its legacy spelling. The explicit origin is also available at the default contract port. Returning Evidence directly preserves premises while keeping CheckResult-based fact identities. Spanning checks and the Typed prototype's explicit check override remain runnable through the shared discharge machinery. The override is needed to keep the prescribed symbolic benchmark comparable within the import-only domain scope.

Later: adopt the chain in the Typed and Tix production entry points and unify transformation terms with serialized plans in their assigned lanes.
