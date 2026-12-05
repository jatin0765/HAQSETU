import { evaluateIntent } from '../domain/evaluate';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import { kit } from './ui';

export default function IntentEvalPanel() {
    const { theme } = useDemoState();
    const p = getPalette(theme);
    const k = kit(p);
    const sets = [['Dev half (used to list words)', evaluateIntent('dev')], ['Other half', evaluateIntent('held')]] as const;
    const errors = evaluateIntent().errors;
    const pct = (a: number, b: number) => `${a}/${b} (${Math.round((a / b) * 100)}%)`;
    return (
        <div style={{ ...k.card, marginTop: '16px' }}>
            <h3 style={k.h3}>Intent rules evaluation (text only)</h3>
            <p style={k.note}>100 synthetic sentences written by an AI assistant, not farmer data. The same author wrote both halves and the word lists, so this is not an independent test. Speech recognition accuracy is not measured.</p>
            <div style={k.scroll}><table style={k.table}>
                <thead><tr><th style={k.th}>Set</th><th style={k.th}>Peril right</th><th style={k.th}>Day right</th><th style={k.th}>Sent to a person</th><th style={k.th}>Wrong peril</th></tr></thead>
                <tbody>{sets.map(([n, r]) => <tr key={n}><td style={k.td}>{n}</td><td style={k.td}>{pct(r.perilOk, r.total)}</td><td style={k.td}>{pct(r.dayOk, r.total)}</td><td style={k.td}>{r.toHuman}</td><td style={k.td}>{r.wrongPeril}</td></tr>)}</tbody>
            </table></div>
            <details style={{ marginTop: '8px' }}><summary style={k.small}>All errors ({errors.length})</summary>
                {errors.map((e) => <div key={e.text} style={k.note}>{e.text} — expected {e.peril}/{e.daysAgo ?? '?'}, got {e.got.peril}/{e.got.daysAgo ?? '?'}</div>)}
            </details>
        </div>
    );
}
