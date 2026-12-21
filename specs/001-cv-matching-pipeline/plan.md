# 001 – Implementation plan

## Flow

```
upload ──► extraction ──► clean text ──► skills ─────────────┐
                                    ├──► profile             ├──► ranking ──► response
                                    └──► domain (ensemble) ──┘
```

`pathfinder.pipeline.Pipeline` owns the flow; it is built once at start-up and shared by requests.

## Modules (`backend/src/pathfinder/`)

| Module | Responsibility |
|---|---|
| `extraction.py` | Bytes → text. PyMuPDF for PDF, zip + XML for DOCX (no temp file), charset fallback for text. |
| `text.py` | Accent folding, tokenisation that keeps `c++` / `node.js`, FR + EN stop words. |
| `skills.py` | Taxonomy, alias table, one compiled regex; exact-case rules for acronyms and one-letter names. |
| `domain.py` | `LexicalDomainClassifier` (TF-IDF uni+bigrams, logistic regression), `NeuralDomainClassifier`, weighted ensemble. |
| `matching.py` | `InternshipIndex`: BM25 + TF-IDF cosine, skill coverage, offer domain probabilities, weighted score. |
| `profile.py` | Section splitting, name / education / experience / project heuristics, completeness checklist. |
| `letter.py` | French template assembled from profile and offer. |
| `nlp/bpe.py` | BPE trainer and encoder with incremental pair counts. |
| `nlp/transformer.py` | Pre-LN encoder, tied MLM head, masked mean pooling classifier, checkpoint I/O. |
| `nlp/ner.py` | BiLSTM skill tagger and sub-word label alignment (experimental, not served). |
| `training/` | `mlm.py`, `classifier.py`, `ner.py`, `cli.py` (`pathfinder-train`). |
| `evaluation.py` | `pathfinder-eval`: held-out metrics → `models/metrics.json`. |
| `api.py`, `schemas.py`, `config.py` | FastAPI app, public contract, settings. |

## Decisions

- **FastAPI instead of Flask.** Typed request/response models validate input and generate the
  OpenAPI document that the frontend types mirror. Endpoints are plain `def`, so CPU work runs
  in the thread pool.
- **Real BPE.** Merges are applied while training (the first version counted the same pairs at
  every step and ended with a 41-token vocabulary). 2 000 tokens from the technical corpus plus
  the training CVs.
- **Small encoder.** 3 layers, d=128, 4 heads, 770 k parameters, 3 MB checkpoint: trains in a
  minute and is enough for four classes. Embeddings are initialised at `d^-0.5` because they are
  scaled by `sqrt(d)`; with the usual 0.02 the positional signal drowned the tokens and MLM stalled.
- **Fine-tuning regularisation.** Line dropout / shuffling and token masking, plus weakly
  labelled corpus offers mixed into each epoch, so the model reads content rather than layout.
  Without it the transformer was right on every synthetic CV and wrong on 2 of 5 hand-written ones.
- **Ensemble.** Probabilities are averaged with `neural_weight` (default 0.5). The lexical model
  is fitted at start-up (under a second) on labelled CVs + weakly labelled offers, which removes
  a pickled artefact from the repository.
- **Soft domain signal.** The first version filtered offers on domain keywords, so one wrong
  classification hid every relevant offer. Domain is now one weighted signal.
- **Relative text score.** BM25 and cosine are each divided by the best offer's value: the text
  signal ranks offers against each other, it is not an absolute similarity.
- **No uploads on disk, no artificial delay.** The first version stored every CV under
  `uploads/` and slept two seconds per request.

## Dependencies

| Package | Why |
|---|---|
| `fastapi`, `uvicorn`, `python-multipart` | HTTP layer and multipart uploads |
| `pydantic`, `pydantic-settings` | Contract and configuration |
| `pymupdf` | PDF text extraction |
| `scikit-learn` | TF-IDF, logistic regression, metrics |
| `rank-bm25` | BM25 scoring |
| `torch` | Transformer and BiLSTM (CPU wheels on Linux) |

Removed: `flask`, `flask-cors`, `docx2txt`, `sentence-transformers` (declared, never imported), `tqdm`.

## Data

- `data/internships.json` – 94 offers (93 after de-duplication).
- `data/labeled_cvs/<domain>/` – 206 synthetic CVs, split 142 / 32 / 32 with seed 13.
- `data/corpus/corpus_tech.txt` – technical corpus for the tokenizer and MLM; its role titles
  give 2 754 weakly labelled offers.
- `data/samples/` – five hand-written CVs used as an out-of-template check.
