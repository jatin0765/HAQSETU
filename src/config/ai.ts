// Where AI is in HAQSETU, in ONE place. The System tab and the docs use exactly this wording.
declare const __SPEECH_RESULTS__: string | null;

export interface AiComponent { name: string; what: string; decides: string; status: string }
export const AI_COMPONENTS: AiComponent[] = [
    { name: 'Speech recognition and voice', what: "The browser's built-in speech service (a vendor model), a stand-in for Bhashini in this prototype.", decides: 'Nothing: it turns speech into a key press; answers are routed by confidence (accept, confirm with 1/*, or ask again) and every voice answer is read back.', status: 'BUILT (vendor model; accuracy see below)' },
    { name: 'Free-text second reader (D3)', what: 'An optional language model that reads a typed description next to the keyword rules. Off by default; needs the local server and an API key.', decides: 'Nothing: if the two readers disagree or either is unsure, a person reviews.', status: 'BUILT, optional; tested only against a local fake endpoint, never a live model' },
    { name: 'Storm-day call priority', what: 'An explainable score that orders voice calls; every point is shown to the officer.', decides: 'Only the order of calls: SMS goes to everyone and deadline calls never pause.', status: 'BUILT; weights are hand-set, NOT learned' },
];
export const NOT_AI = 'Coverage, deadlines, escalation and PM-KISAN diagnosis are plain rules. No model decides anything.';

export interface SpeechBucket { range: string; n: number; rightKey: number }
export interface SpeechResults {
    n: number; meanWer: number; rightKey: number; recognisers: string[]; date: string; source: string;
    buckets?: SpeechBucket[];
    /** recommended thresholds: lowest confidence with right-key rate >= 95% (high) / >= 70% (low); null if not reached */
    thresholds?: { high: number | null; low: number | null };
}
/** Measured D1 speech results, only if tools/speech_eval/results.json existed at build time. */
export function speechResults(): SpeechResults | null {
    try {
        const raw = typeof __SPEECH_RESULTS__ === 'string' ? __SPEECH_RESULTS__ : null;
        return raw ? (JSON.parse(raw) as SpeechResults) : null;
    } catch {
        return null;
    }
}

export interface SpeechConfidence { high: number; low: number; provisional: boolean; source: string }
/**
 * Confidence routing for voice answers: >= high accept (read back), between low and high read back and ask
 * "Sahi hai to 1, badalna ho to *", below low re-ask. The defaults are PROVISIONAL (not measured); measured
 * thresholds replace them only when tools/speech_eval/results.json existed at build time.
 */
export const SPEECH_CONFIDENCE: SpeechConfidence = (() => {
    const sr = speechResults();
    const t = sr?.thresholds;
    if (sr && t && typeof t.high === 'number' && typeof t.low === 'number') return { high: t.high, low: t.low, provisional: false, source: `measured: n = ${sr.n}, ${sr.date}` };
    return { high: 0.85, low: 0.5, provisional: true, source: 'provisional, not yet measured' };
})();
