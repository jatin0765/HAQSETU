import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import StatusTag from './StatusTag';

interface DeadlineGuardianProps {
    hoursElapsed: number;
    compact?: boolean;
    /** 'exact' = a real timestamp; 'day' = only the day is known (clock anchored to the START of that
     *  day, so the figure is a worst case); 'unknown' = the farmer could not say when -> no countdown. */
    precision?: 'exact' | 'day' | 'unknown';
    /** ladder step key -> ISO time it was actually dispatched by the Guardian (SMS30, FLAG36, CALL48, SENIOR60, CLOSE72) */
    fired?: Record<string, string>;
    /** ticket + required photo recorded: reminders have stopped */
    stopped?: boolean;
}

const MARKERS = [
    { h: 0, label: 'Event', key: '' },
    { h: 30, label: 'SMS', key: 'SMS30' },
    { h: 36, label: 'Officer flag', key: 'FLAG36' },
    { h: 48, label: 'Call', key: 'CALL48' },
    { h: 60, label: 'Senior officer', key: 'SENIOR60' },
    { h: 72, label: 'Window closes', key: 'CLOSE72' },
];

export default function DeadlineGuardian({ hoursElapsed, compact, precision = 'exact', fired, stopped }: DeadlineGuardianProps) {
    const { theme } = useDemoState();
    const p = getPalette(theme);
    if (precision === 'unknown') {
        return (
            <div style={{ width: '100%', backgroundColor: p.dangerBg, color: p.dangerText, borderRadius: '8px', padding: '10px 12px', fontSize: '12.5px', lineHeight: 1.5 }}>
                <strong>Event date uncertain — report immediately.</strong> The farmer could not say when it happened, so the 72h
                clock cannot be trusted and no countdown is shown (showing "0h" or a guessed time would be false comfort).
                Treat it as urgent and file through 14447 / the Crop Insurance App / a CSC now.
            </div>
        );
    }
    const pct = Math.min(100, (hoursElapsed / 72) * 100);
    const danger = hoursElapsed >= 48;
    const hoursLeft = Math.max(0, 72 - hoursElapsed);

    const styles: Record<string, React.CSSProperties> = {
        wrap: { width: '100%' },
        track: {
            position: 'relative',
            height: '8px',
            backgroundColor: p.bgSunken,
            borderRadius: '4px',
            margin: '22px 0 6px',
        },
        readout: { fontSize: '13px', color: p.text, fontWeight: 600, marginTop: '14px' },
        sub: { fontSize: '12px', color: p.textMuted, marginTop: '2px' },
    };

    function fillStyle(): React.CSSProperties {
        return {
            position: 'absolute',
            left: 0,
            top: 0,
            height: '100%',
            width: `${pct}%`,
            backgroundColor: danger ? p.danger : p.accent,
            borderRadius: '4px',
            transition: 'width 0.3s ease',
        };
    }

    function markerStyle(mpct: number): React.CSSProperties {
        return {
            position: 'absolute',
            left: `${mpct}%`,
            top: '-14px',
            transform: 'translateX(-50%)',
            fontSize: '12px',
            color: p.textFaint,
            whiteSpace: 'nowrap',
            textAlign: 'center',
        };
    }

    function tickStyle(mpct: number, passed: boolean): React.CSSProperties {
        return {
            position: 'absolute',
            left: `${mpct}%`,
            top: '-3px',
            transform: 'translateX(-50%)',
            width: '14px',
            height: '14px',
            borderRadius: '50%',
            backgroundColor: passed ? p.text : p.cardBg,
            border: `2px solid ${p.text}`,
        };
    }

    return (
        <div style={styles.wrap}>
            <div style={styles.track}>
                <div style={fillStyle()} />
                {MARKERS.map((m) => {
                    const mpct = (m.h / 72) * 100;
                    const passed = hoursElapsed >= m.h;
                    const sent = m.key && fired?.[m.key];
                    return (
                        <div key={m.h}>
                            <div style={tickStyle(mpct, passed)} />
                            {!compact && <div style={markerStyle(mpct)}>{m.label}{sent ? ' ✓' : ''}</div>}
                        </div>
                    );
                })}
            </div>
            <div style={styles.readout}>
                {precision === 'day'
                    ? `Worst case ${hoursElapsed.toFixed(0)}h since the event — at most ${hoursLeft.toFixed(0)}h left of the 72h window`
                    : `${hoursElapsed.toFixed(1)}h since event — ${hoursLeft.toFixed(1)}h remaining of the 72h window`}
            </div>
            {precision === 'day' && (
                <div style={styles.sub}>
                    Only the day is known, so the clock is counted from the start of that day (worst case) — report now rather than wait.
                </div>
            )}
            {!compact && (
                <div style={styles.sub}>
                    Clock starts at the farmer-stated event, never at an alert. SMS 30h · officer flag 36h · call 48h · senior officer 60h.
                </div>
            )}
            {stopped && (
                <div style={{ ...styles.sub, color: p.successText, fontWeight: 700 }}>
                    ✓ Ticket and required photo are both recorded — reminders have stopped for this case.
                </div>
            )}
            <div style={{ ...styles.sub, marginTop: '4px' }}>
                <StatusTag kind="BUILT" /> countdown, ladder AND dispatch (a ✓ means that step really fired and is on the case timeline) · <StatusTag kind="SIMULATED" /> the SMS gateway and telephony it dispatches through
            </div>
        </div>
    );
}
