// Demo clock: the Deadline Guardian works on real elapsed hours, which a judge cannot wait for. This bar adds hours to "now"
// so the 30 / 36 / 48 / 60 / 72 h steps can be watched firing. It changes only the clock the app reads - never a stored time.
import { useState } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';

export default function DemoClockBar() {
    const { theme, clockOffsetHours, setClockOffsetHours, nowMs } = useDemoState();
    const p = getPalette(theme);
    const [arm, setArm] = useState(false);
    const resetAll = () => { try { Object.keys(window.localStorage).filter((k) => k.startsWith('haqsetu:')).forEach((k) => window.localStorage.removeItem(k)); } catch { /* storage unavailable */ } window.location.reload(); };
    const btn: React.CSSProperties = { fontSize: '12px', padding: '5px 10px', borderRadius: '6px', border: `1px solid ${p.borderStrong}`, backgroundColor: 'transparent', color: p.text, cursor: 'pointer', fontWeight: 600 };
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', padding: '8px 12px', marginBottom: 0, borderRadius: '8px', border: `1px dashed ${clockOffsetHours ? p.accent : p.borderStrong}`, backgroundColor: clockOffsetHours ? p.accent + '1f' : p.cardBg, fontSize: '12.5px', color: p.text }}>
            <strong title="Fast-forward to watch the Deadline Guardian fire its 30 / 36 / 48 / 60 / 72 h steps">Demo clock</strong>
            <span style={{ color: p.textMuted }}>{clockOffsetHours ? `+${clockOffsetHours} h ahead · ${new Date(nowMs()).toLocaleString()}` : 'real time'}</span>
            {[6, 12, 24].map((h) => <button key={h} style={btn} onClick={() => setClockOffsetHours(clockOffsetHours + h)}>+{h} h</button>)}
            <button style={btn} onClick={() => setClockOffsetHours(0)} disabled={!clockOffsetHours}>Reset clock</button>
            <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                {!arm ? <button style={btn} onClick={() => setArm(true)}>↺ Reset demo data</button> : <>
                    <span style={{ color: p.textMuted }}>Clear demo cases, consent and logs?</span>
                    <button style={{ ...btn, borderColor: p.danger, color: p.dangerText }} onClick={resetAll}>Yes, reset</button>
                    <button style={btn} onClick={() => setArm(false)}>Cancel</button>
                </>}
            </span>
        </div>
    );
}
