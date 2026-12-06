// Helpline features around the call (all synthetic data):
//  - the demo farmer's profile: trust code, family contact (with consent), nearest CSC and what to carry
//  - CSC / Saathi visit bookings with a document checklist the CSC ticks
//  - call-session snapshot so a dropped call RESUMES where it stopped
import { phoneDigits } from './types';
import { putPrivateItem, getPrivateItem, listPrivateItems, deletePrivateItem } from '@root/platform/storage';

/** HAQSETU's toll-free number as shown in this DEMO. Not a real or assigned number. */
export const HAQSETU_TOLLFREE = { display: '1800-000-4247', digits: '18000004247' };

export type PolicyStatus = 'active' | 'inactive' | 'unknown';
export interface FarmerProfile {
    farmerId: string; name: string; maskedPhone: string; trustCode: string;
    /** Full synthetic number. Identity is matched on this, never on the masked last 4 digits. */
    phone: string;
    policyRef: string; policyStatus: PolicyStatus;
    plots: { label: string; surveyNumber: string }[];
    family?: { relation: string; maskedPhone: string; city: string };
    csc: { name: string; address: string; hours: string };
}
const CSC = { name: 'Raghunathpur CSC', address: 'Panchayat Bhawan, Raghunathpur, Kendrapara Block 4', hours: '10 am – 5 pm, Mon–Sat' };
export const RAMESH: FarmerProfile = {
    farmerId: 'FARMER-DEMO-RAMESH', name: 'Ramesh', maskedPhone: '****3210', trustCode: '47', phone: '9876543210',
    policyRef: 'POL-RAMESH-001', policyStatus: 'active',
    plots: [{ label: 'Plot 1', surveyNumber: '12/4' }, { label: 'Plot 2', surveyNumber: '12/5' }],
    family: { relation: 'son', maskedPhone: '****6611', city: 'Surat' },
    csc: CSC,
};
/** Synthetic farmer whose (mock) policy is INACTIVE: the engine must say "not confirmed, an officer will check". */
export const SUNITA: FarmerProfile = {
    farmerId: 'SYN-F-005', name: 'Sunita', maskedPhone: '****7788', trustCode: '62', phone: '9123407788',
    policyRef: 'POL-SYN-F-005', policyStatus: 'inactive',
    plots: [{ label: 'Plot 1', surveyNumber: '7/2' }, { label: 'Plot 2', surveyNumber: '7/3' }],
    csc: CSC,
};
/** Callers the demo IVR can recognise (synthetic registry). */
export const FARMER_REGISTRY: FarmerProfile[] = [RAMESH, SUNITA];
/**
 * Caller-ID lookup on the FULL number: a registered number resolves to its farmer; anything else (including a
 * different number that happens to share the last 4 digits, or a masked number) is null (unregistered).
 */
export function resolveCaller(phone: string): FarmerProfile | null {
    if (phone.includes('*')) return null;
    const d = phoneDigits(phone);
    return d.length === 10 ? FARMER_REGISTRY.find((f) => f.phone === d) ?? null : null;
}
/**
 * Tier 1 policy adapter (MOCK, demo data). Registry farmers return their own status; any policy the registry
 * does not know is 'unknown' (the engine then returns POLICY_STATUS_UNKNOWN -> pending review, never "active").
 */
export function mockPolicyStatus(policyRef: string): PolicyStatus {
    return FARMER_REGISTRY.find((f) => !!policyRef && f.policyRef === policyRef)?.policyStatus ?? 'unknown';
}
/** The registered numbers HAQSETU knows (synthetic). Anything else is "unregistered": may report, may not hear status. */

// PS: "verify documents from other systems instead of asking for uploads". Land, policy and bank seeding are
// checked against the source systems (demo adapters here); the farmer carries only his Aadhaar card so the CSC
// can confirm identity in person (L1 -> L2). Paper is asked for only when a record does not match.
export const RECORD_CHECKS = [
    { key: 'land', en: 'Land record', hi: 'Zameen ka record', source: 'State land records (demo adapter)' },
    { key: 'policy', en: 'PMFBY policy', hi: 'Bima policy', source: 'PMFBY portal (demo adapter)' },
    { key: 'bank', en: 'Aadhaar–bank seeding', hi: 'Aadhaar–bank seeding', source: 'PFMS / NPCI (demo adapter)' },
] as const;
export type RecordKey = (typeof RECORD_CHECKS)[number]['key'];
export type RecordState = 'verified' | 'mismatch';
/** Demo adapters: the demo farmer's records all match. */
export function checkRecords(_maskedPhone: string): Record<RecordKey, RecordState> {
    return { land: 'verified', policy: 'verified', bank: 'verified' };
}
export const DOCUMENTS = [{ key: 'aadhaar', hi: 'Aadhaar card', en: 'Aadhaar card (identity check at the CSC)' }] as const;
export type DocKey = (typeof DOCUMENTS)[number]['key'];

export type Slot = 'tomorrow_morning' | 'tomorrow_evening' | 'day_after_morning';
export const SLOTS: { slot: Slot; key: string; hi: string; en: string }[] = [
    { slot: 'tomorrow_morning', key: '1', hi: 'kal subah', en: 'Tomorrow morning (10–1)' },
    { slot: 'tomorrow_evening', key: '2', hi: 'kal shaam', en: 'Tomorrow evening (2–5)' },
    { slot: 'day_after_morning', key: '3', hi: 'parson subah', en: 'Day after tomorrow, morning (10–1)' },
];
export function slotDate(slot: Slot, now = Date.now()): string {
    const d = new Date(now + (slot === 'day_after_morning' ? 2 : 1) * 86400000);
    return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

export interface Booking {
    id: string; maskedPhone: string; caseId?: string; kind: 'csc_visit' | 'saathi_home_photo'; slot: Slot; slotLabel: string;
    createdAtIso: string; status: 'BOOKED' | 'DONE'; checklist: Record<DocKey, boolean>; records: Record<RecordKey, RecordState>;
}
const BOOKINGS = 'haqsetu-csc-bookings-v1';
export const BOOKINGS_CHANGED = 'haqsetu:bookings-changed';
const ping = () => { try { window.dispatchEvent(new Event(BOOKINGS_CHANGED)); } catch { /* non-browser */ } };

export async function bookVisit(input: { maskedPhone: string; caseId?: string; kind: Booking['kind']; slot: Slot }): Promise<Booking> {
    const s = SLOTS.find((x) => x.slot === input.slot)!;
    const b: Booking = {
        id: `BK-${Date.now()}-${Math.floor(Math.random() * 1000)}`, maskedPhone: input.maskedPhone, caseId: input.caseId, kind: input.kind, slot: input.slot,
        slotLabel: `${s.en} · ${slotDate(input.slot)}`, createdAtIso: new Date().toISOString(), status: 'BOOKED', checklist: { aadhaar: false }, records: checkRecords(input.maskedPhone),
    };
    await putPrivateItem({ tableName: BOOKINGS, key: b.id, value: JSON.stringify(b) });
    ping();
    return b;
}
export async function listBookings(): Promise<{ items: Booking[]; failed: boolean }> {
    try {
        const r = await listPrivateItems({ tableName: BOOKINGS, sortOrder: 'DESC' });
        return { items: r.items.map((i) => JSON.parse(i.value)), failed: false };
    } catch { return { items: [], failed: true }; }
}
export async function updateBooking(b: Booking): Promise<void> {
    await putPrivateItem({ tableName: BOOKINGS, key: b.id, value: JSON.stringify(b) });
    ping();
}

// ---- resume a dropped call ----
export interface CallSession {
    step: string; language: 'Hindi' | 'Odia' | null; cause: string | null; when: string | null; harvest: string | null; plot: string | null;
    trigger: 'alert_call' | 'inbound_call' | 'missed_call'; atIso: string;
}
const SESSION = 'haqsetu-call-session-v1';
const SESSION_KEY = 'demo-farmer';
export const RESUME_MAX_MIN = 120;
/** Resume is a convenience, never a blocker: a failure is reported (ok: false), the call simply goes on. */
export async function saveSession(s: Omit<CallSession, 'atIso'>): Promise<{ ok: boolean }> {
    try { await putPrivateItem({ tableName: SESSION, key: SESSION_KEY, value: JSON.stringify({ ...s, atIso: new Date().toISOString() }) }); return { ok: true }; } catch { return { ok: false }; }
}
export interface SessionLoad { session: CallSession | null; failed: boolean }
/** A storage/parse error is reported as failed (the call says "Pichhli call jaari nahi ho sakti" and starts fresh). */
export async function loadSession(now = Date.now()): Promise<SessionLoad> {
    try {
        const r = await getPrivateItem({ tableName: SESSION, key: SESSION_KEY });
        if (!r) return { session: null, failed: false };
        const s: CallSession = JSON.parse(r.item.value);
        return { session: now - new Date(s.atIso).getTime() <= RESUME_MAX_MIN * 60000 ? s : null, failed: false };
    } catch { return { session: null, failed: true }; }
}
export async function clearSession(): Promise<{ ok: boolean }> {
    try { await deletePrivateItem({ tableName: SESSION, key: SESSION_KEY }); return { ok: true }; } catch { return { ok: false }; }
}
/** Plain-language "where you stopped" for the resume prompt. */
export function resumePoint(s: CallSession): { hi: string; or: string } {
    if (s.plot) return { hi: 'khet chunne tak', or: 'khet bachhiba jae' };
    if (s.when) return { hi: 'nuksan ki tareekh tak', or: 'kshati tarikha jae' };
    if (s.cause) return { hi: 'nuksan ka kaaran batane tak', or: 'kshati karana kahiba jae' };
    return { hi: 'shuruaat tak', or: 'arambha jae' };
}
