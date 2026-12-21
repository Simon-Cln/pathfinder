# 003 – Implementation plan

## Modules

| Module | Responsibility |
|---|---|
| `offers/base.py` | Normalised record (`make_offer`), HTML cleaning, internship filter, date parsing, `OfferSource` protocol. |
| `offers/sources.py` | `FranceTravailSource`, `AdzunaSource`, `ArbeitnowSource`; shared keyword list. |
| `offers/store.py` | `OfferStore`: source selection, fetch, de-duplication, disk cache with TTL, fallbacks; `OfferSnapshot`. |
| `semantic.py` | `SemanticModels`: embedder and re-ranker loading, cached passage embeddings, uncached query / CV embeddings, pair re-ranking. |
| `domain.py` | `EmbeddingDomainClassifier`; `DomainClassifier` as a weighted vote of the voters present. |
| `matching.py` | Two-stage ranking, per-offer language, skill inference, unknown-coverage handling. |
| `pipeline.py` | Profile summaries (`profile_queries`), atomic swap of skills / index / snapshot on refresh. |
| `api.py` | Background refresh task, `/api/v1/offers/refresh`, extended `/health`. |
| Frontend | Five-signal breakdown, posting link and date, live status with refresh, "Offer sources" panel. |

## Decisions, and the measurement behind each

- **Local models, not a hosted LLM.** Constitution §1 forbids sending a CV to a third party;
  it also keeps the app free to run and usable offline after the first start.
- **`multilingual-e5-small` over `-base`.** On embeddings alone, small scored 99.6 % / 100 %
  (FR / EN) and base 92.1 % / 96.7 % on the catalogue check, at a quarter of the size.
- **Embed a profile summary, not the CV.** Whole-CV vectors barely separated offers (on live
  data "Molecular Biology intern" 0.869 vs "Data Scientist Internship" 0.872 for a data CV;
  91.7 % on the catalogue check). A two-language summary of field, degree and skills reached 99.6 %.
- **Embed the opening of the offer** (title + 700 characters): the rest of a real posting is
  company presentation and perks, which drown the signal and slow the re-ranker.
- **Re-ranker query in the offer's language.** With a French summary against an English offer
  `mmarco-mMiniLMv2` scored the right offer 0.001; with the English summary 0.82, the others
  staying near 0.
- **`mmarco-mMiniLMv2` over `bge-reranker-v2-m3`.** The larger model was no better on the same
  pairs and took 2.5 s for 20 offers on CPU against 0.3 s.
- **Re-ranker as the absolute judge.** Stage-1 signals are rescaled over the catalogue, so the
  best offer of an irrelevant catalogue would still look strong; the cross-encoder gives
  near-zero to irrelevant offers and pulls such scores down (weight 0.3).
- **Half a vote for the in-house transformer.** Trained on French synthetic CVs, it classified
  2 of 6 English CVs correctly; the lexical and embedding models got 6 of 6.
- **Unknown skills are not zero and not a bonus.** Ranking offers without skills on the other
  signals alone put them above offers with a partial match; they now get the mean coverage.
- **Catalogue is a fallback, never mixed with live offers**: its postings are old.
- **Errors logged by type.** Adzuna authenticates through query parameters, so an exception
  message can contain the key.

## Dependencies

| Package | Why |
|---|---|
| `sentence-transformers` | Loads and runs the embedding and cross-encoder models |
| `httpx` | Calls to job APIs, with a mock transport for tests |

First start downloads about 1 GB of model weights; later starts take about 4 s with warm caches.
