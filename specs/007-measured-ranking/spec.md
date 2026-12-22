# 007 – A ranking measured against people

## Problem

Every number the project quotes about ranking comes from synthetic CVs and from offers labelled
by a keyword in their title. Those checks sit at 99 %: they cannot tell a better model from a
worse one, so no change to the ranking can be justified. The literature on CV / offer matching
(ConFit v2, CareerBERT) gets its gains from encoders trained on judged pairs, which the project
does not have either.

## What changes

1. **Judgements.** On any offer the user answers "Would you apply? Yes / No". Answers are kept
   in the browser with the text of the CV they are about, and exported as a file.
2. **Measurement.** `pathfinder-eval --judged FILE…` ranks the judged offers for their CV and
   compares the order with the answers.
3. **Comparison.** `--embedding` and `--reranker` run either measurement with other models.
4. **Then, on that evidence:** a wider skill vocabulary (ESCO) and an encoder tuned on the pairs.

## Functional requirements

| Id | Requirement |
|---|---|
| MR-01 | The offer panel asks "Would you apply?" with Yes and No; clicking the chosen answer again removes it. The answer changes nothing on screen. |
| MR-02 | Answers are stored per CV (keyed by a fingerprint of its text) in the browser only, each with a copy of the offer (title, company, place, description, skills, source, date, link, country, contract). |
| MR-03 | "Export" downloads the answers of the current CV with its text as JSON. The interface says the file holds the CV. |
| MR-04 | `pathfinder-eval --judged FILE…` reports, per CV and on average: nDCG@10, precision@5, average precision, the share of (relevant, not relevant) pairs ranked in the right order, and the time taken. A set with fewer than four answers or a single kind of answer is listed as skipped. |
| MR-05 | `--embedding MODEL`, `--reranker MODEL` and `--no-rerank` override the configured models for a run. Such a run never writes `metrics.json`. |

## Acceptance

- `test_metrics_on_known_orders`: the four measures on orders whose value is known by hand.
- `test_a_judged_set_measures_the_ranking`: a data CV, five data offers judged relevant and five
  security offers judged not: pair accuracy ≥ 0.9.
- `test_sets_that_say_nothing_are_skipped`.

## First results (22 December 2026)

One person answered 49 offers fetched from Adzuna (31 yes, 18 no) for their own CV. Share of
(yes, no) pairs ranked in the right order, with the top ten all "yes" throughout:

| Step | Pairs in order |
|---|---|
| Before | 74.2 % |
| CV read correctly (name, headline, degree, wider skill vocabulary) | 82.1 % |
| The offer's field weighs 0.45 instead of 0.20; keywords 0.05 instead of 0.15 | 84.6 % |
| Skills that follow from the CV count for half | 85.0 % |
| Re-ranking weight 0.1 instead of 0.3 | 91.8 % |

What the answers showed, signal by signal (same measure, each signal alone): the offer's field
91 %, the re-ranker 73 %, embeddings 71 % once the CV was read correctly (57 % before), shared
keywords 42 %, which is worse than chance.

Other models tried on the same answers, before any of the changes above: `bge-reranker-v2-m3`
76.5 % at ten times the time, `multilingual-e5-base` 77.4 % at three times the time, against
74.2 %. Neither was adopted: the gain is 13 to 18 pairs out of 558.

**These weights were set on the answers they are measured on, from one person and one CV.**
They are a better guess than the previous ones, which rested on nothing; they are not a
validated setting. The check on synthetic CVs cannot arbitrate: it rewards any weight put on
the field.

## Limits

- **One judged set exists**, from one person: 49 answers. Everything above rests on it.
- The measure only covers offers someone looked at, which are mostly those ranked high: it says
  whether the top is in the right order, not whether a good offer was buried.
- A judged file holds a CV. One made from a real CV is personal data and must stay under
  `backend/var/`, which is not versioned.

## Not done, and why

- **ESCO, in part.** The 520 knowledge concepts of ESCO's digital skills collection are now a
  vocabulary for the skill reader (`backend/data/esco_digital_skills.json`), matched as written.
  The other 13 000 skills are sentences ("manage data quality"), not names: finding them needs
  matching by meaning, which was not built.
- **Tuned encoder.** Needs judged pairs to train on and to check against. Training on the
  synthetic CVs would only teach the field of each CV, which the classifier already knows.
