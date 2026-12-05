// CSC / Saathi screen (deck): check land + policy, then add the 14447 ticket and the photo reference.
import { listBookings, updateBooking, DOCUMENTS, RECORD_CHECKS, BOOKINGS_CHANGED, type Booking, type DocKey } from '../domain/helpdesk';
import { useEffect, useState } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import { kit } from './ui';
import StatusTag from './StatusTag';
import { listAllCases, officerAction } from '../domain/caseStore';
import { getConsents, hasActiveConsent } from '../domain/consentLedger';
import type { CaseRecord } from '../domain/types';

function VisitBookings() {
    const { theme, uiLanguage, logAudit } = useDemoState();
    const p = getPalette(theme);
    const k = kit(p);
    const x = (en: string, hi: string) => (uiLanguage === 'hi' ? hi : en);
    const [items, setItems] = useState<Booking[]>([]);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        const load = () => void listBookings().then((r) => { setItems(r.items); setFailed(r.failed); });
        load();
        window.addEventListener(BOOKINGS_CHANGED, load);
        return () => window.removeEventListener(BOOKINGS_CHANGED, load);
    }, []);
    async function tick(b: Booking, key: DocKey) {
        const next = { ...b, checklist: { ...b.checklist, [key]: !b.checklist[key] } };
        await updateBooking(next);
        void logAudit('CSC operator', 'CSC_DOCUMENT_CHECK', 'HELPDESK', `${b.id}: ${key} ${next.checklist[key] ? 'checked' : 'unchecked'}`);
    }
    async function done(b: Booking) {
        await updateBooking({ ...b, status: 'DONE' });
        void logAudit('CSC operator', 'CSC_VISIT_DONE', 'HELPDESK', `${b.id} (${b.kind === 'saathi_home_photo' ? 'Saathi home photo' : 'CSC visit'}) marked done`);
    }
    return (
        <div style={{ ...k.card, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <h3 style={k.h3}>{x('Visits booked from calls', 'कॉल से बुक हुई विज़िट')}</h3>
            {failed && <p style={k.info}>{x('Could not read bookings from storage.', 'बुकिंग पढ़ी नहीं जा सकी।')}</p>}
            {!items.length && !failed && <p style={k.small}>{x('No visits yet. A farmer books one on the call (main menu 4, or 4 at the end of the call); wild-animal cases can book a Saathi home visit for the app photo.', 'अभी कोई विज़िट नहीं।')}</p>}
            {items.map((b) => (
                <div key={b.id} style={{ border: `1px solid ${p.border}`, borderRadius: 10, padding: '8px 10px', opacity: b.status === 'DONE' ? 0.55 : 1 }}>
                    <div style={{ ...k.small, fontWeight: 700, color: p.text }}>{b.kind === 'saathi_home_photo' ? x('Saathi home visit (app photo)', 'साथी घर विज़िट (ऐप फोटो)') : x('CSC visit', 'CSC विज़िट')} · {b.slotLabel} · {b.maskedPhone}{b.caseId ? ` · ${b.caseId}` : ''}</div>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
                        {RECORD_CHECKS.map((r) => {
                            const st = b.records?.[r.key] ?? 'verified';
                            return <span key={r.key} title={r.source} style={{ ...k.small, padding: '2px 8px', borderRadius: 999, background: st === 'verified' ? p.successBg : p.dangerBg, color: st === 'verified' ? p.successText : p.dangerText, fontWeight: 700 }}>{st === 'verified' ? '✓' : '⚠'} {x(r.en, r.hi)} · {st === 'verified' ? x('verified from record', 'रिकॉर्ड से जाँचा') : x('mismatch — ask for paper', 'मेल नहीं — कागज़ माँगें')}</span>;
                        })}
                    </div>
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 6 }}>
                        {DOCUMENTS.map((d) => (
                            <label key={d.key} style={{ ...k.small, display: 'flex', gap: 6, alignItems: 'center' }}>
                                <input type="checkbox" checked={b.checklist[d.key]} disabled={b.status === 'DONE'} onChange={() => void tick(b, d.key)} />{d.en}
                            </label>
                        ))}
                        {b.status === 'BOOKED' ? <button style={k.btn} onClick={() => void done(b)}>{x('Mark visit done', 'विज़िट पूरी')}</button> : <span style={k.small}>{x('done', 'पूरी')}</span>}
                    </div>
                </div>
            ))}
            <p style={k.small}>{x('Records are checked against the source systems (demo adapters): no uploads, no paper unless a record does not match. Synthetic data.', 'रिकॉर्ड स्रोत सिस्टम से जाँचे जाते हैं (डेमो): कोई अपलोड नहीं, कागज़ सिर्फ़ तब जब रिकॉर्ड मेल न खाए।')}</p>
        </div>
    );
}

export default function SaathiView() {
    const { theme, uiLanguage, smsFails, casesVersion, bumpCases, logAudit } = useDemoState();
    const p = getPalette(theme);
    const k = kit(p);
    const x = (en: string, hi: string) => (uiLanguage === 'hi' ? hi : en);
    const [cases, setCases] = useState<CaseRecord[]>([]);
    const [allowed, setAllowed] = useState<Record<string, boolean>>({});
    const [id, setId] = useState('');
    const [land, setLand] = useState(false);
    const [policy, setPolicy] = useState(false);
    const [ticket, setTicket] = useState('');
    const [photo, setPhoto] = useState('');
    const [identity, setIdentity] = useState(false);
    const [geo, setGeo] = useState(false);
    const [msg, setMsg] = useState('');

    useEffect(() => {
        (async () => {
            const open = (await listAllCases()).items.filter((c) => c.status !== 'CLOSED');
            const a: Record<string, boolean> = {};
            for (const c of open) a[c.farmerId] = hasActiveConsent(await getConsents(c.farmerId), 'C');
            setCases(open);
            setAllowed(a);
        })();
    }, [casesVersion]);

    const sel = cases.find((c) => c.caseId === id);
    const wild = sel?.peril === 'wild_animal';
    const checked = land && policy;

    function pick(v: string) { setId(v); setLand(false); setPolicy(false); setTicket(''); setPhoto(''); setGeo(false); setIdentity(false); setMsg(''); }

    async function save() {
        if (!sel) return;
        const actor = 'CSC/Saathi';
        if (identity) await officerAction(sel.caseId, 'CSC_IDENTITY_CHECK', actor);
        if (ticket.trim() && !sel.ticket.trim()) await officerAction(sel.caseId, 'RECORD_TICKET', actor, undefined, { ticket, smsFails });
        if (photo.trim() && sel.photoDue && (!wild || geo)) await officerAction(sel.caseId, 'CONFIRM_PHOTO_RECEIVED', actor, undefined, { photoRef: photo, geoAppPhoto: geo, smsFails });
        await logAudit(actor, 'SAATHI_UPDATE', 'CSC_LAND_POLICY_CHECK', `Case ${sel.caseId}: land and policy checked; identity ${identity ? 'matched' : 'not checked'}; ticket ${ticket.trim() || '-'}; photo ref ${photo.trim() || '-'}`);
        setMsg(x('Saved to the case. It now shows on the officer dashboard.', 'केस में सेव हो गया। अब अधिकारी डैशबोर्ड पर दिखेगा।'));
        setTicket(''); setPhoto('');
        bumpCases();
    }

    const box = (v: boolean, set: (b: boolean) => void, label: string) => (
        <label style={{ ...k.small, display: 'flex', gap: '8px', alignItems: 'center' }}><input type="checkbox" checked={v} onChange={(e) => set(e.target.checked)} />{label}</label>
    );

    return (
        <div style={k.wrap}>
            <h2 style={k.h2}>{x('CSC / Saathi desk', 'CSC / साथी डेस्क')}</h2>
            <p style={k.intro}>{x('Check land and policy, then add the 14447 ticket and photo reference. HAQSETU files nothing itself.', 'ज़मीन और पॉलिसी जाँचें, फिर 14447 टिकट और फोटो रेफ़रेंस जोड़ें। HAQSETU खुद कुछ दर्ज नहीं करता।')} <StatusTag kind="SIMULATED" note="No Saathi login or real land-record lookup" /></p>
            <div style={{ ...k.card, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <select style={k.input} value={id} onChange={(e) => pick(e.target.value)} aria-label="Case">
                    <option value="">{x('Select an open case', 'खुला केस चुनें')}</option>
                    {cases.map((c) => <option key={c.caseId} value={c.caseId}>{c.caseId} · {c.farmerMaskedPhone}</option>)}
                </select>
                {sel && !allowed[sel.farmerId] && <p style={k.info}>{x('The farmer has not granted consent C, so details are hidden. Status only: ', 'किसान ने सहमति C नहीं दी है, इसलिए विवरण छिपा है। केवल स्थिति: ')}{sel.status}</p>}
                {sel && allowed[sel.farmerId] && (<>
                    <p style={k.small}>{sel.peril.replace(/_/g, ' ')} · {x('survey', 'सर्वे')} {sel.surveyNumber} · {x('policy', 'पॉलिसी')} {sel.policyRef} · ticket: {sel.ticket || '—'} · photo: {sel.photoDue ? 'DUE' : sel.photoRef ?? 'recorded'}</p>
                    {box(land, setLand, x('Land record checked', 'ज़मीन का रिकॉर्ड जाँचा'))}
                    {box(policy, setPolicy, x('Policy checked', 'पॉलिसी जाँची'))}
                    {(sel.identityLevel ?? 'L1') === 'L1' && box(identity, setIdentity, x('Identity matched with enrolment record (L1 → L2)', 'पहचान नामांकन रिकॉर्ड से मिलाई (L1 → L2)'))}
                    {!sel.ticket.trim() && <input style={k.input} value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder={x('14447 / app ticket', '14447 / ऐप टिकट')} aria-label="Ticket" />}
                    {sel.photoDue && <input style={k.input} value={photo} onChange={(e) => setPhoto(e.target.value)} placeholder={x('Photo reference', 'फोटो रेफ़रेंस')} aria-label="Photo reference" />}
                    {sel.photoDue && wild && box(geo, setGeo, x('Geotagged Crop Insurance App photo (required for wild animal)', 'जियोटैग वाली Crop Insurance App फोटो (जंगली जानवर के लिए ज़रूरी)'))}
                    <div><button style={checked ? k.btnPrimary : k.btn} disabled={!checked} onClick={save}>{x('Save to case', 'केस में सेव करें')}</button></div>
                </>)}
                {msg && <p style={k.ok}>{msg}</p>}
            </div>
            <VisitBookings />
        </div>
    );
}
