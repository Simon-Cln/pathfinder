# 001 – CV matching pipeline

Status: implemented (v0.2), extended by spec 003 (v0.3) · Owner: backend

## Problem

A student uploads a CV and expects the internships that fit it, with a score they can trust.
The first version returned scores multiplied by 100 twice, classified with a transformer that
had only ever seen `<UNK>` tokens, matched skills against a list of ~25 hard-coded words and
corrupted PDFs by reading them as text.

## Users and stories

- **Student** – "I drop my CV (PDF, DOCX or TXT) and get the five most relevant offers, and I
  can see why each one was chosen and which skills I am missing."
- **Student** – "I get a cover-letter draft for an offer, built from what my CV really says."
- **Maintainer** – "I can retrain and re-measure the models with one command and know whether
  a change helped."

## Functional requirements

| ID | Requirement |
|---|---|
| FR-01 | Accept a CV as PDF, DOCX or UTF-8/CP1252 text, up to 5 MB, as a multipart upload or pasted text. Detect the type from the content, not the file name. |
| FR-02 | Reject unreadable input with a specific message and status: unsupported type (415), too large (413), no text layer / corrupted (422), nothing sent (400). |
| FR-03 | Extract skills through a bilingual taxonomy (canonical name + FR/EN aliases), completed with every skill required by an offer. Short names (`R`, `C`, `AI`, `BI`, `SOC`) must not match ordinary words. |
| FR-04 | Classify the CV as Data, Cyber, Software or Other with an ensemble of a lexical model and the in-house transformer, and return each model's scores. |
| FR-05 | Work without the transformer checkpoint (lexical model only) and report it in `/health`. |
| FR-06 | Rank offers on three signals in `[0, 1]` – text relevance, skill coverage, domain agreement – combined with configurable weights; return the breakdown, matched skills and missing skills. |
| FR-07 | An optional preferred location adds a bounded bonus and flags the offers concerned. |
| FR-08 | A CV classified Other gets no offers and an explicit message. |
| FR-09 | Build a profile from the CV: name, education, experiences, projects, sections found, and a completeness checklist. |
| FR-10 | Generate a French cover-letter template from profile + offer, without inventing content. |
| FR-11 | Train tokenizer, MLM and classifier with a fixed seed and a train/validation/test split; training never modifies data files. |
| FR-12 | Report held-out metrics for each classifier and a ranking sanity metric in `models/metrics.json`. |

## Non-functional requirements

- NFR-01 – An analysis takes under one second on a laptop CPU (measured: about 10–30 ms plus PDF parsing).
- NFR-02 – No CV content in logs, nothing written to disk during a request.
- NFR-03 – Full training in under five minutes without a GPU.

## Acceptance criteria

Each criterion is covered by a test in `backend/tests/`.

| Criterion | Test |
|---|---|
| BPE learns merges, is deterministic, round-trips text, survives save/load | `test_bpe.py` |
| `Python, R, SQL, C, C++` are all found; `R&D`, `C1`, `j'ai` yield nothing | `test_skills.py` |
| FR/EN aliases map to one canonical skill; `Power BI` is not `Business Intelligence` | `test_skills.py` |
| PDF, DOCX and text are read; image, legacy `.doc`, empty PDF are rejected with the right status | `test_extraction.py`, `test_api.py` |
| Padding does not change a prediction; masking never touches special tokens | `test_training.py` |
| Scores and signals are in `[0, 1]`, sorted, and skill coverage equals matched / required | `test_matching.py` |
| The five sample CVs get the expected domain; Other gets no offers | `test_matching.py` |
| A letter for an empty profile contains no experience, project or skill paragraph | `test_letter.py` |
| Upload size limit, missing input and `top_k` bounds are enforced | `test_api.py` |

## Out of scope

- Live offer ingestion (the catalogue is the static `data/internships.json`).
- OCR of scanned PDFs, legacy `.doc` files.
- Accounts, persistence of analyses.
- LLM-written letters (see `tasks.md`, backlog).

## Known limits

- The 206 labelled CVs are template-generated: 100 % test accuracy says the models learned the
  templates, not that they generalise. The five hand-written samples are the only
  out-of-template check and were looked at while tuning the training recipe.
- Text relevance is lexical (BM25 + TF-IDF): a CV and an offer that describe the same work
  with different words score low on that signal.
- The ranking metric uses title keywords as offer labels: a sanity check, not a relevance benchmark.
