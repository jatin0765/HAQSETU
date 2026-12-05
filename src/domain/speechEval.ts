// D1 — speech measurement kit (pure part). Scores what a speech recogniser heard against what was said:
//   WER  = word error rate (substitutions + deletions + insertions) / words in the reference
//   key  = did HAQSETU's own parser turn the transcript into the RIGHT menu key (what actually matters)
//   ms   = speech detected -> final transcript, and -> first usable partial (the fast path)
// No numbers are shipped: results exist only after someone records real samples on the Speech test tab.
import { parseSpoken, interimDigitSafe, type KeyOption } from '../input/numberParser';

export type Lang = 'hi' | 'or';
export type Condition = 'quiet' | 'noisy' | 'speakerphone';

export interface EvalItem { id: string; lang: Lang; menu: keyof typeof MENUS; ref: string; roman: string; expect: string }
export interface EvalResult {
    id: string; lang: Lang; condition: Condition; ref: string; hyp: string; wer: number; keyOk: boolean; gotKey: string | null;
    finalMs: number | null; partialMs: number | null; recogniser: string; at: string;
    /** the recogniser's own confidence for the final transcript (null if it reported none) */
    confidence?: number | null;
}

export const MENUS: Record<string, KeyOption[]> = {
    LANG: [{ key: '1', label: 'Hindi' }, { key: '2', label: 'Odia' }],
    YESNO: [{ key: '1', label: 'Yes, consent' }, { key: '2', label: 'No (ends call)' }],
    CAUSE: [
        { key: '1', label: 'Rain/cut crop' }, { key: '2', label: 'Hail' }, { key: '3', label: 'Water-logging' }, { key: '4', label: 'Landslide / cloudburst' },
        { key: '5', label: 'Wild animal' }, { key: '6', label: 'Drought' }, { key: '7', label: 'Not sure' }, { key: '8', label: 'Pest / disease' },
    ],
    WHEN: [{ key: '1', label: 'Today' }, { key: '2', label: 'Yesterday' }, { key: '3', label: '2 days ago' }, { key: '4', label: 'Not sure' }],
    PLOT: [{ key: '1', label: 'Plot 1' }, { key: '2', label: 'Plot 2' }],
};

export const EVAL_SET: EvalItem[] = [
    { id: 'hi-lang', lang: 'hi', menu: 'LANG', ref: 'हिंदी', roman: 'Hindi', expect: '1' },
    { id: 'hi-yes', lang: 'hi', menu: 'YESNO', ref: 'हाँ', roman: 'Haan', expect: '1' },
    { id: 'hi-no', lang: 'hi', menu: 'YESNO', ref: 'नहीं', roman: 'Nahi', expect: '2' },
    { id: 'hi-cause-rain', lang: 'hi', menu: 'CAUSE', ref: 'कटाई के बाद बारिश', roman: 'Katai ke baad baarish', expect: '1' },
    { id: 'hi-cause-hail', lang: 'hi', menu: 'CAUSE', ref: 'ओले गिरे', roman: 'Ole gire', expect: '2' },
    { id: 'hi-cause-water', lang: 'hi', menu: 'CAUSE', ref: 'खेत में पानी भर गया', roman: 'Khet mein paani bhar gaya', expect: '3' },
    { id: 'hi-cause-animal', lang: 'hi', menu: 'CAUSE', ref: 'जानवर', roman: 'Jaanwar', expect: '5' },
    { id: 'hi-cause-drought', lang: 'hi', menu: 'CAUSE', ref: 'सूखा', roman: 'Sookha', expect: '6' },
    { id: 'hi-cause-notsure', lang: 'hi', menu: 'CAUSE', ref: 'पता नहीं', roman: 'Pata nahi', expect: '7' },
    { id: 'hi-digit-3', lang: 'hi', menu: 'CAUSE', ref: 'तीन', roman: 'Teen', expect: '3' },
    { id: 'hi-digit-4', lang: 'hi', menu: 'CAUSE', ref: 'चार', roman: 'Chaar', expect: '4' },
    { id: 'hi-digit-5', lang: 'hi', menu: 'CAUSE', ref: 'पाँच', roman: 'Paanch', expect: '5' },
    { id: 'hi-when-today', lang: 'hi', menu: 'WHEN', ref: 'आज', roman: 'Aaj', expect: '1' },
    { id: 'hi-when-yday', lang: 'hi', menu: 'WHEN', ref: 'कल', roman: 'Kal', expect: '2' },
    { id: 'hi-when-2days', lang: 'hi', menu: 'WHEN', ref: 'दो दिन पहले', roman: 'Do din pehle', expect: '3' },
    { id: 'hi-plot-2', lang: 'hi', menu: 'PLOT', ref: 'दो', roman: 'Do', expect: '2' },
    { id: 'hi-digit-1', lang: 'hi', menu: 'PLOT', ref: 'एक', roman: 'Ek', expect: '1' },
    // Odia: experimental. The recogniser actually used (or-IN, or hi-IN fallback) is recorded per sample.
    { id: 'or-yes', lang: 'or', menu: 'YESNO', ref: 'ହଁ', roman: 'Han', expect: '1' },
    { id: 'or-digit-1', lang: 'or', menu: 'PLOT', ref: 'ଏକ', roman: 'Eka', expect: '1' },
    { id: 'or-digit-2', lang: 'or', menu: 'PLOT', ref: 'ଦୁଇ', roman: 'Dui', expect: '2' },
    { id: 'or-cause-drought', lang: 'or', menu: 'CAUSE', ref: 'ସୁଖା', roman: 'Sukha', expect: '6' },
];

export function werTokens(s: string): string[] {
    return s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
}

/** Word error rate, 0..n (can exceed 1 with many insertions). Empty reference -> 0 if hyp empty, else 1. */
export function wordErrorRate(ref: string, hyp: string): number {
    const r = werTokens(ref), h = werTokens(hyp);
    if (!r.length) return h.length ? 1 : 0;
    let prev = Array.from({ length: h.length + 1 }, (_, j) => j);
    for (let i = 1; i <= r.length; i++) {
        const cur = [i];
        for (let j = 1; j <= h.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (r[i - 1] === h[j - 1] ? 0 : 1));
        prev = cur;
    }
    return prev[h.length] / r.length;
}

export function scoreSample(item: EvalItem, hyp: string, condition: Condition, timing: { finalMs: number | null; partialMs: number | null }, recogniser: string, confidence: number | null = null): EvalResult {
    const got = parseSpoken(hyp, MENUS[item.menu]).key;
    return {
        id: item.id, lang: item.lang, condition, ref: item.ref, hyp, wer: wordErrorRate(item.ref, hyp), keyOk: got === item.expect, gotKey: got,
        finalMs: timing.finalMs, partialMs: timing.partialMs, recogniser, at: new Date().toISOString(), confidence,
    };
}

/** Would the call's fast path have acted on this partial transcript, and on the right key? */
export function partialUsable(item: EvalItem, partial: string): boolean {
    const menu = MENUS[item.menu];
    const fast = interimDigitSafe(partial, menu);
    if (fast?.key) return fast.key === item.expect;
    return parseSpoken(partial, menu).key === item.expect;
}

export interface Summary { n: number; keyRate: number; meanWer: number; medianFinalMs: number | null; medianPartialMs: number | null }
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

export function summarise(rs: EvalResult[]): Summary {
    if (!rs.length) return { n: 0, keyRate: 0, meanWer: 0, medianFinalMs: null, medianPartialMs: null };
    return {
        n: rs.length,
        keyRate: rs.filter((r) => r.keyOk).length / rs.length,
        meanWer: rs.reduce((a, r) => a + r.wer, 0) / rs.length,
        medianFinalMs: median(rs.map((r) => r.finalMs).filter((x): x is number => x != null)),
        medianPartialMs: median(rs.map((r) => r.partialMs).filter((x): x is number => x != null)),
    };
}

export function toCsv(rs: EvalResult[]): string {
    const head = 'id,lang,condition,recogniser,reference,heard,wer,key_ok,got_key,final_ms,partial_ms,at,confidence';
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    return [head, ...rs.map((r) => [r.id, r.lang, r.condition, r.recogniser, r.ref, r.hyp, r.wer.toFixed(3), r.keyOk, r.gotKey ?? '', r.finalMs ?? '', r.partialMs ?? '', r.at, r.confidence ?? ''].map(q).join(','))].join('\n');
}
