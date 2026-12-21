# 002 – Dashboard UI

Status: superseded by spec 004 (the dashboard is kept at the tag `ui-v1-dashboard`) · Owner: frontend

## Problem

The dashboard kept its layout through the rewrite of the pipeline but did not build
(type errors), showed `NaN%` and a hard-coded "5 matches" before any analysis, lost the
conversation whenever a request was loading, sent PDFs as corrupted text, left the
*Your Matches* tab empty and the *Settings* form unconnected. Half of the components and
both a `pages/` and an `app/` router were dead code.

## Constraint

**The skeleton stays**: sidebar (profile card, three tabs, quick stats), page header, three
stat cards, chat panel. The visual layer on top of it was modernised in a second pass (UI-11 to UI-14).

## Stories

- "I drop or select my CV in the chat and see what was understood: domain, skills, offers."
- "For each offer I see my score, why, and which required skills I have or lack."
- "I ask for a cover letter, copy it or download it."
- "I browse all my matches in their own tab and sort them."
- "I set my name, email and preferred city once; they are used in letters and ranking."

## Functional requirements

| ID | Requirement |
|---|---|
| UI-01 | Upload by click or drag-and-drop; PDF / DOCX / TXT, 5 MB, checked in the browser before sending. |
| UI-02 | The file is sent as multipart to `/api/backend/api/v1/analyze`; the browser never calls the Python API directly. |
| UI-03 | The chat keeps its history while a request runs and when the user changes tab. A typed message is not typed again. |
| UI-04 | Before the first analysis every statistic shows `–`. After it: number of matches, best score, profile completeness, average score. |
| UI-05 | The analysis message shows the domain with its confidence, the four domain scores, detected skills, a preview of the extracted text and the ranked offers. |
| UI-06 | An offer card shows score, company, place, duration, description, required skills marked found / missing, and the three ranking signals. |
| UI-07 | A cover letter can be requested from the chat or from the *Your Matches* tab, then copied (inline confirmation, no `alert`) or downloaded as `.txt`. |
| UI-08 | *Your Matches* lists the offers with a sort (overall, skills, content) and an empty state that leads back to the upload. |
| UI-09 | *Settings* stores name, email and preferred location in `localStorage` and shows the CV checklist behind the "Profile Strength" figure. |
| UI-10 | API and validation errors appear as a chat message with the reason, followed by a new upload zone. |
| UI-11 | Light and dark themes driven by CSS variables; the choice follows the system setting, can be toggled, is remembered, and is applied before first paint. |
| UI-12 | The upload zone offers the synthetic sample CVs served by `GET /api/v1/samples`, so the app can be tried without a file. |
| UI-13 | The chat header shows whether the analysis service is reachable and how many offers it indexes. |
| UI-14 | A match score is drawn as a ring coloured by level (strong / partial / weak); fonts are openly licensed (Geist, OFL). |
| UI-15 | Each offer carries a verdict: sub-scores (profile, skills, domain) as small rings and the reasons for and against in plain sentences, written by the API. The numeric breakdown is one click away. |
| UI-16 | *Your Matches* opens on a table – score, offer, location, date, main reason, actions – with a switch to the card layout. |
| UI-17 | After an analysis the chat states what was done: characters read, skills found, domain and model agreement, offers ranked, time taken. A loader stays visible at least 450 ms once shown. |

## Non-functional requirements

- `npm run lint`, `npm run typecheck` and `npm run build` pass with `strict` TypeScript and no `any`.
- Keyboard reachable controls, visible focus, labelled form fields, dialog closable with Escape,
  live region for chat messages, `prefers-reduced-motion` honoured.
- Layout usable from 360 px wide: the sidebar becomes a top bar under 1024 px.

## Acceptance

Checked by the CI commands above and by a manual run (`make dev`): upload
`backend/data/samples/*.txt`, request a letter, switch tabs, save settings, upload an image
(error path), stop the backend and upload again (unreachable path).

## Out of scope

Authentication, server-side persistence, French UI, automated browser tests
(see `tasks.md`).
