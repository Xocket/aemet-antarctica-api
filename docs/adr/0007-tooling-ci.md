# ADR-0007: Tooling, quality gates and CI

- **Status:** Accepted
- **Date:** 2026-08-24
- **Deciders:** Daniel Bostan

## Context

Evaluators focus on testing practices, maintainability, readability and ease of
refactoring; the email demands strong documentation. We want machine-enforced quality,
not promises.

## Decision

**Python (backend/):**
- `uv` for dependency management (lockfile committed; reproducible).
- Python **3.12** pinned (stable across pydantic/pandas/pydantic toolchains).
- `ruff` (lint + format) and `mypy --strict`; both clean at all times.
- `pytest` + `pytest-asyncio` + `respx` (httpx mocking) + `coverage`; targets ≥85 %.
- Live-API tests marked `@pytest.mark.live`, excluded by default via `addopts`.

**TypeScript (frontend/):**
- Vite, `tsc --noEmit`, ESLint (typescript-eslint), Vitest + RTL.

**Repo / CI:**
- GitHub Actions: two jobs (`backend`: ruff→mypy→pytest; `frontend`:
  eslint→tsc→vitest→build). Docker build job on tags.
- `pre-commit` config (ruff, format, end-of-file-fixer, basic hygiene).
- Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`) — small, honest,
  reviewable history.
- Multi-stage Dockerfiles (backend: uv→slim runtime; frontend: node build→nginx) +
  `docker-compose.yml` wiring API + web.
- `.env.example` documents every variable; secrets never committed.

## Alternatives rejected

- *Poetry*: heavier, slower installs vs uv for the same lockfile guarantees.
- *flake8+black+isort*: three tools replaced by ruff.
- *No mypy*: contradicts "ease of refactoring" and NFR-2.

## Consequences

- Every commit passes the same gates the evaluator can run: `uv run pytest`,
  `npm run test` — instructions in README.
- CI badge + coverage summary in PRs doubles as evidence for the report.
