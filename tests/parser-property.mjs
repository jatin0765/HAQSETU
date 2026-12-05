// Property-based tests for the spoken-answer parser (fixed seed, reproducible).
// Labelled clearly: this measures the parser on WRITTEN transcripts only. Recogniser WER is NOT measured here.
import { build } from 'esbuild';
import path from 'node:path';

const root = process.cwd();
const out = await build({ stdin: { contents: "export * from './src/input/numberParser';", resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const P = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));

// mulberry32, fixed seed
let seed = Number(process.env.SEED ?? 20261205) >>> 0;
const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const N = Number(process.env.N ?? 12000);

const NUMW = { '0': ['zero', 'shunya'], '1': ['ek', 'one', 'एक'], '2': ['do', 'two', 'दो'], '3': ['teen', 'three'], '4': ['char', 'four'], '5': ['paanch', 'five'], '6': ['chhah', 'six'], '7': ['saat', 'seven'], '8': ['aath', 'eight'], '9': ['nau', 'nine'] };
const FILLER = ['umm', 'ji', 'haan ji', 'bhaiya', 'acha', 'theek', 'woh', 'bas', 'matlab'];
const DEV = '०१२३४५६७८९', ODIA = '୦୧୨୩୪୫୬୭୮୯';

const randMenu = () => {
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8'].slice(0, 2 + Math.floor(rnd() * 7));
    return keys.map((k) => ({ key: k, label: `Option ${k}` }));
};
let pass = 0, fail = 0; const fails = {};
const check = (name, cond, ex) => { if (cond) pass++; else { fail++; (fails[name] ??= []).length < 3 && fails[name].push(ex); } };

for (let i = 0; i < N; i++) {
    const menu = randMenu();
    const keys = menu.map((m) => m.key);
    // P1: a random token soup never yields a key outside the menu
    const soupLen = 1 + Math.floor(rnd() * 5);
    const soup = Array.from({ length: soupLen }, () => (rnd() < 0.5 ? pick(NUMW[pick(Object.keys(NUMW))]) : pick(FILLER))).join(' ');
    const r = P.parseSpoken(soup, menu);
    check('P1 key always inside the current menu', r.key === null || keys.includes(r.key), { soup, key: r.key, keys });

    // P2: two different in-vocabulary numbers are always refused (no date phrase present)
    const a = pick(keys), b = pick(keys.filter((k) => k !== a));
    const two = `${pick(NUMW[a])} ${pick(FILLER)} ${pick(NUMW[b])}`;
    if (!/\b(do|two|दो)\b/.test(two) || !/\bdin\b/.test(two)) {
        const r2 = P.parseSpoken(two, menu);
        check('P2 two different numbers refused', r2.key === null, { two, key: r2.key });
    }
    // P3: the same number repeated is accepted once, as that key
    const rep = `${pick(NUMW[a])} ${pick(NUMW[a])}`;
    check('P3 repeated same number accepted as that key', P.parseSpoken(rep, menu).key === a, { rep, got: P.parseSpoken(rep, menu).key });
    // P4: case / whitespace / punctuation invariance
    const base = `${pick(FILLER)} ${pick(NUMW[a])}`;
    const noisy = `  ${base.toUpperCase()} !! ,, `;
    check('P4 case/space/punctuation invariant', P.parseSpoken(base, menu).key === P.parseSpoken(noisy, menu).key, { base, noisy });
    // P5: idempotent through normalize
    check('P5 parse(normalize(x)) == parse(x)', P.parseSpoken(P.normalize(soup), menu).key === r.key, { soup });
    // P6: native digit scripts map like ASCII digits
    const d = Number(a);
    check('P6 Devanagari digit == ASCII digit', P.parseSpoken(DEV[d], menu).key === P.parseSpoken(String(d), menu).key, { dev: DEV[d], ascii: String(d), devKey: P.parseSpoken(DEV[d], menu).key });
    check('P6 Odia digit == ASCII digit', P.parseSpoken(ODIA[d], menu).key === P.parseSpoken(String(d), menu).key, { odia: ODIA[d] });
}
// P7: yes/no menu with two "Yes" options refuses "haan"; "haan" on a language menu is refused
check('P7 two Yes options: "haan" refused', P.parseSpoken('haan', [{ key: '1', label: 'Yes, share' }, { key: '2', label: 'Yes, full detail' }, { key: '3', label: 'No' }]).key === null, {});
check('P7 "haan" on language menu refused', P.parseSpoken('haan', [{ key: '1', label: 'Hindi' }, { key: '2', label: 'Odia' }]).key === null, {});

console.log(`Parser property tests (seed ${process.env.SEED ?? 20261205}, ${N} generated cases x 8 properties): ${pass} passed, ${fail} failed`);
for (const [k, v] of Object.entries(fails)) console.log('FAIL', k, '\n   e.g.', JSON.stringify(v).slice(0, 300));
process.exit(fail ? 1 : 0);
