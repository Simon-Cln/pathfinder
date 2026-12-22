# 006 – Plan

## Backend

| Where | What |
|---|---|
| `offers/facts.py` (new) | `country_of`, `contract_of`, `language_of`, `is_remote`, `in_area`, `age_days`; `Filters` with `rejects()` naming the first failed constraint. Rules on the offer's own words, no model: a filter has to be predictable. |
| `offers/base.py` | `make_offer` stores `country` and `contract` (given by the source, else read from location and title). `is_student_contract` replaces `looks_like_internship`. |
| `offers/sources.py` | France Travail and Adzuna: apprenticeship queries, country set by the source. `CompanyBoardsSource`: one request per company, three readers. |
| `offers/store.py` | `companies` source, opt-in like `arbeitnow`. The bundled catalogue is declared French internships. |
| `matching.py` | Facts computed per offer when the index is built (so offers cached before this change work). `rank(filters=)`: ineligible offers are removed before the shortlist is cut; `last_excluded` counts them by reason. |
| `pipeline.py` | `filters()` merges the server defaults with the request; `_evidence()` quotes CV lines; `Analysis` gains `offers_total`, `excluded`, `shortlist`. |
| `config.py` | `filter_countries`, `filter_contracts`, `filter_languages`, `max_offer_age_days`, `shortlist_threshold`, `shortlist_size`, `companies_path`. |
| `api.py`, `schemas.py` | `strict_location`, `country`, `contracts` on `/analyze`; new fields on `Match` and `AnalyzeResponse`. |

No new dependency.

## Frontend

| Where | What |
|---|---|
| `lib/shortlist.ts` | Which offers are shortlisted (computed in the browser, since the mixer changes scores), labels of stages, contracts and exclusion reasons. |
| `hooks/useApplications.ts` | Followed applications in `localStorage`. |
| `hooks/useSeenOffers.ts` | Ids seen at earlier analyses, to mark new offers. |
| `OfferList` | Two groups, "New" marks, application stage on the row, a footer saying what was left out. |
| `OfferDetail` | A fourth tab, Prepare, with the stage selector; tags for contract, remote, new, stage. |
| `desk/Tracker.tsx` | Applications window; `Dock` gets its button and a counter. |
| `SettingsDialog` | Contract, country, city and "only there". |
| `useDesk` | The shortlist window opens by default, on the left; profile and mixer start closed. |

## Decisions

- **Filters before ranking, not a penalty.** A penalty leaves a German offer visible whenever it
  scores well; the complaint was precisely that it was visible.
- **Unknown country fails the country filter.** The alternative lets every "Remote" posting of a
  worldwide board through. The cost is a French town missing from the table.
- **Keyless sources are opt-in.** Nothing is fetched from a host the person running the server
  did not ask for.
- **Tracking stays in the browser.** The constitution forbids storing student data on the server.
