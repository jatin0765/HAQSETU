# Built vs. Simulated vs. Designed (as of 4 Dec 2026, v0.8)

**BUILT** = implemented and tested · **SIMULATED** = works on synthetic/mock data, labelled "demo data" · **DESIGNED** = specified, not built.

| Area | Status | Where |
|---|---|---|
| Coverage rules engine v2.4 (versioned, deterministic, reason codes; never "not covered") | BUILT | `src/domain/rulesEngine.ts` |
| Paddy inundation: announced, not confirmed → human review (`COVER_ANNOUNCED_CONFIRM_NOTIFICATION`) | BUILT | rules engine |
| One key map: cause 1–8 (8 = pest or disease), * back, # continue, 0 then 1 withdraw, 8 why did you call, 9 talk to a person; menu 2 status, 4 CSC | BUILT | `FarmerCallSimulator.tsx` |
| Outbound call that rings until answered; decline / 30 s no-answer → "not reached" + SMS | BUILT (telephony SIMULATED) | `FarmerCallSimulator.tsx`, `input/ringtone.ts` |
| Call order: language → consent with OTP warning → alert question | BUILT | `FarmerCallSimulator.tsx` |
| Consent ledger (4 scopes: A lookup, B sharing, C Saathi view, D family SMS), withdrawal erases non-required data, case + audit chain kept | BUILT | `consentLedger.ts`, `retention.ts` |
| Case store: Case ID, dedup key, timeline, closure with outcome, browser persistence | BUILT | `caseStore.ts`, `platform/storage.ts` (localStorage) |
| Deadline Guardian 30/36/48/60/72 h, overdue fire at once, stops on ticket + photo | BUILT (SMS/telephony SIMULATED) | `guardian.ts` |
| Officer dashboard, sign-in + one-time code, identity gate L1→L2, audit log viewer | BUILT | `OfficerDashboard.tsx`, `OfficerAuthGate.tsx` |
| SHA-256 hash-chained audit log with tamper detection | BUILT | `components/auditLog.ts` |
| Citizen status readout (call key 2, SMS STATUS) from the case's own timeline | BUILT | `domain/statusReadout.ts` |
| Low-latency voice (interim fast path, stability window), Devanagari speech, voice ranking/picker | BUILT (browser speech) | `src/input/*` |
| D2 read-back of every voice answer, `*` to change, double-press guard | BUILT | `useCallInput.ts` |
| D3 two-reader check on free text | BUILT (model path optional) | `domain/twoReader.ts` |
| Storm-day prioritisation: explainable score + 20,000-farmer queue simulation | BUILT (synthetic population) | `domain/priority.ts`, Alerts & outreach |
| Voice pack: record / play / export / import human prompts | BUILT | `input/voicePack.ts`, Voice pack tab |
| D1 speech measurement kit + offline scorer | BUILT (results NOT VERIFIED until recorded) | Speech test tab, `tools/speech_eval/` |
| SMS commands HAQ / STATUS / STOP / HELP; offline CSC queue ("queued is not filed") | BUILT (gateway SIMULATED) | `smsCommands.ts`, `offlineQueue.ts` |
| Inbound call and missed-call callback, main menu, resume, family SMS (consent D), CSC slot + documents, talk to a person, trust code, photo help, slower voice, repeat on silence, language switch, call summary SMS, 30 h voice reminder | BUILT (telephony/SMS SIMULATED) | `docs/HELPLINE_FEATURES.md` |
| CSC desk visit bookings with document checklist | BUILT | `SaathiView.tsx`, `domain/helpdesk.ts` |
| Failure panel: 7 live switches + 3 one-click drills | BUILT | `FailurePanel.tsx` |
| Scale & cost arithmetic, four load levels | BUILT (computed) | `scale.ts` |
| PMFBY / PM-KISAN / land / bank connectors, official alert feed | SIMULATED | `alerts.ts`, `PmKisanFlow.tsx` |
| Rainfall (Open-Meteo via backend; sample otherwise) | BUILT / SIMULATED | `alerts.ts`, `server/server.mjs` |
| Odia prompts and speech | SIMULATED (DRAFT, needs native review) | — |
| Bhashini ASR/TTS, real IVR, FastAPI/PostgreSQL/Redis, real identity verification | DESIGNED | deck slide 8 |
