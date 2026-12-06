import { MENUS } from './speechEval';
import { submitEventReport } from './caseStore';
import { officerAction } from './caseStore';
import { runGuardianForCase } from './guardian';
// A genuine, executable test suite for the rules engine and dedup/case-ID logic.
// Runs for real in the browser when the user opens the Testing tab — not narrated,
// not hardcoded "passed" text. Each assertion either passes or fails against the
// actual functions, and the UI reports exactly which ones did which.

import { evaluateCoverage } from './rulesEngine';
import { buildCaseDedupKey, generateCaseId, maskPhone } from './types';
import { recordConsent, hasActiveConsent, withdrawAllConsent, getConsents, farmerContactAllowed, contactSuppressed } from './consentLedger';
import { storageFaults } from '@root/platform/storage';
import { listAllCases, listAllPmKisanCases, getCase } from './caseStore';
import { dateReferenceToWhenLabel } from './aiExtraction';
import { dueSteps, sortQueue, effectiveStatus, isComplete, emptyGuardian } from './guardian';
import { parseIntentKeywords } from './keywordIntent';
import { parseSmsCommand } from './smsCommands';
import { buildStatusSms, smsIsSafe, queueFarmerSms } from './farmerSms';
import { provisionalIdFor } from './offlineQueue';
import { smsMinutes, voiceHours, busyLines, cost, allocateLines, loadLevelFor } from './scale';
import { planOutboundCalls, sampleAlertFeed, weatherSupport, sampleRainfall } from './alerts';
import { eraseNonRequiredData, saveCallNote, listCallNotes } from './retention';
import { listFarmerSms } from './farmerSms';
import { CaseRecord } from './types';
import { keywordReading, compareReadings, type Reading } from './twoReader';
import { wordErrorRate, scoreSample, partialUsable, summarise, EVAL_SET } from './speechEval';
import { interimDigitSafe, parseSpoken, promptLabelFor } from '../input/numberParser';
import { toSpeechScript, uncoveredWords } from '../input/hindiScript';
import { chunkForSpeech, cleanForSpeech, scoreVoice } from '../input/tts';
import { explainRisk, syntheticPopulation, simulateQueue } from './priority';
import { statusReadout, readoutText } from './statusReadout';
import { clipKey } from '../input/voicePack';
import { PROMPT_CATALOG } from '../input/promptCatalog';
import { SPOKEN, spokenFor, speakNumbersHi } from '../input/spokenScript';
import { bookVisit, listBookings, saveSession, loadSession, clearSession, resumePoint, RAMESH, SUNITA, resolveCaller, mockPolicyStatus } from './helpdesk';
import { withdrawAndErase, withdrawalAuditText } from './withdrawal';
import { listContacts } from './outreach';
import { policySignal } from './caseStore';

function fakeCase(over: Partial<CaseRecord>, elapsedH: number, now: number): CaseRecord {
    return {
        caseId: 'T-1', farmerId: 'T', farmerMaskedPhone: '****0000', policyRef: 'P', surveyNumber: '1', plotId: 'p', peril: 'hail',
        statedEventIso: new Date(now - elapsedH * 3600000).toISOString(), dateCertainty: 'certain', datePrecision: 'exact',
        coverage: { verdict: 'covered_individual', ruleVersion: 'x', reasonCode: 'x', sourceTier: 1, sourceTimestampIso: '' },
        ticket: '', status: 'AT_RISK', reviewed: false, escalated: false, cscRequested: false, photoDue: true, timeline: [],
        createdAtIso: new Date(now - elapsedH * 3600000).toISOString(), updatedAtIso: '', guardian: emptyGuardian(), ...over,
    } as CaseRecord;
}

/** Tests for the deck features added in the "everything in the deck" pass. */
export async function runDeckFeatureTests(): Promise<TestResult[]> {
    const r: TestResult[] = [];
    const now = Date.now();
    // Deadline Guardian ladder
    r.push(expectEqual('Guardian: nothing due at 29 h', dueSteps(fakeCase({}, 29, now), now).map((x) => x.key), []));
    r.push(expectEqual('Guardian: SMS due at 31 h', dueSteps(fakeCase({}, 31, now), now).map((x) => x.key), ['SMS30']));
    r.push(expectEqual('Guardian: overdue steps all due at once at 61 h', dueSteps(fakeCase({}, 61, now), now).map((x) => x.key), ['SMS30', 'FLAG36', 'CALL48', 'SENIOR60']));
    r.push(expectEqual('Guardian: a fired step never fires twice (idempotent)', dueSteps(fakeCase({ guardian: { ...emptyGuardian(), fired: { SMS30: 'x' } } }, 31, now), now).map((x) => x.key), []));
    r.push(expectTrue('Guardian: a ticket alone is NOT complete while a photo is due', !isComplete({ ticket: 'T-1', photoDue: true }), 'ticket + photoDue => not complete'));
    r.push(expectTrue('Guardian: ticket + photo recorded => complete and reminders stop', isComplete({ ticket: 'T-1', photoDue: false }) && dueSteps(fakeCase({ ticket: 'T-1', photoDue: false }, 70, now), now).length === 0, 'stopped'));
    r.push(expectEqual('Guardian: uncertain date gets no ladder (never "window closed")', dueSteps(fakeCase({ dateCertainty: 'uncertain' }, 100, now), now), []));
    r.push(expectEqual('Status: ticket + photo due => PHOTO_DUE', effectiveStatus(fakeCase({ ticket: 'T-9' }, 20, now), now), 'PHOTO_DUE'));
    const q = sortQueue([
        fakeCase({ caseId: 'done', ticket: 'T', photoDue: false }, 5, now), fakeCase({ caseId: 'late' }, 54, now),
        fakeCase({ caseId: 'unc', dateCertainty: 'uncertain' }, 20, now), fakeCase({ caseId: 'new' }, 6, now),
    ], now).map((c) => c.caseId);
    r.push(expectEqual('Queue order: uncertain first, open by hours left, completed last', q, ['unc', 'late', 'new', 'done']));
    // keyword intent + SMS commands
    const k1 = parseIntentKeywords('HAQ OLE KAL');
    r.push(expectTrue('Keyword intent: "OLE KAL" = hail, yesterday', k1.peril === 'hail' && k1.daysAgo === 1, JSON.stringify(k1)));
    r.push(expectTrue('Keyword intent: unclear text = not_sure, date unknown (goes to a person)', parseIntentKeywords('kuch ho gaya').peril === 'not_sure' && parseIntentKeywords('kuch ho gaya').daysAgo === null, 'not_sure'));
    r.push(expectEqual('SMS parser: STOP', parseSmsCommand('stop').kind, 'STOP'));
    r.push(expectEqual('SMS parser: unknown text opens nothing', parseSmsCommand('hello').kind, 'UNKNOWN'));
    r.push(expectTrue('SMS parser: HAQ JAANWAR AAJ = wild animal today', (() => { const c = parseSmsCommand('HAQ JAANWAR AAJ'); return c.kind === 'REPORT' && c.peril === 'wild_animal' && c.daysAgo === 0; })(), 'wild_animal/0'));
    // SMS content rules
    const kinds = ['CASE_OPENED_NOT_FILED', 'REMINDER_30H_NOT_FILED', 'REMINDER_30H_PHOTO_DUE', 'REPORT_COMPLETE', 'DISTRUST_FOLLOWUP', 'CALLBACK_BOOKED'] as const;
    r.push(expectTrue('No HAQSETU SMS carries amounts, bank details or scheme status', kinds.every((kd) => { const t = buildStatusSms({ kind: kd, caseId: 'HQ-1' }); return smsIsSafe(t.textHi) && smsIsSafe(t.textEn) && smsIsSafe(t.textOr); }), 'all templates safe'));
    r.push(expectTrue('SMS safety check actually rejects an amount', !smsIsSafe('Rs 2000 credited'), 'rejects'));
    r.push(expectTrue('Before-filing SMS says NOT filed and never asks for OTP', buildStatusSms({ kind: 'CASE_OPENED_NOT_FILED', caseId: 'HQ-1' }).textHi.includes('NAHI hui'), 'NAHI hui'));
    // offline queue
    r.push(expectTrue('Offline queue: same dedup key => same provisional ID', provisionalIdFor('a|b|c|d') === provisionalIdFor('a|b|c|d') && provisionalIdFor('a|b|c|d') !== provisionalIdFor('a|b|c|e'), provisionalIdFor('a|b|c|d')));
    // scale arithmetic = the deck's own figures
    r.push(expectEqual('Deck: 20,000 SMS at 500/min = 40 min', smsMinutes(20000), 40));
    r.push(expectEqual('Deck: 300 calls x 3 min in the peak hour = 15 busy lines', busyLines(300, 3), 15));
    r.push(expectTrue('Deck: 20,000 calls on 30 lines = ~17 h (1.5 min) to ~33 h (3 min)', Math.round(voiceHours(20000, 30, 1.5)) === 17 && Math.round(voiceHours(20000, 30, 3)) === 33, `${voiceHours(20000, 30, 1.5).toFixed(1)} / ${voiceHours(20000, 30, 3).toFixed(1)}`));
    r.push(expectEqual('Deck: normal pilot month Rs 20,000 to 37,500', cost(5000, 50000), { low: 20000, high: 37500 }));
    r.push(expectEqual('Deck: storm wave calls Rs 50,000 to 1,00,000', cost(20000, 0), { low: 50000, high: 100000 }));
    r.push(expectEqual('Deck: storm wave SMS Rs 3,000 to 5,000', cost(0, 20000), { low: 3000, high: 5000 }));
    const heavy = allocateLines(30, 6, 5, 60);
    r.push(expectTrue('Overload: level 3 defers other calls but deadline calls are never paused', heavy.level === 3 && heavy.deadlineCallsServed === 5 && heavy.otherCallsServed === 0, JSON.stringify(heavy)));
    r.push(expectEqual('Load levels step at 60 / 80 / 100%', [0.5, 0.7, 0.9, 1.2].map(loadLevelFor), [0, 1, 2, 3]));
    // alerts: an alert starts calls, never a case or a clock
    const plan = await planOutboundCalls(sampleAlertFeed()[0]);
    r.push(expectTrue('An alert opens no case and starts no clock', plan.caseOpened === false && plan.clockStarted === false && plan.plan.every((x, i, a) => i === 0 || a[i - 1].risk >= x.risk), `${plan.plan.length} calls, risk-ordered`));
    r.push(expectTrue('Rainfall: heavy rain near the event supports; never decides coverage', weatherSupport(sampleRainfall('Kendrapara Block 4', now), new Date(now - 2 * 86400000).toISOString(), 'hail') === 'supports' && weatherSupport(null, new Date(now).toISOString(), 'hail') === 'no_data' && weatherSupport(sampleRainfall('Kendrapara Block 4', now), new Date(now).toISOString(), 'drought') === 'n/a', 'supports / no_data / n/a'));
    // deck-gap rules and intent safety
    const base = { farmerId: 'T-GAP', farmerMaskedPhone: '****8888', surveyNumber: '1/1', plotId: '1', enrolledSurveyNumbers: ['1/1'], dateCertainty: 'certain' as const, statedEventIso: new Date(now).toISOString() };
    const wild = (await submitEventReport({ ...base, policyRef: `GAP-W-${now}`, peril: 'wild_animal' })).caseRecord;
    const plain = await officerAction(wild.caseId, 'CONFIRM_PHOTO_RECEIVED', 't');
    const geo = await officerAction(wild.caseId, 'CONFIRM_PHOTO_RECEIVED', 't', undefined, { geoAppPhoto: true });
    r.push(expectTrue('Wild animal: only a geotagged app photo clears photo-due', plain?.photoDue === true && geo?.photoDue === false, 'plain stays due, geotagged clears'));
    const dry = await runGuardianForCase(fakeCase({ caseId: `GAP-D-${now}`, peril: 'drought' }, 70, now), now);
    r.push(expectTrue('Drought: no 72 h ladder, only human review', Object.keys(dry.record.guardian?.fired ?? {}).join() === 'DROUGHT_REVIEW', 'DROUGHT_REVIEW only'));
    const late = await runGuardianForCase(fakeCase({ caseId: `GAP-B-${now}` }, 61, now), now);
    const later = await runGuardianForCase(late.record, now + 6 * 3600000, {});
    r.push(expectTrue('Backup officer: automatic 6 h after the senior alert, not before', !late.record.guardian?.routedToBackup && later.record.guardian?.routedToBackup === true, '61 h no, 67 h yes'));
    r.push(expectEqual('Intent: Devanagari sentence is read', parseIntentKeywords('कल खेत में ओले गिरे').peril, 'hail'));
    r.push(expectEqual('Intent: negated sentence goes to a person', parseIntentKeywords('ole nahi gire').peril, 'not_sure'));
    // consent withdrawal really erases
    // Erasure matches the farmer's ID (or his own case IDs), never the masked number, which other people share (review defect R6).
    await queueFarmerSms({ kind: 'CASE_OPENED_NOT_FILED', caseId: 'TEST', farmerMaskedPhone: '****9999', farmerId: 'TEST-ERASE' });
    await saveCallNote({ farmerId: 'TEST-ERASE', maskedPhone: '****9999', kind: 'FREE_TEXT', text: 'test note' });
    const rep = await eraseNonRequiredData('TEST-ERASE', '****9999');
    const smsLeft = (await listFarmerSms('****9999')).items.length;
    const notesLeft = (await listCallNotes('TEST-ERASE')).length;
    r.push(expectTrue('Consent withdrawal ERASES SMS bodies and call notes (not just a flag)', rep.smsErased >= 1 && rep.callNotesErased >= 1 && smsLeft === 0 && notesLeft === 0, JSON.stringify(rep)));
    return r;
}

export interface TestResult {
    name: string;
    passed: boolean;
    detail: string;
}

function expectEqual<T>(name: string, actual: T, expected: T): TestResult {
    const passed = JSON.stringify(actual) === JSON.stringify(expected);
    return {
        name,
        passed,
        detail: passed
            ? `OK — got ${JSON.stringify(actual)}`
            : `FAIL — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    };
}

function expectTrue(name: string, cond: boolean, detail = ''): TestResult {
    return { name, passed: cond, detail };
}

export async function runRulesEngineTests(): Promise<TestResult[]> {
    const results: TestResult[] = [];

    // 1. Covered individual peril, active policy, matching plot
    const covered = evaluateCoverage({
        peril: 'hail',
        policyRef: 'POL-1',
        surveyNumber: '12/4',
        enrolledSurveyNumbers: ['12/4'],
        sources: [{ tier: 1, sourceName: 'Tier1Mock', policyActive: true, timestampIso: new Date().toISOString() }],
    });
    results.push(expectEqual('Hail + active policy + matching plot → covered_individual', covered.verdict, 'covered_individual'));

    // 2. Drought is area-based, excluded from individual pathway
    const drought = evaluateCoverage({
        peril: 'drought',
        policyRef: 'POL-1',
        surveyNumber: '12/4',
        enrolledSurveyNumbers: ['12/4'],
        sources: [{ tier: 1, sourceName: 'Tier1Mock', policyActive: true, timestampIso: new Date().toISOString() }],
    });
    results.push(expectEqual('Drought → human review (never individual, never auto-excluded)', drought.reasonCode, 'AREA_BASED_HUMAN_REVIEW'));

    // 3. Plot not enrolled → pending review, never guessed
    const badPlot = evaluateCoverage({
        peril: 'hail',
        policyRef: 'POL-1',
        surveyNumber: '99/9',
        enrolledSurveyNumbers: ['12/4'],
        sources: [{ tier: 1, sourceName: 'Tier1Mock', policyActive: true, timestampIso: new Date().toISOString() }],
    });
    results.push(expectEqual('Unenrolled survey number → pending_review', badPlot.verdict, 'pending_review'));
    results.push(expectEqual('Unenrolled survey number reason code', badPlot.reasonCode, 'PLOT_NOT_ENROLLED'));

    // 4. Source API down → pending, never "not covered"
    const down = evaluateCoverage({
        peril: 'hail',
        policyRef: 'POL-1',
        surveyNumber: '12/4',
        enrolledSurveyNumbers: ['12/4'],
        sources: [],
        forceSourceDown: true,
    });
    results.push(expectEqual('Source down → pending_review, never "area_based_excluded"', down.verdict, 'pending_review'));
    results.push(expectTrue(
        'Source-down verdict is never a hard rejection',
        down.verdict !== ('not_covered' as any),
        'The engine has no "not_covered" verdict at all — confirms the report\'s "never says not covered" rule at the type level.',
    ));

    // 5. Tiers disagree → conflicting, no silent override
    const conflict = evaluateCoverage({
        peril: 'hail',
        policyRef: 'POL-1',
        surveyNumber: '12/4',
        enrolledSurveyNumbers: ['12/4'],
        sources: [
            { tier: 1, sourceName: 'Tier1Mock', policyActive: true, timestampIso: new Date().toISOString() },
            { tier: 2, sourceName: 'Tier2CSV', policyActive: false, timestampIso: new Date().toISOString() },
        ],
    });
    results.push(expectEqual('Tiers disagree → conflicting', conflict.verdict, 'conflicting'));
    results.push(expectEqual('Conflict reason code', conflict.reasonCode, 'SOURCE_TIERS_DISAGREE'));

    // 6. Unknown peril → pending review, never a guess, never an area-based exclusion
    const unknownPeril = evaluateCoverage({
        peril: 'not_sure',
        policyRef: 'POL-1',
        surveyNumber: '12/4',
        enrolledSurveyNumbers: ['12/4'],
        sources: [{ tier: 1, sourceName: 'Tier1Mock', policyActive: true, timestampIso: new Date().toISOString() }],
    });
    results.push(expectEqual('"Not sure" peril → pending_review (human review, never guessed, never area-based)', unknownPeril.verdict, 'pending_review'));
    results.push(expectEqual('"Not sure" peril reason code', unknownPeril.reasonCode, 'PERIL_UNCLEAR_HUMAN_REVIEW'));

    // 6b. Regression guard: drought (genuinely area-based) and not_sure (unclear) must
    // never collapse to the same verdict — this is exactly the bug that was reported and fixed.
    results.push(expectTrue(
        'Drought and "not sure" never share a reason code (regression guard)',
        drought.reasonCode !== unknownPeril.reasonCode,
        `drought=${drought.reasonCode} not_sure=${unknownPeril.reasonCode}`,
    ));

    // 6c. Paddy inundation (water_logging): announced (PIB, 18 Nov 2025) but final guidelines and the Odisha
    // notification are not confirmed (Lok Sabha reply, 3 Feb 2026). Never "covered", never "not covered":
    // a person confirms, and the case still opens with the 72 h report.
    const paddyInundation = evaluateCoverage({
        peril: 'water_logging',
        policyRef: 'POL-1',
        surveyNumber: '12/4',
        enrolledSurveyNumbers: ['12/4'],
        sources: [{ tier: 1, sourceName: 'Tier1Mock', policyActive: true, timestampIso: new Date().toISOString() }],
    });
    results.push(expectEqual('Paddy inundation (water_logging) -> pending_review COVER_ANNOUNCED_CONFIRM_NOTIFICATION (announced, not confirmed)', [paddyInundation.verdict, paddyInundation.reasonCode], ['pending_review', 'COVER_ANNOUNCED_CONFIRM_NOTIFICATION']));
    results.push(expectTrue(
        'Paddy inundation is never silently excluded like an area-based peril',
        paddyInundation.verdict !== 'area_based_excluded',
        `got ${paddyInundation.verdict}`,
    ));

    // 6d. Lightning fire (free text only; not on the deck's 1-7 keypad menu) and landslide/cloudburst are localised perils
    const fire = evaluateCoverage({
        peril: 'natural_fire', policyRef: 'POL-1', surveyNumber: '12/4', enrolledSurveyNumbers: ['12/4'],
        sources: [{ tier: 1, sourceName: 'Tier1Mock', policyActive: true, timestampIso: new Date().toISOString() }],
    });
    results.push(expectEqual('Natural fire (lightning) -> covered_individual', fire.verdict, 'covered_individual'));
    const slide = evaluateCoverage({
        peril: 'landslide_cloudburst', policyRef: 'POL-1', surveyNumber: '12/4', enrolledSurveyNumbers: ['12/4'],
        sources: [{ tier: 1, sourceName: 'Tier1Mock', policyActive: true, timestampIso: new Date().toISOString() }],
    });
    results.push(expectEqual('Landslide / cloudburst -> covered_individual', slide.verdict, 'covered_individual'));

    // 6e. Q3 harvest answer: post-harvest rain cover needs a cut crop within 14 days
    const harvestInput = (h: 'standing' | 'cut_within_14d' | 'cut_over_14d' | 'unknown') => evaluateCoverage({
        peril: 'rain_after_harvest', policyRef: 'POL-1', surveyNumber: '12/4', enrolledSurveyNumbers: ['12/4'],
        sources: [{ tier: 1, sourceName: 'Tier1Mock', policyActive: true, timestampIso: new Date().toISOString() }],
        harvestStatus: h,
    });
    results.push(expectEqual('Rain after harvest + cut within 14 days -> covered_individual', harvestInput('cut_within_14d').verdict, 'covered_individual'));
    results.push(expectEqual('Rain after harvest + crop still standing -> pending_review (HARVEST_STATE_MISMATCH)', harvestInput('standing').reasonCode, 'HARVEST_STATE_MISMATCH'));
    results.push(expectEqual('Rain after harvest + cut over 14 days ago -> pending_review', harvestInput('cut_over_14d').verdict, 'pending_review'));
    results.push(expectEqual('Rain after harvest + harvest date unknown -> pending_review, never a guess', harvestInput('unknown').reasonCode, 'HARVEST_DATE_UNKNOWN'));

    // 7. Determinism: same input (INCLUDING a fixed `now`) twice => byte-for-byte
    // identical result object, not just verdict+reasonCode. Passing `now` explicitly is
    // what makes this a true purity check — without it, sourceTimestampIso would
    // legitimately differ between the two calls (that's wall-clock time, not randomness
    // in the engine), which would make this assertion fail for the wrong reason.
    const fixedNow = '2026-01-01T00:00:00.000Z';
    const run1 = evaluateCoverage({
        peril: 'hail', policyRef: 'POL-9', surveyNumber: '7/1', enrolledSurveyNumbers: ['7/1'],
        sources: [{ tier: 1, sourceName: 'Tier1Mock', policyActive: true, timestampIso: fixedNow }],
        now: fixedNow,
    });
    const run2 = evaluateCoverage({
        peril: 'hail', policyRef: 'POL-9', surveyNumber: '7/1', enrolledSurveyNumbers: ['7/1'],
        sources: [{ tier: 1, sourceName: 'Tier1Mock', policyActive: true, timestampIso: fixedNow }],
        now: fixedNow,
    });
    results.push(expectEqual('Same input + fixed clock twice → byte-for-byte identical result object (true determinism)', run1, run2));

    // 8. Dedup key: same policy/survey/date/peril collapses to one key regardless of time-of-day
    const key1 = buildCaseDedupKey('POL-1', '12/4', '2026-11-20T08:00:00Z', 'hail');
    const key2 = buildCaseDedupKey('POL-1', '12/4', '2026-11-20T22:30:00Z', 'hail');
    results.push(expectEqual('Dedup key ignores time-of-day, keeps date', key1, key2));

    // 9. Dedup key: different plot stays separate
    const key3 = buildCaseDedupKey('POL-1', '12/5', '2026-11-20T08:00:00Z', 'hail');
    results.push(expectTrue('Different survey number → different dedup key (plots stay separate)', key1 !== key3, `key1=${key1} key3=${key3}`));

    // 10. Case ID generation is sequential and formatted
    results.push(expectEqual('generateCaseId(0) format', generateCaseId(0), 'HQ-1000'));
    results.push(expectEqual('generateCaseId(5) format', generateCaseId(5), 'HQ-1005'));

    // 11. Phone masking never exposes more than last 4 digits
    const masked = maskPhone('9876543210');
    results.push(expectTrue('Masked phone shows only last 4 digits', masked === '****3210', `got ${masked}`));
    results.push(expectTrue('Masked phone never contains the full number', !masked.includes('98765'), `got ${masked}`));

    // 12. Consent ledger: no active consent by default
    const testFarmerId = `TEST-FARMER-${Date.now()}`;
    const noConsentYet = await recordConsent(testFarmerId, 'A', 'refused', 'hi', 'test');
    results.push(expectTrue('Refused consent is not active', !hasActiveConsent(noConsentYet, 'A'), `consents=${JSON.stringify(noConsentYet)}`));

    // 13. Consent ledger: granting makes it active
    const granted = await recordConsent(testFarmerId, 'A', 'granted', 'hi', 'test lookup');
    results.push(expectTrue('Granted consent scope A is active', hasActiveConsent(granted, 'A'), `consents=${JSON.stringify(granted)}`));

    // 14. Consent ledger: withdrawal actually removes active status (real enforcement, not narration)
    const withdrawn = await withdrawAllConsent(testFarmerId, 'hi');
    results.push(expectTrue('Withdrawal makes scope A inactive again', !hasActiveConsent(withdrawn, 'A'), `consents=${JSON.stringify(withdrawn)}`));
    results.push(expectTrue('Withdrawal covers all 4 scopes (A, B, C, D)', withdrawn.every((c) => c.status === 'withdrawn') && withdrawn.length === 4, `consents=${JSON.stringify(withdrawn)}`));

    // 15. Consent scopes are independent: granting A does not grant B or C
    const scopeFarmerId = `TEST-SCOPES-${Date.now()}`;
    const onlyA = await recordConsent(scopeFarmerId, 'A', 'granted', 'hi', 'lookup only');
    results.push(expectTrue('Granting scope A does not grant scope B', !hasActiveConsent(onlyA, 'B'), `consents=${JSON.stringify(onlyA)}`));
    results.push(expectTrue('Granting scope A does not grant scope C', !hasActiveConsent(onlyA, 'C'), `consents=${JSON.stringify(onlyA)}`));

    // 16. Consent scope B (claim sharing) must be granted independently before it is active
    const withB = await recordConsent(scopeFarmerId, 'B', 'granted', 'hi', 'claim sharing with officer and insurer');
    results.push(expectTrue('Scope B becomes active only once explicitly granted', hasActiveConsent(withB, 'B'), `consents=${JSON.stringify(withB)}`));
    results.push(expectTrue('Scope A remains active and is not affected by granting B', hasActiveConsent(withB, 'A'), `consents=${JSON.stringify(withB)}`));
    results.push(expectTrue('Scope C is still not active after granting only A and B', !hasActiveConsent(withB, 'C'), `consents=${JSON.stringify(withB)}`));

    // 17. Consent scope C (Saathi view) must be granted independently before it is active
    const withC = await recordConsent(scopeFarmerId, 'C', 'granted', 'hi', 'Saathi assisted-view access');
    results.push(expectTrue('Scope C becomes active only once explicitly granted', hasActiveConsent(withC, 'C'), `consents=${JSON.stringify(withC)}`));

    // 18. Empty vs. failure: listAllCases and listAllPmKisanCases report `failed: false`
    // for a genuinely reachable (even if empty) table — this does not prove storage
    // failure is distinguishable (that needs an actual outage, which this sandbox cannot
    // simulate), but it does prove the result shape itself carries the distinction,
    // instead of collapsing both cases to a bare array the way the old API did.
    const caseList = await listAllCases();
    results.push(expectTrue('listAllCases() result carries an explicit failed flag (empty vs. failure is representable)', typeof caseList.failed === 'boolean', `failed=${caseList.failed}, items=${caseList.items.length}`));
    const pmKisanList = await listAllPmKisanCases();
    results.push(expectTrue('listAllPmKisanCases() result carries an explicit failed flag', typeof pmKisanList.failed === 'boolean', `failed=${pmKisanList.failed}, items=${pmKisanList.items.length}`));

    // 19. getCase on a nonexistent ID reports {item: null, failed: false} — "genuinely does
    // not exist" is NOT the same shape as a failed read, which is what this bug was about.
    const missingCase = await getCase(`NONEXISTENT-${Date.now()}`);
    results.push(expectTrue('getCase on a nonexistent ID is {item: null, failed: false}, not conflated with a failed read', missingCase.item === null && missingCase.failed === false, `item=${missingCase.item}, failed=${missingCase.failed}`));

    // 20. AI extraction's date-mapping helper is deterministic and covers all 4 values —
    // this is the one piece of the free-text AI path that is pure and testable without
    // making a live model call on every test run. The actual model call
    // (extractFromFreeText) is NOT tested here: it is a genuine network call, and
    // asserting on a live model's output would make this suite slow, costly, and flaky
    // on every page load — the right place to see it run is the Farmer call tab itself,
    // where it executes for real against whatever text is typed.
    results.push(expectEqual("Date mapping: 'today' → 'Today'", dateReferenceToWhenLabel('today'), 'Today'));
    results.push(expectEqual("Date mapping: 'yesterday' → 'Yesterday'", dateReferenceToWhenLabel('yesterday'), 'Yesterday'));
    results.push(expectEqual("Date mapping: 'two_days_ago' → '2 days ago'", dateReferenceToWhenLabel('two_days_ago'), '2 days ago'));
    results.push(expectEqual("Date mapping: 'earlier_or_unclear' → 'Earlier / not sure'", dateReferenceToWhenLabel('earlier_or_unclear'), 'Earlier / not sure'));

    results.push(...(await runDeckFeatureTests()));
    results.push(...runVoiceAndAiTests());
    results.push(...runPriorityStatusTests());
    results.push(...runSpokenScriptTests());
    results.push(...(await runHelpdeskTests()));
    results.push(...(await runPrivacyFixTests()));
    results.push(...(await runFailClosedTests()));
    results.push(...(await runPestAndPolicyTests()));
    return results;
}


/** Tests for the voice + AI pass (4 Dec 2026): D1 speech kit, D2 read-back helpers, D3 two-reader, fast path, Hindi voice script. */
export function runVoiceAndAiTests(): TestResult[] {
    const r: TestResult[] = [];
    const base = { peril: 'hail' as const, policyRef: 'P', surveyNumber: '1', enrolledSurveyNumbers: ['1'], sources: [{ tier: 1 as const, sourceName: 'T1', policyActive: true as const, timestampIso: '' }], now: '2026-12-04T00:00:00Z' };
    // D3 in the rules engine
    r.push(expectEqual('D3: readers disagree -> pending_review INTAKE_READERS_DISAGREE', evaluateCoverage({ ...base, intakeNeedsReview: true }).reasonCode, 'INTAKE_READERS_DISAGREE'));
    r.push(expectEqual('D3: no flag -> normal verdict', evaluateCoverage({ ...base }).verdict, 'covered_individual'));
    r.push(expectEqual('D3: drought still goes to area review even with the flag', evaluateCoverage({ ...base, peril: 'drought', intakeNeedsReview: true }).reasonCode, 'AREA_BASED_HUMAN_REVIEW'));
    // D3 two readers
    const kw = keywordReading('kal ole gire, fasal kharab');
    r.push(expectEqual('D3: keyword reader reads "kal ole gire" as hail / yesterday', [kw.peril, kw.dateReference], ['hail', 'yesterday']));
    const same: Reading = { ...kw, source: 'model', confidence: 'high', detail: 'm' };
    r.push(expectEqual('D3: same reading from both -> agree, no review', compareReadings(kw, same), { agree: true, needsReview: false, reasons: [] }));
    r.push(expectTrue('D3: different cause -> review', compareReadings(kw, { ...same, peril: 'water_logging' }).needsReview, 'cause differs'));
    r.push(expectTrue('D3: model unsure -> review even if it agrees', compareReadings(kw, { ...same, confidence: 'low' }).needsReview, 'model unsure'));
    r.push(expectEqual('D3: model not running + clear keywords -> single reader, no review', compareReadings(kw, null).needsReview, false));
    r.push(expectTrue('D3: unclear words with no model -> review', compareReadings(keywordReading('kuch ho gaya'), null).needsReview, 'keyword rules unsure'));
    // Fast path + navigation
    const CAUSE = [{ key: '1', label: 'Rain/cut crop' }, { key: '2', label: 'Hail' }, { key: '7', label: 'Not sure' }];
    const WHEN = [{ key: '1', label: 'Today' }, { key: '2', label: 'Yesterday' }, { key: '3', label: '2 days ago' }];
    r.push(expectEqual('Fast path: "ek" acts on the first word', interimDigitSafe('ek', CAUSE)?.key, '1'));
    r.push(expectEqual('Fast path: "do" waits on the date menu', interimDigitSafe('do', WHEN), null));
    r.push(expectEqual('Date: "2 दिन पहले" is two days ago, not yesterday', parseSpoken('2 दिन पहले', WHEN).key, '3'));
    r.push(expectEqual('Back key: "galat" -> * when offered', parseSpoken('galat', [...WHEN, { key: '*', label: 'Pichhla jawab badlein' }]).key, '*'));
    r.push(expectEqual('Continue: "haan" -> # on a continue-only screen', parseSpoken('haan', [{ key: '#', label: 'Open case now' }]).key, '#'));
    r.push(expectEqual('Read-back uses the farmer\'s words: key 2 -> "Ole"', promptLabelFor('Kya hua? Katai ke baad baarish 1, Ole 2, Pata nahi 7.', '2'), 'Ole'));
    // Hindi voice script
    r.push(expectTrue('Voice script: Romanised Hindi becomes Devanagari', toSpeechScript('Kya hua? Ole 2, Pata nahi 7.').includes('क्या हुआ'), toSpeechScript('Kya hua? Ole 2, Pata nahi 7.')));
    r.push(expectEqual('Voice script: English narration is left alone', toSpeechScript('Dossier is waiting in the queue.'), 'Dossier is waiting in the queue.'));
    const prompts = ['HAQSETU se call. Hum kabhi OTP, PIN ya bank details nahi maangte. Record dekhein? Haan 1, Nahi 2.', 'Kab? Aaj 1, Kal 2, Do din pehle 3, Pehle ya pata nahi 4.', 'Case khul gaya hai. Bima company ko report abhi darj NAHI hui.', 'Aapki baat do tareeke se padhi gayi aur dono mel nahi khaye.'];
    r.push(expectEqual('Voice script: every word of the main Hindi prompts is in the lexicon', prompts.flatMap((x) => uncoveredWords(x)), []));
    r.push(expectEqual('Voice: stage directions in brackets are not spoken', cleanForSpeech('"Kripya dobara boliye." (asked again)'), 'Kripya dobara boliye.'));
    r.push(expectTrue('Voice: long text is split into chunks Chrome will not cut off', chunkForSpeech('a. '.repeat(120)).every((c) => c.length <= 180), 'chunks <= 180 chars'));
    r.push(expectTrue('Voice ranking: a neural hi-IN voice beats Google Hindi, which beats en-IN', scoreVoice({ name: 'Microsoft Swara Online (Natural)', lang: 'hi-IN' }, 'hi') > scoreVoice({ name: 'Google हिन्दी', lang: 'hi-IN' }, 'hi') && scoreVoice({ name: 'Google हिन्दी', lang: 'hi-IN' }, 'hi') > scoreVoice({ name: 'Microsoft Heera', lang: 'en-IN' }, 'hi'), 'ranking'));
    r.push(expectEqual('Voice ranking: an en-US voice is never used for Hindi', scoreVoice({ name: 'Samantha', lang: 'en-US' }, 'hi'), -1));
    // D1 speech kit
    r.push(expectEqual('D1: WER of an exact transcript is 0', wordErrorRate('ओले गिरे', 'ओले गिरे'), 0));
    r.push(expectEqual('D1: one dropped word out of 4 is WER 0.25', wordErrorRate('कटाई के बाद बारिश', 'कटाई बाद बारिश'), 0.25));
    const two = EVAL_SET.find((i) => i.id === 'hi-when-2days')!;
    r.push(expectEqual('D1: "दो दिन पहले" scores as the right key (3)', scoreSample(two, 'दो दिन पहले', 'quiet', { finalMs: 900, partialMs: null }, 'hi-IN').keyOk, true));
    r.push(expectEqual('D1: a partial "दो" is NOT a usable answer for "two days ago"', partialUsable(two, 'दो'), false));
    r.push(expectEqual('D1: empty results summarise to n=0 (no invented figures)', summarise([]).n, 0));
    return r;
}


/** Explainable outreach priority, storm-day simulation, citizen status readout, voice pack keys. */
export function runPriorityStatusTests(): TestResult[] {
    const r: TestResult[] = [];
    const cut = explainRisk({ cropStage: 'cut_drying', smartphone: false, priorNotReached: 1, acres: 2 }, 'ORANGE', 40);
    const sown = explainRisk({ cropStage: 'sown', smartphone: true, priorNotReached: 0, acres: 2 }, 'ORANGE', 0);
    r.push(expectTrue('Priority: a cut crop in heavy rain on a keypad phone ranks above a just-sown field', cut.score > sown.score, `${cut.score} vs ${sown.score}`));
    r.push(expectEqual('Priority: the score is exactly the sum of the shown factors (explainable)', cut.score, cut.factors.reduce((a, f) => a + f.points, 0)));
    r.push(expectTrue('Priority: every factor has a plain-language label', cut.factors.every((f) => f.label.length > 3), cut.factors.map((f) => f.label).join(' | ')));
    const pop = syntheticPopulation(4000, 1);
    r.push(expectEqual('Simulation: the synthetic population is deterministic (same seed, same farmers)', JSON.stringify(syntheticPopulation(50, 1)), JSON.stringify(syntheticPopulation(50, 1))));
    const risk = simulateQueue(pop, 'risk', 5, 1.5), rnd = simulateQueue(pop, 'random', 5, 1.5); // 5 lines: capacity is the constraint, as on a storm day
    r.push(expectTrue('Simulation: risk order reaches more cut-crop farmers within 6 h than random order', risk.reachedHighWithin6h > rnd.reachedHighWithin6h, `${(risk.reachedHighWithin6h * 100).toFixed(0)}% vs ${(rnd.reachedHighWithin6h * 100).toFixed(0)}%`));
    r.push(expectEqual('Simulation: ordering never drops anyone (same total calling time)', Math.abs(risk.hoursToCallEveryone - rnd.hoursToCallEveryone) < 0.5, true));
    const tl = (action: string) => ({ atIso: '', actor: 'x', action, note: '' });
    const c = { timeline: [tl('CASE_CREATED'), tl('CONSENT_B_GRANTED'), tl('DOSSIER_HANDED_TO_OFFICER'), tl('TICKET_RECORDED')], ticket: 'T-1', photoDue: true, status: 'PHOTO_DUE' as const };
    const ro = statusReadout(c);
    r.push(expectEqual('Status readout: last 3 steps, newest first', ro.lines.map((l) => l.hi), ['bima report darj hui', 'dossier officer ko bheja gaya', 'aapne jaankari share karne ki anumati di']));
    r.push(expectTrue('Status readout: names the missing photo as the next step', ro.nextStep.hi.includes('photo'), ro.nextStep.hi));
    const txt = readoutText(ro, 'HQ-1001', 'hi');
    r.push(expectTrue('Status readout: never speaks amounts, bank or account details', !/rs\b|₹|rupay|bank|account|\d{4,}/i.test(txt.replace('HQ-1001', '')), txt));
    r.push(expectTrue('Status readout: no ticket -> says the insurance report is NOT filed', statusReadout({ ...c, ticket: '' }).nextStep.hi.includes('NAHI'), 'not filed'));
    r.push(expectEqual('Voice pack: a clip key ignores quotes and punctuation, so the on-screen prompt finds its recording', clipKey('"Kab? Aaj 1, Kal 2."'), clipKey('Kab Aaj 1 Kal 2')));
    r.push(expectEqual('Voice pack: every catalog line has a unique key', new Set(PROMPT_CATALOG.map((i) => clipKey(i.text))).size, PROMPT_CATALOG.length));
    return r;
}


/** Hand-written spoken scripts: every fixed Hindi prompt has one, and no script ever speaks a different key than the screen shows. */
export function runSpokenScriptTests(): TestResult[] {
    const r: TestResult[] = [];
    const HI = ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पांच', 'छह', 'सात', 'आठ', 'नौ'];
    const ORHI = ['शून्य', 'एक', 'दुइ', 'तीन', 'चार', 'पांच', 'छह', 'सात', 'आठ', 'नौ'];
    const ORS = ['୦', '୧', '୨', '୩', '୪', '୫', '୬', '୭', '୮', '୯'];
    const keysOf = (t: string) => [...new Set((t.replace(/\b(14|72|14447|155261)\b/g, '').match(/(?<![\d-])\d(?!\d)/g) ?? []))];
    const missing: string[] = [];
    for (const e of SPOKEN) for (const scr of e.screen) {
        for (const k of keysOf(scr)) {
            const d = Number(k);
            const hiOk = e.hi.includes(HI[d]) || (d === 5 && e.hi.includes('पाँच')) || e.hi.includes(ORHI[d]); // the language menu says the Odia option in Odia
            if (!hiOk) missing.push(`hi "${scr.slice(0, 30)}…" key ${k}`);
            if (e.orHi && !e.orHi.includes(ORHI[d])) missing.push(`orHi "${scr.slice(0, 30)}…" key ${k}`);
            if (e.or && !e.or.includes(ORS[d])) missing.push(`or "${scr.slice(0, 30)}…" key ${k}`);
        }
    }
    r.push(expectEqual('Spoken scripts: every key the screen offers is spoken (Hindi, Odia, Odia-in-Devanagari)', missing, []));
    const uncovered = PROMPT_CATALOG.filter((i) => i.group !== 'readback').filter((i) => !spokenFor(i.text, 'hi', false)).map((i) => i.text.slice(0, 40));
    r.push(expectEqual('Spoken scripts: every fixed Hindi prompt has a hand-written script', uncovered, []));
    r.push(expectTrue('Spoken scripts: 14447 is said as "चौदह चार सौ सैंतालीस"', speakNumbersHi('14447 par call').startsWith('चौदह चार सौ सैंतालीस'), speakNumbersHi('14447 par call')));
    const fin = spokenFor('"Baat note hui, Case HQ-1001. Bima report abhi darj NAHI hui. Dossier officer ko bheja gaya, review baaki hai. Anumati wapas: 0, phir 1. Call kyun aayi: 8. Case ka haal: 9."', 'hi', false);
    r.push(expectTrue('Spoken scripts: the case number is spelled digit by digit', !!fin && fin.text.includes('एच क्यू एक शून्य शून्य एक') && fin.text.includes('नौ'), fin?.text ?? 'none'));
    r.push(expectEqual('Spoken scripts: Odia without an Odia voice uses the Odia-in-Devanagari line', spokenFor('Kebe? Aji 1, Gatakali 2, Dui dina aage 3, Aaru aage/Jana nahin 4.', 'or', false)?.voiceLang, 'hi'));
    r.push(expectEqual('Spoken scripts: Odia with an Odia voice uses Odia script', spokenFor('Kebe? Aji 1, Gatakali 2, Dui dina aage 3, Aaru aage/Jana nahin 4.', 'or', true)?.voiceLang, 'or'));
    return r;
}


/** Helpline features: inbound/resume, bookings, family copy, talk-to-a-person, voice commands. */
export async function runHelpdeskTests(): Promise<TestResult[]> {
    const r: TestResult[] = [];
    await saveSession({ step: 'event_when', language: 'Hindi', cause: 'Hail', when: null, harvest: null, plot: null, trigger: 'inbound_call' });
    const sess = (await loadSession()).session;
    r.push(expectEqual('Resume: a dropped call is saved with its answers', [sess?.step, sess?.cause], ['event_when', 'Hail']));
    r.push(expectEqual('Resume: the farmer hears where he stopped, in plain words', resumePoint(sess!).hi, 'nuksan ka kaaran batane tak'));
    r.push(expectEqual('Resume: an old session (over 2 h) is not offered', (await loadSession(Date.now() + 3 * 3600000)).session, null));
    await clearSession();
    r.push(expectEqual('Resume: cleared once the case opens', (await loadSession()).session, null));
    const b = await bookVisit({ maskedPhone: '****0000', kind: 'csc_visit', slot: 'tomorrow_morning' });
    const list = await listBookings();
    r.push(expectTrue('CSC booking: records verified from source systems; only Aadhaar to be seen in person', list.items.some((x) => x.id === b.id && !x.checklist.aadhaar && x.records.land === 'verified' && x.records.policy === 'verified' && x.records.bank === 'verified'), b.slotLabel));
    // Identity is matched on the FULL number (review defect R4): a look-alike number with the same last 4 digits is unknown.
    r.push(expectTrue('Identity: the demo farmer is registered, an unknown number is not', resolveCaller(RAMESH.phone)?.farmerId === RAMESH.farmerId && resolveCaller('9000009090') === null && resolveCaller('9999993210') === null, 'registered set'));
    for (const kind of ['CALL_SUMMARY', 'FAMILY_COPY', 'VISIT_BOOKED', 'HUMAN_CALLBACK'] as const) {
        const t = buildStatusSms({ kind, caseId: 'HQ-1001', detail: kind === 'FAMILY_COPY' ? 'Ramesh' : 'kal subah' });
        r.push(expectTrue(`SMS ${kind}: never carries amounts, bank or scheme status`, smsIsSafe(t.textHi) && smsIsSafe(t.textOr) && smsIsSafe(t.textEn) && !/₹|rupay|lakh|account/i.test(t.textHi), t.textHi));
    }
    const fam = buildStatusSms({ kind: 'FAMILY_COPY', caseId: 'HQ-1001', detail: 'Ramesh' });
    r.push(expectTrue('Family SMS says the insurance report is NOT filed yet and never promises money', fam.textHi.includes('NAHI') && !/muavza|paisa milega/i.test(fam.textHi), fam.textHi));
    const MENU = [{ key: '1', label: 'Report crop loss' }, { key: '2', label: 'My case status' }, { key: '9', label: 'Insaan se baat' }];
    r.push(expectEqual('Voice: "insaan se baat karni hai" -> 9 (talk to a person)', parseSpoken('insaan se baat karni hai', MENU).key, '9'));
    r.push(expectEqual('Voice: "dheere boliye" -> slower speech command', parseSpoken('dheere boliye', MENU).command, 'slower'));
    r.push(expectEqual('Voice: "bhasha badlo" -> switch language command', parseSpoken('bhasha badlo', MENU).command, 'language'));
    r.push(expectEqual('Voice: "do" on the main menu -> 2 (case status)', parseSpoken('do', MENU).key, '2'));
    return r;
}

/** P0-2 / P0-3 / P0-4 / P1-5: consent withdrawal stops all farmer contact; one withdrawal path; registry identity. */
export async function runPrivacyFixTests(): Promise<TestResult[]> {
    const r: TestResult[] = [];
    const now = Date.now();
    // P0-2: grant A, open a case, withdraw, run the Guardian at +72 h -> no farmer SMS, no contact rows, officer flags present.
    const fid = `T-WD-${now}`, phone = `****${String(now).slice(-4)}`;
    await recordConsent(fid, 'A', 'granted', 'hi', 'test');
    const sub = await submitEventReport({ farmerId: fid, farmerMaskedPhone: phone, policyRef: 'POL-SYN-T', surveyNumber: '1/1', plotId: 'Plot 1', enrolledSurveyNumbers: ['1/1'], peril: 'hail', statedEventIso: new Date(now - 3600000).toISOString(), dateCertainty: 'certain', datePrecision: 'day', language: 'hi' });
    const w = await withdrawAndErase(fid, phone, 'hi', 'call');
    const smsBefore = (await listFarmerSms(phone)).items.length;
    const contactsBefore = (await listContacts()).items.filter((c) => c.maskedPhone === phone).length;
    const g = await runGuardianForCase(sub.caseRecord, now + 72 * 3600000);
    const smsAfter = (await listFarmerSms(phone)).items.length;
    const contactsAfter = (await listContacts()).items.filter((c) => c.maskedPhone === phone).length;
    const acts = g.record.timeline.map((t) => t.action);
    r.push(expectTrue('P0-2 withdrawal: Guardian at +72 h sends no farmer SMS and logs no farmer contact', smsAfter === smsBefore && contactsAfter === contactsBefore, `sms ${smsBefore}->${smsAfter}, contacts ${contactsBefore}->${contactsAfter}`));
    r.push(expectTrue('P0-2 withdrawal: officer-side steps still fire (36 h flag, 60 h senior alert, 72 h status)', acts.includes('GUARDIAN_FLAG_36H') && acts.includes('GUARDIAN_SENIOR_60H') && acts.includes('GUARDIAN_WINDOW_PASSED') && g.record.guardian?.officerFlag === true, acts.join(',')));
    r.push(expectTrue('P0-2 withdrawal: exactly one GUARDIAN_FARMER_CONTACT_SUPPRESSED entry, and no 30 h SMS / 48 h call entries', acts.filter((a) => a === 'GUARDIAN_FARMER_CONTACT_SUPPRESSED').length === 1 && !acts.includes('GUARDIAN_SMS_30H') && !acts.includes('GUARDIAN_CALL_48H'), acts.join(',')));
    // officer action after withdrawal: no farmer SMS
    const oa = await officerAction(sub.caseRecord.caseId, 'CSC_VISIT', 'Officer T').catch(() => null);
    const smsAfterOfficer = (await listFarmerSms(phone)).items.length;
    r.push(expectTrue('P0-2 withdrawal: an officer action writes FARMER_SMS_SUPPRESSED_NO_CONSENT and sends no farmer SMS', smsAfterOfficer === smsAfter && !!oa && (oa as CaseRecord).timeline.some((t) => t.action === 'FARMER_SMS_SUPPRESSED_NO_CONSENT'), `sms ${smsAfter}->${smsAfterOfficer}`));
    // P0-3: audit text from the result; four scopes
    r.push(expectTrue('P0-3 withdrawal audit text lists scopes A,B,C,D and the counts', withdrawalAuditText(w).startsWith('Withdrawn scopes A,B,C,D') && /erased \d+ items \(sms \d+, notes \d+, contacts \d+, callbacks \d+\); kept \d+ legally required/.test(withdrawalAuditText(w)), withdrawalAuditText(w)));
    // P0-3: family SMS copy is erased with the farmer's data
    const fid2 = `T-FAM-${now}`, phone2 = `****${String(now + 1).slice(-4)}`, son = `****${String(now + 2).slice(-4)}`;
    await queueFarmerSms({ kind: 'FAMILY_COPY', caseId: 'HQ-T', detail: 'T', farmerMaskedPhone: son, farmerId: fid2, language: 'hi' });
    const famBefore = (await listFarmerSms(son)).items.length;
    await withdrawAndErase(fid2, phone2, 'hi', 'call');
    const famAfter = (await listFarmerSms(son)).items.length;
    r.push(expectTrue('P0-3 withdrawal erases the family-copy SMS sent to another phone (matched by farmerId)', famBefore === 1 && famAfter === 0, `${famBefore}->${famAfter}`));
    // P0-3: PM-KISAN withdrawal path erases too
    const fid3 = `T-PK-${now}`, phone3 = `****${String(now + 3).slice(-4)}`;
    await queueFarmerSms({ kind: 'COMMAND_REPLY', caseId: 'PK-T', farmerMaskedPhone: phone3, farmerId: fid3, language: 'hi', custom: { hi: 'x', or: 'x', en: 'x' } });
    const pk = await withdrawAndErase(fid3, phone3, 'hi', 'pmkisan_call');
    r.push(expectTrue('P0-3 PM-KISAN withdrawal uses the same path and erases his SMS', pk.erasure.smsErased >= 1 && (await listFarmerSms(phone3)).items.length === 0 && pk.scopesWithdrawn.join(',') === 'A,B,C,D', withdrawalAuditText(pk)));
    // P0-4: caller ID from the registry, no literals
    const rc = resolveCaller(RAMESH.phone);
    r.push(expectTrue('P0-4 resolveCaller: registered number -> its farmer, policy, plots and trust code; unknown number -> null', !!rc && rc.farmerId === RAMESH.farmerId && rc.policyRef === RAMESH.policyRef && rc.plots.length === 2 && rc.trustCode === RAMESH.trustCode && resolveCaller('****9090') === null));
    const consentLine = spokenFor(`HAQSETU se call. Pehchaan ke liye aapka HAQSETU code hai ${SUNITA.trustCode}. Hum kabhi OTP, PIN ya bank details nahi maangte. Shak ho to call kaatiye aur khud 1800-000-4247 par call kijiye; wahi case milega. Record dekhein? Haan 1, Nahi 2. Kabhi bhi 0 dabakar anumati wapas le sakte hain.`, 'hi', false);
    r.push(expectTrue('P0-4 trust code is templated per caller in the Hindi script (Sunita 62 -> "छह दो"), with the call-back-to-verify line', !!consentLine && consentLine.text.includes('कोड है: छह दो') && consentLine.text.includes('वही केस मिलेगा'), consentLine?.text.slice(0, 90)));
    // P1-5: per-farmer mock policy status
    const inactive = evaluateCoverage({ peril: 'hail', policyRef: SUNITA.policyRef, surveyNumber: SUNITA.plots[0].surveyNumber, enrolledSurveyNumbers: SUNITA.plots.map((x) => x.surveyNumber), sources: [{ tier: 1, sourceName: 'Tier1Mock', policyActive: policySignal(mockPolicyStatus(SUNITA.policyRef)), timestampIso: new Date().toISOString() }] });
    r.push(expectTrue('P1-5 Tier 1 mock adapter is per farmer: Sunita (inactive) -> POLICY_INACTIVE_NEEDS_REVIEW, pending review (never "not covered")', inactive.reasonCode === 'POLICY_INACTIVE_NEEDS_REVIEW' && inactive.verdict === 'pending_review', `${inactive.verdict} / ${inactive.reasonCode}`));
    r.push(expectTrue('P1-5 mock adapter: Ramesh active, no policy reference unknown', mockPolicyStatus(RAMESH.policyRef) === 'active' && mockPolicyStatus('') === 'unknown'));
    return r;
}

/** Phase 1: fail-closed consent (tests written before the UI wiring; domain fixes verified here). */
export async function runFailClosedTests(): Promise<TestResult[]> {
    const r: TestResult[] = [];
    const CT = 'haqsetu-consent-v1';
    const now = Date.now();
    const mkCase = async (fid: string, phone: string) => (await submitEventReport({ farmerId: fid, farmerMaskedPhone: phone, policyRef: 'POL-SYN-T', surveyNumber: '1/1', plotId: 'Plot 1', enrolledSurveyNumbers: ['1/1'], peril: 'hail', statedEventIso: new Date(now - 3600000).toISOString(), dateCertainty: 'certain', datePrecision: 'day', language: 'hi' })).caseRecord;
    try {
        // 1. write failure during withdrawal -> not verified, contact suppressed, zero farmer contact afterwards
        const f1 = `T-FC1-${now}`, p1 = `****${String(now).slice(-4)}`;
        await recordConsent(f1, 'A', 'granted', 'hi', 'test');
        const c1 = await mkCase(f1, p1);
        storageFaults.failWrites.add(CT);
        const w1 = await withdrawAndErase(f1, p1, 'hi', 'call');
        storageFaults.failWrites.delete(CT);
        r.push(expectTrue('Fail-closed: a withdrawal that cannot be saved is NOT reported as withdrawn', !w1.ok && w1.failures.some((f) => f.startsWith('ledger')) && withdrawalAuditText(w1).startsWith('WITHDRAWAL NOT VERIFIED'), withdrawalAuditText(w1)));
        r.push(expectTrue('Fail-closed: the farmer goes on the contact-suppressed list (no contact), even though the ledger still says granted', contactSuppressed.has(f1) && !(await farmerContactAllowed(f1)) && hasActiveConsent(await getConsents(f1), 'A')));
        const sms1 = (await listFarmerSms(p1)).items.length;
        const g1 = await runGuardianForCase(c1, now + 72 * 3600000);
        r.push(expectTrue('Fail-closed: after a failed withdrawal the Guardian sends no farmer SMS (officer steps still run)', (await listFarmerSms(p1)).items.length === sms1 && g1.record.timeline.some((t) => t.action === 'GUARDIAN_FLAG_36H')));
        // 2. consent read failure -> not allowed, one officer flag, no farmer contact
        const f2 = `T-FC2-${now}`, p2 = `****${String(now + 1).slice(-4)}`;
        await recordConsent(f2, 'A', 'granted', 'hi', 'test');
        const c2 = await mkCase(f2, p2);
        storageFaults.failReads.add(CT);
        const allowed2 = await farmerContactAllowed(f2);
        const read2 = await getConsents(f2);
        const g2 = await runGuardianForCase(c2, now + 40 * 3600000);
        const g2b = await runGuardianForCase(g2.record, now + 50 * 3600000);
        storageFaults.failReads.delete(CT);
        r.push(expectTrue('Fail-closed: an unreadable ledger is reported as failed, never as "no entry"', read2.failed && !allowed2 && !hasActiveConsent(read2, 'A')));
        r.push(expectTrue('Fail-closed: unreadable ledger -> Guardian sends no farmer SMS and writes CONSENT_UNREADABLE_OFFICER_FLAG once', (await listFarmerSms(p2)).items.length === 0 && g2b.record.timeline.filter((t) => t.action === 'CONSENT_UNREADABLE_OFFICER_FLAG').length === 1, g2b.record.timeline.map((t) => t.action).join(',')));
        // 3. grant write failure -> throws, nothing granted (so no lookup can pass the gate)
        const f3 = `T-FC3-${now}`;
        storageFaults.failWrites.add(CT);
        let threw = false;
        try { await recordConsent(f3, 'A', 'granted', 'hi', 'test'); } catch { threw = true; }
        storageFaults.failWrites.delete(CT);
        r.push(expectTrue('Fail-closed: a consent grant that cannot be saved throws, and the lookup gate stays closed', threw && !hasActiveConsent(await getConsents(f3), 'A')));
        // 4. withdrawal clears the saved call session
        const f4 = `T-FC4-${now}`, p4 = `****${String(now + 4).slice(-4)}`;
        await recordConsent(f4, 'A', 'granted', 'hi', 'test');
        await saveSession({ step: 'event_when', cause: 'hail', when: null, plot: null, language: 'Hindi' } as any);
        const before4 = (await loadSession()).session;
        await withdrawAndErase(f4, p4, 'hi', 'call');
        r.push(expectTrue('Withdrawal clears the saved call session (no resume offer afterwards)', !!before4 && (await loadSession()).session === null));
        // 5. erase with one forced delete failure -> failed === 1 and the audit says incomplete
        const f5 = `T-FC5-${now}`, p5 = `****${String(now + 5).slice(-4)}`;
        await recordConsent(f5, 'A', 'granted', 'hi', 'test');
        await queueFarmerSms({ kind: 'COMMAND_REPLY', caseId: 'HQ-T5', farmerMaskedPhone: p5, farmerId: f5, language: 'hi', custom: { hi: 'x', or: 'x', en: 'x' } });
        await queueFarmerSms({ kind: 'COMMAND_REPLY', caseId: 'HQ-T5', farmerMaskedPhone: p5, farmerId: f5, language: 'hi', custom: { hi: 'y', or: 'y', en: 'y' } });
        storageFaults.failDeletes = 1; storageFaults.failDeleteTable = 'haqsetu-farmer-sms-v1';
        const w5 = await withdrawAndErase(f5, p5, 'hi', 'call');
        storageFaults.failDeletes = 0; storageFaults.failDeleteTable = '';
        r.push(expectTrue('Erase with one failed delete: report.failed === 1 and the audit text says "erase incomplete (1 failed)"', w5.erasure.failed === 1 && withdrawalAuditText(w5).includes('erase incomplete (1 failed)') && w5.ok, withdrawalAuditText(w5)));
        // 6. a failed session read is reported, not silent
        storageFaults.failReads.add('haqsetu-call-session-v1');
        const ld = await loadSession();
        storageFaults.failReads.delete('haqsetu-call-session-v1');
        r.push(expectTrue('A session that cannot be read is reported (failed: true), the call starts fresh', ld.failed && ld.session === null));
    } finally {
        storageFaults.failWrites.clear(); storageFaults.failReads.clear(); storageFaults.failDeletes = 0; storageFaults.failDeleteTable = '';
    }
    return r;
}

/** Phase 3 (pest/disease path) and Phase 4.1 (unknown policy is unknown). */
export async function runPestAndPolicyTests(): Promise<TestResult[]> {
    const r: TestResult[] = [];
    const now = Date.now();
    const pest = evaluateCoverage({ peril: 'pest_disease', policyRef: RAMESH.policyRef, surveyNumber: '12/4', enrolledSurveyNumbers: ['12/4', '12/5'], sources: [{ tier: 1, sourceName: 'Tier1Mock', policyActive: true, timestampIso: new Date().toISOString() }] });
    r.push(expectTrue('Pest/disease -> pending_review, PEST_DISEASE_HUMAN_REVIEW (never "not covered"), rules v2.5', pest.verdict === 'pending_review' && pest.reasonCode === 'PEST_DISEASE_HUMAN_REVIEW' && pest.ruleVersion.startsWith('v2.5'), `${pest.verdict}/${pest.reasonCode}/${pest.ruleVersion}`));
    const fid = `T-PEST-${now}`, phone = `****${String(now).slice(-4)}`;
    await recordConsent(fid, 'A', 'granted', 'hi', 'test');
    const sub = await submitEventReport({ farmerId: fid, farmerMaskedPhone: phone, policyRef: RAMESH.policyRef, surveyNumber: '12/4', plotId: 'Plot 1', enrolledSurveyNumbers: ['12/4'], peril: 'pest_disease', statedEventIso: new Date(now - 3600000).toISOString(), dateCertainty: 'certain', datePrecision: 'day', language: 'hi' });
    const smsAtOpen = (await listFarmerSms(phone)).items.length; // the case-opened SMS is not part of the ladder
    const g = await runGuardianForCase(sub.caseRecord, now + 72 * 3600000);
    const acts = g.record.timeline.map((t) => t.action);
    r.push(expectTrue('Pest/disease: no 72 h ladder (no 30 h SMS, 48 h call, window passed) and one officer review flag', !acts.some((a) => /SMS_30H|CALL_48H|WINDOW_PASSED|FLAG_36H/.test(a)) && acts.filter((a) => a === 'GUARDIAN_PEST_REVIEW').length === 1 && (await listFarmerSms(phone)).items.length === smsAtOpen, acts.join(',')));
    r.push(expectTrue('Pest/disease shows as UNCERTAIN in the officer queue (review, no countdown)', effectiveStatus(g.record, now + 72 * 3600000) === 'UNCERTAIN'));
    r.push(expectTrue('Cause key 8 parses from "keet", "kida", "illi", "rog", "phudka"', ['keet', 'kida', 'illi', 'rog', 'phudka'].every((w) => parseSpoken(w, MENUS.CAUSE).key === '8'), ['keet', 'kida', 'illi', 'rog', 'phudka'].map((w) => `${w}->${parseSpoken(w, MENUS.CAUSE).key}`).join(' ')));
    // 4.1: a policy the registry does not know is 'unknown', never 'active'
    const unk = evaluateCoverage({ peril: 'hail', policyRef: 'POL-NOT-IN-REGISTRY', surveyNumber: '1/1', enrolledSurveyNumbers: ['1/1'], sources: [{ tier: 1, sourceName: 'Tier1Mock', policyActive: policySignal(mockPolicyStatus('POL-NOT-IN-REGISTRY')), timestampIso: new Date().toISOString() }] });
    r.push(expectTrue('Mock adapter: unknown policy -> "unknown" -> POLICY_STATUS_UNKNOWN, pending review', mockPolicyStatus('POL-NOT-IN-REGISTRY') === 'unknown' && unk.reasonCode === 'POLICY_STATUS_UNKNOWN' && unk.verdict === 'pending_review', `${unk.verdict}/${unk.reasonCode}`));
    return r;
}
