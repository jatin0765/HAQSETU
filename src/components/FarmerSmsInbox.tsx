import { useEffect, useState, useCallback } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import { FarmerSms, listFarmerSms, markSmsRead, SMS_CHANGED_EVENT } from '../domain/farmerSms';
import StatusTag from './StatusTag';

/** Live list of SMS for one farmer phone. Refreshes when an officer action queues a new SMS
 * (same page, via a custom event) and when another browser tab writes to storage. */
export function useFarmerSms(maskedPhone: string) {
    const [items, setItems] = useState<FarmerSms[]>([]);
    const [readFailed, setReadFailed] = useState(false);

    const refresh = useCallback(async () => {
        const res = await listFarmerSms(maskedPhone);
        setItems(res.items);
        setReadFailed(res.failed);
    }, [maskedPhone]);

    useEffect(() => {
        refresh();
        const onChange = () => { refresh(); };
        window.addEventListener(SMS_CHANGED_EVENT, onChange);
        window.addEventListener('storage', onChange);
        return () => {
            window.removeEventListener(SMS_CHANGED_EVENT, onChange);
            window.removeEventListener('storage', onChange);
        };
    }, [refresh]);

    const delivered = items.filter((s) => s.delivery === 'DELIVERED');
    return {
        delivered,
        failedCount: items.length - delivered.length,
        unreadCount: delivered.filter((s) => !s.read).length,
        readFailed,
    };
}

function kindLabel(kind: FarmerSms['kind']): string {
    switch (kind) {
        case 'CASE_CLOSED': return 'Case closed';
        case 'DOSSIER_REVIEWED': return 'Dossier reviewed';
        case 'PHOTO_CONFIRMED': return 'Photo received';
        case 'CSC_VISIT_REQUESTED': return 'CSC visit';
        default: return String(kind).toLowerCase().replace(/_/g, ' ').replace(/\b30h\b/, '30 h');
    }
}

/** What the farmer's own phone shows: SMS the officer's actions caused. Sits beside the IVR phone. */
export default function FarmerSmsInbox({ maskedPhone }: { maskedPhone: string }) {
    const { theme, smsFails, uiLanguage } = useDemoState();
    const p = getPalette(theme);
    const { delivered, failedCount, unreadCount, readFailed } = useFarmerSms(maskedPhone);

    const styles: Record<string, React.CSSProperties> = {
        wrap: { flex: '1 1 auto', minHeight: '260px', maxHeight: 'var(--hq-sms-max, 560px)', display: 'flex', flexDirection: 'column', backgroundColor: p.cardBg, border: `1px solid ${p.border}`, borderRadius: '14px', overflow: 'hidden' },
        head: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', backgroundColor: p.headerBg, color: p.headerText },
        headTitle: { fontSize: '12.5px', fontWeight: 700, margin: 0 },
        badge: { fontSize: '12px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', backgroundColor: p.accent, color: p.accentText },
        body: { flex: 1, minHeight: 0, justifyContent: 'center', overflowY: 'auto', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px' },
        empty: { fontSize: '12px', color: p.textFaint, fontStyle: 'italic', margin: 0, textAlign: 'center', padding: '10px 0' },
        warn: { fontSize: '12px', color: p.dangerText, backgroundColor: p.dangerBg, borderRadius: '8px', padding: '7px 9px', margin: 0 },
        foot: { fontSize: '12px', color: p.textFaint, padding: '0 12px 10px', margin: 0, lineHeight: 1.4 },
    };

    return (
        <div style={styles.wrap} aria-label="Farmer phone SMS inbox">
            <div style={styles.head}>
                <p style={styles.headTitle}>✉ Farmer's phone · SMS · {maskedPhone}</p>
                {unreadCount > 0 && <span style={styles.badge}>{unreadCount} new</span>}
            </div>
            {/* Centre only the empty state: a centred list that overflows cuts off the newest SMS at the top, out of scroll reach. */}
            <div style={{ ...styles.body, justifyContent: !readFailed && delivered.length === 0 ? 'center' : 'flex-start' }}>
                {readFailed && <p style={styles.warn}>⚠ Could not read the SMS store — this is a storage failure, not "no messages".</p>}
                {!readFailed && delivered.length === 0 && (
                    <p style={styles.empty}>{uiLanguage === 'hi' ? 'अभी कोई SMS नहीं। HAQSETU रमेश को जो भी SMS भेजता है, वह यहाँ भी दिखता है।' : 'No SMS yet. Every SMS HAQSETU sends to Ramesh appears here too.'}</p>
                )}
                {delivered.map((s) => (
                    <SmsBubble key={s.smsId} sms={s} />
                ))}
                {failedCount > 0 && (
                    <p style={styles.warn}>
                        {failedCount} SMS did not reach this phone (SMS delivery failure{smsFails ? ' switch is ON' : ' was ON'}). The farmer has NOT been told — the officer timeline flags it so someone calls the farmer or asks the CSC.
                    </p>
                )}
            </div>
            <p style={styles.foot}>
                <StatusTag kind="BUILT" /> SMS text is generated and stored when the officer acts · <StatusTag kind="SIMULATED" /> no real SMS gateway — this inbox stands in for the farmer's handset. HAQSETU never approves a claim or promises payment; the insurer decides.
            </p>
        </div>
    );
}

function SmsBubble({ sms }: { sms: FarmerSms }) {
    const { theme } = useDemoState();
    const p = getPalette(theme);
    const unread = !sms.read;
    const text = sms.language === 'or' ? sms.textOr : sms.textHi;

    return (
        <button
            onClick={() => { markSmsRead(sms); }}
            style={{
                textAlign: 'left', cursor: 'pointer', width: '100%',
                backgroundColor: unread ? (theme === 'light' ? '#fdf0de' : '#2e2410') : p.bgSunken,
                border: `1px solid ${unread ? p.accent : p.border}`, borderRadius: '12px', padding: '9px 11px', color: p.text,
            }}
        >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: p.textFaint, marginBottom: '4px' }}>
                <span><strong style={{ color: p.accent }}>{kindLabel(sms.kind)}</strong> · {sms.caseId}</span>
                <span>{unread ? 'NEW · ' : ''}{new Date(sms.atIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
            </div>
            <div style={{ fontSize: '12.5px', lineHeight: 1.45 }}>{text}</div>
            <div style={{ fontSize: '12px', color: p.textMuted, marginTop: '5px', lineHeight: 1.4 }}>
                English gloss: {sms.textEn}
            </div>
        </button>
    );
}
