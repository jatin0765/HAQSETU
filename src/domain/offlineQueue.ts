// Offline CSC app (deck: "offline CSC app that queues and syncs with the same case ID (queued is not filed)").
// A CSC operator with no network keeps taking reports. Each one gets a PROVISIONAL ID that is a pure function of the
// dedup key, so a retry (or a second operator keying the same report) reuses the SAME provisional ID. On sync the report
// goes through the normal case store: exact duplicates are reused; near-duplicates are flagged for a PERSON to merge.
// "Queued" is never "filed": the farmer is told so, in those words.
import { putPrivateItem, listPrivateItems } from '@root/platform/storage';
import { submitEventReport, SubmitReportInput } from './caseStore';
import { buildCaseDedupKey } from './types';

const QUEUE_TABLE = 'haqsetu-offline-queue-v1';
export const QUEUE_CHANGED_EVENT = 'haqsetu:queue-changed';

export interface QueuedReport {
    provisionalId: string;
    dedupKey: string;
    input: SubmitReportInput;
    queuedAtIso: string;
    attempts: number; // how many times the same report was keyed/retried
    status: 'QUEUED' | 'SYNCED';
    syncedCaseId?: string;
    syncedAtIso?: string;
    mergedIntoExisting?: boolean;
}

/** Deterministic: same policy+survey+date+peril => same provisional ID (FNV-1a hash -> PRV-xxxxxx). */
export function provisionalIdFor(dedupKey: string): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < dedupKey.length; i++) { h ^= dedupKey.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return `PRV-${h.toString(36).toUpperCase().padStart(6, '0').slice(-6)}`;
}

function ping() { try { window.dispatchEvent(new Event(QUEUE_CHANGED_EVENT)); } catch { /* non-browser */ } }

export async function listQueue(): Promise<QueuedReport[]> {
    try {
        const r = await listPrivateItems({ tableName: QUEUE_TABLE, sortOrder: 'DESC' });
        return r.items.map((i) => JSON.parse(i.value));
    } catch { return []; }
}

export async function queueOfflineReport(input: SubmitReportInput): Promise<{ queued: QueuedReport; reused: boolean }> {
    const dedupKey = buildCaseDedupKey(input.policyRef, input.surveyNumber, input.statedEventIso, input.peril);
    const provisionalId = provisionalIdFor(dedupKey);
    const existing = (await listQueue()).find((q) => q.provisionalId === provisionalId);
    if (existing) {
        const bumped = { ...existing, attempts: existing.attempts + 1 };
        await putPrivateItem({ tableName: QUEUE_TABLE, key: provisionalId, value: JSON.stringify(bumped) });
        ping();
        return { queued: bumped, reused: true };
    }
    const q: QueuedReport = { provisionalId, dedupKey, input: { ...input, channel: 'csc_offline', provisionalId }, queuedAtIso: new Date().toISOString(), attempts: 1, status: 'QUEUED' };
    await putPrivateItem({ tableName: QUEUE_TABLE, key: provisionalId, value: JSON.stringify(q) });
    ping();
    return { queued: q, reused: false };
}

/** Sync everything that is QUEUED. Network is simulated by the caller passing online=true. */
export async function syncQueue(online: boolean): Promise<{ synced: QueuedReport[]; stillQueued: number }> {
    const all = await listQueue();
    const pending = all.filter((q) => q.status === 'QUEUED');
    if (!online) return { synced: [], stillQueued: pending.length };
    const synced: QueuedReport[] = [];
    for (const q of pending) {
        const res = await submitEventReport(q.input);
        const done: QueuedReport = { ...q, status: 'SYNCED', syncedCaseId: res.caseRecord.caseId, syncedAtIso: new Date().toISOString(), mergedIntoExisting: res.wasExistingCase };
        await putPrivateItem({ tableName: QUEUE_TABLE, key: q.provisionalId, value: JSON.stringify(done) });
        synced.push(done);
    }
    ping();
    return { synced, stillQueued: 0 };
}
