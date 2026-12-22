# 009 – Plan

| Where | What |
|---|---|
| `backend/.../offers/facts.py` | `vie`, `permanent`, `fixed_term` in `contract_of`. |
| `backend/.../offers/sources.py` | Adzuna keeps every contract; four more searches. |
| `backend/.../pipeline.py`, `api.py` | `overrides` applied to the skills and the profile; the `profile` form field. |
| `frontend/src/hooks/useProfileEdits.ts` | The corrections, in the browser; added to the synced stores. |
| `frontend/src/hooks/useSettings.ts` | `contracts` as a list, `onboarded`; old settings migrated. |
| `frontend/src/components/home/Onboarding.tsx` | The first-visit questions. |
| `frontend/src/components/ProfilePage.tsx` | The profile page; `ContractPicker` shared with the questions and the settings. |
| `frontend/src/app/page.tsx` | The `#profil` view; saving ranks again. |

No new dependency.

## Decisions

- **Corrections are stored apart from what is read**, not merged into it: a new CV is read
  afresh and the corrections still apply.
- **The address `#profil`** rather than a router: the app is one page whose state lives in
  memory; a real route would lose the open analysis on navigation. Real pages are a later step.
- **Every contract is fetched, each person filters**: the alternative, fetching per person,
  multiplies calls to a source with a daily budget.

## Structure after the clean-up

`page.tsx` only composes. What it used to decide lives in three hooks:

| Hook | Decides |
|---|---|
| `useEntry` | What is shown on opening: the account question, the opening screen while a remembered CV is read again, the home page on request. |
| `useRanking` | The analysis as screens read it: re-scored under the mixer, limited to what concerns the person, with what is known of each offer (shortlisted, new, followed, judged). |
| `useProfileView` | Whether the profile page is shown, from the address. |

`useScrollMotion` holds the scroll motion of the home page; `lib/files.ts` the one place where a
remembered CV becomes a file again.
