// D3 — two-reader check on the farmer's own words.
// Reader 1: plain keyword rules (always runs, no model, deterministic).
// Reader 2: an optional language model behind the HAQSETU backend (server/server.mjs).
// Neither reader decides coverage. If they disagree, or either is unsure, the case is flagged for a person
// (rules engine reason INTAKE_READERS_DISAGREE). The farmer still confirms the reading before it is used.
import { Peril } from './types';
import { parseIntentKeywords } from './keywordIntent';
import type { ExtractionResult } from './aiExtraction';

export type DateRef = ExtractionResult['dateReference'];
export interface Reading {
    source: 'keyword' | 'model';
    peril: Peril;
    dateReference: DateRef;
    confidence: 'high' | 'medium' | 'low';
    detail: string;
}

export function daysAgoToRef(d: number | null): DateRef {
    return d === 0 ? 'today' : d === 1 ? 'yesterday' : d === 2 ? 'two_days_ago' : 'earlier_or_unclear';
}

export function keywordReading(text: string): Reading {
    const kw = parseIntentKeywords(text);
    const confidence: Reading['confidence'] = kw.peril === 'not_sure' || kw.ambiguous ? 'low' : kw.daysAgo === null ? 'medium' : 'high';
    return {
        source: 'keyword',
        peril: kw.peril,
        dateReference: daysAgoToRef(kw.daysAgo),
        confidence,
        detail: kw.matchedWords.length ? `matched: ${kw.matchedWords.join(', ')}${kw.ambiguous ? ' (ambiguous)' : ''}` : 'no known words',
    };
}

export function modelReading(r: ExtractionResult): Reading {
    return { source: 'model', peril: r.peril, dateReference: r.dateReference, confidence: r.confidence, detail: r.modelSummary };
}

export interface Comparison {
    /** null = only one reader ran (model backend not available) */
    agree: boolean | null;
    needsReview: boolean;
    reasons: string[];
}

export function compareReadings(kw: Reading, model: Reading | null): Comparison {
    const reasons: string[] = [];
    if (kw.confidence === 'low') reasons.push('keyword rules unsure');
    if (!model) {
        return { agree: null, needsReview: reasons.length > 0, reasons: reasons.length ? reasons : ['only one reader ran (AI backend not running)'] };
    }
    if (model.confidence === 'low') reasons.push('model unsure');
    if (model.peril !== kw.peril) reasons.push(`cause differs (${kw.peril.replace(/_/g, ' ')} vs ${model.peril.replace(/_/g, ' ')})`);
    if (model.dateReference !== kw.dateReference) reasons.push(`date differs (${kw.dateReference.replace(/_/g, ' ')} vs ${model.dateReference.replace(/_/g, ' ')})`);
    const agree = model.peril === kw.peril && model.dateReference === kw.dateReference;
    return { agree, needsReview: reasons.length > 0, reasons };
}
