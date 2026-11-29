# Changelog

## 2026-11-29

- Initial workspace created

## 2026-11-29

Deleted the old pass spelling from src/framework (8 exported names, 124 lines); ported the bridge, tixAlgorithm, two tools and 19 test files; baselines and tool outputs unchanged; coordinator's 02-baselines.mjs timing loop needs the same port at merge

### Related Files

- /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/k-k1-g-h-irwb-094-b/src/framework/passes/bridge.ts — The bridge takes Transformation and inlines the gate replacement
- /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/k-k1-g-h-irwb-094-b/src/framework/passes/define-pass.ts — PassSpec deleted; publishAccepted and Held stayed for the runner
- /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/k-k1-g-h-irwb-094-b/src/framework/passes/transformation.ts — The old spelling lived here (PassLike, asTransformation, definePass, gatedBy, ApplyOptions, applyPass, applyNativePassSync)
- /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/k-k1-g-h-irwb-094-b/src/tensor/index.ts — tixAlgorithm takes Transformation<Module>
- /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/k-k1-g-h-irwb-094-b/tests/framework/native-pass-sync.test.mjs — The only assertion whose text changed (legal -> eligible)
