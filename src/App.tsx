/* Build prompt: HAQSETU hackathon demo prototype (Code Relay 5.0, AI for Bharat,
 * Sub-track 02). Audience: hackathon judges watching a live 3-minute demo of a
 * voice-first PMFBY crop-loss reporting assistant for keypad-phone farmers in
 * coastal Odisha. Not a marketing page — a working, professional-grade
 * simulator of the actual system: a phone-call IVR simulator the farmer
 * "speaks" through (styled as a real phone with a notch/status bar, not a
 * plain box), a Deadline Guardian clock counting down from the stated event,
 * an officer dashboard behind a sign-in + one-time-code gate (simulating the
 * report's "officer second factor" design), and a failure panel with the two
 * live demo switches named in the report (source API down, noisy audio /
 * low-confidence speech).
 *
 * Art direction: reference a real district control-room ops board crossed with
 * a phone keypad — plain, legible, built for a demo under time pressure, not
 * decorative, but POLISHED: consistent spacing, real shadows/elevation on the
 * phone and cards, smooth transitions, no rough edges. Palette: deep
 * indigo-navy (#16213e light / near-black #0c0e16 dark) for headers/nav and
 * officer dashboard chrome, a warm saffron/amber accent (#d98324 light /
 * #e3972f dark) for calls to action, a muted terracotta/red reserved only for
 * "at risk"/overdue states, forest green for "complete"/safe states. Full
 * light/dark theme support via a shared palette token module (components/theme.ts) —
 * every component reads colors from the active palette, never hardcoded hex.
 * Rounded phone-keypad buttons (large touch targets, monospace digits) for the
 * IVR simulator rendered inside a realistic phone chrome (rounded body,
 * notch/speaker, status bar with time + signal/battery icons); a dense
 * data-table board for the officer dashboard. Typography: system sans for UI.
 * No gradients/glows beyond subtle shadows for elevation. Mood: utilitarian,
 * trustworthy, rural-government-service — not a consumer startup app.
 *
 * First screen: a top-level tab switcher between "Farmer call" (the IVR demo),
 * "Officer dashboard" (behind sign-in), and "Failure panel", defaulting to
 * Farmer call with a live, playable phone-call simulator already populated
 * with a realistic scenario (a rain alert for a coastal Odisha block). Header
 * carries a dark-mode toggle and a Hindi/English UI-chrome language toggle
 * (tab labels, buttons, headings — the in-call farmer dialogue already shows
 * Hindi/Odia phrases with English glosses side by side regardless).
 *
 * Features and states:
 * - Farmer call: a mode switch lets the judge pick "Crop-loss call (PMFBY)"
 *   (the original 8-step journey) or "Stuck payment call (PM-KISAN)" (the
 *   report's second entry path: consent -> L1 identity check via last-4-digit
 *   reference -> source lookup with a Tier 1/demo-data label -> a mapped
 *   plain-language next step -> Case ID). The PMFBY flow also offers "press 0
 *   to withdraw consent" at any mid-call step, landing on an explicit
 *   withdrawal screen describing exactly what stops and what is erased
 *   (Pillar 1, compulsory). The coverage pre-check shows which connector tier
 *   answered (Tier 1 mock / Tier 3 officer-entry fallback when the source-down
 *   switch is on). Realistic phone-shell simulator (status bar, notch) for
 *   both flows.
 * - Officer dashboard: gated behind OfficerAuthGate — pick a demo badge ID,
 *   enter the demo password, then a simulated one-time code — once signed in,
 *   shows the officer's name/badge/block in the header with sign-out. Queue
 *   of cases, mark reviewed / escalate / send CSC visit actions, Deadline
 *   Guardian for the selected case.
 * - Deadline Guardian: a live countdown component shared by multiple views
 *   showing the 30h/36h/48h/60h/72h escalation ladder with the current marker.
 * - Failure panel: two switches — "Source API down" and "Noisy audio /
 *   speech not understood" — both wired to actually change the Farmer call
 *   simulator's behavior live, plus a table of other designed failure modes.
 * - System & measures tab: the Section 7 architecture layers (Farmer ->
 *   Telephony -> Voice AI -> Consent ledger & rules -> Connector router ->
 *   Data -> Officer dashboard) each tagged BUILT/SIMULATED; a measures strip
 *   (word error rate, intent accuracy, completion rates, p95 response time,
 *   timer-reconciliation and rule-coverage test results) clearly marked as
 *   prototype-measured, not a pilot claim; the L0-L3 identity ladder table;
 *   and a one-card Gaon Signal mock labelled [DESIGNED, not built].
 * - Every view states plainly, in a small footer note, which parts are
 *   [BUILT]/[SIMULATED]/[DESIGNED] per the report, so judges are never misled
 *   about what's real.
 * - Dark mode: a theme toggle in the header flips every component between
 *   light and dark palettes via components/theme.ts — never a partial theme.
 * - Hindi/English UI toggle: flips tab labels, headings and chrome text via
 *   components/i18n.ts; in-call dialogue keeps showing both languages always
 *   (that's the product's own bilingual design, not the demo chrome).
 * - Empty/loading states: none needed (local state, instant); initial call
 *   screen before "answering" counts as the empty state and is explicit
 *   ("Incoming call simulation — press Answer to begin").
 */
import { useEffect, useState } from 'react';
import FarmerCallSimulator from './components/FarmerCallSimulator';
import OfficerDashboard from './components/OfficerDashboard';
import FailurePanel from './components/FailurePanel';
import OfficerAuthGate from './components/OfficerAuthGate';
import SystemView from './components/SystemView';
import DemoScript from './components/DemoScript';
import SpeechLab from './components/SpeechLab';
import VoicePackView from './components/VoicePackView';
import TestingView from './components/TestingView';
import OutreachView from './components/OutreachView';
import LowBandwidthView from './components/LowBandwidthView';
import AppFooter, { SettingsMenu } from './components/AppFooter';
import GuidedDemo from './components/GuidedDemo';
import SaathiView from './components/SaathiView';
import ScaleView from './components/ScaleView';
import GuardianRunner from './components/GuardianRunner';
import DemoClockBar from './components/DemoClockBar';
import { DemoStateProvider, useDemoState } from './components/DemoState';
import { getPalette } from './components/theme';
import { useFarmerSms } from './components/FarmerSmsInbox';
import { t } from './components/i18n';

type Tab = 'call' | 'dashboard' | 'outreach' | 'lowbw' | 'saathi' | 'guided' | 'failures' | 'scale' | 'system' | 'script' | 'testing' | 'speech' | 'voicepack';

function tabButtonStyle(active: boolean, accent: string, accentText: string, navBorder: string, headerTextMuted: string): React.CSSProperties {
    return {
        padding: '8px 14px',
        borderRadius: '6px',
        border: active ? `1px solid ${accent}` : `1px solid ${navBorder}`,
        backgroundColor: active ? accent : 'transparent',
        color: active ? accentText : headerTextMuted,
        fontSize: '13px',
        fontWeight: 600,
        cursor: 'pointer',
    };
}

const GROUPS: { en: string; hi: string; tabs: Tab[] }[] = [
    { en: 'Farmer', hi: 'किसान', tabs: ['call', 'lowbw'] },
    { en: 'CSC & Officer', hi: 'CSC और अधिकारी', tabs: ['saathi', 'dashboard', 'outreach'] },
    { en: 'For judges', hi: 'जजों के लिए', tabs: ['guided', 'failures', 'scale', 'system', 'testing'] },
    { en: 'Team tools', hi: 'टीम टूल्स', tabs: ['script', 'voicepack', 'speech'] },
];

// Responsive rules live here because inline styles cannot hold media queries.
const GLOBAL_CSS = `
html, body { margin: 0; max-width: 100%; }
body { font-family: "Inter", system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Noto Sans Oriya", sans-serif; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; text-rendering: optimizeLegibility; }
button, input, select, textarea { font-family: inherit; }
button:not(.hq-pk):not([disabled]) { transition: transform .28s cubic-bezier(.2,1.6,.4,1), background-color .2s, border-color .2s, box-shadow .2s, color .2s; }
button:not(.hq-pk):not([disabled]):active { transform: scale(.96); }
:focus-visible { outline: 2px solid #e3972f; outline-offset: 2px; }
::selection { background: rgba(227,151,47,.28); }
.hq-main h2 { letter-spacing: -.01em; }
.hq-main section, .hq-main details { scroll-margin-top: 12px; }
@media (prefers-reduced-motion: reduce) { button:not(.hq-pk) { transition: none !important; } button:active { transform: none !important; } }
*, *::before, *::after { box-sizing: border-box; }
.hq-tabs button { white-space: nowrap; flex: 0 0 auto; }
.hq-call-layout { display: grid; grid-template-columns: 384px minmax(280px, 340px) minmax(0, 1fr); grid-template-areas: "phone side right"; gap: 18px; align-items: start; }
.hq-phone-col { grid-area: phone; position: sticky; top: 10px; }
@media (min-width: 1180px) {
  .hq-header { flex-direction: row !important; flex-wrap: wrap; align-items: center !important; gap: 8px 14px !important; padding-top: 10px !important; padding-bottom: 10px !important; }
  .hq-header-top { display: contents !important; }
  .hq-brand { order: 0; }
  .hq-nav-role { order: 1; }
  .hq-nav-screens { order: 2; padding-left: 14px; border-left: 1px solid rgba(255,255,255,.16); }
  .hq-header-controls { order: 3; margin-left: auto; }
  .hq-tagline { max-width: 300px !important; font-size: 12px !important; }
}
.hq-side { grid-area: side; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
@media (min-width: 1181px) {
  /* the SMS panel runs exactly from the top to the bottom of the phone */
  .hq-side { height: var(--hq-phone-h, auto); position: sticky; top: 10px; }
  .hq-side > * { --hq-sms-max: none; }
}
@media (min-width: 1181px) { .hq-side { height: var(--hq-phone-h, auto); position: sticky; top: 10px; } .hq-side > section, .hq-side > div:first-child { flex: 1 1 auto; min-height: 0; } }
.hq-right { grid-area: right; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
@media (max-width: 1180px) {
  .hq-call-layout { grid-template-columns: 384px minmax(0, 1fr); grid-template-areas: "phone right" "phone side"; }
}
.hq-main img, .hq-main svg, .hq-main textarea, .hq-main input, .hq-main select { max-width: 100%; }
@media (max-width: 760px) {
  .hq-call-layout { grid-template-columns: minmax(0, 1fr); grid-template-areas: "phone" "right" "side"; }
  .hq-phone-col { position: static; flex-direction: column !important; align-items: stretch !important; }
  .hq-main { padding: 12px !important; }
  .hq-header { padding: 10px 12px !important; }
  .hq-tagline { display: none; }
  .hq-tabs { flex-wrap: nowrap !important; overflow-x: auto; }
}
`;

const tabSetterRef: { current: ((t: Tab) => void) | null } = { current: null };
function setTabFromEvent(t: string) { tabSetterRef.current?.(t as Tab); }

function AppShell() {
    const { showTeamTools } = useDemoState();
    useEffect(() => {
        const go = (e: Event) => { const t = (e as CustomEvent<string>).detail; if (t) setTabFromEvent(t); };
        window.addEventListener('haqsetu:goto-tab', go);
        return () => window.removeEventListener('haqsetu:goto-tab', go);
    }, []);
    const [tab, setTab] = useState<Tab>('call');
    tabSetterRef.current = setTab;
    const { theme, toggleTheme, uiLanguage, setUiLanguage, officer, signOutOfficer } = useDemoState();
    const p = getPalette(theme);
    const strings = t(uiLanguage);
    // Demo farmer's phone (masked) — same value the Farmer call tab uses. Drives the unread dot on the tab.
    const { unreadCount: unreadSms } = useFarmerSms('****3210');

    const styles: Record<string, React.CSSProperties> = {
        page: {
            minHeight: '100vh',
            backgroundColor: p.bg,
            color: p.text,
            fontFamily:
                '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
        },
        header: {
            backgroundColor: p.headerBg,
            color: p.headerText,
            padding: '14px max(20px, calc((100% - 1320px) / 2))',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            borderBottom: `1px solid ${p.navBorder}`,
        },
        headerTop: {
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
        },
        titleBlock: { display: 'flex', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap' },
        title: { fontSize: '19px', fontWeight: 700, margin: 0, letterSpacing: '0.2px' },
        subtitle: { fontSize: '13px', color: p.headerTextMuted, margin: 0 },
        tagline: { fontSize: '12px', color: p.headerTextMuted, margin: 0, maxWidth: '420px', lineHeight: 1.4 },
        controls: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' },
        iconBtn: {
            width: '34px',
            height: '34px',
            borderRadius: '6px',
            border: `1px solid ${p.navBorder}`,
            backgroundColor: 'transparent',
            color: p.headerText,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
        },
        langBtn: {
            padding: '8px 12px',
            borderRadius: '6px',
            border: `1px solid ${p.navBorder}`,
            backgroundColor: 'transparent',
            color: p.headerText,
            fontSize: '13px',
            fontWeight: 600,
            cursor: 'pointer',
        },
        officerChip: {
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '12px',
            color: p.headerTextMuted,
            padding: '6px 10px',
            borderRadius: '6px',
            border: `1px solid ${p.navBorder}`,
        },
        signOutBtn: {
            fontSize: '12px',
            padding: '3px 8px',
            borderRadius: '5px',
            border: `1px solid ${p.navBorder}`,
            backgroundColor: 'transparent',
            color: p.headerTextMuted,
            cursor: 'pointer',
        },
        tabs: { display: 'flex', gap: '6px', flexWrap: 'wrap' },
        main: {
            maxWidth: '1360px',
            margin: '0 auto',
            padding: '20px',
        },
    };

    return (
        <div style={styles.page}>
            <header className="hq-header" style={styles.header}>
                <div className="hq-header-top" style={styles.headerTop}>
                    <div className="hq-brand">
                        <div style={styles.titleBlock}>
                            <h1 style={styles.title}>HAQSETU</h1>
                            <p style={styles.subtitle}>Ek Call. Aapke Haq Tak.</p>
                        </div>
                        <p className="hq-tagline" style={styles.tagline}>{strings.tagline}</p>
                    </div>
                    <div className="hq-header-controls" style={styles.controls}>
                        {tab === 'dashboard' && officer && (
                            <div style={styles.officerChip}>
                                <span>{officer.name} · {officer.badge}</span>
                                <button style={styles.signOutBtn} onClick={signOutOfficer}>{strings.signOut}</button>
                            </div>
                        )}
                        <SettingsMenu buttonStyle={styles.langBtn} />
                        <button style={styles.langBtn} onClick={() => setUiLanguage(uiLanguage === 'en' ? 'hi' : 'en')}>
                            {strings.langToggle}
                        </button>
                        <button style={styles.iconBtn} onClick={toggleTheme} aria-label="Toggle dark mode" title={theme === 'light' ? strings.themeDark : strings.themeLight}>
                            {theme === 'light' ? (
                                <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
                                    <path d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                                    <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.6" />
                                </svg>
                            ) : (
                                <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
                                    <path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                                </svg>
                            )}
                        </button>
                    </div>
                </div>
                <nav aria-label="Role" className="hq-tabs hq-nav-role" style={styles.tabs}>
                    {GROUPS.filter((g) => g.en !== 'Team tools' || showTeamTools || g.tabs.includes(tab)).map((g) => (
                        <button key={g.en} style={{ ...tabButtonStyle(g.tabs.includes(tab), p.accent, p.accentText, p.navBorder, p.headerTextMuted), borderRadius: '999px' }} onClick={() => setTab(g.tabs[0])}>
                            {uiLanguage === 'hi' ? g.hi : g.en}
                        </button>
                    ))}
                </nav>
                <nav aria-label="Screens" className="hq-tabs hq-nav-screens" style={styles.tabs}>
                    {GROUPS.find((g) => g.tabs.includes(tab))!.tabs.includes('call') && (
                    <button style={tabButtonStyle(tab === 'call', p.accent, p.accentText, p.navBorder, p.headerTextMuted)} onClick={() => setTab('call')}>
                        {strings.tabCall}{unreadSms > 0 && tab !== 'call' ? ` · ✉ ${unreadSms}` : ''}
                    </button>
                    )}
                    {GROUPS.find((g) => g.tabs.includes(tab))!.tabs.includes('lowbw') && (
                    <button style={tabButtonStyle(tab === 'lowbw', p.accent, p.accentText, p.navBorder, p.headerTextMuted)} onClick={() => setTab('lowbw')}>
                        {strings.tabLowBw}
                    </button>
                    )}
                    {GROUPS.find((g) => g.tabs.includes(tab))!.tabs.includes('saathi') && (
                    <button style={tabButtonStyle(tab === 'saathi', p.accent, p.accentText, p.navBorder, p.headerTextMuted)} onClick={() => setTab('saathi')}>
                        {uiLanguage === 'hi' ? 'CSC / साथी' : 'CSC / Saathi'}
                    </button>
                    )}
                    {GROUPS.find((g) => g.tabs.includes(tab))!.tabs.includes('dashboard') && (
                    <button style={tabButtonStyle(tab === 'dashboard', p.accent, p.accentText, p.navBorder, p.headerTextMuted)} onClick={() => setTab('dashboard')}>
                        {strings.tabDashboard}
                    </button>
                    )}
                    {GROUPS.find((g) => g.tabs.includes(tab))!.tabs.includes('outreach') && (
                    <button style={tabButtonStyle(tab === 'outreach', p.accent, p.accentText, p.navBorder, p.headerTextMuted)} onClick={() => setTab('outreach')}>
                        {strings.tabOutreach}
                    </button>
                    )}
                    {GROUPS.find((g) => g.tabs.includes(tab))!.tabs.includes('guided') && (
                    <button style={tabButtonStyle(tab === 'guided', p.accent, p.accentText, p.navBorder, p.headerTextMuted)} onClick={() => setTab('guided')}>
                        {uiLanguage === 'hi' ? '3 मिनट डेमो' : '3-min demo'}
                    </button>
                    )}
                    {GROUPS.find((g) => g.tabs.includes(tab))!.tabs.includes('failures') && (
                    <button style={tabButtonStyle(tab === 'failures', p.accent, p.accentText, p.navBorder, p.headerTextMuted)} onClick={() => setTab('failures')}>
                        {strings.tabFailures}
                    </button>
                    )}
                    {GROUPS.find((g) => g.tabs.includes(tab))!.tabs.includes('scale') && (
                    <button style={tabButtonStyle(tab === 'scale', p.accent, p.accentText, p.navBorder, p.headerTextMuted)} onClick={() => setTab('scale')}>
                        {strings.tabScale}
                    </button>
                    )}
                    {GROUPS.find((g) => g.tabs.includes(tab))!.tabs.includes('system') && (
                    <button style={tabButtonStyle(tab === 'system', p.accent, p.accentText, p.navBorder, p.headerTextMuted)} onClick={() => setTab('system')}>
                        {strings.tabSystem}
                    </button>
                    )}
                    {GROUPS.find((g) => g.tabs.includes(tab))!.tabs.includes('script') && (
                    <button style={tabButtonStyle(tab === 'script', p.accent, p.accentText, p.navBorder, p.headerTextMuted)} onClick={() => setTab('script')}>
                        {strings.tabScript}
                    </button>
                    )}
                    {GROUPS.find((g) => g.tabs.includes(tab))!.tabs.includes('voicepack') && (
                    <button style={tabButtonStyle(tab === 'voicepack', p.accent, p.accentText, p.navBorder, p.headerTextMuted)} onClick={() => setTab('voicepack')}>
                        {strings.tabVoicePack}
                    </button>
                    )}
                    {GROUPS.find((g) => g.tabs.includes(tab))!.tabs.includes('speech') && (
                    <button style={tabButtonStyle(tab === 'speech', p.accent, p.accentText, p.navBorder, p.headerTextMuted)} onClick={() => setTab('speech')}>
                        {strings.tabSpeech}
                    </button>
                    )}
                    {GROUPS.find((g) => g.tabs.includes(tab))!.tabs.includes('testing') && (
                    <button style={tabButtonStyle(tab === 'testing', p.accent, p.accentText, p.navBorder, p.headerTextMuted)} onClick={() => setTab('testing')}>
                        {strings.tabTesting}
                    </button>
                    )}
                </nav>
            </header>
            <style>{GLOBAL_CSS}</style>
            <main style={styles.main} className="hq-main">
                {tab !== 'call' && <div style={{ marginBottom: 14 }}><DemoClockBar /></div>}
                {/* Kept mounted (just hidden) so switching tabs never resets a call in progress. */}
                <div style={{ display: tab === 'call' ? 'block' : 'none' }}>
                    <FarmerCallSimulator />
                </div>
                {tab === 'dashboard' && (
                    <OfficerAuthGate>
                        <OfficerDashboard />
                    </OfficerAuthGate>
                )}
                {tab === 'outreach' && <OutreachView onPlaceDemoCall={() => { setTab('call'); window.setTimeout(() => window.dispatchEvent(new Event('haqsetu:place-demo-call')), 80); }} />}
                {tab === 'lowbw' && <LowBandwidthView />}
                {tab === 'guided' && <GuidedDemo />}
                {tab === 'saathi' && <SaathiView />}
                {tab === 'failures' && <FailurePanel onGoTo={(t) => setTab(t as Tab)} />}
                {tab === 'scale' && <ScaleView />}
                {tab === 'system' && <SystemView />}
                {tab === 'script' && <DemoScript />}
                {tab === 'testing' && <TestingView />}
                {tab === 'speech' && <SpeechLab />}
                {tab === 'voicepack' && <VoicePackView />}
            </main>
            <AppFooter />
        </div>
    );
}

function App() {
    return (
        <DemoStateProvider>
            <GuardianRunner />
            <AppShell />
        </DemoStateProvider>
    );
}

export default App;
