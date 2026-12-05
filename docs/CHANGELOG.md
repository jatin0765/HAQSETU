# Changelog

## v0.12.3 (6 Dec 2026): deploy readiness
- Static hosting: on GitHub Pages the officer dashboard asked `/api/health`, which returned 404 and logged a console error. The app now calls `/api/*` only when the page was served by HAQSETU's own server (it adds `<meta name="haqsetu-server">`). New e2e suite `tests/e2e/static_host.py` failed before the fix (404 + console error) and passes after.
- Root URL: the build template moved to `src/template.html`, and the app is now built straight into the root `index.html` (it was `preview.html`), so `https://<user>.github.io/<repo>/` opens the app directly instead of a blank page.

## v0.12.2 (5 Dec 2026): consent hardening, accessibility, pilot readiness
- Consent: a "haan"/"nahi" mixed with a number must agree, or the call re-asks. "nahi ek" and "ek nahi" can no longer record "Yes, consent"; "haan do" can no longer record "No" (tests/parser-adversarial.mjs, 12 mixed cases).
- Parser tests: new tests/parser-targeted.mjs (parseBest, label tie-break, "#" continue rule, fuzzy words, interim early-accept, date phrases). Mutation score on numberParser.ts rose from 75% (45/60) to 87.5% (70/80); remaining survivors are listed in docs/QA_AUDIT_2026-12-05.md.
- Accessibility: informational and control text raised to at least 12 px (HUD buttons, d-pad, status chips, helper text, footer). Only decorative phone labels (keypad letters, brand engraving, status-bar glyphs, calendar icon) stay smaller. No horizontal overflow at 360, 390, 768, 1024 or 1440 px.
- Audit: a verified withdrawal now also records any non-erase problem, such as a saved call session that could not be cleared (guardrail G5).
- Docs: docs/PILOT_READINESS.md (approvals, data protection, telecom, security, accountability checklist) and docs/VALIDATION_KIT.md (farmer and CSC interview kit, open business questions). Both say plainly what is not yet done.

## v0.12.1 (5 Dec 2026): QA audit fixes
- G1 guardrail: the covered_individual readout no longer says "policy active" or "within individual report"; it now says the policy was found in the record, he can report the loss himself, and the insurance company decides (Hindi screen + spoken, Odia draft, voice-pack prompt p06).
- Parser: a number followed by a unit ("ek minute ruko", "mere do khet hain", "teen sau rupaye") is not taken as an answer, so a consent "Haan" can no longer be recorded from "ek minute ruko". Devanagari and Odia digits are understood.
- New tests in `npm test`: tests/guardrails.mjs (G1, G2, G7, G8), tests/parser-property.mjs (fixed seed), tests/parser-adversarial.mjs (reject set).
- 13 genuine TypeScript errors fixed (withdrawal.ts, rulesEngine.test.ts, PhoneHome.tsx); BUILD.md no longer claims they were only missing-React-type errors.
- Contrast: muted text token raised to WCAG AA in both themes (light #6b6b6b, dark #9599b0); active journey step and the green/red key hint now meet 4.5:1.

## 4 Dec 2026 — v0.12.0 hardening: fail-closed consent, confidence routing, pest path
- Phase 1, fail-closed consent: unreadable ledger = no consent (never "no entry"); a grant that cannot be saved throws and nothing is looked up; seeded farmers get scope A written at seeding; Guardian writes CONSENT_UNREADABLE_OFFICER_FLAG and contacts no one; withdrawal re-reads and verifies A–D, clears the call session, erases, and on failure shows "Anumati abhi save nahi ho payi…" with an in-memory contact-suppressed list (call, PM-KISAN, SMS STOP); erasure counts failed deletes ("erase incomplete (N failed)"); session load/save report failures ("Pichhli call jaari nahi ho sakti"). Storage fault injection for tests. Privacy doc: fail-closed rules and retention after withdrawal.
- Phase 2, confidence routing: SPEECH_CONFIDENCE (provisional 0.85/0.5 until measured); medium answers read back + "Sahi hai to 1, badalna ho to *"; low asked again; two misses -> keypad -> human callback; per-answer metadata on the case, officer card + low-confidence chip; SpeechLab records confidence; score.mjs gives per-bucket right-key rates and recommended thresholds (results.json only from real samples); docs/MEASUREMENT_PROTOCOL.md.
- Phase 3, pest path: "Send pest alert SMS" (no pesticide advice, no case, no clock); cause key 8 "Keet ya rog" -> PEST_DISEASE_HUMAN_REVIEW (rules v2.5), no 72 h ladder, one officer flag; Hindi/Odia scripts and keywords (keet, kida, illi, rog, phudka).
- Phase 4: unknown policy in the mock adapter is "unknown" (POLICY_STATUS_UNKNOWN); docs updated; check-consistency bans "no ledger entry", "fail-open", "Rules decide, no LLM" and checks README/BUILD test counts against tests/last-run.json; npm test runs the suites first, then the check.
- New e2e suites: confidence_flow.py, pest_flow.py; tests/e2e/run_all.py records counts.

## 4 Dec 2026 — v0.11.1 voice rail
- No Speak button: when a call connects the microphone and the IVR voice switch on by themselves (keys always work); the mic can be muted (remembered).
- Voice controls moved to a slim rail left of the phone: 🎙 mic, 🔊 sound, 🐢 slower, ⚙ settings & input log (popover, Esc/outside click closes). What the farmer said, the read-back and notices show under the guide during a call.
- Tests adapted: no Speak/Sound clicks; the keypad-only journey mutes the mic first.

## 4 Dec 2026 — v0.11.0 privacy and honesty fixes (pre-judging review)
- P0-1: an unregistered caller hears no policy or coverage status ("Aapki report darj ho rahi hai. Policy ki jaankari pehchaan ke baad CSC par milegi."); his report is filed as UNVERIFIED-<last4> with no policy and no enrolled plots, so the engine returns pending review. Same rule for SMS HAQ.
- P0-2: once scope A is withdrawn or refused, the Deadline Guardian sends the farmer nothing (no SMS, no voice reminder, no 48 h call, no contact row); officer-side steps still run; one GUARDIAN_FARMER_CONTACT_SUPPRESSED entry. Officer actions write FARMER_SMS_SUPPRESSED_NO_CONSENT instead of sending. Truthful withdrawal message.
- P0-3: one withdrawal path (domain/withdrawal.ts) for the call, PM-KISAN call and SMS STOP; every SMS carries farmerId so family copies are erased; audit text built from the result.
- P0-4: caller ID from the registry (resolveCaller); no hard-coded farmer/policy in call or PM-KISAN flows; trust code templated per caller; consent prompt adds "hang up and call 1800-000-4247 yourself".
- P1-5: Tier 1 mock policy adapter is per farmer; new synthetic farmer Sunita (inactive policy) -> POLICY_INACTIVE_NEEDS_REVIEW, "not confirmed, an officer will check". Presenter control "Registered caller".
- P1-6: no /api/* request on file:// or when /api/health fails ("Rainfall: demo data (server not running)"); every e2e script asserts no console errors.
- P1-7: Sub-track 02 label; four consent scopes and keys 2/9 everywhere; yes/no voice answers are read back too; docs corrected (records check simulated, D3 model reader never tested live, cases-v3, telephony simulated); `npm run check-consistency` (part of `npm test`).
- P2-8: "Where AI is" panel in System & measures from src/config/ai.ts (same wording in README and VOICE_AND_AI.md); speech accuracy shown only if tools/speech_eval/results.json exists (`score.mjs --save`), otherwise "not measured".
- Tests: in-app 137 -> 148; new tests/e2e/privacy_flow.py.

## 4 Dec 2026 — v0.10.5 layout
- Demo clock moved to a slim row above the phone; officer queue moved up, right under the live narration.

## 4 Dec 2026 — v0.10.4 PM-KISAN on the keypad, in Hindi/Odia
- PM-KISAN (main menu 3) rebuilt: the last 4 digits of the scheme reference are typed on the phone's keys (shown as dots, * erases); every answer is a key (1 repeat, 2 register case + SMS, * main menu); no on-screen tapping needed.
- Everything spoken and shown in the language chosen on the call (Hindi or Odia): identity prompt, wrong-reference retry, lookup, status and next step, final message. Hand-written Hindi speech for each status sentence.
- Statuses: eKYC, land seeding, Aadhaar–bank (NPCI) seeding, name mismatch (new, as on the deck), pending; source down = "pending, not confirmed".
- Duplicate consent step removed (consent is already taken before the menu); unregistered numbers hear nothing about the payment.
- A real SMS (case number + next step) now reaches the farmer's phone; the case is tracked.
- The simulated source (status + Tier 1/2/3) is chosen in Presenter controls, not on the farmer's screen; Tier 2 adds "as of 28 Nov — confirm before acting".
- Call header shows the timer and "PM-KISAN" instead of "Incoming call".
- New E2E: tests/e2e/pmkisan_flow.py (8 checks, keypad only, Hindi and Odia).

## 4 Dec 2026 — v0.10.3 layout
- Officer queue moved to the right column under the demo clock.
- SMS panel sits beside the phone and runs exactly from its top to its bottom (height follows the phone, with its own scroll).
- "Case so far" moved to the right column.

## 4 Dec 2026 — v0.10.2 track label
- Header corrected to Track 02 · PS 02: Healthcare, Education & Rural Livelihoods (the earlier PS 01 label was a mistake).

## 4 Dec 2026 — v0.10.1 no empty space
- Farmer page in three columns: phone (left, sticky) · officer queue + SMS (middle) · guide, live narration, presenter controls, voice bar and demo clock (right). No column stretches to leave blank space.
- The whole phone fits the first screen on laptops (auto-scaled, never below 72%); compact one-row header on wide screens.
- Narration card tightened; SMS panel capped with its own scroll.

## 4 Dec 2026 — v0.10 judge-ready frontend
- Problem statement in one place (`src/config/track.ts`), shown in the header: PS 01 Governance & Public Services (confirm against the registration form).
- PS fit: land record, PMFBY policy and bank seeding are verified from the source systems (demo adapters); the farmer carries only his Aadhaar card for the identity check, paper only if a record does not match. Prompt, spoken script, SMS and the CSC desk updated.
- Guided tour on the farmer page: one instruction at a time, the exact key or button highlighted on the phone (can be hidden; "Guide me" brings it back).
- Live officer queue beside the phone: the case the farmer just opened is pinned on top with a NEW badge; "Open dashboard →".
- Tabs split into "For judges" (3-min demo, failures, scale, system, testing) and "Team tools" (demo script, voice pack, speech test), shown via Settings.
- "Presenter controls" (collapsible) replace "Demo controls". Judge tabs and demo script updated to the phone flow; stale text fixed (switch count, key map, inundation, tab names).
- Hindi for the new parts (presenter controls, voice bar, guide, officer queue, phone UI, narration).
- One typeface across the app, consistent press feedback and focus rings.

## 4 Dec 2026 — v0.9.2 realistic phone finish
- Phone body in four finishes (Midnight blue default, Graphite, Crimson, Pearl white; choice remembered), glossy shell with light reflection, metallic hinge, dark backlit-style keys, notification LED (green = unread SMS, flashing = incoming call), floor shadow.
- More elastic: springy key presses, deeper flip-open, the whole phone buzzes while ringing and the green key pulses.

## 4 Dec 2026 — v0.9.1 cleaner farmer page
- Fixed: demo controls lost their styling while the phone was idle (styles were inside the call screen).
- Voice panel reduced to one bar (Speak / Sound / Slower + status); voice list, key tones, input log and keyboard help moved into "Voice settings & input log". Removed the duplicate "farmer hears" text (it is on the phone).
- Removed the PMFBY / PM-KISAN tabs above the phone (PM-KISAN is main-menu option 3).
- Narration: key map, full journey and status labels in one collapsible; "Case so far" appears only once there is data; "how the real report is made" collapsed.
- Shorter demo-controls and demo-clock text; smaller empty SMS panel.

## 4 Dec 2026 — v0.9 the farmer's phone
- Generic flip feature phone (no brand, no third-party logos): home screen, call log, contacts, messages, dialer; physical soft keys, D-pad/OK, green and red keys, 0–9 * #; springy press and screen animations; flip-open on load.
- Real flow: official alert → Hindi SMS with HAQSETU's toll-free number (demo 1800-000-4247) → notification banner and chime → read in Messages → green key calls HAQSETU. Red before connect = missed call → HAQSETU rings back. Red during a call hangs up (report in progress is saved for resume).
- Incoming call: full-screen with ring; green answers, red rejects (logged as missed, follow-up SMS).
- HAQSETU's outbound call moved to the demo controls and to Alerts & outreach ("Ring the demo farmer's phone").
- The phone keypad replaces the separate on-screen dialpad; the call screen shows prompts and options as a compact list; the demo narration moved beside the phone.
- Ring-back tone for outgoing calls; SMS chime.
- E2E: inbound flow now dials on the phone keys (24 checks); ease-of-use covers the SMS banner and Hindi SMS (5).

## 4 Dec 2026 — v0.8 helpline features
- Farmer calls in or gives a missed call (callback), main menu (report / status / PM-KISAN / CSC / person), unregistered-number rules, no-compensation-promise line, resume of dropped calls.
- Family SMS copy with new consent scope D; CSC visit slots with documents and SMS; talk to a person with a chosen time; trust code; wild-animal photo help.
- Slower voice, repeat on silence, language switch mid-call; 30 h voice reminder; end-of-call summary SMS.
- CSC desk visit bookings with document checklist; officer chips for how a case came in, family SMS and callback time.
- One key map (9 = person, 2 = status, 4 = CSC on the final screen); spoken scripts for every new prompt.
- Bug fix: voice commands other than "repeat" were lost in the final-result path.
- Tests: in-app 137/137; E2E voice 18, inbound 23, ease of use 3.

## 4 Dec 2026 — v0.7.1 spoken scripts
- Hand-written natural Devanagari scripts for every fixed prompt, Odia script / Odia-in-Devanagari lines, numbers spoken naturally, calmer pacing (from the team's AI Studio prototype, keys adapted). New tests: key safety and coverage (in-app 122/122).

## 4 Dec 2026 (later) — v0.7 professional pass
- Outbound call rings until answered (synthesised landline ring, vibration, Answer / Decline, call timer); decline or 30 s no answer → "not reached" + SMS.
- Call order matches the deck: language → consent with the OTP warning → alert question.
- Rules engine v2.4: paddy inundation is "announced, confirm the Odisha notification" → human review, never "covered".
- Keypad matches the deck: key 9 (lightning) removed; 9 now reads the case status.
- Storm-day prioritisation: explainable score with every factor shown + 20,000-farmer queue simulation (synthetic).
- Citizen status readout: call key 9 and SMS STATUS speak the case's last steps from its own timeline.
- Voice pack: record / play / export / import a human voice for 53 fixed lines; the call plays recordings when present.
- Repository: package.json reduced to real dependencies with pinned versions, one build path (esbuild), `npm test` runs both suites in Node, BUILD.md rewritten, platform references and personal contact details removed, docs rewritten to match the code.
- "Reset demo data" button (with confirmation) and a reset option on the error screen.
- Bug fix: reminder SMS had an empty label in the farmer's SMS inbox.
- Tests: parser 106/106, in-app 116/116, headless E2E voice call 18/18; every tab opened on desktop and 390 px mobile with no errors or sideways scroll.

## 4 Dec 2026 — voice and AI pass
- Low-latency voice: interim fast path for spoken digits, 320 ms stability window for other answers, 40 ms step debounce, speech engine warm-up.
- Professional Hindi voice: Devanagari speech script (lexicon), neural-first voice ranking, voice picker, single-utterance prompts.
- D2: voice answers read back in the farmer's words; `*` / "galat" changes the previous answer. V1 double-press guard.
- D3: two-reader check on free text; rules engine v2.3 adds `INTAKE_READERS_DISAGREE` (human review).
- D1: Speech test tab and `tools/speech_eval/score.mjs`.
- Fixes: V3, V4, V5, V9; Devanagari "do din pehle" date parsing; harvest question only for post-harvest rain; `#` continue by voice.
- Tests: in-app 104/104, parser 106/106, new headless E2E voice flow (15 checks).

## Claims and polish pass (3 Dec 2026)
- AI and speech wording corrected: keyword rules by default, model only with the optional backend; browser speech input stated.
- Test run no longer leaves demo data behind; System screen mobile overflow fixed.
- PITCH, JUDGE_QA, PRIVACY_SAFETY and DEPLOY_AND_DEMO docs restored and linked. Voice code unchanged.

## Multimodal call input (keypad + keyboard + voice)
- New `src/input/` layer: the farmer call works by mouse/touch, physical keyboard (0-9 * #) or voice, all as the same key press. The step screens are untouched; the layer reads the offered keys from the screen.
- Keyboard: 0-9 * # answer, M mic, Backspace repeat prompt, Esc silence, R restart. Real DTMF tones (WebAudio); an invalid key plays an error tone and says which keys are valid.
- Voice (browser Web Speech + speechSynthesis): spoken numbers and words in Hindi, Odia and English ("ek", "haan", "Hindi", "ole", "pata nahi", "do din pehle"). Barge-in, read-back confirm for low-confidence consent answers, ask twice, then keypad, then the existing "no key pressed" callback path.
- HUD above the phone: live dialpad (valid keys glow), what the farmer hears and says, mic level, last inputs by source. Key, source and confidence go to the hash-chained audit log; audio and transcripts are never stored.
- 87 new parser unit tests (`npm test`). Browser-tested with Playwright: full keyboard path and a mocked-voice path through language, consent and cause.

## Proof pass (3 Dec 2026)
- Intent rules: Devanagari/Odia words, negation to a person, synthetic 100-sentence evaluation.
- Browser voice input, 3-minute guided demo, role-wise navigation, compact mobile header.
- Saathi identity checkbox; 5 new tests; docs updated.

## Deck gaps closed (3 Dec 2026)
- Drought: pending_review (AREA_BASED_HUMAN_REVIEW), no 72 h ladder or countdown.
- Consent withdrawal: 0, then 1 to confirm (2 keeps consent). SMS STOP is unchanged.
- Wild animal: photo cleared only with a geotagged Crop Insurance App photo confirmation.
- New CSC / Saathi tab: land + policy check, ticket, photo reference (needs consent C).
- Backup officer: automatic if not reviewed 6 h after the 60 h alert (assumed threshold).
- PM-KISAN: Tier 2 marks needsConfirmation; Tier 3 requires an officer ID.
- Hindi: static text on Alerts, SMS & CSC and Scale tabs.

# Changelog

## Deck-parity pass (everything in HAQSETU_Deck_RuntimeRaita_FINALl.pptx)

Added: Deadline Guardian dispatch with a demo clock; 14447-ticket tracking (no invented tickets); deck-order officer queue with ticket and weather columns, flags, callback queue, not-reached counter, queue-age alert, backup officer; identity-ladder gate; real erasure on consent withdrawal; alert-to-outbound-calls with risk-ordered waves and the "no case, no clock" proof; Open-Meteo rainfall proxy; SMS-only commands and keyword-rule intent; offline CSC app with provisional IDs; failure drills 1-3; Scale & cost tab (deck arithmetic computed); PM-KISAN tiers; deck-exact keypad menus (key 6 = drought, key 8 = why did you call); before-filing and 30 h SMS texts.
Removed: speech-accuracy numbers the build cannot support; the Gaon Signal mock (not in the deck).
Changed: new case table version (`haqsetu-cases-v3`) because cases no longer get an auto "simulated" ticket. Test suite 43 -> 72 assertions.
`preview.html` is now rebuilt from source with esbuild (see BUILD.md).

## Farmer status SMS on officer actions

Before: an officer closing a case (or reviewing, confirming the photo, requesting a CSC visit) only
changed the case record and timeline; the farmer was never told. Now each of those four actions queues
an SMS to the farmer (`src/domain/farmerSms.ts`, called from `officerAction`). The text is in the
language the farmer chose on the call (Hindi, or Odia draft) with an English gloss, carries the Case ID
and, for closure, the officer's documented outcome. It never says a claim is approved and never
promises payment: the insurer decides. Escalation is internal and sends nothing. The Farmer call tab
has an SMS inbox under the phone (unread count also on the tab), the Officer dashboard shows whether
the SMS went out, and the case timeline records `FARMER_SMS_SENT` / `FARMER_SMS_FAILED`. The existing
"SMS delivery failure" switch now also fails these SMS: they are stored as FAILED, not shown on the
farmer's phone, and flagged to the officer for a manual call/CSC follow-up. Still SIMULATED: there is
no real SMS gateway. Seeded demo cases belong to other (masked) numbers, so their SMS do not appear on
the demo handset; use a case created from the Farmer call tab.

## Review pass (20 points)

Farmer call: (1) "intimation lodged" is now "case opened, insurer intimation pending", with a panel
on how the real report is made (14447 / Crop Insurance App / CSC) and the "14447 exists, why
HAQSETU" answer; (2) consent order is now B, then C, then Saathi photo/dossier, and C is asked and
read back from the ledger instead of being skipped; (3) consent withdrawal moved to key 0, key 7
stays "not sure"; (4) the coverage screen speaks the engine's own verdict (a "not sure" answer is
now `pending_review`, not "covered event"); (5) a day-only answer is a worst-case clock from the
start of that day, and "not sure" shows "uncertain, report immediately" (also in the officer
board); (6) the final SMS no longer says the officer reviewed the dossier; the case is handed to the
officer queue and stays unreviewed until the officer acts; (7) Odia dialogue lines (draft);
(8) first screen has a "2 — No damage" key; (9) new Q3 harvest question feeding the engine;
(10) keypad gained 4 landslide/cloudburst and 6 lightning fire; (11) paddy inundation follows the
PIB release of 18 Nov 2025 (localised calamity from Kharif 2026), "unconfirmed" verdict removed.
Measures/failure/PM-KISAN: (12) report targets are labelled "TARGET · NOT MEASURED"; (13) failure
panel says six switches; (14) PM-KISAN two wrong answers shows a generic message and a source-down
call registers a pending case instead of hanging. Officer: (15) closed cases cannot be escalated,
reviewed or sent to CSC, in the UI and in `officerAction`; (19) block filter. Layout: (16) the
call page no longer scrolls sideways at 390px; (17) switching tabs no longer resets the call;
(18) the Hindi toggle also translates the last 3 tabs. (20) BUILT / SIMULATED / DESIGNED tags on the
journey, Deadline Guardian, failure panel, PM-KISAN flow and officer dashboard; Deadline Guardian
SMS/call dispatch is marked DESIGNED. Rule version v2.2-2026-12-02; test suite now 43 assertions.

## Pre-recording fixes (latest pass)

1. **Fixed a genuine rules-engine bug**: `not_sure` (peril unclear) was incorrectly sharing
   the same `area_based` pathway as `drought`, so it returned `area_based_excluded` instead
   of `pending_review`. These are different situations — drought is a real, known,
   area-level peril; "not sure" means the farmer's report didn't identify a peril at all,
   which must go to human review, never be silently treated as an exclusion. Fixed by
   splitting the rule-table pathway into `'individual' | 'area_based' | 'unclear'`, with
   `'unclear'` now correctly returning `pending_review` / `PERIL_UNCLEAR_HUMAN_REVIEW`.
   Added a regression-guard test asserting drought and not_sure can never produce the same
   verdict again. See `src/domain/rulesEngine.ts` and `src/domain/rulesEngine.test.ts`.
2. **Fixed a timestamp/deadline consistency bug**: the Farmer Call screen's live Deadline
   Guardian preview used separate hardcoded hour values (0.5 / 14 / 38 / 60) instead of the
   real timestamp that gets submitted to the case store, so it could show a different
   countdown than the Officer Dashboard computes for the same case. Fixed by deriving the
   preview from the exact same `whenToIso()` function the submission uses.
3. **Verified Case ID consistency**: the farmer call flow sets `caseId` once from the real
   submission result and displays that same value on every subsequent screen (intimation,
   final status) — no inconsistency found, no change needed.
4. **Verified the determinism test is genuine**: it calls the real `evaluateCoverage()`
   function twice with identical input and asserts identical output — not tautological,
   since any accidental `Math.random()` or wall-clock dependency in the engine would make
   it fail.


## Second pre-recording fix pass

1. **Fixed: Case ID changed at the final screen.** `proceedToFinal()` was generating a
   brand-new random `HQ-###` ID and overwriting the real one the farmer had already been
   given at the intimation step. Removed the overwrite — the farmer now hears the exact
   same Case ID generated at submission, all the way through to the final SMS.
2. **Fixed: officer review silently cleared the photo requirement.** `officerAction()`'s
   `MARK_REVIEWED` branch used to set `photoDue = false` as a side effect of marking a
   case reviewed, with no actual photo ever verified. Split into two independent actions:
   `MARK_REVIEWED` (dossier review only) and a new `CONFIRM_PHOTO_RECEIVED` (the only
   action allowed to clear `photoDue`). The Officer Dashboard now has a separate "Confirm
   photo received" button, and a case only reaches `COMPLETE` once both are true.
3. **Fixed: consent scopes B and C were recorded but never checked.** The farmer flow only
   ever checked scope A before a lookup. Added a genuine scope-B gate before dossier
   sharing (farmer is asked, and a refusal genuinely blocks the Saathi/CSC handoff — a new
   "sharing blocked" screen, not just a toggle) and a genuine scope-C gate on the Saathi's
   view (if not granted, the Saathi's screen shows status only, not case detail, until the
   farmer grants it). Added tests proving all three scopes are independent — granting one
   never grants another.
4. **Fixed: PM-KISAN Case ID was random, not a tracked case.** `PmKisanFlow.finish()` used
   to generate `PK-${300 + Math.floor(Math.random() * 90)}` purely in component state —
   calling that "tracked" was inaccurate. Added `submitPmKisanCase()` /
   `listAllPmKisanCases()` to the case store, using the same real, persisted
   sequence-counter pattern as the PMFBY flow. PM-KISAN cases are now genuinely written to
   storage and their count is shown on the Officer Dashboard.


## Third pre-recording fix pass (credibility review)

1. **Fixed: paddy-inundation (water_logging) rule overclaimed certainty.** The rule table
   listed it as a plain `'individual'` pathway, i.e. the same settled status as hail — but
   the project report itself says official statements on this cover differ and it is
   unconfirmed pending the final guidelines and the Odisha notification. Added a new
   pathway (`'unconfirmed_individual'`) and verdict (`covered_individual_unconfirmed`): the
   report is still intimated (never silently excluded), but flagged for officer
   confirmation instead of asserted as settled. See `src/domain/rulesEngine.ts`.
2. **Fixed: PM-KISAN identity check verified nothing.** `PmKisanFlow.checkIdentity()`
   accepted any 4 digits typed and immediately reported "(L1 verified)". It now compares
   against the demo farmer's actual enrolled reference, and enforces the report's own
   shared-phone safety rule: two wrong attempts end the call with a generic message
   instead of letting the caller keep guessing.
3. **Removed false claims of data deletion.** The consent-withdrawal screen (and the demo
   script's pitch line) said withdrawal "erases non-required data", "deletes audio within
   72 hours", and reduces the audit log to "a non-reversible token". None of this is true
   of the running code — `withdrawAllConsent()` only writes `status: 'withdrawn'` ledger
   entries; nothing is deleted anywhere. Copy now states only what genuinely happens
   (outreach stops, future lookups are blocked) and explicitly says deletion is the target
   design's behaviour, not implemented here.
4. **Fixed: consent withdrawal had an async race.** `withdrawConsent()` in the Farmer Call
   simulator called `setStep('withdrawn')` before `withdrawAllConsent()` had resolved, so
   the UI could show "withdrawn" slightly ahead of the ledger write actually completing.
   The write is now awaited first.
5. **Fixed: the determinism test didn't prove determinism.** `evaluateCoverage()` always
   stamped results with `new Date().toISOString()` internally, so two "identical" calls
   legitimately produced different `sourceTimestampIso` values — true, but the old test
   only compared `verdict` + `reasonCode`, silently hiding that the full result object
   was never checked. The function now accepts an optional `now` override; the test
   passes a fixed clock and asserts the entire result object is byte-for-byte identical.
6. **Fixed: empty storage and storage failure were indistinguishable.** Every store read
   (`listAllCases`, `listAllPmKisanCases`, `getCase`) caught all errors and returned the
   same empty/`null` shape a genuinely empty table would return. These now return an
   explicit `failed` flag (and `errorMessage` where relevant), and the Officer Dashboard
   shows a distinct "could not load the case store" state instead of misreporting a read
   failure as "no cases yet".
7. **Fixed: sequence generation silently fell back to a collision-prone ID on failure.**
   `getNextSeq()` used to catch any read/write error and return a `Date.now()`-derived
   pseudo-sequence — two failures in the same second could collide and silently overwrite
   or mismatch an existing case. It now throws a `SequenceGenerationError` that
   `submitEventReport()` / `submitPmKisanCase()` propagate as a genuine submission failure,
   shown to the user instead of hidden behind a guessed ID. Dedup-index degradation is
   likewise now flagged on the case record (`dedupCheckDegraded`) instead of swallowed.

Test suite grew from 28 to 34 assertions to cover items 1, 5 and 6 above, including a
regression guard that paddy inundation is never asserted as the same settled verdict as a
well-established peril like hail.


## Fourth pass — added the one genuine AI model call

Reviewer feedback: "AI ka kaam lagbhag zero hai" (there's almost no AI doing anything) —
the only "intelligence" in the build was a deterministic rules engine, which is
intentionally NOT AI (the report's own design separates "AI extracts, rules engine
decides"). For an AI-track submission, having zero running model calls was a real,
fair gap, not a presentation problem to argue around.

**Added:** `src/domain/aiExtraction.ts` — a genuinely executed `aiClient.invoke()` call
(Claude, via the platform's AI inference bridge, registered as an `AI_INFERENCE`
integration) that extracts `{peril, dateReference, confidence, modelSummary}` from a
farmer's free-text description, using a tool-use JSON schema (never asked to return JSON
as plain text). This is wired into a new step on the Farmer Call tab: "On a smartphone?
Describe it in your own words instead" — an alternative to the keypad-only intake, aimed
at the smartphone/voice-note channel rather than replacing the keypad path (which stays
keypad-only, as the low-bandwidth design requires).

**What stays true to the report's own design, not just claimed:**
- The AI **only extracts**. It never returns a coverage verdict — that is still decided
  exclusively by the deterministic rules engine (`rulesEngine.ts`), unchanged.
- The farmer must **explicitly confirm or reject** the extraction before it is used. A
  rejection falls back to the keypad menu, not a re-guess.
- A failed model call is **shown as a failure**, not silently treated as "not sure" (that
  would misrepresent an infrastructure failure as a model judgment).

**What this does NOT fix, and is not claimed to:** real speech-to-text (Bhashini
ASR/TTS) is still not implemented — the sandbox has no outbound network access to call
that external API. The System & measures tab now shows two separate rows for this
reason: "AI extraction (free-text intake)" → BUILT (real), and "Voice AI (ASR/TTS)" →
DESIGNED, kept deliberately distinct so the one does not get credited for the other.

Added 4 new test assertions for the extraction's pure date-mapping helper (the live
model call itself is intentionally not auto-tested on every page load — it is demoed
live on the Farmer Call tab instead). Test suite: 34 → 38 assertions.


## Fifth pass — fixed a genuine standalone-render bug in preview.html

A real user-reported bug, confirmed by inspecting the actual generated HTML (not
guessed): opening `preview.html` directly in a browser (double-click, outside the
platform this prototype was built on) left the app completely blank and unresponsive —
clicking "Answer" did nothing, because React never rendered at all.

**Root cause:** the platform's build process emits a script in `<head>` that renders the
React app via `window._storageReady.then(() => render())`. `_storageReady` is meant to be
supplied by the platform's own outer frame before the page's scripts run. A second
script, further down the document, DOES handle the standalone case correctly
(`if (window.parent === window) { window._storageReady = Promise.resolve(); }`) — but it
runs AFTER the render script that already tried to read it. Outside the platform frame
(exactly the case for a judge opening this file locally), `window._storageReady` is
`undefined` at the point the render script reads it, so `.then()` throws immediately and
the whole app silently fails to mount — an empty `<div id="root">`, no error visible
without opening the browser console.

**Fix:** added a small shim script at the very top of `<head>`, before anything else,
that defines `window._storageReady = Promise.resolve()` ONLY when there is no parent
frame (`window.parent === window`) — i.e. only in the standalone case this file is
actually distributed for. Inside the real platform frame this condition is false, so the
shim is a complete no-op and the platform's own behaviour is unchanged. This is the fix,
not a workaround: it makes the root cause (the read-before-write ordering) harmless in
exactly the one case where it was breaking anything, without touching the app's own
source code (`src/`) at all — the bug was in the build's bootstrap sequence, not in any
business logic.
