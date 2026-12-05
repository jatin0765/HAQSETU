// Risk-ordered outreach — an EXPLAINABLE priority score plus a storm-day queue simulation.
// Why it exists: on a storm day 30 lines cannot call 20,000 farmers quickly (17-33 h, deck slide 9). The order
// decides who hears first. The score only changes the ORDER of voice calls:
//   * every opted-in farmer still gets the SMS (about 40 min for 20,000),
//   * deadline calls for open cases are never paused,
//   * no farmer is ever dropped, and nothing here touches coverage or the 72 h clock.
// Weights are a stated design choice, shown with every score, to be calibrated on pilot data (not learned yet).
import type { OfficialAlert, RegistryFarmer } from './alerts';

export const WEIGHTS = {
    severity: { YELLOW: 10, ORANGE: 20, RED: 30 },
    cropStage: { cut_drying: 30, standing: 10, sown: 0 },
    keypadOnly: 8,
    perEarlierUnanswered: 5,
    heavyRain24h: 12, // block rainfall >= 20 mm in the last day
    acresCap: 5,
} as const;

export interface Factor { label: string; points: number }
export interface Explained { score: number; factors: Factor[] }

export function explainRisk(f: Pick<RegistryFarmer, 'cropStage' | 'smartphone' | 'priorNotReached' | 'acres'>, sev: OfficialAlert['severity'], rain24hMm = 0): Explained {
    const factors: Factor[] = [
        { label: `${sev.toLowerCase()} alert`, points: WEIGHTS.severity[sev] },
        { label: f.cropStage === 'cut_drying' ? 'cut crop drying in field' : f.cropStage === 'standing' ? 'standing crop' : 'just sown', points: WEIGHTS.cropStage[f.cropStage] },
    ];
    if (!f.smartphone) factors.push({ label: 'keypad phone (no app route)', points: WEIGHTS.keypadOnly });
    if (f.priorNotReached) factors.push({ label: `${f.priorNotReached} earlier call(s) unanswered`, points: f.priorNotReached * WEIGHTS.perEarlierUnanswered });
    if (rain24hMm >= 20) factors.push({ label: `${Math.round(rain24hMm)} mm rain in 24 h`, points: WEIGHTS.heavyRain24h });
    factors.push({ label: `${f.acres} acre(s)`, points: Math.min(f.acres, WEIGHTS.acresCap) });
    return { score: factors.reduce((a, x) => a + x.points, 0), factors: factors.filter((x) => x.points > 0) };
}

// ---------- storm-day simulation (synthetic population, seeded, deterministic) ----------
function rng(seed: number) {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export interface SimFarmer { id: number; cropStage: RegistryFarmer['cropStage']; smartphone: boolean; priorNotReached: number; acres: number; rain24hMm: number }
export function syntheticPopulation(n: number, seed = 42): SimFarmer[] {
    const r = rng(seed);
    const blocksRain = [8, 26, 41]; // three blocks, mm in the last 24 h (synthetic)
    return Array.from({ length: n }, (_, id) => {
        const u = r();
        return {
            id,
            cropStage: u < 0.35 ? 'cut_drying' : u < 0.8 ? 'standing' : 'sown',
            smartphone: r() < 0.3,
            priorNotReached: r() < 0.75 ? 0 : r() < 0.7 ? 1 : 2,
            acres: 1 + Math.floor(r() * 5),
            rain24hMm: blocksRain[Math.floor(r() * 3)],
        };
    });
}

export interface SimResult {
    order: 'risk' | 'random';
    highExposure: number;
    reachedHighWithin6h: number; // share 0..1 of cut-crop farmers reached within 6 h
    medianHoursHigh: number | null;
    hoursToCallEveryone: number;
}

/** Calls go out on `lines` lines, `minPerCall` each. Unanswered calls are retried at the end of the queue once. */
export function simulateQueue(pop: SimFarmer[], order: 'risk' | 'random', lines: number, minPerCall: number, sev: OfficialAlert['severity'] = 'ORANGE', seed = 7): SimResult {
    const r = rng(seed);
    let queue = [...pop];
    if (order === 'risk') {
        const score = new Map(pop.map((f) => [f.id, explainRisk(f, sev, f.rain24hMm).score]));
        queue.sort((a, b) => score.get(b.id)! - score.get(a.id)! || a.id - b.id);
    } else {
        for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
    }
    const reachedAt = new Map<number, number>(); // minutes
    const retry: SimFarmer[] = [];
    let slot = 0;
    const place = (f: SimFarmer, allowRetry: boolean) => {
        const t = Math.floor(slot / lines) * minPerCall + minPerCall;
        slot++;
        const pAnswer = 0.8 - 0.2 * f.priorNotReached;
        if (r() < pAnswer) reachedAt.set(f.id, t); else if (allowRetry) retry.push(f);
    };
    queue.forEach((f) => place(f, true));
    retry.forEach((f) => place(f, false));
    const high = pop.filter((f) => f.cropStage === 'cut_drying');
    const highTimes = high.map((f) => reachedAt.get(f.id)).filter((x): x is number => x != null).sort((a, b) => a - b);
    return {
        order,
        highExposure: high.length,
        reachedHighWithin6h: high.length ? high.filter((f) => (reachedAt.get(f.id) ?? Infinity) <= 360).length / high.length : 0,
        medianHoursHigh: highTimes.length ? highTimes[Math.floor(highTimes.length / 2)] / 60 : null,
        hoursToCallEveryone: (Math.ceil(slot / lines) * minPerCall) / 60,
    };
}
