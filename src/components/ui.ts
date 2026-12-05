// Small shared style kit for the newer tabs (keeps them visually consistent with the rest of the app without repeating ~40 lines each).
import { Palette } from './theme';

export function kit(p: Palette): Record<string, React.CSSProperties> {
    return {
        wrap: { display: 'flex', flexDirection: 'column', gap: '16px' },
        h2: { fontSize: '18px', fontWeight: 700, margin: 0, color: p.text },
        h3: { fontSize: '14.5px', fontWeight: 700, margin: '0 0 6px', color: p.text },
        intro: { fontSize: '13px', color: p.textMuted, lineHeight: 1.6, margin: 0, maxWidth: '820px' },
        card: { backgroundColor: p.cardBg, border: `1px solid ${p.border}`, borderRadius: '10px', padding: '16px 18px' },
        grid2: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '14px', alignItems: 'start' },
        btn: { fontSize: '12.5px', padding: '8px 13px', borderRadius: '7px', border: `1px solid ${p.borderStrong}`, backgroundColor: 'transparent', color: p.text, cursor: 'pointer', fontWeight: 600 },
        btnPrimary: { fontSize: '12.5px', padding: '8px 14px', borderRadius: '7px', border: `1px solid ${p.accent}`, backgroundColor: p.accent, color: p.accentText, cursor: 'pointer', fontWeight: 700 },
        btnOff: { fontSize: '12.5px', padding: '8px 13px', borderRadius: '7px', border: `1px solid ${p.border}`, backgroundColor: 'transparent', color: p.textFaint, cursor: 'not-allowed', fontWeight: 600 },
        input: { padding: '8px 10px', borderRadius: '7px', border: `1px solid ${p.borderStrong}`, backgroundColor: p.cardBg, color: p.text, fontSize: '13px', maxWidth: '100%' },
        note: { fontSize: '12px', color: p.textFaint, lineHeight: 1.5, margin: 0 },
        small: { fontSize: '12.5px', color: p.textMuted, lineHeight: 1.55, margin: 0 },
        table: { width: '100%', borderCollapse: 'collapse' },
        th: { textAlign: 'left', fontSize: '12px', color: p.textFaint, fontWeight: 700, padding: '8px 10px', borderBottom: `1px solid ${p.border}`, whiteSpace: 'nowrap' },
        td: { fontSize: '12.5px', padding: '8px 10px', borderBottom: `1px solid ${p.border}`, color: p.text, verticalAlign: 'top' },
        scroll: { overflowX: 'auto', border: `1px solid ${p.border}`, borderRadius: '10px', backgroundColor: p.cardBg },
        ok: { fontSize: '12.5px', fontWeight: 600, padding: '8px 11px', borderRadius: '8px', backgroundColor: p.successBg, color: p.successText },
        bad: { fontSize: '12.5px', fontWeight: 600, padding: '8px 11px', borderRadius: '8px', backgroundColor: p.dangerBg, color: p.dangerText },
        info: { fontSize: '12.5px', padding: '8px 11px', borderRadius: '8px', backgroundColor: p.infoBg, color: p.infoText, lineHeight: 1.5 },
    };
}
