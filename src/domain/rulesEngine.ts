// Deterministic PMFBY coverage rules engine — versioned, explainable, no LLM, no guessing.
// This is the "rules engine" the report insists on: AI (if any) extracts information,
// this engine decides coverage. It never approves or rejects a claim — only whether an
// individual intimation pathway applies, or the case needs human review.
//
// Purity note: evaluateCoverage is a pure function of its arguments — for the same
// input it always returns the same verdict AND reasonCode. It does NOT claim the
// wall-clock timestamp fields (sourceTimestampIso) are identical across calls — those
// intentionally record "when this call happened" and are excluded from the determinism
// test and from any equality check that matters to behavior. Pass `now` explicitly if a
// caller needs the timestamp itself to be deterministic (e.g. for a fixed-clock test).

import { CoverageCheckResult, CoverageVerdict, HarvestStatus, Peril } from './types';

export const RULE_VERSION = 'v2.5-2026-12-04';

export interface RuleTableEntry {
    peril: Peril;
    pathway: 'individual' | 'area_based' | 'unclear' | 'announced' | 'pest_review';
    notes: string;
}

// The versioned rule table — one row per peril, matching report section 4.3.
// Area-based perils (drought) go to human review; no 72 h promise is made for them.
// "not_sure" is NOT an area-based peril — it means the farmer couldn't identify what
// happened, which must route to human review (pending_review), never be silently
// reclassified as an area-based exclusion.
//
// Paddy inundation (water_logging): PIB (18 Nov 2025, PRID 2191224) ANNOUNCED its return as a localised
// calamity cover from Kharif 2026, but a Lok Sabha reply of 3 Feb 2026 still described localised paddy claims
// as excluded and said the SOPs had only just been submitted, and no Odisha 2026 notification was found.
// So the engine never says "covered" or "not covered" for it: the case opens, the 72 h report still goes in
// (a report is never wasted), and a person confirms against the final guidelines and the State notification.
// Wild animal stays individual; its note says it applies only where the State has notified it.
export const RULE_TABLE: RuleTableEntry[] = [
    { peril: 'rain_after_harvest', pathway: 'individual', notes: 'Post-harvest loss, 72h individual intimation required' },
    { peril: 'hail', pathway: 'individual', notes: 'Localised peril, individual intimation required' },
    { peril: 'water_logging', pathway: 'announced', notes: 'Paddy inundation — localised cover ANNOUNCED for Kharif 2026 (PIB, 18 Nov 2025); final guidelines and the Odisha notification not confirmed — report within 72 h anyway, a person confirms cover' },
    { peril: 'landslide_cloudburst', pathway: 'individual', notes: 'Localised peril, individual intimation required' },
    { peril: 'natural_fire', pathway: 'individual', notes: 'Natural fire due to lightning — localised peril, individual intimation required' },
    { peril: 'wild_animal', pathway: 'individual', notes: 'Add-on cover (fifth localised add-on) only where the State has notified the animal/district; geotagged photo via Crop Insurance App within 72h' },
    { peril: 'drought', pathway: 'area_based', notes: 'Area-based calamity, assessed at area level — human review, no 72 h promise' },
    { peril: 'pest_disease', pathway: 'pest_review', notes: 'Pest attack or crop disease: how it is assessed depends on the notified scheme — human review, no 72 h promise (v2.5)' },
    { peril: 'not_sure', pathway: 'unclear', notes: 'Peril unclear — routed to human review, never guessed and never treated as an area-based exclusion' },
];

interface SourceSignal {
    tier: 1 | 2 | 3;
    sourceName: string;
    policyActive: boolean | 'unknown';
    timestampIso: string;
}

interface RuleEngineInput {
    peril: Peril;
    policyRef: string;
    surveyNumber: string;
    enrolledSurveyNumbers: string[];
    sources: SourceSignal[]; // one or more tiers reporting on policy status
    forceConflict?: boolean; // demo switch: simulate tiers disagreeing
    forceSourceDown?: boolean; // demo switch: simulate the source being unreachable
    /** D3 two-reader check: the free-text readers disagreed or one was unsure -> a person reviews. */
    intakeNeedsReview?: boolean;
    harvestStatus?: HarvestStatus; // farmer's answer to Q3; only used for the post-harvest (rain_after_harvest) cover
    now?: string; // ISO timestamp to stamp results with; defaults to wall-clock if omitted.
                  // Pass this explicitly in tests that need the full result object (including
                  // sourceTimestampIso) to be byte-for-byte identical across calls.
}

/**
 * Pure function of its arguments: for the same input (including `now`, when supplied)
 * this always returns the same verdict, reasonCode, AND sourceTimestampIso — the whole
 * result object, not just the verdict. When `now` is omitted it defaults to the current
 * wall-clock time, which is why two calls without `now` will still differ in that one
 * field; that is a caller choice (not passing a fixed clock), not non-determinism in the
 * engine's own logic.
 */
export function evaluateCoverage(input: RuleEngineInput): CoverageCheckResult {
    const nowIso = input.now ?? new Date().toISOString();
    const ruleEntry = RULE_TABLE.find((r) => r.peril === input.peril);

    if (input.forceSourceDown) {
        return {
            verdict: 'pending_review',
            ruleVersion: RULE_VERSION,
            reasonCode: 'SOURCE_UNREACHABLE',
            sourceTier: 3,
            sourceTimestampIso: nowIso,
            conflictDetail: 'Policy/coverage source unreachable — never says "not covered"; routes to officer with Tier 3 fallback.',
        };
    }

    if (!ruleEntry) {
        return {
            verdict: 'pending_review',
            ruleVersion: RULE_VERSION,
            reasonCode: 'UNKNOWN_PERIL',
            sourceTier: 3,
            sourceTimestampIso: nowIso,
        };
    }

    // Survey number / plot match check
    const plotMatches = input.enrolledSurveyNumbers.includes(input.surveyNumber);
    if (!plotMatches) {
        return {
            verdict: 'pending_review',
            ruleVersion: RULE_VERSION,
            reasonCode: 'PLOT_NOT_ENROLLED',
            sourceTier: 3,
            sourceTimestampIso: nowIso,
            conflictDetail: `Survey number ${input.surveyNumber} not found among enrolled plots — human review before filing.`,
        };
    }

    if (ruleEntry.pathway === 'pest_review') {
        // v2.5: pest attack / crop disease goes to a person, like drought: no 72 h promise, never "not covered".
        return { verdict: 'pending_review', ruleVersion: RULE_VERSION, reasonCode: 'PEST_DISEASE_HUMAN_REVIEW', sourceTier: 3, sourceTimestampIso: nowIso, conflictDetail: ruleEntry.notes };
    }

    if (ruleEntry.pathway === 'area_based') {
        return {
            verdict: 'pending_review',
            ruleVersion: RULE_VERSION,
            reasonCode: 'AREA_BASED_HUMAN_REVIEW',
            sourceTier: 3,
            sourceTimestampIso: nowIso,
            conflictDetail: ruleEntry.notes,
        };
    }

    if (ruleEntry.pathway === 'unclear') {
        // Bug fix: an unidentified peril ("not sure") must go to human review — it is
        // NOT an area-based exclusion. Those are two different situations: drought is a
        // real, known, area-level peril; "not sure" means we don't know what happened at
        // all, which the report requires to route to pending_review, never be guessed or
        // silently reclassified.
        return {
            verdict: 'pending_review',
            ruleVersion: RULE_VERSION,
            reasonCode: 'PERIL_UNCLEAR_HUMAN_REVIEW',
            sourceTier: 3,
            sourceTimestampIso: nowIso,
            conflictDetail: ruleEntry.notes,
        };
    }

    if (ruleEntry.pathway === 'announced') {
        return {
            verdict: 'pending_review',
            ruleVersion: RULE_VERSION,
            reasonCode: 'COVER_ANNOUNCED_CONFIRM_NOTIFICATION',
            sourceTier: 3,
            sourceTimestampIso: nowIso,
            conflictDetail: ruleEntry.notes,
        };
    }

    // D3: the farmer's free-text description was read two ways (keyword rules + optional model) and
    // the readings did not agree, or one was unsure. The farmer confirmed a reading, but the text itself
    // was unclear, so a person checks before anything is treated as settled. Never a rejection.
    if (input.intakeNeedsReview) {
        return {
            verdict: 'pending_review',
            ruleVersion: RULE_VERSION,
            reasonCode: 'INTAKE_READERS_DISAGREE',
            sourceTier: 3,
            sourceTimestampIso: nowIso,
            conflictDetail: 'Free-text intake: the keyword rules and the language model did not agree (or one was unsure) — routed to a person; the case still opens.',
        };
    }

    // Post-harvest cover (rain after harvest) only applies to a CUT crop lying in the field,
    // up to 14 days after harvest. If the farmer says the crop is still standing, or cut more
    // than 14 days ago, or doesn't know, a person must look -- never a silent yes or no.
    if (input.peril === 'rain_after_harvest' && input.harvestStatus && input.harvestStatus !== 'cut_within_14d') {
        const code = input.harvestStatus === 'standing' ? 'HARVEST_STATE_MISMATCH' : input.harvestStatus === 'cut_over_14d' ? 'POST_HARVEST_WINDOW_EXCEEDED' : 'HARVEST_DATE_UNKNOWN';
        return {
            verdict: 'pending_review',
            ruleVersion: RULE_VERSION,
            reasonCode: code,
            sourceTier: 3,
            sourceTimestampIso: nowIso,
            conflictDetail: 'Post-harvest cover needs a cut crop within 14 days of harvest; the harvest answer does not confirm that — human review, never a silent rejection.',
        };
    }

    // Conflicting-source detection: if multiple tiers disagree on policy status, never override silently.
    const activeSignals = input.sources.filter((s) => s.policyActive === true);
    const inactiveSignals = input.sources.filter((s) => s.policyActive === false);
    const disagreement = input.forceConflict || (activeSignals.length > 0 && inactiveSignals.length > 0);

    if (disagreement) {
        const tiersInvolved = input.sources.map((s) => `Tier ${s.tier} (${s.sourceName})`).join(' vs ');
        return {
            verdict: 'conflicting',
            ruleVersion: RULE_VERSION,
            reasonCode: 'SOURCE_TIERS_DISAGREE',
            sourceTier: Math.min(...input.sources.map((s) => s.tier)) as 1 | 2 | 3,
            sourceTimestampIso: nowIso,
            conflictDetail: `${tiersInvolved} disagree on policy status — no override, routed to human review.`,
        };
    }

    const bestSource = input.sources.sort((a, b) => a.tier - b.tier)[0];
    if (!bestSource || bestSource.policyActive === 'unknown') {
        return {
            verdict: 'pending_review',
            ruleVersion: RULE_VERSION,
            reasonCode: 'POLICY_STATUS_UNKNOWN',
            sourceTier: bestSource?.tier ?? 3,
            sourceTimestampIso: nowIso,
        };
    }

    if (bestSource.policyActive === false) {
        return {
            verdict: 'pending_review',
            ruleVersion: RULE_VERSION,
            reasonCode: 'POLICY_INACTIVE_NEEDS_REVIEW',
            sourceTier: bestSource.tier,
            sourceTimestampIso: nowIso,
            conflictDetail: 'Source reports policy inactive — never says "not covered" outright; a person confirms.',
        };
    }

    return {
        verdict: 'covered_individual',
        ruleVersion: RULE_VERSION,
        reasonCode: 'POLICY_ACTIVE_PERIL_COVERED',
        sourceTier: bestSource.tier,
        sourceTimestampIso: nowIso,
    };
}

export function isIrreversibleVerdict(verdict: CoverageVerdict): boolean {
    // Coverage pre-check itself is never irreversible — only dossier approval/case closure are.
    return false;
}
