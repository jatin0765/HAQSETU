// D1 — Speech measurement kit. Records real spoken samples through the same recogniser the call uses and
// scores them: word error rate, "did HAQSETU pick the right key", and how fast (speech start -> first usable
// partial word, and -> final transcript). Shows "no data yet" until someone records. Nothing is invented.
import { useEffect, useRef, useState } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import StatusTag from './StatusTag';
import { listenOnce, asrSupported, type ListenHandle } from '../input/asr';
import { EVAL_SET, scoreSample, summarise, toCsv, partialUsable, type Condition, type EvalItem, type EvalResult, type Lang } from '../domain/speechEval';

const STORE_KEY = 'haqsetu-speech-eval-v1';
const load = (): EvalResult[] => { try { return JSON.parse(window.localStorage.getItem(STORE_KEY) ?? '[]'); } catch { return []; } };
const save = (rs: EvalResult[]) => { try { window.localStorage.setItem(STORE_KEY, JSON.stringify(rs)); } catch { /* shown as unsaved below */ } };
const pct = (x: number) => `${Math.round(x * 100)}%`;

export default function SpeechLab() {
    const { theme, logAudit } = useDemoState();
    const p = getPalette(theme);
    const [results, setResults] = useState<EvalResult[]>(load);
    const [lang, setLang] = useState<Lang>('hi');
    const [condition, setCondition] = useState<Condition>('quiet');
    const [idx, setIdx] = useState<number | null>(null);
    const [partial, setPartial] = useState('');
    const [last, setLast] = useState<EvalResult | null>(null);
    const [msg, setMsg] = useState('');
    const h = useRef<ListenHandle | null>(null);
    const items = EVAL_SET.filter((i) => i.lang === lang);
    useEffect(() => () => h.current?.abort(), []);

    function record(item: EvalItem, i: number) {
        setIdx(i); setPartial(''); setLast(null); setMsg('');
        let t0: number | null = null;
        let partialMs: number | null = null;
        let recogniser = item.lang === 'or' ? 'or-IN' : 'hi-IN';
        let done = false;
        h.current = listenOnce(item.lang, {
            onSpeechStart: () => { t0 = performance.now(); },
            onFallback: (_f, to) => { recogniser = `${to} (fallback)`; },
            onInterim: (t) => {
                setPartial(t);
                if (partialMs == null && t0 != null && partialUsable(item, t)) partialMs = Math.round(performance.now() - t0);
            },
            onFinal: (alts) => {
                if (done) return;
                done = true;
                const hyp = alts[0]?.text ?? '';
                const finalMs = t0 != null ? Math.round(performance.now() - t0) : null;
                const r = scoreSample(item, hyp, condition, { finalMs, partialMs }, recogniser, typeof alts[0]?.confidence === 'number' ? alts[0].confidence : null);
                const next = [r, ...results];
                setResults(next); save(next); setLast(r);
                void logAudit('system', 'SPEECH_EVAL_SAMPLE', 'D1_MEASUREMENT', `Speech test ${item.id} (${condition}, ${recogniser}): key ${r.keyOk ? 'correct' : 'wrong'}, WER ${r.wer.toFixed(2)}. Transcript kept in this browser only; no audio stored.`);
                setIdx(i + 1 < items.length ? i + 1 : null);
            },
            onError: (code) => { if (code !== 'aborted') { done = true; setMsg(`Recogniser error: ${code}. ${code === 'not-allowed' ? 'Allow the microphone.' : code === 'network' ? 'Needs internet.' : 'Try again.'}`); setIdx(i); } },
            onEnd: () => { if (!done) setMsg('Nothing heard — press Record again.'); },
        });
    }

    const groups: { key: string; lang: Lang; condition: Condition; rs: EvalResult[] }[] = [];
    for (const r of results) {
        const k = `${r.lang}|${r.condition}`;
        let g = groups.find((x) => x.key === k);
        if (!g) { g = { key: k, lang: r.lang, condition: r.condition, rs: [] }; groups.push(g); }
        g.rs.push(r);
    }

    function exportCsv() {
        const blob = new Blob([toCsv(results)], { type: 'text/csv' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `haqsetu-speech-eval-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
    }

    const card: React.CSSProperties = { backgroundColor: p.cardBg, border: `1px solid ${p.border}`, borderRadius: 12, padding: '14px 16px' };
    const btn = (primary = false): React.CSSProperties => ({ padding: '9px 14px', borderRadius: 8, border: primary ? 'none' : `1px solid ${p.border}`, backgroundColor: primary ? p.accent : 'transparent', color: primary ? p.accentText : p.text, fontWeight: 700, fontSize: '13px', cursor: 'pointer' });
    const current = idx != null ? items[idx] : null;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
                <h2 style={{ fontSize: '18px', margin: 0, color: p.text }}>Speech test <span style={{ fontWeight: 500, color: p.textMuted }}>· D1 measurement kit</span></h2>
                <p style={{ fontSize: '13px', color: p.textMuted, lineHeight: 1.6, margin: '6px 0 0', maxWidth: 780 }}>
                    Speak each prompt and the kit scores what the recogniser heard: <b>word error rate</b>, whether HAQSETU's parser picked the <b>right key</b>, and
                    <b> how fast</b> (speech start to the first usable partial word, which the call acts on, and to the final transcript). <StatusTag kind="BUILT" /> harness ·
                    results are <b>not verified</b> until real samples are recorded. Browser microphone, not an 8 kHz phone line; use <code>tools/speech_eval/score.py</code> for phone recordings and other recognisers.
                </p>
            </div>

            <div style={{ ...card, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
                <label style={{ fontSize: '12.5px', color: p.textMuted }}>Language
                    <select value={lang} onChange={(e) => { setLang(e.target.value as Lang); setIdx(null); }} style={{ display: 'block', marginTop: 3, padding: '7px 9px', borderRadius: 8, border: `1px solid ${p.border}`, backgroundColor: p.cardBg, color: p.text }}>
                        <option value="hi">Hindi ({EVAL_SET.filter((i) => i.lang === 'hi').length} prompts)</option>
                        <option value="or">Odia, experimental ({EVAL_SET.filter((i) => i.lang === 'or').length} prompts)</option>
                    </select>
                </label>
                <label style={{ fontSize: '12.5px', color: p.textMuted }}>Condition
                    <select value={condition} onChange={(e) => setCondition(e.target.value as Condition)} style={{ display: 'block', marginTop: 3, padding: '7px 9px', borderRadius: 8, border: `1px solid ${p.border}`, backgroundColor: p.cardBg, color: p.text }}>
                        <option value="quiet">Quiet room</option>
                        <option value="noisy">Noisy (fan / TV / outdoors)</option>
                        <option value="speakerphone">Phone on speaker</option>
                    </select>
                </label>
                <button style={btn(true)} disabled={!asrSupported()} onClick={() => record(items[idx ?? 0], idx ?? 0)}>{idx == null ? '● Start the set' : '● Record'}</button>
                <button style={btn()} onClick={() => { h.current?.abort(); setIdx(idx != null && idx + 1 < items.length ? idx + 1 : null); }}>Skip</button>
                <button style={btn()} onClick={exportCsv} disabled={!results.length}>Export CSV</button>
                <button style={btn()} onClick={() => { setResults([]); save([]); setLast(null); }} disabled={!results.length}>Clear results</button>
                {!asrSupported() && <span style={{ fontSize: '12.5px', color: p.dangerText }}>No speech recognition in this browser (use Chrome or Edge).</span>}
            </div>

            {current && (
                <div style={{ ...card, borderColor: p.accent }}>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: p.accent }}>PROMPT {(idx ?? 0) + 1} / {items.length} · menu {current.menu} · expected key {current.expect}</div>
                    <div style={{ fontSize: '28px', fontWeight: 800, color: p.text, margin: '6px 0 2px' }}>{current.ref}</div>
                    <div style={{ fontSize: '15px', color: p.textMuted }}>say: “{current.roman}”</div>
                    <div aria-live="polite" style={{ fontSize: '14px', color: p.text, minHeight: 22, marginTop: 8 }}>{partial ? `heard: ${partial}` : ''}</div>
                </div>
            )}
            {msg && <div role="alert" style={{ fontSize: '13px', color: p.dangerText, backgroundColor: p.dangerBg, padding: '8px 10px', borderRadius: 8 }}>{msg}</div>}
            {last && (
                <div role="status" style={{ fontSize: '13px', color: last.keyOk ? p.successText : p.dangerText, backgroundColor: last.keyOk ? p.successBg : p.dangerBg, padding: '8px 10px', borderRadius: 8 }}>
                    {last.keyOk ? '✓ right key' : `✗ wrong key (got ${last.gotKey ?? 'none'})`} · heard “{last.hyp}” · WER {last.wer.toFixed(2)}
                    {last.partialMs != null && ` · usable after ${last.partialMs} ms`}{last.finalMs != null && ` · final after ${last.finalMs} ms`} · {last.recogniser}
                </div>
            )}

            <div style={card}>
                <h3 style={{ margin: '0 0 8px', fontSize: '15px', color: p.text }}>Results <span style={{ fontWeight: 500, color: p.textMuted }}>(this browser only)</span></h3>
                {!groups.length ? (
                    <p style={{ fontSize: '13px', color: p.textMuted, margin: 0 }}>No data yet. Nothing here is a claim until samples are recorded.</p>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ borderCollapse: 'collapse', fontSize: '13px', minWidth: 560, width: '100%' }}>
                            <thead><tr style={{ textAlign: 'left', color: p.textMuted }}>
                                {['Language', 'Condition', 'Samples', 'Right key', 'Mean WER', 'Median: first usable word', 'Median: final transcript'].map((t) => <th key={t} style={{ padding: '6px 8px', borderBottom: `1px solid ${p.border}` }}>{t}</th>)}
                            </tr></thead>
                            <tbody>
                                {groups.map((g) => { const s = summarise(g.rs); return (
                                    <tr key={g.key} style={{ color: p.text }}>
                                        <td style={{ padding: '6px 8px' }}>{g.lang === 'hi' ? 'Hindi' : 'Odia (exp.)'}</td>
                                        <td style={{ padding: '6px 8px' }}>{g.condition}</td>
                                        <td style={{ padding: '6px 8px' }}>{s.n}</td>
                                        <td style={{ padding: '6px 8px', fontWeight: 700 }}>{pct(s.keyRate)}</td>
                                        <td style={{ padding: '6px 8px' }}>{s.meanWer.toFixed(2)}</td>
                                        <td style={{ padding: '6px 8px' }}>{s.medianPartialMs != null ? `${s.medianPartialMs} ms` : '—'}</td>
                                        <td style={{ padding: '6px 8px' }}>{s.medianFinalMs != null ? `${s.medianFinalMs} ms` : '—'}</td>
                                    </tr>
                                ); })}
                            </tbody>
                        </table>
                        {results.length < 30 && <p style={{ fontSize: '12px', color: p.textFaint, margin: '8px 0 0' }}>Fewer than 30 samples: treat these as a smoke test, not an accuracy figure. Team voices in a quiet room overstate field accuracy.</p>}
                    </div>
                )}
            </div>
        </div>
    );
}
