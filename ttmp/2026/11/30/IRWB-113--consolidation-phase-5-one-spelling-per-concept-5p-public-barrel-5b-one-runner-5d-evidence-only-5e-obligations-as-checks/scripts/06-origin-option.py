#!/usr/bin/env python3
# IRWB-113 cleanup: runner callers in tests pass the origin as the `origin` option, not inside `inputs`, before the
# runner's `inputs.origin` fallbacks are deleted. Rewrites `inputs: { origin: X }` -> `origin: X` and
# `inputs: { origin: X, REST }` -> `origin: X, inputs: { REST }` on the listed lines only; the special cases
# (a check reading inputs.origin, the fallback's own test, split-k-gpu's shared object) are edited by hand.
import re, sys
FILES = sys.argv[1:]
pat = re.compile(r"inputs: \{ origin: ([A-Za-z0-9_.]+)( \})?(, )?")
for f in FILES:
    s = open(f).read(); out = []; n = 0
    for line in s.split('\n'):
        m = pat.search(line)
        if m and 'check(' not in line and 'runDifferential' not in line and '[{ inputs' not in line:
            x, closed, comma = m.group(1), m.group(2), m.group(3)
            if closed:
                line = line[:m.start()] + f"origin: {x}" + line[m.end():]
            elif comma:
                line = line[:m.start()] + f"origin: {x}, inputs: {{ " + line[m.end():]
            n += 1
        out.append(line)
    open(f, 'w').write('\n'.join(out)); print(f, n)
