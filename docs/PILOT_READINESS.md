# Pilot readiness: what must be true before one block goes live

This is a checklist, not a claim. Nothing here is done yet unless it says DONE. Legal and scheme details
are marked TO BE CONFIRMED until the department or counsel confirms them against the current official text.

## 1. Who owns it (proposed)
| Role | Proposed owner | Status |
|---|---|---|
| Programme owner, budget | District Agriculture Office | To be agreed |
| Day-to-day operations | Block agriculture officer + CSC network | To be agreed |
| Insurance filing | The farmer, CSC operator or officer, via 14447 / Crop Insurance App (HAQSETU never files) | By design (DONE in prototype) |
| Claim decisions | The insurer only | By design (DONE in prototype) |
| Technical operator | Team / chosen vendor under the department | To be agreed |

## 2. Approvals and agreements needed before a pilot
| Item | Why | Status |
|---|---|---|
| Written approval from the district agriculture office for one block | Authority to contact farmers about a government scheme | Not started |
| Data-sharing agreement for policy, land and bank-seeding lookups | The prototype uses demo adapters; live data needs permission | Not started |
| CSC onboarding (CSC network / state CSC office) | Operators file reports and check identity | Not started |
| Telecom: registered sender ID and message templates, DLT registration for commercial communication, and voice-call compliance under TRAI's rules | Outbound SMS and calls to farmers | TO BE CONFIRMED with a telecom partner |
| Data protection notice and consent text reviewed under the Digital Personal Data Protection Act, 2023 and its Rules | Consent must be free, specific, informed and easy to withdraw | TO BE CONFIRMED with counsel |
| Security review by the department's IT cell | Hosting, access control, logging | Not started |

## 3. Data protection (what the prototype already does, and what a pilot adds)
| Topic | Prototype (DONE, tested) | Pilot adds |
|---|---|---|
| Purpose and data minimisation | Only mobile, language, call time, scheme ID, village, plot, policy, event; never OTP, PIN, bank password, spoken Aadhaar, location | Written purpose statement in the notice |
| Consent | 4 scopes by key; a "haan"/"nahi" mixed with a number is refused and re-asked (tests/parser-adversarial.mjs) | Notice text approved by counsel |
| Withdrawal | 0 then 1 or SMS STOP; verified re-read; fail-closed; non-required data erased; case record kept (tests 138-156, privacy e2e) | Same, server-side |
| Retention | Case record and audit chain kept after withdrawal | Retention period TO BE CONFIRMED with the department and counsel |
| Who sees what | Masked IDs for officers; helper sees only what the report needs | Role-based access with real authentication |
| Breach handling | Not in prototype | Incident response plan (section 5) |

## 4. Accountability and grievance
- No AI or rule approves, rejects or confirms coverage (guardrail G1 test). The insurer decides; an officer reviews.
- Every decision step is in a hash-chained audit log (input, source, rule version, time, actor).
- A farmer can reach a person any time (key 9) and hear his status (key 2, SMS STATUS).
- Grievance route for a pilot: block agriculture office, then the state crop-insurance grievance channel. TO BE CONFIRMED.

## 5. Security and operations for a pilot
| Item | Prototype | Pilot |
|---|---|---|
| Storage | Browser localStorage (demo) | Server database (PostgreSQL) in a government-approved region |
| Reminders | Run while the dashboard is open | Server scheduler (Redis queue), runs without a browser |
| Officer sign-in | Demo password + on-screen code (labelled demo) | Department single sign-on or OTP |
| Audit log | Hash-chained in the browser | Server-side, with periodic external anchoring |
| Logging and incident response | Not in prototype | Log retention and incident reporting as required by CERT-In directions: TO BE CONFIRMED |
| Accessibility of desks | WCAG AA contrast passes; text >= 12 px except decorative phone labels | Formal accessibility audit (GIGW) |

## 6. Go / no-go for the first block
Go only when: the district office has approved in writing; the data-sharing agreement is signed (or the pilot
runs on manual officer entry only); the telecom sender and templates are registered; the notice is approved;
Hindi and Odia prompts are checked by native speakers; speech accuracy has been measured on phone audio
(docs/MEASUREMENT_PROTOCOL.md) and the keypad fallback is the default where accuracy is low.
