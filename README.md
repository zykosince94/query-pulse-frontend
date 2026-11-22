# Query Pulse Frontend

**The UI for Query Pulse — database performance intelligence for PostgreSQL and MongoDB.**

[![License: Apache 2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111)](https://react.dev/)
[![TypeScript 5.9](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite 7](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Node 24](https://img.shields.io/badge/Node-24-339933?logo=node.js&logoColor=white)](https://nodejs.org/)

A typed React dashboard over the Query Pulse API. It answers three questions in one place: **which
operation is expensive**, **why it is slow** (the plan), and **what to change** (the evidence). The
app also ships its own public guide at `/documentation`.

The API, collector and local demo stack live in
[query-pulse-backend](https://github.com/zykosince94/query-pulse-backend).

[Why](#why-this-ui) · [Screenshots](#screenshots) · [Quick start](#quick-start) ·
[Features](#features) · [Stack](#stack) · [API contract](#the-api-contract) ·
[Testing](#testing-and-quality) · [Accessibility](#accessibility-and-responsive-design) ·
[Documentation](#public-documentation) · [Configuration](#configuration) ·
[Contributing](#contributing) · [License](#license)

## Why this UI?

- **Typed end to end.** The backend's committed `openapi.json` generates the client types.
  Incompatible API changes become type errors, and CI fails if the committed types are stale.
- **The URL is the state.** Explorer filters, the time range, finding tabs and the guide section
  live in validated search params. A copied link reopens the same view.
- **Honest states.** Screens show loading, empty, error and partial-capability states where they
  apply. A missing extension, role or MongoDB profiler says what to fix instead of showing a
  blank chart.
- **Evidence on screen.** A finding links to the exact observation window and plan node it cites;
  charts have a **Show data** table, so the numbers are always inspectable.
- **Accessible by default.** Axe checks run on every main screen and the guide in light and dark.
  Keyboard navigation, semantic landmarks, focus styles and non-colour status all work.
- **Read-only demo.** The demo user can explore everything and change nothing; the backend enforces
  the same rule with a `403`.

## Screenshots

![The Query Pulse workload page](public/documentation/screenshots/workload-home.png)

_The workload page: source health, one ranking across PostgreSQL and MongoDB, and the calls-vs-mean chart._

| Operation and plan                                                                               | Findings                                                                          |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| ![Operation detail with a Seq Scan plan](public/documentation/screenshots/operation-plan-p1.png) | ![Findings with a collection scan](public/documentation/screenshots/findings.png) |

| AI assistant                                                                     | Documentation                                                                        |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| ![AI assistant sample answer](public/documentation/screenshots/ai-assistant.png) | ![The public documentation page](public/documentation/screenshots/documentation.png) |

The full guide, including the demo walkthrough and screenshots, is at `/documentation` in the
running app.

## Quick start

Requires **Node 24** (`.nvmrc`; `engines` allows >=22), npm and the backend stack. Start the backend
first:

```bash
git clone https://github.com/zykosince94/query-pulse-backend.git
cd query-pulse-backend
docker compose up -d --build --wait
# or, if make is available: make demo
```

Then start the UI:

```bash
git clone https://github.com/zykosince94/query-pulse-frontend.git
cd query-pulse-frontend
npm ci
npm run dev
```

Open **http://localhost:5173**. Sign in with `admin` / `admin-demo-password`, or choose **Try the
demo** for a read-only session. The demo sources and the exact fields are in the in-app
**Getting started** section (`/documentation?section=getting-started`); the short version is
PostgreSQL host `demo-postgres`, port `5432`, database `shop`, user `querypulse_monitor` /
`monitor`, and MongoDB host `mongo`, port `27017`, database `shop`, no credentials.

Vite proxies `/api`, `/docs` and `/openapi.json` to the backend (`QP_BACKEND_URL`, default
`http://localhost:8000`). The browser stays on one origin, so the session cookie works without CORS.
The Swagger UI is also at `http://127.0.0.1:8000/docs`.

### Run it for real

The Dockerfile builds the UI into a Caddy image that serves it and proxies the API, with a
certificate issued automatically for a real host name. Start the backend's `compose.prod.yaml`
first (it creates the `query-pulse` network), then:

```bash
QP_SITE_ADDRESS=qp.example.com docker compose up -d --build
```

Leave `QP_SITE_ADDRESS` unset for plain HTTP on port 80. The in-app **Deployment** guide covers
the whole setup.

## Features

- **Workload explorer.** Source health, one ranking across PostgreSQL and MongoDB, total/mean/calls
  sorting, source and text filters, and a calls-vs-mean scatter that separates frequent from slow
  operations. **Lock range** and **Copy link** make a view shareable.
- **Operation detail and plans.** Metrics and per-minute or per-hour history, then a PostgreSQL
  generic plan tree or a MongoDB winning-plan stage view. Seq Scans and collection scans are
  flagged; the exact plan behind a finding is one click away.
- **Findings.** Open, dismissed and resolved tabs with counts, source and rule filters, confidence,
  evidence kind, the facts behind the finding, a suggested SQL or `mongosh` fix to review, and a
  lifecycle where dismissals stick and resolved findings reopen only on newer evidence.
- **AI assistant.** Optional and off by default. Explain a finding or draft a fix from a redacted
  evidence bundle; every claim shows the evidence ids it cites, uncited claims are flagged, rejected
  answers are errors, and drafts are text to copy, never run. The demo's sample answers are labelled
  as written in advance.
- **Data sources.** A list, a test-before-save add/edit form, a capability checklist with the exact
  fix for every missing feature, and collection and MongoDB server panels.
- **Settings and appearance.** AI provider, model and masked key; read-only collection and
  retention values; light/dark mode and three colour themes (Pulse, Lagoon, Dusk), applied before
  first paint.
- **Public documentation.** Search, deep-linkable sections, an in-page table of contents, copyable
  code blocks, screenshots and a theme-aware layout. It is public, static and makes no protected API
  calls.
- **Honest background refresh.** A pill shows when data is refreshing, how fresh it is, and when
  updates fail or the browser is offline. Click it to refresh now.

## Architecture

```
Browser ──React SPA──▶ /api ──▶ FastAPI API ──▶ PostgreSQL + monitored databases
                              (backend repo)
```

The frontend is a static single-page app. It has no backend code, no server-side rendering and no
database access. In development Vite proxies `/api`; in production the included Docker image (Caddy) serves
the build and proxies `/api` on the same origin, so the session cookie stays first-party. The typed
client is generated from the backend's committed schema; the two repos communicate only through
that contract.

## Stack

| Layer                 | Technology                                                       | Why it is here                                                                        |
| --------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Runtime and build     | Node 24 (`.nvmrc`; engines >=22), Vite 7                         | Fast dev server and static build; the app is a same-origin SPA, not SSR.              |
| Language and UI       | TypeScript 5.9 (strict), React 19                                | Typed UI and API contract; a large component ecosystem.                               |
| Routing and URL state | TanStack Router 1.x                                              | Typed routes and validated search params: the URL is the state.                       |
| Server state          | TanStack Query 5                                                 | Caching, polling, `enabled` queries and prefix invalidation.                          |
| Styling               | Tailwind CSS 4, Radix/shadcn-style primitives, CVA, lucide-react | Tokenised design system with accessible primitives and owned components.              |
| Charts                | ECharts 5, lazy-loaded                                           | Log axes, scatter and tooltips; one measure per chart with a table view.              |
| API client            | openapi-typescript, openapi-fetch                                | Types generated from the backend's `openapi.json`; no hand-written request layer.     |
| Documentation         | react-markdown, remark-gfm, rehype-slug                          | Markdown guide with tables, heading anchors and lazy images.                          |
| Tests                 | Vitest 3 + RTL + MSW; Playwright + axe                           | Component states against a typed fake backend; real-stack journeys and accessibility. |
| Quality               | Biome 2                                                          | One fast formatter and linter for TS/TSX/CSS/Markdown.                                |

## The API contract

The backend's committed `openapi.json` is the only contract between the repos.

- `npm run gen:api` turns it into TypeScript types in `src/api/schema.d.ts`. By default it reads
  the sibling checkout `../query-pulse-backend/openapi.json`; set `QP_OPENAPI_SOURCE` to another
  path or a URL. CI checks the committed types against the backend's `main` spec.
- Every request goes through the typed `openapi-fetch` client in `src/api/client.ts` and `unwrap()`.
  A backend change the frontend has not absorbed fails the type check, and CI fails if the
  generated types are stale.
- Never edit `src/api/schema.d.ts` by hand. After a backend API change, run `npm run gen:api`, fix
  any type errors, and commit both.

## Testing and quality

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run gen:api:check
```

| Task                     | Command                                                            | Needs             |
| ------------------------ | ------------------------------------------------------------------ | ----------------- |
| Dev server               | `npm run dev`                                                      | The backend API   |
| Lint and format          | `npm run lint` · fix: `npm run fmt`                                | Node only         |
| Type check               | `npm run typecheck`                                                | Node only         |
| Unit and component tests | `npm test` · watch: `npm run test:watch`                           | Node only         |
| End-to-end tests         | `npx playwright install chromium` once, then `npx playwright test` | The backend stack |
| Production build         | `npm run build`                                                    | Node only         |
| API types                | `npm run gen:api` · check: `npm run gen:api:check`                 | The backend spec  |

Vitest runs component tests against `tests/fake-backend.ts`, a typed MSW backend built from the
schema types; unhandled requests fail the suite. ECharts is mocked in jsdom, so charts are verified
through their **Show data** tables. Playwright runs against the real backend stack: journeys that
need collected data register the demo source and wait for the collector, and axe checks cover the
main screens and the public guide in light and dark.

## Accessibility and responsive design

- Axe checks of every main screen and `/documentation` in light and dark; no serious or critical
  violations.
- Focus is visible, the navigation is keyboard reachable, and status is never conveyed by colour
  alone.
- Charts have a **Show data** table; the plan viewers expose the same text and structure without
  relying on a canvas.
- The guide is checked at **1280px** and **375px** with no horizontal page scroll; the app shell
  uses the same responsive layout.
- Light, dark and three colour themes share one token set in `src/styles/tokens.css`.

## Public documentation

The guide at **`/documentation`** is public and makes no protected API calls. Its content lives in
`src/features/docs/content/` as Markdown and covers getting started, the user guide, concepts, an
API summary, configuration, self-hosting, security, troubleshooting, architecture and the demo
walkthrough. Sections are searchable and deep-linkable (`?section=api`), images are lazy-loaded, and
code blocks have a Copy button. The backend's **Swagger UI** remains at `/docs`; the frontend guide
never uses that path. Set `QP_API_DOCS_URL` if the API docs live on another origin.

## Configuration

| Variable                                    | Default                               | Purpose                                                                                                 |
| ------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `QP_BACKEND_URL`                            | `http://localhost:8000`               | Where the dev server proxies `/api`, `/docs` and `/openapi.json`                                        |
| `QP_OPENAPI_SOURCE`                         | `../query-pulse-backend/openapi.json` | Spec used by `npm run gen:api` (a path or URL)                                                          |
| `QP_API_DOCS_URL`                           | `/docs`                               | The Swagger UI link used by the documentation page; set an absolute URL if the API is on another origin |
| `QP_SITE_ADDRESS` / `QP_API_UPSTREAM`       | `:80` / `app:8000`                    | Container image only: the host name Caddy serves, and where it proxies the API                          |
| `E2E_ADMIN_USERNAME` / `E2E_ADMIN_PASSWORD` | `admin` / `admin-demo-password`       | Credentials for the Playwright tests                                                                    |

## Scope and limitations

- The UI needs the backend API; the local demo is the Docker stack in the backend repo, and there
  is no hosted demo.
- One admin and an optional read-only demo user; no multi-tenant workspaces or SSO.
- The public guide is client-rendered, not server-rendered; that is a deliberate trade-off for a
  static SPA and a single-origin deployment.
- Query Pulse is a focused performance workbench, not a general APM, alerting or log-analysis
  product.
- Charts need collected data; the empty and partial states explain what is missing rather than
  inventing a result.

## Project layout

```
src/
  api/              generated schema.d.ts + the typed client and error helpers
  routes/           route tree, guards, query client and router setup
  features/
    auth/           sign-in page, session queries and mutations
    shell/          app shell: navigation, user, sign out
    sources/        data sources: list, add/edit form, detail, checklist, collection and server panels
    workload/       health strip, explorer, operation page, plan viewers (PostgreSQL, MongoDB)
    findings/       findings page, finding card, queries
    ai/             the AI panel on a finding, AI queries
    settings/       the Settings page
    docs/           the public documentation page and its Markdown sections
  components/charts/  ECharts wrapper (lazy-loaded) and the one-series TrendChart
  components/ui/    shadcn/ui-style building blocks (button, input, card, ...)
  styles/           tokens.css (shared design tokens) and Tailwind setup
tests/              Vitest tests; fake-backend.ts mocks the API with types from the spec
e2e/                Playwright tests against the real backend
scripts/gen-api.mjs API type generation
Dockerfile, Caddyfile, compose.yaml   the production image: static UI + same-origin API proxy
```

## Security

To report a vulnerability privately, see [SECURITY.md](SECURITY.md).

## Contributing

Issues and pull requests are welcome. Before opening a PR:

1. Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run gen:api:check`.
2. Keep server data in TanStack Query, local UI state in `useState`, and URL state in validated
   search params.
3. Use the design tokens in `src/styles/tokens.css`; never hard-code colours or radii.
4. Check that write actions respect `useCanWrite()`; the backend enforces the same rule.
5. For an API change, update the backend and export `openapi.json` first, then run `npm run gen:api`
   here and commit the generated types.
6. Keep the guide under `src/features/docs/content/` free of secrets and protected API calls.

## License

Licensed under the [Apache License 2.0](LICENSE). Copyright 2026 Rishabh Pandey.

If you redistribute this project or a derivative of it, keep the [NOTICE](NOTICE) file with it, as
section 4(d) of the license requires.
