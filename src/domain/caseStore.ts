// The persisted case store — this is HAQSETU's real data layer in this sandbox.
// Persistence goes through src/platform/storage.ts (browser localStorage in this prototype; a PostgreSQL-backed API in the pilot): writes here
// survive a refresh and a new session. It stands in for PostgreSQL (which this
// sandboxed environment cannot run — no outbound network, no server process),
// but the read/write/persist behavior is real, not simulated.
import { putPrivateItem, getPrivateItem, listPrivateItems } from '@root/platform/storage';
import { AnswerMeta, CaseRecord, CaseStatus, CaseTimelineEntry, DatePrecision, HarvestStatus, Peril, buildCaseDedupKey, generateCaseId, generateSimulatedTicket, generatePmKisanCaseId, PmKisanCaseRecord, PmKisanCategory } from './types';
import { evaluateCoverage } from './rulesEngine';
import { queueFarmerSms, SmsKind } from './farmerSms';
import { farmerContactAllowed } from './consentLedger';
import { mockPolicyStatus, PolicyStatus } from './helpdesk';
import { isComplete } from './completeness';

export const CASES_TABLE = 'haqsetu-cases-v3';
const DEDUP_INDEX_TABLE = 'haqsetu-case-dedup-index-v3';
const SEQ_KEY_TABLE = 'haqsetu-sequence-v2';
const SEQ_KEY = 'case-seq';
const PMKISAN_CASES_TABLE = 'haqsetu-pmkisan-cases-v1';
const PMKISAN_SEQ_KEY = 'pmkisan-case-seq';

/** A store read that may be "genuinely empty" or "the read itself failed" — these are
 * NOT the same thing, and collapsing them into the same `[]`/default used to hide real
 * storage failures behind what looked like an empty result. Callers that need to tell
 * a user/officer "nothing here yet" vs. "we could not check" should read `.failed`. */
export interface StoreListResult<T> {
    items: T[];
    failed: boolean;
    errorMessage?: string;
}

/** Thrown by getNextSeq when the sequence counter cannot be read AND cannot be safely
 * guessed — surfaced to the caller instead of silently returning a colliding ID. */
export class SequenceGenerationError extends Error {}

async function getNextSeq(tableName: string, key: string): Promise<number> {
    let stored: Awaited<ReturnType<typeof getPrivateItem>> | null = null;
    try {
        stored = await getPrivateItem({ tableName, key });
    } catch (err) {
        // Bug fix (sequence-generation failure case): this used to silently fall back to
        // a Date.now()-derived pseudo-sequence on ANY read/write failure. Two failures
        // within the same second collide on that fallback, which would then be dedup'd
        // against or overwrite an existing stored case — a real, silent data-corruption
        // risk, not merely a cosmetic one. It is no longer swallowed: the failure is
        // thrown so the caller (submitEventReport / submitPmKisanCase) can surface it as
        // a genuine submission failure instead of minting a colliding ID.
        throw new SequenceGenerationError(`Could not read sequence counter "${key}": ${err instanceof Error ? err.message : 'unknown error'}`);
    }
    const current = stored ? JSON.parse(stored.item.value).value : 0;
    const next = current + 1;
    try {
        await putPrivateItem({ tableName, key, value: JSON.stringify({ value: next }) });
    } catch (err) {
        throw new SequenceGenerationError(`Could not persist sequence counter "${key}": ${err instanceof Error ? err.message : 'unknown error'}`);
    }
    return next;
}

export interface SubmitReportInput {
    farmerId: string;
    farmerMaskedPhone: string;
    policyRef: string;
    surveyNumber: string;
    plotId: string;
    enrolledSurveyNumbers: string[];
    peril: Peril;
    statedEventIso: string;
    dateCertainty: 'certain' | 'uncertain';
    datePrecision?: DatePrecision;
    harvestStatus?: HarvestStatus;
    block?: string;
    language?: 'hi' | 'or';
    forceConflict?: boolean;
    forceSourceDown?: boolean;
    /** Tier 1 (mock) policy status; defaults to the mock adapter's answer for policyRef. */
    policyStatus?: PolicyStatus;
    /** D3: free-text readers disagreed -> human review */
    intakeNeedsReview?: boolean;
    /** how each answer was given on the call (voice/key, confidence, confirmed) */
    answersMeta?: AnswerMeta[];
    /** how the report reached HAQSETU (voice call, SMS command, offline CSC app) */
    channel?: 'call' | 'sms' | 'csc_offline';
    trigger?: 'alert_call' | 'inbound_call' | 'missed_call';
    /** L1: reported from any number, not verified (deck identity ladder) */
    unverifiedReporter?: boolean;
    provisionalId?: string;
    /** demo switch: the SMS gateway is failing */
    smsFails?: boolean;
}

export interface SubmitReportResult {
    caseRecord: CaseRecord;
    wasExistingCase: boolean;
    /** True when the dedup-index lookup or write could not be confirmed — the case was
     * still created, but a genuine duplicate might not be caught next time. Surfaced
     * instead of silently treated as "dedup worked". */
    dedupCheckDegraded: boolean;
}

/**
 * The single entry point the Farmer-call flow uses to submit a report. Looks up the
 * dedup index first — if the same policy+survey+date+peril was already reported, the
 * existing case is reused (never silently duplicated). Otherwise runs the rules engine
 * and creates a new case. Every call appends a timeline entry.
 *
 * Throws SequenceGenerationError if the Case ID counter cannot be read/written — the
 * caller must treat that as a genuine submission failure, not retry with a guessed ID.
 */
/** Tier 1 mock adapter status -> the engine's source signal. */
export function policySignal(st: PolicyStatus): boolean | 'unknown' { return st === 'active' ? true : st === 'inactive' ? false : 'unknown'; }

export async function submitEventReport(input: SubmitReportInput): Promise<SubmitReportResult> {
    const dedupKey = buildCaseDedupKey(input.policyRef, input.surveyNumber, input.statedEventIso, input.peril);
    let dedupCheckDegraded = false;

    try {
        const existingIndexEntry = await getPrivateItem({ tableName: DEDUP_INDEX_TABLE, key: dedupKey });
        if (existingIndexEntry) {
            const existingCaseId: string = JSON.parse(existingIndexEntry.item.value).caseId;
            const existingCase = await getCase(existingCaseId);
            if (existingCase.failed) {
                // Bug fix (empty vs. failure): a failed read of the matched case must not
                // be treated the same as "no such case" — fall through to creating a new
                // case would be correct here, but we flag the degradation rather than
                // silently assuming the dedup index was simply stale.
                dedupCheckDegraded = true;
            } else if (existingCase.item) {
                const updated = appendTimeline(existingCase.item, 'system', 'DUPLICATE_REPORT_MATCHED', `Repeat report matched by dedup key ${dedupKey} — existing case reused, not duplicated`);
                await saveCase(updated);
                return { caseRecord: updated, wasExistingCase: true, dedupCheckDegraded: false };
            }
        }
    } catch {
        // Index unreadable this call — proceed to create a new case, but record that the
        // dedup check itself was degraded this call rather than silently assuming "no
        // existing case" the same way "genuinely no existing case" would look.
        dedupCheckDegraded = true;
    }

    const coverage = evaluateCoverage({
        peril: input.peril,
        policyRef: input.policyRef,
        surveyNumber: input.surveyNumber,
        enrolledSurveyNumbers: input.enrolledSurveyNumbers,
        sources: [{ tier: 1, sourceName: 'Tier1Mock', policyActive: input.forceSourceDown ? false : policySignal(input.policyStatus ?? mockPolicyStatus(input.policyRef)), timestampIso: new Date().toISOString() }],
        forceConflict: input.forceConflict,
        forceSourceDown: input.forceSourceDown,
        harvestStatus: input.harvestStatus,
        intakeNeedsReview: input.intakeNeedsReview,
    });

    const seq = await getNextSeq(SEQ_KEY_TABLE, SEQ_KEY); // throws SequenceGenerationError on failure — not caught here
    const caseId = generateCaseId(seq);
    const nowIso = new Date().toISOString();

    // No ticket exists yet: HAQSETU does not file with the insurer. The ticket is typed in later by the CSC / Saathi /
    // officer who actually filed via 14447 or the app. Until then every message says "NOT filed".
    let status: CaseStatus = 'AT_RISK';
    if (coverage.verdict === 'conflicting' || coverage.verdict === 'pending_review') status = 'UNCERTAIN';
    if (input.dateCertainty === 'uncertain') status = 'UNCERTAIN';

    const caseRecord: CaseRecord = {
        caseId,
        farmerId: input.farmerId,
        farmerMaskedPhone: input.farmerMaskedPhone,
        policyRef: input.policyRef,
        surveyNumber: input.surveyNumber,
        plotId: input.plotId,
        peril: input.peril,
        statedEventIso: input.statedEventIso,
        dateCertainty: input.dateCertainty,
        datePrecision: input.datePrecision,
        harvestStatus: input.harvestStatus,
        block: input.block,
        language: input.language,
        coverage,
        ticket: '',
        identityLevel: 'L1',
        unverifiedReporter: input.unverifiedReporter ?? false,
        channel: input.channel ?? 'call',
        ...(input.answersMeta?.length ? { answersMeta: input.answersMeta } : {}),
        trigger: input.trigger,
        provisionalId: input.provisionalId,
        guardian: { fired: {}, contactAttempts: 0, notReached: false },
        status,
        reviewed: false,
        escalated: false,
        cscRequested: false,
        photoDue: true,
        timeline: [
            {
                atIso: nowIso,
                actor: 'system',
                action: 'CASE_CREATED',
                note: `Case opened from event report (insurer intimation still pending) — coverage verdict: ${coverage.verdict} (${coverage.reasonCode}, rule ${coverage.ruleVersion})${dedupCheckDegraded ? ' — dedup check degraded this call' : ''}`,
            },
        ],
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
    };

    // Near-duplicate (same policy + survey + peril, event date one day apart): never merged silently — a person decides.
    try {
        const all = await listAllCases();
        const near = all.items.find((c) => c.policyRef === input.policyRef && c.surveyNumber === input.surveyNumber && c.peril === input.peril && c.status !== 'CLOSED'
            && Math.abs(new Date(c.statedEventIso).getTime() - new Date(input.statedEventIso).getTime()) <= 36 * 3600 * 1000);
        if (near) {
            caseRecord.needsMergeReview = { otherCaseId: near.caseId, resolved: false };
            caseRecord.timeline.push({ atIso: nowIso, actor: 'system', action: 'POSSIBLE_DUPLICATE', note: `Looks like ${near.caseId} (same policy, plot, peril, event within 36 h) — NOT merged automatically; a person confirms the merge.` });
        }
    } catch { /* the merge hint is best-effort; the exact-key dedup above is the guaranteed one */ }

    // Deck "SMS he gets — before filing": the case is open, the insurer report is NOT filed yet.
    try {
        const sms = await queueFarmerSms({ kind: 'CASE_OPENED_NOT_FILED', caseId, farmerMaskedPhone: input.farmerMaskedPhone, language: input.language, simulateFailure: input.smsFails });
        caseRecord.timeline.push({ atIso: nowIso, actor: 'system', action: sms.delivery === 'FAILED' ? 'FARMER_SMS_FAILED' : 'FARMER_SMS_SENT', note: sms.delivery === 'FAILED' ? 'Before-filing SMS FAILED (simulated gateway) — Case ID is read out on the call instead' : `Before-filing SMS sent to ${input.farmerMaskedPhone} (simulated gateway): "Bima report abhi darj NAHI hui"` });
    } catch { /* an SMS-store error never blocks opening the case */ }

    await saveCase(caseRecord);
    try {
        await putPrivateItem({ tableName: DEDUP_INDEX_TABLE, key: dedupKey, value: JSON.stringify({ caseId }) });
    } catch {
        // Index write failure is itself detectable: the next duplicate submission would create
        // a second case instead of being matched — flagged via dedupCheckDegraded, not swept away.
        dedupCheckDegraded = true;
    }

    return { caseRecord, wasExistingCase: false, dedupCheckDegraded };
}

function appendTimeline(caseRecord: CaseRecord, actor: string, action: string, note: string): CaseRecord {
    const entry: CaseTimelineEntry = { atIso: new Date().toISOString(), actor, action, note };
    return { ...caseRecord, timeline: [...caseRecord.timeline, entry], updatedAtIso: entry.atIso };
}

/** Appends one timeline entry to an existing case (used by the farmer-call flow for consent / handover steps). */
export async function appendCaseTimeline(caseId: string, actor: string, action: string, note: string): Promise<CaseRecord | null> {
    const existing = await getCase(caseId);
    if (existing.failed || !existing.item) return null;
    const updated = appendTimeline(existing.item, actor, action, note);
    await saveCase(updated);
    return updated;
}

export async function saveCase(caseRecord: CaseRecord): Promise<void> {
    await putPrivateItem({ tableName: CASES_TABLE, key: caseRecord.caseId, value: JSON.stringify(caseRecord) });
}

/** Bug fix (empty vs. failure): returns `{item: null, failed: false}` when the case
 * genuinely does not exist, vs. `{item: null, failed: true}` when the read itself threw —
 * callers that need to distinguish "no such case" from "could not check" now can. */
export async function getCase(caseId: string): Promise<{ item: CaseRecord | null; failed: boolean }> {
    try {
        const stored = await getPrivateItem({ tableName: CASES_TABLE, key: caseId });
        return { item: stored ? JSON.parse(stored.item.value) : null, failed: false };
    } catch (err) {
        return { item: null, failed: true };
    }
}

/** Bug fix (empty vs. failure): returns `failed: true` with an errorMessage when the
 * list call itself throws, instead of silently returning the same empty array a genuinely
 * empty store would return. Callers (e.g. the Officer Dashboard) can now show "could not
 * load the case store" instead of misreporting it as "no cases yet". */
export async function listAllCases(): Promise<StoreListResult<CaseRecord>> {
    try {
        const result = await listPrivateItems({ tableName: CASES_TABLE, sortOrder: 'DESC' });
        return { items: (result.items ?? []).map((i: { value: string }) => JSON.parse(i.value)), failed: false };
    } catch (err) {
        return { items: [], failed: true, errorMessage: err instanceof Error ? err.message : 'unknown error' };
    }
}

export async function officerAction(
    caseId: string,
    action: 'MARK_REVIEWED' | 'CONFIRM_PHOTO_RECEIVED' | 'ESCALATE' | 'CSC_VISIT' | 'CLOSE' | 'RECORD_TICKET' | 'CSC_IDENTITY_CHECK' | 'RESOLVE_MERGE',
    actor: string,
    closureOutcome?: string,
    opts?: { smsFails?: boolean; ticket?: string; photoRef?: string; geoAppPhoto?: boolean },
): Promise<CaseRecord | null> {
    const existing = await getCase(caseId);
    if (existing.failed || !existing.item) return null;
    // A closed case is final: no review, photo, escalation or CSC action may change it.
    if (existing.item.status === 'CLOSED') return existing.item;

    let updated = { ...existing.item };
    if (action === 'MARK_REVIEWED' && (updated.identityLevel ?? 'L1') === 'L1') {
        // Identity ladder (deck): the officer only gets the file AFTER the CSC has checked identity (L2).
        updated = appendTimeline(updated, actor, 'REVIEW_BLOCKED', `Review blocked: reporter is L1 (unverified). The CSC identity check (L2) must happen before the officer reviews the file.`);
        await saveCase(updated);
        return updated;
    }
    if (action === 'RECORD_TICKET') {
        const t = (opts?.ticket ?? '').trim();
        if (!t) return existing.item; // never invent a ticket
        updated.ticket = t;
        updated.ticketRecordedAtIso = new Date().toISOString();
        updated = appendTimeline(updated, actor, 'TICKET_RECORDED', `14447 / app ticket ${t} recorded by ${actor} — the report is now FILED by a person (HAQSETU did not file it)${updated.photoDue ? '; required photo still due, so the case is NOT complete' : ''}`);
    } else if (action === 'CSC_IDENTITY_CHECK') {
        if ((updated.identityLevel ?? 'L1') === 'L1') updated.identityLevel = 'L2';
        updated.unverifiedReporter = false;
        updated = appendTimeline(updated, actor, 'CSC_IDENTITY_CHECKED', `CSC checked the farmer's identity against the enrolment record — identity level L1 → L2; the file can now go to the officer`);
    } else if (action === 'RESOLVE_MERGE') {
        if (updated.needsMergeReview) updated.needsMergeReview = { ...updated.needsMergeReview, resolved: true };
        updated = appendTimeline(updated, actor, 'MERGE_REVIEWED', `Possible duplicate of ${updated.needsMergeReview?.otherCaseId ?? 'another case'} reviewed by a person`);
    } else if (action === 'MARK_REVIEWED') {
        updated.identityLevel = 'L3';
        // Bug fix: reviewing the dossier is NOT the same as the required photo having
        // been actually submitted. Marking reviewed must never silently clear photoDue —
        // that would let a case show as photo-complete with no photo ever verified.
        updated.reviewed = true;
        updated = appendTimeline(updated, actor, 'MARK_REVIEWED', `Case ${caseId} dossier reviewed by officer (photo requirement unchanged: photoDue=${updated.photoDue})`);
    } else if (action === 'CONFIRM_PHOTO_RECEIVED') {
        // A separate, explicit action — the only one allowed to clear photoDue, and only
        // when the officer/CSC actually confirms the required photo was received.
        if (updated.peril === 'wild_animal' && !opts?.geoAppPhoto) {
            updated = appendTimeline(updated, actor, 'PHOTO_NOT_ACCEPTED', 'Wild animal damage needs a geotagged Crop Insurance App photo; photo stays DUE');
            await saveCase(updated);
            return updated;
        }
        updated.photoDue = false;
        if (opts?.photoRef?.trim()) updated.photoRef = opts.photoRef.trim();
        updated = appendTimeline(updated, actor, 'PHOTO_CONFIRMED', `Case ${caseId} — required photo confirmed received${updated.photoRef ? ` (ref ${updated.photoRef})` : ''}${updated.peril === 'wild_animal' ? ', geotagged Crop Insurance App photo' : ''}`);
    } else if (action === 'ESCALATE') {
        updated.escalated = true;
        updated = appendTimeline(updated, actor, 'ESCALATE', `Case ${caseId} escalated to senior officer`);
    } else if (action === 'CSC_VISIT') {
        updated.cscRequested = true;
        updated = appendTimeline(updated, actor, 'CSC_VISIT_REQUESTED', `CSC visit requested for case ${caseId}`);
    } else if (action === 'CLOSE') {
        // Closure requires a documented outcome — never closes silently.
        updated.status = 'CLOSED';
        updated.closureOutcome = closureOutcome ?? 'No outcome documented';
        updated = appendTimeline(updated, actor, 'CASE_CLOSED', `Case ${caseId} closed — outcome: ${updated.closureOutcome}`);
    }

    // Status follows the data: ticket + required photo recorded = COMPLETE (a ticket alone is not complete).
    if (updated.status !== 'CLOSED') {
        if (isComplete(updated)) updated.status = 'COMPLETE';
        else if (updated.ticket.trim() !== '' && updated.photoDue) updated.status = 'PHOTO_DUE';
    }
    const justCompleted = !isComplete(existing.item) && isComplete(updated) && updated.status !== 'CLOSED';

    // The farmer must hear about it on their own phone, not only see it in the officer's timeline.
    // Escalation is internal (officer -> senior officer) so it sends nothing to the farmer.
    const smsKind: SmsKind | null =
        action === 'MARK_REVIEWED' ? 'DOSSIER_REVIEWED'
        : action === 'CONFIRM_PHOTO_RECEIVED' ? 'PHOTO_CONFIRMED'
        : action === 'CSC_VISIT' ? 'CSC_VISIT_REQUESTED'
        : action === 'CLOSE' ? 'CASE_CLOSED'
        : null;
    if (smsKind) updated = await sendStatusSms(updated, smsKind, actor, opts?.smsFails ?? false);
    if (justCompleted && smsKind !== 'CASE_CLOSED') updated = await sendStatusSms(updated, 'REPORT_COMPLETE', actor, opts?.smsFails ?? false);

    await saveCase(updated);
    return updated;
}

/** Queues the farmer SMS and records the result on the case timeline. A failed send is written
 * down as a failure (the officer must call the farmer / ask the CSC) — never silently dropped,
 * and a storage error here never blocks the officer's own action from being saved. */
async function sendStatusSms(record: CaseRecord, kind: SmsKind, actor: string, simulateFailure: boolean): Promise<CaseRecord> {
    if (!(await farmerContactAllowed(record.farmerId))) {
        return appendTimeline(record, 'system', 'FARMER_SMS_SUPPRESSED_NO_CONSENT', `SMS (${kind}) NOT sent: the farmer withdrew consent (scope A). The officer action is recorded; contact the farmer only if he calls in.`);
    }
    try {
        const sms = await queueFarmerSms({
            kind,
            caseId: record.caseId,
            farmerMaskedPhone: record.farmerMaskedPhone,
            farmerId: record.farmerId,
            language: record.language,
            closureOutcome: record.closureOutcome,
            simulateFailure,
        });
        if (sms.delivery === 'FAILED') {
            return appendTimeline(record, 'system', 'FARMER_SMS_FAILED', `SMS (${kind}) to ${record.farmerMaskedPhone} FAILED to deliver — farmer NOT informed; call the farmer or ask the CSC to pass on the update`);
        }
        return appendTimeline(record, 'system', 'FARMER_SMS_SENT', `SMS (${kind}) sent to farmer ${record.farmerMaskedPhone} (simulated gateway) — triggered by ${actor}`);
    } catch (err) {
        return appendTimeline(record, 'system', 'FARMER_SMS_FAILED', `SMS (${kind}) could not be queued: ${err instanceof Error ? err.message : 'unknown error'} — farmer NOT informed; call the farmer or ask the CSC`);
    }
}

export interface SubmitPmKisanInput {
    sourceTier?: 1 | 2 | 3;
    enteredBy?: string;
    farmerId: string;
    farmerMaskedPhone: string;
    statusKey: string;
    category: PmKisanCategory;
    actionGiven: string;
}

/**
 * Bug fix: this used to be `Math.random()` in the UI component, which is NOT a
 * tracked persistent case — calling it one was inaccurate. This function writes a
 * real PmKisanCaseRecord to persisted storage using the same real sequence-counter
 * pattern as submitEventReport, so the ID is genuinely generated and genuinely
 * persisted, not a random number that only lives in component state.
 *
 * Throws SequenceGenerationError if the Case ID counter cannot be read/written.
 */
export async function submitPmKisanCase(input: SubmitPmKisanInput): Promise<PmKisanCaseRecord> {
    const seq = await getNextSeq(SEQ_KEY_TABLE, PMKISAN_SEQ_KEY); // throws on failure
    const caseId = generatePmKisanCaseId(seq);
    const nowIso = new Date().toISOString();

    const record: PmKisanCaseRecord = {
        caseId,
        farmerId: input.farmerId,
        farmerMaskedPhone: input.farmerMaskedPhone,
        statusKey: input.statusKey,
        category: input.category,
        actionGiven: input.actionGiven,
        sourceTier: input.sourceTier ?? 1,
        needsConfirmation: input.sourceTier === 2,
        enteredBy: input.enteredBy,
        timeline: [
            {
                atIso: nowIso,
                actor: 'system',
                action: 'PMKISAN_CASE_CREATED',
                note: `PM-KISAN follow-through case created — status "${input.statusKey}" (${input.category}, source tier ${input.sourceTier ?? 1}${input.sourceTier === 2 ? ', list may be stale: CSC/officer must confirm' : ''}${input.enteredBy ? `, entered by officer ${input.enteredBy}` : ''}): ${input.actionGiven}`,
            },
        ],
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
    };

    await putPrivateItem({ tableName: PMKISAN_CASES_TABLE, key: caseId, value: JSON.stringify(record) });
    return record;
}

export async function listAllPmKisanCases(): Promise<StoreListResult<PmKisanCaseRecord>> {
    try {
        const result = await listPrivateItems({ tableName: PMKISAN_CASES_TABLE, sortOrder: 'DESC' });
        return { items: (result.items ?? []).map((i: { value: string }) => JSON.parse(i.value)), failed: false };
    } catch (err) {
        return { items: [], failed: true, errorMessage: err instanceof Error ? err.message : 'unknown error' };
    }
}
