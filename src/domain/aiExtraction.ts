import { serverUp } from '@root/platform/server';
// Genuine AI inference — the one real model call in this build. A farmer on a
// smartphone/voice-note channel (as opposed to the pure keypad path, which stays
// keypad-only for low-end phones) can describe what happened in their own words,
// in Hindi, Odia, or English. This module sends that text to a real model and gets
// back a structured extraction: which peril it sounds like, a rough date reference,
// and the model's own confidence. It is a genuinely executed model
// call made by the HAQSETU backend — not a scripted response, not a lookup table.
//
// This keeps the report's own separation intact: "AI extracts information, a rules
// engine decides coverage" (see rulesEngine.ts). This module ONLY extracts. It never
// returns a coverage verdict, never approves or rejects anything, and its output is
// always shown to the farmer for confirmation before the rules engine ever sees it —
// matching the human-in-the-loop requirement that runs through the whole report.
import { Peril } from './types';

export interface ExtractionResult {
    peril: Peril;
    dateReference: 'today' | 'yesterday' | 'two_days_ago' | 'earlier_or_unclear';
    confidence: 'high' | 'medium' | 'low';
    modelSummary: string; // one-line plain-language restatement, for the farmer to confirm
}

export type ExtractionOutcome =
    | { ok: true; result: ExtractionResult }
    | { ok: false; errorMessage: string };

/**
 * Sends the farmer's free-text description to HAQSETU's own backend (server/server.mjs),
 * which holds the API key and calls the model. The browser never sees a key. Returns an
 * outcome type instead of throwing: a failure (backend down, no key, bad model output) is
 * shown to the operator and is never silently turned into "not_sure" - that would present a
 * system failure as a model judgment.
 */
export async function extractFromFreeText(farmerText: string): Promise<ExtractionOutcome> {
    const trimmed = farmerText.trim();
    if (!trimmed) {
        return { ok: false, errorMessage: 'No text to extract from — the field was empty.' };
    }
    if (!(await serverUp())) {
        return { ok: false, errorMessage: 'AI backend not running (optional). Start it with "node server/server.mjs" and open http://localhost:8787; the keyword reader works without it.' };
    }
    let response: Response;
    try {
        response = await fetch('/api/extract', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ text: trimmed }),
        });
    } catch {
        return { ok: false, errorMessage: 'AI backend not reachable. Start it with "node server/server.mjs" and open http://localhost:8787 (a file:// page cannot reach it).' };
    }
    let body: any = null;
    try {
        body = await response.json();
    } catch {
        /* handled below */
    }
    if (!response.ok || !body) {
        return { ok: false, errorMessage: (body && body.error) || `AI backend error (HTTP ${response.status}).` };
    }
    return { ok: true, result: body as ExtractionResult };
}

export function dateReferenceToWhenLabel(ref: ExtractionResult['dateReference']): string {
    if (ref === 'today') return 'Today';
    if (ref === 'yesterday') return 'Yesterday';
    if (ref === 'two_days_ago') return '2 days ago';
    return 'Earlier / not sure';
}
