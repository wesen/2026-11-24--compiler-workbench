---
Title: Checks on a prepared application
Ticket: IRWB-116-B
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T17:01:12.635099646-05:00
WhatFor: ""
WhenToUse: ""
---

# Checks on a prepared application

A transformation author supplies a differential invariant and a typed binding from a prepared application to that invariant's named ports. A lowering author can separately require correspondence between the application's before and candidate artifacts under the existing five coverage modes. Both obligations use the existing Check interface and return inspectable Evidence.

## Differential execution

Run the existing differentialSteps with drive and convert its tally with fromDifferential. Keeping the original invariant object makes its spec available to worker and selection code. Using manager.checkInvariant would require a manager even for a synchronous application and would conflate executor rejection with checker faults. Share the generator's defaults between both entry points. Use the invariant id and version unless the author supplies the historical claim id.

Catch rejection only at the yield of a delegated or shared batch. Mark the outstanding indices inconclusive and return before the verdict memo write. Preserve facts replayed before the batch and the executor's reason, with an overall unknown verdict for the unavailable run. The existing finally releases the shared promise. A blanket catch around the generator would swallow faults in generation, local comparison and executor result shape. The invariant continues to propagate rejection.

## Correspondence and evidence

Use semanticCorrespondence with the manager's existing cross-IR projection policy. Move the manager's semantic validation into correspondenceFailure. The manager raises its existing ContractError from the returned reason and the coverage check returns proved evidence with the semantic record as detail. Copying checkCoverage alone would miss endpoint, universe and same-IR survival checks. Search evidence detail before visiting its children in order so composite obligations expose the first differential tally.

## Validation and scope

Compare the native check and the invariant on a toy and on Typed, including verdict reuse. Exercise failed delegation and retry through the runner, compare the manager's actual recorded correspondence, and attempt malformed artifact construction through a domain adapter. Use the last result to decide whether a separate validation check is warranted. Measurements use the worktree before and after, the two counting rules, and the unchanged CPU suites and corpus oracle.

## Later

- Wave 2 adopts the checks, chooses historical claims and migrates domain tally readers.
- Wave 3 owns result conversion names. The GPU run belongs to the coordinator.
