.PHONY: install dev backend frontend test lint format train evaluate

install:  ## Install backend and frontend dependencies
	cd backend && uv sync
	cd frontend && npm ci

backend:  ## API on http://127.0.0.1:8000
	cd backend && uv run pathfinder-api

frontend:  ## Web app on http://localhost:3000
	cd frontend && npm run dev

dev:  ## API + web app together (Ctrl+C stops both)
	$(MAKE) -j2 backend frontend

test:
	cd backend && uv run pytest
	cd frontend && npm run typecheck

lint:
	cd backend && uv run ruff check . && uv run ruff format --check .
	cd frontend && npm run lint

format:
	cd backend && uv run ruff check --fix . && uv run ruff format .

train:  ## Tokenizer -> MLM pre-training -> domain classifier (about 1 min on a laptop)
	cd backend && uv run pathfinder-train all

evaluate:  ## Writes backend/models/metrics.json
	cd backend && uv run pathfinder-eval
