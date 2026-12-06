# Known limitations

- **Synthetic data only.** No real farmer, policy or scheme data; government connectors are mocked and labelled.
- **Storage is this browser's localStorage / IndexedDB**, not PostgreSQL. Data stays on the demo machine.
- **Speech** uses the browser's recogniser and voices as a stand-in for Bhashini. Accuracy and latency are measured only on the demo device (HUD timings, Speech test tab); no figure is claimed in the docs. Recognition needs internet in Chrome/Edge.
- **Voice quality** depends on installed voices (Edge has the most natural Hindi). A recorded human voice pack replaces the fixed prompts; lines with live data still use the speech engine.
- **Odia** prompts are a draft; without an or-IN voice they are read approximately by the Hindi voice, and Odia recognition falls back to the Hindi recogniser (shown on screen).
- **D3 model reader** needs `server/server.mjs` with an API key; it was tested only against a fake local endpoint.
- **Storm-day simulation** uses a synthetic population and stated assumptions (answer rates, one retry). Risk order reaches high-score farmers first by design; whether the score's factors predict missed reports must be measured in the pilot. Weights are not learned.
- **Telephony and SMS are simulated**; no real call is placed and no SMS is sent.
- **Identity levels L2/L3** are gated in the workflow but not backed by real verification infrastructure.
- **Coverage rules** follow public PIB / parliament information as read by the team; final PMFBY guidelines and the Odisha notification must be confirmed before any pilot.
- **Type check** was not run cleanly in the build sandbox (React type packages unavailable offline); run `npm run typecheck` after `npm install`.
- **Helpline features** (missed-call callback, family SMS, person callback, CSC slots, voice reminder) write real records in this browser but place no real call or SMS. The family contact, trust code and CSC address are synthetic.
- **Trust code** is a demo of the idea; a real pilot needs codes issued at the CSC/SHG camp and a policy for lost codes.

## Fixed after an external review (6 Dec 2026)
Consent from a sentence containing a number, "pata nahi" read as "No", identity on the last 4 digits (policy borrowing
and cross-farmer erasure), scope B not enforced on the officer desk, no SMS consent path, suppression lost on reload,
time-zone dependent day anchor, pest events labelled as drought, dead code. Each fix has a test in
`tests/review-fixes.mjs`.

## Still open
- SMS replies in Odia are drafts, like all Odia text.
- Prompt read-back happens as the next prompt starts; a clear consent answer is applied first and `*` changes it.
