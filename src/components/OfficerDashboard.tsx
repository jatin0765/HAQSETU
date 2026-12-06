// Officer dashboard (deck slide 4, "What the officer sees"): open cases by hours left, 'uncertain' near the top, completed
// last; a ticket alone is not 'complete' if a required photo is due; IDs masked; rule version and list date shown; views logged.
// Plus the failure-drill surfaces: callback queue with low-confidence flags, 'not reached' counter, queue-age alert, backup officer.
import { useState, useEffect, useCallback } from 'react';
import DeadlineGuardian from './DeadlineGuardian';
import { useDemoState } from './DemoState';
import { getPalette, Palette } from './theme';
import AuditLogViewer from './AuditLogViewer';
import CaseTimelineView from './CaseTimelineView';
import { SPEECH_CONFIDENCE } from '../config/ai';
import { listAllCases, officerAction, listAllPmKisanCases } from '../domain/caseStore';
import { sharingAllowed } from '../domain/consentLedger';
import { CaseRecord, CaseStatus } from '../domain/types';
import { RULE_VERSION } from '../domain/rulesEngine';
import { ensureSeedCases } from '../domain/seed';
import { sortQueue, effectiveStatus, hoursSince, isComplete, QUEUE_AGE_ALERT_HOURS, queueAgeHours } from '../domain/guardian';
import { weatherSignalsFor, WeatherSignal } from '../domain/alerts';
import { listCallbacks, completeCallback, listContacts, noResponseSummary, CallbackRequest, OUTREACH_CHANGED_EVENT } from '../domain/outreach';
import StatusTag from './StatusTag';

export const TIER2_LIST_DATE = '28 Nov';

function statusColors(status: CaseStatus, p: Palette): { bg: string; fg: string } {
    if (status === 'AT_RISK') return { bg: p.dangerBg, fg: p.dangerText };
    if (status === 'UNCERTAIN') return { bg: p.accent + '33', fg: p.text };
    if (status === 'PHOTO_DUE') return { bg: p.infoBg, fg: p.infoText };
    if (status === 'CLOSED') return { bg: p.borderStrong + '33', fg: p.textMuted };
    if (status === 'WINDOW_PASSED') return { bg: p.dangerBg, fg: p.dangerText };
    return { bg: p.successBg, fg: p.successText };
}
function pill(status: CaseStatus, p: Palette): React.CSSProperties {
    const c = statusColors(status, p);
    return { display: 'inline-block', fontSize: '12px', fontWeight: 700, padding: '3px 9px', borderRadius: '999px', backgroundColor: c.bg, color: c.fg, whiteSpace: 'nowrap' };
}

const UNASSIGNED_BLOCK = 'Unassigned block';
const blockOf = (c: CaseRecord) => c.block ?? UNASSIGNED_BLOCK;
function precisionFor(c: CaseRecord): 'exact' | 'day' | 'unknown' {
    if (c.dateCertainty === 'uncertain') return 'unknown';
    return c.datePrecision ?? 'exact';
}
const perilLabel = (c: CaseRecord) => c.peril.replace(/_/g, ' ');
function eventLabel(c: CaseRecord, nowMs: number): string {
    if (c.dateCertainty === 'uncertain') return `${perilLabel(c)}, date not sure`;
    const d = Math.floor(hoursSince(c.statedEventIso, nowMs) / 24);
    const when = d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
    return `${perilLabel(c)}, ${when}`;
}
function hoursLeftLabel(c: CaseRecord, nowMs: number): string {
    const precision = precisionFor(c);
    if (precision === 'unknown') return 'check';
    if (c.peril === 'drought') return 'no 72 h (review)';
    const left = Math.max(0, 72 - hoursSince(c.statedEventIso, nowMs));
    return precision === 'day' ? `≤ ${left.toFixed(0)} h` : `${left.toFixed(0)} h`;
}
const WEATHER_LABEL: Record<WeatherSignal, string> = { supports: 'supports', no_data: 'no data', not_shown: 'not shown', 'n/a': 'n/a' };

export default function OfficerDashboard() {
    const { theme, officer, logAudit, officerUnavailable, smsFails, nowMs, casesVersion, bumpCases, clockOffsetHours } = useDemoState();
    const p = getPalette(theme);
    const [cases, setCases] = useState<CaseRecord[]>([]);
    // Scope B (sharing with the officer and insurer): without it the officer sees no case details.
    const [shareOk, setShareOk] = useState<Set<string>>(new Set());
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [showAudit, setShowAudit] = useState(false);
    const [loaded, setLoaded] = useState(false);
    const [closingCaseId, setClosingCaseId] = useState<string | null>(null);
    const [closureNote, setClosureNote] = useState('');
    const [query, setQuery] = useState('');
    const [ticketInput, setTicketInput] = useState('');
    const [pmKisanCount, setPmKisanCount] = useState<number | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [blockFilter, setBlockFilter] = useState<string>('all');
    const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
    const [weather, setWeather] = useState<Record<string, WeatherSignal>>({});
    const [callbacks, setCallbacks] = useState<CallbackRequest[]>([]);
    const [noResponse, setNoResponse] = useState<Record<string, { attempts: number; notReached: number; everReached: boolean }>>({});
    const actor = officer?.name ?? 'officer';

    const refresh = useCallback(async () => {
        setLoadError(null);
        const seeded = await ensureSeedCases();
        if (seeded.failed) { setLoadError('Could not read the case store.'); setLoaded(true); return; }
        const stored = await listAllCases();
        if (stored.failed) { setLoadError(stored.errorMessage ?? 'Could not load the case store.'); setLoaded(true); return; }
        const ok = new Set<string>();
        for (const id of new Set(stored.items.map((c) => c.farmerId))) { if (await sharingAllowed(id)) ok.add(id); }
        setShareOk(ok);
        setCases(stored.items);
        setSelectedId((cur) => cur ?? sortQueue(stored.items.filter((c) => ok.has(c.farmerId)), nowMs())[0]?.caseId ?? null);
        const pm = await listAllPmKisanCases();
        setPmKisanCount(pm.failed ? null : pm.items.length);
        const cb = await listCallbacks();
        setCallbacks(cb.items);
        const ct = await listContacts();
        setNoResponse(noResponseSummary(ct.items));
        setLoaded(true);
        weatherSignalsFor(stored.items).then(setWeather).catch(() => undefined);
    }, []);

    useEffect(() => { refresh(); }, [casesVersion]);
    useEffect(() => {
        const h = () => refresh();
        window.addEventListener(OUTREACH_CHANGED_EVENT, h);
        return () => window.removeEventListener(OUTREACH_CHANGED_EVENT, h);
    }, [refresh]);
    useEffect(() => { logAudit(actor, 'DASHBOARD_VIEWED', 'OFFICER_VIEW_LOGGED', `${actor} opened the block queue (masked IDs only)`); }, []);

    function selectCase(id: string) {
        setSelectedId(id);
        const c = cases.find((x) => x.caseId === id);
        if (c) logAudit(actor, 'CASE_VIEWED', 'OFFICER_VIEW_LOGGED', `${actor} viewed case ${c.caseId} (${c.farmerMaskedPhone}) — view logged`);
    }

    const styles: Record<string, React.CSSProperties> = {
        wrap: { display: 'flex', flexDirection: 'column', gap: '16px' },
        headerRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '8px' },
        h2: { fontSize: '18px', fontWeight: 700, margin: 0, color: p.text },
        officerLine: { fontSize: '12.5px', color: p.textMuted, margin: 0 },
        metaNote: { fontSize: '12px', color: p.textFaint, margin: 0 },
        boardWrap: { overflowX: 'auto', border: `1px solid ${p.border}`, borderRadius: '10px', backgroundColor: p.cardBg },
        table: { width: '100%', borderCollapse: 'collapse', minWidth: '860px' },
        th: { textAlign: 'left', fontSize: '12px', color: p.textFaint, fontWeight: 700, padding: '10px 12px', borderBottom: `1px solid ${p.border}`, whiteSpace: 'nowrap' },
        td: { fontSize: '13px', padding: '10px 12px', borderBottom: `1px solid ${p.border}`, color: p.text, verticalAlign: 'top' },
        actionBtn: { fontSize: '12px', padding: '5px 9px', borderRadius: '6px', border: `1px solid ${p.borderStrong}`, backgroundColor: 'transparent', color: p.text, cursor: 'pointer', marginRight: '6px', marginBottom: '4px' },
        actionBtnOff: { fontSize: '12px', padding: '5px 9px', borderRadius: '6px', border: `1px solid ${p.border}`, backgroundColor: 'transparent', color: p.textFaint, cursor: 'not-allowed', marginRight: '6px', marginBottom: '4px' },
        done: { fontSize: '12px', padding: '5px 9px', borderRadius: '6px', border: `1px solid ${p.success}`, backgroundColor: p.success, color: '#ffffff', marginRight: '6px', marginBottom: '4px', display: 'inline-block' },
        card: { backgroundColor: p.cardBg, border: `1px solid ${p.border}`, borderRadius: '10px', padding: '16px 18px' },
        cardTitle: { fontSize: '14px', fontWeight: 700, color: p.text, margin: '0 0 6px' },
        footerNote: { fontSize: '12px', color: p.textFaint, lineHeight: 1.5 },
        rowSelected: { backgroundColor: theme === 'light' ? '#fdf6ec' : '#241c0f' },
        persistNote: { fontSize: '12px', color: p.success, fontWeight: 600, margin: '2px 0 0' },
        auditToggle: { fontSize: '12px', padding: '7px 12px', borderRadius: '7px', border: `1px solid ${p.borderStrong}`, backgroundColor: showAudit ? p.accent : 'transparent', color: showAudit ? p.accentText : p.text, cursor: 'pointer', fontWeight: 600 },
        input: { padding: '7px 10px', borderRadius: '6px', border: `1px solid ${p.borderStrong}`, backgroundColor: p.cardBg, color: p.text, fontSize: '12.5px' },
        chip: { display: 'inline-block', fontSize: '12px', fontWeight: 700, padding: '2px 7px', borderRadius: '999px', marginRight: '4px', marginBottom: '3px', whiteSpace: 'nowrap' },
        emptyNote: { fontSize: '13px', color: p.textFaint, fontStyle: 'italic', padding: '20px', textAlign: 'center' },
    };
    const chip = (text: string, kind: 'red' | 'amber' | 'blue' | 'grey'): React.ReactElement => {
        const m = { red: [p.dangerBg, p.dangerText], amber: [p.accent + '33', p.text], blue: [p.infoBg, p.infoText], grey: [p.bgSunken, p.textMuted] }[kind];
        return <span style={{ ...styles.chip, backgroundColor: m[0], color: m[1] }}>{text}</span>;
    };

    /** Runs an officer action, shows what happened to the farmer's SMS, refreshes, and logs it. */
    async function act(id: string, action: Parameters<typeof officerAction>[1], label: string, extra?: { geoAppPhoto?: boolean; outcome?: string; ticket?: string }, auditCode = 'OFC_ACTION') {
        const updated = await officerAction(id, action, actor, extra?.outcome, { smsFails, ticket: extra?.ticket, geoAppPhoto: extra?.geoAppPhoto });
        if (!updated) { setBanner({ ok: false, text: `⚠ ${label}: could not update ${id} (store error)` }); return; }
        const last = updated.timeline[updated.timeline.length - 1];
        if (last?.action === 'REVIEW_BLOCKED') setBanner({ ok: false, text: `⚠ ${label} blocked: the CSC identity check (L2) must happen before the officer reviews the file.` });
        else if (last?.action === 'FARMER_SMS_FAILED') setBanner({ ok: false, text: `⚠ ${label}: SMS to ${updated.farmerMaskedPhone} FAILED — the farmer has NOT been told. Call the farmer or ask the CSC.` });
        else if (last?.action === 'FARMER_SMS_SENT') setBanner({ ok: true, text: `✓ ${label}: SMS sent to ${updated.farmerMaskedPhone} (simulated gateway)${updated.farmerMaskedPhone === '****3210' ? " — visible on the farmer's phone in the Farmer call tab." : '.'}` });
        else setBanner({ ok: true, text: `✓ ${label} — ${id}` });
        await logAudit(actor, action, auditCode, `Case ${id}: ${label}${extra?.ticket ? ` (${extra.ticket})` : ''}${extra?.outcome ? ` — outcome: ${extra.outcome}` : ''}`);
        if (action === 'ESCALATE' && officerUnavailable) await logAudit(actor, 'ESCALATE_TO_BACKUP', 'OFC_UNAVAILABLE_BACKUP', `Case ${id} escalated — primary officer unreachable, routed to backup officer (R. Mallick) instead of stalling`);
        bumpCases();
        await refresh();
    }

    const now = nowMs();
    const shared = cases.filter((c) => shareOk.has(c.farmerId));
    const hiddenNoConsent = cases.length - shared.length;
    const blocks = Array.from(new Set(shared.map(blockOf))).sort();
    const filtered = blockFilter === 'all' ? shared : shared.filter((c) => blockOf(c) === blockFilter);
    const q = query.trim().toLowerCase();
    const visible = sortQueue(q ? filtered.filter((c) => `${c.caseId} ${c.farmerMaskedPhone} ${c.peril.replace(/_/g, ' ')} ${c.ticket}`.toLowerCase().includes(q)) : filtered, now);
    const selected = visible.find((c) => c.caseId === selectedId) ?? visible[0] ?? null;
    const openCallbacks = callbacks.filter((c) => c.status === 'OPEN');
    const lowConf = openCallbacks.filter((c) => c.lowConfidenceFlag).length;
    const notReachedPhones = Object.entries(noResponse).filter(([, v]: [string, { notReached: number; everReached: boolean }]) => v.notReached > 0 && !v.everReached).map(([k]) => k);
    const queueAgeAlerts = visible.filter((c) => c.status !== 'CLOSED' && !c.reviewed && !isComplete(c) && queueAgeHours(c, now) >= QUEUE_AGE_ALERT_HOURS);

    return (
        <div style={styles.wrap}>
            <div style={styles.headerRow}>
                <div>
                    <h2 style={styles.h2}>HAQSETU · Officer dashboard · Block queue</h2>
                    {officer && <p style={styles.officerLine}>Signed in as {officer.name} ({officer.badge}) · {officer.block} · IDs are masked; every view is logged</p>}
                    {loaded && <p style={styles.persistNote}>✓ Live from the persisted case store — farmer, SMS and CSC-offline cases appear here by themselves{clockOffsetHours ? ` · demo clock +${clockOffsetHours} h` : ''}</p>}
                    {officerUnavailable && <p style={{ fontSize: '12px', color: p.dangerText, fontWeight: 600, margin: '2px 0 0' }}>⚠ Primary officer unreachable (demo switch) — at-risk cases route to backup officer R. Mallick</p>}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <label style={{ fontSize: '12px', color: p.textMuted, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        Block
                        <select value={blockFilter} onChange={(e) => setBlockFilter(e.target.value)} aria-label="Filter cases by block" style={styles.input}>
                            <option value="all">All blocks</option>
                            {blocks.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                    </label>
                    <button style={styles.actionBtn} onClick={refresh}>↻ Refresh</button>
                    <button style={styles.auditToggle} onClick={() => setShowAudit((s) => !s)}>{showAudit ? 'Hide audit log' : 'View audit log'}</button>
                </div>
            </div>

            {/* Counters the deck says a human must be able to see */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
                {[
                    { n: visible.filter((c) => effectiveStatus(c, now) === 'AT_RISK' || effectiveStatus(c, now) === 'WINDOW_PASSED').length, l: 'At risk / window passed', bad: true },
                    { n: openCallbacks.length, l: `Callback queue${lowConf ? ` · ${lowConf} low-confidence` : ''}`, bad: lowConf > 0 },
                    { n: notReachedPhones.length, l: 'Not reached (no-response report)', bad: notReachedPhones.length > 0 },
                    { n: queueAgeAlerts.length, l: `Queue-age alert (> ${QUEUE_AGE_ALERT_HOURS} h unreviewed)`, bad: queueAgeAlerts.length > 0 },
                ].map((k) => (
                    <div key={k.l} style={{ ...styles.card, padding: '10px 14px', borderColor: k.bad && k.n > 0 ? p.danger : p.border }}>
                        <div style={{ fontSize: '22px', fontWeight: 800, color: k.bad && k.n > 0 ? p.dangerText : p.text }}>{k.n}</div>
                        <div style={{ fontSize: '12px', color: p.textMuted }}>{k.l}</div>
                    </div>
                ))}
            </div>

            {banner && (
                <div role="status" style={{ fontSize: '12.5px', fontWeight: 600, padding: '9px 12px', borderRadius: '8px', backgroundColor: banner.ok ? p.successBg : p.dangerBg, color: banner.ok ? p.successText : p.dangerText, display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                    <span>{banner.text}</span>
                    <button style={{ ...styles.actionBtn, marginRight: 0, marginBottom: 0 }} onClick={() => setBanner(null)}>Dismiss</button>
                </div>
            )}

            <input style={{ ...styles.input, width: '100%', maxWidth: '340px', marginBottom: '8px' }} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search case ID, phone, peril or ticket" aria-label="Search cases" />
            {loadError ? (
                <p style={{ ...styles.emptyNote, color: p.dangerText, fontStyle: 'normal' }}>⚠ Could not load the case store: {loadError} — a genuine storage failure, not "no cases yet".</p>
            ) : visible.length === 0 ? (
                <p style={styles.emptyNote}>{cases.length === 0 ? 'No cases yet.' : shared.length === 0 ? `${hiddenNoConsent} case${hiddenNoConsent === 1 ? '' : 's'} hidden: the farmer did not give sharing consent (scope B).` : q ? 'No case matches the search.' : `No cases in ${blockFilter}.`} Submit a report from the Farmer call or SMS tab — it appears here automatically.</p>
            ) : (
                <div style={styles.boardWrap}>
                    {hiddenNoConsent > 0 && (
                        <p data-hq-hidden-cases="1" style={{ margin: '0 0 8px', fontSize: 12.5, color: p.textMuted }}>
                            {hiddenNoConsent} case{hiddenNoConsent === 1 ? '' : 's'} hidden: the farmer did not give sharing consent (scope B). Details stay private; he files himself via 14447, and reminders still reach him if he allowed them.
                        </p>
                    )}
                    <table style={styles.table}>
                        <thead>
                            <tr>
                                <th style={styles.th}>Case</th><th style={styles.th}>Farmer</th><th style={styles.th}>Event</th><th style={styles.th}>Time left</th>
                                <th style={styles.th}>14447 ticket</th><th style={styles.th}>Weather</th><th style={styles.th}>Status</th><th style={styles.th}>Flags</th>
                            </tr>
                        </thead>
                        <tbody>
                            {visible.map((c) => {
                                const st = effectiveStatus(c, now);
                                const g = c.guardian;
                                const nr = noResponse[c.farmerMaskedPhone];
                                return (
                                    <tr key={c.caseId} onClick={() => selectCase(c.caseId)} style={{ cursor: 'pointer', ...(c.caseId === selected?.caseId ? styles.rowSelected : {}) }}>
                                        <td style={styles.td}><strong>{c.caseId}</strong><div style={{ fontSize: '12px', color: p.textFaint }}>{blockOf(c)}</div></td>
                                        <td style={styles.td}>{c.farmerMaskedPhone}</td>
                                        <td style={styles.td}>{eventLabel(c, now)}</td>
                                        <td style={styles.td}>{st === 'CLOSED' || st === 'COMPLETE' ? '—' : hoursLeftLabel(c, now)}</td>
                                        <td style={styles.td}>{c.ticket.trim() ? c.ticket : <strong style={{ color: p.dangerText }}>NONE</strong>}</td>
                                        <td style={styles.td}>{WEATHER_LABEL[weather[c.caseId] ?? 'no_data']}</td>
                                        <td style={styles.td}><span style={pill(st, p)}>{st.replace(/_/g, ' ')}</span></td>
                                        <td style={styles.td}>
                                            {g?.officerFlag && chip('⚑ flagged', 'amber')}
                                            {g?.seniorAlert && chip('senior alerted', 'red')}
                                            {g?.routedToBackup && chip('backup officer', 'red')}
                                            {(g?.notReached || (nr && nr.notReached > 0 && !nr.everReached)) && chip('not reached', 'red')}
                                            {c.unverifiedReporter && chip('unverified (L1)', 'grey')}
                                            {(c.identityLevel ?? 'L1') !== 'L1' && chip(c.identityLevel as string, 'blue')}
                                            {c.needsMergeReview && !c.needsMergeReview.resolved && chip(`merge? ${c.needsMergeReview.otherCaseId}`, 'amber')}
                                            {c.channel && c.channel !== 'call' && c.channel !== 'seed' && chip(c.channel === 'sms' ? 'via SMS' : 'via CSC offline', 'grey')}
                                            {c.trigger === 'inbound_call' && chip('farmer called in', 'blue')}
                                            {c.trigger === 'missed_call' && chip('missed call → called back', 'blue')}
                                            {c.trigger === 'alert_call' && chip('alert call', 'grey')}
                                            {c.timeline.some((t) => t.action === 'FAMILY_SMS_SENT') && chip('family SMS (consent D)', 'grey')}
                                            {queueAgeAlerts.some((q) => q.caseId === c.caseId) && chip(`waiting ${queueAgeHours(c, now).toFixed(0)} h`, 'red')}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {selected && selected.status !== 'CLOSED' && (
                <div style={styles.card}>
                    <h3 style={styles.cardTitle}>Actions · {selected.caseId} ({selected.farmerMaskedPhone})</h3>
                    <div style={{ fontSize: '12px', color: p.textMuted, marginBottom: '8px' }}>
                        Identity {selected.identityLevel ?? 'L1'} · {selected.unverifiedReporter ? 'reported from an UNVERIFIED number' : 'registered number'} · reviewed: {selected.reviewed ? 'yes' : 'no'} · photo: {selected.photoDue ? 'DUE' : 'recorded'} · {selected.ticket.trim() ? `ticket ${selected.ticket}` : 'NO 14447 ticket yet — HAQSETU has not filed anything'}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', marginBottom: '8px' }}>
                        {!selected.ticket.trim() ? (
                            <>
                                <input style={{ ...styles.input, width: '150px' }} value={ticketInput} onChange={(e) => setTicketInput(e.target.value)} placeholder="ticket from 14447 / app" aria-label="14447 ticket" />
                                <button style={ticketInput.trim() ? styles.actionBtn : styles.actionBtnOff} disabled={!ticketInput.trim()} onClick={() => { act(selected.caseId, 'RECORD_TICKET', 'Ticket recorded', { ticket: ticketInput.trim() }, 'OFC_TICKET'); setTicketInput(''); }}>Record 14447 ticket</button>
                            </>
                        ) : <span style={styles.done}>Ticket {selected.ticket}</span>}
                        {selected.photoDue ? <button style={styles.actionBtn} onClick={() => act(selected.caseId, 'CONFIRM_PHOTO_RECEIVED', 'Photo confirmed', selected.peril === 'wild_animal' ? { geoAppPhoto: true } : undefined, 'OFC_PHOTO_CONFIRM')}>{selected.peril === 'wild_animal' ? 'Confirm geotagged app photo' : 'Confirm photo received'}</button> : <span style={styles.done}>Photo recorded</span>}
                        {(selected.identityLevel ?? 'L1') === 'L1' ? <button style={styles.actionBtn} onClick={() => act(selected.caseId, 'CSC_IDENTITY_CHECK', 'CSC identity check', undefined, 'CSC_IDENTITY')}>CSC identity check (L1→L2)</button> : <span style={styles.done}>{selected.identityLevel}</span>}
                        {selected.reviewed ? <span style={styles.done}>Reviewed</span> : (selected.identityLevel ?? 'L1') === 'L1' ? <button style={styles.actionBtnOff} title="Blocked until the CSC has checked identity (L2)" onClick={() => act(selected.caseId, 'MARK_REVIEWED', 'Mark reviewed', undefined, 'OFC_REVIEW')}>Mark reviewed (needs L2)</button> : <button style={styles.actionBtn} onClick={() => act(selected.caseId, 'MARK_REVIEWED', 'Dossier reviewed', undefined, 'OFC_REVIEW')}>Mark reviewed</button>}
                        {selected.escalated ? <span style={styles.done}>Escalated</span> : <button style={styles.actionBtn} onClick={() => act(selected.caseId, 'ESCALATE', 'Escalated to senior officer', undefined, 'OFC_ESCALATE')}>Escalate</button>}
                        {selected.cscRequested ? <span style={styles.done}>CSC visit sent</span> : <button style={styles.actionBtn} onClick={() => act(selected.caseId, 'CSC_VISIT', 'CSC visit requested', undefined, 'OFC_CSC_VISIT')}>Send CSC visit</button>}
                        {selected.needsMergeReview && !selected.needsMergeReview.resolved && <button style={styles.actionBtn} onClick={() => act(selected.caseId, 'RESOLVE_MERGE', `Merge reviewed vs ${selected.needsMergeReview?.otherCaseId}`, undefined, 'OFC_MERGE')}>Resolve possible duplicate ({selected.needsMergeReview.otherCaseId})</button>}
                        <button style={styles.actionBtn} onClick={() => setClosingCaseId(selected.caseId)}>Close case</button>
                    </div>
                    <div style={{ fontSize: '12px', color: p.textFaint }}>Mark reviewed is not claim approval: the insurer assesses and settles. A ticket alone is not "complete" while a required photo is due.</div>
                </div>
            )}
            {selected?.status === 'CLOSED' && <p style={styles.footerNote}>Closed — no further actions. Outcome: {selected.closureOutcome}</p>}

            {closingCaseId && (
                <div style={{ ...styles.card, display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', backgroundColor: p.bgSunken }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 600, color: p.text }}>Close {closingCaseId} — documented outcome required (the farmer gets it by SMS):</span>
                    <input style={{ ...styles.input, flex: 1, minWidth: '200px' }} value={closureNote} onChange={(e) => setClosureNote(e.target.value)} placeholder="e.g. Insurer assessed the report; CSC confirmed photo received" />
                    <button style={styles.actionBtn} disabled={!closureNote.trim()} onClick={async () => { if (!closureNote.trim()) return; await act(closingCaseId, 'CLOSE', 'Case closed', { outcome: closureNote.trim() }, 'OFC_CLOSURE'); setClosingCaseId(null); setClosureNote(''); }}>Confirm closure</button>
                    <button style={styles.actionBtn} onClick={() => { setClosingCaseId(null); setClosureNote(''); }}>Cancel</button>
                </div>
            )}

            {selected && (
                <div style={styles.card}>
                    <h3 style={styles.cardTitle}>Deadline Guardian — {selected.caseId} ({selected.farmerMaskedPhone})</h3>
                    {selected.peril !== 'drought' && <DeadlineGuardian hoursElapsed={hoursSince(selected.statedEventIso, now)} precision={precisionFor(selected)} fired={selected.guardian?.fired} stopped={isComplete(selected) || !!selected.guardian?.stoppedAtIso} />}
                </div>
            )}

            <div style={styles.card}>
                <h3 style={styles.cardTitle}>Callback queue ({openCallbacks.length} open{lowConf ? ` · ${lowConf} with a low-confidence flag` : ''})</h3>
                {callbacks.length === 0 ? <p style={{ ...styles.footerNote, margin: 0 }}>No callbacks booked. They appear when speech is not understood twice and the keypad fails too, when a call drops, or when a farmer asks for one.</p> : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {callbacks.slice(0, 8).map((cb) => (
                            <div key={cb.id} style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', fontSize: '12.5px', opacity: cb.status === 'DONE' ? 0.5 : 1 }}>
                                <strong>{cb.maskedPhone}</strong>
                                <span>{cb.reason === 'FARMER_ASKED' ? 'farmer asked for a person' : cb.reason.replace(/_/g, ' ').toLowerCase()}</span>
                                {cb.preferredSlot && chip(`call ${cb.preferredSlot}`, 'blue')}
                                {cb.lowConfidenceFlag && chip('low-confidence flag', 'amber')}
                                {cb.caseId && <span style={{ color: p.textMuted }}>{cb.caseId}</span>}
                                <span style={{ color: p.textFaint }}>{new Date(cb.createdAtIso).toLocaleTimeString()}</span>
                                {cb.status === 'OPEN' ? <button style={styles.actionBtn} onClick={async () => { await completeCallback(cb); await logAudit(actor, 'CALLBACK_DONE', 'OFC_CALLBACK', `Callback ${cb.id} for ${cb.maskedPhone} completed by a person`); refresh(); }}>Mark called back</button> : <span style={{ color: p.successText }}>done</span>}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {selected && selected.answersMeta && selected.answersMeta.length > 0 && (() => {
                const low = selected.answersMeta.filter((a) => a.source === 'voice' && a.confidence != null && a.confidence < SPEECH_CONFIDENCE.high);
                return (
                    <section aria-label="How the farmer answered" style={styles.card}>
                        <h3 style={styles.cardTitle}>
                            How he answered — {selected.caseId}{' '}
                            {low.length > 0 && <span data-testid="low-conf-chip" style={{ marginLeft: 6, fontSize: 12, fontWeight: 800, padding: '2px 8px', borderRadius: 999, background: p.infoBg, color: p.infoText }}>low-confidence answer ({low.length})</span>}
                        </h3>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                            <thead><tr>{['Question', 'Source', 'Confidence', 'Confirmed'].map((h) => <th key={h} style={{ textAlign: 'left', padding: '4px 6px', color: p.textMuted, borderBottom: `1px solid ${p.border}` }}>{h}</th>)}</tr></thead>
                            <tbody>
                                {selected.answersMeta.map((a, i) => (
                                    <tr key={i}>
                                        <td style={{ padding: '4px 6px' }}>{a.question}</td>
                                        <td style={{ padding: '4px 6px' }}>{a.source === 'voice' ? '🎙 voice' : '⌨ key'}</td>
                                        <td style={{ padding: '4px 6px' }}>{a.confidence != null ? a.confidence.toFixed(2) : '—'}</td>
                                        <td style={{ padding: '4px 6px' }}>{a.confirmed ? 'yes' : 'read back only'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <p style={{ margin: '6px 0 0', fontSize: 12, color: p.textFaint }}>Confidence thresholds: high {SPEECH_CONFIDENCE.high}, low {SPEECH_CONFIDENCE.low} ({SPEECH_CONFIDENCE.source}). Transcripts are not shown here and are erased if the farmer withdraws consent.</p>
                    </section>
                );
            })()}
            {selected && <CaseTimelineView caseRecord={selected} />}
            {showAudit && <AuditLogViewer />}

            <p style={styles.footerNote}>
                Rules {cases[0]?.coverage.ruleVersion ?? RULE_VERSION} · Tier 2 list as of {TIER2_LIST_DATE} · demo data for the adapters{pmKisanCount !== null ? ` · ${pmKisanCount} PM-KISAN case(s) persisted` : ''} · views logged<br />
                <StatusTag kind="BUILT" /> queue order (open by hours left, uncertain near the top, completed last), 14447-ticket tracking, photo-due logic, identity ladder gate, Deadline Guardian dispatch, callback queue, not-reached counter, queue-age alert, backup-officer routing, rainfall signal, hash-chained audit log · <StatusTag kind="SIMULATED" /> SMS gateway, telephony, policy/land/PM-KISAN adapters, sample weather when the backend is not running.
            </p>
        </div>
    );
}
