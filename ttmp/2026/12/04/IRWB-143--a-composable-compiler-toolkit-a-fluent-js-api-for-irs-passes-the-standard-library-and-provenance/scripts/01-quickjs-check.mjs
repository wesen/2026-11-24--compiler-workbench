// 01-quickjs-check.mjs — run the toolkit's tests under QuickJS, the engine the ESP32-P4 runs.
//
//   QJS=/path/to/qjs-run node 01-quickjs-check.mjs [test files…]     (default: toolkit/test/*.test.mjs)
//
// The host runner (gb-riscv32 GBRV-004 scripts/10-qjs-runner.c, built as build/qjs/qjs-run) evaluates global scripts
// only, so this bundles each test with the toolkit's modules: every module becomes a function scope that returns its
// exports, in dependency order. node:test and node:assert/strict are replaced by small shims (test, equal, deepEqual, match,
// throws, ok). Each test runs twice: with the toolkit's checks off (the default) and on (globalThis.TK_CHECKS = true
// at the top of the bundle). The bundles go to $OUT (default: a temp directory); the script exits 1 if any test fails.
import { readFileSync, writeFileSync, mkdtempSync, readdirSync } from 'node:fs';
import { dirname, resolve, relative, join, basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const qjs = process.env.QJS;
if (!qjs) {
  console.error(
    'set QJS to the host QuickJS runner (gb-riscv32: build/qjs/qjs-run, see GBRV-004 scripts/10-qjs-runner.c)',
  );
  process.exit(2);
}
const out = process.env.OUT ?? mkdtempSync(join(tmpdir(), 'tk-qjs-'));
const tests = process.argv.slice(2).length
  ? process.argv.slice(2).map(f => resolve(f))
  : readdirSync(join(root, 'toolkit/test'))
      .filter(f => f.endsWith('.test.mjs'))
      .map(f => join(root, 'toolkit/test', f));

const SHIMS = {
  'node:test': `
    let passed = 0, failed = 0;
    function test(name, fn) {
      try { fn(); passed++; print('ok   ' + name); }
      catch (e) { failed++; print('FAIL ' + name + '\\n' + (e && e.stack ? e.message + '\\n' + e.stack : String(e))); }
    }
    globalThis.__summary = () => ({ passed, failed });
    return { test };`,
  'node:assert/strict': `
    const same = (a, b) => {
      if (a === b) return true;
      if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
      if (a && b && typeof a === 'object' && typeof b === 'object') {
        const ka = Object.keys(a), kb = Object.keys(b);
        return ka.length === kb.length && ka.every(k => same(a[k], b[k]));
      }
      return false;
    };
    const fail = (msg, a, b) => { throw new Error((msg ? msg + '\\n' : '') + 'actual:   ' + JSON.stringify(a) + '\\nexpected: ' + JSON.stringify(b)); };
    const assert = {
      equal: (a, b, msg) => { if (a !== b) fail(msg, a, b); },
      deepEqual: (a, b, msg) => { if (!same(a, b)) fail(msg, a, b); },
      ok: (x, msg) => { if (!x) throw new Error(msg || 'not ok'); },
      match: (s, re, msg) => { if (!re.test(s)) fail(msg || 'does not match', s, String(re)); },
      throws: (fn, want) => {
        let err = null;
        try { fn(); } catch (e) { err = e; }
        if (!err) throw new Error('expected an error, none was thrown');
        if (want instanceof RegExp) { if (!want.test(String(err))) fail('error does not match', String(err), String(want)); }
        else if (want && 'message' in want && err.message !== want.message) fail('wrong error message', err.message, want.message);
      },
    };
    return { default: assert };`,
};

function bundle(entry) {
  const order = [];
  const seen = new Set();
  const visit = file => {
    if (seen.has(file)) return;
    seen.add(file);
    const src = readFileSync(file, 'utf8');
    const imports = [];
    const names = [];
    let body = src.replace(
      /^import\s+(?:\{([^}]*)\}|(\w+))\s+from\s+'([^']+)';?$/gm,
      (_, list, def, from) => {
        const key = from.startsWith('.') ? resolve(dirname(file), from) : from;
        if (from.startsWith('.')) visit(key);
        else if (!SHIMS[from]) throw new Error(`${file}: no shim for '${from}'`);
        imports.push(key);
        const binding = def ? `{ default: ${def} }` : `{ ${list.replace(/\s+as\s+/g, ': ')} }`;
        return `const ${binding} = __mods[${JSON.stringify(key)}];`;
      },
    );
    body = body.replace(/^export\s+\{([^}]*)\};?$/gm, (_, list) => {
      names.push(
        ...list
          .split(',')
          .map(s => s.trim())
          .filter(Boolean),
      );
      return '';
    });
    body = body.replace(/^export\s+(const|let|function|class)\s+(\w+)/gm, (_, kw, name) => {
      names.push(name);
      return `${kw} ${name}`;
    });
    if (/^\s*export\s/m.test(body)) throw new Error(`${file}: an export form this bundler does not handle`);
    order.push({
      file,
      text: `// ${relative(root, file)}\n__mods[${JSON.stringify(file)}] = (function () {\n${body}\nreturn { ${names.join(', ')} };\n})();\n`,
    });
  };
  visit(entry);
  const shims = Object.entries(SHIMS).map(
    ([k, v]) => `__mods[${JSON.stringify(k)}] = (function () {${v}\n})();\n`,
  );
  const prelude = `var __mods = {};\nif (typeof console === 'undefined') globalThis.console = { log: (...a) => print(a.join(' ')) };\n`;
  const epilogue = `const __s = __summary(); print('passed ' + __s.passed + ', failed ' + __s.failed);\n`;
  return prelude + shims.join('') + order.map(o => o.text).join('\n') + epilogue;
}

let bad = 0;
for (const t of tests)
  for (const mode of ['checks off', 'checks on']) {
    const tag = mode === 'checks on' ? '.checks' : '';
    const js = join(out, basename(t).replace(/(\.test|\.bench)?\.mjs$/, `${tag}.qjs.js`));
    writeFileSync(js, (mode === 'checks on' ? 'globalThis.TK_CHECKS = true;\n' : '') + bundle(t));
    let text;
    try {
      text = execFileSync(qjs, [js], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      text = (e.stdout ?? '') + (e.stderr ?? '');
      bad++;
    }
    console.log(`== ${relative(root, t)} under QuickJS, ${mode} (${js})`);
    console.log(text.trimEnd());
    if (!/passed \d+, failed 0\s*$/.test(text)) bad++;
  }
process.exit(bad ? 1 : 0);
