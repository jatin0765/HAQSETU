import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import { t } from './i18n';

interface PhoneShellProps {
    children: React.ReactNode;
}

/** A realistic phone frame: rounded aluminum-style body, side buttons, camera notch
 * with a speaker slit, a proper status bar (time, signal bars, battery glyph), and a
 * home indicator — not just a dark rounded box. Shared by every call flow so the
 * phone itself only needs to be built well once. */
export default function PhoneShell({ children }: PhoneShellProps) {
    const { theme, uiLanguage } = useDemoState();
    const p = getPalette(theme);
    const strings = t(uiLanguage);
    const now = new Date();
    const timeLabel = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

    const styles: Record<string, React.CSSProperties> = {
        frameOuter: {
            position: 'relative',
            backgroundColor: theme === 'light' ? '#0a0d1a' : '#000000',
            borderRadius: '42px',
            padding: '12px',
            boxShadow: theme === 'light'
                ? '0 18px 40px rgba(10,13,26,0.35), inset 0 0 0 1px rgba(255,255,255,0.06)'
                : '0 18px 40px rgba(0,0,0,0.65), inset 0 0 0 1px rgba(255,255,255,0.04)',
            maxWidth: '340px',
            margin: '0 auto',
        },
        sideButtonLeft: {
            position: 'absolute', left: '-3px', top: '110px', width: '3px', height: '46px',
            backgroundColor: '#1a1d2c', borderRadius: '2px 0 0 2px',
        },
        sideButtonRight1: {
            position: 'absolute', right: '-3px', top: '96px', width: '3px', height: '28px',
            backgroundColor: '#1a1d2c', borderRadius: '0 2px 2px 0',
        },
        sideButtonRight2: {
            position: 'absolute', right: '-3px', top: '140px', width: '3px', height: '54px',
            backgroundColor: '#1a1d2c', borderRadius: '0 2px 2px 0',
        },
        screenBody: {
            backgroundColor: p.phoneBody,
            borderRadius: '30px',
            overflow: 'hidden',
            position: 'relative',
        },
        notchWrap: { display: 'flex', justifyContent: 'center', position: 'relative' },
        notch: {
            width: '110px', height: '22px', backgroundColor: '#000000', borderRadius: '0 0 16px 16px',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
        },
        notchSpeaker: { width: '36px', height: '4px', borderRadius: '2px', backgroundColor: '#20222e' },
        notchCamera: { width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#20222e' },
        statusBar: {
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '8px 20px 2px', color: '#ffffff', fontSize: '12px', fontWeight: 700,
        },
        signalGlyphs: { display: 'flex', alignItems: 'center', gap: '5px' },
        contentArea: { padding: '2px 14px 8px' },
        homeBar: { display: 'flex', justifyContent: 'center', padding: '8px 0 4px' },
        homeIndicator: { width: '120px', height: '4px', borderRadius: '3px', backgroundColor: '#ffffff', opacity: 0.35 },
    };

    return (
        <div style={styles.frameOuter}>
            <div style={styles.sideButtonLeft} />
            <div style={styles.sideButtonRight1} />
            <div style={styles.sideButtonRight2} />
            <div style={styles.screenBody}>
                <div style={styles.notchWrap}>
                    <div style={styles.notch}>
                        <span style={styles.notchCamera} />
                        <span style={styles.notchSpeaker} />
                    </div>
                </div>
                <div style={styles.statusBar}>
                    <span>{timeLabel}</span>
                    <span style={{ fontSize: '12px', fontWeight: 600, opacity: 0.85 }}>HAQSETU IVR · {uiLanguage === 'hi' ? 'डेमो' : 'demo'}</span>
                    <span style={styles.signalGlyphs}>
                        <svg width="16" height="11" viewBox="0 0 16 11" fill="none"><rect x="0" y="7" width="2.5" height="4" rx="0.5" fill="white" /><rect x="4.5" y="5" width="2.5" height="6" rx="0.5" fill="white" /><rect x="9" y="3" width="2.5" height="8" rx="0.5" fill="white" /><rect x="13.5" y="0" width="2.5" height="11" rx="0.5" fill="white" /></svg>
                        <svg width="20" height="11" viewBox="0 0 20 11" fill="none"><rect x="0.5" y="0.5" width="17" height="10" rx="2" stroke="white" strokeWidth="1" /><rect x="2" y="2" width="12" height="7" rx="1" fill="white" /><rect x="18" y="3.5" width="1.5" height="4" rx="0.5" fill="white" /></svg>
                    </span>
                </div>
                <div style={styles.contentArea}>{children}</div>
                <div style={styles.homeBar}><div style={styles.homeIndicator} /></div>
            </div>
        </div>
    );
}
