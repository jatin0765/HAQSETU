// Incoming-call ringtone, synthesised with WebAudio (no audio files, works offline).
// Classic telephone "trring-trring": two 0.4 s bursts of a 440/480 Hz pair warbled at 20 Hz, then 2 s of silence.
// Stops the moment the call is answered or declined. Phones that support it also vibrate.
let ctx: AudioContext | null = null;
let timer: number | undefined;
let master: GainNode | null = null;
let ringing = false;

function audio(): AudioContext | null {
    try {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return null;
        ctx = ctx ?? new AC();
        if (ctx.state === 'suspended') void ctx.resume();
        return ctx;
    } catch { return null; }
}

function burst(ac: AudioContext, out: GainNode, start: number, dur: number) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0, start);
    g.connect(out);
    // 20 Hz warble = the bell-like flutter of a landline ringer
    for (let t = 0; t < dur; t += 0.05) {
        g.gain.setValueAtTime(0.16, start + t);
        g.gain.setValueAtTime(0.04, start + t + 0.025);
    }
    g.gain.setValueAtTime(0, start + dur);
    for (const f of [440, 480]) {
        const o = ac.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        o.connect(g);
        o.start(start);
        o.stop(start + dur + 0.02);
    }
}

function cycle() {
    const ac = audio();
    if (!ac || !master || !ringing) return;
    const now = ac.currentTime + 0.02;
    burst(ac, master, now, 0.4);
    burst(ac, master, now + 0.6, 0.4);
    try { navigator.vibrate?.([400, 200, 400]); } catch { /* optional */ }
}

export function startRinging(): void {
    if (ringing) return;
    const ac = audio();
    ringing = true;
    if (!ac) return;
    master = ac.createGain();
    master.gain.value = 1;
    master.connect(ac.destination);
    cycle();
    timer = window.setInterval(cycle, 3000);
}

export function stopRinging(): void {
    ringing = false;
    if (timer) window.clearInterval(timer);
    timer = undefined;
    try {
        if (master && ctx) { master.gain.setTargetAtTime(0, ctx.currentTime, 0.015); const m = master; window.setTimeout(() => m.disconnect(), 120); }
    } catch { /* already stopped */ }
    master = null;
    try { navigator.vibrate?.(0); } catch { /* optional */ }
}

export function isRinging(): boolean { return ringing; }

// ---- ring-back tone (what the CALLER hears while the other side rings): 400+450 Hz, 0.4 on 0.2 off 0.4 on 2 off ----
let rbTimer: number | undefined;
let rbGain: GainNode | null = null;
function rbCycle() {
    const ac = audio(); if (!ac || !rbGain) return;
    const now = ac.currentTime + 0.02;
    for (const [st, du] of [[0, 0.4], [0.6, 0.4]] as const) {
        const g = ac.createGain(); g.gain.setValueAtTime(0, now + st); g.gain.linearRampToValueAtTime(0.07, now + st + 0.02); g.gain.setValueAtTime(0.07, now + st + du - 0.02); g.gain.linearRampToValueAtTime(0, now + st + du); g.connect(rbGain);
        for (const f of [400, 450]) { const o = ac.createOscillator(); o.frequency.value = f; o.connect(g); o.start(now + st); o.stop(now + st + du + 0.02); }
    }
}
export function startRingback(): void {
    const ac = audio(); if (!ac || rbTimer) return;
    rbGain = ac.createGain(); rbGain.connect(ac.destination);
    rbCycle(); rbTimer = window.setInterval(rbCycle, 3000);
}
export function stopRingback(): void {
    if (rbTimer) window.clearInterval(rbTimer); rbTimer = undefined;
    try { rbGain?.disconnect(); } catch { /* stopped */ } rbGain = null;
}
/** Short two-note "message received" chime. */
export function playSmsChime(): void {
    const ac = audio(); if (!ac) return;
    const now = ac.currentTime + 0.01;
    [[880, 0], [1320, 0.14]].forEach(([f, t]) => {
        const g = ac.createGain(); g.gain.setValueAtTime(0.0001, now + t); g.gain.exponentialRampToValueAtTime(0.14, now + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.25); g.connect(ac.destination);
        const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g); o.start(now + t); o.stop(now + t + 0.3);
    });
    try { navigator.vibrate?.([120, 80, 120]); } catch { /* optional */ }
}
