# 003 – Tasks

## Done

- [x] T01 Normalised offer record and `OfferSource` protocol (LO-01)
- [x] T02 France Travail, Adzuna and Arbeitnow connectors with mocked-transport tests (LO-02, LO-03)
- [x] T03 `OfferStore`: selection, de-duplication, cache, TTL, fallbacks, error reporting (LO-04 to LO-06)
- [x] T04 Background refresh, manual refresh endpoint, offers block in `/health`
- [x] T05 Skill inference for offers without skills; unknown coverage (LO-07)
- [x] T06 `SemanticModels` with offer-embedding cache and re-ranker (SR-01, SR-02, SR-04)
- [x] T07 Embedding domain classifier and weighted ensemble (SR-03)
- [x] T08 Profile summaries in two languages; per-offer language detection
- [x] T09 Lexical fallback and opt-in semantic tests (SR-05)
- [x] T10 Evaluation of the three ranking configurations and of each classifier on English CVs
- [x] T11 Frontend: signals, posting link and date, live status, refresh, sources panel (SR-06)
- [x] T12 Live run against Arbeitnow

## Backlog

- [ ] B01 Run the France Travail and Adzuna connectors against the real services once keys
  exist; adjust field mapping if their responses differ from the documented shapes.
- [ ] B02 **Relevance benchmark**: a few hundred CV / offer pairs judged by people, nDCG@5 in
  `make evaluate`. Until then ranking changes are argued from sanity checks.
- [ ] B03 Tune signal weights and the re-ranker weight on B02 (they are reasoned defaults).
- [ ] B04 Structured skill reference (ESCO) instead of the hand-written taxonomy, to cover
  offers and CVs outside the three current domains.
- [ ] B05 More French sources (La Bonne Alternance needs a key; school job boards have no API).
- [ ] B06 Pagination and per-domain quotas when a source returns thousands of offers.
- [ ] B07 German profile summary for the re-ranker, if German offers stay in scope.
