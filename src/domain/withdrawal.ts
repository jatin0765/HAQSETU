// One withdrawal path for every channel (call 0-then-1, PM-KISAN call, SMS STOP). Fail-closed:
// write 'withdrawn' for A, B, C, D, RE-READ the ledger and verify all four, clear the saved call session, then
// erase what is not legally required. If the ledger cannot be verified the farmer is put on the in-memory
// contactSuppressed list (no contact this session) and the caller must show the failure screen, never the
// "withdrawn" screen. The audit text is built from what actually happened.
import { withdrawAllConsent, getConsents, contactSuppressed } from './consentLedger';
import { eraseNonRequiredData, ErasureReport } from './retention';
import { clearSession } from './helpdesk';
import type { ConsentScope } from './types';

export type WithdrawChannel = 'call' | 'pmkisan_call' | 'sms_stop';
export interface WithdrawalResult { ok: boolean; scopesWithdrawn: string[]; erasure: ErasureReport; failures: string[]; channel: WithdrawChannel }

export async function withdrawAndErase(farmerId: string, maskedPhone: string, lang: 'hi' | 'or', channel: WithdrawChannel): Promise<WithdrawalResult> {
    const failures: string[] = [];
    try {
        await withdrawAllConsent(farmerId, lang);
    } catch (e) {
        failures.push(`ledger write failed: ${e instanceof Error ? e.message : 'unknown'}`);
    }
    const reread = await getConsents(farmerId);
    const scopesWithdrawn = reread.failed ? [] : reread.records.filter((c) => c.status === 'withdrawn').map((c) => c.scope).sort();
    const ok = !reread.failed && (['A', 'B', 'C', 'D'] as ConsentScope[]).every((sc) => scopesWithdrawn.includes(sc));
    if (reread.failed) failures.push('ledger re-read failed');
    else if (!ok) failures.push(`ledger re-read shows scopes withdrawn: ${scopesWithdrawn.join(',') || 'none'}`);
    if (!ok) contactSuppressed.add(farmerId);
    if (!(await clearSession()).ok) failures.push('saved call session could not be cleared');
    const erasure = await eraseNonRequiredData(farmerId, maskedPhone);
    if (erasure.failed > 0) failures.push(`erase incomplete (${erasure.failed} failed)`);
    return { ok, scopesWithdrawn, erasure, failures, channel };
}

export function withdrawalAuditText(r: WithdrawalResult): string {
    const e = r.erasure;
    const head = r.ok
        ? `Withdrawn scopes ${r.scopesWithdrawn.join(',')} (${r.channel})`
        : `WITHDRAWAL NOT VERIFIED (${r.channel}): ${r.failures.filter((f) => !f.startsWith('erase')).join('; ')}; farmer put on contact-suppressed list`;
    const erased = `erased ${e.totalErased} items (sms ${e.smsErased}, notes ${e.callNotesErased}, contacts ${e.contactsErased}, callbacks ${e.callbacksErased})${e.failed > 0 ? `, erase incomplete (${e.failed} failed)` : ''}`;
    // When the withdrawal itself is verified, still record any non-erase problem (e.g. the saved call session could not be cleared).
    const other = r.ok ? r.failures.filter((f) => !f.startsWith('erase')) : [];
    return `${head}; ${erased}${other.length ? `; also: ${other.join('; ')}` : ''}; kept ${e.keptLegallyRequired} legally required case record(s)`;
}
