import { useState } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import { kit } from './ui';

// Everything the app stores lives under this prefix (see platform/storage.ts).
const PREFIX = 'haqsetu:';
const keys = () => Object.keys(window.localStorage).filter((k) => k.startsWith(PREFIX));

export function SettingsMenu({ buttonStyle }: { buttonStyle: React.CSSProperties }) {
    const { theme, uiLanguage, showTeamTools, setShowTeamTools } = useDemoState();
    const p = getPalette(theme);
    const k = kit(p);
    const x = (en: string, hi: string) => (uiLanguage === 'hi' ? hi : en);
    const [confirm, setConfirm] = useState(false);
    const [open, setOpen] = useState(false);
    const [help, setHelp] = useState(false);
    const [error, setError] = useState('');

    function reset() {
        try {
            keys().forEach((key) => window.localStorage.removeItem(key));
            window.location.reload();
        } catch {
            setError(x('Could not clear browser storage.', 'ब्राउज़र स्टोरेज साफ़ नहीं हो सका।'));
        }
    }
    function exportData() {
        try {
            const data = Object.fromEntries(keys().map((key) => [key, window.localStorage.getItem(key)]));
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
            a.download = `haqsetu-demo-data-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(a.href);
        } catch {
            setError(x('Export failed.', 'एक्सपोर्ट नहीं हो सका।'));
        }
    }

    return (
        <div style={{ position: 'relative' }} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
            <button style={buttonStyle} onClick={() => { setOpen(!open); setConfirm(false); }} aria-expanded={open}>⚙ {x('Settings', 'सेटिंग')}</button>
            {open && (
                <div style={{ position: 'absolute', ...(window.innerWidth < 760 ? { left: 0 } : { right: 0 }), top: 'calc(100% + 6px)', zIndex: 20, width: 'min(270px, 85vw)', backgroundColor: p.cardBg, border: `1px solid ${p.border}`, borderRadius: '10px', padding: '10px', boxShadow: '0 10px 28px rgba(0,0,0,0.25)', display: 'flex', flexDirection: 'column', gap: '8px', textAlign: 'left' }}>
                    <button style={k.btn} onClick={() => setHelp(!help)} aria-expanded={help}>{x('Help', 'मदद')}</button>
                    {help && <p style={k.note}>{x('Farmer: take the call or report by SMS. CSC & Officer: record the ticket and photo, then review. For judges: one guided case, failure drills, scale, system status and tests. Team tools (Settings): demo script, voice pack, speech test. Crop-insurance helpline: 14447.', 'किसान: कॉल लें या SMS से रिपोर्ट करें। CSC और अधिकारी: टिकट और फोटो दर्ज करें, फिर जाँच करें। जज डेमो: गाइडेड केस, फेलियर ड्रिल और टेस्ट। फसल बीमा हेल्पलाइन: 14447।')}</p>}
                    <button style={{ ...k.btn, ...(showTeamTools ? { borderColor: p.success, color: p.successText } : {}) }} aria-pressed={showTeamTools} onClick={() => setShowTeamTools(!showTeamTools)}>{showTeamTools ? '✓ ' : ''}{x('Show team tools (script, voice pack, speech test)', 'टीम टूल्स दिखाएँ')}</button>
                    <button style={k.btn} onClick={exportData}>{x('Export demo data', 'डेमो डेटा डाउनलोड')}</button>
                    {!confirm
                        ? <button style={{ ...k.btn, borderColor: p.danger, color: p.dangerText }} onClick={() => setConfirm(true)}>{x('Reset demo data', 'डेमो डेटा रीसेट')}</button>
                        : (<>
                            <span style={k.small}>{x('Deletes all cases, consents, SMS and logs in this browser. Sure?', 'इस ब्राउज़र के सारे केस, सहमति, SMS और लॉग मिट जाएँगे। पक्का?')}</span>
                            <button style={{ ...k.btn, borderColor: p.danger, color: p.dangerText }} onClick={reset}>{x('Yes, reset', 'हाँ, रीसेट')}</button>
                            <button style={k.btn} onClick={() => setConfirm(false)}>{x('Cancel', 'रद्द')}</button>
                        </>)}
                    {error && <p style={{ ...k.note, color: p.dangerText }}>{error}</p>}
                </div>
            )}
        </div>
    );
}

export default function AppFooter() {
    const { theme, uiLanguage } = useDemoState();
    const p = getPalette(theme);
    const k = kit(p);
    const x = (en: string, hi: string) => (uiLanguage === 'hi' ? hi : en);
    const [credits, setCredits] = useState(false);
    return (
        <footer style={{ borderTop: `1px solid ${p.border}`, maxWidth: '1360px', margin: '0 auto', padding: '16px 56px 28px 20px' }}>
            <p style={k.note}>HAQSETU · Team Runtime Raita · Code Relay 5.0 · {x('Prototype with demo data. Not a government service; it files no claim.', 'डेमो डेटा वाला प्रोटोटाइप। सरकारी सेवा नहीं; यह कोई क्लेम दर्ज नहीं करता।')}</p>
            <div style={{ position: 'fixed', right: '14px', bottom: '14px', zIndex: 15, display: 'flex', alignItems: 'center', gap: '8px' }}>
                {credits && <span style={{ ...k.small, fontWeight: 700, backgroundColor: p.cardBg, border: `1px solid ${p.border}`, borderRadius: '8px', padding: '7px 11px' }}>Designed by Jatin · Bhupesh · Roshan · Rohit</span>}
                <button style={{ width: '30px', height: '30px', borderRadius: '50%', border: `1px solid ${p.borderStrong}`, backgroundColor: p.cardBg, color: p.text, cursor: 'pointer', fontStyle: 'italic', fontWeight: 700, fontFamily: 'Georgia, serif' }} onClick={() => setCredits(!credits)} aria-expanded={credits} aria-label="About this app">i</button>
            </div>
        </footer>
    );
}
