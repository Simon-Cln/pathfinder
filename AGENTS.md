# AGENTS.md

Working agreement for coding agents (and humans) on this repository. Read it before changing
anything; `specs/constitution.md` holds the rules that are not up for negotiation.

## What this project is

PathFinder.ai reads a CV, keeps the few offers (internship, apprenticeship, first job) worth an
application, says why, and helps prepare and follow each one. The interface is in French.

- `backend/` – Python 3.12 service (FastAPI). In-house NLP (BPE tokenizer, transformer encoder),
  skill taxonomy, live offer connectors, two-stage ranking with local embedding and re-ranking
  models.
- `frontend/` – Next.js 15 / React 19 / Tailwind dashboard. Talks to the API through the
  `/api/backend/*` rewrite declared in `frontend/next.config.ts`.
- `supabase/` – schema of the optional accounts (one row per person, row-level security).
- `specs/` – one folder per feature: `spec.md` (what and why), `plan.md` (how), `tasks.md` (status).

## Commands

| Goal | Command |
|---|---|
| Install everything | `make install` |
| Run API + web app | `make dev` (API :8000, web :3000) |
| Backend tests | `cd backend && uv run pytest` |
| Backend lint / format | `cd backend && uv run ruff check . && uv run ruff format .` |
| Frontend checks | `cd frontend && npm run lint && npm run typecheck && npm run build` |
| Retrain the models | `make train` (about one minute, CPU or Apple GPU) |
| Measure the pipeline | `make evaluate` (writes `backend/models/metrics.json`) |
| Measure against human answers | `cd backend && uv run pathfinder-eval --judged var/<file>.json` (files exported from the app) |
| Try other models | add `--embedding MODEL` / `--reranker MODEL` to `pathfinder-eval` (never writes `metrics.json`) |
| Semantic-layer tests | `cd backend && PATHFINDER_TEST_SEMANTIC=1 uv run pytest tests/test_semantic.py` |

Run the checks of the side you touched before saying a change is done. CI runs all of them
except the semantic-layer tests, which download models: run those locally when you touch
`semantic.py`, `matching.py` or the domain ensemble. The default suite makes no network call.

## How to work: spec first

1. **Locate or write the spec.** A behaviour change starts in `specs/NNN-feature/spec.md`:
   requirement (`FR-…`) and an acceptance criterion that a test can check.
2. **Update `plan.md`** when the design changes (new module, new dependency, new signal).
3. **Track it in `tasks.md`** – tick tasks as they land, add follow-ups instead of leaving TODOs in code.
4. **Implement with a test.** Backend behaviour gets a pytest; a fixed bug gets a regression test.
5. **Measure, don't assert.** Anything that claims to improve classification or ranking is run
   through `make evaluate`, and the numbers in the README are updated in the same change.

Small fixes (typo, dependency bump, refactor without behaviour change) skip steps 1–3.

## Conventions

- **API contract** lives in `backend/src/pathfinder/schemas.py` and is mirrored by hand in
  `frontend/src/lib/types.ts`. Change both in the same commit.
- **Scores** are floats in `[0, 1]` everywhere in the API; only the UI turns them into percentages
  (`frontend/src/lib/format.ts`).
- **Configuration** goes through `pathfinder.config.Settings` (`PATHFINDER_*` env vars); no
  hard-coded paths, ports or URLs elsewhere.
- **Python**: type hints on public functions, `ruff` clean, no `print` outside the CLIs.
- **TypeScript**: `strict`, no `any`; components take data and callbacks as props, state lives in
  `src/hooks/`. `app/page.tsx` composes hooks and components and decides nothing itself.
- **Interface**: one accent colour (main action, the mark, the selected offer); nothing moves
  on hover; no marker before a heading, no icon above a card title; one typeface. The rules are
  UI-01 to UI-07 in `specs/009-platform/spec.md`.
- **Tailwind**: component classes are defined in `globals.css`; never build a class name by
  string interpolation (the unused-class purge would drop it).
- **Colours** come from the CSS variables in `globals.css` (light and dark values); no literal
  colour in a component.
- **Comments** explain why, not what. Code, comments and documentation are in English; every
  text a person reads in the app is French (addressed with "vous"), cover letters included.

## Guardrails

- **Personal data.** CVs are personal data: never commit a real CV, never log CV content (sizes
  and labels only), never write uploads to disk in the API. Sample data must be synthetic.
  The browser may keep a person's CV for them, and their account row when they are signed in
  (`supabase/schema.sql`, row-level security): nowhere else, and never without a way to delete it.
- **No model or job service receives a CV.** No hosted model or API may receive CV text; job
  APIs get fixed keywords only. The one exception is the signed-in person's own database row. Error messages from HTTP clients are logged by type, never in
  full (URLs can hold API keys).
- **Data files are inputs.** Code must not modify anything under `backend/data/` at runtime;
  caches go to `backend/var/`.
- **Model artefacts.** Only `tokenizer.json`, `domain_classifier.pt` and `metrics.json` are
  versioned; retrain all of them together (`make train && make evaluate`), never one alone.
- **No invented facts** in generated letters: a paragraph without source data is omitted.
- **Judged sets.** A file exported from the app holds the text of a CV. One made from a real CV
  stays under `backend/var/`; only sets built on the synthetic samples may be versioned.
- **Honest metrics.** The labelled CVs are synthetic; say so whenever accuracy is quoted.
- **Dependencies.** Adding one needs a line of justification in the feature's `plan.md`.

## Definition of done

- Tests, lint, type-check and build pass for the side that changed.
- Spec, plan and tasks reflect what was actually built.
- README updated when behaviour, commands or measured results changed.
- No secrets, personal data or build output in the diff.
