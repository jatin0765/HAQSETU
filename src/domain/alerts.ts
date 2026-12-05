// Rainfall + official-alert connector (deck slide 8: "Open-Meteo plus a sample official alert feed. Starts a call, never a clock.")
//  - Rainfall: tries the bundled backend's /api/weather proxy (which calls Open-Meteo, a free public API, no key).
//    If that is unreachable (file://, offline, backend not running) it falls back to a SAMPLE series and SAYS so.
//  - Alerts: a SAMPLE official alert feed (demo data - not a live SACHET/IMD feed). An alert starts OUTBOUND CALLS to
//    opted-in farmers in that block. It NEVER creates a case and NEVER starts the 72-hour clock.
import { serverUp } from '@root/platform/server';
import { RAMESH } from './helpdesk';
import { explainRisk, type Factor } from './priority';
import { listAllCases } from './caseStore';
import { getConsents, hasActiveConsent, recordConsent } from './consentLedger';
import { Peril } from './types';

export interface BlockInfo { name: string; lat: number; lon: number }
export const BLOCKS: BlockInfo[] = [
    { name: 'Kendrapara Block 4', lat: 20.5, lon: 86.42 },
    { name: 'Jagatsinghpur Block 2', lat: 20.25, lon: 86.17 },
];

export interface DailyRain { dateIso: string; mm: number }
export interface RainfallData { block: string; days: DailyRain[]; source: 'open-meteo-live' | 'sample-demo-data'; fetchedAtIso: string; note?: string }

function dayIso(offsetDays: number, now = Date.now()): string {
    const d = new Date(now + offsetDays * 86400000);
    return d.toISOString().slice(0, 10);
}

/** Deterministic SAMPLE series (labelled demo data): a wet spell two days ago in Kendrapara, quieter in Jagatsinghpur. */
export function sampleRainfall(block: string, now = Date.now()): RainfallData {
    const kend = [2, 0, 1, 6, 48, 62, 14];     // oldest ... today
    const jag = [0, 1, 0, 2, 4, 9, 3];
    const series = block.startsWith('Kendrapara') ? kend : jag;
    return {
        block,
        days: series.map((mm, i) => ({ dateIso: dayIso(i - 6, now), mm })),
        source: 'sample-demo-data', fetchedAtIso: new Date(now).toISOString(),
        note: 'SAMPLE data (demo). Start the bundled backend (node server/server.mjs) to use live Open-Meteo.',
    };
}

export async function fetchRainfall(block: string, now = Date.now()): Promise<RainfallData> {
    const b = BLOCKS.find((x) => x.name === block) ?? BLOCKS[0];
    if (!(await serverUp())) {
        return { ...sampleRainfall(block, now), note: 'Rainfall: demo data (server not running).' };
    }
    try {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 4000);
        const res = await fetch(`/api/weather?lat=${b.lat}&lon=${b.lon}`, { signal: ctl.signal });
        clearTimeout(timer);
        if (!res.ok) throw new Error(`weather backend ${res.status}`);
        const j = await res.json();
        const dates: string[] = j?.daily?.time ?? [];
        const mm: (number | null)[] = j?.daily?.precipitation_sum ?? [];
        if (!dates.length) throw new Error('empty weather response');
        return { block, days: dates.map((d, i) => ({ dateIso: d, mm: mm[i] ?? 0 })), source: 'open-meteo-live', fetchedAtIso: new Date(now).toISOString() };
    } catch (e) {
        const s = sampleRainfall(block, now);
        return { ...s, note: `Live weather not reachable (${e instanceof Error ? e.message : 'error'}) - showing SAMPLE demo data instead.` };
    }
}

export const HEAVY_RAIN_MM = 20;
export type WeatherSignal = 'supports' | 'no_data' | 'not_shown' | 'n/a';

/** Does the rainfall data around the farmer-stated event day support a rain-type loss? Helps the officer; NEVER decides coverage. */
export function weatherSupport(rain: RainfallData | null, eventIso: string, peril: Peril): WeatherSignal {
    const rainy: Peril[] = ['rain_after_harvest', 'water_logging', 'hail', 'landslide_cloudburst'];
    if (!rainy.includes(peril)) return 'n/a';
    if (!rain || rain.days.length === 0) return 'no_data';
    const ev = new Date(eventIso).getTime();
    const near = rain.days.filter((d) => Math.abs(new Date(d.dateIso + 'T12:00:00').getTime() - ev) <= 36 * 3600000);
    if (near.length === 0) return 'no_data';
    return near.some((d) => d.mm >= HEAVY_RAIN_MM) ? 'supports' : 'not_shown';
}

export interface OfficialAlert { id: string; block: string; hazard: string; severity: 'YELLOW' | 'ORANGE' | 'RED'; issuedIso: string; validHours: number; source: string }
export function sampleAlertFeed(now = Date.now()): OfficialAlert[] {
    return [
        { id: 'ALRT-DEMO-0412', block: 'Kendrapara Block 4', hazard: 'Heavy rain / unseasonal rain warning', severity: 'ORANGE', issuedIso: new Date(now - 2 * 3600000).toISOString(), validHours: 48, source: 'Sample official alert feed (demo data, not live SACHET/IMD)' },
        { id: 'ALRT-DEMO-0413', block: 'Jagatsinghpur Block 2', hazard: 'Cyclonic circulation watch', severity: 'YELLOW', issuedIso: new Date(now - 5 * 3600000).toISOString(), validHours: 72, source: 'Sample official alert feed (demo data, not live SACHET/IMD)' },
    ];
}

// ---- Synthetic opt-in registry (no real personal data) -------------------------------------------------
export interface RegistryFarmer {
    farmerId: string; maskedPhone: string; block: string; language: 'hi' | 'or';
    cropStage: 'cut_drying' | 'standing' | 'sown'; acres: number; seedConsentA: boolean; priorNotReached: number; smartphone: boolean;
}
export const REGISTRY: RegistryFarmer[] = [
    { farmerId: RAMESH.farmerId, maskedPhone: RAMESH.maskedPhone, block: 'Kendrapara Block 4', language: 'or', cropStage: 'cut_drying', acres: 2, seedConsentA: true, priorNotReached: 0, smartphone: false },
    { farmerId: 'SYN-F-001', maskedPhone: '****0937', block: 'Kendrapara Block 4', language: 'or', cropStage: 'cut_drying', acres: 3, seedConsentA: true, priorNotReached: 2, smartphone: false },
    { farmerId: 'SYN-F-002', maskedPhone: '****5530', block: 'Kendrapara Block 4', language: 'or', cropStage: 'standing', acres: 1, seedConsentA: true, priorNotReached: 0, smartphone: true },
    { farmerId: 'SYN-F-003', maskedPhone: '****4821', block: 'Kendrapara Block 4', language: 'hi', cropStage: 'cut_drying', acres: 2, seedConsentA: true, priorNotReached: 1, smartphone: false },
    { farmerId: 'SYN-F-004', maskedPhone: '****2210', block: 'Kendrapara Block 4', language: 'or', cropStage: 'sown', acres: 4, seedConsentA: false, priorNotReached: 0, smartphone: false },
    { farmerId: 'SYN-F-005', maskedPhone: '****7788', block: 'Jagatsinghpur Block 2', language: 'or', cropStage: 'cut_drying', acres: 2, seedConsentA: true, priorNotReached: 0, smartphone: false },
    { farmerId: 'SYN-F-006', maskedPhone: '****1199', block: 'Jagatsinghpur Block 2', language: 'or', cropStage: 'standing', acres: 5, seedConsentA: true, priorNotReached: 0, smartphone: true },
];

/** Writes the seed consent decisions into the REAL ledger once (so outreach eligibility is read from the ledger, not a flag). */
export async function ensureRegistrySeeded(): Promise<void> {
    for (const f of REGISTRY) {
        if (f.farmerId === RAMESH.farmerId) continue; // the demo farmer's consent is decided live on the call
        const existing = await getConsents(f.farmerId);
        if (!existing.failed && existing.records.length === 0) await recordConsent(f.farmerId, 'A', f.seedConsentA ? 'granted' : 'refused', f.language, 'opt-in at CSC/SHG camp (synthetic seed)');
    }
}

export interface OutboundCallPlan { farmer: RegistryFarmer; risk: number; wave: number; reason: string; factors: Factor[] }
const SEVERITY_POINTS = { YELLOW: 1, ORANGE: 2, RED: 3 } as const;

/** Risk score: see priority.ts (explainable factors, weights shown). Rain is optional so the same score works without data. */
export function riskScore(f: RegistryFarmer, sev: OfficialAlert['severity'], rain24hMm = 0): number {
    return explainRisk(f, sev, rain24hMm).score;
}

/** Opted-in farmers in the alerted block, ordered by risk and split into waves that fit the lines available. Reads consent from the ledger. */
export async function planOutboundCalls(alert: OfficialAlert, linesAvailable = 30, callsPerWave = 60, rain24hMm = 0): Promise<{ plan: OutboundCallPlan[]; skippedNoConsent: RegistryFarmer[]; caseOpened: false; clockStarted: false }> {
    const inBlock = REGISTRY.filter((f) => f.block === alert.block);
    const plan: OutboundCallPlan[] = [];
    const skipped: RegistryFarmer[] = [];
    for (const f of inBlock) {
        const ok = hasActiveConsent(await getConsents(f.farmerId), 'A');
        if (!ok) { skipped.push(f); continue; }
        const ex = explainRisk(f, alert.severity, rain24hMm);
        plan.push({ farmer: f, risk: ex.score, wave: 0, reason: '', factors: ex.factors });
    }
    plan.sort((a, b) => b.risk - a.risk);
    const per = Math.max(1, Math.min(callsPerWave, linesAvailable * 2));
    plan.forEach((p, i) => { p.wave = Math.floor(i / per) + 1; p.reason = p.factors.map((x) => `${x.label} +${x.points}`).join(' · '); });
    // The deck's hard rule, returned as data so a test can pin it: an alert opens no case and starts no clock.
    return { plan, skippedNoConsent: skipped, caseOpened: false, clockStarted: false };
}

/** Weather signal for every case, fetched once per block. */
export async function weatherSignalsFor(cases: { caseId: string; block?: string; statedEventIso: string; peril: Peril }[]): Promise<Record<string, WeatherSignal>> {
    const out: Record<string, WeatherSignal> = {};
    const cache: Record<string, RainfallData> = {};
    for (const c of cases) {
        const b = c.block ?? BLOCKS[0].name;
        cache[b] ??= await fetchRainfall(b);
        out[c.caseId] = weatherSupport(cache[b], c.statedEventIso, c.peril);
    }
    return out;
}
export { listAllCases };
