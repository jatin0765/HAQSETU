// Romanised Hindi -> Devanagari, ONLY for what the speech engine reads aloud.
// Why: a hi-IN voice reading "Kya hua?" in Latin letters sounds like an English voice guessing;
// the same voice reading "क्या हुआ?" sounds like a native IVR. The screen keeps the Romanised text.
// English words (case, report, officer, SMS, OTP ...) stay in Latin: hi-IN voices read them the way
// Indian speakers say them. Pure functions, no network, unit-tested in rulesEngine.test.ts.

const LEX: Record<string, string> = {
    nahi: 'नहीं', nahin: 'नहीं', hai: 'है', hain: 'हैं', ke: 'के', ki: 'की', ka: 'का', ko: 'को', se: 'से', ya: 'या', aur: 'और',
    abhi: 'अभी', jaankari: 'जानकारी', mein: 'में', hui: 'हुई', hua: 'हुआ', ho: 'हो', haan: 'हाँ', phir: 'फिर', fir: 'फिर',
    wapas: 'वापस', par: 'पर', ja: 'जा', bhi: 'भी', anumati: 'अनुमति', pehle: 'पहले', payi: 'पाई', liye: 'लिए', kripya: 'कृपया',
    hum: 'हम', ek: 'एक', dobara: 'दोबारा', dekhega: 'देखेगा', dabaiye: 'दबाइए', dabayein: 'दबाएँ', boliye: 'बोलिए',
    adhikari: 'अधिकारी', theek: 'ठीक', rahe: 'रहे', raha: 'रहा', pata: 'पता', le: 'ले', li: 'ली', kya: 'क्या', kiya: 'किया',
    khet: 'खेत', katai: 'कटाई', karein: 'करें', kabhi: 'कभी', gaya: 'गया', gayi: 'गई', din: 'दिन', darj: 'दर्ज', bima: 'बीमा',
    baarish: 'बारिश', barish: 'बारिश', apne: 'अपने', yeh: 'यह', wahi: 'वही', to: 'तो', toh: 'तो', samajh: 'समझ', sakte: 'सकते',
    sab: 'सब', saathi: 'साथी', maangte: 'माँगते', khulega: 'खुलेगा', khola: 'खोला', kharab: 'ख़राब', kati: 'कटी', isliye: 'इसलिए',
    is: 'इस', ghante: 'घंटे', fasal: 'फ़सल', dekhein: 'देखें', chetavani: 'चेतावनी', band: 'बंद', baat: 'बात', baad: 'बाद',
    andar: 'अंदर', aayi: 'आई', aaya: 'आया', aapne: 'आपने', aapko: 'आपको', aapki: 'आपकी', aapke: 'आपके', aapka: 'आपका', aap: 'आप',
    vaada: 'वादा', uplabdh: 'उपलब्ध', thi: 'थी', sun: 'सुन', sookhe: 'सूखे', sookha: 'सूखा', keet: 'कीट', rog: 'रोग', seedhe: 'सीधे', sampark: 'संपर्क',
    sakti: 'सकती', sakta: 'सकता', sahi: 'सही', saath: 'साथ', poori: 'पूरी', poora: 'पूरा', pichhla: 'पिछला', phatna: 'फटना',
    pakki: 'पक्की', paani: 'पानी', ole: 'ओले', nuksan: 'नुकसान', mel: 'मेल', maaf: 'माफ़', kyun: 'क्यों', koi: 'कोई',
    kijiye: 'कीजिए', khul: 'खुल', khati: 'खाती', khadi: 'खड़ी', karte: 'करते', karni: 'करनी', karenge: 'करेंगे', kal: 'कल', kab: 'कब',
    jo: 'जो', jawab: 'जवाब', jawaab: 'जवाब', jaanwar: 'जानवर', istemal: 'इस्तेमाल', hogi: 'होगी', hoga: 'होगा', galat: 'ग़लत',
    do: 'दो', dikkat: 'दिक्कत', di: 'दी', dhanyavaad: 'धन्यवाद', dekh: 'देख', dein: 'दें', de: 'दे', dayre: 'दायरे', dabakar: 'दबाकर',
    chuna: 'चुना', byora: 'ब्योरा', bhooskhalan: 'भूस्खलन', badal: 'बादल', bhejne: 'भेजने', bheja: 'भेजा', bemausam: 'बेमौसम',
    bataya: 'बताया', bataiye: 'बताइए', bata: 'बता', badlein: 'बदलें', badhne: 'बढ़ने', baare: 'बारे', baaki: 'बाकी', alag: 'अलग',
    agar: 'अगर', aata: 'आता', aakhri: 'आख़िरी', aaj: 'आज', aage: 'आगे', pehchaan: 'पहचान', note: 'नोट', hash: 'हैश', star: 'स्टार',
    dabao: 'दबाओ', chuniye: 'चुनिए', samjha: 'समझा', mila: 'मिला', ruk: 'रुक', rahiye: 'रहिए', bolein: 'बोलें', kahiye: 'कहिए',
    pm: 'पीएम', kisan: 'किसान', tareeke: 'तरीके', padhi: 'पढ़ी', dono: 'दोनों', khaye: 'खाए', kaha: 'कहा', wale: 'वाले', cover: 'कवर',
    plot: 'प्लॉट', namaste: 'नमस्ते', bharne: 'भरने', ghoshit: 'घोषित', antim: 'अंतिम', niyam: 'नियम', pakke: 'पक्के', zaroor: 'ज़रूर',
    kadam: 'कदम', haal: 'हाल', khula: 'खुला', jodi: 'जोड़ी', purane: 'पुराने', jaanchi: 'जाँची', dekha: 'देखा',
    anurodh: 'अनुरोध', senior: 'सीनियर', dilane: 'दिलाने', tareekh: 'तारीख़', turant: 'तुरंत', poore: 'पूरे', reminder: 'रिमाइंडर', faisla: 'फ़ैसला',
    karti: 'करती', karegi: 'करेगी', milein: 'मिलें', visit: 'विज़िट', leni: 'लेनी', mil: 'मिल', sms: 'SMS', gire: 'गिरे', bhar: 'भर', bhee: 'भी', ji: 'जी', kahaan: 'कहाँ', number: 'नंबर', phone: 'फ़ोन', call: 'कॉल', case: 'केस', report: 'रिपोर्ट', hindi: 'हिंदी', odia: 'ओड़िया',
    confirm: 'कन्फ़र्म', source: 'सोर्स', active: 'एक्टिव', bank: 'बैंक', details: 'डिटेल्स', outreach: 'आउटरीच', dossier: 'डोज़ियर',
    share: 'शेयर', review: 'रिव्यू', payment: 'पेमेंट', helpline: 'हेल्पलाइन', scheme: 'स्कीम', reference: 'रेफ़रेंस', digit: 'डिजिट',
    individual: 'इंडिविजुअल', peril: 'आपदा', company: 'कंपनी', block: 'ब्लॉक', policy: 'पॉलिसी', record: 'रिकॉर्ड', officer: 'ऑफ़िसर', app: 'ऐप', jawaabdeh: 'जवाबदेह',
};

// Words that should stay Latin (acronyms, product names). hi-IN voices spell these correctly.
const KEEP = new Set(['otp', 'pin', 'sms', 'csc', 'haqsetu', 'hq', 'ok']);

// Generic fallback transliterator for words not in the lexicon (and for Odia when no or-IN voice exists).
// Approximate by design: the lexicon carries every word of the Hindi IVR script.
const CONS: [string, string][] = [
    ['chh', 'छ'], ['kh', 'ख'], ['gh', 'घ'], ['ch', 'च'], ['jh', 'झ'], ['th', 'थ'], ['dh', 'ध'], ['ph', 'फ'], ['bh', 'भ'], ['sh', 'श'],
    ['k', 'क'], ['g', 'ग'], ['j', 'ज'], ['t', 'त'], ['d', 'द'], ['n', 'न'], ['p', 'प'], ['f', 'फ़'], ['b', 'ब'], ['m', 'म'],
    ['y', 'य'], ['r', 'र'], ['l', 'ल'], ['v', 'व'], ['w', 'व'], ['s', 'स'], ['h', 'ह'], ['z', 'ज़'], ['q', 'क'], ['x', 'क्स'], ['c', 'क'],
];
const VOW: [string, string, string][] = [ // latin, independent, matra
    ['aa', 'आ', 'ा'], ['ai', 'ऐ', 'ै'], ['au', 'औ', 'ौ'], ['ee', 'ई', 'ी'], ['ii', 'ई', 'ी'], ['oo', 'ऊ', 'ू'], ['uu', 'ऊ', 'ू'],
    ['a', 'अ', ''], ['i', 'इ', 'ि'], ['u', 'उ', 'ु'], ['e', 'ए', 'े'], ['o', 'ओ', 'ो'],
];

export function transliterateWord(word: string): string {
    const w = word.toLowerCase();
    let out = '';
    let i = 0;
    let prevCons = false;
    while (i < w.length) {
        const v = VOW.find(([l]) => w.startsWith(l, i));
        if (v) {
            out += prevCons ? v[2] : v[1];
            i += v[0].length;
            prevCons = false;
            continue;
        }
        const c = CONS.find(([l]) => w.startsWith(l, i));
        if (c) {
            if (prevCons) out += '्';
            out += c[1];
            i += c[0].length;
            prevCons = true;
            continue;
        }
        out += w[i];
        i++;
        prevCons = false;
    }
    // A final bare consonant keeps its inherent vowel silent in Hindi speech; no virama needed.
    return out;
}

const WORD_RX = /[A-Za-z][A-Za-z'-]*/g;

/** Share of words in a sentence that are known Hindi lexicon words (0..1). */
export function hindiShare(sentence: string): number {
    const words = sentence.match(WORD_RX) ?? [];
    if (!words.length) return 0;
    const known = words.filter((w) => {
        const k = w.toLowerCase();
        return LEX[k] !== undefined && !['case', 'report', 'record', 'officer', 'company', 'block', 'policy', 'number', 'phone', 'call', 'app', 'note'].includes(k);
    }).length;
    return known / words.length;
}

/**
 * Convert a Romanised-Hindi sentence to Devanagari for the speech engine.
 * Sentences that are mostly English (system narration) are returned unchanged.
 * `approximate` = also transliterate unknown words (used for Odia when no Odia voice exists).
 */
export function toSpeechScript(sentence: string, opts: { approximate?: boolean } = {}): string {
    if (!opts.approximate && hindiShare(sentence) < 0.34) return sentence;
    return sentence.replace(WORD_RX, (w) => {
        const k = w.toLowerCase();
        if (KEEP.has(k) || /^[A-Z]{2,}$/.test(w)) return w; // OTP, PIN, CSC, NAHI-in-caps handled below
        if (LEX[k]) return LEX[k];
        if (k.includes('-')) return k.split('-').map((p) => LEX[p] ?? (opts.approximate ? transliterateWord(p) : p)).join(' ');
        return opts.approximate ? transliterateWord(k) : w;
    }).replace(/\bNAHI\b/g, 'नहीं').replace(/(बताया|कहा|सोचा) की/g, '$1 कि');
}

/** Exposed for tests: how many words of a Hindi line the lexicon does NOT cover. */
export function uncoveredWords(sentence: string): string[] {
    return (sentence.match(WORD_RX) ?? []).map((w) => w.toLowerCase()).filter((k) => !LEX[k] && !KEEP.has(k) && !k.split('-').every((p) => LEX[p]));
}
