// Speech output via the browser's speechSynthesis — tuned to sound like a professional Hindi IVR.
//  * One consistent hi-IN voice for the whole call, ranked best-first (neural/natural voices, then
//    Google / known good Indian voices, then any hi-IN voice). The person running the demo can pin one.
//  * Romanised Hindi is converted to Devanagari before speaking (see hindiScript.ts), so the voice reads
//    real Hindi instead of guessing at Latin spelling. The screen still shows the Romanised text.
//  * Low latency: voices are loaded once (voiceschanged), the engine is warmed with a silent utterance,
//    and short prompts are spoken as ONE utterance (no gap between sentences).
//  * Odia: if the browser has an or-IN voice it is used; otherwise the Hindi voice reads an approximate
//    Devanagari rendering and the HUD says so (DRAFT, needs a native-speaker check).
import { toSpeechScript } from './hindiScript';
import { spokenFor, speakNumbersHi } from './spokenScript';

export function ttsSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function cleanForSpeech(text: string): string {
    return text
        .replace(/\([^)]*\)/g, ' ') // stage directions such as "(asked again — 2nd time)" are not spoken
        .replace(/["“”]/g, '')
        .replace(/—/g, ', ')
        .replace(/\//g, ' ya ')
        .replace(/\bHQ-(\d+)/g, (_, d: string) => `H Q ${d.split('').join(' ')}`)
        .replace(/\bPK-(\d+)/g, (_, d: string) => `P K ${d.split('').join(' ')}`)
        .replace(/\s+/g, ' ')
        .trim();
}

// ---------- voices ----------
let voicesCache: SpeechSynthesisVoice[] = [];
let readyPromise: Promise<SpeechSynthesisVoice[]> | null = null;
const PREF_KEY = 'haqsetu-voice-pref';

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
    if (!ttsSupported()) return Promise.resolve([]);
    if (readyPromise) return readyPromise;
    readyPromise = new Promise((resolve) => {
        const now = window.speechSynthesis.getVoices();
        if (now.length) { voicesCache = now; resolve(now); return; }
        const done = () => { voicesCache = window.speechSynthesis.getVoices(); resolve(voicesCache); };
        window.speechSynthesis.addEventListener('voiceschanged', done, { once: true });
        window.setTimeout(done, 1500); // some browsers never fire voiceschanged
    });
    // Voices can arrive late (Edge online voices) — keep the cache fresh.
    window.speechSynthesis.addEventListener('voiceschanged', () => { voicesCache = window.speechSynthesis.getVoices(); });
    return readyPromise;
}

const norm = (l: string) => l.replace('_', '-').toLowerCase();

/** Higher = better. Exported for tests and for the HUD's voice picker. */
export function scoreVoice(v: { name: string; lang: string; localService?: boolean }, want: 'hi' | 'or'): number {
    const lang = norm(v.lang);
    let s = 0;
    if (want === 'or' && lang === 'or-in') s += 200;
    if (lang === 'hi-in') s += 100;
    else if (lang.startsWith('hi')) s += 90;
    else if (lang === 'en-in') s += 30;
    else return -1;
    const n = v.name.toLowerCase();
    if (/natural|neural|online/.test(n)) s += 40; // Edge neural voices (Swara, Madhur …)
    if (/google/.test(n)) s += 30;
    if (/swara|madhur|kalpana|hemant|lekha|aditi|kajal|neerja|prabhat|ravi|heera/.test(n)) s += 20;
    if (/female|swara|kalpana|lekha|kajal|neerja|aditi|heera/.test(n)) s += 3; // calm IVR default; any voice can be pinned
    if (v.localService) s += 4; // starts faster
    return s;
}

export interface VoiceChoice { name: string; lang: string; score: number; local: boolean }
export async function listVoiceChoices(): Promise<VoiceChoice[]> {
    const vs = await loadVoices();
    return vs
        .map((v) => ({ name: v.name, lang: v.lang, score: scoreVoice(v, 'hi'), local: v.localService }))
        .filter((v) => v.score > 0)
        .sort((a, b) => b.score - a.score);
}

export function getPreferredVoiceName(): string {
    try { return window.localStorage.getItem(PREF_KEY) ?? ''; } catch { return ''; }
}
export function setPreferredVoiceName(name: string) {
    try { if (name) window.localStorage.setItem(PREF_KEY, name); else window.localStorage.removeItem(PREF_KEY); } catch { /* preference only */ }
}

function pickVoice(lang: 'hi' | 'or'): SpeechSynthesisVoice | undefined {
    const vs = voicesCache.length ? voicesCache : window.speechSynthesis.getVoices();
    const pinned = getPreferredVoiceName();
    if (pinned && lang === 'hi') {
        const v = vs.find((x) => x.name === pinned);
        if (v) return v;
    }
    return [...vs].filter((v) => scoreVoice(v, lang) > 0).sort((a, b) => scoreVoice(b, lang) - scoreVoice(a, lang))[0];
}

/** True when the browser can speak Odia natively. When false, Odia lines are an approximate rendering. */
export function hasOdiaVoice(): boolean {
    return (voicesCache.length ? voicesCache : ttsSupported() ? window.speechSynthesis.getVoices() : []).some((v) => norm(v.lang) === 'or-in');
}

export function currentVoiceLabel(lang: 'hi' | 'or' = 'hi'): string {
    if (!ttsSupported()) return 'no speech output in this browser';
    const v = pickVoice(lang);
    return v ? `${v.name} (${v.lang})` : 'no Hindi voice installed — using the browser default';
}

// ---------- warm-up ----------
let warmed = false;
/** Call on the first user gesture: loads voices and wakes the engine so the first prompt starts at once. */
export async function warmUpSpeech(): Promise<void> {
    if (!ttsSupported() || warmed) return;
    warmed = true;
    await loadVoices();
    try {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        const v = pickVoice('hi');
        if (v) { u.voice = v; u.lang = v.lang; }
        window.speechSynthesis.speak(u);
    } catch { /* warm-up is an optimisation only */ }
}

// ---------- speaking ----------
let seq = 0;
const alive: SpeechSynthesisUtterance[] = []; // Chrome drops onend if the utterance is garbage-collected
let keepAlive: number | undefined;
export let lastSpeechStartMs: number | null = null; // speak() call -> first audio, for the HUD

export function stopSpeaking() {
    seq++;
    if (keepAlive) { window.clearInterval(keepAlive); keepAlive = undefined; }
    if (ttsSupported()) window.speechSynthesis.cancel();
}

/** Split into chunks of whole sentences, each short enough that Chrome never cuts it off. */
export function chunkForSpeech(text: string, max = 180): string[] {
    const sentences = text.split(/(?<=[.?!।])\s+/).filter(Boolean);
    const out: string[] = [];
    let cur = '';
    for (const s of sentences) {
        if (cur && (cur + ' ' + s).length > max) { out.push(cur); cur = s; } else cur = cur ? `${cur} ${s}` : s;
    }
    if (cur) out.push(cur);
    return out;
}

export interface SpeakOptions { rate?: number }
const SENTENCE_PAUSE_MS = 150;
let slowSpeech = false;
/** "Dheere boliye": a slower, clearer pace for the rest of the call. */
export function setSlowSpeech(v: boolean) { slowSpeech = v; }
export function isSlowSpeech(): boolean { return slowSpeech; }

/** Speaks text; resolves when finished or cancelled. */
export function speak(text: string, lang: 'hi' | 'or', opts: SpeakOptions = {}): Promise<'done' | 'cancelled'> {
    if (!ttsSupported()) return Promise.resolve('done');
    const mine = ++seq;
    const t0 = performance.now();
    window.speechSynthesis.cancel();
    if (keepAlive) window.clearInterval(keepAlive);
    const odiaVoice = hasOdiaVoice();
    const odiaApprox = lang === 'or' && !odiaVoice;
    // 1) a hand-written spoken script for this exact line (natural phrasing, numbers spelled, real Odia);
    // 2) otherwise the automatic Romanised -> Devanagari converter.
    const hand = spokenFor(text, lang, odiaVoice);
    const spoken = cleanForSpeech(text);
    const auto = lang === 'hi' ? toSpeechScript(spoken) : odiaApprox ? toSpeechScript(spoken, { approximate: true }) : spoken;
    const voiceLang: 'hi' | 'or' = hand ? hand.voiceLang : lang;
    const raw = hand ? hand.text : auto;
    const script = voiceLang === 'hi' ? speakNumbersHi(raw) : raw;
    // Sentence by sentence with a short breath between them: sounds like a person, not a run-on.
    const parts = script.split(/(?<=[.?!।])\s+/).filter(Boolean).flatMap((x) => chunkForSpeech(x));
    const voice = pickVoice(voiceLang);
    // Chrome pauses long Google-voice speech after ~15 s; a periodic resume keeps it going.
    keepAlive = window.setInterval(() => { if (window.speechSynthesis.speaking) window.speechSynthesis.resume(); }, 5000);
    return new Promise((resolve) => {
        let i = 0;
        let first = true;
        const finish = (r: 'done' | 'cancelled') => {
            if (mine === seq && keepAlive) { window.clearInterval(keepAlive); keepAlive = undefined; }
            alive.length = 0;
            resolve(r);
        };
        const next = () => {
            if (mine !== seq) return finish('cancelled');
            if (i >= parts.length) return finish('done');
            const u = new SpeechSynthesisUtterance(parts[i++]);
            if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = voiceLang === 'or' ? 'or-IN' : 'hi-IN';
            u.rate = opts.rate ?? (slowSpeech ? 0.78 : 0.94); // calm helpline pace; recognition speed is unaffected
            u.pitch = 1.0;
            u.volume = 1;
            u.onstart = () => { if (first && mine === seq) { first = false; lastSpeechStartMs = Math.round(performance.now() - t0); } };
            u.onend = () => { if (i < parts.length) window.setTimeout(next, SENTENCE_PAUSE_MS); else next(); };
            u.onerror = (e) => { if ((e as SpeechSynthesisErrorEvent).error === 'interrupted' || (e as SpeechSynthesisErrorEvent).error === 'canceled') finish('cancelled'); else next(); };
            alive.push(u);
            window.speechSynthesis.speak(u);
        };
        next();
    });
}

if (ttsSupported()) void loadVoices();
