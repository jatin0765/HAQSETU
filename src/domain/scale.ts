// Scale & Operations arithmetic (deck slides 6 and 9) as pure, testable functions - no hard-coded results.
// Every figure on the Scale tab is computed from these, so a judge can change an input and see the maths move.
export interface CostRates { callLow: number; callHigh: number; smsLow: number; smsHigh: number }
export const DEFAULT_RATES: CostRates = { callLow: 2.5, callHigh: 5, smsLow: 0.15, smsHigh: 0.25 };

export const smsMinutes = (messages: number, perMinute = 500) => messages / perMinute;
export const voiceHours = (calls: number, lines: number, minutesPerCall: number) => (calls * minutesPerCall) / lines / 60;
/** Average busy lines = calls per hour x minutes per call / 60 (offered load in Erlangs). */
export const busyLines = (callsPerHour: number, minutesPerCall: number) => (callsPerHour * minutesPerCall) / 60;
export const cost = (calls: number, sms: number, r: CostRates = DEFAULT_RATES) => ({
    low: Math.round(calls * r.callLow + sms * r.smsLow),
    high: Math.round(calls * r.callHigh + sms * r.smsHigh),
});

export type LoadLevel = 0 | 1 | 2 | 3;
export const LOAD_LEVELS: { level: LoadLevel; name: string; behaviour: string }[] = [
    { level: 0, name: 'Normal', behaviour: 'Full prompts, speech + keypad, SMS follow-ups.' },
    { level: 1, name: 'Shorter prompts', behaviour: 'Prompts are shortened to cut minutes per call.' },
    { level: 2, name: 'Keypad only', behaviour: 'Speech recognition skipped; numbered keypad menu only (faster, less compute).' },
    { level: 3, name: 'SMS + callback booking', behaviour: 'New voice calls are not taken live: the farmer gets an SMS and a booked callback.' },
];

/** Occupancy -> load level. Thresholds are a design choice (documented), not a measurement. */
export function loadLevelFor(occupancy: number): LoadLevel {
    if (occupancy < 0.6) return 0;
    if (occupancy < 0.8) return 1;
    if (occupancy < 1.0) return 2;
    return 3;
}

export interface LineAllocation {
    totalLines: number; reservedForDeadline: number; deadlineCallsWaiting: number; deadlineCallsServed: number;
    otherCallsOffered: number; otherCallsServed: number; otherCallsDeferred: number; level: LoadLevel; occupancy: number;
}
/** One-minute snapshot. Deadline calls for OPEN claims (48 h calls) are served first and never paused, at every level. */
export function allocateLines(totalLines: number, reservedForDeadline: number, deadlineCalls: number, otherCallsOffered: number): LineAllocation {
    const served = Math.min(deadlineCalls, totalLines); // deadline calls may use ANY line, reserved or not
    const free = totalLines - served;
    const occupancy = (deadlineCalls + otherCallsOffered) / totalLines;
    const level = loadLevelFor(occupancy);
    const otherServedCap = level === 3 ? 0 : free;
    const otherServed = Math.min(otherCallsOffered, otherServedCap);
    return { totalLines, reservedForDeadline, deadlineCallsWaiting: deadlineCalls, deadlineCallsServed: served, otherCallsOffered, otherCallsServed: otherServed, otherCallsDeferred: otherCallsOffered - otherServed, level, occupancy };
}

/** Voice goes out in risk-ordered waves; how many waves, and how long, for N calls on L lines. */
export function waveSchedule(calls: number, lines: number, minutesPerCall: number, callsPerWave: number) {
    const waves = Math.ceil(calls / callsPerWave);
    const hoursPerWave = voiceHours(callsPerWave, lines, minutesPerCall);
    return { waves, hoursPerWave, totalHours: voiceHours(calls, lines, minutesPerCall) };
}
