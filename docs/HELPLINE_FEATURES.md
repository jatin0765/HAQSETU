# Helpline features

Status: **BUILT** = in the code and tested · telephony and SMS remain **SIMULATED** (no real call or SMS is sent).

| # | Feature | How it works in the prototype | Tested by |
|---|---|---|---|
| 1 | Farmer calls in / missed call | On the flip phone: alert SMS → Messages → green key, or type 1800-000-4247 (demo) → green. Red before it connects = missed call → HAQSETU rings back | `inbound_flow.py`, `ease_of_use.py` |
| 2 | Main menu | After language + consent: 1 report loss · 2 case status · 3 PM-KISAN · 4 nearest CSC & documents · 9 a person | `inbound_flow.py` |
| 3 | Unregistered number | May report (case marked *unverified L1*), hears no trust code, cannot hear case status | `inbound_flow.py`, in-app |
| 4 | "No compensation promise" | Main menu says HAQSETU never states a compensation amount or approval; the insurer decides | `inbound_flow.py` |
| 5 | Resume a dropped call | Answers are saved while reporting; the next inbound / missed-call callback offers "continue where you stopped" (2 h window); cleared when the case opens | in-app, `inbound_flow.py` |
| 6 | Family member copy | Consent **D**: SMS copy to the son's number (case number + next step only); withdrawal (0 then 1) also withdraws D | in-app, `inbound_flow.py` |
| 7 | CSC visit slot | Menu 4 / final key 4: tomorrow morning, tomorrow evening, day after; SMS with address | `inbound_flow.py` |
| 8 | Records, not paper | Land, policy and bank seeding verified from source systems (demo adapters); the farmer carries only his Aadhaar card for identity; paper only if a record does not match | in-app, `inbound_flow.py` |
| 9 | Talk to a person | Key 9 (or say "insaan") on every call screen; farmer picks the time; officer callback queue shows it | in-app, `inbound_flow.py` |
| 10 | Trust code | Registered farmer hears "your HAQSETU code is 47" at the start of every call; a fraudster would not know it | `inbound_flow.py` |
| 11 | Wild-animal photo help | Before sharing consent: 1 how to take the geotagged app photo · 2 Saathi home visit · 3 continue | `inbound_flow.py` |
| 12 | Slower voice | "Dheere boliye" or the HUD toggle | `ease_of_use.py` |
| 13 | Repeat on silence | With prompts read aloud, the prompt repeats after 8 s without a key (max twice) | `ease_of_use.py` |
| 14 | Switch language mid-call | Phone button or "bhasha badlo" | `ease_of_use.py` |
| 15 | Voice reminder | The 30 h Deadline Guardian step adds a short recorded voice call next to the SMS (simulated) | in-app |
| 16 | Call summary SMS | At the end: case number, "report NOT filed yet", CSC address + hours, documents, 14447 | in-app (SMS safety) |
| 17 | CSC desk | *Visits booked from calls* with a per-document checklist and "visit done" | `inbound_flow.py` |
| 18 | Officer dashboard | Chips: farmer called in / missed call / alert call / family SMS; callback with the farmer's chosen time | `inbound_flow.py` |
| 19 | One key map | cause 1–8 (8 = keet ya rog) · * back · # continue · 0 then 1 withdraw · 8 why · 9 a person · menu 2 status · 4 CSC (shown beside the phone) | `inbound_flow.py` |
| 20 | Tests and docs | See the "Last full run" line in README.md and BUILD.md (checked by `npm run check-consistency`). | `npm test`, `python3 tests/e2e/run_all.py` |

## Consent safety, confidence routing and pest alerts

| # | Feature | What it does | Test |
|---|---|---|---|
| 21 | Pest alert SMS | Presenter control "Send pest alert SMS": Hindi notice of pest/disease risk in the block, Kisan Call Centre / block agriculture officer for advice, HAQSETU's number if the crop is damaged, no-OTP line. No pesticide names or doses. Opens no case, starts no clock. | `pest_flow.py` |
| 22 | Cause key 8 "Keet ya rog" | Pest or disease report goes to human review (PEST_DISEASE_HUMAN_REVIEW, rules v2.5); no 72 h promise; one officer flag, no 72 h ladder. | in-app, `pest_flow.py` |
| 23 | Confidence routing | Voice answers: high accepted and read back; medium read back + "Sahi hai to 1, badalna ho to *"; low asked again; two misses -> keypad -> human callback. Thresholds provisional until measured. | `confidence_flow.py` |
| 24 | Fail-closed consent | Unreadable or unsaved consent = no lookup and no contact; withdrawal verified by re-reading, else the farmer is told it was not saved and gets no contact. | in-app, `privacy_flow.py` |
