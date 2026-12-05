# Architecture

## Layers (farmer to officer)

```
Farmer (keypad phone: voice, keypad, SMS)
        |
Telephony  — [SIMULATED] flip-phone simulator (no real call is placed); Asterisk/cloud trial in a real build
        |
Voice AI   — [SIMULATED] browser speech input/read-aloud here; Bhashini ASR/TTS [DESIGNED]
        |
Rules engine        — [BUILT, real] src/domain/rulesEngine.ts — deterministic, versioned,
                       testable (see docs/RULES_ENGINE.md)
        |
Consent ledger       — [BUILT, real] src/domain/consentLedger.ts — 4 scopes (A lookup, B sharing, C Saathi view, D family SMS), enforced
        |
Connector router     — [SIMULATED] Tier 1/2/3 behaviour modelled and labelled; no live
                        government/weather API reachable from this sandbox
        |
Case store           — [BUILT, persisted] src/domain/caseStore.ts — Case ID generation,
                        dedup-by-key, timeline, closure; backed by browser localStorage
                        (server-side key-value storage), standing in for PostgreSQL
        |
Officer dashboard    — [BUILT] src/components/OfficerDashboard.tsx — reads live from the
                        same case store; Deadline Guardian; audit log viewer
```

## Why browser storage instead of PostgreSQL (prototype)

The prototype runs as a single self-contained page so a judge can open it without a server. Data is
persisted in the browser's localStorage (survives a refresh in the same browser), through one storage
module (`src/platform/storage.ts`) that a PostgreSQL-backed API would replace. It plays the role
PostgreSQL plays in the target architecture, with three logical "tables"
implemented as key-prefixed localStorage tables:

- `haqsetu-cases-v3` — one row per case (key: caseId)
- `haqsetu-case-dedup-index-v2` — the dedup index (key: policyRef|surveyNumber|date|peril)
- `haqsetu-consent-v1` — one row per farmer's consent record set (key: consent::farmerId)
- `haqsetu-audit-log` — the single hash-chained audit log (key: chain-v1)
- `haqsetu-sequence-v2` — the Case ID sequence counter

See `docs/DATABASE_SCHEMA.md` for field-level detail.

## Data flow for a farmer report

1. Farmer call flow collects peril, event date/certainty, plot/survey number
   (`FarmerCallSimulator.tsx`).
2. Consent is checked via `hasActiveConsent()` before any lookup proceeds — a real
   enforcement check, not a UI-only gate.
3. `submitEventReport()` in `caseStore.ts`:
   a. Builds the dedup key and checks the dedup index first — a repeat submission
      reuses the existing case (never silently duplicated).
   b. If new, calls `evaluateCoverage()` (the rules engine) to get a verdict and reason
      code.
   c. Generates a real Case ID. The 14447 ticket field stays EMPTY ("NOT filed") until a
      person records the ticket they received; HAQSETU never invents one.
   d. Writes the case record and appends a timeline entry.
4. The Officer Dashboard calls `listAllCases()` on load and on demand — it reads the same
   store the farmer flow wrote to, so a new case appears with no manual edit.
5. Every officer action (`officerAction()`) appends to the case timeline and to the
   separate hash-chained audit log.

## Consent, withdrawal and speech-confidence modules
- `src/domain/consentLedger.ts`: fail-closed (`getConsents` -> `{records, failed}`, `recordConsent` throws, `contactDecision`, in-memory `contactSuppressed`).
- `src/domain/withdrawal.ts`: write A–D, re-read and verify, clear session, erase; `ok:false` -> failure screen + suppression.
- `src/config/ai.ts`: `SPEECH_CONFIDENCE` (provisional until measured); `src/input/useCallInput.ts` routes voice answers by it; `src/input/answerLog.ts` -> `CaseRecord.answersMeta`.
- Rules v2.5: `pest_disease` -> `PEST_DISEASE_HUMAN_REVIEW`; `PEST_ALERT` SMS kind.
- `src/platform/storage.ts`: `storageFaults` (window.__haqsetuFaults) for failure drills and tests.
