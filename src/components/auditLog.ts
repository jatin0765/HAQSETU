// Hash-chained audit log: each entry's hash depends on the previous entry's hash, so editing or deleting
// any single entry breaks the chain and the integrity check shows where. It does NOT stop someone with full
// access from rewriting the whole chain in this browser: the pilot anchors the chain on the server for that.
// Uses the browser's native SubtleCrypto (SHA-256) — no external calls.

export interface AuditEntry {
    seq: number;
    timestamp: string;
    actor: string;
    action: string;
    reasonCode: string;
    detail: string;
    prevHash: string;
    hash: string;
}

async function sha256Hex(input: string): Promise<string> {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

const GENESIS_HASH = '0'.repeat(64);

export async function appendAuditEntry(
    chain: AuditEntry[],
    actor: string,
    action: string,
    reasonCode: string,
    detail: string,
): Promise<AuditEntry[]> {
    const prevHash = chain.length > 0 ? chain[chain.length - 1].hash : GENESIS_HASH;
    const seq = chain.length + 1;
    const timestamp = new Date().toISOString();
    const payload = `${seq}|${timestamp}|${actor}|${action}|${reasonCode}|${detail}|${prevHash}`;
    const hash = await sha256Hex(payload);
    const entry: AuditEntry = { seq, timestamp, actor, action, reasonCode, detail, prevHash, hash };
    return [...chain, entry];
}

export async function verifyChain(chain: AuditEntry[]): Promise<{ valid: boolean; brokenAtSeq: number | null }> {
    let expectedPrev = GENESIS_HASH;
    for (const entry of chain) {
        const payload = `${entry.seq}|${entry.timestamp}|${entry.actor}|${entry.action}|${entry.reasonCode}|${entry.detail}|${expectedPrev}`;
        const recomputed = await sha256Hex(payload);
        if (entry.prevHash !== expectedPrev || recomputed !== entry.hash) {
            return { valid: false, brokenAtSeq: entry.seq };
        }
        expectedPrev = entry.hash;
    }
    return { valid: true, brokenAtSeq: null };
}
