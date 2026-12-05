// Keyword-rule intent parser (deck slide 8: "Intent: keyword rules. No LLM in the call.").
// Hindi, Odia (romanised) and English words -> peril + day. Plain rules, no model, fully testable.
// It only EXTRACTS. The rules engine still decides coverage, and unclear input becomes `not_sure` -> a person.
import { Peril } from './types';

const PERIL_WORDS: { peril: Peril; words: string[] }[] = [
    { peril: 'rain_after_harvest', words: ['KATAI', 'KATA', 'BARISH', 'BARSA', 'BARASA', 'RAIN', 'CUT', 'HARVEST', 'BEMAUSAM', 'बारिश', 'बरसात', 'कटाई', 'कटी', 'बेमौसम', 'ବର୍ଷା', 'କଟା', 'BARSAAT', 'KATI', 'BARSARE'] },
    { peril: 'hail', words: ['OLE', 'OLA', 'SHILA', 'HAIL', 'HAILSTORM', 'ओले', 'ओला', 'ओलावृष्टि', 'OLAVRISHTI', 'KUAPATHARA', 'କୁଆପଥର'] },
    { peril: 'water_logging', words: ['PAANI', 'PANI', 'JALA', 'WATER', 'WATERLOG', 'WATERLOGGING', 'INUNDATION', 'FLOOD', 'BAADH', 'BANYA', 'पानी', 'बाढ़', 'जलभराव', 'ପାଣି', 'ବନ୍ୟା'] },
    { peril: 'landslide_cloudburst', words: ['BHOOSKHALAN', 'BHUSKHALAN', 'LANDSLIDE', 'CLOUDBURST', 'BADAL', 'MEGHA', 'KHISAK', 'DHASA', 'भूस्खलन', 'खिसक', 'ପାହାଡ଼', 'ମେଘଫଟା'] },
    { peril: 'wild_animal', words: ['JAANWAR', 'JANWAR', 'ANIMAL', 'HATHI', 'ELEPHANT', 'SUAR', 'BOAR', 'JANTU', 'जानवर', 'हाथी', 'सूअर', 'ହାତୀ', 'ଜନ୍ତୁ', 'HATI', 'HATHIYON', 'NEELGAI'] },
    { peril: 'natural_fire', words: ['AAG', 'AGNI', 'FIRE', 'BIJLI', 'BIJULI', 'LIGHTNING', 'आग', 'बिजली', 'ନିଆଁ', 'ଅଗ୍ନି', 'BAJRAPATA', 'NIA'] },
    { peril: 'drought', words: ['SOOKHA', 'SUKHA', 'DROUGHT', 'DRY', 'सूखा', 'अकाल', 'ମରୁଡି', 'MARUDI'] },
];
const DAY_WORDS: { daysAgo: number; words: string[] }[] = [
    { daysAgo: 0, words: ['AAJ', 'AJ', 'AJI', 'TODAY', 'आज', 'ଆଜି'] },
    { daysAgo: 1, words: ['KAL', 'GATAKALI', 'YESTERDAY', 'कल', 'ଗତକାଲି'] },
    { daysAgo: 2, words: ['PARSO', 'PARSON', 'DUI', 'DAY2', 'परसों', 'परसो'] },
];

// A negated sentence ("ole nahi gire") is never read as a loss: it goes to a person.
const NEGATIONS = ['NAHI', 'NAHIN', 'NA', 'NO', 'NOT', 'नहीं', 'नही', 'ନାହିଁ'];

export interface IntentResult {
    peril: Peril;
    daysAgo: number | null; // null = unknown -> uncertain date, officer flagged, never "window closed"
    matchedWords: string[];
    ambiguous: boolean;
}

export function parseIntentKeywords(text: string): IntentResult {
    const tokens = text.normalize('NFC').toUpperCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
    const hits: { peril: Peril; word: string }[] = [];
    for (const t of tokens) for (const e of PERIL_WORDS) if (e.words.some((w) => w.normalize('NFC') === t)) hits.push({ peril: e.peril, word: t });
    // "rain after cutting" needs BOTH a rain word and a cut word; "BARISH" alone could be anything -> keep order, resolve below
    const distinct = Array.from(new Set(hits.map((h) => h.peril)));
    let peril: Peril = 'not_sure';
    let ambiguous = false;
    if (distinct.length === 1) peril = distinct[0];
    else if (distinct.length > 1) {
        // Specific perils beat the generic rain word; if two specific perils compete, do not guess.
        const specific = distinct.filter((d) => d !== 'rain_after_harvest');
        if (specific.length === 1) peril = specific[0]; else { peril = 'not_sure'; ambiguous = true; }
    }
    // Drought is itself described by a negation ("barish nahi hui, sookha"), so a drought word wins.
    if (distinct.includes('drought')) { peril = 'drought'; ambiguous = false; }
    else if (tokens.some((t) => NEGATIONS.some((n) => n.normalize('NFC') === t))) { peril = 'not_sure'; ambiguous = true; }
    let daysAgo: number | null = null;
    if (/TWO DAYS AGO|दो दिन पहले/.test(tokens.join(' '))) daysAgo = 2;
    else for (const t of tokens) for (const d of DAY_WORDS) if (d.words.some((w) => w.normalize('NFC') === t)) { daysAgo = d.daysAgo; break; }
    return { peril, daysAgo, matchedWords: hits.map((h) => h.word), ambiguous };
}
