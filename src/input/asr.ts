// Thin typed wrapper over the Web Speech API. Audio goes to the browser vendor's service (not stored by HAQSETU).
interface SRAlt { transcript: string; confidence: number }
interface SRResult { isFinal: boolean; length: number; [i: number]: SRAlt }
interface SREvent { resultIndex: number; results: { length: number; [i: number]: SRResult } }
interface SRInstance {
    lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
    onresult: ((e: SREvent) => void) | null; onspeechstart?: (() => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
    start(): void; stop(): void; abort(): void;
}
type SRCtor = new () => SRInstance;

export function asrSupported(): boolean {
    const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
    return !!(w.SpeechRecognition ?? w.webkitSpeechRecognition);
}

export interface Alt { text: string; confidence?: number }
export interface ListenHandle { abort: () => void }

export interface ListenCallbacks {
    onInterim: (t: string) => void;
    onFinal: (alts: Alt[]) => void;
    onError: (code: string) => void;
    onEnd: () => void;
    /** Odia was asked for but the browser lacks it: recognition continues with hi-IN (V4: never silent). */
    onFallback?: (from: string, to: string) => void;
    /** First sound / first partial word — the HUD measures response time from here. */
    onSpeechStart?: () => void;
}

/**
 * One utterance. Odia (or-IN) falls back to hi-IN when the browser lacks it.
 * V3 fix: only the CURRENT recogniser may report. Events from a replaced (fallback) or aborted
 * recogniser are ignored, so a fallback can never double-start listening or count a false failure.
 */
export function listenOnce(lang: 'hi' | 'or', cb: ListenCallbacks): ListenHandle {
    const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) { cb.onError('unsupported'); cb.onEnd(); return { abort: () => undefined }; }
    let aborted = false;
    let active: SRInstance | null = null;
    let ended = false;
    let spoke = false;
    const end = () => { if (!ended) { ended = true; cb.onEnd(); } };
    const run = (code: string, allowFallback: boolean) => {
        const rec = new Ctor();
        active = rec;
        const current = () => !aborted && active === rec;
        rec.lang = code;
        rec.continuous = false;
        rec.interimResults = true;
        rec.maxAlternatives = 5;
        rec.onspeechstart = () => { if (current() && !spoke) { spoke = true; cb.onSpeechStart?.(); } };
        rec.onresult = (e) => {
            if (!current()) return;
            const r = e.results[e.resultIndex];
            if (!r) return;
            if (!spoke) { spoke = true; cb.onSpeechStart?.(); }
            if (!r.isFinal) { cb.onInterim(r[0].transcript); return; }
            const alts: Alt[] = [];
            for (let i = 0; i < r.length; i++) alts.push({ text: r[i].transcript, confidence: r[i].confidence });
            cb.onFinal(alts);
        };
        rec.onerror = (e) => {
            if (!current()) return;
            if (allowFallback && code === 'or-IN' && (e.error === 'language-not-supported' || e.error === 'service-not-allowed' || e.error === 'bad-grammar')) {
                cb.onFallback?.('or-IN', 'hi-IN');
                run('hi-IN', false); // replaces `active`; the old recogniser's late onend is now ignored
                return;
            }
            cb.onError(e.error);
        };
        rec.onend = () => { if (current()) end(); };
        try { rec.start(); } catch { if (current()) { cb.onError('start-failed'); end(); } }
    };
    const handle: ListenHandle = {
        abort: () => { aborted = true; try { active?.abort(); } catch { /* already stopped */ } },
    };
    run(lang === 'or' ? 'or-IN' : 'hi-IN', true);
    return handle;
}

/** Mic level meter (0..1) for the HUD. Fails silently if the mic is unavailable. */
export async function startMeter(onLevel: (v: number) => void): Promise<() => void> {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        const ac = new AC();
        const an = ac.createAnalyser();
        an.fftSize = 256;
        ac.createMediaStreamSource(stream).connect(an);
        const buf = new Uint8Array(an.frequencyBinCount);
        let raf = 0, last = 0;
        const tick = (t: number) => {
            raf = requestAnimationFrame(tick);
            if (t - last < 66) return;
            last = t;
            an.getByteFrequencyData(buf);
            let s = 0;
            for (let i = 0; i < buf.length; i++) s += buf[i];
            onLevel(Math.min(1, s / buf.length / 90));
        };
        raf = requestAnimationFrame(tick);
        return () => { cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); void ac.close(); onLevel(0); };
    } catch {
        return () => undefined;
    }
}
