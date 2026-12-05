# Voice and AI features (pass of 4 Dec 2026)

Status labels: **BUILT** = in the code and tested · **SIMULATED** = works on mock data · **NOT VERIFIED** = needs a real device / real recordings.

## Where the AI is, and where it is not

| Part | What it is | What it decides | Status |
|---|---|---|---|
| Speech recognition and voice | The browser's built-in speech service (a vendor model), a stand-in for Bhashini in this prototype. | Nothing: it turns speech into a key press; answers are routed by confidence (accept, confirm with 1/*, or ask again) and every voice answer is read back. | BUILT (vendor model; accuracy: not measured until `tools/speech_eval/results.json` exists) |
| Free-text second reader (D3) | An optional language model that reads a typed description next to the keyword rules. Off by default; needs the local server and an API key. | Nothing: if the two readers disagree or either is unsure, a person reviews. | BUILT, optional; tested only against a local fake endpoint, never a live model |
| Storm-day call priority | An explainable score that orders voice calls; every point is shown to the officer. | Only the order of calls: SMS goes to everyone and deadline calls never pause. | BUILT; weights are hand-set, NOT learned |

Coverage, deadlines, escalation and PM-KISAN diagnosis are plain rules. No model decides anything.
(Same wording as `src/config/ai.ts`, shown in For judges → System & measures.)


## 1. Low-latency voice — BUILT (timings on a real device NOT VERIFIED)
- **Interim fast path:** a lone spoken digit or number word ("ek", "paanch", "5", "एक") is acted on from the first partial transcript, without waiting for the recogniser's end-of-sentence. A number that may start a longer phrase on that menu ("do …" on the date menu → "do din pehle") is never fast-pathed.
- **Stability window:** other answers ("ole", "haan", "Hindi") act once the partial transcript has held the same meaning for 320 ms.
- **Faster turn-taking:** the next prompt starts 40 ms after the screen changes (was 140 ms); the speech engine is warmed on the first gesture; short prompts are one utterance (no gap between sentences).
- **Measured live:** the call HUD shows, for every voice answer, how many ms after speech began the key was chosen and which path acted. Real numbers depend on the browser, the voice and the network; none are claimed here.

## 2. Professional Hindi voice — BUILT
- Romanised Hindi is converted to Devanagari **only for the speech engine** (`src/input/hindiScript.ts`, lexicon covers every word of the Hindi IVR script; tested). The screen keeps the Romanised text.
- Voices are ranked: neural/natural hi-IN (Edge: Microsoft Swara / Madhur) → Google हिन्दी → other hi-IN → en-IN. The HUD has a voice picker; the choice is remembered.
- **Best demo browser: Microsoft Edge** (natural Hindi voices). Chrome uses Google हिन्दी (network voice, small start delay).
- Odia: an or-IN voice is used if the browser has one; otherwise the Hindi voice reads an approximate Devanagari rendering, labelled **DRAFT** in the HUD. Odia voice is not claimed as demonstrated.

## 3. D2 read-back and change — BUILT
- Every answer taken **by voice** is read back in the farmer's own words at the start of the next prompt ("ठीक है, ओले. कब? …").
- Q2, Q3 and Q4 offer **`*` Pichhla jawab badlein** (or say "galat" / "peeche") to change the previous answer.
- Consent / withdrawal heard by voice with low confidence is still confirmed before acting. Withdrawal stays 0 then 1.
- **V1:** a second press within 400 ms on the same screen is ignored (keypad, keyboard, voice and taps).

## 4. D3 two-reader check — BUILT (model path optional)
- On "Describe it in your own words" the text is read by **Reader 1: keyword rules** (always) and **Reader 2: a language model** (only when `node server/server.mjs` runs with a key). Both readings are shown.
- Agree and both sure → the farmer confirms and continues. Disagree, or either unsure → the farmer picks the right reading, and the rules engine returns `pending_review / INTAKE_READERS_DISAGREE` (rules v2.3). Never a rejection; the case still opens.
- Without the backend the screen says "one reader only" and the keyword rules carry on, as before.

## 5. D1 speech measurement kit — BUILT (results NOT VERIFIED until recorded)
- **Judge demo → Speech test:** 17 Hindi and 4 Odia prompts across the real menus. Record in a quiet room, a noisy room and on speakerphone. Per sample: transcript, word error rate, right key or not, ms to first usable partial word, ms to final. CSV export. Shows "No data yet" until someone records.
- **`tools/speech_eval/score.mjs`:** scores transcripts from any recogniser (Bhashini, IndicConformer, Whisper) on your own phone recordings with the same parser. `example_transcripts.csv` shows the format only; it is not a result.

## Other fixes in this pass
- V3: Odia → Hindi recogniser fallback can no longer double-start listening (only the current recogniser may report).
- V4: the fallback is shown on screen.
- V5: "callback booked" is shown only if one was booked.
- V9: the free-text voice button reuses the call's recogniser (partial words shown, 9 s timeout, Odia fallback shown).
- Date parsing: "2 दिन पहले" / "दो दिन पहले" was read as "yesterday"; now "two days ago".
- Q3 (harvest) is asked only for "rain after harvest", the only cover that uses it (one question fewer).
- `#` continue: screens whose only action is "go on" accept "haan" / "aage" / `#`, so a whole call can run by voice.

## Tests
- In-app Testing tab: **137 / 137** (also `npm test`).
- Parser unit tests (`src/input/numberParser.test.ts`): **106 / 106** (19 new).
- `tests/e2e/voice_flow.py`: a full call (ring → answer → … → case) driven by a mocked microphone and speech engine in headless Chromium — 18 checks pass (fast path, read-back in Devanagari, neural voice chosen, "galat" goes back, "do din pehle" not misfired, voice continue opens the case, double-click answers one question).
- D3 with the backend was checked against a local fake model endpoint (agree → covered; disagree → `INTAKE_READERS_DISAGREE`). A real model call was not made.

## Not done / not verified
- Real microphone, real browser voices and real latency figures (needs your laptop; the HUD and the Speech test tab measure them).
- Bhashini, telephony, 8 kHz phone audio.
- Deck edits (slides 3, 5, 8) are still to do.

## Outbound call, prioritisation and voice pack
- **Ringing outbound call** (`src/input/ringtone.ts`): rings until Answer; ring stops on pickup.
- **Storm-day prioritisation** (`src/domain/priority.ts`): explainable weighted score; changes only the call order.
- **Voice pack** (`src/input/voicePack.ts`, Judge demo → Voice pack): recorded human prompts replace the speech engine for fixed lines.
- **Status readout** (`src/domain/statusReadout.ts`): key 2 / SMS STATUS.

## Hand-written spoken scripts
- `src/input/spokenScript.ts`: every fixed prompt has a natural, fully-phrased Devanagari script ("हाँ के लिए एक, नहीं के लिए दो दबाइए"); 14447 is said "चौदह चार सौ सैंतालीस"; case numbers are spelled digit by digit; calm pace (rate 0.94) with a 150 ms breath between sentences.
- Style and the Odia lines are taken from the team's AI Studio prototype (`i18n.ts` PROMPTS), adapted so every spoken key matches this call's menus. A test fails if any script speaks a key the screen does not offer.
- Odia: real Odia script with an or-IN voice; otherwise Odia written in Devanagari for the Hindi voice. DRAFT, needs a native-speaker check.
- That prototype had no audio files; its "voice" was these scripts on the browser's speech engine. Recorded human audio still goes through the Voice pack tab.

## Confidence routing

Every voice answer for which the recogniser reports a confidence is routed by it (`src/config/ai.ts` SPEECH_CONFIDENCE): at or above **high** it is accepted and read back; between **low** and **high** it is read back and the farmer presses or says 1 (right) or * (change); below **low** the question is asked again; after two misses the call moves to the numbered keypad, and if no key is pressed a human callback is booked with a low-confidence flag. The interim/stable fast paths (no recogniser confidence available) act only on a single unambiguous answer and are stored with confidence "—". **Thresholds: provisional, not yet measured (high 0.85, low 0.5)**; measured thresholds replace them only when `tools/speech_eval/results.json` exists (docs/MEASUREMENT_PROTOCOL.md). Each answer's source, confidence and confirmation is stored on the case (`answersMeta`) and shown to the officer; transcripts are erased on consent withdrawal.
