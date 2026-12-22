# PathFinder.ai

> Drop a CV: PathFinder reads it, keeps the few internship and
> apprenticeship offers worth an application, says why, and helps prepare each one.

It is built for sending five good applications rather than two hundred. Everything runs on the
machine that hosts it: a CV is never sent to a third party and never written to disk.

## What it does

1. **Reads the CV** – PDF, DOCX or text. Skills come from a French/English taxonomy, the field
   (Data, Cybersecurity, Software or Other) from a vote of three classifiers.
2. **Filters the offers** – contract, country, area, language, age. An offer that fails one is
   never shown, however well it scores, and the app says how many were left out and why.
3. **Ranks what is left** – keywords, meaning, skills and field first; then a second model reads
   the profile and each offer together. Each score comes with its reasons, for and against.
4. **Shortlists** – offers above a threshold, ten at most, are "worth applying to"; the rest are
   "on the margin". If none qualifies, it says so.
5. **Prepares an application** – what to put forward, which lines of the CV back it (quoted as
   written), what the offer asks for that the CV lacks, and a cover-letter template in French.
   Nothing is invented.
6. **Follows applications** – to send, sent, follow up, interview, closed. Kept in the browser.

Offers that were not there at the previous analysis are marked "New".

## The interface

On a wide screen the offers are drawn as a relief: each offer is a summit, its height is its
score, and offers that resemble each other stand together. A mixer changes what counts (meaning,
keywords, skills, field, second reading) and the land moves with it. The shortlist, the offer
and the applications sit in windows over the map. On a narrow screen the same data is a list and
a detail view.

`J`/`K` step through offers, `1`–`4` switch between Match, Prepare, Letter and Offer, `L` writes
the letter, `⌘K` lists every action.

## Quick start

Requirements: [uv](https://docs.astral.sh/uv/) (it installs Python 3.12 itself) and Node.js 20+.

```bash
git clone https://github.com/Simon-Cln/PATHFINDER.ai.git
cd PATHFINDER.ai
make install      # backend: uv sync · frontend: npm ci
make dev          # API on http://127.0.0.1:8000, app on http://localhost:3000
```

Open http://localhost:3000 and click a sample CV, or drop your own. The in-house models are in
the repository; two pretrained models (about 1 GB) are downloaded on the first start.

Out of the box the app serves a **demo catalogue** of 93 French internship offers: examples, not
current postings.

## Real offers

Set a source in `backend/.env` (template: `backend/.env.example`).

| Source | Coverage | Needs | Tried on the real service |
|---|---|---|---|
| France Travail | France; strong on apprenticeships | free key | no |
| Adzuna | France, aggregator | free key | yes |
| Company pages | internships posted by companies on Greenhouse, Lever or Ashby | nothing: `PATHFINDER_OFFER_SOURCES=companies` | no |
| Arbeitnow | Germany | nothing: `PATHFINDER_OFFER_SOURCES=arbeitnow` | yes |

The connectors that were not tried are covered by tests on simulated responses only. Adzuna
returned 281 distinct internship and apprenticeship offers in one refresh (22 December 2026); its
descriptions are excerpts of about 500 characters, and resellers repost some offers under
another company name. The ten
companies in `backend/data/companies.json` are a starting list: their board names are
unverified, and a company that does not answer is skipped. Edit the file to add yours
(`{"name", "ats": "greenhouse" | "lever" | "ashby", "token"}`).

**France Travail key.** Create an account on [francetravail.io](https://francetravail.io), add
an application in your space, subscribe it to the "Offres d'emploi v2" API, then copy its
identifier and secret:

```
PATHFINDER_FRANCE_TRAVAIL_CLIENT_ID=…
PATHFINDER_FRANCE_TRAVAIL_CLIENT_SECRET=…
```

**Adzuna key.** Register on [developer.adzuna.com](https://developer.adzuna.com) and set
`PATHFINDER_ADZUNA_APP_ID` and `PATHFINDER_ADZUNA_APP_KEY`. To stay well inside the free plan, a
refresh makes 8 calls spaced 2.5 s apart, and a counter kept on disk stops at 40 calls a day
(`PATHFINDER_ADZUNA_DAILY_CALLS`), restarts included.

With `PATHFINDER_OFFER_SOURCES=auto` (the default) every source whose key is set is used; the
keyless ones are opt-in, so nothing is fetched from a host you did not ask for. Offers are cached
under `backend/var/` and fetched again every six hours. Only fixed search keywords ("stage data
scientist", "alternance développeur", …) are sent to these services. If every source fails, the
last cache, then the demo catalogue, is served.

Indeed, LinkedIn and Welcome to the Jungle are not sources: they offer no public access to
their postings, and scraping them is against their terms.

## What is shown, and what is not

Defaults, all changeable in `backend/.env`; contract, country and area can also be set in the
app's settings.

| Filter | Default |
|---|---|
| Contract | internships and apprenticeships |
| Country | France |
| Area | none; "only offers there" is a setting. "Paris" covers Île-de-France |
| Language of the offer | French or English |
| Age | at most 45 days |
| Shortlist | score ≥ 0.5, ten offers at most |

A location that names no known country ("Remote", a town missing from the table) fails the
country filter. The shortlist threshold is a setting, not a calibrated value.

## How it works

```mermaid
flowchart LR
    B[Browser<br/>Next.js] -- "/api/backend/*" --> A[FastAPI]
    J[Job APIs · company pages] -- "fixed keywords only" --> O[offer store<br/>cache · demo catalogue]
    A --> X[extraction<br/>PDF · DOCX · text]
    X --> S[skills]
    X --> P[profile]
    X --> D[field<br/>3 classifiers]
    O --> F[hard filters<br/>contract · country · area · language · age]
    F --> R[stage 1<br/>keywords · meaning · skills · field]
    S --> R
    D --> R
    P --> R
    R --> C[stage 2<br/>re-ranker]
    C --> A
    P --> L[evidence · cover letter]
```

Two layers of NLP work together. The first is written from scratch in
`backend/src/pathfinder/nlp/`: a byte-pair-encoding tokenizer and a 3-layer transformer encoder
(770 k parameters), pre-trained with masked language modelling, then fine-tuned to classify CVs.
The second runs two compact pretrained models locally with `sentence-transformers`:
`multilingual-e5-small` for embeddings and `mmarco-mMiniLMv2` as re-ranker. Without them
(`PATHFINDER_SEMANTIC=false`, or no network on first start) the app falls back to keywords.

The filters are plain rules on the offer's own words, not a model: a filter has to be
predictable.

## Results

Measured with `make evaluate` (seed 13). The caveats matter more than the numbers.

**Field classification** (accuracy)

| | lexical | in-house transformer | embeddings | ensemble |
|---|---|---|---|---|
| 32 held-out synthetic CVs (French) ¹ | 100 % | 100 % | 100 % | 100 % |
| 5 hand-written French samples ² | 5 / 5 | 5 / 5 | 5 / 5 | 5 / 5 |
| 6 English CVs ³ | 6 / 6 | 2 / 6 | 6 / 6 | 6 / 6 |

**Ranking** – share of the top-5 offers whose title is in the CV's field ⁴

| Configuration | 48 French CVs | 6 English CVs |
|---|---|---|
| Keywords, skills, field | 95.8 % | 93.3 % |
| + embeddings | 99.2 % | 96.7 % |
| + re-ranker (default) | 99.6 % | 100 % |

¹ **The labelled CVs are generated from templates**: this shows the models learn the templates,
not that they generalise to real résumés.
² `backend/data/samples/`, looked at while tuning the training recipe: a sanity check, not a test set.
³ `backend/data/samples_en/`, also synthetic. The in-house transformer saw French only, which is
why it counts for half a vote.
⁴ Offers are labelled by keywords in their title, on the demo catalogue: a consistency check
close to its ceiling, not a relevance benchmark.

**Not measured:** whether the shortlist holds the offers a person would pick. There is no set of
CV / offer pairs judged by people yet; the filters and the threshold answer complaints seen on
live offers, they are not validated by a number.

An analysis takes about 1.1 s on a laptop CPU with the semantic models, 20 ms without.

## API

Interactive documentation: http://127.0.0.1:8000/docs.

| Endpoint | Purpose |
|---|---|
| `GET /health` | Status, loaded models, offer sources and their freshness |
| `POST /api/v1/analyze` | Multipart: `file` (PDF/DOCX/TXT ≤ 5 MB) or `text`; optional `location`, `strict_location`, `country`, `contracts`, `top_k` |
| `POST /api/v1/cover-letter` | JSON: profile + offer → letter |
| `GET /api/v1/samples` | Synthetic CVs offered as one-click examples |
| `GET /api/v1/offers/recent` | Latest offers of the catalogue |
| `POST /api/v1/offers/refresh` | Fetch the live sources again (at most once a minute) |

```bash
curl -F "file=@backend/data/samples/data.txt" -F "location=Paris" -F "strict_location=true" \
     http://127.0.0.1:8000/api/v1/analyze
```

Every score is a float between 0 and 1. Each match carries its `breakdown` (`text`, `semantic`,
`skills`, `domain`, `rerank`; `null` for a signal that could not be computed), its `reasons`,
`matched_skills`, `missing_skills`, `evidence` (lines of the CV), `country`, `contract`, and its
position on the map. The response also gives `excluded` (offers left out, by reason),
`shortlist` (threshold and size) and the `weights`, so a client can recompute any score.

## Commands

| Command | Effect |
|---|---|
| `make dev` | API and web app together |
| `make test` | Backend test suite + frontend type-check |
| `make lint` | `ruff` and `eslint` |
| `make train` | Tokenizer → MLM pre-training → classifier (about one minute) |
| `make evaluate` | Held-out metrics, written to `backend/models/metrics.json` |

Configuration: `backend/.env.example` (`PATHFINDER_*` variables) and `frontend/.env.example`
(`BACKEND_URL`).

## Repository layout

```
backend/
  src/pathfinder/       API, pipeline, NLP core, offers (sources, filters), training, evaluation
  tests/                pytest suite
  data/                 demo offers, companies to read, labelled CVs (synthetic), corpus, samples
  models/               tokenizer.json, domain_classifier.pt, metrics.json
  var/                  runtime caches (offers, embeddings), not versioned
frontend/
  src/app/              page, layout, styles
  src/components/       home, desk (relief, windows, mixer, applications), workspace panes
  src/hooks/ src/lib/   state, API client, types, scoring and shortlist logic
specs/                  constitution + one folder per feature (spec, plan, tasks)
AGENTS.md               working agreement for contributors and coding agents
```

## How we work

Development is spec-driven: a behaviour change starts in `specs/NNN-feature/spec.md`
(requirement and a testable acceptance criterion), the design goes in `plan.md`, progress in
`tasks.md`. `specs/constitution.md` lists the rules that hold everywhere: student data is never
stored, every score is explainable, nothing is invented, changes are measured. `AGENTS.md` gives
the commands, conventions and guardrails for people and coding agents alike.

The current direction is described in `specs/006-targeted-applications/`.

## Limits and next steps

- No benchmark with human relevance judgements: ranking and shortlist quality are argued from
  sanity checks, not proven.
- France Travail and the company pages have never been run against the real services.
- The table of French towns holds about a hundred names; the skill taxonomy about 120 entries.
- Followed applications live in one browser: clearing its data loses them.
- Scanned PDFs (no text layer) and legacy `.doc` files are rejected with an explanation.
- The cover letter is a template, not free-form writing.

Next: run the sources with real keys, calibrate the threshold on judged pairs, read the market
(most-wanted skills in an area), suggest companies that recruit without posting.

## Tech stack

**Backend** Python 3.12 · FastAPI · PyTorch · sentence-transformers · scikit-learn · rank-bm25 · PyMuPDF · httpx · uv · ruff · pytest
**Frontend** Next.js 15 · React 19 · TypeScript · Tailwind CSS · Instrument Sans (OFL)
