.PHONY: help install dev dev-web lint format typecheck test test-live coverage test-web lint-web build-web up down clean

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2}'

install: ## Install backend and frontend dependencies
	cd backend && uv sync
	cd frontend && npm install

dev: ## Run the backend API locally with autoreload
	cd backend && uv run uvicorn app.main:app --reload --port 8000

dev-web: ## Run the frontend dev server
	cd frontend && npm run dev

lint: ## Ruff lint backend
	cd backend && uv run ruff check .

lint-web: ## ESLint frontend
	cd frontend && npm run lint

format: ## Ruff format backend
	cd backend && uv run ruff format .

typecheck: ## Mypy strict typecheck backend
	cd backend && uv run mypy

test: ## Run backend tests (no live API calls)
	cd backend && uv run pytest

coverage: ## Run backend tests with coverage report
	cd backend && uv run pytest --cov=app --cov-report=term-missing

test-live: ## Run tests against the real AEMET API (needs AEMET_API_KEY)
	cd backend && uv run pytest -m live

test-web: ## Run frontend tests (vitest)
	cd frontend && npm test

build-web: ## Typecheck & build frontend for production
	cd frontend && npm run build

up: ## Docker compose up with build
	docker compose up --build

down: ## Docker compose down
	docker compose down

clean: ## Remove caches, build artifacts and temporary files
	cd backend && rm -rf .pytest_cache .mypy_cache .ruff_cache .coverage htmlcov dist
	cd frontend && rm -rf dist node_modules/.vite
