// Consent ledger — real enforcement, not narration. Four scopes (A: lookup/alerts and outreach,
// B: claim sharing with officer/insurer, C: Saathi view, D: SMS copy to a family member), each with
// timestamp, language, purpose and version. Withdrawal actually blocks further lookups in this session and is
// persisted so a refresh does not silently restore consent.
import { putPrivateItem, getPrivateItem } from '@root/platform/storage';
import { ConsentRecord, ConsentScope, ConsentStatus } from './types';

const CONSENT_TABLE = 'haqsetu-consent-v1';
export const CONSENT_LEDGER_VERSION = 'v1.3-2026-11-28';

function consentKey(farmerId: string): string {
    return `consent::${farmerId}`;
}

export class ConsentStorageError extends Error {}
export interface ConsentRead { records: ConsentRecord[]; failed: boolean }

/** Farmers whose withdrawal could not be persisted: no contact for them, whatever the ledger says. */
export const contactSuppressed = new Set<string>();
const SUPPRESS_KEY = 'haqsetu-contact-suppressed-v1';
/**
 * Suppress all contact for a farmer whose withdrawal could not be saved. The list is also kept in sessionStorage and
 * (when it works) localStorage, so a page reload in the same tab stays fail-closed. If every store fails, it holds for
 * this session only; a server-side ledger removes that limit in the pilot.
 */
export function suppressContact(farmerId: string): void {
    contactSuppressed.add(farmerId);
    const list = JSON.stringify([...contactSuppressed]);
    for (const store of [globalThis.sessionStorage, globalThis.localStorage]) {
        try { store?.setItem(SUPPRESS_KEY, list); } catch { /* best effort: the in-memory set still applies */ }
    }
}
/** Restores the suppression list after a reload. */
export function loadSuppression(): void {
    for (const store of [globalThis.sessionStorage, globalThis.localStorage]) {
        try {
            const raw = store?.getItem(SUPPRESS_KEY);
            if (raw) for (const id of JSON.parse(raw) as string[]) contactSuppressed.add(id);
        } catch { /* unreadable store: nothing to restore from it */ }
    }
}
loadSuppression();

/** Writes one scope. THROWS if the ledger cannot be read or written: a consent that is not stored is not given. */
export async function recordConsent(
    farmerId: string,
    scope: ConsentScope,
    status: ConsentStatus,
    language: 'hi' | 'or',
    purpose: string,
): Promise<ConsentRecord[]> {
    const existing = await getConsents(farmerId);
    if (existing.failed) throw new ConsentStorageError('consent ledger could not be read');
    const record: ConsentRecord = { scope, status, timestampIso: new Date().toISOString(), language, purpose, version: CONSENT_LEDGER_VERSION };
    const updated = [...existing.records.filter((c) => c.scope !== scope), record];
    try {
        await putPrivateItem({ tableName: CONSENT_TABLE, key: consentKey(farmerId), value: JSON.stringify(updated) });
    } catch (e) {
        throw new ConsentStorageError(`consent could not be saved: ${e instanceof Error ? e.message : 'unknown'}`);
    }
    return updated;
}

/** A storage or parse error is reported as failed: it is never treated as "no consent recorded". */
export async function getConsents(farmerId: string): Promise<ConsentRead> {
    try {
        const stored = await getPrivateItem({ tableName: CONSENT_TABLE, key: consentKey(farmerId) });
        return { records: stored ? (JSON.parse(stored.item.value) as ConsentRecord[]) : [], failed: false };
    } catch {
        return { records: [], failed: true };
    }
}

/** Real enforcement check — callers MUST call this before any personal lookup. An unreadable ledger is "no". */
export function hasActiveConsent(consents: ConsentRecord[] | ConsentRead, scope: ConsentScope): boolean {
    if (!Array.isArray(consents) && consents.failed) return false;
    const list = Array.isArray(consents) ? consents : consents.records;
    return list.find((c) => c.scope === scope)?.status === 'granted';
}

export type ContactDecision = 'allowed' | 'not_granted' | 'unreadable' | 'suppressed';
/** Fail-closed: contact only when scope A is explicitly granted and the ledger could be read. */
export async function contactDecision(farmerId: string): Promise<ContactDecision> {
    if (contactSuppressed.has(farmerId)) return 'suppressed';
    const read = await getConsents(farmerId);
    if (read.failed) return 'unreadable';
    return hasActiveConsent(read, 'A') ? 'allowed' : 'not_granted';
}
export async function farmerContactAllowed(farmerId: string): Promise<boolean> {
    return (await contactDecision(farmerId)) === 'allowed';
}
/** Scope B: may the officer and insurer see this farmer's case details? Fail-closed: unreadable or absent is "no". */
export async function sharingAllowed(farmerId: string): Promise<boolean> {
    if (contactSuppressed.has(farmerId)) return false;
    const read = await getConsents(farmerId);
    return !read.failed && hasActiveConsent(read, 'B');
}

/** Writes 'withdrawn' for A, B, C, D. Throws on the first write that fails (the caller verifies by re-reading). */
export async function withdrawAllConsent(farmerId: string, language: 'hi' | 'or'): Promise<ConsentRecord[]> {
    let consents: ConsentRecord[] = [];
    for (const scope of ['A', 'B', 'C', 'D'] as ConsentScope[]) {
        consents = await recordConsent(farmerId, scope, 'withdrawn', language, 'withdrawal via keypad 0 / SMS STOP');
    }
    return consents;
}
