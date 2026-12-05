import { useDemoState } from './DemoState';
import { getPalette } from './theme';

export type Maturity = 'BUILT' | 'SIMULATED' | 'DESIGNED';

/** One small badge used everywhere, so the app, the docs and the deck say the same thing about
 *  what is real: BUILT = running code you can test, SIMULATED = works on mock/demo data,
 *  DESIGNED = specified but not wired in this build. */
export default function StatusTag({ kind, note }: { kind: Maturity; note?: string }) {
    const { theme } = useDemoState();
    const p = getPalette(theme);
    const c =
        kind === 'BUILT'
            ? { bg: p.successBg, fg: p.successText }
            : kind === 'SIMULATED'
              ? { bg: p.infoBg, fg: p.infoText }
              : { bg: p.accent + '33', fg: p.text };
    return (
        <span
            title={note}
            style={{
                display: 'inline-block',
                fontSize: '12px',
                fontWeight: 700,
                letterSpacing: '0.3px',
                padding: '1px 7px',
                borderRadius: '999px',
                backgroundColor: c.bg,
                color: c.fg,
                whiteSpace: 'nowrap',
                verticalAlign: 'middle',
            }}
        >
            {kind}
        </span>
    );
}
