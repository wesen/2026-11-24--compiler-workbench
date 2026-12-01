---
Title: Measured comparison design
Ticket: IRWB-125
Status: active
Topics:
    - compiler
    - framework
    - autotuning
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T06:11:23.680160439-05:00
WhatFor: ""
WhenToUse: ""
---

# Measured comparison design

## Supported inputs

Sampled observations have nonempty lists of finite positive costs from the same session. The two sides use independent samples for the rank interval, with a common shape and location shift on the log scale for exact coverage. A shared key denotes one observation and gives a paired identity. Margin is finite and nonnegative, and requested confidence is strictly between zero and one. Exact observations each have one finite nonnegative model cost, including zero for counted work. The caller supplies the named cost-model premise when it has one.

## Decisions

- Produce the framework's existing `Evidence` directly. A separate record would duplicate its verdict, strength, premises and counts. Label sampled claims `faster:<A>:<B>` and record keys, medians, sizes, margin and interval. Count strict wins, losses and ties separately so the reader can reconstruct mid-rank U as wins plus half the ties.
- Sort all pairwise log shifts, take the median and exponentiate. Moses' two-sided interval uses the largest rank k whose discarded tail has probability at most half the requested error. A test on U alone would omit the effect size and the margin. When no rank qualifies, use the unbounded positive speedup interval. A shared observation has a point interval at one and fails when testing strict improvement at zero margin as well.
- For up to 30 untied samples per side, count label orderings by the guide's recurrence. Use bigint for the counts because binomial(60, 30) exceeds the safe integer range. Larger or tied samples use a continuity-corrected normal tail with pooled mid-rank variance. The simple untied normal variance would disregard the repeated ranks. The cutoff of 30 is fixed in the brief and bounds the recurrence. The normal tail uses Abramowitz and Stegun 26.2.17, with published absolute error below 7.5e-8 in one tail.
- For exact costs, use the guide's strict numeric inequality so ties keep the incumbent. A ratio-only decision also needs a zero denominator convention and can lose the distinction between close inputs. The reported ratio is one for equal costs, and positive infinity for zero versus a positive incumbent. A point interval and confidence one describe the computation under the model premise.
- Check the original null probabilities through achieved confidence and order statistics. This keeps the distribution private and adds no barrel export for testing it. The existing barrel test recognizes domain tests only, and the lane's scope names a framework test. The barrel imports need a scope decision before publication.

## Acceptance

Run the seeded Probe 02 resampling against `compareSampled` and report differences from the recorded table. The reference uses an untied interval even for repeated resamples and a strict comparison with a log margin. The library will implement the specified tie correction and inclusive sampled margin, so the comparison will distinguish statistical changes from simulation noise. Run the requested suites, census, type check, site build and final baselines.

## Later

- Chain look scheduling, multiple-challenger selection and measured observation storage belong to their respective lanes.
- Conditional exact inference for tied ranks requires a different distribution and is outside the specified normal approximation.
- Per-kernel timing is deferred by T7-4(a).

[Mann and Whitney (1947), Table I](https://doi.org/10.1214/aoms/1177730491)  
[Abramowitz and Stegun, Handbook of Mathematical Functions](https://www.nist.gov/mathematics-statistics/handbook-mathematical-functions-abramowitz-and-stegun)
