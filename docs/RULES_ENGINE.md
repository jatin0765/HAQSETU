# Rules Engine Reference

`src/domain/rulesEngine.ts` — `evaluateCoverage(input)`

A pure, deterministic function of its arguments: the same input (including a fixed `now`,
when the caller supplies one) always produces the same output — the whole result object,
not just the verdict. This is what "a rules engine decides coverage, not an AI" means in
code, not just in a sentence — there is no model call, no randomness, and the function can
be (and is) unit tested, including a dedicated test that passes a fixed clock and checks
the full result object is byte-for-byte identical across two calls (see "Live tests"
below — a `sourceTimestampIso` stamped from the real wall clock is expected to legitimately
differ between two calls that do NOT pass `now`; that is a caller choice, not
non-determinism in the engine).

## Versioned rule table

```ts
RULE_VERSION = 'v2.2-2026-12-02'

RULE_TABLE: one row per peril →
  rain_after_harvest, hail, landslide_cloudburst, natural_fire (lightning), wild_animal,
  water_logging (paddy inundation)
      → pathway: individual               (72h individual intimation required)
      paddy inundation: localised calamity again from Kharif 2026 (PIB, 18 Nov 2025,
      PRID 2191224). wild_animal: add-on cover, applies only where the State notifies it.
  drought
      → pathway: area_based               (human review; no 72 h promise)
  not_sure
      → pathway: unclear                  (peril unclear — routed to human review, never guessed,
                                            and never sharing a pathway with drought — these are
                                            different situations, see the regression-guard test)
```

## Evaluation order (why each check happens before the next)

1. **Source down** (`forceSourceDown`) → `pending_review` / `SOURCE_UNREACHABLE`. Checked
   first because the report requires the system to *never* say "not covered" when the
   source can't be reached — this short-circuits before any other logic can reach a
   rejection-shaped answer.
2. **Unknown peril** → `pending_review` / `UNKNOWN_PERIL`. Defensive: the input type is a
   closed enum, so this branch is unreachable in practice, but it exists so an engine
   change that adds a peril without a rule-table row fails safe instead of guessing.
3. **Plot not enrolled** (`surveyNumber` not in `enrolledSurveyNumbers`) → `pending_review`
   / `PLOT_NOT_ENROLLED`. Never silently matched to a different plot.
4. **Area-based peril** (drought only) → `pending_review` / `AREA_BASED_HUMAN_REVIEW`. No individual
   intimation, no 72 h ladder, never an automatic rejection.
5. **Unclear peril** (not_sure only — its own pathway, never shared with drought) →
   `pending_review` / `PERIL_UNCLEAR_HUMAN_REVIEW`.
6. **Tiers disagree** (`forceConflict`, or sources genuinely split between active/inactive)
   → `conflicting` / `SOURCE_TIERS_DISAGREE`. No silent override by tier priority — the
   report is explicit that disagreement always goes to a human.
7. **Best available source's status**:
   - unknown → `pending_review` / `POLICY_STATUS_UNKNOWN`
   - inactive → `pending_review` / `POLICY_INACTIVE_NEEDS_REVIEW` (never "not covered"
     outright — a person confirms)
   - active, ordinary individual peril → `covered_individual` / `POLICY_ACTIVE_PERIL_COVERED`
   - active, any individual peril (incl. paddy inundation) → `covered_individual`.

   Before step 6, `rain_after_harvest` also checks the Q3 harvest answer (`harvestStatus`):
   standing → `HARVEST_STATE_MISMATCH`, cut over 14 days ago → `POST_HARVEST_WINDOW_EXCEEDED`,
   unknown → `HARVEST_DATE_UNKNOWN`; each is `pending_review` (a person checks, never a silent no).

## Verdicts

```ts
type CoverageVerdict =
    | 'covered_individual'
    | 'area_based_excluded'
    | 'pending_review'
    | 'conflicting';
```

Note there is no `not_covered` verdict in the type at all — this is enforced at the type
level, not just by convention, so a future code change cannot introduce a hard rejection
without the type system flagging every call site.

## What the engine does *not* decide

The engine only answers "does this event need individual intimation, and does a tier
source currently show the policy active?" It never:
- Approves or rejects a claim (that's the insurer's decision, after officer review).
- States a loss percentage or promises payment.
- Guesses a peril, a plot, or a date when uncertain.
- Decides the State-specific part of an add-on cover (wild animal): that depends on the
  State notification, which an officer confirms.

## Live tests

See the app's "Testing" tab (`src/components/TestingView.tsx`,
`src/domain/rulesEngine.test.ts`) — 43 assertions run for real in the browser against this
exact function, the dedup-key builder, Case ID formatting, phone masking, the consent
ledger, and the case-store's empty-vs-failure result shape. Press "Run test suite" to
execute them. The count is read directly from the live result array
(`results.length`), so it can never silently drift from what's actually coded.

## v2.5 (4 Dec 2026): pest attack / crop disease

- New peril `pest_disease` (cause key 8, "Keet ya rog"; keys 1–7 unchanged), pathway `pest_review`.
- Verdict: `pending_review`, reason `PEST_DISEASE_HUMAN_REVIEW`. Spoken: "Keet ya rog ka case ek adhikari dekhega. Hum 72 ghante ka koi vaada nahi karte."
- Deadline Guardian: no 72 h ladder; one officer review flag (`GUARDIAN_PEST_REVIEW`), like drought. The officer queue shows it as UNCERTAIN.
- Why: how a pest or disease loss is assessed depends on the notified scheme for the season; the engine does not guess and never says "not covered".
- Mock policy adapter (same release): a policy the synthetic registry does not know is `unknown` -> `POLICY_STATUS_UNKNOWN` (pending review), no longer assumed active.
