import { recordConsent } from './consentLedger';
// Demo seed: the four sample cases from the deck's officer-dashboard slide (slide 4), written through the SAME persisted
// case store as farmer-submitted cases (never a parallel array). Event times are relative to "now" so the clocks match the
// deck: HQ-0415 has 18 h left with NO ticket, HQ-0419 has an uncertain date, HQ-0412 has a ticket but a photo due, HQ-0422 is complete.
import { CaseRecord, Peril } from './types';
import { RULE_VERSION } from './rulesEngine';
import { listAllCases, saveCase } from './caseStore';

function mk(o: { id: string; phone: string; farmer: string; block: string; peril: Peril; elapsedH: number; certain: boolean; ticket: string; photoDue: boolean; verdict: 'covered_individual' | 'pending_review'; reason: string; ident: 'L1' | 'L2' | 'L3' }): CaseRecord {
    const now = Date.now();
    const ev = new Date(now - o.elapsedH * 3600000).toISOString();
    const created = new Date(now - Math.max(1, o.elapsedH - 1) * 3600000).toISOString();
    return {
        caseId: o.id, farmerId: o.farmer, farmerMaskedPhone: o.phone, policyRef: `POL-${o.farmer}`, block: o.block, surveyNumber: '4/1', plotId: 'Plot 1',
        peril: o.peril, statedEventIso: ev, dateCertainty: o.certain ? 'certain' : 'uncertain', datePrecision: o.certain ? 'day' : undefined,
        coverage: { verdict: o.verdict, ruleVersion: RULE_VERSION, reasonCode: o.reason, sourceTier: 2, sourceTimestampIso: created },
        ticket: o.ticket, ticketRecordedAtIso: o.ticket ? created : undefined, identityLevel: o.ident, channel: 'seed',
        guardian: { fired: {}, contactAttempts: 0, notReached: false },
        status: 'AT_RISK', reviewed: o.ident === 'L3', escalated: false, cscRequested: false, photoDue: o.photoDue,
        timeline: [{ atIso: created, actor: 'system', action: 'CASE_CREATED', note: 'Seed case from the deck sample (SYNTHETIC DEMO DATA)' }],
        createdAtIso: created, updatedAtIso: created,
    };
}

export const SEED_CASES = (): CaseRecord[] => [
    mk({ id: 'HQ-0415', phone: '****0937', farmer: 'SYN-F-001', block: 'Kendrapara Block 4', peril: 'hail', elapsedH: 54, certain: true, ticket: '', photoDue: true, verdict: 'covered_individual', reason: 'POLICY_ACTIVE_PERIL_COVERED', ident: 'L2' }),
    mk({ id: 'HQ-0419', phone: '****5530', farmer: 'SYN-F-002', block: 'Jagatsinghpur Block 2', peril: 'not_sure', elapsedH: 20, certain: false, ticket: 'T-7731', photoDue: true, verdict: 'pending_review', reason: 'PERIL_UNCLEAR_HUMAN_REVIEW', ident: 'L1' }),
    mk({ id: 'HQ-0412', phone: '****4821', farmer: 'SYN-F-003', block: 'Kendrapara Block 4', peril: 'rain_after_harvest', elapsedH: 30, certain: true, ticket: 'T-7709', photoDue: true, verdict: 'covered_individual', reason: 'POLICY_ACTIVE_PERIL_COVERED', ident: 'L2' }),
    mk({ id: 'HQ-0422', phone: '****2210', farmer: 'SYN-F-004', block: 'Kendrapara Block 4', peril: 'rain_after_harvest', elapsedH: 6, certain: true, ticket: 'T-7745', photoDue: false, verdict: 'covered_individual', reason: 'POLICY_ACTIVE_PERIL_COVERED', ident: 'L3' }),
];

/** Seeds only when the store is genuinely empty (a failed read is NOT empty and seeds nothing). */
export async function ensureSeedCases(): Promise<{ seeded: boolean; failed: boolean }> {
    const cur = await listAllCases();
    if (cur.failed) return { seeded: false, failed: true };
    if (cur.items.length > 0) return { seeded: false, failed: false };
    for (const c of SEED_CASES()) {
        await saveCase(c);
        // Synthetic opt-in taken at a CSC camp: written to the ledger so every contact decision goes through it.
        try {
            await recordConsent(c.farmerId, 'A', 'granted', c.language ?? 'hi', 'opt-in at CSC camp (synthetic seed)');
            await recordConsent(c.farmerId, 'B', 'granted', c.language ?? 'hi', 'sharing with officer and insurer, given at the CSC camp (synthetic seed)');
        } catch { /* fail-closed: no consent row = no contact and no officer view */ }
    }
    return { seeded: true, failed: false };
}
