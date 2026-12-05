# Speech measurement protocol (D1)

Nothing in this repo reports a speech accuracy or a confidence threshold until the team has run this protocol. Until then the app shows **"not measured"** and uses **provisional** thresholds (high 0.85, low 0.5), labelled as such in For judges → System & measures and on the officer's "How he answered" card.

## 1. What to record (synthetic phrases only)

- **30–40 utterances** covering **every menu answer**: language (Hindi / Odia), yes / no, each cause (1–8, including "keet ya rog"), each "when" answer, plot 1 / 2, and the commands "dobara", "dheere boliye", "galat".
- **At least 3 speakers** (team members or volunteers who agree), different ages and voices.
- **Two conditions:** quiet room, and noisy (a fan, traffic or a TV at normal volume).
- **Phone speaker held at normal distance**, as a farmer would hold a keypad phone; speak naturally, not slowly.
- **No real farmer audio, no personal data.** Only the fixed menu phrases. Audio is not stored by the app; only the transcript, the recogniser's confidence, the key it maps to and timings.

## 2. Run it

1. Open the prototype in Chrome or Edge. Settings → *Show team tools* → **Team tools → Speech test**.
2. Pick the condition (quiet / noisy), press record, say the phrase shown, repeat for every phrase and speaker.
3. **Download CSV.** The export has `heard, wer, key_ok, confidence` per sample.

## 3. Score it

```
node tools/speech_eval/score.mjs speech_results.csv --save
```

This prints, per recogniser / language / condition: n, right-key rate and mean word error rate; then the right-key rate per confidence bucket and **recommended thresholds**: `high` = the lowest confidence at which the right-key rate is at least 95 %, `low` = the lowest at which it is at least 70 % (at least 5 samples above the threshold). `--save` writes `tools/speech_eval/results.json` and refuses example rows.

## 4. Rebuild

```
node build.mjs
```

The build embeds `results.json` if it exists. The System tab then shows n, WER, right-key rate, the per-bucket table and the date, and the call uses the measured thresholds (no longer "provisional"). If `results.json` is absent, nothing is shown as measured.

## 5. Report honestly

Quote n, the speakers, the conditions and the date with every figure. Fewer than 30 samples is a smoke test, not an accuracy figure. Do not merge samples from different recognisers or languages into one number.
