<img src="docs/demo.gif" width="800" alt="PathFinder.ai demo"/>

# PathFinder.ai

> Helps EFREI students find the internships that match their CV.
> Upload a résumé, get ranked offers with the reasons behind each score, and a cover-letter
> template built from what the CV actually says.

_The recording above shows v0.1; the layout is the same, the visual design and the content of the cards have changed._

## What it does

1. **Reads the CV** – PDF, DOCX or text, in memory (nothing is stored).
2. **Understands it** – skills through a French/English taxonomy, profile sections, and a
   domain: Data, Cybersecurity, Software or Other.
3. **Ranks 93 internship offers** on three visible signals: content relevance, share of the
   required skills found in the CV, and domain fit.
4. **Drafts a cover letter** in French for any offer, without inventing experience.

## Architecture

```mermaid
flowchart LR
    B[Browser<br/>Next.js dashboard] -- "/api/backend/*" --> N[Next.js rewrite]
    N --> A[FastAPI<br/>pathfinder.api]
    A --> X[extraction<br/>PDF · DOCX · text]
    X --> S[skills<br/>taxonomy]
    X --> P[profile<br/>sections · checklist]
    X --> D[domain ensemble<br/>TF-IDF + logistic regression<br/>BPE + transformer]
    S --> R[ranking<br/>BM25 + TF-IDF · skills · domain]
    D --> R
    R --> A
    P --> L[cover letter]
```

The NLP core is written from scratch in `backend/src/pathfinder/nlp/`: a byte-pair-encoding
tokenizer and a 3-layer transformer encoder (770 k parameters) pre-trained with masked language
modelling, then fine-tuned to classify CVs.

## Quick start

Requirements: [uv](https://docs.astral.sh/uv/) (it installs Python 3.12 itself) and Node.js 20+.

```bash
git clone https://github.com/Simon-Cln/PATHFINDER.ai.git
cd PATHFINDER.ai
make install      # backend: uv sync · frontend: npm ci
make dev          # API on http://127.0.0.1:8000, app on http://localhost:3000
```

Open http://localhost:3000 and drop one of the sample CVs from `backend/data/samples/`.
The trained models are in the repository, so no training is needed to run the app.

| Command | Effect |
|---|---|
| `make test` | Backend test suite + frontend type-check |
| `make lint` | `ruff` and `eslint` |
| `make train` | Tokenizer → MLM pre-training → classifier (about one minute) |
| `make evaluate` | Held-out metrics, written to `backend/models/metrics.json` |

Configuration: `backend/.env.example` (`PATHFINDER_*` variables) and `frontend/.env.example`
(`BACKEND_URL`).

## API

Interactive documentation is served at http://127.0.0.1:8000/docs.

| Endpoint | Purpose |
|---|---|
| `GET /health` | Status, number of indexed offers, whether the transformer is loaded |
| `POST /api/v1/analyze` | Multipart: `file` (PDF/DOCX/TXT ≤ 5 MB) or `text`, optional `location`, `top_k` |
| `POST /api/v1/cover-letter` | JSON: profile + offer → letter |
| `GET /api/v1/samples` | Synthetic CVs offered as one-click examples in the app |

```bash
curl -F "file=@backend/data/samples/data.txt" -F "location=Paris" \
     http://127.0.0.1:8000/api/v1/analyze
```

Every score in a response is a float between 0 and 1; each match carries its `breakdown`
(`text`, `skills`, `domain`), `matched_skills` and `missing_skills`.

## Results

Measured with `make evaluate` (seed 13). Read the caveats: they matter more than the numbers.

| | v0.1 (commit `3304eb0`) | v0.2 |
|---|---|---|
| Tokenizer vocabulary | 41 tokens (merges never applied) | 2 006 tokens, 1 909 merges |
| MLM, masked-token accuracy (validation) | not measured; inputs were all `<UNK>` | 69.9 % |
| Transformer alone, domain accuracy | 25.7 % – always answers "Other" ¹ | 100 % ² |
| Full classifier, domain accuracy | 83.5 % ¹ (Cyber: 19 / 51) | 100 % ² |
| Hand-written sample CVs classified correctly | – | 5 / 5 ³ |
| Top-5 offers in the CV's domain | – | 94.2 % (88.8 % with text relevance alone) ⁴ |
| Analysis time, per request | 2 s of `sleep` + processing | 10–30 ms + PDF parsing |

¹ On all 206 labelled CVs, which that version had been trained on.
² On the 32 held-out CVs. **The labelled CVs are generated from templates**, so this shows the
models learn the templates, not that they generalise to real résumés.
³ `backend/data/samples/`. These five files were looked at while tuning the training recipe –
an out-of-template sanity check, not a test set.
⁴ Offers are labelled by keywords in their title: a rough consistency check, not a relevance
benchmark. Building a real one is the first item of the backlog.

## Repository layout

```
backend/
  src/pathfinder/       API, pipeline, NLP core, training and evaluation CLIs
  tests/                pytest suite
  data/                 offers, labelled CVs (synthetic), corpus, sample CVs
  models/               tokenizer.json, domain_classifier.pt, metrics.json
  scripts/              generators of the synthetic corpus and CVs
frontend/
  src/app/              page, layout, styles
  src/components/       chat, matches, settings, sidebar
  src/hooks/ src/lib/   state, API client, types
specs/                  constitution + one folder per feature (spec, plan, tasks)
AGENTS.md               working agreement for contributors and coding agents
```

## How we work

Development is spec-driven: a behaviour change starts in `specs/NNN-feature/spec.md`
(requirement + testable acceptance criterion), the design goes in `plan.md`, progress in
`tasks.md`. `specs/constitution.md` lists the rules that hold everywhere – student data is
never stored, every score is explainable, nothing is invented, changes are measured.
`AGENTS.md` gives the commands, conventions and guardrails in a form that people and coding
agents can both follow.

## Limits and next steps

- The catalogue is a static file of 94 offers; there is no live ingestion.
- Text relevance is lexical. A dense retrieval signal and a re-ranker are planned once real
  evaluation data exists to justify them.
- Scanned PDFs (no text layer) and legacy `.doc` files are rejected with an explanation.
- The cover letter is a template, not free-form writing.

Detailed backlog: `specs/001-cv-matching-pipeline/tasks.md` and `specs/002-dashboard-ui/tasks.md`.

## Tech stack

**Backend** Python 3.12 · FastAPI · PyTorch · scikit-learn · rank-bm25 · PyMuPDF · uv · ruff · pytest
**Frontend** Next.js 15 · React 19 · TypeScript · Tailwind CSS · Framer Motion · Geist (OFL)
