// npm test: runs the parser unit tests (vitest-style, via a tiny shim) AND the in-app Testing-tab suite in Node.
// Needs only esbuild (devDependency). Exit code 1 on any failure.
import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Browser globals the domain code touches (storage, events). No DOM, no network.
const store = new Map();
globalThis.window = globalThis;
globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k),
    key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; }, clear: () => store.clear(),
};
globalThis.dispatchEvent ??= () => true;
globalThis.addEventListener ??= () => undefined;

async function load(entry) {
    const r = await build({ entryPoints: [path.join(root, entry)], bundle: true, write: false, format: 'esm', platform: 'node', alias: { vitest: path.join(root, 'tests/vitest-shim.mjs'), '@root': path.join(root, 'src') }, logLevel: 'error' });
    return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
}

let failed = false;
await load('src/input/numberParser.test.ts');
const unit = globalThis.__results();
console.log(`Parser unit tests: ${unit.pass} passed, ${unit.fail} failed`);
unit.fails.forEach((f) => console.log('  x ' + f));
if (unit.fail) failed = true;

const suite = await load('src/domain/rulesEngine.test.ts');
const res = await suite.runRulesEngineTests();
const bad = res.filter((x) => !x.passed);
console.log(`In-app suite (same as the Testing tab): ${res.length - bad.length} / ${res.length} passed`);
bad.forEach((x) => console.log(`  x ${x.name} — ${x.detail}`));
if (bad.length) failed = true;
// Counts for tests/check-consistency.mjs (README/BUILD must quote exactly these numbers).
import { readFileSync as __r, writeFileSync as __w, existsSync as __e } from 'node:fs';
const __p = new URL('./last-run.json', import.meta.url);
const __prev = __e(__p) ? JSON.parse(__r(__p, 'utf8')) : {};
__w(__p, JSON.stringify({ ...__prev, parser: { pass: unit.pass, total: unit.pass + unit.fail }, inapp: { pass: res.length - bad.length, total: res.length } }, null, 2));
process.exit(failed ? 1 : 0);
