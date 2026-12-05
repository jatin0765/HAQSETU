import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import { CaseRecord } from '../domain/types';

export default function CaseTimelineView({ caseRecord }: { caseRecord: CaseRecord }) {
    const { theme } = useDemoState();
    const p = getPalette(theme);

    const styles: Record<string, React.CSSProperties> = {
        wrap: { backgroundColor: p.cardBg, border: `1px solid ${p.border}`, borderRadius: '10px', padding: '14px 16px' },
        title: { fontSize: '13.5px', fontWeight: 700, color: p.text, margin: '0 0 8px' },
        entry: { display: 'flex', gap: '10px', padding: '6px 0', borderBottom: `1px solid ${p.border}`, fontSize: '12px' },
        time: { color: p.textFaint, minWidth: '140px', fontFamily: 'monospace' },
        actor: { color: p.accent, fontWeight: 700, minWidth: '110px' },
        note: { color: p.text, flex: 1 },
        closureBanner: { fontSize: '12px', color: p.successText, backgroundColor: p.successBg, borderRadius: '6px', padding: '8px 10px', marginTop: '8px' },
    };

    return (
        <div style={styles.wrap}>
            <h3 style={styles.title}>Case timeline — {caseRecord.caseId}</h3>
            {caseRecord.timeline.map((entry, i) => (
                <div key={i} style={styles.entry}>
                    <span style={styles.time}>{new Date(entry.atIso).toLocaleString()}</span>
                    <span style={styles.actor}>{entry.actor}</span>
                    <span style={styles.note}>{entry.action} — {entry.note}</span>
                </div>
            ))}
            {caseRecord.status === 'CLOSED' && caseRecord.closureOutcome && (
                <div style={styles.closureBanner}>Closed with documented outcome: {caseRecord.closureOutcome}</div>
            )}
        </div>
    );
}
