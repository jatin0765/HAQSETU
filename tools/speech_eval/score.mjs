// Offline scorer for D1. Scores transcripts from ANY recogniser (Bhashini, AI4Bharat IndicConformer,
// Whisper, the browser) against the reference, with the SAME parser the HAQSETU call uses.
//   node tools/speech_eval/score.mjs transcripts.csv [scored.csv]        (Node 18+, no install)
// Input CSV columns: id,lang,condition,recogniser,reference,menu,expected_key,hypothesis[,confidence]
// or a SpeechLab export (Team tools → Speech test → Download CSV), which is already scored and has a confidence column.
//   menu = LANG | YESNO | CAUSE | WHEN | PLOT  (defined in src/domain/speechEval.ts)
// Get the hypotheses by running each recogniser on your own recordings (ideally 8 kHz phone audio).
// This script calls no recogniser and ships no results.
import fs from 'node:fs';
import { scoreSample, MENUS } from './speechEval.bundle.mjs';

function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
        else if (c === '"') q = true;
        else if (c === ',') { row.push(cell); cell = ''; }
        else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; }
        else cell += c;
    }
    row.push(cell); if (row.some((x) => x !== '')) rows.push(row);
    const [head, ...body] = rows;
    return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

const args = process.argv.slice(2);
const save = args.includes('--save');
const [input, output] = args.filter((a) => a !== '--save');
if (!input) { console.error('usage: node tools/speech_eval/score.mjs transcripts.csv [scored.csv]'); process.exit(1); }
const rows = parseCsv(fs.readFileSync(input, 'utf8'));
const conf = (r) => (r.confidence !== undefined && r.confidence !== '' && !Number.isNaN(Number(r.confidence)) ? Number(r.confidence) : null);
const scored = rows.map((r) => {
    // A SpeechLab export (columns heard, wer, key_ok) is already scored in the browser: use it as it is.
    if (!r.menu && r.key_ok !== undefined) return { ...r, wer: Number(r.wer), key_ok: r.key_ok === 'true', confidence: conf(r) };
    if (!MENUS[r.menu]) throw new Error(`row ${r.id}: unknown menu "${r.menu}" (use ${Object.keys(MENUS).join(', ')})`);
    const s = scoreSample({ id: r.id, lang: r.lang, menu: r.menu, ref: r.reference, roman: '', expect: r.expected_key }, r.hypothesis, r.condition, { finalMs: null, partialMs: null }, r.recogniser, conf(r));
    return { ...r, wer: s.wer, got_key: s.gotKey ?? '', key_ok: s.keyOk, confidence: conf(r) };
});
// Right-key rate per confidence bucket, and recommended thresholds (only from rows that carry a confidence).
const withConf = scored.filter((x) => x.confidence != null);
const EDGES = [0, 0.5, 0.7, 0.85, 0.95, 1.0001];
const buckets = EDGES.slice(0, -1).map((lo, i) => {
    const hi = EDGES[i + 1];
    const g = withConf.filter((x) => x.confidence >= lo && x.confidence < hi);
    return { range: `${lo.toFixed(2)}–${Math.min(hi, 1).toFixed(2)}`, n: g.length, rightKey: g.length ? +(g.filter((x) => x.key_ok).length / g.length).toFixed(3) : 0 };
});
function lowestWithRate(rate) {
    const cs = [...new Set(withConf.map((x) => x.confidence))].sort((a, b) => a - b);
    for (const c of cs) {
        const g = withConf.filter((x) => x.confidence >= c);
        if (g.length >= 5 && g.filter((x) => x.key_ok).length / g.length >= rate) return +c.toFixed(2);
    }
    return null;
}
const thresholds = { high: lowestWithRate(0.95), low: lowestWithRate(0.7) };
if (withConf.length) {
    console.log('\nconfidence bucket'.padEnd(20), 'n'.padStart(4), 'right key'.padStart(10));
    for (const b of buckets) console.log(b.range.padEnd(19), String(b.n).padStart(4), `${(b.rightKey * 100).toFixed(0)}%`.padStart(10));
    console.log('recommended thresholds:', thresholds, '(lowest confidence with right-key rate >= 95% / >= 70%, at least 5 samples above it)');
} else console.log('\nNo confidence column: thresholds cannot be recommended (the app keeps its provisional defaults).');
const groups = new Map();
for (const s of scored) { const k = `${s.recogniser} | ${s.lang} | ${s.condition}`; groups.set(k, [...(groups.get(k) ?? []), s]); }
console.log('recogniser | lang | condition'.padEnd(46), 'n'.padStart(4), 'right key'.padStart(10), 'mean WER'.padStart(9));
for (const [k, g] of [...groups].sort()) {
    const key = g.filter((x) => x.key_ok).length / g.length;
    const wer = g.reduce((a, x) => a + x.wer, 0) / g.length;
    console.log(k.padEnd(46), String(g.length).padStart(4), `${(key * 100).toFixed(0)}%`.padStart(10), wer.toFixed(2).padStart(9));
}
if (scored.length < 30) console.log(`\nNote: ${scored.length} samples — a smoke test, not an accuracy figure.`);
if (save) {
    // Summary for the app's "Where AI is" panel (embedded by build.mjs). Refuses example/placeholder rows.
    if (scored.some((s) => /example|placeholder|not-a-result/i.test(`${s.recogniser} ${s.id}`))) {
        console.error('--save refused: the input contains example rows; record real samples first.'); process.exit(2);
    }
    const n = scored.length;
    const summary = { n, meanWer: +(scored.reduce((a, x) => a + x.wer, 0) / n).toFixed(3), rightKey: +(scored.filter((x) => x.key_ok).length / n).toFixed(3), recognisers: [...new Set(scored.map((s) => s.recogniser))], date: new Date().toISOString().slice(0, 10), source: input, buckets, thresholds: withConf.length ? thresholds : { high: null, low: null } };
    fs.writeFileSync(new URL('./results.json', import.meta.url), JSON.stringify(summary, null, 2));
    console.log('wrote tools/speech_eval/results.json', summary);
}
if (output) {
    const cols = [...Object.keys(rows[0] ?? {}), 'wer', 'got_key', 'key_ok'];
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    fs.writeFileSync(output, [cols.join(','), ...scored.map((s) => cols.map((c) => q(c === 'wer' ? s.wer.toFixed(3) : s[c])).join(','))].join('\n'));
    console.log(`wrote ${output}`);
}
