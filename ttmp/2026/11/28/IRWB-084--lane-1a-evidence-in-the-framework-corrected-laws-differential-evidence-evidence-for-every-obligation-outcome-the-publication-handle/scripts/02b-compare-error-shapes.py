#!/usr/bin/env python3
# IRWB-084: structural diff of probe 02's two outputs (base build, lane build), one line per differing path.
#   python3 02b-compare-error-shapes.py <base.out.txt> <lane.out.txt>
import json, sys
a = [json.loads(l) for l in open(sys.argv[1])]
b = [json.loads(l) for l in open(sys.argv[2])]
def walk(x, y, path):
    if type(x) != type(y): print(path, 'type', repr(x)[:100], '|', repr(y)[:100]); return
    if isinstance(x, dict):
        for k in sorted(set(x) | set(y)):
            if k not in x: print(path + '.' + k, 'ADDED', repr(y[k])[:120]); continue
            if k not in y: print(path + '.' + k, 'REMOVED'); continue
            walk(x[k], y[k], path + '.' + k)
    elif isinstance(x, list):
        if len(x) != len(y): print(path, 'len', len(x), len(y)); return
        for i, (u, v) in enumerate(zip(x, y)): walk(u, v, f'{path}[{i}]')
    elif x != y: print(path, repr(x)[:120], '|', repr(y)[:120])
assert len(a) == len(b)
for u, v in zip(a, b): walk(u, v, u['name'] + '/' + u['driver'])
