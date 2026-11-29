# Changelog

## 2026-11-28

- Initial workspace created

## 2026-11-28

Added rewriteBottomUp (children-first driver, bottomup(try(s))) to stdlib/term with tests; ported the four Tix rewrite loops (split-sum, inline, contract, split-k/split-max) onto it; exported exprSig and exprRebuild from tensor/passes.ts, replaced split-k's private signature copy with a derived matching signature that keeps today's fused-sum behaviour (pinned by a new test; the semantic choice named for lane 2C); exported poly.ts and rewrite.ts from the stdlib barrel's term block. Baselines: no differences; all suites pass; tsc clean.

### Related Files

- /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/c1-4a-g-h-irwb-085-a/src/stdlib/index.ts — term-block export lines (shared file; coordinator resolves at merge)
- /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/c1-4a-g-h-irwb-085-a/src/stdlib/term/rewrite.ts — the driver
- /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/c1-4a-g-h-irwb-085-a/src/tensor/passes.ts — the three loops ported, exprSig/exprRebuild exported
- /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/c1-4a-g-h-irwb-085-a/src/tensor/split-k.ts — the fourth loop ported, splitSig derived from exprSig
