# Changelog

## 1.0.0 (6 Dec 2026): Round 1 submission, Code Relay 5.0

First public release of the HAQSETU prototype.

**Farmer journey**
- Weather alert SMS and outbound call (pest alert: SMS only); free missed call with callback. An alert never starts the clock.
- Keypad-phone IVR in Hindi and Odia (Odia marked as draft): language, trust code, consent by key in four scopes, loss report by keypad or voice.
- Every voice answer is read back; answers are routed by speech confidence (accept, confirm, keypad, then a human callback). Number words inside sentences and mixed yes/no + number answers are refused and asked again.
- Versioned rules engine that never says "not covered"; drought, pest and unknown dates go to human review.
- Deadline Guardian counted from the stated event date: SMS + voice at 30 h, officer flag at 36 h, call at 48 h, senior officer at 60 h; overdue steps fire at once.
- Status on key 2 and SMS STATUS; key 9 reaches a person; stuck PM-KISAN payment path on menu 3.

**Privacy and oversight**
- Fail-closed consent ledger; withdrawal by 0 then 1 or SMS STOP, verified by re-reading the ledger, with erasure of data not legally required.
- Unregistered callers hear no status; officers see masked IDs; never collects OTP, PIN, bank password or Aadhaar number.
- SHA-256 hash-chained audit log; officer review before closure; closed cases are locked.

**Desks and operations**
- Officer dashboard (queue by hours left, 14447 ticket and photo, escalation), CSC and Saathi assisted mode, offline CSC queue with one case ID, duplicate handling.
- Storm-day simulation with an explainable call-priority score; seven live failure switches and three one-click drills.

**Quality**
- Single-file app (`index.html`) built with esbuild; runs offline with synthetic data and no API keys.
- Unit, in-app, guardrail, property-based, adversarial and targeted parser tests; eight browser suites including a static-host check; docs-vs-code consistency check.
- WCAG AA contrast in light and dark themes; control text at least 12 px; no horizontal overflow from 360 to 1440 px.
