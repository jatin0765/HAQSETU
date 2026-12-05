# Judge Q&A

| # | Question | Answer |
|---|---|---|
| 1 | 14447 exists. Why you? | It waits for the farmer. We call first (opt-in), remind, and follow up. Filing still happens on the official route. |
| 2 | Where is the AI? | Today: keyword rules, optional model reading of free text, browser speech input on the call (accuracy not measured). Coverage is decided by rules, not AI. Trained speech and intent models are next phase. |
| 3 | Accuracy? | Only on synthetic sentences written by the same author as the rules, so not real-world accuracy. Field sentences are needed. |
| 4 | Does it file the claim? | No. It opens a case; a person files via 14447, app or CSC and records the ticket. |
| 5 | Wrong peril understood? | Every voice answer, yes/no included, is read back ("Theek hai, ole") and * or "galat" changes it; low-confidence consent answers are confirmed first. For typed text the farmer confirms, and unclear or negated input goes to a person. Keypad answers are not read back (the farmer pressed the key himself). |
| 6 | Drought? | Area-based: human review, no 72 h promise, never auto-rejected. |
| 7 | Wild animal? | Needs a geotagged Crop Insurance App photo; a plain confirmation does not clear it. |
| 8 | No smartphone or network? | Keypad call, SMS commands, offline CSC queue. Queued is shown as not filed. |
| 9 | Scam risk? | We never ask for OTP, PIN or bank details, and SMS carry no amounts. Fraud callers can still imitate us; a published number and CSC awareness are needed. |
| 10 | Consent? | Four scopes: A lookup/outreach, B sharing, C Saathi view, D family SMS. Withdrawal is 0 then 1 (or SMS STOP): all four withdrawn, non-required data erased, and no more farmer SMS or calls, the Deadline Guardian included. Case record and audit chain are kept. |
| 11 | Security? | Demo only: browser storage, demo logins, CSC screen has none. Production needs a server, real auth, encryption and access control. |
| 12 | Does it scale? | Only arithmetic so far. Voice goes in risk-ordered waves. No load test. |
| 13 | Cost? | Deck estimate shown on Scale & cost; rates are assumptions. |
| 14 | Officer does not act? | 60 h senior alert; if still unreviewed 6 h later, backup officer. The 6 h is our assumption. |
| 15 | Spoken to farmers? | Answer truthfully. If not yet, say so and show the feedback plan. |
| 16 | What did the team build? | Each member should explain one module and say which tools, including AI assistants, were used. Check the hackathon's disclosure rule. |


## AI, fairness and cost
**Where is the AI, really?** Speech in and out (browser stand-in for Bhashini), an optional second reader for free text (D3), and an explainable priority score for who to call first on a storm day. Coverage, deadlines and escalation are plain versioned rules, because a wrong model answer can cost a farmer his claim.

**Isn't the priority score unfair to low-score farmers?** It changes only the order of voice calls. Every opted-in farmer gets the SMS within about 40 minutes, deadline calls for open cases never pause, and nobody is dropped. Every point of the score is shown with its reason.

**How do you know the score is right?** We don't yet. The simulation shows how much sooner high-score farmers are reached with 30 lines; whether those factors predict missed reports is the first thing the pilot measures. The weights are stated, not learned.

**Why does the voice sound synthetic?** Fixed prompts can be replaced by a recorded human voice (Voice pack tab), as real helplines do. Lines with live data use the speech engine; Bhashini TTS is the pilot plan.

**Can the farmer follow his own case?** Yes: key 2 on the call or SMS STATUS reads the last steps of his case from its timeline, with no amounts or bank details.

## Calling, trust and status
**Can the farmer call you?** Yes: call in, or give a free missed call and HAQSETU calls back. The main menu offers report, status, PM-KISAN, nearest CSC and a person. A dropped call resumes where it stopped.

**How does he know the call is real?** Every call to a registered farmer starts with his HAQSETU code (given at the CSC camp) and "we never ask for OTP, PIN or bank details". An unknown number can report but cannot hear status.

**His son is in another city.** With consent D, the son gets an SMS copy: case number and next step, never amounts or bank details. Withdrawal removes it.

**What if the farmer is stuck?** Press 9 or say "insaan" on any screen: he picks a time, and the callback appears in the officer's queue.

| 21 | What if storage fails during consent? | Fail-closed: an unreadable or unsaved consent counts as not given, so nothing is looked up and no SMS or call goes out. A withdrawal is re-read to verify it; if it cannot be verified the farmer is told it was not saved, gets no contact this session, and the officer sees CONSENT_WITHDRAW_FAILED. |
| 22 | How do you handle a misheard answer? | Confidence routing: medium-confidence answers are read back and confirmed with 1 or *; low ones are asked again; two misses go to the keypad, then a person. Thresholds are provisional until we run the measurement protocol; the app says so. |
| 23 | Pest warnings (the sub-track example)? | "Send pest alert SMS" warns about pest/disease risk and points to the Kisan Call Centre or block agriculture officer for advice (no pesticide names). A pest/disease loss is cause key 8 and always goes to a person; no 72 h promise. |
