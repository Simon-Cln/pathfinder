# 003 – Live offers and semantic ranking

Status: implemented (v0.3) · Owner: backend + frontend

## Problem

Two limits of v0.2 were visible to a student within a minute:

- **The offers were not real.** The app ranked a JSON file committed in early 2025. A match
  could not be applied to, and nothing said so.
- **Matching was word-for-word.** BM25 and TF-IDF only see shared tokens: a CV in English
  against a French offer, or "prédiction de séries temporelles" against "forecasting", scored
  near zero on content.

## Stories

- "The offers I see are current, I know where they come from and when they were fetched, and I
  can open the original posting."
- "My CV is matched on what it means, not only on the words it happens to share with an offer,
  including when the offer is in another language."
- "If the job sites or the models are unavailable, the app still answers and tells me what it
  is running on."

## Functional requirements

| ID | Requirement |
|---|---|
| LO-01 | Offers come from pluggable sources behind one interface; each returns the same normalised record (id, source, title, company, location, description, url, posted date). |
| LO-02 | Connectors: France Travail (OAuth client credentials), Adzuna (app id / key), Arbeitnow (no key). A source is active when its credentials are set (`auto`) or when listed in `PATHFINDER_OFFER_SOURCES`. |
| LO-03 | Only fixed search keywords are sent to a source. Nothing derived from a CV ever is. |
| LO-04 | Fetched offers are filtered to internships, de-duplicated on title + company, cached on disk and fetched again after a TTL (default 6 h), by a background task and on demand (`POST /api/v1/offers/refresh`, at most once a minute). |
| LO-05 | Fallback order when sources fail: last cache, then the bundled catalogue. The catalogue is labelled "demo, not live" in the API and the interface. |
| LO-06 | A failing source is reported by name and error type only; API keys never reach logs or responses. |
| LO-07 | An offer that lists no skills has them read from its text; with fewer than three found, its skill coverage is "unknown" (`null`), not zero, and it is ranked with the average coverage of the other offers. |
| SR-01 | Stage 1 adds a `semantic` signal: cosine between multilingual embeddings of a profile summary (field, degree, skills, in French and English) and of the opening of each offer. |
| SR-02 | Stage 2 re-scores the 20 best offers with a cross-encoder reading the profile summary – written in the language of the offer – and the offer together; its relevance is blended into the final score. |
| SR-03 | A third domain classifier (logistic regression on embeddings) joins the ensemble; votes are weighted and renormalised over the models present. |
| SR-04 | Models run locally on CPU. A CV, its embedding or a profile summary is never cached on disk; only embeddings of offers and of the training corpus are. |
| SR-05 | Without the models (`PATHFINDER_SEMANTIC=false`, download impossible) the pipeline runs on its lexical signals and reports it in `/health`. |
| SR-06 | Each signal is returned in `breakdown`; one that could not be computed is `null` and hidden in the interface. |

## Acceptance criteria

| Criterion | Test |
|---|---|
| Each connector maps a recorded response shape to the normalised record and drops non-internships | `test_offers.py` |
| France Travail authenticates before searching and tolerates an empty result (204) | `test_offers.py` |
| Cache is served within the TTL, bypassed when expired or forced | `test_offers.py` |
| A failing source falls back to cache, then catalogue, and its error never contains the URL | `test_offers.py` |
| Source selection follows the configuration | `test_offers.py` |
| Offers without skills get them from the text; too few means `null` coverage | `test_matching.py` |
| Refresh endpoint is rate limited | `test_api.py` |
| An English CV ranks the French offer of its field first; re-ranker separates relevant from irrelevant | `test_semantic.py` (opt-in) |
| A CV embedding is never written to the cache | `test_semantic.py` (opt-in) |

## Measured effect

See the README "Results" tables. In short, on the demo catalogue the title-domain check goes
from 95.8 % to 99.6 % (French CVs) and from 93.3 % to 100 % (English CVs), the embedding
classifier reads English CVs the in-house transformer misses, and an analysis takes about
350 ms instead of 20 ms.

## Known limits

- The check above is near its ceiling and uses title keywords as labels. It cannot tell a good
  ranking from an excellent one; choices listed in `plan.md` were made by inspecting live results.
- France Travail and Adzuna connectors are tested on response shapes taken from their
  documentation, not against the live services (credentials needed).
- The keyless source carries few French internships.
- The re-ranker was trained on search queries in single languages: it needs the query in the
  offer's language, and German offers are queried in English.
