// Real DTMF dual tones through WebAudio so a physical key press sounds like a phone keypad.
const LOW = [697, 770, 852, 941];
const HIGH = [1209, 1336, 1477];
const LAYOUT = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
let ctx: AudioContext | null = null;

export function playDtmf(key: string, kind: 'ok' | 'invalid' = 'ok') {
    try {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        ctx = ctx ?? new AC();
        if (ctx.state === 'suspended') void ctx.resume();
        const now = ctx.currentTime;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.12, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + (kind === 'ok' ? 0.14 : 0.35));
        g.connect(ctx.destination);
        const freqs = kind === 'invalid' ? [480, 620] : (() => { const i = LAYOUT.indexOf(key); return i < 0 ? [697, 1209] : [LOW[Math.floor(i / 3)], HIGH[i % 3]]; })();
        for (const f of freqs) {
            const o = ctx.createOscillator();
            o.type = 'sine';
            o.frequency.value = f;
            o.connect(g);
            o.start(now);
            o.stop(now + 0.4);
        }
    } catch { /* sound is a nicety, never a dependency */ }
}
