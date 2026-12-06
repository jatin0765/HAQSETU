// Pure spoken-input parser: turns what an ASR heard into one of the keys the current IVR step offers.
// No LLM, no guessing: ambiguous or unknown input returns key=null and the caller re-asks (deck slide 7).

export interface KeyOption { key: string; label: string }
export interface ParseResult {
    key: string | null;
    confidence: number; // 0..1, parser-side only (ASR confidence is multiplied in by the caller)
    via: 'digit' | 'word' | 'semantic' | 'label' | 'none';
    heard: string;
    command?: 'repeat' | 'slower' | 'language';
    /** A number was found inside a longer sentence: the call must confirm it before acting. */
    sentence?: boolean;
}

const NUM_WORDS: Record<string, string> = {
    // 0
    zero: '0', shunya: '0', shoonya: '0', sifar: '0', jiro: '0', 'शून्य': '0', 'ଶୂନ୍ୟ': '0',
    // 1
    one: '1', ek: '1', ik: '1', won: '1', 'एक': '1', 'ଏକ': '1', eka: '1',
    // 2
    two: '2', do: '2', too: '2', dho: '2', dui: '2', 'दो': '2', 'ଦୁଇ': '2',
    // 3
    three: '3', teen: '3', tin: '3', tini: '3', 'तीन': '3', 'ତିନି': '3',
    // 4
    four: '4', char: '4', chaar: '4', chari: '4', 'चार': '4', 'ଚାରି': '4',
    // 5
    five: '5', paanch: '5', panch: '5', pancha: '5', 'पांच': '5', 'पाँच': '5', 'ପାଞ୍ଚ': '5',
    // 6
    six: '6', chhe: '6', chhah: '6', chah: '6', chha: '6', 'छह': '6', 'छे': '6', 'ଛଅ': '6',
    // 7
    seven: '7', saat: '7', sat: '7', sata: '7', 'सात': '7', 'ସାତ': '7',
    // 8
    eight: '8', aath: '8', aat: '8', atha: '8', 'आठ': '8', 'ଆଠ': '8',
    // 9
    nine: '9', nau: '9', nou: '9', 'नौ': '9', 'ନଅ': '9',
};

const YES = new Set(['haan', 'han', 'haa', 'ha', 'ji', 'jee', 'yes', 'yeah', 'yep', 'theek', 'sahi', 'hau', 'हाँ', 'हां', 'हा', 'जी', 'ठीक', 'सही', 'ହଁ', 'ହଉ']);
const NO = new Set(['nahi', 'nahin', 'nai', 'na', 'no', 'nope', 'नहीं', 'नही', 'ना', 'ନାହିଁ', 'ନା']);
const NOT_SURE_PHRASES = ['pata nahi', 'pata nahin', 'pata na', 'nahi pata', 'nahin pata', 'nai pata', 'nahi maloom', 'nahi malum', 'maloom nahin', 'malum nahin', 'नहीं पता', 'मालूम नहीं', 'maloom nahi', 'malum nahi', 'not sure', 'dont know', 'do not know', 'jaanta nahi', 'पता नहीं', 'पता नही', 'ଜଣା ନାହିଁ', 'jana nahin', 'jani nahin'];
// '#' = continue (screens whose only action is "go on"), '*' = change the previous answer.
const NEXT_WORDS = ['aage', 'agla', 'next', 'continue', 'chalo', 'hash', 'aage badho', 'आगे', 'अगला', 'चलो', 'हैश', 'ଆଗକୁ'];
const BACK_WORDS = ['galat', 'peeche', 'piche', 'pichhla', 'badlo', 'badlein', 'back', 'wrong', 'star', 'गलत', 'ग़लत', 'पीछे', 'बदलो', 'बदलें', 'स्टार', 'ଭୁଲ'];
const SLOW_WORDS = ['dheere', 'dhire', 'dheeme', 'slow', 'slowly', 'धीरे', 'ଧୀରେ'];
const LANG_SWITCH = ['bhasha badlo', 'bhasha badlein', 'bhasha badaliye', 'change language', 'भाषा बदलो', 'भाषा बदलें', 'ଭାଷା ବଦଳାନ୍ତୁ'];
const HUMAN_WORDS = ['insaan', 'insan', 'vyakti', 'operator', 'agent', 'madad', 'इंसान', 'व्यक्ति', 'मदद', 'ମଣିଷ'];
const REPEAT_WORDS = ['dobara', 'dubara', 'repeat', 'again', 'phir se', 'fir se', 'phir', 'दोबारा', 'फिर से', 'ପୁଣି'];

// Spoken word -> English label word, so "ole" matches a button labelled "Hail".
const LABEL_SYNONYMS: Record<string, string[]> = {
    hindi: ['hindi', 'हिंदी', 'हिन्दी', 'ହିନ୍ଦୀ'],
    odia: ['odia', 'oriya', 'odiya', 'udia', 'ओड़िया', 'ओडिया', 'ଓଡ଼ିଆ'],
    hail: ['ole', 'ola', 'hail', 'ओले', 'ଶିଳା', 'shila'],
    rain: ['baarish', 'barish', 'barsa', 'rain', 'बारिश', 'ବର୍ଷା'],
    cut: ['katai', 'kati', 'kata', 'katne', 'कटाई', 'कटी'],
    water: ['paani', 'pani', 'water', 'पानी', 'ପାଣି', 'jal'],
    landslide: ['bhooskhalan', 'bhuskhalan', 'landslide', 'cloudburst', 'badal'],
    animal: ['jaanwar', 'janwar', 'janwaar', 'animal', 'hathi', 'jungli', 'जानवर', 'हाथी', 'जंगली', 'ଜନ୍ତୁ', 'ହାତୀ'],
    drought: ['sookha', 'sukha', 'drought', 'सूखा', 'ସୁଖା'],
    pest: ['keet', 'keeda', 'kida', 'kide', 'illi', 'phudka', 'pest', 'कीट', 'कीड़ा', 'कीड़े', 'इल्ली', 'ପୋକ'],
    disease: ['rog', 'bimari', 'disease', 'रोग', 'बीमारी', 'ରୋଗ'],
    lightning: ['bijli', 'lightning', 'aag', 'fire', 'बिजली'],
    today: ['aaj', 'aj', 'today', 'आज', 'ଆଜି'],
    yesterday: ['kal', 'kaal', 'yesterday', 'कल', 'ଗତକାଲି'],
    days: ['parso', 'parson', 'din', 'days'],
    earlier: ['pehle', 'pehla', 'earlier', 'purane'],
    standing: ['khadi', 'khadee', 'standing'],
};

const STOP = new Set(['the', 'a', 'an', 'of', 'in', 'on', 'to', 'for', 'and', 'or', 'not', 'sure', 'key', 'press', 'ends', 'call', 'within', 'last', 'ago', 'not', 'detail', 'status', 'only']);

// Words that carry no answer on their own ("haan ji", "bhai ek", "theek hai"). Anything else that is not a number,
// a yes/no word, a command or a word of the menu's labels counts as an unknown word.
const FILLER_WORDS = new Set(['ji', 'jee', 'bhai', 'bhaiya', 'bhaisahab', 'sir', 'madam', 'acha', 'achha', 'accha', 'theek', 'thik', 'hai', 'ha', 'haa', 'to', 'toh', 'bas', 'please', 'plz', 'ok', 'okay', 'umm', 'hmm', 'arre', 'are', 'number', 'option', 'dabao', 'dabaiye', 'press', 'key', 'wala', 'wali', 'bilkul', 'जी', 'भाई', 'है', 'ठीक', 'बस']);

const UNIT_WORDS = new Set(['minute', 'minat', 'minit', 'second', 'sekand', 'ghanta', 'ghante', 'baat', 'baar', 'sau', 'hazaar', 'hazar', 'lakh', 'rupaye', 'rupaiya', 'rupay', 'khet', 'acre', 'ekad', 'ekar', 'bigha', 'kilo', 'quintal', 'bori', 'log', 'beta', 'bete', 'saal', 'mahina', 'mahine', 'hafta', 'hafte', 'मिनट', 'घंटे', 'बात', 'बार', 'सौ', 'हज़ार', 'हजार', 'रुपये', 'खेत', 'एकड़', 'बीघा', 'साल']);

export function normalize(text: string): string {
    return text
        // Recognisers can return native digits: Devanagari (०-९) and Odia (୦-୯) map to ASCII 0-9.
        .replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966))
        .replace(/[\u0B66-\u0B6F]/g, (d) => String(d.charCodeAt(0) - 0x0B66))
        .toLowerCase()
        .replace(/["'“”‘’.,!?;:()\[\]{}|/\\*#-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function levenshtein(a: string, b: string): number {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
        const cur = [i];
        for (let j = 1; j <= n; j++) {
            cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        prev = cur;
    }
    return prev[n];
}

/** Fuzzy table lookup, tolerant of 1 ASR slip on words of 5+ letters. Short words must match exactly. */
function fuzzyHas(token: string, words: Iterable<string>): boolean {
    for (const w of words) {
        if (w === token) return true;
        if (token.length >= 5 && w.length >= 5 && levenshtein(token, w) <= 1) return true;
    }
    return false;
}

function optionLabelWords(label: string): string[] {
    return normalize(label).split(' ').filter((w) => w && !STOP.has(w));
}

function matchesLabelWord(token: string, labelWord: string): boolean {
    if (token === labelWord) return true;
    const syn = LABEL_SYNONYMS[labelWord] ?? Object.entries(LABEL_SYNONYMS).find(([k]) => labelWord.startsWith(k))?.[1];
    return !!syn && fuzzyHas(token, syn);
}

const YES_LABEL = /^(yes|confirm|ok|agree|haan)/i;
const NO_LABEL = /^(no\b|no,|no\s|keep|decline|refus|nahi)/i;
const NOT_SURE_LABEL = /not sure|don't know|pata nahi/i;

export function parseSpoken(raw: string, options: KeyOption[]): ParseResult {
    const heard = raw;
    const text = normalize(raw);
    const none: ParseResult = { key: null, confidence: 0, via: 'none', heard };
    if (!text || !options.length) return none;
    const valid = new Map(options.map((o) => [o.key, o]));
    const tokens = text.split(' ');

    if (REPEAT_WORDS.some((w) => text === w || text.includes(w + ' ') || text.endsWith(' ' + w))) {
        return { ...none, command: 'repeat', via: 'semantic', confidence: 0.9 };
    }

    // 0a) call-wide voice commands: speak slower, switch language
    if (SLOW_WORDS.some((w) => tokens.includes(w))) return { ...none, command: 'slower', via: 'semantic', confidence: 0.9 };
    if (LANG_SWITCH.some((w) => text.includes(w))) return { ...none, command: 'language', via: 'semantic', confidence: 0.9 };
    // 0b) "insaan se baat" -> 9 wherever 9 (talk to a person) is offered
    if (valid.has('9') && HUMAN_WORDS.some((w) => tokens.includes(w))) return { key: '9', confidence: 0.9, via: 'semantic', heard };
    // 0) navigation keys, only when the screen offers them
    if (valid.has('*') && tokens.some((t) => BACK_WORDS.includes(t))) return { key: '*', confidence: 0.9, via: 'semantic', heard };
    if (valid.has('#')) {
        if (NEXT_WORDS.some((w) => (w.includes(' ') ? text.includes(w) : tokens.includes(w)))) return { key: '#', confidence: 0.9, via: 'semantic', heard };
        const yesOnly = tokens.some((t) => YES.has(t)) && !tokens.some((t) => NO.has(t));
        if (yesOnly && !options.some((o) => YES_LABEL.test(o.label.trim()))) return { key: '#', confidence: 0.88, via: 'semantic', heard };
    }

    // 1) "not sure" phrases. On a menu without a "not sure" option, "pata nahi" is never read as "No":
    // the call asks again (and 9 always reaches a person).
    if (NOT_SURE_PHRASES.some((p) => text.includes(p))) {
        const ns = options.filter((o) => NOT_SURE_LABEL.test(o.label));
        if (ns.length === 1) return { key: ns[0].key, confidence: 0.85, via: 'semantic', heard };
        return none;
    }

    // Words that are not an answer: anything other than numbers, yes/no, fillers, commands and the menu's own label words.
    const labelWords = options.flatMap((o) => optionLabelWords(o.label));
    const isKnown = (t: string) => /^[0-9]$/.test(t) || NUM_WORDS[t] !== undefined || YES.has(t) || NO.has(t) || FILLER_WORDS.has(t)
        || HUMAN_WORDS.includes(t) || BACK_WORDS.includes(t) || labelWords.some((w) => matchesLabelWord(t, w));
    const unknownWords = tokens.filter((t) => !isKnown(t)).length;
    // On a Yes/No menu (consent, sharing) only a short, clear answer counts: "main ek kisan hoon" is not consent.
    const yesNoMenu = options.some((o) => YES_LABEL.test(o.label.trim())) && options.some((o) => NO_LABEL.test(o.label.trim()));
    if (yesNoMenu && unknownWords >= 2) return none;

    // "do din pehle" / "two days ago" is a date phrase, not the number 2.
    let tokens2 = tokens;
    if (/(^|\s)(do|dui|2|two|दो|ଦୁଇ)\s+(din|dina|days?|दिन|ଦିନ)(\s|$)/.test(text) || tokens.includes('parso') || tokens.includes('parson') || tokens.includes('परसों')) {
        tokens2 = tokens.filter((t, i) => !(['do', 'dui', '2', 'two', 'दो', 'ଦୁଇ'].includes(t) && ['din', 'dina', 'day', 'days', 'दिन', 'ଦିନ'].includes(tokens[i + 1] ?? '')) && t !== 'pehle' && t !== 'पहले');
        if (!tokens2.includes('parso')) tokens2 = [...tokens2, 'parso'];
    }
    // A number followed by a unit is part of a sentence, not an answer: "ek minute ruko" (wait a minute),
    // "mere do khet hain" (I have two fields), "teen sau rupaye". Drop such number tokens so the call re-asks.
    tokens2 = tokens2.filter((t, i) => !((/^[0-9]$/.test(t) || NUM_WORDS[t] !== undefined) && UNIT_WORDS.has(tokens2[i + 1] ?? '')));
    // 2) digits and number words. Collect every distinct valid key; "ek ek" (repeat) must not double-fire.
    const nums: string[] = [];
    for (const tk of tokens2) {
        const d = /^[0-9]$/.test(tk) ? tk : NUM_WORDS[tk] ?? (tk.length >= 5 ? Object.entries(NUM_WORDS).find(([w]) => w.length >= 5 && levenshtein(tk, w) <= 1)?.[1] : undefined);
        if (d !== undefined) nums.push(d);
    }
    const distinct = [...new Set(nums)];
    // Yes/no words mixed with a number must agree, or the call re-asks. Consent must never be recorded
    // from "nahi ek" (no + one) or "haan do" (yes + two) on a Yes/No menu.
    if (distinct.length >= 1) {
        const saidYes = tokens.some((t) => YES.has(t));
        const saidNo = tokens.some((t) => NO.has(t));
        if (saidYes && saidNo) return none;
        if (saidNo) {
            const noHits = options.filter((o) => NO_LABEL.test(o.label.trim()));
            if (!(distinct.length === 1 && noHits.length === 1 && noHits[0].key === distinct[0])) return none;
        } else if (saidYes) {
            const yesHits = options.filter((o) => YES_LABEL.test(o.label.trim()));
            if (yesHits.length >= 1 && !(distinct.length === 1 && yesHits.length === 1 && yesHits[0].key === distinct[0])) return none;
        }
    }
    if (distinct.length === 1 && valid.has(distinct[0])) {
        const viaDigit = tokens2.some((t) => /^[0-9]$/.test(t));
        // A number inside a longer sentence ("main ek kisan hoon") is only a guess: the call confirms it first.
        if (unknownWords >= 2) return { key: distinct[0], confidence: 0.7, via: viaDigit ? 'digit' : 'word', heard, sentence: true };
        return { key: distinct[0], confidence: viaDigit ? 0.98 : 0.92, via: viaDigit ? 'digit' : 'word', heard };
    }
    if (distinct.length > 1) {
        const inMenu = distinct.filter((d) => valid.has(d));
        if (inMenu.length !== 1) return none; // two different numbers: never guess
        // e.g. "do ... ek" where one number is outside the menu: still ambiguous, refuse.
        return none;
    }

    // 3) yes / no
    const sayYes = tokens.some((t) => YES.has(t));
    const sayNo = tokens.some((t) => NO.has(t));
    if (sayYes !== sayNo) {
        const rx = sayYes ? YES_LABEL : NO_LABEL;
        const hits = options.filter((o) => rx.test(o.label.trim()));
        if (hits.length === 1) return { key: hits[0].key, confidence: 0.88, via: 'semantic', heard };
        if (hits.length > 1) return none; // e.g. "Yes, share" and "Yes, full detail" both present
    }

    // 4) label words (Hindi/Odia/English), must single out exactly one option
    const scored = options.map((o) => {
        const lw = optionLabelWords(o.label);
        const score = lw.filter((w) => tokens2.some((t) => matchesLabelWord(t, w))).length;
        return { o, score };
    }).filter((s) => s.score > 0);
    if (scored.length) {
        scored.sort((a, b) => b.score - a.score);
        if (scored.length === 1 || scored[0].score > scored[1].score) {
            return { key: scored[0].o.key, confidence: 0.8, via: 'label', heard };
        }
    }
    return none;
}

/** Best parse over ASR alternatives. Confidence = parser score x ASR confidence (if given). */
export function parseBest(alts: { text: string; confidence?: number }[], options: KeyOption[]): ParseResult {
    let best: ParseResult = { key: null, confidence: 0, via: 'none', heard: alts[0]?.text ?? '' };
    for (const a of alts) {
        const r = parseSpoken(a.text, options);
        const c = r.confidence * (a.confidence && a.confidence > 0 ? Math.max(0.5, a.confidence) : 1);
        if (r.command && !best.key) return { ...r, confidence: c };
        if (r.key && c > best.confidence) best = { ...r, confidence: c };
    }
    return best;
}

/**
 * Low-latency path: may a PARTIAL (interim) transcript be acted on before the speaker has finished?
 * Only a single spoken digit / number word qualifies, and never a number that may be the start of a
 * longer phrase on this menu ("do ..." -> "do din pehle" on the date menu). Everything else waits for
 * the final result or a short stability window (see useCallInput).
 */
export function interimDigitSafe(raw: string, options: KeyOption[]): ParseResult | null {
    const r = parseSpoken(raw, options);
    if (!r.key || (r.via !== 'digit' && r.via !== 'word')) return null;
    const toks = normalize(raw).split(' ');
    const dateMenu = options.some((o) => /day|din/i.test(o.label));
    if (dateMenu && toks.some((t) => ['do', 'dui', 'two', '2', 'teen', 'tin', 'three', 'दो', 'तीन', 'ଦୁଇ', 'ତିନି'].includes(t))) return null;
    if (toks.length > 3) return null; // a long partial is still a sentence in progress
    return r;
}

/**
 * The prompt itself says what each key means in the farmer's language ("... Ole 2, Khet mein paani 3 ...").
 * Used for the voice read-back, so it repeats the farmer's words, not the English button label.
 */
export function promptLabelFor(prompt: string, key: string): string | null {
    const clean = prompt.replace(/["“”]/g, '');
    for (const part of clean.split(/[,?.;]/)) {
        const m = part.trim().match(new RegExp(`^(.*?\\S)\\s+${key.replace(/[*#]/g, '\\$&')}$`));
        if (m) {
            const label = m[1].replace(/^(kya hua|kab|kana hela|kebe)\s*/i, '').trim();
            if (label && label.length <= 40 && !/(^|\s)\d(\s|$)/.test(label)) return label;
        }
    }
    return null;
}
