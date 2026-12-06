# Privacy and safety

## Data in this prototype

| Data | Where it lives |
|---|---|
| Cases, consent, SMS, call notes, audit log | This browser's localStorage |
| Typed free text | Sent to the model only if the optional backend is running |
| Voice audio | If voice mode or a mic button is used, the browser vendor's speech service may receive it. HAQSETU stores only the key, source and confidence |
| Theme and language | localStorage |

## Safeguards built

- Four consent scopes recorded and checked: A lookup/outreach, B sharing, C Saathi view, D family SMS. Withdrawal (0 then 1, or SMS STOP) goes through one path (`domain/withdrawal.ts`): all four withdrawn, non-required data erased (family-copy SMS included), and no farmer SMS or call afterwards, Deadline Guardian included; officer-side steps continue.
- Masked phone numbers in queues; officer views logged in a hash-chained log.
- No OTP, PIN or bank details requested. No claim approval or payment promise.
- Human confirmation for identity, ticket, photo and review.

## Not production ready

No server-side access control, encryption at rest, real authentication, retention schedule or legal review (including the Digital Personal Data Protection Act, 2023). Do not enter real farmer data.

## Fail-closed consent rules

- **Unreadable ledger = no consent.** `getConsents()` reports a storage or parse error as `failed`; it is never read as "no entry". Every contact decision (`contactDecision()` / `farmerContactAllowed()`) returns *not allowed* when the ledger cannot be read. A missing ledger row is not consent either: seeded synthetic farmers have scope A written to the ledger at seeding (synthetic opt-in at a CSC camp).
- **A consent that cannot be saved is not given.** `recordConsent()` throws on a failed write. The call then shows "Anumati ki jaankari abhi padhi nahi ja saki. Insaan se baat: 9" and looks nothing up.
- **Withdrawal is verified.** `withdrawAndErase()` writes *withdrawn* for A, B, C, D, re-reads the ledger and checks all four, clears the saved call session, then erases. If the re-read does not confirm it, the farmer is added to the in-memory `contactSuppressed` list (no SMS or call this session), the call shows "Anumati abhi save nahi ho payi. Aapse koi call ya SMS nahi hoga. Insaan se baat: 9", and `CONSENT_WITHDRAW_FAILED` is written to the audit log. The "withdrawn" screen is shown only after a verified re-read. The same function serves the call, the PM-KISAN call and SMS STOP.
- **Erasure is counted, never assumed.** Every failed deletion is counted (`ErasureReport.failed`); the audit text and the screen say "erase incomplete (N failed)" whenever it is above zero.
- **Unreadable ledger in the Deadline Guardian:** no farmer SMS or call, and one `CONSENT_UNREADABLE_OFFICER_FLAG` on the case timeline for the officer.
- **Resume is a convenience.** If the saved call session cannot be read, the call says "Pichhli call jaari nahi ho sakti" and starts fresh.

## Retention after withdrawal

**What is kept:** the case record (event, peril, dates, rule verdict and reason, ticket and photo references, timeline) and the hash-chained audit log (pseudonymous IDs only). Language preference, SMS bodies, call notes, contact log, open callbacks and family-copy SMS are erased.

**Why it is kept:** the case record is the trail of the farmer's insurance loss report and of any grievance that follows; deleting it could cost the farmer his claim and would leave no record of what HAQSETU told him or did. The audit log proves that decisions and views happened as recorded.

**Who may see it:** the assigned block officer and the backup officer. Every view of a case is written to the audit log.

**How long:** the retention period is to be fixed with the agriculture department and legal counsel before any pilot. This prototype does not set or claim one.

## Identity, sharing consent and speech services

- **Identity uses the full phone number.** A caller or SMS sender is matched to a registered farmer only on the
  full number. A different number that shares the last 4 digits is treated as a stranger: its reports are marked
  unverified and never use anyone's policy. Screens and logs still show only the masked form (`****3210`).
- **Erasure is per farmer.** Withdrawal erases rows that carry the farmer's ID or belong to his own cases. It never
  matches on the masked number, so another person's data is never touched.
- **Sharing consent (scope B) is enforced on the officer desk.** Without it, the officer queue shows only that a case
  exists ("hidden: no sharing consent") and no peril, date, policy or survey details. The farmer is told the
  dossier will not be shared, and he can file himself via 14447.
- **SMS-only consent.** A farmer who reports by SMS is asked to reply HAAN to allow reminders. Without that, fail-closed
  consent means no reminder is sent.
- **Ambiguous answers are never consent.** On a Yes/No question only a short, clear answer counts ("haan", "ek", "1");
  a sentence such as "main ek kisan hoon" is refused and the question is asked again.
- **Browser speech service.** In this prototype, spoken answers are recognised by the browser's built-in speech
  service, which may send audio to the browser vendor's servers (for example, Google in Chrome or Microsoft in
  Edge). Use the keypad if that is not acceptable. The pilot replaces this with a speech model the department
  hosts (IndicConformer) or Bhashini, under the department's terms.
- **Suppression after a failed withdrawal** is kept in session storage too, so a page reload in the same tab stays
  fail-closed; a server-side ledger removes the remaining limit in the pilot.
