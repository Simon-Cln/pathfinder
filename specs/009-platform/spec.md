# 009 – From a tool to a platform

## Problem

The app started from a dropped CV at every visit and had one useful screen. Whoever used it
could not say what they were after, could not correct what was misread from their CV, and
could only be shown internships and apprenticeships.

## What changes

1. **First visit**: three questions before any offer is shown – kind of contract, place, and
   what the person would rather work on.
2. **A profile page**: what was read from the CV, corrected by the person, and what they are
   looking for. What they type wins over the CV, at every analysis.
3. **More kinds of contract**: VIE, permanent and fixed-term jobs, alongside internships and
   apprenticeships.
4. **French**: the interface is in French.

For now the platform has one user, its owner. Hosting, pages for applications and search, and
account hardening are later steps (see tasks).

## Functional requirements

| Id | Requirement |
|---|---|
| PL-01 | The way in is a full-screen journey of five questions, one per screen, over the map: which way (internship, apprenticeship, VIE, permanent, fixed-term, CIFRE thesis, freelance, student job; several possible, at least one), where (place, "only there", France or anywhere), towards what (an optional subject), and from where (the CV: drop, choose, resume the remembered one, or a sample). A route with one stop per question shows the progress; Enter moves on. The answers are stored before the CV is read. |
| PL-10 | An account comes first: whenever accounts are configured and nobody is signed in, the way in opens on "Votre espace" (sign in, create an account, or go on without one, a choice that is remembered). Signing in on a device loads the person's answers and CV, and opens their space. |
| PL-11 | The journey asks where the person stands (student, graduate, 1 to 3 years, 3 to 5, more than 5), also editable on the profile. Each offer carries the years of experience it asks for, read from a number in its text, else from "senior", "lead", "confirmé" (five years) or "junior" (none) in its title. An offer asking for more than the person's level plus one year is never ranked, and is counted under `seniority`. Without an answer nothing is filtered on experience. |
| PL-08 | Opening the app lands on the person's own space: when they have answered the questions and a CV is remembered, it is analysed again without being asked, once. Without a remembered CV the journey opens on its last question. The public home page is shown only on request ("Accueil"). |
| PL-09 | The interface shows no size of the catalogue: no count of offers fetched, ranked, hidden or naming a requested term (a term no offer names is marked "aucune offre"). Ranks and scores stay. |
| PL-02 | The profile page (`#profil`, reachable from the top bar, left with the browser's back button) shows: the remembered CV with "analyse", "replace" and "forget"; name, job title and degree, each pre-filled with what was read and overridable; the skills read from the CV, each removable, and skills added by the person; the search (contracts, place, country, subject). |
| PL-03 | Saving the profile stores the corrections in the browser (and in the account when signed in) and, when a CV is open, ranks the offers again with them. |
| PL-04 | `POST /api/v1/analyze` accepts `profile`, a JSON object: `name`, `headline`, `education`, `add_skills`, `remove_skills`. A non-empty name, headline or degree replaces what was read; removed skills are dropped; added ones are filed under their usual name when they have one and kept as typed otherwise. Anything but a JSON object is refused with 400. |
| PL-05 | An offer's contract can also be `vie`, `permanent` or `fixed_term`, read from its title, then from what the source says. The contract filter accepts them. |
| PL-06 | The Adzuna source keeps every kind of contract and adds four searches for VIE and first jobs: 12 calls per refresh, inside the same daily budget of 40. |
| PL-07 | Every text a person reads is in French, including the reasons and messages produced by the service. Cover letters were already French. |

## Interface rules

Set after the interface was judged, repeatedly, to "look generated". They hold for every screen.

| Id | Rule |
|---|---|
| UI-01 | One accent colour, for three things only: the main action of a screen, the dot of the mark, and the selected offer on the relief. States (chosen, active, done) are inked, not coloured. |
| UI-02 | Nothing moves under the pointer: hovering changes a ground or a line, never a position or a size. |
| UI-03 | No marker in front of a heading, no icon above a card title, no pill where plain words do. A choice among several is an index of lines between hairlines; the chosen ones are inked. |
| UI-04 | One typeface. Small labels are the same face, small, in spaced capitals. |
| UI-05 | The public home page says what the tool does in plain words: no slogan, no figure that is not a measurement. Its first screen is two halves, the words on paper and the map at night. |
| UI-06 | On the home page, each section fades up the first time it is reached, the lines of the offers table follow one another, the map drifts slower than the page, and the bar steps aside going down and returns going up. None of it with reduced motion. |
| UI-07 | The interface shows no size of the catalogue (see PL-09). |

## Acceptance

- `test_a_corrected_profile_wins_over_what_was_read` (PL-04).
- `test_contract_is_read_from_the_title_then_the_source`, with VIE, permanent and fixed-term cases (PL-05).
- `test_years_of_experience_an_offer_asks_for`, `test_an_offer_asking_for_much_more_experience_is_left_out` (PL-11).
  On the live offers, permanent and fixed-term only, three years of experience: 25 offers left
  out for seniority, none asking five years or more left in the ranking (22 December 2026).
- In the browser: adding "LLM" on the profile page and saving ranks the offers again and the
  skill appears among those read; one refresh returned 400 offers, of which 49 permanent,
  18 fixed-term and 3 VIE (22 December 2026).

## Limits

- **An added skill is trusted as if the CV stated it**, and is quoted in cover letters. The page
  says so; nothing checks it.
- 37 of the 400 offers have a contract the reader cannot name; they pass no contract filter.
- Only three VIE offers came back: Adzuna is not where VIE postings live.
- The domain classifier knows Data, Cybersecurity and Software. Permanent jobs in other fields
  are fetched but will be read as "another field".
- Seniority is read from words and numbers. A senior job whose title and text use neither is
  kept; "responsable" or "manager" in a title counts as senior even for a junior role.
- CIFRE theses, freelance missions and student jobs can be chosen, but no search asks the
  sources for them: they appear only when an offer fetched for something else is one.
- With 12 calls per refresh the daily budget allows three refreshes, not four.
