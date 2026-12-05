// Fails if a banned, known-false string appears in the source, docs or README (CHANGELOG is history and is
// skipped), or if README/BUILD quote test counts that differ from the last run (tests/last-run.json, written
// by tests/run-unit.mjs and tests/e2e/run_all.py). Run: npm run check-consistency (also part of npm test).
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const BANNED = ['3 scopes', 'Three scopes', 'three scopes', 'Track 02 · PS 02', '3-scope', 'no record is deleted', 'all 3 scopes', 'all three scopes', 'Farmer pressed 9', 'no ledger entry', 'fail-open', 'Rules decide, no LLM', 'preview.html'];
const roots = ['src', 'docs', 'README.md', 'BUILD.md'];
const skip = new Set(['docs/CHANGELOG.md']);
const files = [];
const walk = (p) => { const st = statSync(p); if (st.isDirectory()) readdirSync(p).forEach((f) => walk(join(p, f))); else if (/\.(ts|tsx|md|mjs|js)$/.test(p)) files.push(p); };
roots.forEach(walk);
const hits = [];
for (const f of files) {
    if (skip.has(f)) continue;
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        for (const b of BANNED) if (line.includes(b)) hits.push(`${f}:${i + 1}: banned "${b}"`);
    });
}
// Test counts quoted in README / BUILD must match the last run.
const runPath = new URL('./last-run.json', import.meta.url);
if (existsSync(runPath)) {
    const run = JSON.parse(readFileSync(runPath, 'utf8'));
    for (const doc of ['README.md', 'BUILD.md']) {
        const text = readFileSync(doc, 'utf8');
        const line = text.split('\n').find((l) => l.includes('Last full run:'));
        if (!line) { hits.push(`${doc}: missing the "Last full run:" line with the test counts`); continue; }
        const expect = [];
        if (run.parser) expect.push(`parser ${run.parser.pass}/${run.parser.total}`);
        if (run.inapp) expect.push(`in-app ${run.inapp.pass}/${run.inapp.total}`);
        for (const [k, v] of Object.entries(run.e2e ?? {})) expect.push(`${k} ${v.pass}`);
        for (const e of expect) if (!line.includes(e)) hits.push(`${doc}: "Last full run:" line should say "${e}" (from tests/last-run.json)`);
        // any other "N/N" count elsewhere in the doc must be one of the current totals
        const totals = new Set([run.parser?.total, run.inapp?.total].filter(Boolean).map(String));
        for (const m of text.matchAll(/\b(\d{2,3})\/(\d{2,3})\b/g)) if (m[1] === m[2] && !totals.has(m[1])) hits.push(`${doc}: stale count "${m[0]}"`);
    }
}
if (hits.length) { console.error('check-consistency: FAILED\n' + hits.join('\n')); process.exit(1); }
console.log(`check-consistency: OK (${files.length - [...skip].length} files, ${BANNED.length} banned strings, test counts match tests/last-run.json)`);
