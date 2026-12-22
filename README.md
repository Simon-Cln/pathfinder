<img src="docs/demo.gif" width="800" alt="PathFinder.ai demo"/>

# PathFinder.ai

> Helps EFREI students find the internships that match their CV.
> Upload a résumé, get ranked offers with the reasons behind each score, and a cover-letter
> template built from what the CV actually says.

_The recording above shows v0.1. The interface has since been rebuilt twice: see `specs/004-workspace-ui/` and `specs/005-orbit-desk/`._

## What it does

1. **Reads the CV** – PDF, DOCX or text, in memory (nothing is stored).
2. **Understands it** – skills through a French/English taxonomy, profile sections, and a
   domain (Data, Cybersecurity, Software or Other) voted by three classifiers.
3. **Fetches internship offers** – live from job APIs when a source is configured, otherwise
   from a demo catalogue of 93 offers shipped with the project.
4. **Ranks them in two stages** – keywords, meaning (multilingual embeddings), skills and
   domain first; then a re-ranking model reads the profile and each shortlisted offer together.
   Every signal is shown next to the score.
5. **Drafts a cover letter** in French for any offer, without inventing experience.

Everything runs on the machine that hosts the API: a CV is never sent to a third party.

## Architecture

```mermaid
flowchart LR
    B[Browser<br/>Next.js dashboard] -- "/api/backend/*" --> N[Next.js rewrite]
    N --> A[FastAPI<br/>pathfinder.api]
    J[Job APIs<br/>France Travail · Adzuna · Arbeitnow] -- "fixed keywords only" --> O[offer store<br/>cache · fallback catalogue]
    A --> X[extraction<br/>PDF · DOCX · text]
    X --> S[skills<br/>taxonomy]
    X --> P[profile<br/>sections · checklist]
    X --> D[domain ensemble<br/>TF-IDF · in-house transformer · embeddings]
    O --> R
    S --> R[stage 1<br/>keywords · meaning · skills · domain]
    D --> R
    P --> R
    R --> C[stage 2<br/>cross-encoder re-ranker]
    C --> A
    P --> L[cover letter]
```

Two layers of NLP work together. The first is written from scratch in
`backend/src/pathfinder/nlp/`: a byte-pair-encoding tokenizer and a 3-layer transformer encoder
(770 k parameters) pre-trained with masked language modelling, then fine-tuned to classify CVs.
The second uses two compact pretrained models run locally with `sentence-transformers`:
`multilingual-e5-small` for embeddings and `mmarco-mMiniLMv2` as re-ranker. Without them
(`PATHFINDER_SEMANTIC=false`, or no network on first start) the app falls back to keywords.

## Quick start

Requirements: [uv](https://docs.astral.sh/uv/) (it installs Python 3.12 itself) and Node.js 20+.

```bash
git clone https://github.com/Simon-Cln/PATHFINDER.ai.git
cd PATHFINDER.ai
make install      # backend: uv sync · frontend: npm ci
make dev          # API on http://127.0.0.1:8000, app on http://localhost:3000
```

Open http://localhost:3000 and click one of the sample CVs, or drop your own. You land on a map:
you are at the centre, each offer is a point, and the closer it is the better it matches. Move
the faders of the mixer to change what counts and watch the offers re-rank. `J`/`K` step through
offers, `L` writes a cover letter and `⌘K` lists every action. On a narrow screen the same data
is shown as a list and a detail view.
The trained in-house models are in the repository; the two pretrained models (about 1 GB)
are downloaded on the first start.

### Live offers

Out of the box the app serves the demo catalogue – examples, not current postings. To get
real, current offers, set a source in `backend/.env` (template: `backend/.env.example`):

| Source | Coverage | Needs |
|---|---|---|
| France Travail | France, official job board | free key from [francetravail.io](https://francetravail.io/data/api) |
| Adzuna | France, aggregator | free key from [developer.adzuna.com](https://developer.adzuna.com) |
| Arbeitnow | mostly Germany, some Paris start-ups | nothing: `PATHFINDER_OFFER_SOURCES=arbeitnow` |

Offers are cached under `backend/var/` and fetched again every six hours (or from the refresh
button in the chat header). Only fixed search keywords ("stage data scientist", …) are sent to
these services. If every source fails, the last cache, then the demo catalogue, is served.
The France Travail and Adzuna connectors are covered by tests on recorded response shapes but
have not been run against the real services, which require credentials; Arbeitnow has.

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
| `GET /health` | Status, loaded models, offer sources and their freshness |
| `POST /api/v1/analyze` | Multipart: `file` (PDF/DOCX/TXT ≤ 5 MB) or `text`, optional `location`, `top_k` |
| `POST /api/v1/cover-letter` | JSON: profile + offer → letter |
| `GET /api/v1/samples` | Synthetic CVs offered as one-click examples in the app |
| `GET /api/v1/offers/recent` | Latest offers of the catalogue, for the home screen |
| `POST /api/v1/offers/refresh` | Fetch the live sources again (at most once a minute) |

```bash
curl -F "file=@backend/data/samples/data.txt" -F "location=Paris" \
     http://127.0.0.1:8000/api/v1/analyze
```

Every score in a response is a float between 0 and 1; each match carries its `breakdown`
(`text`, `semantic`, `skills`, `domain`, `rerank` – `null` for a signal that could not be
computed), `matched_skills`, `missing_skills`, `reasons` (the score put into sentences, for and against),
its position on the map (`x`, `y`) and the `url` of the posting when known; `origin` is where the
candidate stands on that map. The response also gives the
`weights` used, so a client can recompute any score under other weights.

## Results

Measured with `make evaluate` (seed 13). Read the caveats: they matter more than the numbers.

**Domain classification** (accuracy)

| | lexical | in-house transformer | embeddings | ensemble |
|---|---|---|---|---|
| 32 held-out synthetic CVs (French) ¹ | 100 % | 100 % | 100 % | 100 % |
| 5 hand-written French samples ² | 5 / 5 | 5 / 5 | 5 / 5 | 5 / 5 |
| 6 English CVs ³ | 6 / 6 | 2 / 6 | 6 / 6 | 6 / 6 |

**Ranking** – share of the top-5 offers whose title is in the CV's domain ⁴

| Configuration | 48 French CVs | 6 English CVs |
|---|---|---|
| Keywords, skills, domain | 95.8 % | 93.3 % |
| + embeddings | 99.2 % | 96.7 % |
| + re-ranker (default) | 99.6 % | 100 % |

**Against v0.1** (commit `3304eb0`): its tokenizer had 41 tokens because merges were never
applied, its transformer answered "Other" for every CV (25.7 % accuracy), the whole classifier
reached 83.5 % on its own training data, and each request slept two seconds. An analysis now
takes about 1.1 s on a laptop CPU with the semantic models (every offer is re-read, so the
interface can re-weight the ranking by itself), 20 ms without.

¹ **The labelled CVs are generated from templates**: this shows the models learn the templates,
not that they generalise to real résumés.
² `backend/data/samples/`, looked at while tuning the training recipe – a sanity check, not a test set.
³ `backend/data/samples_en/`, written for this evaluation, also synthetic. The in-house
transformer saw French only, which is why it counts for half a vote.
⁴ Offers are labelled by keywords in their title, on the demo catalogue: a consistency check
that is close to its ceiling, not a relevance benchmark. Several design choices (profile
summary instead of full CV text for embeddings, query written in the offer's language for the
re-ranker) were made by looking at results on live offers, where no labels exist. A benchmark
of real CV / offer pairs judged by people is the first item of the backlog.

## Repository layout

```
backend/
  src/pathfinder/       API, pipeline, NLP core, training and evaluation CLIs
  tests/                pytest suite
  data/                 offers, labelled CVs (synthetic), corpus, sample CVs
  models/               tokenizer.json, domain_classifier.pt, metrics.json
  var/                  runtime caches (offers, embeddings), not versioned
  scripts/              generators of the synthetic corpus and CVs
frontend/
  src/app/              page, layout, styles
  src/components/       home screen, desk (map, windows, mixer, dock), workspace panes, command menu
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

- No benchmark with human relevance judgements yet, so ranking quality is argued from sanity
  checks and inspection, not proven.
- Live coverage of French internships depends on keys you provide; the keyless source is
  mostly German. Offers from live sources rarely list skills: they are read from the text.
- The skill taxonomy is hand-written (about 120 entries), not a full reference such as ESCO.
- Scanned PDFs (no text layer) and legacy `.doc` files are rejected with an explanation.
- The cover letter is a template, not free-form writing.

Detailed backlog: `specs/001-cv-matching-pipeline/tasks.md` and `specs/002-dashboard-ui/tasks.md`.

## Tech stack

**Backend** Python 3.12 · FastAPI · PyTorch · sentence-transformers · scikit-learn · rank-bm25 · PyMuPDF · httpx · uv · ruff · pytest
**Frontend** Next.js 15 · React 19 · TypeScript · Tailwind CSS · Instrument Sans (OFL)
