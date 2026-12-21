# 001 – Tasks

## Done

- [x] T01 Package the backend (`pyproject.toml`, `uv.lock`, `src/` layout, console scripts)
- [x] T02 In-memory extraction for PDF / DOCX / text with typed errors (FR-01, FR-02)
- [x] T03 Skill taxonomy with aliases and exact-case rules (FR-03)
- [x] T04 BPE tokenizer that applies its merges; training leaves the corpus untouched (FR-11)
- [x] T05 Encoder with padding mask, tied MLM head, checkpoint format with config (FR-04)
- [x] T06 MLM pre-training and fine-tuning with train / validation / test split and early stopping (FR-11)
- [x] T07 Lexical classifier + ensemble + fallback without checkpoint (FR-04, FR-05)
- [x] T08 Ranking on three signals with breakdown, matched / missing skills, location bonus (FR-06, FR-07, FR-08)
- [x] T09 Profile extraction and completeness checklist (FR-09)
- [x] T10 Cover-letter template without invented content (FR-10)
- [x] T11 FastAPI endpoints `/health`, `/api/v1/analyze`, `/api/v1/cover-letter`
- [x] T12 `pathfinder-eval` and `models/metrics.json` (FR-12)
- [x] T13 Test suite, ruff, CI

Semantic retrieval and live offer ingestion, first listed here as backlog, are specified and
tracked in `specs/003-live-offers-semantic-ranking/`.

## Backlog

- [ ] B01 **Real evaluation data.** Collect consented, anonymised CVs and annotate CV ↔ offer
  relevance; replace the title-keyword sanity metric with nDCG on those pairs.
- [ ] B03 **Skill discovery.** Train the BiLSTM tagger with distant supervision from the
  taxonomy and measure recall on held-out skill names before serving it.
- [ ] B04 **Letter writer behind the same endpoint.** A language model run locally (the
  constitution rules out sending CV content to a hosted one) that receives the structured
  profile and offer, with the template as fallback and the "nothing invented" rule enforced by
  checking the output against the profile.
- [ ] B06 **OCR** for scanned PDFs.
- [ ] B07 Calibrate the ensemble weight on real CVs (B01) instead of the default 0.5.
