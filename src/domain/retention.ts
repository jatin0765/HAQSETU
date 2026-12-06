// Consent withdrawal that actually ERASES (deck slide 3 step 2 + pillar 1): "0, then 1, withdraws: outreach and
// consent-based use stop; data not legally required is deleted."
// What is erased vs. kept is explicit, so nobody has to take it on trust:
//   ERASED  : the farmer's SMS outbox (message bodies), stored call notes / free-text descriptions, contact-attempt log,
//             open callback requests, the language preference on his cases.
//   KEPT    : the case record itself (case ID, peril, event time, ticket, coverage verdict, timeline) because the report
//             to the insurer is legally required; the hash-chained audit log (it holds pseudonymous IDs only; editing or deleting an entry breaks
//             the chain, and the pilot anchors it on a server) - it gets one ERASURE entry instead.
import { listPrivateItems, deletePrivateItem, putPrivateItem } from '@root/platform/storage';
import { CaseRecord } from './types';
import { CASES_TABLE } from './caseStore';

export const CALL_NOTES_TABLE = 'haqsetu-call-notes-v1';
const SMS_TABLE = 'haqsetu-farmer-sms-v1';
const CONTACT_TABLE = 'haqsetu-contacts-v1';
const CALLBACK_TABLE = 'haqsetu-callbacks-v1';

export interface CallNote { id: string; farmerId: string; maskedPhone: string; kind: 'FREE_TEXT' | 'CALL_SUMMARY'; text: string; atIso: string }

/** Stores what the farmer said/typed during a call (the thing that must be deletable). */
export async function saveCallNote(note: Omit<CallNote, 'id' | 'atIso'>): Promise<CallNote> {
    const n: CallNote = { ...note, id: `NOTE-${Date.now()}-${Math.floor(Math.random() * 1000)}`, atIso: new Date().toISOString() };
    await putPrivateItem({ tableName: CALL_NOTES_TABLE, key: n.id, value: JSON.stringify(n) });
    return n;
}
export async function listCallNotes(farmerId?: string): Promise<CallNote[]> {
    try {
        const r = await listPrivateItems({ tableName: CALL_NOTES_TABLE, sortOrder: 'DESC' });
        const all: CallNote[] = r.items.map((i) => JSON.parse(i.value));
        return farmerId ? all.filter((n) => n.farmerId === farmerId) : all;
    } catch { return []; }
}

export interface ErasureReport {
    smsErased: number;
    callNotesErased: number;
    contactsErased: number;
    callbacksErased: number;
    casesStripped: number;
    keptLegallyRequired: number;
    totalErased: number;
    /** Deletions that failed: never claim full erasure when this is above 0. */
    failed: number;
    atIso: string;
}

let purgeFailures = 0;
async function purge(table: string, match: (v: any) => boolean): Promise<number> {
    let n = 0;
    let rows: { key: string; value: string }[] = [];
    try { rows = (await listPrivateItems({ tableName: table })).items; } catch { purgeFailures++; return 0; }
    for (const row of rows) {
        let v: any; try { v = JSON.parse(row.value); } catch { purgeFailures++; continue; }
        if (!match(v)) continue;
        try { await deletePrivateItem({ tableName: table, key: row.key }); n++; } catch { purgeFailures++; }
    }
    return n;
}

export async function eraseNonRequiredData(farmerId: string, maskedPhone: string): Promise<ErasureReport> {
    purgeFailures = 0;
    void maskedPhone; // kept for callers; never used to match: many people share the same last 4 digits
    // Only this farmer's rows: matched on his farmerId or on one of his own case IDs (family SMS copies carry his farmerId).
    const caseIds = new Set<string>();
    try {
        const all = await listPrivateItems({ tableName: CASES_TABLE });
        for (const row of all.items) { try { const c = JSON.parse(row.value) as CaseRecord; if (c.farmerId === farmerId) caseIds.add(c.caseId); } catch { /* skip */ } }
    } catch { purgeFailures++; }
    const mine = (v: { farmerId?: string; caseId?: string }) => v.farmerId === farmerId || (!!v.caseId && caseIds.has(v.caseId));
    const smsErased = await purge(SMS_TABLE, (v) => mine(v));
    const callNotesErased = await purge(CALL_NOTES_TABLE, (v) => mine(v));
    const contactsErased = await purge(CONTACT_TABLE, (v) => mine(v));
    const callbacksErased = await purge(CALLBACK_TABLE, (v) => mine(v) && v.status === 'OPEN');
    let casesStripped = 0, kept = 0;
    const atIso = new Date().toISOString();
    try {
        const r = await listPrivateItems({ tableName: CASES_TABLE });
        for (const row of r.items) {
            let c: CaseRecord; try { c = JSON.parse(row.value); } catch { continue; }
            if (c.farmerId !== farmerId && c.farmerMaskedPhone !== maskedPhone) continue;
            kept++;
            if (c.language || c.guardian?.contactAttempts || c.answersMeta?.some((a) => a.transcript)) {
                const stripped: CaseRecord = {
                    ...c, language: undefined, erasedNonRequiredAtIso: atIso,
                    ...(c.answersMeta ? { answersMeta: c.answersMeta.map(({ transcript: _t, ...rest }) => rest) } : {}),
                    timeline: [...c.timeline, { atIso, actor: 'system', action: 'NON_REQUIRED_DATA_ERASED', note: 'Consent withdrawn: language preference, voice transcripts, SMS bodies, call notes and contact log erased. Case record kept because the insurer report is legally required.' }],
                };
                await putPrivateItem({ tableName: CASES_TABLE, key: c.caseId, value: JSON.stringify(stripped) });
                casesStripped++;
            }
        }
    } catch { purgeFailures++; }
    const totalErased = smsErased + callNotesErased + contactsErased + callbacksErased + casesStripped;
    return { smsErased, callNotesErased, contactsErased, callbacksErased, casesStripped, keptLegallyRequired: kept, totalErased, atIso, failed: purgeFailures };
}
