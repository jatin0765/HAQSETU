// Low-bandwidth & offline (deck pillar 3): "Only a 2G call and SMS for the farmer ... SMS commands, offline CSC app that queues and
// syncs with the same case ID (queued is not filed)." Both halves are real code against the real case store.
import { useEffect, useState } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import { kit } from './ui';
import StatusTag from './StatusTag';
import { handleIncomingSms, queueCommandReply, parseSmsCommand, REGISTERED_DEMO_PHONE, DEMO_FARMER_ID, DEMO_POLICY, DEMO_SURVEYS } from '../domain/smsCommands';
import { maskPhone, Peril } from '../domain/types';
import { listQueue, queueOfflineReport, syncQueue, QueuedReport, QUEUE_CHANGED_EVENT } from '../domain/offlineQueue';

interface Msg { dir: 'in' | 'out'; text: string; note?: string }
const UNREGISTERED = '9000011111';
const PERILS: { label: string; peril: Peril }[] = [
    { label: 'Rain after harvest (cut crop)', peril: 'rain_after_harvest' }, { label: 'Hail', peril: 'hail' }, { label: 'Water-logging', peril: 'water_logging' },
    { label: 'Landslide / cloudburst', peril: 'landslide_cloudburst' }, { label: 'Wild animal', peril: 'wild_animal' }, { label: 'Not sure', peril: 'not_sure' },
];

export default function LowBandwidthView() {
    const { uiLanguage, theme, smsFails, logAudit, bumpCases, nowMs } = useDemoState();
    const p = getPalette(theme);
    const k = kit(p);

    // ---- SMS commands
    const [from, setFrom] = useState(REGISTERED_DEMO_PHONE);
    const [text, setText] = useState('HAQ OLE KAL');
    const [thread, setThread] = useState<Msg[]>([]);
    const [busy, setBusy] = useState(false);
    async function send(t = text) {
        if (!t.trim() || busy) return;
        setBusy(true);
        try {
            const h = await handleIncomingSms(from, t, { smsFails, nowMs: nowMs() });
            const masked = maskPhone(from);
            let delivered = true;
            if (from === REGISTERED_DEMO_PHONE) {
                const sms = await queueCommandReply(masked, h.reply, h.caseId ?? '', smsFails);
                delivered = sms.delivery === 'DELIVERED';
            }
            setThread((cur) => [...cur, { dir: 'in', text: t, note: `${masked} · parsed as ${parseSmsCommand(t).kind}` }, { dir: 'out', text: delivered ? h.reply.en : '(reply SMS FAILED at the simulated gateway — the case is still saved; an officer is told)', note: delivered ? `Hindi: ${h.reply.hi}` : undefined }]);
            await logAudit(`sms:${masked}`, h.action, 'SMS_COMMAND', h.detail);
            bumpCases();
        } finally { setBusy(false); }
    }

    // ---- Offline CSC app
    const [online, setOnline] = useState(false);
    const [peril, setPeril] = useState<Peril>('hail');
    const [daysAgo, setDaysAgo] = useState(1);
    const [queue, setQueue] = useState<QueuedReport[]>([]);
    const [csc, setCsc] = useState<string | null>(null);
    async function loadQueue() { setQueue(await listQueue()); }
    useEffect(() => { loadQueue(); const h = () => loadQueue(); window.addEventListener(QUEUE_CHANGED_EVENT, h); return () => window.removeEventListener(QUEUE_CHANGED_EVENT, h); }, []);

    function buildInput() {
        const d = new Date(nowMs()); d.setHours(0, 0, 0, 0);
        return {
            farmerId: DEMO_FARMER_ID, farmerMaskedPhone: maskPhone(REGISTERED_DEMO_PHONE), policyRef: DEMO_POLICY, surveyNumber: '12/4', plotId: 'Plot 1',
            enrolledSurveyNumbers: DEMO_SURVEYS, peril, statedEventIso: new Date(d.getTime() - daysAgo * 86400000).toISOString(), dateCertainty: 'certain' as const,
            datePrecision: 'day' as const, block: 'Kendrapara Block 4', language: 'or' as const, smsFails,
        };
    }
    async function takeReport() {
        const input = buildInput();
        if (online) {
            // Online: still goes through the same path, so the provisional ID mapping is identical.
            const { queued } = await queueOfflineReport(input);
            const r = await syncQueue(true);
            const s = r.synced.find((x) => x.provisionalId === queued.provisionalId);
            setCsc(s ? `Online: filed into the case store at once as ${s.syncedCaseId}${s.mergedIntoExisting ? ' (same report already existed - reused, not duplicated)' : ''}. Remember: "opened" is not "filed with the insurer" - a person still files via 14447/app.` : 'Online: already synced earlier.');
            await logAudit('csc-offline-app', 'CSC_REPORT_ONLINE', 'CSC_SYNC', `Report ${queued.provisionalId} synced immediately`);
        } else {
            const { queued, reused } = await queueOfflineReport(input);
            setCsc(reused ? `Same report keyed again (attempt ${queued.attempts}): the SAME provisional ID ${queued.provisionalId} is reused - no second record.` : `No network. Saved on the device as ${queued.provisionalId}. QUEUED - NOT FILED. Tell the farmer exactly that.`);
            await logAudit('csc-offline-app', reused ? 'CSC_QUEUE_RETRY_REUSED_ID' : 'CSC_REPORT_QUEUED', 'OFFLINE_QUEUED_NOT_FILED', `Provisional ${queued.provisionalId} ${reused ? 'reused' : 'queued'} (queued is not filed)`);
        }
        bumpCases();
        loadQueue();
    }
    async function sync() {
        const r = await syncQueue(online);
        if (!online) { setCsc(`Still offline: ${r.stillQueued} report(s) remain QUEUED - NOT FILED. Switch the network on to sync.`); return; }
        setCsc(r.synced.length ? `Synced ${r.synced.length}: ${r.synced.map((s) => `${s.provisionalId} → ${s.syncedCaseId}${s.mergedIntoExisting ? ' (reused existing)' : ''}`).join(' · ')}` : 'Nothing queued.');
        for (const s of r.synced) await logAudit('csc-offline-app', 'CSC_QUEUE_SYNCED', 'OFFLINE_SYNC_SAME_ID', `${s.provisionalId} synced as ${s.syncedCaseId}${s.mergedIntoExisting ? ' (reused existing case)' : ''}`);
        bumpCases();
        loadQueue();
    }

    return (
        <div style={k.wrap}>
            <h2 style={k.h2}>{uiLanguage === 'hi' ? 'कम नेटवर्क और ऑफलाइन' : <>Low-bandwidth &amp; offline</>}</h2>
            <p style={k.intro}>{uiLanguage === 'hi' ? '2G फ़ोन वाला किसान या बिना नेटवर्क वाला CSC भी नुकसान दर्ज करा सकता है। HAQSETU केवल केस खोलता है; बीमा रिपोर्ट कोई व्यक्ति 14447 या ऐप से दर्ज करता है।' : <>
                Pillar 3: a farmer with only a 2G phone, or a CSC with no network, can still get a loss on record. Neither path ever claims to have <em>filed</em> anything - HAQSETU opens a case, and a person files via 14447 or the app.
                Intent is read by plain keyword rules (no model): <StatusTag kind="BUILT" />.
            </>}</p>
            <div style={k.grid2}>
                <div style={k.card}>
                    <h3 style={k.h3}>{uiLanguage === 'hi' ? 'SMS कमांड' : <>SMS commands</>} <StatusTag kind="BUILT" /> <StatusTag kind="SIMULATED" note="No real SMS gateway" /></h3>
                    <p style={k.note}>{uiLanguage === 'hi' ? 'HAQSETU शॉर्ट कोड पर SMS करें: HAQ OLE KAL, HAQ JAANWAR, STATUS, STOP, HELP। अनजान नंबर की रिपोर्ट UNVERIFIED (L1) रहती है।' : <>Text the HAQSETU short code. Try <code>HAQ OLE KAL</code> (hail yesterday), <code>HAQ JAANWAR</code> (animal, no date → officer told at once), <code>STATUS</code>, <code>STOP</code>, <code>HELP</code>. From the unregistered number a report is accepted but marked UNVERIFIED (L1), and STATUS is refused.</>}</p>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', margin: '8px 0' }}>
                        <select style={k.input} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Sender number">
                            <option value={REGISTERED_DEMO_PHONE}>From 98765 43210 (registered)</option>
                            <option value={UNREGISTERED}>From 90000 11111 (not registered)</option>
                        </select>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
                        {['HAQ OLE KAL', 'HAQ JAANWAR', 'HAQ PAANI AAJ', 'STATUS', 'STOP', 'HELP'].map((q) => <button key={q} style={k.btn} onClick={() => { setText(q); send(q); }}>{q}</button>)}
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                        <input style={{ ...k.input, flex: 1 }} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} aria-label="SMS text" />
                        <button style={k.btnPrimary} onClick={() => send()} disabled={busy}>{uiLanguage === 'hi' ? 'भेजें' : <>Send</>}</button>
                    </div>
                    <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '320px', overflowY: 'auto' }}>
                        {thread.length === 0 && <p style={k.note}>{uiLanguage === 'hi' ? 'अभी कोई संदेश नहीं।' : <>No messages yet.</>}</p>}
                        {thread.map((m, i) => (
                            <div key={i} style={{ alignSelf: m.dir === 'in' ? 'flex-end' : 'flex-start', maxWidth: '92%', padding: '8px 11px', borderRadius: '10px', fontSize: '12.5px', backgroundColor: m.dir === 'in' ? p.accent + '33' : p.bgSunken, color: p.text }}>
                                {m.text}
                                {m.note && <div style={{ fontSize: '12px', color: p.textFaint, marginTop: '3px' }}>{m.note}</div>}
                            </div>
                        ))}
                    </div>
                    <p style={{ ...k.note, marginTop: '8px' }}>{uiLanguage === 'hi' ? 'जवाबों में कभी राशि, बैंक विवरण या योजना की स्थिति नहीं होती।' : <>Replies never carry amounts, bank details or scheme status. Replies to the registered number also land in the SMS inbox on the Farmer call tab.</>}</p>
                </div>

                <div style={k.card}>
                    <h3 style={k.h3}>{uiLanguage === 'hi' ? 'ऑफलाइन CSC ऐप' : <>Offline CSC app</>} <StatusTag kind="BUILT" /> <StatusTag kind="SIMULATED" note="Network toggle simulates connectivity" /></h3>
                    <p style={k.note}>{uiLanguage === 'hi' ? 'बिना नेटवर्क भी रिपोर्ट ली जाती है। वही रिपोर्ट दोबारा डालने पर वही अस्थायी ID रहती है।' : <>The operator keeps taking reports with no network. Each gets a provisional ID derived from the dedup key, so keying the same report twice reuses the same ID. On sync it goes through the real case store (exact duplicates reused, near-duplicates flagged for a person to merge).</>}</p>
                    <div style={{ margin: '8px 0', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <button style={online ? k.btn : { ...k.btn, borderColor: p.danger, color: p.dangerText }} onClick={() => setOnline((o) => !o)}>{online ? '● Network: ONLINE' : '○ Network: OFFLINE'}</button>
                        <select style={k.input} value={peril} onChange={(e) => setPeril(e.target.value as Peril)} aria-label="Peril">{PERILS.map((x) => <option key={x.peril} value={x.peril}>{x.label}</option>)}</select>
                        <select style={k.input} value={daysAgo} onChange={(e) => setDaysAgo(Number(e.target.value))} aria-label="When"><option value={0}>Today</option><option value={1}>Yesterday</option><option value={2}>2 days ago</option></select>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button style={k.btnPrimary} onClick={takeReport}>{uiLanguage === 'hi' ? 'रिपोर्ट लें' : <>Take report</>}</button>
                        <button style={k.btn} onClick={sync}>{uiLanguage === 'hi' ? 'कतार सिंक करें' : <>Sync queue</>}</button>
                    </div>
                    {csc && <p style={{ ...k.info, marginTop: '10px' }}>{csc}</p>}
                    <div style={{ ...k.scroll, marginTop: '10px' }}>
                        <table style={k.table}>
                            <thead><tr><th style={k.th}>{uiLanguage === 'hi' ? 'अस्थायी ID' : <>Provisional ID</>}</th><th style={k.th}>{uiLanguage === 'hi' ? 'क्या' : <>What</>}</th><th style={k.th}>{uiLanguage === 'hi' ? 'कितनी बार' : <>Keyed</>}</th><th style={k.th}>{uiLanguage === 'hi' ? 'स्थिति' : <>State</>}</th></tr></thead>
                            <tbody>
                                {queue.length === 0 && <tr><td style={k.td} colSpan={4}>{uiLanguage === 'hi' ? 'कतार खाली है।' : <>Queue is empty.</>}</td></tr>}
                                {queue.map((q) => (
                                    <tr key={q.provisionalId}>
                                        <td style={k.td}><strong>{q.provisionalId}</strong></td>
                                        <td style={k.td}>{q.input.peril.replace(/_/g, ' ')} · {q.input.statedEventIso.slice(0, 10)}</td>
                                        <td style={k.td}>{q.attempts}×</td>
                                        <td style={k.td}>{q.status === 'QUEUED' ? <span style={{ color: p.dangerText, fontWeight: 700 }}>QUEUED - NOT FILED</span> : <span style={{ color: p.successText, fontWeight: 700 }}>synced → {q.syncedCaseId}{q.mergedIntoExisting ? ' (reused)' : ''}</span>}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}
