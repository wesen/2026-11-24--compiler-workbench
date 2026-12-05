# Changelog

## 2026-12-04

- Initial workspace created.
- Prototype of the toolkit in `toolkit/` (no dependencies, nothing imported from `src/`); 19 tests pass under node
  24 and under QuickJS (56 KB stack).
- Design doc 01: the API in fourteen examples, thirteen of which run as tests.
- API changes found by running the examples:
  - a replaced value's name passes to an unnamed replacement;
  - trace rows leave out "replaced by";
  - "did you mean" counts a neighbour swap as one edit and never suggests a whole-word replacement.
