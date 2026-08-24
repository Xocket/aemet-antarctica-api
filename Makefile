.PHONY: help install dev lint format typecheck test test-live coverage clean

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

install: ## Install backend dependencies (uv)
	cd backend && uv sync

dev: ## Run the API locally with autoreload
	cd backend && uv run uvicorn app.main:app --reload --port 8000

dev-web: ## Run the frontend dev server
	cd frontend && npm run dev

lint: ## Ruff lint
	cd backend && uv run ruff check .

format: ## Ruff format
	cd backend && uv run ruff format .

typecheck: ## Mypy strict
	cd backend && uv run mypy

test: ## Run backend tests (no live API calls)
	cd backend && uv run pytest

test-live: ## Run tests against the real AEMET API (needs AEMET_API_KEY)
	cd backend && uv run pytest -m live

up: ## Docker compose (api + web)
	docker compose up --build

clean: ## Remove caches and build artifacts
	cd backend && rm -rf .pytest_cache .mypy_cache .ruff_cache .coverage htmlcov dist
