# Build and reproducibility

One build path, public packages only.

```bash
npm install          # react, react-dom; dev: esbuild, typescript, React types
npm test             # consistency check + parser unit tests + in-app Testing-tab suite + guardrail tests, in Node
node tests/parser-property.mjs     # property-based parser tests (fixed seed, 12,000 cases x 8 properties)
node tests/parser-adversarial.mjs  # reject set: number words that are not answers must be refused; mixed yes/no + number
node tests/parser-targeted.mjs     # targeted tests that kill parser mutants (all four parser files run inside npm test)
npm run build        # esbuild -> index.html (single self-contained file)
npm run typecheck    # tsc --noEmit
npm run serve        # optional backend: serves the app, /api/extract (needs ANTHROPIC_API_KEY), /api/weather
python3 tests/e2e/voice_flow.py    # optional, needs Python Playwright + Chromium
python3 tests/e2e/inbound_flow.py
python3 tests/e2e/ease_of_use.py
python3 tests/e2e/pmkisan_flow.py
python3 tests/e2e/privacy_flow.py
```

## What was run for this build (6 Dec 2026)
- `index.html` was rebuilt from the current `src/` with `node build.mjs` (esbuild 0.28.2, React 19.2.8 — the versions pinned in `package.json`).
- `npm test`: consistency check, parser unit tests, the in-app suite and `tests/guardrails.mjs` (deck guardrails G1, G2, G7, G8 on the real domain code).
E2E (headless Chromium with a mocked microphone and speech engine): `python3 tests/e2e/run_all.py` runs all eight suites (including `static_host`, which serves the folder like GitHub Pages) and records the counts.
- `tsc`: run in the build sandbox without React's type packages (not available offline). 13 genuine type errors were found and fixed (withdrawal.ts, rulesEngine.test.ts, PhoneHome.tsx); every remaining error is a missing-React-types error. Run `npm run typecheck` after `npm install` to confirm a clean result.
- There is no `package-lock.json` yet: run `npm install` once on a networked machine and commit the lockfile so `npm ci` works from a fresh clone.

## Notes
- No API keys are stored in the repository. The optional AI reader reads `ANTHROPIC_API_KEY` from the environment of `server/server.mjs` only.
- All data in the app is synthetic. Browser storage keys start with `haqsetu:` (demo data), `haqsetu-voice-pref`, `haqsetu-speech-eval-v1`; the voice pack is in IndexedDB `haqsetu-voicepack`.

Last full run: parser 106/106 · in-app 162/162 · e2e voice_flow 19 · inbound_flow 25 · ease_of_use 6 · pmkisan_flow 10 · privacy_flow 13 · confidence_flow 10 · pest_flow 8 · static_host 5 · guardrails 15 · parser properties 84,002 checks · adversarial reject set 0 false accepts of 432, all 12 mixed yes/no cases correct · parser targeted 18 (each e2e suite also asserts zero page and console errors; 6 Dec 2026)
