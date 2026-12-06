// Core domain types for HAQSETU — the shared data model every module operates on.
// This models the Section 7 key tables from the report (farmers, consents, enrolments,
// event_reports, coverage_checks, intimations, cases, notifications, audit_logs)
// at a level a persisted key-value store (browser localStorage in this prototype) can hold.

export type ConsentScope = 'A' | 'B' | 'C' | 'D'; // A: lookup/alerts, B: claim sharing, C: Saathi view, D: SMS copy to a family member
export type ConsentStatus = 'granted' | 'refused' | 'withdrawn';

export interface ConsentRecord {
    scope: ConsentScope;
    status: ConsentStatus;
    timestampIso: string;
    language: 'hi' | 'or';
    purpose: string;
    version: string; // consent ledger schema version
}

export type DateCertainty = 'certain' | 'uncertain';
/** What the farmer says about harvest: matters for the post-harvest (cut & spread, up to 14 days) cover. */
export type HarvestStatus = 'standing' | 'cut_within_14d' | 'cut_over_14d' | 'unknown';
/** 'day' = farmer gave only the day (today/yesterday/2 days ago), so the stored clock anchor is the START of that day (worst case). */
export type DatePrecision = 'exact' | 'day';
export type Peril =
    | 'rain_after_harvest'
    | 'hail'
    | 'water_logging'
    | 'landslide_cloudburst'
    | 'natural_fire'
    | 'wild_animal'
    | 'drought'
    | 'pest_disease'
    | 'not_sure';

export interface EventReport {
    reportId: string;
    peril: Peril;
    statedEventIso: string; // farmer-stated event timestamp — the clock anchor
    dateCertainty: DateCertainty;
    plotId: string;
    surveyNumber: string;
    reportedAtIso: string; // when the report was actually taken (may differ from event)
}

export type CoverageVerdict = 'covered_individual' | 'area_based_excluded' | 'pending_review' | 'conflicting';

export interface CoverageCheckResult {
    verdict: CoverageVerdict;
    ruleVersion: string;
    reasonCode: string;
    sourceTier: 1 | 2 | 3;
    sourceTimestampIso: string;
    conflictDetail?: string;
}

export interface GuardianState {
    /** ladder step key -> ISO time it fired (idempotent: a step never fires twice) */
    fired: Record<string, string>;
    officerFlag?: boolean;
    seniorAlert?: boolean;
    routedToBackup?: boolean;
    contactAttempts: number;
    notReached: boolean;
    stoppedAtIso?: string; // ticket + required photo recorded -> reminders stop
}

export type CaseStatus = 'AT_RISK' | 'UNCERTAIN' | 'PHOTO_DUE' | 'COMPLETE' | 'WINDOW_PASSED' | 'CLOSED';

export interface CaseTimelineEntry {
    atIso: string;
    actor: string;
    action: string;
    note: string;
}

export interface CaseRecord {
    /** per-answer source and confidence from the call (voice transcripts erased on withdrawal) */
    answersMeta?: AnswerMeta[];
    caseId: string;
    farmerId: string;
    farmerMaskedPhone: string;
    policyRef: string;
    surveyNumber: string;
    plotId: string;
    peril: Peril;
    statedEventIso: string;
    dateCertainty: DateCertainty;
    datePrecision?: DatePrecision;
    harvestStatus?: HarvestStatus;
    block?: string;
    /** Language the farmer chose on the call — status SMS goes out in this language. Defaults to Hindi. */
    language?: 'hi' | 'or';
    coverage: CoverageCheckResult;
    /** The 14447 / Crop Insurance App ticket, typed in by a CSC / Saathi / officer AFTER a person has actually
     *  filed. Empty string = NOTHING FILED YET (shown as "NONE"). HAQSETU never invents a ticket. */
    ticket: string;
    ticketRecordedAtIso?: string;
    /** L1 = reported (any number, unverified) · L2 = CSC checked identity · L3 = officer reviewed/closed. */
    identityLevel?: 'L1' | 'L2' | 'L3';
    unverifiedReporter?: boolean;
    channel?: 'call' | 'sms' | 'csc_offline' | 'seed';
    /** How the call started: an alert call HAQSETU placed, the farmer calling in, or a missed call that HAQSETU called back. */
    trigger?: 'alert_call' | 'inbound_call' | 'missed_call';
    /** Farmer agreed (consent D) to an SMS copy for a family member. */
    familyNotified?: boolean;
    provisionalId?: string;
    guardian?: GuardianState;
    /** Rainfall signal for the event day in the case's block. Never decides coverage; helps the officer. */
    weather?: 'supports' | 'no_data' | 'not_shown' | 'n/a';
    needsMergeReview?: { otherCaseId: string; resolved: boolean };
    erasedNonRequiredAtIso?: string;
    status: CaseStatus;
    reviewed: boolean;
    escalated: boolean;
    cscRequested: boolean;
    photoDue: boolean;
    photoRef?: string;
    closureOutcome?: string;
    timeline: CaseTimelineEntry[];
    createdAtIso: string;
    updatedAtIso: string;
}

export interface FarmerRecord {
    farmerId: string;
    maskedPhone: string;
    language: 'hi' | 'or';
    block: string;
    enrolledPlots: { plotId: string; surveyNumber: string; areaHa: number; crop: string }[];
    consents: ConsentRecord[];
    identityLevel: 'L0' | 'L1' | 'L2' | 'L3';
}

/** Deterministic Case ID key — the dedup key the report specifies:
 *  policy + survey number + event date + peril. Same key => same case, reused not duplicated. */
export function buildCaseDedupKey(policyRef: string, surveyNumber: string, statedEventIso: string, peril: Peril): string {
    const datePart = statedEventIso.slice(0, 10); // date only, not time-of-day, for dedup
    return `${policyRef}|${surveyNumber}|${datePart}|${peril}`;
}

export function generateCaseId(seq: number): string {
    return `HQ-${(1000 + seq).toString()}`;
}

/** How each answer on the call was given (shown to the officer). Transcripts are erased on consent withdrawal. */
export interface AnswerMeta {
    question: string;
    source: 'voice' | 'key';
    /** recogniser confidence for a voice answer; null for keys or when the recogniser gave none (fast path) */
    confidence: number | null;
    transcript?: string;
    /** the farmer explicitly confirmed it (pressed the key himself, or said/pressed 1 at the confirm prompt) */
    confirmed: boolean;
    atIso: string;
}

export function generateSimulatedTicket(seq: number): string {
    // Explicitly named "simulated reference" everywhere in UI copy — never "14447 ticket" alone.
    return `SIM-${(7700 + seq).toString()}`;
}

export function generatePmKisanCaseId(seq: number): string {
    return `PK-${(300 + seq).toString()}`;
}

export type PmKisanCategory = 'CITIZEN_ACTION' | 'TEMPORARY' | 'DEPARTMENT_ACTION' | 'UNKNOWN';

export interface PmKisanCaseRecord {
    caseId: string;
    farmerId: string;
    farmerMaskedPhone: string;
    statusKey: string;
    category: PmKisanCategory;
    actionGiven: string;
    sourceTier?: 1 | 2 | 3;
    needsConfirmation?: boolean;
    enteredBy?: string;
    timeline: CaseTimelineEntry[];
    createdAtIso: string;
    updatedAtIso: string;
}

const IST_OFFSET_MS = 5.5 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;
/** 00:00 IST of the day `daysAgo` days before `nowMs`, whatever time zone the browser is in. */
export function istStartOfDayIso(nowMs: number, daysAgo = 0): string {
    const startIst = Math.floor((nowMs + IST_OFFSET_MS) / DAY_MS) * DAY_MS - IST_OFFSET_MS;
    return new Date(startIst - daysAgo * DAY_MS).toISOString();
}
/** The last 10 digits of a phone number (drops +91, spaces and dashes). */
export function phoneDigits(phone: string): string {
    return phone.replace(/\D/g, '').slice(-10);
}
/** A stable pseudonymous key for a FULL phone number, so identities never collide on the last 4 digits. */
export function phoneKey(phone: string): string {
    let h = 0x811c9dc5;
    for (const ch of phoneDigits(phone)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
}

export function maskPhone(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 4) return '****';
    return `****${digits.slice(-4)}`;
}
