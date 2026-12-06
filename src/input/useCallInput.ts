// One input layer for the farmer call simulator: mouse/touch, physical keyboard and voice all become the
// same "key press" on the same on-screen option buttons. The call screens stay the single source of truth:
// this hook reads which keys the current step offers from the DOM (buttons whose text starts with 0-9, * or #,
// or buttons marked data-hq-continue, which act as '#'), so no step needs its own keyboard or voice code.
//
// Latency (what the farmer feels):
//   * A spoken digit / number word is acted on from the PARTIAL transcript, before the recogniser has
//     decided the sentence is over ("interim fast path"). Other answers ("ole", "haan") act after a short
//     stability window instead of waiting for the final result.
//   * The next prompt starts as soon as the screen changes (40 ms debounce) and the voice engine is warmed
//     on the first gesture, so there is no cold-start pause.
// Safety (what keeps fast from becoming wrong):
//   * D2 read-back: every answer taken by VOICE is read back at the start of the next prompt
//     ("Theek hai, ole."), and the next screens offer * to change the previous answer.
//   * Consent / withdrawal answers heard by voice with low confidence are confirmed before acting.
//   * V1: a second press within 400 ms on the same screen is ignored, so a double tap never answers the
//     next question.
import { useCallback, useEffect, useRef, useState } from 'react';
import { SPEECH_CONFIDENCE } from '../config/ai';
import { addAnswer } from './answerLog';
import { useDemoState } from '../components/DemoState';
import { parseBest, parseSpoken, interimDigitSafe, promptLabelFor, type KeyOption } from './numberParser';
import { playDtmf } from './dtmf';
import { ttsSupported, warmUpSpeech, lastSpeechStartMs, hasOdiaVoice, setSlowSpeech, isSlowSpeech } from './tts';
import { speakParts, stopAllSpeech, lastSource } from './speech';
import { asrSupported, listenOnce, startMeter, type ListenHandle } from './asr';

export type InputSource = 'click' | 'keyboard' | 'voice';
export type CallStatus = 'idle' | 'speaking' | 'listening' | 'thinking';
export type VoicePath = 'interim' | 'stable' | 'final';
export interface LastInput { source: InputSource; key: string; label: string; confidence?: number; ts: number; actMs?: number; path?: VoicePath }

interface Opt extends KeyOption { el: HTMLButtonElement }
interface Snapshot { root: Element | null; opts: Opt[]; prompt: string; lang: 'hi' | 'or' }

const KEY_RX = /^([0-9*#])(?![0-9A-Za-z])[\s—–\-:.)]*([\s\S]*)$/;
export const DOUBLE_PRESS_MS = 400;
const SILENCE_MS = 8000;
const SILENCE_REPEATS = 2;
const STABLE_MS = 320;

export function keyOfButton(b: HTMLButtonElement): { key: string; label: string } | null {
    const text = (b.innerText || b.textContent || '').trim();
    if (b.hasAttribute('data-hq-continue')) return { key: '#', label: text.replace(/^[▸\s]+/, '').replace(/\s+/g, ' ') };
    const m = text.match(KEY_RX);
    return m ? { key: m[1], label: m[2].replace(/\s+/g, ' ').trim() } : null;
}

export function scanCall(): Snapshot {
    const root = document.querySelector('.hq-phone');
    if (!root || !root.getClientRects().length) return { root: null, opts: [], prompt: '', lang: 'hi' };
    const seen = new Set<string>();
    const opts: Opt[] = [];
    root.querySelectorAll('button').forEach((b) => {
        if (b.disabled || !b.getClientRects().length) return;
        const k = keyOfButton(b);
        if (k && !seen.has(k.key)) { seen.add(k.key); opts.push({ ...k, el: b }); }
    });
    const prompt = Array.from(root.querySelectorAll('[data-hq-speech]')).map((n) => n.textContent ?? '').join(' ').trim();
    return { root, opts, prompt, lang: root.getAttribute('data-lang') === 'Odia' ? 'or' : 'hi' };
}

const MSG = {
    retry: { hi: 'Maaf kijiye, samajh nahi aaya. Kripya dobara boliye, ya number dabaiye.', or: 'Khyama karantu, bujhi paruni. Dayakari puni kuhantu, kimba number dabantu.' },
    keypad: { hi: 'Kripya apne phone ka number dabaiye.', or: 'Dayakari phone re number dabantu.' },
    confirm: (label: string, lang: 'hi' | 'or') => (lang === 'or' ? `Apana ${label} kahile. Thik thile 1, badalibaku star dabantu.` : `Aapne ${label} kaha. Sahi hai to 1, badalna ho to star dabaiye.`),
    echo: (label: string, lang: 'hi' | 'or') => (lang === 'or' ? `Thik achhi, ${label}.` : `Theek hai, ${label}.`),
    next: { hi: 'Aage badhne ke liye haan boliye, ya hash dabaiye.', or: 'Aage badhibaku han kuhantu, kimba hash dabantu.' },
};
const YN: KeyOption[] = [{ key: 'Y', label: 'Yes' }, { key: 'N', label: 'No' }];
const RISKY = /consent|withdraw|share|saathi/i;

export function useCallInput() {
    const { logAudit } = useDemoState();
    const logRef = useRef(logAudit);
    logRef.current = logAudit;
    const [voiceMode, setVoiceMode] = useState(false);
    const [readAloud, setReadAloud] = useState(true); // the IVR voice is on by default; the rail button mutes it
    const [tones, setTones] = useState(true);
    const [status, setStatus] = useState<CallStatus>('idle');
    const [snap, setSnap] = useState<{ keys: string[]; prompt: string; lang: 'hi' | 'or' }>({ keys: [], prompt: '', lang: 'hi' });
    const [heard, setHeard] = useState('');
    const [notice, setNotice] = useState('');
    const [level, setLevel] = useState(0);
    const [history, setHistory] = useState<LastInput[]>([]);
    const [readBack, setReadBack] = useState('');
    const [odiaFallback, setOdiaFallback] = useState(false);
    const [ttsStartMs, setTtsStartMs] = useState<number | null>(null);
    const [voiceSource, setVoiceSource] = useState<'clip' | 'tts' | 'mixed' | null>(null);
    const [slow, setSlow] = useState(isSlowSpeech());
    const silence = useRef<{ timer?: number; count: number }>({ count: 0 });

    const ref = useRef({ voiceMode, readAloud, tones });
    ref.current = { voiceMode, readAloud, tones };
    const runId = useRef(0);
    const sig = useRef('');
    const fails = useRef(0);
    const mode = useRef<'menu' | 'confirm'>('menu');
    const pending = useRef<string | null>(null);
    const pendingMeta = useRef<{ conf: number | null; transcript: string } | null>(null);
    const ladderTimer = useRef<number | undefined>(undefined);
    const handle = useRef<ListenHandle | null>(null);
    const programmatic = useRef(false);
    const lastSnap = useRef<Snapshot>({ root: null, opts: [], prompt: '', lang: 'hi' });
    const lastAccepted = useRef<{ at: number; sig: string }>({ at: 0, sig: '' });
    const echo = useRef<string | null>(null);
    const speechT0 = useRef<number | null>(null);

    const log = useCallback((source: InputSource, key: string, conf?: number, extra = '') => {
        void logRef.current(`farmer (${source})`, 'KEY_INPUT', 'INPUT_MODALITY', `Key ${key} via ${source}${conf != null ? `, confidence ${conf.toFixed(2)}` : ''}${extra}. No audio and no transcript are stored.`);
    }, []);

    const record = useCallback((entry: Omit<LastInput, 'ts'>) => {
        setHistory((h) => [{ ...entry, ts: Date.now() + Math.random() }, ...h].slice(0, 6));
    }, []);

    const stopListening = useCallback(() => { handle.current?.abort(); handle.current = null; }, []);

    const flash = (el: HTMLElement) => {
        try {
            el.scrollIntoView({ block: 'nearest' });
            el.animate([{ transform: 'scale(1)' }, { transform: 'scale(0.92)', boxShadow: '0 0 0 4px rgba(217,131,36,0.55)' }, { transform: 'scale(1)' }], { duration: 200, easing: 'ease-out' });
        } catch { /* animation is cosmetic */ }
    };

    /** V1: true if this press must be ignored because the previous one, on this same screen, was < 400 ms ago. */
    const isDoublePress = () => Date.now() - lastAccepted.current.at < DOUBLE_PRESS_MS && lastAccepted.current.sig === sig.current;

    const press = useCallback((key: string, source: InputSource, conf?: number, path?: VoicePath, meta?: { transcript?: string; confirmed?: boolean; asrConf?: number | null }): boolean => {
        const s = scanCall();
        if (!s.root) return false;
        // Confidence routing: a medium-confidence voice answer waits for "1" (right) or "*" (change) — by key or voice.
        if (mode.current === 'confirm' && pending.current && source !== 'voice') {
            const k = pending.current; const pm = pendingMeta.current;
            if (key === '1') { mode.current = 'menu'; pending.current = null; pendingMeta.current = null; return press(k, 'voice', pm?.conf ?? undefined, 'final', { transcript: pm?.transcript, confirmed: true, asrConf: pm?.conf ?? null }); }
            if (key === '*') { mode.current = 'menu'; pending.current = null; pendingMeta.current = null; echo.current = null; void logRef.current('farmer (key)', 'VOICE_ANSWER_REJECTED', 'CONFIDENCE_ROUTING', 'Farmer pressed * at the confirm prompt: the question is asked again.'); beginStep(true); return true; }
            setNotice('Press 1 if that is right, or * to change it.');
            return false;
        }
        window.clearTimeout(ladderTimer.current);
        if (isDoublePress()) {
            void logRef.current(`farmer (${source})`, 'KEY_INPUT_IGNORED', 'DOUBLE_PRESS_GUARD', `Key ${key} via ${source} ignored: second press within ${DOUBLE_PRESS_MS} ms on the same screen (it would have answered the next question).`);
            return false;
        }
        const o = s.opts.find((x) => x.key === key);
        if (!o) {
            if (ref.current.tones) playDtmf(key, 'invalid');
            setNotice(`Key ${key} is not an option on this screen. Valid: ${s.opts.map((x) => x.key).join(', ') || 'none'}.`);
            void logRef.current(`farmer (${source})`, 'KEY_INPUT_INVALID', 'INPUT_MODALITY', `Key ${key} via ${source} is not offered at this step; nothing happened.`);
            return false;
        }
        stopAllSpeech(); stopListening();
        window.clearTimeout(silence.current.timer);
        lastAccepted.current = { at: Date.now(), sig: sig.current };
        if (ref.current.tones && source !== 'click') playDtmf(key);
        flash(o.el);
        const actMs = source === 'voice' && speechT0.current != null ? Math.round(performance.now() - speechT0.current) : undefined;
        // D2: read back what VOICE chose, in the farmer's own words, at the start of the next prompt.
        if (source === 'voice' && key !== '#' && key !== '*') {
            const spoken = promptLabelFor(s.prompt, key) ?? o.label;
            // Every voice answer is read back, yes/no included ("Theek hai, haan."), so a misheard answer can be changed with *.
            echo.current = spoken; setReadBack(`${key} · ${spoken}`);
        } else if (source !== 'voice') setReadBack('');
        const before = sig.current;
        programmatic.current = true;
        o.el.click();
        programmatic.current = false;
        setNotice('');
        record({ source, key, label: o.label, confidence: conf, actMs, path });
        if (key !== '#') {
            const q = (s.root.querySelector('.hq-sys')?.textContent ?? '').replace(/^SYSTEM — /, '').trim() || o.label;
            addAnswer({ question: q, source: source === 'voice' ? 'voice' : 'key', confidence: source === 'voice' ? meta?.asrConf ?? null : null, ...(source === 'voice' && meta?.transcript ? { transcript: meta.transcript } : {}), confirmed: source !== 'voice' || !!meta?.confirmed });
        }
        log(source, key, conf, actMs != null ? `, acted ${actMs} ms after speech began (${path})` : '');
        setHeard('');
        // If the step did not change (e.g. "0" only arms the withdraw confirm), keep the voice loop alive.
        setTimeout(() => { if (sig.current === before && ref.current.voiceMode) beginStep(false); }, 450);
        return true;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [log, record, stopListening]);

    const say = useCallback(async (text: string | string[], then?: () => void) => {
        const my = runId.current;
        if (ref.current.readAloud && ttsSupported()) {
            setStatus('speaking');
            const r = await speakParts(Array.isArray(text) ? text : [text], lastSnap.current.lang);
            setTtsStartMs(lastSpeechStartMs);
            setVoiceSource(lastSource);
            if (r === 'cancelled' || my !== runId.current) return;
        }
        then?.();
    }, []);

    const listen = useCallback(() => {
        if (!ref.current.voiceMode) return;
        const my = runId.current;
        stopListening();
        setStatus('listening'); setHeard('');
        speechT0.current = null;
        let resolved = false;
        let stableTimer: number | undefined;
        let stableKey: string | null = null;
        const lang = lastSnap.current.lang;
        const opts = () => lastSnap.current.opts.map((o) => ({ key: o.key, label: o.label }));
        const act = (alts: { text: string; confidence?: number }[], path: VoicePath) => {
            if (resolved || my !== runId.current) return;
            resolved = true;
            window.clearTimeout(stableTimer);
            handleHeard(alts, path);
        };
        handle.current = listenOnce(lang, {
            onSpeechStart: () => { if (my === runId.current) { speechT0.current = performance.now(); stopAllSpeech(); } },
            onFallback: () => { setOdiaFallback(true); setNotice('Odia speech recognition is not available in this browser — listening with the Hindi recogniser (Odia voice input not demonstrated).'); },
            onInterim: (t) => {
                if (my !== runId.current || resolved) return;
                setHeard(t);
                if (mode.current !== 'menu') return;
                // Fast path 1: a lone spoken digit / number word acts immediately.
                const fast = interimDigitSafe(t, opts());
                if (fast?.key) { act([{ text: t }], 'interim'); return; }
                // Fast path 2: any other single clear answer acts once it has been stable for STABLE_MS.
                const r = parseSpoken(t, opts());
                const k = r.key ?? r.command ?? null;
                window.clearTimeout(stableTimer);
                stableKey = k;
                if (k) stableTimer = window.setTimeout(() => { if (stableKey === k) act([{ text: t }], 'stable'); }, STABLE_MS);
            },
            onFinal: (alts) => act(alts, 'final'),
            onError: (code) => {
                if (my !== runId.current || code === 'aborted' || resolved) return;
                resolved = true;
                window.clearTimeout(stableTimer);
                if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'unsupported') {
                    setVoiceMode(false); setStatus('idle');
                    setNotice(code === 'unsupported' ? 'This browser has no speech recognition. Use Chrome or Edge, or the keyboard.' : 'Microphone blocked. Allow the mic in the address bar, or use the keyboard.');
                } else if (code === 'network') {
                    setVoiceMode(false); setStatus('idle'); setNotice('Speech service unreachable (needs internet). Use the keyboard or keypad.');
                } else fail();
            },
            onEnd: () => { if (my === runId.current && !resolved) { resolved = true; window.clearTimeout(stableTimer); fail(); } },
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stopListening]);

    const fail = useCallback(() => {
        fails.current += 1;
        const lang = lastSnap.current.lang;
        void logRef.current('system', 'VOICE_NOT_UNDERSTOOD', 'INPUT_RETRY', `Voice attempt ${fails.current} not matched to a valid key; nothing was guessed. No audio stored.`);
        if (fails.current < 2) {
            setNotice(`Not understood (${fails.current}/2). Asking again.`);
            void say(MSG.retry[lang], listen);
            return;
        }
        // Ladder: two low/failed attempts -> numbered keypad -> (no key pressed) human callback with a low-confidence flag.
        setVoiceMode(false); setStatus('idle');
        void say(MSG.keypad[lang]);
        setNotice('Voice not understood twice: please use the phone keys.');
        void logRef.current('system', 'VOICE_LADDER_KEYPAD', 'INPUT_RETRY', 'Two failed or low-confidence voice attempts: switched to the numbered keypad.');
        const sigAt = sig.current;
        window.clearTimeout(ladderTimer.current);
        ladderTimer.current = window.setTimeout(() => {
            if (sig.current !== sigAt) return;
            const dash = Array.from(document.querySelectorAll<HTMLButtonElement>('.hq-phone button')).find((b) => /^—/.test((b.innerText || '').trim()));
            if (dash) {
                void logRef.current('system', 'VOICE_LADDER_CALLBACK', 'INPUT_RETRY', 'No key pressed after voice failed twice: the existing "no key pressed" path booked a human callback with a low-confidence flag.');
                dash.click();
                setNotice('No key pressed after voice failed twice: a human callback was booked (low-confidence flag).');
            }
        }, SILENCE_MS);
    }, [listen, say]);

    function handleHeard(alts: { text: string; confidence?: number }[], path: VoicePath) {
        setStatus('thinking');
        setHeard(alts[0]?.text ?? '');
        const lang = lastSnap.current.lang;
        if (mode.current === 'confirm') {
            const r = parseBest(alts, YN);
            const t = (alts[0]?.text ?? '').trim().toLowerCase();
            const key = pending.current; const pm = pendingMeta.current;
            const yes = r.key === 'Y' || /^(1|ek|one|sahi|haan sahi)$/.test(t);
            const no = r.key === 'N' || /star|galat|badal|\*/.test(t);
            if (yes && key) { mode.current = 'menu'; pending.current = null; pendingMeta.current = null; press(key, 'voice', pm?.conf ?? r.confidence, path, { transcript: pm?.transcript, confirmed: true, asrConf: pm?.conf ?? null }); return; }
            if (no) { mode.current = 'menu'; pending.current = null; pendingMeta.current = null; echo.current = null; beginStep(true); return; }
            fail();
            return;
        }
        const options = lastSnap.current.opts.map((o) => ({ key: o.key, label: o.label }));
        const r = parseBest(alts, options);
        if (r.command === 'repeat') { beginStep(true); return; }
        if (r.command === 'slower') { setSlowSpeech(true); setSlow(true); void logRef.current('farmer (voice)', 'SPEAK_SLOWER', 'EASE_OF_USE', 'Farmer asked the IVR to speak slower; pace lowered for the rest of the call'); beginStep(true); return; }
        if (r.command === 'language') { const b = document.querySelector<HTMLButtonElement>('.hq-phone [data-hq-lang-switch]'); if (b) { b.click(); return; } beginStep(true); return; }
        if (!r.key) { fail(); return; }
        // Confidence routing (SPEECH_CONFIDENCE; provisional until measured). The recogniser's own confidence is
        // used when it reports one; the interim/stable fast paths act only on a single unambiguous answer.
        const asr = typeof alts[0]?.confidence === 'number' ? (alts[0].confidence as number) : null;
        const transcript = alts[0]?.text ?? '';
        if (asr != null && asr < SPEECH_CONFIDENCE.low) {
            void logRef.current('system', 'VOICE_LOW_CONFIDENCE', 'CONFIDENCE_ROUTING', `Voice answer below the low threshold (${asr.toFixed(2)} < ${SPEECH_CONFIDENCE.low}, ${SPEECH_CONFIDENCE.source}): asked again, nothing guessed.`);
            fail();
            return;
        }
        fails.current = 0;
        const opt = options.find((o) => o.key === r.key)!;
        const risky = r.via !== 'digit' && r.confidence < 0.8 && (RISKY.test(opt.label) || r.key === '0');
        if ((asr != null && asr < SPEECH_CONFIDENCE.high) || risky || r.sentence) {
            mode.current = 'confirm'; pending.current = r.key; pendingMeta.current = { conf: asr, transcript };
            setNotice(`Heard ${r.key} (${opt.label}): press 1 if right, * to change.`);
            void logRef.current('system', 'VOICE_CONFIRM_ASKED', 'CONFIDENCE_ROUTING', `Voice answer ${r.key} at confidence ${asr != null ? asr.toFixed(2) : 'n/a'} (between ${SPEECH_CONFIDENCE.low} and ${SPEECH_CONFIDENCE.high}, ${SPEECH_CONFIDENCE.source}): read back and confirm before moving on.`);
            void say(MSG.confirm(promptLabelFor(lastSnap.current.prompt, r.key) ?? opt.label, lang), listen);
            return;
        }
        press(r.key, 'voice', asr ?? r.confidence, path, { transcript, confirmed: false, asrConf: asr });
    }

    /** Called when a new step appears (or when the user asks to repeat). */
    const beginStep = useCallback((announce: boolean) => {
        runId.current += 1;
        stopAllSpeech(); stopListening();
        mode.current = 'menu'; pending.current = null; pendingMeta.current = null;
        if (announce) fails.current = 0;
        const s = lastSnap.current;
        const keys = s.opts.map((o) => o.key);
        const parts: string[] = [];
        if (echo.current) { parts.push(MSG.echo(echo.current, s.lang)); echo.current = null; }
        if (s.prompt) parts.push(s.prompt);
        if (ref.current.voiceMode && keys.length && keys.every((k) => k === '#' || k === '*')) parts.push(MSG.next[s.lang]);
        window.clearTimeout(silence.current.timer);
        if (announce) silence.current.count = 0;
        const armSilence = () => {
            if (ref.current.voiceMode || !ref.current.readAloud || !s.opts.length) return;
            const sigAt = sig.current;
            silence.current.timer = window.setTimeout(() => {
                if (sig.current !== sigAt || silence.current.count >= SILENCE_REPEATS) return;
                silence.current.count += 1;
                void logRef.current('system', 'NO_INPUT_REPROMPT', 'EASE_OF_USE', `No key pressed for ${SILENCE_MS / 1000} s: prompt repeated (${silence.current.count}/${SILENCE_REPEATS})`);
                beginStep(false);
            }, SILENCE_MS);
        };
        if (parts.length && ref.current.readAloud) void say(parts, () => { if (ref.current.voiceMode && s.opts.length) listen(); else { setStatus('idle'); armSilence(); } });
        else if (ref.current.voiceMode && s.opts.length) listen();
        else setStatus('idle');
    }, [listen, say, stopListening]);

    // Watch the call screen: when the prompt or the offered keys change, a new step has begun.
    useEffect(() => {
        let t: number | undefined;
        const check = () => {
            const s = scanCall();
            lastSnap.current = s;
            const next = `${s.prompt}||${s.opts.map((o) => o.key + o.label).join('|')}`;
            if (next === sig.current) return;
            sig.current = next;
            setSnap({ keys: s.opts.map((o) => o.key), prompt: s.prompt, lang: s.lang });
            setNotice((n) => (n.startsWith('Odia speech') ? n : ''));
            beginStep(true);
        };
        const mo = new MutationObserver(() => { window.clearTimeout(t); t = window.setTimeout(check, 40); });
        mo.observe(document.body, { subtree: true, childList: true, characterData: true });
        check();
        return () => { mo.disconnect(); window.clearTimeout(t); runId.current += 1; stopAllSpeech(); stopListening(); };
    }, [beginStep, stopListening]);

    // Physical keyboard (V6: only while focus is not in another control, and only with the call on screen).
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
            const el = e.target as HTMLElement | null;
            if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
            const s = scanCall();
            if (!s.root) return;
            // A screen that takes a number (e.g. the PM-KISAN reference digits) handles the digits itself.
            if (s.root.querySelector('[data-hq-digit-entry]') && /^[0-9*]$|^Backspace$/.test(e.key)) return;
            if (/^[0-9*#]$/.test(e.key)) { e.preventDefault(); void warmUpSpeech(); press(e.key, 'keyboard'); return; }
            if (e.key === 'm' || e.key === 'M') { e.preventDefault(); setVoiceMode((v) => !v); return; }
            if (e.key === 'Backspace') { e.preventDefault(); beginStep(true); return; }
            if (e.key === 'Escape') { stopAllSpeech(); return; }
            if (e.key === 'r' || e.key === 'R') {
                const rb = Array.from(s.root.querySelectorAll<HTMLButtonElement>('button')).find((b) => /^↺/.test((b.innerText || '').trim()));
                if (rb) { e.preventDefault(); rb.click(); }
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [press, beginStep]);

    // Mouse / touch on the real on-screen option buttons (capture phase, before React sees the click).
    useEffect(() => {
        const onClick = (e: MouseEvent) => {
            if (programmatic.current) return;
            const b = (e.target as Element | null)?.closest?.('.hq-phone button') as HTMLButtonElement | null;
            if (!b) return;
            const k = keyOfButton(b);
            if (!k) return;
            if (isDoublePress()) { e.stopPropagation(); e.preventDefault(); return; } // V1 for taps too
            lastAccepted.current = { at: Date.now(), sig: sig.current };
            void warmUpSpeech();
            stopAllSpeech(); stopListening();
            window.clearTimeout(silence.current.timer);
            setReadBack('');
            if (ref.current.tones) playDtmf(k.key);
            record({ source: 'click', key: k.key, label: k.label });
            log('click', k.key);
        };
        document.addEventListener('click', onClick, true);
        return () => document.removeEventListener('click', onClick, true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [log, record, stopListening]);

    // Voice mode on/off.
    useEffect(() => {
        if (!voiceMode) { stopListening(); setStatus('idle'); return; }
        if (!asrSupported()) { setVoiceMode(false); setNotice('This browser has no speech recognition. Use Chrome or Edge, or the keyboard.'); return; }
        void warmUpSpeech().then(() => beginStep(false));
        let stop: (() => void) | undefined;
        let dead = false;
        void startMeter(setLevel).then((s) => { if (dead) s(); else stop = s; });
        return () => { dead = true; stop?.(); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [voiceMode]);

    useEffect(() => {
        if (readAloud) void warmUpSpeech().then(() => { if (!ref.current.voiceMode) beginStep(true); });
        else stopAllSpeech();
        /* eslint-disable-next-line */
    }, [readAloud]);

    const toggleSlow = () => { const v = !isSlowSpeech(); setSlowSpeech(v); setSlow(v); };

    return {
        slow, toggleSlow,
        voiceMode, setVoiceMode, readAloud, setReadAloud, tones, setTones,
        status, snap, heard, notice, level, history, readBack, ttsStartMs, voiceSource,
        odiaVoiceApprox: snap.lang === 'or' && !hasOdiaVoice(), odiaFallback,
        pressKey: (k: string) => press(k, 'click'),
        repeat: () => beginStep(true),
        stopTalking: stopAllSpeech,
        asrOk: typeof window !== 'undefined' && asrSupported(), ttsOk: typeof window !== 'undefined' && ttsSupported(),
    };
}
