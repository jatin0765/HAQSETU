import { useState } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';

const DEMO_OFFICERS = [
    { name: 'A. Senapati', badge: 'OFC-0231', block: 'Kendrapara Block 4', password: 'haqsetu' },
    { name: 'R. Mallick', badge: 'OFC-0188', block: 'Jagatsinghpur Block 2', password: 'haqsetu' },
];

export default function OfficerAuthGate({ children }: { children: React.ReactNode }) {
    const { officer, signInOfficer, theme } = useDemoState();
    const p = getPalette(theme);
    const [badge, setBadge] = useState('OFC-0231');
    const [password, setPassword] = useState('');
    const [otp, setOtp] = useState('');
    const [stage, setStage] = useState<'credentials' | 'otp'>('credentials');
    const [error, setError] = useState('');
    const [generatedOtp, setGeneratedOtp] = useState('000000');

    const styles: Record<string, React.CSSProperties> = {
        wrap: { display: 'flex', justifyContent: 'center', padding: '40px 16px' },
        card: {
            width: '100%',
            maxWidth: '380px',
            backgroundColor: p.cardBg,
            border: `1px solid ${p.border}`,
            borderRadius: '12px',
            padding: '28px 26px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
        },
        icon: {
            width: '44px',
            height: '44px',
            borderRadius: '10px',
            backgroundColor: p.accent,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '4px',
        },
        title: { fontSize: '17px', fontWeight: 700, color: p.text, margin: 0 },
        subtitle: { fontSize: '12.5px', color: p.textMuted, margin: '0 0 6px', lineHeight: 1.5 },
        label: { fontSize: '12px', fontWeight: 600, color: p.textMuted, marginBottom: '4px', display: 'block' },
        input: {
            width: '100%',
            padding: '10px 12px',
            borderRadius: '8px',
            border: `1px solid ${p.borderStrong}`,
            backgroundColor: p.bgSunken,
            color: p.text,
            fontSize: '14px',
            boxSizing: 'border-box',
        },
        select: {
            width: '100%',
            padding: '10px 12px',
            borderRadius: '8px',
            border: `1px solid ${p.borderStrong}`,
            backgroundColor: p.bgSunken,
            color: p.text,
            fontSize: '14px',
            boxSizing: 'border-box',
        },
        submitBtn: {
            padding: '11px',
            borderRadius: '8px',
            border: 'none',
            backgroundColor: p.accent,
            color: p.accentText,
            fontSize: '14px',
            fontWeight: 700,
            cursor: 'pointer',
            marginTop: '4px',
        },
        error: { fontSize: '12.5px', color: p.dangerText, backgroundColor: p.dangerBg, padding: '8px 10px', borderRadius: '6px' },
        otpHint: { fontSize: '12px', color: p.textFaint, lineHeight: 1.5 },
        otpBox: { fontSize: '20px', fontWeight: 700, letterSpacing: '4px', color: p.accent, textAlign: 'center' },
        footNote: { fontSize: '12px', color: p.textFaint, textAlign: 'center', marginTop: '6px' },
    };

    if (officer) {
        return <>{children}</>;
    }

    function handleCredentials(e: React.MouseEvent | React.KeyboardEvent) {
        e.preventDefault();
        const match = DEMO_OFFICERS.find((o) => o.badge === badge);
        if (!match || match.password !== password) {
            setError('Badge ID or password not recognized. (Demo credentials shown below.)');
            return;
        }
        setError('');
        const code = String(Math.floor(100000 + Math.random() * 899999));
        setGeneratedOtp(code);
        setStage('otp');
    }

    function handleOtp(e: React.MouseEvent | React.KeyboardEvent) {
        e.preventDefault();
        if (otp !== generatedOtp) {
            setError('Incorrect code. Check the demo code shown above the field.');
            return;
        }
        const match = DEMO_OFFICERS.find((o) => o.badge === badge)!;
        signInOfficer({ name: match.name, badge: match.badge, block: match.block });
    }

    return (
        <div style={styles.wrap}>
            <div style={styles.card}>
                <div style={styles.icon}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                        <path d="M12 2L4 6v6c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V6l-8-4z" stroke="#1a1206" strokeWidth="1.6" fill="none" />
                        <path d="M9 12l2 2 4-4" stroke="#1a1206" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </div>

                {stage === 'credentials' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <h2 style={styles.title}>Officer sign-in</h2>
                        <p style={styles.subtitle}>
                            Role-scoped access to a block queue. Second factor required — this demo simulates it with a one-time code.
                        </p>
                        <div>
                            <label style={styles.label}>Badge ID</label>
                            <select style={styles.select} value={badge} onChange={(e) => setBadge(e.target.value)}>
                                {DEMO_OFFICERS.map((o) => (
                                    <option key={o.badge} value={o.badge}>
                                        {o.badge} — {o.name} ({o.block})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label style={styles.label}>Password</label>
                            <input
                                style={styles.input}
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') handleCredentials(e); }}
                                placeholder="Enter password"
                            />
                        </div>
                        {error && <div style={styles.error}>{error}</div>}
                        <button onClick={handleCredentials} style={styles.submitBtn}>Continue</button>
                        <p style={styles.footNote}>Demo password for both officers: haqsetu</p>
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <h2 style={styles.title}>Second factor</h2>
                        <p style={styles.subtitle}>A one-time code was sent to the officer's registered device.</p>
                        <div style={styles.otpBox}>{generatedOtp}</div>
                        <p style={styles.otpHint}>(Shown here only because this is a demo — a real deployment sends this by SMS/app, never on screen.)</p>
                        <div>
                            <label style={styles.label}>Enter the 6-digit code</label>
                            <input
                                style={styles.input}
                                value={otp}
                                onChange={(e) => setOtp(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') handleOtp(e); }}
                                placeholder="000000"
                                maxLength={6}
                            />
                        </div>
                        {error && <div style={styles.error}>{error}</div>}
                        <button onClick={handleOtp} style={styles.submitBtn}>Verify &amp; sign in</button>
                    </div>
                )}
            </div>
        </div>
    );
}
