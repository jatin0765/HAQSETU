import { useDemoState } from './DemoState';
import { getPalette } from './theme';

interface ScriptStep {
    time: string;
    title: string;
    clicks: string[];
    say: string;
}

const SCRIPT: ScriptStep[] = [
    { time: '0:00 – 0:15', title: 'One line: who and why', clicks: ['Tab: Farmer → Farmer call (default)'],
      say: '"Ramesh grows paddy in coastal Odisha on a keypad phone. If cyclone rain ruins his cut crop, he has 72 hours to report it — or the claim he paid for is at risk. Nobody reminds him."' },
    { time: '0:15 – 0:45', title: 'The alert reaches him first, by SMS', clicks: ['Presenter controls → "Send area alert SMS"', 'Phone: tap the banner (or Messages → OK)', 'Read the Hindi SMS aloud: toll-free number, 72 h, "we never ask for OTP"'],
      say: '"An official alert hits his block. HAQSETU sends opted-in farmers this SMS in Hindi, with a free number. No case, no clock yet."' },
    { time: '0:45 – 1:40', title: 'He calls, on the keypad', clicks: ['Green key → ringing → IVR answers', '1 Hindi → hear his trust code, the OTP warning and "hang up and call 1800-000-4247 yourself" → 1 consent', 'Main menu 1 → 2 hail → 2 yesterday → 1 plot (or just say "ole": the mic is on by itself)', 'OK → "Case opened — insurance report NOT filed yet"'],
      say: '"The guide on screen shows each key. Every voice answer is read back. The rules engine, not AI, decides; it never says not covered. Watch the officer queue beside the phone: the case appears, red, at risk."' },
    { time: '1:40 – 2:15', title: 'Consent, family, hand-off', clicks: ['1 share (B) → 1 Saathi view (C) → 1 SMS copy to his son (D)', 'OK, OK → final screen; press 2 to hear his own case status', 'Red key hangs up'],
      say: '"Four consents, each one a key press. His son in Surat gets a copy. Press 0 then 1 at any time and it is withdrawn and erased."' },
    { time: '2:15 – 2:45', title: 'The clock and the officer', clicks: ['Demo clock +24 h → 30 h SMS + voice reminder, officer flag', 'Open dashboard → (OFC-0231 / haqsetu / code) → record ticket + photo → Complete'],
      say: '"HAQSETU does not file the claim; a person does through 14447. HAQSETU follows up until the ticket and photo exist, then stops."' },
    { time: '2:45 – 3:00', title: 'Close: honest status', clicks: ['For judges → System & measures (Built / Simulated / Designed)'],
      say: '"Telephony and government data are simulated and labelled. First pilot step: measure Odia speech on real phone lines."' },
    { time: 'extra', title: 'Missed call and resume', clicks: ['Phone: dial 1800-000-4247, press red before it connects → HAQSETU rings back', 'Hang up mid-report, call again → "continue where you stopped"'],
      say: '"He pays nothing, and a dropped 2G call does not lose his report."' },
    { time: 'extra', title: 'Storm day and failures', clicks: ['CSC & Officer → Alerts & outreach → Run storm-day simulation', 'For judges → Failure panel → drills 1, 2, 3'],
      say: '"30 lines cannot call 20,000 farmers at once; an explainable score decides who hears first, and everyone still gets the SMS."' },
];

export default function DemoScript() {
    const { theme } = useDemoState();
    const p = getPalette(theme);

    const styles: Record<string, React.CSSProperties> = {
        wrap: { display: 'flex', flexDirection: 'column', gap: '18px' },
        h2: { fontSize: '18px', fontWeight: 700, margin: 0, color: p.text },
        intro: { fontSize: '13px', color: p.textMuted, lineHeight: 1.6, margin: 0, maxWidth: '760px' },
        stepCard: { backgroundColor: p.cardBg, border: `1px solid ${p.border}`, borderRadius: '10px', padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '8px' },
        stepHeader: { display: 'flex', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap' },
        timeChip: {
            fontSize: '12px',
            fontWeight: 700,
            color: p.accentText,
            backgroundColor: p.accent,
            borderRadius: '999px',
            padding: '3px 10px',
            whiteSpace: 'nowrap',
        },
        stepTitle: { fontSize: '14.5px', fontWeight: 700, color: p.text, margin: 0 },
        clickList: { margin: '2px 0 0', paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '3px' },
        clickItem: { fontSize: '12.5px', color: p.textMuted, fontFamily: 'monospace' },
        sayBox: { backgroundColor: p.bgSunken, borderRadius: '8px', padding: '10px 12px', fontSize: '12.5px', color: p.text, lineHeight: 1.55, fontStyle: 'italic' },
        footerNote: { fontSize: '12px', color: p.textFaint, lineHeight: 1.5 },
    };

    return (
        <div style={styles.wrap}>
            <div>
                <h2 style={styles.h2}>Demo script (3-minute core; the extra steps are for a longer walkthrough)</h2>
                <p style={styles.intro}>
                    The click path for a live pitch. Steps up to 3:00 are the 3-minute demo; the later ones cover the Guardian, alerts, SMS/offline and scale if you have more time.
                    Use this to rehearse, or glance at it mid-pitch if you lose your place.
                </p>
            </div>

            {SCRIPT.map((s) => (
                <div key={s.title} style={styles.stepCard}>
                    <div style={styles.stepHeader}>
                        <span style={styles.timeChip}>{s.time}</span>
                        <h3 style={styles.stepTitle}>{s.title}</h3>
                    </div>
                    <ol style={styles.clickList}>
                        {s.clicks.map((c) => (
                            <li key={c} style={styles.clickItem}>{c}</li>
                        ))}
                    </ol>
                    <div style={styles.sayBox}>{s.say}</div>
                </div>
            ))}

            <p style={styles.footerNote}>
                This tab is for rehearsal and in-pitch reference only — it isn't part of HAQSETU's own product surface, just a crutch for presenting this prototype confidently.
            </p>
        </div>
    );
}
