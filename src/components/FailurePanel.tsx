import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import StatusTag from './StatusTag';
import { useState } from 'react';
import { bookCallback, recordContact } from '../domain/outreach';
import { listAllCases, officerAction } from '../domain/caseStore';
import { queueFarmerSms } from '../domain/farmerSms';

const OTHER_FAILURES = [
    { n: 17, failure: 'Redis or worker restart', response: 'Timers rebuilt from a persisted store by the reconciliation job on startup and every minute', human: 'Overdue-timer alert' },
];

export default function FailurePanel({ onGoTo }: { onGoTo?: (tab: string) => void }) {
    const {
        sourceApiDown, setSourceApiDown,
        noisyAudio, setNoisyAudio,
        callDropped, setCallDropped,
        tiersDisagree, setTiersDisagree,
        smsFails, setSmsFails,
        officerUnavailable, setOfficerUnavailable,
        farmerUnreachable, setFarmerUnreachable,
        clockOffsetHours, setClockOffsetHours, logAudit, bumpCases, smsFails: smsFailsNow,
        theme,
    } = useDemoState();
    const [drillMsg, setDrillMsg] = useState<string | null>(null);
    const DEMO_PHONE = '****3210';
    const p = getPalette(theme);

    const styles: Record<string, React.CSSProperties> = {
        wrap: { display: 'flex', flexDirection: 'column', gap: '16px' },
        h2: { fontSize: '18px', fontWeight: 700, margin: 0, color: p.text },
        intro: { fontSize: '13px', color: p.textMuted, lineHeight: 1.6, margin: 0, maxWidth: '760px' },
        switchGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '14px' },
        card: { backgroundColor: p.cardBg, border: `1px solid ${p.border}`, borderRadius: '10px', padding: '18px' },
        cardTitle: { fontSize: '14.5px', fontWeight: 700, color: p.text, margin: '0 0 6px' },
        cardBody: { fontSize: '12.5px', color: p.textMuted, lineHeight: 1.55, margin: '0 0 12px' },
        toggleRow: { display: 'flex', alignItems: 'center', gap: '10px' },
        toggleLabel: { fontSize: '13px', fontWeight: 700, color: p.text },
        hint: { fontSize: '12px', color: p.textFaint, marginTop: '8px' },
        listTitle: { fontSize: '15px', fontWeight: 700, color: p.text, margin: '8px 0 6px' },
        failTable: { width: '100%', borderCollapse: 'collapse' },
        th: { textAlign: 'left', fontSize: '12px', color: p.textFaint, fontWeight: 700, padding: '8px 10px', borderBottom: `1px solid ${p.border}` },
        td: { fontSize: '12.5px', padding: '8px 10px', borderBottom: `1px solid ${p.border}`, color: p.text, verticalAlign: 'top' },
        boardWrap: { overflowX: 'auto', border: `1px solid ${p.border}`, borderRadius: '10px', backgroundColor: p.cardBg },
        footerNote: { fontSize: '12px', color: p.textFaint },
    };

    function toggleStyle(on: boolean): React.CSSProperties {
        return {
            width: '46px',
            height: '26px',
            borderRadius: '999px',
            border: 'none',
            cursor: 'pointer',
            backgroundColor: on ? p.danger : p.borderStrong,
            position: 'relative',
        };
    }

    function knobStyle(on: boolean): React.CSSProperties {
        return {
            position: 'absolute',
            top: '3px',
            left: on ? '23px' : '3px',
            width: '20px',
            height: '20px',
            borderRadius: '50%',
            backgroundColor: '#ffffff',
            transition: 'left 0.15s ease',
        };
    }

    async function drill1() {
        const cb = await bookCallback({ maskedPhone: DEMO_PHONE, reason: 'KEYPAD_FALLBACK_FAILED', note: 'Speech not understood twice, keypad also got no input' });
        await logAudit('system', 'DRILL1_CALLBACK_BOOKED', 'ASR_LOW_CONFIDENCE', `Speech not understood twice -> keypad -> no input -> human callback ${cb.id} booked with low-confidence flag; never guessed the scheme or meaning`);
        setDrillMsg('Drill 1: asked again twice, moved to the keypad, still nothing → a human callback is booked with a low-confidence flag. Open the Officer dashboard: the callback queue count went up.');
    }
    async function drill2() {
        setClockOffsetHours(Math.max(clockOffsetHours, 62));
        setDrillMsg('Drill 2: demo clock moved to +62 h. Open the Officer dashboard: cases with no ticket / photo due have fired the 30 h SMS, 36 h flag, 48 h call and 60 h senior alert; at-risk cases are red and, with "Officer unavailable" on, routed to the backup officer. The clock keeps running.');
        bumpCases();
    }
    async function drill3() {
        await recordContact({ maskedPhone: DEMO_PHONE, kind: 'CALL', outcome: 'HUNG_UP', reason: 'Farmer did not trust the call and hung up' });
        const all = await listAllCases();
        const mine = all.items.find((c) => c.farmerMaskedPhone === DEMO_PHONE && c.status !== 'CLOSED');
        const caseId = mine?.caseId ?? 'HQ-----';
        await queueFarmerSms({ kind: 'DISTRUST_FOLLOWUP', caseId, farmerMaskedPhone: DEMO_PHONE, language: mine?.language, simulateFailure: smsFailsNow });
        if (mine) await officerAction(mine.caseId, 'CSC_VISIT', 'system', undefined, { smsFails: smsFailsNow });
        await logAudit('system', 'DRILL3_DISTRUST', 'NOT_REACHED_SMS_CSC', `Farmer hung up: registered-sender SMS sent, CSC visit requested${mine ? ` for ${mine.caseId}` : ''}, shown as not reached`);
        setDrillMsg(`Drill 3: he hung up. A registered-sender SMS says we never ask for OTP/PIN and that he can call 14447 himself; a CSC visit is requested${mine ? ` on ${mine.caseId}` : ' (no open case for the demo farmer yet - run a call first)'}; he shows as "not reached". See the SMS inbox on Farmer call and the Officer dashboard.`);
        bumpCases();
    }

    return (
        <div style={styles.wrap}>
            <h2 style={styles.h2}>Failure panel</h2>
            <p style={styles.intro}>
                HAQSETU is trigger + workflow + human approval, not a chatbot that guesses. These six switches
                (plus the always-on duplicate check) are live demo controls — flip one, then go to the Farmer call or Officer dashboard tab to see the
                system respond without ever inventing a result. Two more from the report's 22-failure drill are
                designed but not wired live here: wrong trigger, overload.
            </p>

            <div style={styles.switchGrid}>
                <div style={styles.card}>
                    <h3 style={styles.cardTitle}>1 — Source API down</h3>
                    <p style={styles.cardBody}>
                        Simulates the policy/coverage rule source becoming unreachable mid-call. The coverage
                        pre-check says "pending, not confirmed" and never "not covered" — the intimation is
                        still opened as a case, the draft is kept, and the officer is alerted.
                    </p>
                    <div style={styles.toggleRow}>
                        <button style={toggleStyle(sourceApiDown)} onClick={() => setSourceApiDown(!sourceApiDown)} aria-label="Toggle source API down">
                            <span style={knobStyle(sourceApiDown)} />
                        </button>
                        <span style={styles.toggleLabel}>{sourceApiDown ? 'ON — source unreachable' : 'OFF — source healthy'}</span>
                    </div>
                    <p style={styles.hint}>Try it: switch this on, then open "Farmer call" and proceed to the coverage check step.</p>
                </div>

                <div style={styles.card}>
                    <h3 style={styles.cardTitle}>2 — Noisy audio / speech not understood</h3>
                    <p style={styles.cardBody}>
                        Simulates field noise or dialect defeating speech recognition. The system asks again,
                        then falls back to the numbered keypad menu — it never guesses the scheme or the
                        farmer's meaning. The officer dashboard would show a low-confidence flag.
                    </p>
                    <div style={styles.toggleRow}>
                        <button style={toggleStyle(noisyAudio)} onClick={() => setNoisyAudio(!noisyAudio)} aria-label="Toggle noisy audio">
                            <span style={knobStyle(noisyAudio)} />
                        </button>
                        <span style={styles.toggleLabel}>{noisyAudio ? 'ON — speech unreliable' : 'OFF — speech clear'}</span>
                    </div>
                    <p style={styles.hint}>Try it: switch this on, then start a new call in "Farmer call" — after consent it detours to the keypad fallback.</p>
                </div>

                <div style={styles.card}>
                    <h3 style={styles.cardTitle}>4 — Call drops mid-journey</h3>
                    <p style={styles.cardBody}>
                        Simulates a dropped 2G line partway through the call. The session is saved exactly where it
                        was; the system books an automatic callback instead of losing the report or restarting the
                        clock.
                    </p>
                    <div style={styles.toggleRow}>
                        <button style={toggleStyle(callDropped)} onClick={() => setCallDropped(!callDropped)} aria-label="Toggle call drop">
                            <span style={knobStyle(callDropped)} />
                        </button>
                        <span style={styles.toggleLabel}>{callDropped ? 'ON — next call will drop' : 'OFF — calls complete normally'}</span>
                    </div>
                    <p style={styles.hint}>Try it: switch this on, then start a call in "Farmer call" — it drops after Q2 and shows the resume screen.</p>
                </div>

                <div style={styles.card}>
                    <h3 style={styles.cardTitle}>5 — Duplicate report (genuine dedup)</h3>
                    <p style={styles.cardBody}>
                        This one needs no switch — it's always live. Run the Farmer call flow twice with the
                        <em> same cause, same "when", and same plot</em>. The real case store looks up the dedup key
                        (policy + survey number + event date + peril) before creating a new case; a repeat match
                        reuses the existing case instead of creating a second one. Try changing the plot on the
                        second run — it stays a separate case.
                    </p>
                    <p style={styles.hint}>Try it: in "Farmer call", run the journey to completion once, then restart and pick the exact same answers again.</p>
                </div>

                <div style={styles.card}>
                    <h3 style={styles.cardTitle}>12 — Tiers disagree</h3>
                    <p style={styles.cardBody}>
                        Simulates two connector tiers returning conflicting answers (e.g. Tier 1 says "active",
                        Tier 2's list says "lapsed"). There is no silent override — the system says "conflicting"
                        and routes to human review.
                    </p>
                    <div style={styles.toggleRow}>
                        <button style={toggleStyle(tiersDisagree)} onClick={() => setTiersDisagree(!tiersDisagree)} aria-label="Toggle tiers disagree">
                            <span style={knobStyle(tiersDisagree)} />
                        </button>
                        <span style={styles.toggleLabel}>{tiersDisagree ? 'ON — tiers will conflict' : 'OFF — tiers agree'}</span>
                    </div>
                    <p style={styles.hint}>Try it: switch this on, then reach the coverage check in "Farmer call" — it shows "conflicting" and flags human review instead of guessing.</p>
                </div>

                <div style={styles.card}>
                    <h3 style={styles.cardTitle}>6 — SMS delivery failure</h3>
                    <p style={styles.cardBody}>
                        Simulates the SMS gateway failing to deliver the status message. The system falls back to
                        reading the Case ID out loud on the call itself, so the farmer is never left without it.
                    </p>
                    <div style={styles.toggleRow}>
                        <button style={toggleStyle(smsFails)} onClick={() => setSmsFails(!smsFails)} aria-label="Toggle SMS failure">
                            <span style={knobStyle(smsFails)} />
                        </button>
                        <span style={styles.toggleLabel}>{smsFails ? 'ON — SMS will fail' : 'OFF — SMS delivers normally'}</span>
                    </div>
                    <p style={styles.hint}>Try it: switch this on, then run a call in "Farmer call" through to the final status screen.</p>
                </div>

                <div style={styles.card}>
                    <h3 style={styles.cardTitle}>7 — Officer unavailable</h3>
                    <p style={styles.cardBody}>
                        Simulates the assigned officer being unreachable. Escalating a case routes it to a backup
                        officer instead of silently stalling — visible as a queue-age alert, not a disappearing case.
                    </p>
                    <div style={styles.toggleRow}>
                        <button style={toggleStyle(officerUnavailable)} onClick={() => setOfficerUnavailable(!officerUnavailable)} aria-label="Toggle officer unavailable">
                            <span style={knobStyle(officerUnavailable)} />
                        </button>
                        <span style={styles.toggleLabel}>{officerUnavailable ? 'ON — primary officer unreachable' : 'OFF — officer reachable'}</span>
                    </div>
                    <p style={styles.hint}>Try it: switch this on, then press "Escalate" on any case in the Officer dashboard.</p>
                </div>
            </div>

            <div style={styles.card}>
                <h3 style={styles.cardTitle}>8 — Farmer does not answer / hangs up</h3>
                <p style={styles.cardBody}>The 48 h Guardian call and outreach waves go unanswered. He shows as "not reached" on the officer screen; SMS and a CSC visit are the fallback.</p>
                <div style={styles.toggleRow}>
                    <button style={toggleStyle(farmerUnreachable)} onClick={() => setFarmerUnreachable(!farmerUnreachable)} aria-label="Toggle farmer unreachable"><span style={knobStyle(farmerUnreachable)} /></button>
                    <span style={styles.toggleLabel}>{farmerUnreachable ? 'ON — calls go unanswered' : 'OFF — farmer picks up'}</span>
                </div>
            </div>

            <h3 style={styles.listTitle}>Failure drill — the three from the deck, one click each</h3>
            <div style={styles.switchGrid}>
                <div style={styles.card}><h3 style={styles.cardTitle}>1 Speech is not understood</h3><p style={styles.cardBody}>Asks again twice, moves to the keypad, then books a human callback with a low-confidence flag. Never guesses.</p><button style={{ ...styles.card, cursor: 'pointer', padding: '8px 12px', fontWeight: 700 }} onClick={drill1}>Run drill 1</button></div>
                <div style={styles.card}><h3 style={styles.cardTitle}>2 Report not complete in time</h3><p style={styles.cardBody}>Fast-forwards the demo clock so the ladder fires and at-risk cases go red / to the backup officer.</p><button style={{ ...styles.card, cursor: 'pointer', padding: '8px 12px', fontWeight: 700 }} onClick={drill2}>Run drill 2 (+62 h)</button></div>
                <div style={styles.card}><h3 style={styles.cardTitle}>3 He does not trust the call</h3><p style={styles.cardBody}>Hang-up → registered-sender SMS, CSC visit, "not reached".</p><button style={{ ...styles.card, cursor: 'pointer', padding: '8px 12px', fontWeight: 700 }} onClick={drill3}>Run drill 3</button></div>
            </div>
            {drillMsg && <p style={{ ...styles.intro, fontWeight: 600 }}>{drillMsg} {onGoTo && <button style={{ cursor: 'pointer' }} onClick={() => onGoTo('dashboard')}>Open Officer dashboard</button>}</p>}

            <h3 style={styles.listTitle}>Other failure modes designed (from the 22-failure drill)</h3>
            <div style={styles.boardWrap}>
                <table style={styles.failTable}>
                    <thead>
                        <tr>
                            <th style={styles.th}>#</th>
                            <th style={styles.th}>Failure</th>
                            <th style={styles.th}>System response</th>
                            <th style={styles.th}>How a human finds out</th>
                        </tr>
                    </thead>
                    <tbody>
                        {OTHER_FAILURES.map((f) => (
                            <tr key={f.n}>
                                <td style={styles.td}>{f.n}</td>
                                <td style={styles.td}>{f.failure}</td>
                                <td style={styles.td}>{f.response}</td>
                                <td style={styles.td}>{f.human}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <p style={styles.footerNote}>
                <StatusTag kind="BUILT" /> 7 live switches (source API down, noisy audio, call drop, tiers disagree, SMS delivery failure, officer unavailable, farmer unreachable) plus the always-on duplicate-report check (no switch needed) — 7 failure modes you can see working, each genuinely changing the Farmer call / Officer dashboard behavior, not just a label. <StatusTag kind="DESIGNED" /> wrong trigger, overload — specified in the full report, not wired live here. <StatusTag kind="SIMULATED" /> the SMS gateway failure and the backup-officer routing are simulated conditions; no real SMS or officer paging exists in this build.
            </p>
        </div>
    );
}
