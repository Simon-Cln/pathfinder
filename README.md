# PathFinder.ai

A tool for finding an internship, an apprenticeship or a first job. You say what you are looking
for and drop your CV; it compares the CV with current offers and shows the ones that fit, with
the reasons. The interface is in French.

It runs on your own machine. A CV is never sent to a model or to a job site; it is kept only for
its owner, in their browser, and in their account if they create one.

## What it does

1. **Asks what you want** – kind of contract (internship, apprenticeship, VIE, permanent,
   fixed-term, CIFRE thesis, freelance, student job), where you stand (student to more than five
   years), where, and optionally a subject.
2. **Reads the CV** – PDF, DOCX or text: name, job title, degree, experiences, skills, whatever
   order the columns come out in. You can correct all of it on your profile; what you type wins.
3. **Filters the offers** – contract, experience asked for, country, area, language, age. An
   offer that fails one is never shown, however well it scores.
4. **Ranks what is left** – by what the offer describes, the skills it asks for, its field, and a
   second reading of your profile against each offer. A request in your own words ("rather
   computer vision") leans the ranking that way without replacing the CV.
5. **Shortlists** – the offers of your field above a threshold are "à candidater", the rest "à
   la marge". Offers from another field are not shown at all.
6. **Explains** – every score comes with its reasons, for and against, and each signal behind it.
7. **Helps you apply** – what to put forward, the lines of your CV that back it (quoted as
   written), what is missing, a cover-letter template in French. Nothing is invented.
8. **Follows applications** – to send, sent, follow up, interview, closed.

## The interface

Opening the app lands on your own space; the first time, on a short journey of five questions.

Offers are drawn as a relief: each offer is a summit, its height is its score, and offers that
resemble each other stand together. The wheel zooms, dragging slides it, and anywhere on a
mountain answers for its nearest summit. A mixer changes what counts and the land moves with it.
The offers worth applying to sit in a row of cards under the map; the selected offer opens in a
panel with four tabs (Adéquation, Préparer, Lettre, Offre). On a narrow screen the same data is
a list and a detail view.

`J`/`K` step through offers, `1`–`4` switch tabs, `L` writes the letter, `⌘K` lists every action.

## Quick start

Requirements: [uv](https://docs.astral.sh/uv/) (it installs Python 3.12 itself) and Node.js 20+.

```bash
git clone https://github.com/Simon-Cln/PATHFINDER.ai.git
cd PATHFINDER.ai
make install      # backend: uv sync · frontend: npm ci
make dev          # API on http://127.0.0.1:8000, app on http://localhost:3000
```

Open http://localhost:3000. The in-house models are in the repository; two pretrained models
(about 1 GB) are downloaded on the first start. Without any setup the app serves a demo
catalogue of French internship offers: examples, not current postings.

## Real offers

Set a source in `backend/.env` (template: `backend/.env.example`).

| Source | Coverage | Needs | Run against the real service |
|---|---|---|---|
| Adzuna | France, aggregator; every kind of contract | free key | yes |
| France Travail | France; strong on apprenticeships | free key, granted to organisations | no |
| Company pages | positions posted through Greenhouse, Lever or Ashby | nothing: `PATHFINDER_OFFER_SOURCES=companies` | no |
| Arbeitnow | Germany | nothing: `PATHFINDER_OFFER_SOURCES=arbeitnow` | yes |

**Adzuna.** Register on [developer.adzuna.com](https://developer.adzuna.com) and set
`PATHFINDER_ADZUNA_APP_ID` and `PATHFINDER_ADZUNA_APP_KEY`. To stay well inside the free plan, a
refresh makes 12 calls spaced 2.5 s apart, at most every six hours, and a counter kept on disk
stops at 40 calls a day (`PATHFINDER_ADZUNA_DAILY_CALLS`), restarts included. Its descriptions
are excerpts of about 500 characters, and resellers repost some offers under another company
name.

**France Travail.** Create an application on [francetravail.io](https://francetravail.io),
subscribe it to "Offres d'emploi v2", and set `PATHFINDER_FRANCE_TRAVAIL_CLIENT_ID` and
`PATHFINDER_FRANCE_TRAVAIL_CLIENT_SECRET`.

**Company pages.** The companies read are listed in `backend/data/companies.json`
(`{"name", "ats": "greenhouse" | "lever" | "ashby", "token"}`). The ten listed are a starting
point whose board names are unverified; one that does not answer is skipped.

The sources never run against the real service are covered by tests on simulated responses
only. With `PATHFINDER_OFFER_SOURCES=auto` (the default) every source whose key is set is used;
keyless ones are opt-in, so nothing is fetched from a host you did not ask for. Only fixed
search keywords are sent to these services. If every source fails, the last cache, then the demo
catalogue, is served.

Indeed, LinkedIn and Welcome to the Jungle are not sources: they offer no public access to their
postings, and scraping them is against their terms.

## Accounts (optional)

Without setup, everything stays in the browser, including the text of your last CV. To find it
on another device, add accounts with [Supabase](https://supabase.com) (free plan):

1. Create a project and run `supabase/schema.sql` in its SQL editor.
2. Copy the project URL and the `anon` key into `frontend/.env.local`:
   ```
   NEXT_PUBLIC_SUPABASE_URL=…
   NEXT_PUBLIC_SUPABASE_ANON_KEY=…
   ```
3. Restart `make dev`: the app then opens on a sign-in screen, which can be declined.

A signed-in person's CV text, search, corrections, applications and answers are saved to their
own row, which only they can read, and "Supprimer mes données" removes it. Checked against a
real project: sign-up, sign-in, saving, and that a visitor who is not signed in can neither read
nor write the table. Not checked yet: loading on a second device, deletion, and that one account
cannot read another's row.

## What is shown, and what is not

Defaults, changeable in `backend/.env`; contract, experience, country and area are set per
person in the app.

| Filter | Default |
|---|---|
| Contract | internships and apprenticeships; the others on request |
| Experience | none; once you say where you stand, an offer asking for over a year more is left out |
| Country | France |
| Area | none; "only there" is a choice. "Paris" covers Île-de-France |
| Language of the offer | French or English |
| Age | at most 45 days |
| Field | offers from another field than yours are not shown, unless they name what you asked for |
| Shortlist | score ≥ 0.5, ten offers at most |

A location that names no known country fails the country filter. Experience is read from the
offer's words and numbers ("senior", "3 ans d'expérience"); an offer that uses neither is kept.
The shortlist threshold is a setting, not a calibrated value.

## How it works

```mermaid
flowchart LR
    B[Browser<br/>Next.js] -- "/api/backend/*" --> A[FastAPI]
    B -. "signed in: own row only" .-> U[(Supabase)]
    J[Job APIs · company pages] -- "fixed keywords only" --> O[offer store<br/>cache · demo catalogue]
    A --> X[extraction<br/>PDF · DOCX · text]
    X --> S[skills]
    X --> P[profile<br/>+ corrections]
    X --> D[field<br/>3 classifiers]
    O --> F[hard filters<br/>contract · experience · country · area · language · age]
    F --> R[stage 1<br/>meaning · skills · field · request]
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

Skills come from a hand-written French/English taxonomy widened with the digital skills of ESCO.
A skill the CV does not write but that follows from one it does (LLMs, for someone who builds
RAG pipelines) counts for half and is shown apart. The filters are plain rules on the offer's
own words, not a model: a filter has to be predictable.

The API sends every signal of every offer, so the browser re-weights the ranking itself when the
mixer moves, without another request.

## Results

Measured with `make evaluate` (seed 13). The caveats matter more than the numbers.

**Field classification** (accuracy)

| | lexical | in-house transformer | embeddings | ensemble |
|---|---|---|---|---|
| 32 held-out synthetic CVs (French) ¹ | 100 % | 100 % | 100 % | 100 % |
| 5 hand-written French samples ² | 5 / 5 | 5 / 5 | 5 / 5 | 5 / 5 |
| 6 English CVs ³ | 6 / 6 | 2 / 6 | 6 / 6 | 6 / 6 |

**Ranking, on synthetic data** – share of the top-5 offers whose title is in the CV's field ⁴

| Configuration | 48 French CVs | 6 English CVs |
|---|---|---|
| Keywords, skills, field | 98.8 % | 96.7 % |
| + embeddings | 100 % | 100 % |
| + re-ranker (default) | 100 % | 100 % |

¹ **The labelled CVs are generated from templates**: this shows the models learn the templates,
not that they generalise to real résumés.
² `backend/data/samples/`, looked at while tuning the training recipe: a sanity check, not a test set.
³ `backend/data/samples_en/`, also synthetic. The in-house transformer saw French only, which is
why it counts for half a vote.
⁴ Offers are labelled by keywords in their title, on the demo catalogue. This check is at its
ceiling and rewards any weight put on the offer's field: it cannot tell two settings apart.

**Ranking, against a person's answers** – the only measure that can. One person answered
"Candidateriez-vous ?" on 49 live offers for their own CV (31 yes, 18 no). Share of (yes, no)
pairs the ranking puts in the right order; the top ten were all "yes" throughout:

| Step | Pairs in order |
|---|---|
| Before | 74.2 % |
| CV read correctly (name, job title, degree, wider skill vocabulary) | 82.1 % |
| More weight on the offer's field, less on shared keywords | 84.6 % |
| Skills that follow from the CV count for half | 85.0 % |
| Lighter re-ranking (0.1 instead of 0.3) | 91.8 % |

**Read this with care:** one person, one CV, 49 answers, and the weights were set on the very
answers they are measured on. It shows a direction, not a validated setting. Two larger models
were tried on the same answers and not adopted (2 to 3 points for 3 to 10 times the time). The
request signal, the experience filter and the field rule came after these answers and have not
been measured.

To add your own answers: answer "Candidateriez-vous ?" on offers, export, then

```bash
cd backend && uv run pathfinder-eval --judged var/judged-my-cv.json
```

Add `--embedding MODEL` or `--reranker MODEL` to compare models on the same answers. An exported
file holds the text of the CV: keep one made from a real CV under `backend/var/`.

An analysis takes about 1.4 s on a laptop CPU with the semantic models.

## API

Interactive documentation: http://127.0.0.1:8000/docs.

| Endpoint | Purpose |
|---|---|
| `GET /health` | Status, loaded models, offer sources and their freshness |
| `POST /api/v1/analyze` | Multipart: `file` (PDF/DOCX/TXT ≤ 5 MB) or `text`; optional `contracts`, `experience_years`, `country`, `location`, `strict_location`, `request`, `profile` (corrections, JSON), `top_k` |
| `POST /api/v1/cover-letter` | JSON: profile + offer → letter |
| `GET /api/v1/samples` | Synthetic CVs offered as examples |
| `GET /api/v1/offers/recent` | Latest offers of the catalogue |
| `POST /api/v1/offers/refresh` | Fetch the live sources again (at most once a minute) |

```bash
curl -F "file=@backend/data/samples/data.txt" -F "location=Paris" -F "request=computer vision" \
     http://127.0.0.1:8000/api/v1/analyze
```

Every score is a float between 0 and 1. Each match carries its `breakdown` (`text`, `semantic`,
`skills`, `domain`, `rerank`, `request`; `null` for a signal that could not be computed), its
`reasons`, `matched_skills`, `implied_skills`, `missing_skills`, `evidence` (lines of the CV),
`contract`, `years`, `country`, and its position on the map. The response also gives `excluded`
(offers left out, by reason), `shortlist`, `request_terms` and the `weights`.

## Commands

| Command | Effect |
|---|---|
| `make dev` | API and web app together |
| `make test` | Backend test suite + frontend type-check |
| `make lint` | `ruff` and `eslint` |
| `make train` | Tokenizer → MLM pre-training → classifier (about one minute) |
| `make evaluate` | Held-out metrics, written to `backend/models/metrics.json` |

Configuration: `backend/.env.example` (`PATHFINDER_*` variables) and `frontend/.env.example`
(`BACKEND_URL`, Supabase).

## Repository layout

```
backend/
  src/pathfinder/       API, pipeline, NLP core, offers (sources, facts, filters), training, evaluation
  tests/                pytest suite
  data/                 demo offers, companies to read, ESCO skill vocabulary, synthetic CVs, corpus
  models/               tokenizer.json, domain_classifier.pt, metrics.json
  var/                  runtime caches and anything personal, not versioned
frontend/
  src/app/              the page (composition only), layout, styles
  src/components/       journey, home, desk (relief, cards, windows, mixer), profile, account
  src/hooks/            state: entry, workspace, ranking, account, settings, corrections…
  src/lib/              API client, types, scoring, shortlist rules
supabase/               schema of the optional accounts
specs/                  constitution + one folder per feature (spec, plan, tasks)
AGENTS.md               working agreement for contributors and coding agents
```

## How we work

Development is spec-driven: a behaviour change starts in `specs/NNN-feature/spec.md`
(requirement and a testable acceptance criterion), the design goes in `plan.md`, progress in
`tasks.md`. `specs/constitution.md` lists the rules that hold everywhere: a person's data stays
theirs, every score is explainable, nothing is invented, changes are measured. `AGENTS.md` gives
the commands, conventions and guardrails for people and coding agents alike.

| Spec | Subject |
|---|---|
| 001, 003 | The pipeline: reading, classification, live offers, two-stage ranking |
| 005 | The relief and the desk |
| 006 | Targeted applications: filters, shortlist, preparation, follow-up, request |
| 007 | A ranking measured against people |
| 008 | Accounts |
| 009 | The platform: journey, profile, kinds of contract, interface rules |

## Limits and next steps

- One judged set, from one person. Ranking and shortlist quality are otherwise argued from sanity
  checks, not proven.
- The field classifier knows Data, Cybersecurity and Software: jobs in other fields are fetched
  but treated as "another field".
- VIE, CIFRE theses, freelance missions and student jobs can be chosen, but the sources hold few
  or none of them.
- France Travail and the company pages have never been run against the real services.
- The table of French towns holds about a hundred names. The skill vocabulary is about 130
  hand-written entries plus 520 names from ESCO; skills written as sentences are not found.
- The cover letter is a template, not free-form writing. Scanned PDFs and legacy `.doc` files are
  rejected with an explanation.
- The analysis service needs about 1 GB of models: it is not hosted anywhere.

Next: more judged answers from other people and fields, a source for VIE offers, real pages
with their own addresses, account hardening (forgotten password, full deletion), hosting.

## Tech stack

Skill vocabulary: ESCO v1.2.1, digital skills collection, © European Union, reused under the
terms of the ESCO licence.

**Backend** Python 3.12 · FastAPI · PyTorch · sentence-transformers · scikit-learn · rank-bm25 · PyMuPDF · httpx · uv · ruff · pytest
**Frontend** Next.js 15 · React 19 · TypeScript · Tailwind CSS · Supabase (optional) · Instrument Sans (OFL)
