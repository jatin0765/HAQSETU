import { useState } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import { verifyChain } from './auditLog';

export default function AuditLogViewer() {
    const { auditChain, theme, auditLoaded } = useDemoState();
    const p = getPalette(theme);
    const [verifyResult, setVerifyResult] = useState<{ valid: boolean; brokenAtSeq: number | null } | null>(null);
    const [verifying, setVerifying] = useState(false);
    const [tamperedSeq, setTamperedSeq] = useState<number | null>(null);

    const styles: Record<string, React.CSSProperties> = {
        wrap: { backgroundColor: p.cardBg, border: `1px solid ${p.border}`, borderRadius: '10px', padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '12px' },
        headerRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '8px' },
        title: { fontSize: '14px', fontWeight: 700, color: p.text, margin: 0 },
        sub: { fontSize: '12px', color: p.textFaint, margin: 0, maxWidth: '560px', lineHeight: 1.5 },
        verifyBtn: {
            fontSize: '12px',
            padding: '7px 12px',
            borderRadius: '7px',
            border: `1px solid ${p.borderStrong}`,
            backgroundColor: 'transparent',
            color: p.text,
            cursor: 'pointer',
            fontWeight: 600,
        },
        tamperBtn: {
            fontSize: '12px',
            padding: '5px 9px',
            borderRadius: '6px',
            border: `1px solid ${p.danger}`,
            backgroundColor: 'transparent',
            color: p.danger,
            cursor: 'pointer',
            fontWeight: 600,
        },
        table: { width: '100%', borderCollapse: 'collapse', fontFamily: 'monospace' },
        th: { textAlign: 'left', fontSize: '12px', color: p.textFaint, fontWeight: 700, padding: '6px 8px', borderBottom: `1px solid ${p.border}` },
        td: { fontSize: '12px', padding: '6px 8px', borderBottom: `1px solid ${p.border}`, color: p.text, verticalAlign: 'top' },
        hashCell: { fontSize: '12px', color: p.textMuted },
        boardWrap: { overflowX: 'auto', border: `1px solid ${p.border}`, borderRadius: '8px', maxHeight: '320px', overflowY: 'auto' },
        emptyNote: { fontSize: '12.5px', color: p.textFaint, fontStyle: 'italic' },
        brokenRow: { backgroundColor: p.dangerBg },
    };

    function resultStyle(valid: boolean): React.CSSProperties {
        return {
            fontSize: '12.5px',
            fontWeight: 700,
            padding: '8px 12px',
            borderRadius: '8px',
            backgroundColor: valid ? p.successBg : p.dangerBg,
            color: valid ? p.successText : p.dangerText,
        };
    }

    async function handleVerify() {
        setVerifying(true);
        const result = await verifyChain(auditChain);
        setVerifyResult(result);
        setVerifying(false);
    }

    function simulateTamper() {
        if (auditChain.length === 0) return;
        // We don't actually mutate stored state (that would corrupt the real demo log) —
        // instead we show what detection would report if entry 1's detail were edited after the fact,
        // by recomputing against a deliberately altered copy.
        setTamperedSeq(auditChain[0].seq);
    }

    async function verifyWithTamper() {
        if (tamperedSeq === null) return;
        const tampered = auditChain.map((e) =>
            e.seq === tamperedSeq ? { ...e, detail: e.detail + ' [ALTERED AFTER THE FACT]' } : e,
        );
        const result = await verifyChain(tampered);
        setVerifyResult(result);
    }

    return (
        <div style={styles.wrap}>
            <div style={styles.headerRow}>
                <div>
                    <h3 style={styles.title}>Hash-chained audit log</h3>
                    <p style={styles.sub}>
                        Every officer action appends an entry whose hash depends on the previous entry's hash (SHA-256,
                        computed in-browser). Stored in this browser so it survives a refresh. Verify recomputes every
                        link; a broken link means something was altered after the fact.
                    </p>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button style={styles.verifyBtn} onClick={handleVerify} disabled={verifying}>
                        {verifying ? 'Verifying…' : 'Verify chain integrity'}
                    </button>
                    {auditChain.length > 0 && (
                        <button style={styles.tamperBtn} onClick={() => { simulateTamper(); }}>
                            Simulate tamper on entry #1
                        </button>
                    )}
                    {tamperedSeq !== null && (
                        <button style={styles.verifyBtn} onClick={verifyWithTamper}>
                            Verify tampered copy
                        </button>
                    )}
                </div>
            </div>

            {verifyResult && (
                <div style={resultStyle(verifyResult.valid)}>
                    {verifyResult.valid
                        ? '✓ Chain intact — every hash matches its recomputed value.'
                        : `✗ Chain broken at entry #${verifyResult.brokenAtSeq} — recomputed hash does not match. This is what a tampered or corrupted log looks like.`}
                </div>
            )}

            {!auditLoaded ? (
                <p style={styles.emptyNote}>Loading persisted audit log…</p>
            ) : auditChain.length === 0 ? (
                <p style={styles.emptyNote}>No actions logged yet this session. Mark a case reviewed, escalate one, or request a CSC visit above to append an entry.</p>
            ) : (
                <div style={styles.boardWrap}>
                    <table style={styles.table}>
                        <thead>
                            <tr>
                                <th style={styles.th}>#</th>
                                <th style={styles.th}>Time</th>
                                <th style={styles.th}>Actor</th>
                                <th style={styles.th}>Action</th>
                                <th style={styles.th}>Reason code</th>
                                <th style={styles.th}>Detail</th>
                                <th style={styles.th}>Hash</th>
                            </tr>
                        </thead>
                        <tbody>
                            {auditChain.slice().reverse().map((e) => (
                                <tr key={e.seq}>
                                    <td style={styles.td}>{e.seq}</td>
                                    <td style={styles.td}>{new Date(e.timestamp).toLocaleTimeString()}</td>
                                    <td style={styles.td}>{e.actor}</td>
                                    <td style={styles.td}>{e.action}</td>
                                    <td style={styles.td}>{e.reasonCode}</td>
                                    <td style={styles.td}>{e.detail}</td>
                                    <td style={{ ...styles.td, ...styles.hashCell }}>{e.hash.slice(0, 12)}…</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
