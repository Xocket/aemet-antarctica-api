# ADR-0001: Backend framework — FastAPI (declining the Node.js option)

- **Status:** Accepted
- **Date:** 2026-08-24
- **Deciders:** Daniel Bostan

## Context

The challenge requires a web service in *FastAPI or Flask* (FR-1). The recruiting
email additionally offered flexibility to use *Node.js or another stack* "que te
acomode" (CON-7), asking that decisions be justified.

The target role lists **Python and SQL at intermediate level as "imprescindible"**,
with FastAPI named in both the job description and the challenge. Part 2 introduces
async-flavoured concerns (concurrent consumers, stampede protection, background sync).

## Decision

Implement the backend in **Python 3.12 with FastAPI**, declining the Node.js option.

## Rationale

1. **Audience**: evaluators assess "proper use and knowledge of common Python
   packages" — the strongest submission is the one evaluated in its native tongue.
2. **Job alignment**: the internship is Python/Django/FastAPI-centric; choosing
   Node would signal fit, not skill.
3. **Framework over micro-framework**: FastAPI gives async I/O (needed for Part 2's
   concurrency story), Pydantic v2 validation with precise 422 semantics, automatic
   OpenAPI/Swagger (free developer UX for the "traders"), and dependency injection —
   Flask would require bolting these on (Flask+async is second-class).
4. **Type safety**: mypy-strict code + Pydantic runtime models close the gap between
   docs and behaviour.

## Consequences

- Async-first codebase (`httpx`, `aiosqlite`, `SQLAlchemy 2 async`).
- Node.js remains used where it is genuinely the right tool: the Part 3 frontend
  (TypeScript/React) — so the submission still demonstrates JS/TS competence.
- Acknowledging the email's flexibility explicitly in the README (transparency).
