// Deadline Guardian — the part of HAQSETU that *acts* on the 72-hour window (deck slide 2 + 3, step 6).
//   0 h  event the farmer states (an alert NEVER starts the clock)
//   30 h SMS to the farmer · 36 h flag to the officer · 48 h call to the farmer · 60 h senior-officer alert · 72 h window closes
// Reminders STOP only when a 14447 ticket AND any required photo are recorded (a ticket alone is not "complete").
// Overdue steps fire at once, in order. A step never fires twice (idempotent), so this can run every few seconds.
// A date that is old or unknown gets an immediate officer flag and NEVER a "window closed" message.
// Dispatch goes through a SIMULATED SMS/telephony gateway and says so in every timeline line.
import { CaseRecord, GuardianState, CaseTimelineEntry } from './types';
import { queueFarmerSms, SmsKind } from './farmerSms';
import { saveCase } from './caseStore';
import { recordContact } from './outreach';
import { contactDecision } from './consentLedger';
import { isComplete } from './completeness';

export type LadderKey = 'SMS30' | 'FLAG36' | 'CALL48' | 'SENIOR60' | 'CLOSE72';
export const LADDER: { key: LadderKey; h: number; label: string }[] = [
    { key: 'SMS30', h: 30, label: 'SMS to farmer' },
    { key: 'FLAG36', h: 36, label: 'Flag to officer' },
    { key: 'CALL48', h: 48, label: 'Call to farmer' },
    { key: 'SENIOR60', h: 60, label: 'Senior-officer alert' },
    { key: 'CLOSE72', h: 72, label: 'Window closes' },
];

export function emptyGuardian(): GuardianState {
    return { fired: {}, contactAttempts: 0, notReached: false };
}

export function hoursSince(iso: string, nowMs: number): number {
    return (nowMs - new Date(iso).getTime()) / 3600000;
}

/** Ticket recorded AND no photo still due => reminders stop (deck: "stop only when ticket and any required photo are recorded"). */
export { isComplete };

export function isGuardianStopped(c: CaseRecord): boolean {
    return c.status === 'CLOSED' || isComplete(c);
}

/** Steps whose hour has passed and that have not fired yet. Unknown date => none (it has its own immediate flag). */
export function dueSteps(c: CaseRecord, nowMs: number): { key: LadderKey; h: number; label: string }[] {
    if (isGuardianStopped(c) || c.dateCertainty === 'uncertain') return [];
    const elapsed = hoursSince(c.statedEventIso, nowMs);
    const fired = c.guardian?.fired ?? {};
    return LADDER.filter((s) => elapsed >= s.h && !fired[s.key]);
}

export interface GuardianEvent {
    caseId: string;
    key: LadderKey | 'UNCERTAIN_FLAG' | 'STOPPED' | 'BACKUP_ROUTED' | 'DROUGHT_REVIEW' | 'PEST_REVIEW' | 'CONTACT_SUPPRESSED';
    detail: string;
    overdue: boolean;
}

export interface GuardianOptions {
    smsFails?: boolean;
    /** demo switch: the farmer does not pick up the 48 h call */
    farmerUnreachable?: boolean;
    officerUnavailable?: boolean;
}

function tl(actor: string, action: string, note: string, nowMs: number): CaseTimelineEntry {
    return { atIso: new Date(nowMs).toISOString(), actor, action, note };
}

export const BACKUP_AFTER_HOURS = 6;

/** Applies every due step to ONE case. Returns the updated case (or the same one if nothing was due) + events for the audit log. */
export async function runGuardianForCase(c: CaseRecord, nowMs: number, opts: GuardianOptions = {}): Promise<{ record: CaseRecord; events: GuardianEvent[] }> {
    const events: GuardianEvent[] = [];
    let rec: CaseRecord = { ...c, guardian: { ...(c.guardian ?? emptyGuardian()), fired: { ...(c.guardian?.fired ?? {}) } } };
    const g = rec.guardian!;
    let changed = false;

    // 1. Stop condition
    if (isComplete(rec) && !g.stoppedAtIso) {
        g.stoppedAtIso = new Date(nowMs).toISOString();
        rec.timeline = [...rec.timeline, tl('system', 'GUARDIAN_STOPPED', 'Ticket and required photo are both recorded — Deadline Guardian reminders stop for this case.', nowMs)];
        events.push({ caseId: rec.caseId, key: 'STOPPED', detail: 'ticket + photo recorded', overdue: false });
        changed = true;
    }
    if (isGuardianStopped(rec)) return finish(rec, changed, events);

    // Drought and pest/disease: human review only — no 72 h ladder, no deadline promise (one officer flag).
    if (rec.peril === 'drought' || rec.peril === 'pest_disease') {
        const pest = rec.peril === 'pest_disease';
        const k = pest ? 'PEST_REVIEW' : 'DROUGHT_REVIEW';
        if (!g.fired[k]) {
            g.fired[k] = new Date(nowMs).toISOString();
            g.officerFlag = true;
            rec.timeline = [...rec.timeline, tl('system', pest ? 'GUARDIAN_PEST_REVIEW' : 'GUARDIAN_DROUGHT_REVIEW', `${pest ? 'Pest or disease' : 'Drought'}: flagged for human review. No 72 h countdown or promise.`, nowMs)];
            events.push({ caseId: rec.caseId, key: pest ? 'PEST_REVIEW' : 'DROUGHT_REVIEW', detail: `${pest ? 'pest/disease' : 'drought'} -> human review`, overdue: false });
            changed = true;
        }
        return finish(rec, changed, events);
    }

    // 2. Unknown / old date: officer flagged at once, never "window closed"
    if (rec.dateCertainty === 'uncertain') {
        if (!g.fired['UNCERTAIN_FLAG']) {
            g.fired['UNCERTAIN_FLAG'] = new Date(nowMs).toISOString();
            g.officerFlag = true;
            rec.timeline = [...rec.timeline, tl('system', 'GUARDIAN_UNCERTAIN_FLAG', 'Event date old or unknown — officer flagged at once. A person files now; the system never says "window closed" for an uncertain date.', nowMs)];
            events.push({ caseId: rec.caseId, key: 'UNCERTAIN_FLAG', detail: 'date uncertain -> officer flag', overdue: false });
            changed = true;
        }
        return finish(rec, changed, events);
    }

    // 3. Ladder. Consent A withdrawn/refused => no farmer-facing contact at all (no SMS, no reminder call,
    // no 48 h call, no contact-log row). Officer-side steps still run: the case is legally retained.
    const decision = await contactDecision(rec.farmerId);
    const contactAllowed = decision === 'allowed';
    if (decision === 'unreadable' && !g.fired['CONSENT_UNREADABLE']) {
        g.fired['CONSENT_UNREADABLE'] = new Date(nowMs).toISOString();
        g.officerFlag = true;
        rec.timeline = [...rec.timeline, tl('system', 'CONSENT_UNREADABLE_OFFICER_FLAG', 'The consent ledger could not be read: no farmer SMS or call is sent (fail-closed). Officer: contact the farmer only if he calls in, and check the ledger.', nowMs)];
        events.push({ caseId: rec.caseId, key: 'CONTACT_SUPPRESSED', detail: 'consent ledger unreadable — no farmer contact', overdue: false });
    }
    const suppress = (stepLabel: string) => {
        if (decision === 'unreadable') return;
        if (!g.fired['FARMER_CONTACT_SUPPRESSED']) {
            g.fired['FARMER_CONTACT_SUPPRESSED'] = new Date(nowMs).toISOString();
            rec.timeline = [...rec.timeline, tl('system', 'GUARDIAN_FARMER_CONTACT_SUPPRESSED', `${decision === 'suppressed' ? 'Withdrawal could not be saved, farmer is on the contact-suppressed list' : 'No granted consent for scope A (withdrawn, refused or never given)'}: ${stepLabel} and every later farmer SMS/call are suppressed. Officer flags, senior alert and the 72 h status still run because the case is legally retained.`, nowMs)];
            events.push({ caseId: rec.caseId, key: 'CONTACT_SUPPRESSED', detail: 'consent withdrawn — no farmer contact', overdue: false });
        }
    };
    const elapsed = hoursSince(rec.statedEventIso, nowMs);
    for (const step of dueSteps(rec, nowMs)) {
        const overdue = elapsed - step.h > 1; // fired late (e.g. case opened when it was already past this hour)
        const when = overdue ? ` (overdue by ${(elapsed - step.h).toFixed(0)} h — fired at once)` : '';
        g.fired[step.key] = new Date(nowMs).toISOString();
        changed = true;
        if ((step.key === 'SMS30' || step.key === 'CALL48') && !contactAllowed) {
            suppress(step.key === 'SMS30' ? 'the 30 h SMS and voice reminder' : 'the 48 h call');
        } else if (step.key === 'SMS30') {
            const kind: SmsKind = rec.ticket.trim() === '' ? 'REMINDER_30H_NOT_FILED' : 'REMINDER_30H_PHOTO_DUE';
            let note = '';
            try {
                const sms = await queueFarmerSms({ kind, caseId: rec.caseId, farmerMaskedPhone: rec.farmerMaskedPhone, farmerId: rec.farmerId, language: rec.language, simulateFailure: opts.smsFails });
                note = sms.delivery === 'FAILED'
                    ? `30 h SMS (${kind}) FAILED at the simulated gateway — officer must call/ask the CSC${when}`
                    : `30 h SMS (${kind}) sent to ${rec.farmerMaskedPhone} via the SIMULATED SMS gateway${when}`;
            } catch (e) {
                note = `30 h SMS could not be queued: ${e instanceof Error ? e.message : 'error'}${when}`;
            }
            rec.timeline = [...rec.timeline, tl('system', 'GUARDIAN_SMS_30H', note, nowMs)];
            // A farmer who reads little also gets the same reminder as a 20-second recorded voice call (simulated).
            await recordContact({ maskedPhone: rec.farmerMaskedPhone, farmerId: rec.farmerId, kind: 'CALL', outcome: opts.farmerUnreachable ? 'NO_ANSWER' : 'REACHED', caseId: rec.caseId, reason: '30 h voice reminder (short recorded message)' });
            rec.timeline = [...rec.timeline, tl('system', 'GUARDIAN_VOICE_REMINDER_30H', `30 h: short voice reminder call to ${rec.farmerMaskedPhone} (SIMULATED telephony) — same message as the SMS, for a farmer who reads little${opts.farmerUnreachable ? '; not answered' : ''}`, nowMs)];
            events.push({ caseId: rec.caseId, key: 'SMS30', detail: note, overdue });
        } else if (step.key === 'FLAG36') {
            g.officerFlag = true;
            const note = `36 h: case flagged to the block officer${when}`;
            rec.timeline = [...rec.timeline, tl('system', 'GUARDIAN_FLAG_36H', note, nowMs)];
            events.push({ caseId: rec.caseId, key: 'FLAG36', detail: note, overdue });
        } else if (step.key === 'CALL48') {
            g.contactAttempts += 1;
            const reached = !opts.farmerUnreachable;
            if (!reached) g.notReached = true;
            await recordContact({ maskedPhone: rec.farmerMaskedPhone, farmerId: rec.farmerId, kind: 'CALL', outcome: reached ? 'REACHED' : 'NO_ANSWER', caseId: rec.caseId, reason: '48 h Deadline Guardian call' });
            const note = reached
                ? `48 h: call to ${rec.farmerMaskedPhone} placed (SIMULATED telephony) — farmer reached; next step repeated${when}`
                : `48 h: call to ${rec.farmerMaskedPhone} NOT answered (SIMULATED) — shows as "not reached" on the officer screen; SMS + CSC visit are the fallback${when}`;
            rec.timeline = [...rec.timeline, tl('system', 'GUARDIAN_CALL_48H', note, nowMs)];
            events.push({ caseId: rec.caseId, key: 'CALL48', detail: note, overdue });
        } else if (step.key === 'SENIOR60') {
            g.seniorAlert = true;
            rec.escalated = true;
            let note = `60 h: senior officer alerted — case is at risk${when}`;
            if (opts.officerUnavailable) {
                g.routedToBackup = true;
                note += ' · primary officer unreachable, routed to the BACKUP officer (R. Mallick) instead of stalling';
                events.push({ caseId: rec.caseId, key: 'BACKUP_ROUTED', detail: 'at-risk case routed to backup officer', overdue });
            }
            rec.timeline = [...rec.timeline, tl('system', 'GUARDIAN_SENIOR_60H', note, nowMs)];
            events.push({ caseId: rec.caseId, key: 'SENIOR60', detail: note, overdue });
        } else if (step.key === 'CLOSE72') {
            if (rec.status !== 'CLOSED') rec.status = 'WINDOW_PASSED';
            const note = '72 h from the stated event has passed with no complete report. Case stays OPEN and red for a person; HAQSETU makes no claim decision.';
            rec.timeline = [...rec.timeline, tl('system', 'GUARDIAN_WINDOW_PASSED', note, nowMs)];
            events.push({ caseId: rec.caseId, key: 'CLOSE72', detail: note, overdue });
        }
    }
    // Automatic backup routing: senior alerted, and still not reviewed 6 h later.
    if (!g.routedToBackup && !rec.reviewed && g.fired['SENIOR60'] && elapsed >= 60 + BACKUP_AFTER_HOURS) {
        g.routedToBackup = true;
        changed = true;
        const note = `No officer review ${BACKUP_AFTER_HOURS} h after the 60 h senior alert — routed automatically to the BACKUP officer (R. Mallick)`;
        rec.timeline = [...rec.timeline, tl('system', 'GUARDIAN_BACKUP_AUTO', note, nowMs)];
        events.push({ caseId: rec.caseId, key: 'BACKUP_ROUTED', detail: note, overdue: false });
    }
    return finish(rec, changed, events);
}

async function finish(rec: CaseRecord, changed: boolean, events: GuardianEvent[]) {
    if (changed) {
        rec.updatedAtIso = new Date().toISOString();
        await saveCase(rec);
    }
    return { record: rec, events };
}

/** The list order the deck promises: open cases by hours left, "uncertain" near the top, completed last, closed at the very end. */
export function sortQueue(cases: CaseRecord[], nowMs: number): CaseRecord[] {
    const rank = (c: CaseRecord): number => {
        if (c.status === 'CLOSED') return 4;
        if (isComplete(c)) return 3;
        if (c.dateCertainty === 'uncertain' || c.status === 'UNCERTAIN') return 0;
        return 1;
    };
    const left = (c: CaseRecord) => 72 - hoursSince(c.statedEventIso, nowMs);
    return [...cases].sort((a, b) => rank(a) - rank(b) || left(a) - left(b));
}

/** Displayed status — derived, so a ticket alone is never "complete" while a required photo is due. */
export function effectiveStatus(c: CaseRecord, nowMs: number): CaseRecord['status'] {
    if (c.status === 'CLOSED') return 'CLOSED';
    if (isComplete(c)) return 'COMPLETE';
    if (c.dateCertainty === 'uncertain' || c.peril === 'drought' || c.peril === 'pest_disease') return 'UNCERTAIN';
    const left = 72 - hoursSince(c.statedEventIso, nowMs);
    if (left <= 0) return 'WINDOW_PASSED';
    if (c.ticket.trim() !== '' && c.photoDue) return 'PHOTO_DUE';
    if (left <= 24) return 'AT_RISK';
    if (c.coverage.verdict === 'pending_review' || c.coverage.verdict === 'conflicting') return 'UNCERTAIN';
    return c.photoDue && c.ticket.trim() !== '' ? 'PHOTO_DUE' : 'AT_RISK';
}

/** Queue-age alert: a case waiting for officer review longer than this many hours is flagged on the dashboard. */
export const QUEUE_AGE_ALERT_HOURS = 6;
export function queueAgeHours(c: CaseRecord, nowMs: number): number {
    return hoursSince(c.createdAtIso, nowMs);
}
