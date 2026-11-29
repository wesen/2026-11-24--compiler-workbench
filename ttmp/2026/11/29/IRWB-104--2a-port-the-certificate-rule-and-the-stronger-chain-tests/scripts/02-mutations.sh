#!/usr/bin/env bash
# IRWB-104: mutate the built chain (dist only) and check that c2-chain notices; rebuilds dist at the end.
set -u
cd "$(dirname "$0")/../../../../../.."
F=dist/framework/strategy/chain.js
run() { node --test --test-name-pattern="$1" tests/framework/c2-chain.test.mjs 2>&1 | grep -E '^ℹ (pass|fail)' | tr '\n' ' '; echo; }
cp $F $F.orig
echo "== nested evidence (X's old form)"
sed -i "s/evidence: all('chain', ...partsOf(a.evidence), ...partsOf(b.evidence)),/evidence: all('chain', a.evidence, b.evidence),/" $F
grep -c "all('chain', a.evidence, b.evidence)" $F; run '^8\.'
cp $F.orig $F
echo "== X's old rule (a.result is b.origin)"
sed -i 's/if (!same(a.result ?? a.input, b.input))/if (!a.result || !same(a.result, b.origin))/' $F
grep -c 'same(a.result, b.origin)' $F; run '^8\.'
cp $F.orig $F
echo "== no within-anchor rule"
sed -i "s/if (b.relation?.kind === 'within' \&\& !same(a.origin, b.origin))/if (false)/" $F
grep -c 'if (false)' $F; run '^8\.'
cp $F.orig $F
echo "== pending ignores the store (X's old form)"
sed -i 's/if (ctx.pending \&\& ctx.store)/if (false)/' $F
grep -c 'if (false)' $F; run '^4\.'
cp $F.orig $F
echo "== refusedBy ignored"
sed -i 's/(!term.refusedBy ||/(true ||/' $F
grep -c '(true ||' $F; run '^10\.'
mv $F.orig $F
echo "== restored"; run '.'
