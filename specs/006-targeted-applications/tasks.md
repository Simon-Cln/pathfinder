# 006 – Tasks

- [x] T01 Offer facts and filters, with tests (TA-01 to TA-03)
- [x] T02 Filters in the ranking, exclusions reported by the analysis and the API (TA-02, TA-04)
- [x] T03 CV evidence per match (TA-07)
- [x] T04 Career-pages source, tests on simulated responses (TA-09)
- [x] T05 Apprenticeship queries for France Travail and Adzuna (TA-10)
- [x] T06 Shortlist groups, "New" marks, exclusion footer in the list (TA-05, TA-06)
- [x] T07 Prepare tab and stage selector (TA-07, TA-08)
- [x] T08 Applications window and dock counter (TA-08)
- [x] T09 Search settings: contract, country, city (TA-02)
- [x] T17 Free-text request as a ranking signal, with the count of offers naming each thing asked for (TA-11, TA-12)
- [ ] T18 Send the request to the job sources as search keywords (costs calls; needs a budget rule)
- [ ] T10 Run the career-pages source against the real services; check the board names in `companies.json`
- [x] T11a Run Adzuna with a real key (281 offers, 8 calls); daily call budget, spaced calls, cache dropped when the sources change
- [ ] T11b Run France Travail with a real key (access is granted to organisations)
- [ ] T16 Merge offers reposted by resellers under another company name
- [ ] T12 Calibrate the shortlist threshold on pairs judged by a person (the stages set by users are a start)
- [ ] T13 La Bonne Alternance as a source (needs its API documentation read first)
- [ ] T14 Reading of the market: most-wanted skills among the offers that pass the filters
- [ ] T15 Check the narrow layout and the dark theme with the new views

## Ideas for a next feature (not specified yet)

- [ ] A profile page built from the CV, editable (skills the CV does not write, what the person is looking for)
- [ ] All kinds of contract, chosen per person: internship, apprenticeship, VIE, permanent, fixed-term
- [ ] Sign-in, so a profile and its applications follow the person across devices.
      This conflicts with the constitution as written ("student data is never stored"): it
      needs a decision first, on what is stored, where, and how it is deleted.
