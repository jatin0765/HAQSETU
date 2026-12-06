// Contact attempts + human-callback queue. Backs three deck promises:
//  - failure 1: speech not understood -> ask twice -> keypad -> still nothing -> human callback with a low-confidence flag; officer sees the COUNT
//  - failure 3: he does not trust the call -> no-response report and contact counter; "not reached" on the officer screen
//  - call drop: callback booked, timers rebuilt (they are derived from the stored event time, never from the call)
import { putPrivateItem, listPrivateItems } from '@root/platform/storage';

const CALLBACK_TABLE = 'haqsetu-callbacks-v1';
const CONTACT_TABLE = 'haqsetu-contacts-v1';
export const OUTREACH_CHANGED_EVENT = 'haqsetu:outreach-changed';

export type CallbackReason = 'LOW_CONFIDENCE_SPEECH' | 'KEYPAD_FALLBACK_FAILED' | 'CALL_DROPPED' | 'FARMER_ASKED';
export interface CallbackRequest {
    id: string;
    maskedPhone: string;
    /** Whose record this is (erasure matches on this, never on the masked number). */
    farmerId?: string;
    reason: CallbackReason;
    lowConfidenceFlag: boolean;
    caseId?: string;
    createdAtIso: string;
    status: 'OPEN' | 'DONE';
    note: string;
    /** Farmer-chosen time for a person to call back ("insaan se baat"). */
    preferredSlot?: string;
}
export interface ContactAttempt {
    id: string;
    maskedPhone: string;
    /** Whose record this is (erasure matches on this, never on the masked number). */
    farmerId?: string;
    kind: 'CALL' | 'SMS';
    outcome: 'REACHED' | 'NO_ANSWER' | 'HUNG_UP' | 'SMS_FAILED' | 'SMS_SENT';
    caseId?: string;
    reason: string;
    atIso: string;
}

function ping() {
    try { window.dispatchEvent(new Event(OUTREACH_CHANGED_EVENT)); } catch { /* non-browser */ }
}
function uid(prefix: string) { return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`; }

export async function bookCallback(input: { maskedPhone: string; farmerId?: string; reason: CallbackReason; caseId?: string; note?: string; preferredSlot?: string }): Promise<CallbackRequest> {
    const cb: CallbackRequest = {
        id: uid('CB'), maskedPhone: input.maskedPhone, farmerId: input.farmerId, reason: input.reason,
        lowConfidenceFlag: input.reason === 'LOW_CONFIDENCE_SPEECH' || input.reason === 'KEYPAD_FALLBACK_FAILED',
        caseId: input.caseId, createdAtIso: new Date().toISOString(), status: 'OPEN', note: input.note ?? '', preferredSlot: input.preferredSlot,
    };
    await putPrivateItem({ tableName: CALLBACK_TABLE, key: cb.id, value: JSON.stringify(cb) });
    ping();
    return cb;
}
export async function listCallbacks(): Promise<{ items: CallbackRequest[]; failed: boolean }> {
    try {
        const r = await listPrivateItems({ tableName: CALLBACK_TABLE, sortOrder: 'DESC' });
        return { items: r.items.map((i) => JSON.parse(i.value)), failed: false };
    } catch { return { items: [], failed: true }; }
}
export async function completeCallback(cb: CallbackRequest): Promise<void> {
    await putPrivateItem({ tableName: CALLBACK_TABLE, key: cb.id, value: JSON.stringify({ ...cb, status: 'DONE' }) });
    ping();
}

export async function recordContact(input: Omit<ContactAttempt, 'id' | 'atIso'>): Promise<ContactAttempt> {
    const c: ContactAttempt = { ...input, id: uid('CT'), atIso: new Date().toISOString() };
    await putPrivateItem({ tableName: CONTACT_TABLE, key: c.id, value: JSON.stringify(c) });
    ping();
    return c;
}
export async function listContacts(maskedPhone?: string): Promise<{ items: ContactAttempt[]; failed: boolean }> {
    try {
        const r = await listPrivateItems({ tableName: CONTACT_TABLE, sortOrder: 'DESC' });
        const all: ContactAttempt[] = r.items.map((i) => JSON.parse(i.value));
        return { items: maskedPhone ? all.filter((c) => c.maskedPhone === maskedPhone) : all, failed: false };
    } catch { return { items: [], failed: true }; }
}

/** "No-response report": per phone, how many attempts did NOT reach the farmer, and was he ever reached. */
export function noResponseSummary(contacts: ContactAttempt[]): Record<string, { attempts: number; notReached: number; everReached: boolean }> {
    const out: Record<string, { attempts: number; notReached: number; everReached: boolean }> = {};
    for (const c of contacts) {
        if (c.kind !== 'CALL') continue;
        const e = (out[c.maskedPhone] ??= { attempts: 0, notReached: 0, everReached: false });
        e.attempts++;
        if (c.outcome === 'REACHED') e.everReached = true; else e.notReached++;
    }
    return out;
}
