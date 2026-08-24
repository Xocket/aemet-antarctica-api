# ADR-0006: Frontend stack — Vite + React + TypeScript (strict)

- **Status:** Accepted
- **Date:** 2026-08-24
- **Deciders:** Daniel Bostan

## Context

Part 3 asks for a convenient way to view the data (table + maybe chart), explicitly
evaluating *"concepts, code organization and use of TypeScript"* (FR-20, FR-22). The
job posting lists JavaScript/TypeScript and React among the "will impress us" skills.

## Decision

A small, strictly-typed SPA:

- **Vite + React 18 + TypeScript `strict`** — fast toolchain, zero-config DX.
- **TanStack Query** for server state (caching, retries, loading/error states).
- **TanStack Table** for the results grid (sorting, pagination) and **Recharts** for
  the multi-series time chart.
- Plain CSS (design tokens, dark-friendly palette) — no heavy UI kit; keeps the bundle
  lean and the code reviewable.
- Feature-first folder structure (`api/`, `components/`, `hooks/`, `pages/`, `types/`)
  mirroring backend layering; a generated-or-handwritten `types/api.ts` as the single
  source of truth for DTOs.
- Vitest + React Testing Library smoke tests (render → filter → fetch mocked → table
  rows present; CSV link present).

## Alternatives rejected

- *Next.js/SSR*: no SEO/SSR need for an internal data viewer; adds runtime weight.
- *Chart-only or table-only*: challenge says table, *maybe* chart — we do both since
  traders explore patterns visually.
- *MUI/Chakra*: faster to start, but obscures exactly the code-organization signal we
  want to send for a small app.

## Consequences

- TypeScript strict mode demonstrates the evaluator's stated criterion directly.
- The SPA talks only to `/api/v1` — supporting endpoints (stations/summary) exist to
  serve it, as the challenge anticipates.
- Dev proxy (`vite.config.ts`) and Docker wiring keep `npm run dev` one command.
