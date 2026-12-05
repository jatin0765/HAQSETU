// Real browser persistence for the standalone build. Replaces the hosting platform's
// `window.bridge` page-storage (which never answers outside that platform, so every
// read/write used to hang). Same call shapes the app already used:
//   putPrivateItem({tableName,key,value}) / getPrivateItem(...) -> {item:{value}} | null
//   listPrivateItems({tableName,sortOrder}) -> {items:[{value}]}
// Failures (private mode, quota) THROW, so callers' `failed` / SequenceGenerationError
// paths report a real storage failure instead of pretending the store is empty.

const PREFIX = 'haqsetu:v1:';

export class PageStorageError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'PageStorageError';
    }
}

interface StoredRow {
    value: string;
    updatedAt: number;
    seq: number;
}

function store(): Storage {
    try {
        const ls = window.localStorage;
        // Touch it: some browsers expose localStorage but throw on access/write.
        ls.getItem(PREFIX + '__probe');
        return ls;
    } catch (e) {
        throw new PageStorageError('Browser storage is unavailable (private mode or blocked): ' + (e instanceof Error ? e.message : 'unknown'));
    }
}

function rowKey(tableName: string, key: string): string {
    return `${PREFIX}${tableName}::${key}`;
}

// Monotonic tiebreaker so two writes in the same millisecond still sort deterministically.
/**
 * Fault injection for tests and failure drills: make writes / reads of a table fail, or the next N deletes.
 * Exposed as window.__haqsetuFaults so the e2e suite can drill failures through the real UI.
 */
export const storageFaults = { failWrites: new Set<string>(), failReads: new Set<string>(), failDeletes: 0, failDeleteTable: '' };
if (typeof window !== 'undefined') (window as unknown as { __haqsetuFaults: typeof storageFaults }).__haqsetuFaults = storageFaults;

let lastSeq = 0;
function nextSeq(): number {
    lastSeq = Math.max(lastSeq + 1, Date.now());
    return lastSeq;
}

export async function putPrivateItem(args: { tableName: string; key: string; value: string }): Promise<{ ok: true }> {
    if (storageFaults.failWrites.has(args.tableName)) throw new PageStorageError(`Injected write failure (${args.tableName})`);
    const ls = store();
    const row: StoredRow = { value: args.value, updatedAt: Date.now(), seq: nextSeq() };
    try {
        ls.setItem(rowKey(args.tableName, args.key), JSON.stringify(row));
    } catch (e) {
        throw new PageStorageError('Could not save (storage full or blocked): ' + (e instanceof Error ? e.message : 'unknown'));
    }
    return { ok: true };
}

export async function getPrivateItem(args: { tableName: string; key: string }): Promise<{ item: { key: string; value: string } } | null> {
    if (storageFaults.failReads.has(args.tableName)) throw new PageStorageError(`Injected read failure (${args.tableName})`);
    const raw = store().getItem(rowKey(args.tableName, args.key));
    if (raw === null) return null;
    try {
        const row: StoredRow = JSON.parse(raw);
        return { item: { key: args.key, value: row.value } };
    } catch {
        throw new PageStorageError(`Stored item "${args.tableName}/${args.key}" is corrupted`);
    }
}

export async function listPrivateItems(args: { tableName: string; sortOrder?: 'ASC' | 'DESC' }): Promise<{ items: { key: string; value: string }[] }> {
    const ls = store();
    const prefix = `${PREFIX}${args.tableName}::`;
    const rows: { key: string; value: string; seq: number }[] = [];
    for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (!k || !k.startsWith(prefix)) continue;
        try {
            const row: StoredRow = JSON.parse(ls.getItem(k) as string);
            rows.push({ key: k.slice(prefix.length), value: row.value, seq: row.seq });
        } catch {
            throw new PageStorageError(`Stored item "${k}" is corrupted`);
        }
    }
    rows.sort((a, b) => (args.sortOrder === 'ASC' ? a.seq - b.seq : b.seq - a.seq));
    return { items: rows.map(({ key, value }) => ({ key, value })) };
}

/** Demo reset helper: removes only HAQSETU's own rows. */
export function clearAllHaqsetuData(): void {
    const ls = store();
    const doomed: string[] = [];
    for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (k && k.startsWith(PREFIX)) doomed.push(k);
    }
    doomed.forEach((k) => ls.removeItem(k));
}

/** Deletes one row. Used by consent-withdrawal erasure (data that is not legally required). */
export async function deletePrivateItem(args: { tableName: string; key: string }): Promise<{ deleted: boolean }> {
    if (storageFaults.failDeletes > 0 && (!storageFaults.failDeleteTable || storageFaults.failDeleteTable === args.tableName)) { storageFaults.failDeletes--; throw new PageStorageError(`Injected delete failure (${args.tableName})`); }
    const ls = store();
    const k = rowKey(args.tableName, args.key);
    const existed = ls.getItem(k) !== null;
    ls.removeItem(k);
    return { deleted: existed };
}
