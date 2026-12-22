# 004 – Workspace interface

Status: implemented (v0.4); since spec 005 it is the layout shown under 1024 px · Owner: frontend · Replaces the interface of spec 002

## Problem

The dashboard of spec 002 inherited a layout – sidebar, three stat cards, chat panel, three
tabs – that did not fit what the product does. The "chat" had no input: it was a scripted
sequence. The stat cards were empty until an analysis and redundant after it. Offers were
stacked in a narrow column inside the chat, so comparing two of them meant scrolling. Polishing
it produced a slightly better version of the same thing.

The product has three objects – a profile, a ranked list of offers, one offer in detail – and
two actions: analyse a CV, write a letter. The interface is rebuilt around those.

The previous interface is kept at the git tag `ui-v1-dashboard`.

## Screens

**Home.** One job: get a CV in. A headline, a drop zone, the sample CVs, three lines on what
happens to the file, and a strip of the latest offers. No navigation, no empty statistics.

**Workspace.** Three panes side by side, each scrolling on its own:

1. *Profile* – who the CV says you are: name, degree, field with each model's vote, skills,
   CV checklist, the text that was read.
2. *Offers* – the ranked list as dense rows (score, title, company · city · age, main reason),
   with a filter and three sort orders.
3. *Offer* – the selected offer: verdict (sub-scores and reasons), skills, every signal behind
   the score; a cover-letter tab; the offer text.

## Functional requirements

| ID | Requirement |
|---|---|
| WS-01 | Home shows a single primary action (drop or choose a CV), the sample CVs, and the state of the analysis service. Errors appear under the drop zone with their cause. |
| WS-02 | While a CV is analysed the drop zone shows the file name and what is being done; a successful analysis opens the workspace, a failure returns to the previous screen with the message. |
| WS-03 | The workspace lists the 20 best offers. Selecting one shows it in the detail pane without leaving the list. |
| WS-04 | The list can be filtered by any word of title, company, city, source or skill (accents ignored) and sorted by match, skill coverage or date. |
| WS-05 | The detail pane has three sections – Match, Cover letter, Offer – and a link to the original posting when the source gives one. |
| WS-06 | A cover letter is written once per offer and kept while the analysis is open; it can be copied or downloaded. |
| WS-07 | The profile pane shows the vote of every domain model and marks a model that disagrees with the result. |
| WS-08 | Everything is reachable from the keyboard: `J`/`K` or arrows move through offers, `/` focuses the filter, `1`–`3` switch section, `L` writes the letter, `O` opens the posting, `⌘K` opens the command menu. Shortcuts are listed at the bottom of the workspace and never fire while typing in a field or when a dialog is open. |
| WS-09 | The command menu lists every action available in the current state (offer actions, CV actions, refresh offers, settings, theme), filters as the user types and runs with Enter. |
| WS-10 | Settings (name, email, preferred city) and the state of offer sources live in a dialog, not a page. |
| WS-11 | Home shows the latest offers of the catalogue in a looping strip that pauses on hover, labelled live or demo. |
| WS-12 | Under 1024 px the workspace shows one pane at a time: profile and list, then the opened offer with a way back. |
| WS-13 | Dialogs trap focus, close on Escape and on a click outside, and return focus to what opened them. Light and dark themes, reduced motion and visible focus are kept from spec 002. |

## Acceptance

`npm run lint`, `npm run typecheck`, `npm run build`, and a manual run: analyse a sample, move
with `J`/`K`, filter, sort, write a letter with `L`, open the command menu, switch theme,
change settings, start a new analysis, upload an unsupported file, stop the API.

## Not done

- Automated browser tests (still the first item of the backlog).
- The one-pane-at-a-time layout under 1024 px is implemented but was not checked on a device.
- State is not kept across a reload: an analysis lives in memory only, by design (constitution §1).
