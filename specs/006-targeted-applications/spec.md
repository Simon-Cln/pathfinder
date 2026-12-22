# 006 – Targeted applications

## Problem

The ranking answered a question nobody asks: "here are 70 offers, sorted". Used on real offers
it showed a posting in Cologne to a student looking in Paris, a software role high up for a data
CV, working-student jobs among internships, and it never said "nothing here is worth your time".
A student does not need two hundred applications; they need the few that are worth doing well.

## What changes

PathFinder becomes a help for **targeted applications**, in four steps:

1. **Watch** – what is new since the last visit.
2. **Shortlist** – the few offers worth an application, after hard filters.
3. **Prepare** – for one offer: what to put forward, what in the CV backs it, what is missing.
4. **Follow** – where each application stands.

## Functional requirements

| Id | Requirement |
|---|---|
| TA-01 | Each offer carries a `country` (ISO code, empty when its location does not say) and a `contract` (`internship`, `apprenticeship`, `student_job`, `other`), read from its title, its location and what the source says about the contract. The description is not read for the contract. |
| TA-02 | An offer that fails a filter is never ranked: contract, country, place (when the user asks for "only there"), language of the offer, age. Defaults: internships and apprenticeships, France, French or English, at most 45 days old. A request can override country, contracts and place. |
| TA-03 | "Paris" and "Île-de-France" mean the region: its departments and main towns count. |
| TA-04 | The analysis reports how many offers were left out and why (`excluded`, by first failing constraint), so the interface can say so. When nothing passes, the interface says which filters did it and how to widen them. |
| TA-05 | The interface splits the ranked offers into "worth applying to" (score ≥ `shortlist.threshold`, at most `shortlist.size`) and "on the margin". When none reaches the threshold, it says that no offer is worth an application today. The split follows the mixer. |
| TA-06 | Offers that were not in the previous analysis run in this browser are marked "New", and counted. Nothing is marked on the first analysis. |
| TA-07 | Each match carries `evidence`: lines of the CV, quoted as written, that show a skill the offer asks for. The Prepare view lists what to put forward, that evidence, skills the CV lists without showing them, and skills asked for that the CV lacks – with the instruction not to claim them. |
| TA-08 | The user can set a stage on an offer (to send, sent, follow up, interview, closed). Followed applications are listed by stage in an Applications window, stay readable after the offer has left the catalogue, and live in the browser only. |
| TA-09 | Career pages published through Greenhouse, Lever and Ashby can be read as a source (`companies`), from the list in `backend/data/companies.json`. A company that does not answer is skipped. The source is opt-in. |
| TA-10 | France Travail and Adzuna also search apprenticeships, and keep internships, apprenticeships and student jobs. |

## Acceptance

- `test_country_is_read_from_the_location`, `test_contract_is_read_from_the_title_then_the_source`,
  `test_language_and_area`, `test_filters_name_the_first_constraint_an_offer_fails` (TA-01 to TA-03).
- `test_hard_filters_keep_an_offer_out_whatever_its_score`: filtering removes offers and does not
  re-order the others (TA-02).
- `test_analysis_reports_what_was_left_out_and_quotes_the_cv`,
  `test_analyze_takes_filters_and_reports_exclusions` (TA-04, TA-07): every quoted line is found
  verbatim in the CV.
- `test_company_pages_are_read_from_three_recruiting_tools` (TA-09), on simulated responses.
- In the browser: the list shows the two groups; Prepare shows the four blocks; setting "To send"
  adds the offer to Applications and to the dock counter.

## Limits

- **The threshold is a setting (0.5), not a calibrated value.** There is still no set of
  CV / offer pairs judged by people. The stages a user sets are the first such signal; nothing
  learns from them yet.
- **The career-pages connector has not been run against the real services**, and the ten
  companies listed in `companies.json` are a starting point whose board names are unverified.
- A location that names no known country ("Remote", a small town) fails the country filter.
  The table of French towns holds about a hundred names.
- "New" compares with the last analysis in this browser, not with a date.
- Evidence is found only for skills the taxonomy recognises in a single line of the CV.

## Not in this feature

Hidden-market suggestions (companies that recruit without posting), a reading of the market
(most-wanted skills in an area), La Bonne Alternance as a source, learning from the stages.
