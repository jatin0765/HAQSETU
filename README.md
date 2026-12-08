# HAQSETU · Ek Call. Aapke Haq Tak.

**An SMS and voice desk that reaches a keypad-phone farmer first, and follows up until his crop-loss report is filed in time.**

Team **Runtime Raita** · Graphic Era Deemed to be University
Code Relay 5.0, IIT Bhubaneswar · Web2 Track · AI for Bharat · **Sub-track 02: Healthcare, Education & Rural Livelihoods** (farmer alert and registry desk)

| | |
|---|---|
| **Live demo** | [jatin0765.github.io/HAQSETU](https://jatin0765.github.io/HAQSETU/) |
| **Demo video (3 min)** | [Watch on YouTube](https://youtu.be/qsomvM3MI-g) |
| **Version** | 1.0.2 · all data is synthetic · no API keys needed for the core journey |

### At a glance
- **Who:** smallholder farmers on keypad phones, in Hindi and Odia, with a CSC or Saathi assisted mode.
- **What:** a weather or pest alert, then a call; the loss report by keypad or voice; a case that is followed up until a person files it with 14447 or the Crop Insurance App.
- **Why it is safe:** no model decides coverage, deadlines or claims; consent is fail-closed; every step is in a hash-chained audit log; an unsure answer always goes to a person.
- **Try it:** open the live demo, press **Send area alert SMS**, then the green key.

---

## Contents
1. [The problem](#1-the-problem)
2. [What HAQSETU does](#2-what-haqsetu-does)
3. [Key features](#3-key-features)
4. [Quick start](#4-quick-start)
5. [Three-minute demo](#5-three-minute-demo)
6. [Design pillars](#6-design-pillars)
7. [Where the AI is, and where it is not](#7-where-the-ai-is-and-where-it-is-not)
8. [Failure handling](#8-failure-handling)
9. [Safety guarantees](#9-safety-guarantees)
10. [Architecture and tech stack](#10-architecture-and-tech-stack)
11. [Privacy and data](#11-privacy-and-data)
12. [Accessibility and inclusion](#12-accessibility-and-inclusion)
13. [Scale and cost](#13-scale-and-cost)
14. [Testing and quality](#14-testing-and-quality)
15. [Project structure](#15-project-structure)
16. [Round 1 ground rules](#16-round-1-ground-rules)
17. [Limitations and next steps](#17-limitations-and-next-steps)
18. [Documentation](#18-documentation)
19. [Team](#19-team)

---

## 1. The problem

**The last user:** a small insured paddy farmer in cyclone-prone coastal Odisha. He has a keypad phone, reads little, speaks Odia, and his son works in another city. *(Composite persona from public sources; the validation plan is in [`docs/VALIDATION_KIT.md`](docs/VALIDATION_KIT.md).)*

**What he loses today:** under PMFBY, localised losses and losses to cut crop drying in the field must be reported within **72 hours**. Reports can go through 14447, the Crop Insurance App, the bank, the agriculture office or a CSC. But he must know the rule, remember it in a storm and act in time; some covers also need a geotagged app photo. A late report puts at risk the claim on a crop he has already paid premium for. We found no service that calls him first about it.

**Second problem:** a stuck PM-KISAN instalment, usually caused by an unmet check such as land seeding or Aadhaar-bank linking.

---

## 2. What HAQSETU does

| Step | Who | What happens |
|---|---|---|
| 1. Alert | System | An official weather alert sends opted-in farmers a Hindi SMS with the toll-free number, then a call (a pest alert sends an SMS only). A missed call is free and HAQSETU rings back. **An alert never starts the clock.** |
| 2. Language and consent | Farmer | Hindi or Odia. He hears his trust code and "we never ask for OTP, PIN or bank details". Consent is taken by key, one scope at a time. |
| 3. What happened | Farmer | Cause, date and plot, by keypad or voice. Every voice answer is read back; an unsure answer is confirmed; `*` changes it. "Not sure" goes to a person, never "window closed". |
| 4. Quick check | System | A versioned rule table checks policy and peril. It **never says "not covered"**. If unsure: "not confirmed", human review, and a person still files. |
| 5. Report at once | CSC, officer or Saathi | A person files via 14447 or the app (with a geotagged photo where the rules require it). Filing never waits for an officer. |
| 6. Deadline Guardian | System and officer | Counted from 00:00 of the date he gives: SMS + short voice call at 30 h, officer flag at 36 h, call at 48 h, senior officer at 60 h. Overdue steps fire at once. |
| 7. Assistance file | Saathi or CSC | Land, policy and bank seeding come from records, not papers. The helper adds the ticket and photo. With consent, his son gets an SMS copy. |
| 8. Review and track | Officer | An officer reviews the file; **the insurer decides the claim**. The farmer hears his status any time (key 2 or SMS STATUS); key 9 reaches a person. |

**Second path, stuck PM-KISAN payment (menu 3):** he keys the last 4 digits of his scheme reference, hears the status (eKYC, land or bank seeding, name mismatch) and the next step in Hindi or Odia; a case and an SMS follow. Never the OTP.

**HAQSETU never files, approves or rejects a claim, never promises payment and never guesses a date.**

---

## 3. Key features

### For the farmer (keypad phone, no app, no data)
- **Proactive alert:** an official weather alert sends opted-in farmers a Hindi SMS and then a call; a pest alert sends an SMS with where to get advice (no pesticide doses are ever given).
- **Call in, or give a free missed call:** HAQSETU rings back. An outbound call rings until he answers; an unanswered call is logged as "not reached", with no case and no clock.
- **Hindi and Odia, switchable mid-call:** natural spoken Hindi; Odia lines are marked as drafts until a native speaker checks them.
- **Keypad or voice for every answer:** every voice answer is read back ("Theek hai, ole"); an unsure answer must be confirmed with 1, and `*` changes the last answer.
- **Trust before data:** each registered farmer hears his own trust code and "we never ask for OTP, PIN or bank details"; he can hang up and call 1800-000-4247 back to check.
- **Consent by key, scope by scope:** lookup, sharing with the officer and insurer, Saathi view and a family SMS copy; 0 then 1 withdraws at any time.
- **Status any time:** key 2 reads the case's last steps; key 9 reaches a person; key 4 books a CSC visit.
- **Resume after a dropped call:** the next call picks up where he stopped, without asking the same questions again.
- **SMS-only path** for farmers who cannot talk on the phone: `HAQ OLE KAL` opens a case, `HAAN` allows reminders, `STATUS` reads it, `STOP` withdraws consent, `HELP` lists the commands.
- **Stuck PM-KISAN payment (menu 3):** the last 4 digits of his scheme reference give the status (eKYC, land or bank seeding, name mismatch) and the next step, plus a case and an SMS.

### For the officer
- **Live queue sorted by hours left**, with uncertain cases near the top and completed cases last; masked farmer IDs.
- **Sharing consent enforced:** a case appears with details only when the farmer agreed to share it (scope B); otherwise the desk shows only that a case is hidden.
- **Clear case states:** AT RISK, UNCERTAIN, PHOTO DUE, COMPLETE. A 14447 ticket alone is not "complete" while a required photo is due.
- **Actions:** record the 14447 ticket and photo, mark reviewed, escalate, send a CSC visit, merge near-duplicates, close with a written outcome. A closed case is locked.
- **Per-answer evidence:** each answer shows whether it came from the keypad or voice, and the speech confidence.
- **Deadline Guardian alerts:** flag at 36 h, call at 48 h, senior officer at 60 h, automatic routing to a backup officer when the assigned officer is away.
- **Audit log viewer** with a hash-chain integrity check.

### For CSC operators and Saathi helpers
- **Assisted mode:** a Saathi drafts the report with the farmer; the CSC checks identity and files via 14447 or the Crop Insurance App.
- **Offline CSC queue:** reports taken without network keep one provisional case ID and sync later without creating duplicates.

### For judges (inside the prototype)
- **3-minute guided demo**, a **failure panel** with 7 live switches (source down, noisy audio, call drop, sources disagree, SMS fails, officer away, farmer unreachable) and 3 one-click drills.
- **Scale & cost:** a storm-day simulation with an explainable call-priority score.
- **System & measures:** the "where the AI is" table, read from the same config the code uses.
- **Testing:** the in-app test suite runs in the browser.
- **Voice pack:** record a real voice for each fixed prompt; recorded prompts replace the speech engine.
- **Demo clock:** +6 h, +12 h, +24 h jumps to show the Deadline Guardian working.

---

## 4. Quick start

**Fastest:** open the [live demo](https://jatin0765.github.io/HAQSETU/) in Microsoft Edge or Chrome.

**No install, offline:** download the repository and open `index.html` in Microsoft Edge (most natural Hindi voice) or Chrome. Everything runs in the browser on synthetic data.

**With live rainfall (optional):**
```bash
node server/server.mjs          # then open http://localhost:8787
```
The optional free-text AI reader also needs `ANTHROPIC_API_KEY` set on the server. It is off by default, the key never reaches the browser, and nothing in the core journey depends on it.

**From source:**
```bash
npm install
npm test            # consistency check, unit tests, in-app suite, guardrails, parser tests
npm run build       # rebuilds index.html from src/
python3 tests/e2e/run_all.py   # browser tests (needs Python + Playwright)
```
Details: [`BUILD.md`](BUILD.md).

---

## 5. Three-minute demo

1. **Alert.** In *Farmer → Demo controls*, press **Send area alert SMS**. Open the SMS on the flip phone and press the **green** key to call HAQSETU (or use *HAQSETU calls Ramesh* for the outbound call).
2. **Call.** Choose Hindi → consent → cause, day, plot by keypad or voice ("ole", "kal", "ek"). Each voice answer is read back.
3. **Case opens** with *insurance report NOT filed yet*. Press **+24 h** on the demo clock: the Deadline Guardian sends the 30 h SMS and flags the officer.
4. **Officer.** *CSC & Officer → Officer dashboard* (demo badge `OFC-0231`, password `haqsetu`, code shown on screen): record the 14447 ticket and the photo. The case turns **COMPLETE** and reminders stop.
5. **Status.** On a call, key **2** reads the case's last steps; **9** reaches a person; **4** books a CSC visit.
6. **Failure path.** Press **0** then **1** to withdraw consent, reload the page, press **+24 h** three times: no farmer SMS or call goes out, and the case record stays with the officer.
7. **For judges.** *Failure panel* (7 live switches, 3 one-click drills), *Scale & cost* (storm-day simulation), *System & measures* (where the AI is), *Testing* (in-app suite).

---

## 6. Design pillars

All six pillars are implemented and can be seen in the journey.

| Pillar | Where it applies | Why the solution fails without it | Evidence |
|---|---|---|---|
| **1. Privacy and consent** (compulsory) | Steps 2, 3, 7 | A relative or an officer could watch his claim, and farmers would stop answering | 4 consent scopes; 0 then 1 or SMS STOP withdraws; fail-closed; `tests/e2e/privacy_flow.py`, `tests/guardrails.mjs` |
| **2. Inclusive access** | Every step | A farmer who cannot read, see, hear or use an app cannot report at all | Voice or keypad in Hindi/Odia, read-back, slower voice; blind: voice, deaf: SMS + CSC, speech-impaired: keypad; Saathi and CSC assisted mode |
| **3. Low bandwidth and offline** | Steps 1, 3, 5 | A bad line loses or duplicates reports | 2G call and SMS, free missed call, resume after a dropped call, offline CSC queue syncing with one case ID, duplicate merge by a person |
| **4. Interoperability** | Steps 1, 4–8 | He repeats his story and carries papers to every desk | Policy, land, bank seeding and PM-KISAN from records (demo adapters, labelled); Open-Meteo rainfall; a person files via 14447 |
| **5. Auditability and oversight** | Steps 4–8 | A wrong answer cannot be traced or undone | SHA-256 hash-chained audit log (input, source, rule version, speech confidence); farmer status on key 2; officer reviews every file and closure |
| **6. Scale and operations** | Outreach | A storm day breaks the system | SMS to all first, voice in waves ordered by an explainable risk score; four load levels; first-district rollout plan |

---

## 7. Where the AI is, and where it is not

| Part | What it is | What it decides | Status |
|---|---|---|---|
| Speech recognition and voice | The browser's built-in speech service (a vendor model), a stand-in for Bhashini in this prototype. | Nothing: it turns speech into a key press. Answers are routed by confidence (accept, confirm with 1 / `*`, or ask again; two misses go to the keypad, then a human callback). Every voice answer is read back. | Built. Accuracy is **not measured** until `tools/speech_eval/results.json` exists (see [`docs/MEASUREMENT_PROTOCOL.md`](docs/MEASUREMENT_PROTOCOL.md)). Thresholds 0.85 / 0.5 are provisional. |
| Free-text second reader (D3) | An optional language model that reads a typed description next to the keyword rules. Off by default. | Nothing: if the two readers disagree or either is unsure, a person reviews. | Built, optional; tested only against a local fake endpoint, never a live model. |
| Storm-day call priority | An explainable score that orders voice calls; every point is shown to the officer. | Only the order of calls: SMS goes to everyone and deadline calls never pause. | Built; weights are hand-set, not learned. |

**Coverage, deadlines, escalation and PM-KISAN diagnosis are plain rules. No model decides anything.** A wrong answer can cost a farmer his claim, so decisions stay with rules and people.

---

## 8. Failure handling

| Failure | What the system does | How a person finds out |
|---|---|---|
| Speech not understood | An unsure answer is read back to confirm; two unclear tries move to the keypad; then a human callback is booked. It never guesses. | Callback queue with a low-confidence flag |
| Report not complete in time | Messages say "NOT filed" until a ticket exists; at-risk cases go to a backup officer; the clock keeps running | Queue-age alert; the case stays red until complete |
| He does not trust the call | Every call says we never ask for OTP, PIN or bank details; he can hang up and call 1800-000-4247 back to check; a CSC visit is offered | "Not reached" on the officer screen |
| Source API down, or sources disagree | "Pending, not confirmed"; filing goes ahead | Officer review flag |
| Unknown or old event date | Officer flagged at once; never "window closed" | Uncertain case at the top of the queue |
| Drought or pest | Human review; no 72-hour promise | Review flag |
| Call drop or missed call | HAQSETU calls back and resumes where he stopped; timers are rebuilt from the event date | Contact log |
| Consent cannot be read or saved | Treated as not given: no lookup, no SMS, no call | Officer flag |
| Ambiguous spoken answer ("nahi ek", "ek minute ruko") | Refused and asked again; never recorded as an answer | Read-back and input log |

The prototype has **7 live failure switches and 3 one-click drills**: source down, noisy audio, call drop, sources disagree, SMS fails, officer away, farmer unreachable.

---

## 9. Safety guarantees

These rules are enforced in code and checked by automated tests on every `npm test` run, not just written down.

| Guarantee | How it is enforced | Test |
|---|---|---|
| The farmer is never told "covered" or "not covered" | Every farmer-facing line (screen, spoken Hindi and Odia, SMS, voice-pack prompts) is scanned; the insurer decides | `tests/guardrails.mjs` (G1) |
| An alert never starts the 72-hour clock | Deadlines are computed only from the event date the farmer gives (from 00:00 of that day) | `tests/guardrails.mjs` (G2) |
| Overdue reminders fire at once, and a dropped call never resets the clock | The Guardian rebuilds its timers from the event date | `tests/guardrails.mjs` (G8) |
| A closed case cannot be changed | Every officer action on a closed case is refused | `tests/guardrails.mjs` (G7) |
| Withdrawal is honest | The audit log records exactly what was withdrawn, erased and kept, including any step that failed | `tests/guardrails.mjs` (G5) |
| Consent fails closed | If the consent record cannot be read or saved, there is no lookup, no SMS and no call | in-app suite, `tests/e2e/privacy_flow.py` |
| An ambiguous answer is never recorded | "ek minute ruko" (wait a minute), "nahi ek" (no + one), "main ek kisan hoon" (a sentence, not consent) and "pata nahi" (not "No") are refused and asked again | `tests/parser-adversarial.mjs`, `tests/review-fixes.mjs` |
| The officer sees a case only with sharing consent | Without scope B the desk hides peril, date, policy and survey details | `tests/review-fixes.mjs` |
| Identity uses the full number | A different number with the same last 4 digits is a stranger: it never uses anyone's policy and erasure never touches its data | `tests/review-fixes.mjs` |
| An unregistered number hears no status | Status needs the registered number (PM-KISAN: the reference's last 4 digits) | `tests/e2e/privacy_flow.py` |
| No model decides anything | Coverage, deadlines, escalation and PM-KISAN diagnosis are plain, versioned rules | rules-engine tests in the in-app suite |

---

## 10. Architecture and tech stack

```mermaid
flowchart LR
    F["Farmer<br/>keypad phone"] --> IVR["IVR + SMS<br/>keypad · voice · missed call"]
    IVR --> V["Voice AI<br/>speech in/out, confidence routing"]
    IVR --> C["Consent ledger<br/>4 scopes, fail-closed"]
    C --> R["Event + coverage rules<br/>versioned, never 'not covered'"]
    R --> K["Case store"]
    K --> G["Deadline Guardian<br/>72 h from the event date"]
    G --> O["Officer and CSC desks"]
    K --> A["Hash-chained audit log"]
    O -->|"ticket + photo via 14447 / app"| K
    S["Records: policy, land, bank,<br/>PM-KISAN (demo adapters)"] --> R
    W["Open-Meteo rainfall<br/>official alert feed"] --> IVR
```

| Layer | Prototype (built) | Pilot (designed) | Why |
|---|---|---|---|
| Speech to text | Browser speech service | Bhashini, IndicConformer or Whisper small, chosen on one Hindi/Odia phone-audio test set | Free, made for Indian languages; IndicConformer can run locally for privacy |
| Text to speech | Browser voice, plus recorded prompts | Bhashini TTS | Natural Hindi/Odia at low cost |
| Intent | Keyword rules (cause keys 1 to 8) | Same | Predictable, auditable; no model decides |
| App | React 19 + TypeScript, built into one `index.html` with esbuild | Same front end | Runs offline, no install |
| Server | Small Node server (live rainfall, optional AI reader) | Python, FastAPI, PostgreSQL, Redis | Free and open source; server scheduler for reminders |
| Telephony | Flip-phone simulator | Asterisk or a cloud IVR trial | |

**Built, simulated, designed.**
- **Built and tested:** rules engine, consent ledger with verified withdrawal and erasure, case store with duplicate handling, Deadline Guardian, officer and CSC desks, hash-chained audit log, SMS commands, offline CSC queue, outbound ringing call, voice with read-back and confidence routing, pest path, PM-KISAN path, storm-day prioritisation, speech measurement kit.
- **Simulated (labelled "demo data"):** telephony and SMS gateway, PMFBY / PM-KISAN / land / bank connectors, official alert feed.
- **Designed, not built:** Bhashini ASR/TTS, real IVR, FastAPI + PostgreSQL + Redis backend, real identity verification.

**Data:** synthetic farmers, policies and scheme records, plus open rainfall data (Open-Meteo). No real personal data.
**Interface:** voice, keypad and SMS for the farmer; web desks for the officer and CSC.

---

## 11. Privacy and data

| | |
|---|---|
| **Collected, and why** | Mobile, language, call time (to reach him); scheme ID, village, plot, policy, event (to report the loss); son's number only with consent (for the SMS copy) |
| **Never collected** | OTP, UPI or ATM PIN, bank password, spoken Aadhaar number, location tracking |
| **Consent** | Taken by key on the call, in four scopes: A lookup, B sharing with officer and insurer, C Saathi view, D family SMS |
| **Withdrawal** | 0 then 1 on any call, or SMS STOP. Consent-based use stops at once; data not legally required is erased; the case record and audit chain are kept and the screen says so. Withdrawal is verified by re-reading the ledger. |
| **Fail-closed** | If consent cannot be read or saved, it counts as not given: no lookup, no SMS, no call |
| **Who sees what** | Officers see masked IDs; the helper and insurer see only what the report needs; an unregistered caller hears no status |
| **Retention** | Case record and audit chain kept after withdrawal; the period is to be fixed with the department and counsel ([`docs/PILOT_READINESS.md`](docs/PILOT_READINESS.md)) |

---

## 12. Accessibility and inclusion

| Area | What we did | How it was checked |
|---|---|---|
| Low literacy | Every step works by voice or keypad; nothing has to be read | e2e voice and keypad suites |
| Blind users | The whole journey is spoken; every answer is read back | `tests/e2e/voice_flow.py` |
| Deaf or speech-impaired users | SMS-only commands and the keypad; CSC assisted mode | `tests/e2e/inbound_flow.py`, in-app SMS command tests |
| Language | Hindi and Odia, switchable mid-call; Devanagari and Odia digits (१, ୧) understood in spoken answers | `tests/parser-property.mjs` |
| Contrast | All text meets WCAG AA (4.5:1) in both light and dark themes | automated contrast audit, 5 Dec 2026 |
| Text size | Every control and information label is at least 12 px; only decorative phone labels (keypad letters, status bar) are smaller | automated text-size audit |
| Screen sizes | No horizontal scrolling at 360, 390, 768, 1024 and 1440 px | automated viewport audit |
| Assisted mode | Saathi and CSC operators can complete the report with the farmer | e2e and in-app suites |

---

## 13. Scale and cost

*Assumptions, not measured costs.*

| Item | Estimate |
|---|---|
| Pilot | One coastal district, about 50,000 insured farmers |
| Voice call, 3 minutes | about Rs 2.5 to 5 (telephony Rs 1.5 to 3, speech Rs 1 to 2) |
| SMS | about Rs 0.15 to 0.25 each |
| Normal pilot month (5,000 calls, 50,000 SMS) | about Rs 20,000 to 37,500 |
| Storm day: SMS to 20,000 farmers | about 40 minutes at 500 a minute; Rs 3,000 to 5,000 |
| Storm day: calling all 20,000 on 30 lines | about 17 hours at 1.5 min a call, 33 hours at 3 min; so voice goes only in risk-ordered waves, and deadline calls never pause |
| Inbound peak | about 300 three-minute calls in the peak hour keeps about 15 lines busy on average; 30 planned for bursts |

**First-district rollout:** prototype on synthetic data (done); build first: a phone-line speech test, then a real IVR and SMS trial; month 2, one block with 10 CSCs and officer training; months 3 to 4, one coastal district with 50 CSCs, ready before the 2027 Kharif monsoon. Run by the district agriculture office with the CSC network.

---

## 14. Testing and quality

### Test suites

| Suite | What it covers | Size |
|---|---|---|
| Parser unit tests | Spoken-answer parsing: number words, yes/no, labels, dates, Hindi and Odia | 106 tests |
| In-app suite | Rules engine, consent ledger, withdrawal and erasure, Guardian ladder, case store, SMS commands, PM-KISAN path, scale arithmetic (also runs in *For judges → Testing*) | 162 tests |
| Guardrails | The safety guarantees above, run on the real domain code | 15 checks |
| Parser properties | 12,000 generated answers (fixed seed) × 8 properties: never a key outside the menu, two numbers refused, case and punctuation do not matter, native digits understood | 84,002 checks |
| Adversarial reject set | 432 trials of number words that are not answers ("ek minute ruko", "mere do khet hain"), plus 12 mixed yes/no + number cases | 0 false accepts |
| Targeted parser tests | Best-alternative selection, label tie-breaks, the "#" continue rule, fuzzy words, interim early-accept, date phrases | 18 tests |
| External-review fixes | Consent from sentences, "pata nahi", full-number identity, cross-farmer erasure, SMS consent (`HAAN`), sharing consent on the officer desk, reload-safe suppression, IST day anchor, pest label | 36 tests |
| Browser (e2e) | Eight suites in headless Chromium with a mocked microphone and speech engine: voice, inbound calls, ease of use, PM-KISAN, privacy, confidence routing, pest alerts, and **static hosting** (serves the folder like GitHub Pages: root URL, full journey, officer dashboard, no failed requests) | 96 checks; a suite that crashes counts as a failure |
| Docs-vs-code consistency | Fails the build if a doc quotes a stale test count or a known-false phrase | every run |

### Other measurements (5 Dec 2026, mocked speech, headless Chromium)

| Measure | Result |
|---|---|
| Key press to next prompt on screen | p50 under 25 ms |
| Key press during speech | speech stops in every run (barge-in) |
| Microphone open while the system is speaking | never (no echo risk) |
| Two recognisers running at once | never |
| Mutation testing on the parser | 87.5% of mutants caught (70 of 80); the survivors are listed in the QA audit |
| Static security scan | no secrets, no `eval`, no raw HTML injection, no debug code; reproducible, byte-identical build |
| Console errors | zero, on every browser suite, including the static-hosting suite that serves the app the way GitHub Pages does |

Two reviews found and fixed issues before release: an internal QA audit (a coverage-sounding line, consent accepted from "nahi ek", native digits) and an external panel review (consent accepted from a sentence, "pata nahi" read as "No", identity on the last 4 digits, sharing consent not enforced on the officer desk). Each fix has a regression test. Full report: [`docs/QA_AUDIT_2026-12-05.md`](docs/QA_AUDIT_2026-12-05.md).

**Recogniser accuracy on real phone audio is not measured yet.** Parser results are on written transcripts; the measurement plan is in [`docs/MEASUREMENT_PROTOCOL.md`](docs/MEASUREMENT_PROTOCOL.md).

Last full run: parser 106/106 · in-app 162/162 · e2e voice_flow 19 · inbound_flow 25 · ease_of_use 6 · pmkisan_flow 10 · privacy_flow 13 · confidence_flow 10 · pest_flow 8 · static_host 5 (each e2e suite also asserts zero page and console errors; 6 Dec 2026)

---

## 15. Project structure

```
HAQSETU/
├── index.html            # the whole app in one file (built from src/): open it in a browser
├── build.mjs             # esbuild: bundles src/ into index.html using src/template.html
├── src/
│   ├── domain/           # rules engine, consent ledger, withdrawal, case store, Deadline Guardian,
│   │                     # outreach, PM-KISAN helpdesk, SMS commands, offline queue, retention
│   ├── input/            # number parser, speech recognition, text to speech, read-back, prompts
│   ├── components/       # flip phone, call simulator, officer and CSC desks, judge tabs
│   ├── config/           # sub-track label, where-the-AI-is table
│   └── platform/         # storage and optional server bridge
├── server/server.mjs     # optional: live rainfall and the optional AI reader
├── tests/                # unit, guardrail, parser and consistency tests; e2e/ browser suites
├── tools/speech_eval/    # speech measurement kit
└── docs/                 # architecture, rules, privacy, pilot readiness, QA audit, changelog
```

---

## 16. Round 1 ground rules

| Rule | How we meet it |
|---|---|
| Free to enter, no paid tools or keys needed | The full journey runs offline in `index.html`; the optional AI reader is off by default |
| Synthetic, anonymised or open data only | Synthetic farmers and records; open rainfall data |
| Never commit API keys | No keys in the repository or the built page; the optional key is read from the server environment |

---

## 17. Limitations and next steps

**Prototype limits (by design):** telephony, SMS and government data connectors are simulated; reminders run while the dashboard is open (a server scheduler in the pilot); data lives in browser storage; officer sign-in is a demo; Odia lines are drafts awaiting native-speaker review.

**Next steps:**
1. Measure Hindi and Odia speech on 8 kHz phone audio ([`docs/MEASUREMENT_PROTOCOL.md`](docs/MEASUREMENT_PROTOCOL.md)).
2. Validate the problem with farmers and CSC operators ([`docs/VALIDATION_KIT.md`](docs/VALIDATION_KIT.md)).
3. Clear the pilot checklist: district approval, data-sharing agreement, CSC onboarding, telecom registration, privacy notice ([`docs/PILOT_READINESS.md`](docs/PILOT_READINESS.md)).

Full list: [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md).

---

## 18. Documentation

| Document | Contents |
|---|---|
| [`BUILD.md`](BUILD.md) | Build, test and run instructions |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Components and data flow |
| [`docs/RULES_ENGINE.md`](docs/RULES_ENGINE.md) | Rule table, reason codes, versions |
| [`docs/PRIVACY_SAFETY.md`](docs/PRIVACY_SAFETY.md) | Consent, withdrawal, retention, fail-closed rules |
| [`docs/VOICE_AND_AI.md`](docs/VOICE_AND_AI.md) | Speech, read-back, confidence routing |
| [`docs/HELPLINE_FEATURES.md`](docs/HELPLINE_FEATURES.md) | Every helpline feature with its test |
| [`docs/BUILT_SIMULATED_DESIGNED.md`](docs/BUILT_SIMULATED_DESIGNED.md) | What is real, simulated or designed |
| [`docs/DATABASE_SCHEMA.md`](docs/DATABASE_SCHEMA.md) | Pilot database design |
| [`docs/PILOT_READINESS.md`](docs/PILOT_READINESS.md) | Approvals and compliance checklist |
| [`docs/VALIDATION_KIT.md`](docs/VALIDATION_KIT.md) | User interview kit and open business questions |
| [`docs/MEASUREMENT_PROTOCOL.md`](docs/MEASUREMENT_PROTOCOL.md) | How speech accuracy will be measured |
| [`docs/QA_AUDIT_2026-12-05.md`](docs/QA_AUDIT_2026-12-05.md) | Independent QA audit and fixes |
| [`docs/JUDGE_QA.md`](docs/JUDGE_QA.md) | Answers to likely judge questions |
| [`docs/DEPLOY_AND_DEMO.md`](docs/DEPLOY_AND_DEMO.md) | Hosting the live link and demo-day checklist |
| [`docs/CHANGELOG.md`](docs/CHANGELOG.md) | Version history |

---

## 19. Team

**Team Runtime Raita**, Graphic Era Deemed to be University

| Role | Name | Email | Phone | Year |
|---|---|---|---|---|
| Team lead | Jatin Prakash | jatinprakash814@gmail.com | 8107216802 | 3rd |
| Member 1 | Rohit Pandey | iamrohitpandey2007@gmail.com | 8791656141 | 3rd |
| Member 2 | Bhupesh Singh | pundiry213@gmail.com | 8445019136 | 3rd |
| Member 3 | Roushan Priyadarshi | roushanyadav82r4@gmail.com | 6207380618 | 3rd |
