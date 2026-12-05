import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import { AI_COMPONENTS, NOT_AI, speechResults, SPEECH_CONFIDENCE } from '../config/ai';

const LAYERS = [
    { name: 'Farmer', detail: 'Keypad phone: voice, keypad, SMS, missed call. In this build: a flip-phone simulator (home screen, messages, call log, physical keys), SMS-command simulator, offline CSC app', status: 'SIMULATED' },
    { name: 'Telephony / IVR', detail: 'Web simulator in the demo; Asterisk or a cloud trial later. Outbound alert calls and 48 h calls dispatch through a simulated gateway', status: 'SIMULATED' },
    { name: 'Voice AI (ASR/TTS)', detail: 'Browser speech recognition and read-aloud (accuracy not measured; Odia experimental); a real build calls Bhashini ASR/TTS and compares it with AI4Bharat IndicConformer and Whisper small on one test set. Bhashini is not connected', status: 'SIMULATED' },
    { name: 'Intent (keyword rules)', detail: 'Plain keyword rules in Hindi, Odia and English for SMS commands and typed text; no model. Unclear input becomes "not sure" and goes to a person', status: 'BUILT (real)' },
    { name: 'AI free-text assist (optional)', detail: 'Optional, smartphone-only: typed text can go to a model through HAQSETU\'s own backend (no key in the browser). It is NOT in the keypad phone call and only extracts; the rules engine decides and the farmer confirms. If the backend is off, the keyword rules read the text instead', status: 'BUILT (real)' },
    { name: 'Rules engine', detail: 'Deterministic PMFBY coverage engine (versioned rule table, reason codes, plot/tier/conflict/harvest checks; paddy inundation announced but not confirmed, so a person reviews it; ', status: 'BUILT (real)' },
    { name: 'Consent ledger', detail: '4 scopes (A lookup, B sharing, C Saathi view, D family SMS) with real enforcement. Withdrawal (key 0, or SMS STOP) stops outreach and consent-based use and ERASES data that is not legally required; the case record and audit chain are kept', status: 'BUILT (real)' },
    { name: 'Connector router (PM-KISAN tiers, PMFBY, land, bank name)', detail: 'Tier 1 API (mock), Tier 2 CSV list, Tier 3 officer entry. Mock adapters, labelled "demo data"; never implies live access', status: 'SIMULATED' },
    { name: 'Rainfall and alerts', detail: 'Open-Meteo through the bundled backend (live when it runs, sample data otherwise, labelled) plus a SAMPLE official alert feed. An alert starts calls, never a case, never a clock', status: 'BUILT (real)' },
    { name: 'Case store', detail: 'Case ID, dedup-by-key, near-duplicate merge flag for a person, timeline, 14447-ticket tracking, closure with documented outcome. Browser storage here, PostgreSQL in the target design', status: 'BUILT (persisted)' },
    { name: 'Deadline Guardian', detail: 'Clock from the farmer-stated event. SMS 30 h, officer flag 36 h, call 48 h, senior alert 60 h, window 72 h; overdue steps fire at once; stops only when ticket AND any required photo are recorded. Dispatch goes through simulated SMS/telephony and every step is on the timeline and audit log', status: 'BUILT (real)' },
    { name: 'Officer dashboard', detail: 'Queue by hours left, uncertain near the top, completed last; masked IDs; rule version and list date; views logged; callback queue, not-reached counter, queue-age alert, backup officer', status: 'BUILT' },
    { name: 'Helpline features', detail: 'Alert SMS with the toll-free number; farmer calls in or gives a missed call and is called back; main menu (report, status, PM-KISAN, CSC, a person); resume of dropped calls; trust code; CSC visit slots with records verified from source systems; family SMS (consent D); wild-animal photo help', status: 'BUILT (telephony and SMS SIMULATED)' },
    { name: 'Storm-day prioritisation', detail: 'Explainable weighted score orders voice calls (every point shown); SMS to all, deadline calls never paused; 20,000-farmer queue simulation on synthetic data', status: 'BUILT (synthetic data)' },
    { name: 'Free-text two-reader check (D3)', detail: 'Keyword rules and an optional model read the farmer\'s words; disagreement or an unsure reader routes the case to a person', status: 'BUILT (model optional)' },
    { name: 'Audit log', detail: 'Hash-chained SHA-256, pseudonymous IDs, input, source, rule version, live tamper check', status: 'BUILT (real)' },
    { name: 'Backend: FastAPI, PostgreSQL, Redis', detail: 'Target stack. This build uses a small Node server for the AI and weather proxies and browser storage for data', status: 'DESIGNED' },
];

const MEASURES: { label: string; value: string; note: string; target?: boolean }[] = [
    { label: 'Speech accuracy (Hindi / Odia on a phone line)', value: 'not measured', note: 'Browser speech input has not been measured, so no accuracy figure is claimed. The first pilot task is to measure it on 8 kHz audio.', target: true },
    { label: 'Pilot completion and response-time rates', value: 'not measured', note: 'No pilot has run. These are measured in the pilot, not asserted here.', target: true },
    { label: 'Rules and feature tests', value: 'runs live', note: 'Open the Testing tab and press Run: every assertion executes against the real code' },
    { label: 'Timer reconciliation after restart', value: 'genuinely testable', note: 'Refresh the page: timers are derived from the stored event time, so the Guardian rebuilds them and fires only what is still due' },
    { label: 'Audit chain integrity check', value: 'genuinely testable', note: 'Open the audit log on the Officer dashboard and press "Verify chain integrity"' },
    { label: 'Load and cost arithmetic', value: 'computed', note: 'Scale & cost tab: figures come from functions asserted in the Testing tab. No load test was run.' },
];

const IDENTITY_LEVELS = [
    { level: 'L0', can: 'Hear public information: scheme rules, deadlines, scam warnings', check: 'None' },
    { level: 'L1', can: 'Report an event from any number (the case is marked UNVERIFIED). Hearing status needs a registered-number callback', check: 'Status: callback to the registered number + last 4 of the scheme ID + consent A. ENFORCED: an SMS STATUS from an unregistered number is refused' },
    { level: 'L2', can: 'Saathi may draft; the CSC checks identity before the officer gets the file', check: 'CSC identity check. ENFORCED: the officer\'s "Mark reviewed" is blocked until a case is L2' },
    { level: 'L3', can: 'Officer reviews the file or closes the case (not claim approval)', check: 'Officer signed in with a one-time code; closure needs a documented outcome' },
];

function statusBadgeStyle(status: string, p: ReturnType<typeof getPalette>): React.CSSProperties {
    const colors: Record<string, { bg: string; fg: string }> = {
        'BUILT': { bg: p.successBg, fg: p.successText },
        'BUILT (persisted)': { bg: p.successBg, fg: p.successText },
        'BUILT (client-side)': { bg: p.successBg, fg: p.successText },
        'BUILT (real)': { bg: p.successBg, fg: p.successText },
        'SIMULATED': { bg: p.infoBg, fg: p.infoText },
        'DEMO': { bg: p.infoBg, fg: p.infoText },
        'DESIGNED': { bg: p.accent + '33', fg: p.text },
    };
    const c = colors[status] ?? colors.DESIGNED;
    return {
        display: 'inline-block',
        fontSize: '12px',
        fontWeight: 700,
        padding: '2px 8px',
        borderRadius: '999px',
        backgroundColor: c.bg,
        color: c.fg,
        letterSpacing: '0.3px',
        whiteSpace: 'nowrap',
    };
}

export default function SystemView() {
    const { theme } = useDemoState();
    const p = getPalette(theme);

    const styles: Record<string, React.CSSProperties> = {
        wrap: { display: 'flex', flexDirection: 'column', gap: '22px' },
        h2: { fontSize: '18px', fontWeight: 700, margin: 0, color: p.text },
        sectionLabel: { fontSize: '13px', fontWeight: 700, color: p.textMuted, margin: '0 0 10px', textTransform: 'none' },
        intro: { fontSize: '13px', color: p.textMuted, lineHeight: 1.6, margin: 0, maxWidth: '760px' },

        layerStack: { display: 'flex', flexDirection: 'column', gap: '2px' },
        layerRow: {
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '12px',
            backgroundColor: p.cardBg,
            border: `1px solid ${p.border}`,
            borderRadius: '8px',
            padding: '11px 14px',
        },
        layerName: { fontSize: '13.5px', fontWeight: 700, color: p.text, minWidth: '110px', maxWidth: '100%' },
        layerDetail: { fontSize: '12px', color: p.textMuted, flex: '1 1 200px', minWidth: 0 },
        arrow: { textAlign: 'center', color: p.textFaint, fontSize: '13px' },

        calloutCard: { backgroundColor: p.infoBg, border: `1px solid ${p.border}`, borderRadius: '10px', padding: '14px 16px' },
        calloutTitle: { fontSize: '13px', fontWeight: 700, color: p.infoText, margin: '0 0 6px' },
        calloutBody: { fontSize: '12.5px', color: p.text, lineHeight: 1.6, margin: 0 },

        measureGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' },
        measureCard: { backgroundColor: p.cardBg, border: `1px solid ${p.border}`, borderRadius: '10px', padding: '14px 16px' },
        measureValue: { fontSize: '22px', fontWeight: 700, color: p.accent, margin: '2px 0' },
        measureValueTarget: { fontSize: '14px', fontWeight: 600, color: p.textMuted, margin: '4px 0' },
        targetChip: { fontSize: '12px', fontWeight: 700, padding: '1px 6px', borderRadius: '999px', backgroundColor: p.bgSunken, border: `1px solid ${p.borderStrong}`, color: p.textMuted, marginRight: '6px', verticalAlign: 'middle' },
        measureLabel: { fontSize: '12px', fontWeight: 600, color: p.text },
        measureNote: { fontSize: '12px', color: p.textFaint },

        table: { width: '100%', borderCollapse: 'collapse' },
        th: { textAlign: 'left', fontSize: '12px', color: p.textFaint, fontWeight: 700, padding: '8px 10px', borderBottom: `1px solid ${p.border}` },
        td: { fontSize: '12.5px', padding: '9px 10px', borderBottom: `1px solid ${p.border}`, color: p.text, verticalAlign: 'top' },
        boardWrap: { overflowX: 'auto', border: `1px solid ${p.border}`, borderRadius: '10px', backgroundColor: p.cardBg },
        levelPill: { fontWeight: 700, color: p.accent },

        footerNote: { fontSize: '12px', color: p.textFaint, lineHeight: 1.5 },
    };

    return (
        <div style={styles.wrap}>
            <div>
                <h2 style={styles.h2}>System &amp; measures</h2>
                <p style={styles.intro}>
                    How HAQSETU is actually built, what it measures about itself, and who is allowed to do what.
                    This view exists so the architecture and feasibility behind the demo are checkable, not just claimed.
                </p>
            </div>

            <section aria-label="Where AI is" style={styles.calloutCard}>
                <p style={styles.calloutTitle}>Where AI is (and where it is not)</p>
                <table style={styles.table}>
                    <thead><tr><th style={styles.th}>Part</th><th style={styles.th}>What it is</th><th style={styles.th}>What it decides</th><th style={styles.th}>Status</th></tr></thead>
                    <tbody>
                        {AI_COMPONENTS.map((a) => (
                            <tr key={a.name}><td style={{ ...styles.td, fontWeight: 700 }}>{a.name}</td><td style={styles.td}>{a.what}</td><td style={styles.td}>{a.decides}</td><td style={styles.td}>{a.status}</td></tr>
                        ))}
                    </tbody>
                </table>
                <p style={{ ...styles.calloutBody, marginTop: 8 }}>{NOT_AI}</p>
                {(() => {
                    const sr = speechResults();
                    return (
                        <>
                        <p style={{ ...styles.calloutBody, marginTop: 6 }} data-testid="speech-accuracy">
                            <b>Speech accuracy (D1):</b>{' '}
                            {sr ? `n = ${sr.n} · mean WER ${sr.meanWer} · right key ${(sr.rightKey * 100).toFixed(0)}% · ${sr.recognisers.join(', ')} · measured ${sr.date}` : 'not measured. Record 30–40 samples (docs/MEASUREMENT_PROTOCOL.md) in Team tools → Speech test and score them with tools/speech_eval/score.mjs --save; the result appears here after the next build.'}
                            {sr?.buckets && sr.buckets.some((b) => b.n > 0) && <><br />Right key by confidence: {sr.buckets.filter((b) => b.n > 0).map((b) => `${b.range}: ${(b.rightKey * 100).toFixed(0)}% (n ${b.n})`).join(' · ')}</>}
                        </p>
                        <p style={{ ...styles.calloutBody, marginTop: 6 }} data-testid="confidence-routing">
                            <b>Confidence routing:</b> a voice answer at or above {SPEECH_CONFIDENCE.high} is accepted and read back; between {SPEECH_CONFIDENCE.low} and {SPEECH_CONFIDENCE.high} it is read back and the farmer presses 1 (right) or * (change); below {SPEECH_CONFIDENCE.low} the question is asked again, and after two misses the call moves to the keypad, then a human callback. Thresholds: <b>{SPEECH_CONFIDENCE.source}</b>.
                        </p>
                        </>
                    );
                })()}
            </section>

            <div style={styles.calloutCard}>
                <p style={styles.calloutTitle}>What this build genuinely proves, and what it doesn't</p>
                <p style={styles.calloutBody}>
                    This is a frontend prototype. It has no government API connection (voice input uses the browser
                    vendor's speech service; live weather falls back to sample data when unreachable), and does not run a
                    FastAPI/PostgreSQL/Redis server process. What <em>is</em> real here: a genuine deterministic
                    rules engine (testable in the Testing tab), a real consent ledger with actual enforcement, a
                    real persisted case store — the whole farmer→case→officer workflow runs against it, Case IDs
                    are really generated, duplicate reports are really deduplicated by key, and the officer
                    dashboard reads the same store live (refresh the page and it's all still there) — and a
                    free-text intake path: keyword rules read the words, or a language model if the optional backend
                    (server/server.mjs) is running; the farmer confirms before the rules engine sees anything. Everything
                    else (telephony, PMFBY/PM-KISAN/bank adapters, and the
                    government connectors) is scripted and explicitly labelled below, exactly as the report's own
                    [BUILT]/[SIMULATED]/[DESIGNED] convention requires.
                </p>
            </div>

            <div>
                <p style={styles.sectionLabel}>Architecture — farmer to officer</p>
                <div style={styles.layerStack}>
                    {LAYERS.map((l, i) => (
                        <div key={l.name}>
                            <div style={styles.layerRow}>
                                <span style={styles.layerName}>{l.name}</span>
                                <span style={styles.layerDetail}>{l.detail}</span>
                                <span style={statusBadgeStyle(l.status, p)}>{l.status}</span>
                            </div>
                            {i < LAYERS.length - 1 && <div style={styles.arrow}>↓</div>}
                        </div>
                    ))}
                </div>
            </div>

            <div>
                <p style={styles.sectionLabel}>Measures — report targets vs. what this build can prove live</p>
                <div style={styles.measureGrid}>
                    {MEASURES.map((m) => (
                        <div key={m.label} style={styles.measureCard}>
                            <div style={styles.measureLabel}>{m.label}</div>
                            {m.target ? (
                                <div style={styles.measureValueTarget}>
                                    <span style={styles.targetChip}>TARGET · NOT MEASURED</span> {m.value}
                                </div>
                            ) : (
                                <div style={styles.measureValue}>{m.value}</div>
                            )}
                            <div style={styles.measureNote}>{m.note}</div>
                        </div>
                    ))}
                </div>
            </div>

            <div>
                <p style={styles.sectionLabel}>Identity ladder — who can do what</p>
                <div style={styles.boardWrap}>
                    <table style={styles.table}>
                        <thead>
                            <tr>
                                <th style={styles.th}>Level</th>
                                <th style={styles.th}>Can do</th>
                                <th style={styles.th}>Check required</th>
                            </tr>
                        </thead>
                        <tbody>
                            {IDENTITY_LEVELS.map((row) => (
                                <tr key={row.level}>
                                    <td style={styles.td}><span style={styles.levelPill}>{row.level}</span></td>
                                    <td style={styles.td}>{row.can}</td>
                                    <td style={styles.td}>{row.check}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <div>
                <p style={styles.sectionLabel}>Why HAQSETU if 14447 exists? (our reading of public information)</p>
                <div style={styles.boardWrap}>
                    <table style={styles.table}>
                        <thead><tr><th style={styles.th}>Already exists</th><th style={styles.th}>Does well</th><th style={styles.th}>Where the farmer still loses</th></tr></thead>
                        <tbody>
                            {[
                                ['Kisan e-Mitra (voice AI chatbot, 11 languages incl. Odia)', 'Voice, language, per-farmer PM-KISAN status, 24x7', 'Reached through the PM-KISAN app or website, so it needs internet. We found no sign that it calls before a deadline.'],
                                ['Kisan Call Centre 1800-180-1551', 'Human agents, free, any phone', 'Mainly advice. We found no link to his policy deadline.'],
                                ['Krishi Rakshak 14447 and the Crop Insurance App', 'The official loss-report route, with a ticket', 'He must know the 72-hour rule and act first. Some covers need a geotagged app photo.'],
                                ['CSC, bank, agriculture office', 'Can lodge a report and fix eKYC or seeding', 'A trip, possible fees and lost wages. We found no deadline warning.'],
                                ['SACHET (area hazard alerts by SMS)', 'Warns everyone in an area', 'As far as we found, hazard-level only: not tied to his policy, crop or deadline.'],
                            ].map((r) => (<tr key={r[0]}><td style={styles.td}><strong>{r[0]}</strong></td><td style={styles.td}>{r[1]}</td><td style={styles.td}>{r[2]}</td></tr>))}
                        </tbody>
                    </table>
                </div>
                <p style={styles.footerNote}>
                    HAQSETU is not a replacement for 14447. It takes the report; HAQSETU prompts the farmer to reach it and follows up until the required steps are done. It calls first, after opt-in, on an official alert (he can also call in). The clock starts at the event he reports, never at an alert. A person files via 14447 or the app and we track ticket and photo. An officer reviews each assistance file; the insurer decides claims. It does not out-answer Kisan e-Mitra: it follows up stuck PM-KISAN cases that need a CSC or bank fix.
                </p>
            </div>

            <div>
                <p style={styles.sectionLabel}>Scale &amp; Operations — why this breaks without it</p>
                <div style={styles.measureCard}>
                    <div style={{ fontSize: '13px', color: p.text, lineHeight: 1.6, marginBottom: '10px' }}>
                        Assumption to validate in the pilot: ~50,000 insured farmers in flood-prone blocks of one
                        coastal Odisha district.
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', marginBottom: '10px' }}>
                        <div>
                            <div style={{ fontSize: '20px', fontWeight: 700, color: p.accent }}>120 / day</div>
                            <div style={{ fontSize: '12px', color: p.textFaint }}>Baseline inbound calls</div>
                        </div>
                        <div>
                            <div style={{ fontSize: '20px', fontWeight: 700, color: p.danger }}>20,000</div>
                            <div style={{ fontSize: '12px', color: p.textFaint }}>Farmers hit in one flood event</div>
                        </div>
                        <div>
                            <div style={{ fontSize: '20px', fontWeight: 700, color: p.success }}>~40 min</div>
                            <div style={{ fontSize: '12px', color: p.textFaint }}>To SMS all 20,000 (≈500/min)</div>
                        </div>
                        <div>
                            <div style={{ fontSize: '20px', fontWeight: 700, color: p.danger }}>17–33 hrs</div>
                            <div style={{ fontSize: '12px', color: p.textFaint }}>To voice-call all 20,000 on 30 lines</div>
                        </div>
                    </div>
                    <div style={{ fontSize: '12px', color: p.textFaint, lineHeight: 1.55 }}>
                        That gap is exactly why the design is <strong>SMS-first, with voice sent in risk-ordered waves</strong> —
                        not everyone gets a call at once. Overload steps down through degradation levels: shorter
                        prompts (level 1) → keypad instead of speech (level 2) → SMS and callback booking only
                        (level 3), while Deadline Guardian reminders for already-open claims never pause. Estimates
                        only — the full report flags these as assumptions to validate in a pilot, not measured results.
                    </div>
                </div>
            </div>

            <p style={styles.footerNote}>
                The report's measures (word error rate, intent accuracy, completion rates, p95 latency) are its
                stated targets for a real build and are not reproduced by this frontend-only prototype. What this
                build adds beyond the pitch: real browser-side rule logic, a real persisted case queue, and a real
                hash-chained audit log you can verify or watch break under simulated tampering — see the Officer
                dashboard.
            </p>
        </div>
    );
}
