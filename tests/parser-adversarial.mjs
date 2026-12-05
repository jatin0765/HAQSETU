// Adversarial reject set: utterances that contain a number word but are NOT an answer.
// The parser must refuse them (key === null) so the call re-asks instead of acting.
// Measured on WRITTEN transcripts only; recogniser error is NOT measured here.
import { build } from 'esbuild';
const out = await build({ stdin: { contents: "export * from './src/input/numberParser';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const P = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));

const YESNO = [{ key: '1', label: 'Haan' }, { key: '2', label: 'Nahi' }];
const CAUSE = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => ({ key: String(k), label: `Option ${k}` }));
const UNITS = ['minute', 'minat', 'second', 'ghante', 'ghanta', 'baat', 'sau', 'hazaar', 'hazar', 'lakh', 'rupaye', 'rupaiya', 'khet', 'acre', 'ekad', 'bigha', 'kilo', 'quintal', 'bori', 'baar', 'log', 'beta', 'bete', 'saal', 'mahina', 'hafte'];
const NUMS = ['ek', 'do', 'teen', 'char', 'paanch', 'chhah', 'saat', 'aath'];
const FRAMES = [(n, u) => `${n} ${u} ruko`, (n, u) => `mere paas ${n} ${u} hai`, (n, u) => `${n} ${u} pehle ki baat hai`, (n, u) => `bas ${n} ${u}`];
const reject = [];
for (const n of NUMS) for (const u of UNITS) reject.push(FRAMES[(n.length + u.length) % FRAMES.length](n, u));
// a few hand-written ones
reject.push('ek minute ruko', 'ek baat batao', 'do minute baad call karo', 'mere do khet hain', 'teen sau rupaye lage', 'paanch hazaar ka nuksan', 'ek baar phir se', 'char log the');

let fa = 0; const examples = [];
for (const u of reject) {
    for (const [name, menu] of [['yes/no', YESNO], ['cause 1-8', CAUSE]]) {
        const r = P.parseSpoken(u, menu);
        if (r.key !== null) { fa++; if (examples.length < 8) examples.push(`${name}: "${u}" -> ${r.key}`); }
    }
}
const total = reject.length * 2;
console.log(`Adversarial reject set: ${reject.length} utterances x 2 menus = ${total} trials; false accepts ${fa} (${(100 * fa / total).toFixed(1)}%) [written transcripts only]`);
for (const e of examples) console.log('  FA', e);
// Mixed yes/no + number: the words and the number must agree, otherwise re-ask (consent must be unambiguous).
const CONSENT = [{ key: '1', label: 'Yes, consent' }, { key: '2', label: 'No (ends call)' }];
const MIXED = [
    ['nahi ek', CONSENT, null], ['ek nahi', CONSENT, null], ['nahi nahi ek', CONSENT, null], ['haan do', CONSENT, null],
    ['theek hai do', CONSENT, null], ['haan nahi ek', CONSENT, null],
    ['nahi do', CONSENT, '2'], ['haan ek', CONSENT, '1'], ['ji ek', CONSENT, '1'],
    ['nahi ek', CAUSE, null], ['haan do', CAUSE, '2'], ['ji paanch', CAUSE, '5'],
];
let mixedBad = 0;
for (const [t, menu, want] of MIXED) { const got = P.parseSpoken(t, menu).key; if (got !== want) { mixedBad++; console.log(`  MIXED FAIL "${t}" on ${menu === CONSENT ? 'consent' : 'cause'}: got ${got}, want ${want}`); } }
console.log(`Mixed yes/no + number: ${MIXED.length - mixedBad}/${MIXED.length} correct`);
// Positive control: plain answers must still work
const ok = ['ek', 'do', 'haan', 'nahi', '1', '२', 'ek ek'].map((t) => [t, P.parseSpoken(t, YESNO).key]);
console.log('Positive control:', JSON.stringify(ok));
const controlsOk = ok.every(([t, k]) => k !== null);
process.exit(fa === 0 && controlsOk && mixedBad === 0 ? 0 : 1);
