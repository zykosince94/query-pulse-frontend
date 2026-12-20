# Query Pulse Frontend

**The web app for Query Pulse: find your most expensive PostgreSQL and MongoDB queries, see why they
are slow, and review a fix backed by evidence.**

[![CI](https://github.com/zykosince94/query-pulse-frontend/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/zykosince94/query-pulse-frontend/actions/workflows/ci.yml)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite 7](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)](https://vite.dev/)

## [Try the online demo](https://zykosince94.github.io/demos/query-pulse/)

The real dashboard with sample PostgreSQL and MongoDB data, in your browser.
There is nothing to install: the sign-in is already filled in, and the demo is read-only.

![The workload page: source health, filters and a chart of calls against mean time](public/documentation/screenshots/workload-home.png)

Query Pulse is an open-source, self-hosted performance tool for backend engineers, DBAs and platform
teams. This repository is its React app. The API, the collector and the demo databases live in
[query-pulse-backend](https://github.com/zykosince94/query-pulse-backend), whose README explains how
the whole product works.

[Tour](#a-tour-of-the-app) · [Highlights](#engineering-highlights) · [Quick start](#quick-start) ·
[Architecture](#architecture) · [Tech stack](#tech-stack) · [Testing](#testing) ·
[Documentation](#documentation) · [Limitations](#scope-and-limitations) ·
[Contributing](#contributing)

## A tour of the app

**Workload** (above) ranks PostgreSQL statements and MongoDB query shapes together. The scatter chart
separates queries that are slow from queries that are slow _and_ frequent, which are the ones to fix
first.

| Operation: what it costs over time                                                                        | Plan: the expensive step, flagged                                                                                |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| ![An operation with its total time, calls and history](public/documentation/screenshots/operation-p1.png) | ![A PostgreSQL plan flagged for reading the whole table](public/documentation/screenshots/operation-plan-p1.png) |

| Finding: the problem, the evidence and a fix                                               | AI assistant: an explanation that cites its evidence                                                          |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| ![A collection scan finding with its facts](public/documentation/screenshots/findings.png) | ![A sample AI answer with evidence ids under each claim](public/documentation/screenshots/ai-explanation.png) |

There is also guided **data source** setup that checks what can be monitored and how to fix gaps,
light and dark modes with three colour themes, and a full product guide built into the app.

The AI assistant is optional and off by default. The demo's answers are samples written in advance,
and are labelled that way.

## Engineering highlights

- **The API contract is enforced by the compiler.** TypeScript types are generated from the backend's
  `openapi.json`, and every request goes through [one typed client](src/api/client.ts). An
  incompatible API change becomes a type error, and CI fails if the generated types are out of date.
- **The URL is the state.** Filters, time ranges, tabs and the plan step a finding cites live in
  [validated search params](src/features/workload/search.ts). A copied link reopens the same view, and
  an invalid value falls back to its default instead of breaking the page.
- **Screens admit what they don't know.** Loading, empty, error and partly available states are
  designed and tested. A [status pill](src/features/shell/SyncIndicator.tsx) shows how fresh the data
  is and when updates are failing or the browser is offline.
- **Charts are never the only source.** Detailed charts have a **Show data** table with the same
  numbers. That helps people who can't use the chart, and it is how the tests check the values.
- **Accessibility is tested.** Every main screen runs through axe in light and dark mode, and a
  serious or critical violation fails CI.
- **Query text is treated as untrusted.** It comes from monitored databases, so it is always rendered
  as text and never as HTML, including inside chart tooltips.

## Quick start

You need **Node 24** (22 or later works) and the backend stack, which needs **Docker** with Compose v2.

**1. Start the backend** with its demo databases:

```bash
git clone https://github.com/zykosince94/query-pulse-backend.git
cd query-pulse-backend
docker compose up -d --build --wait
```

**2. Start the app** in a second terminal, outside the backend folder:

```bash
git clone https://github.com/zykosince94/query-pulse-frontend.git
cd query-pulse-frontend
npm ci
npm run dev
```

**3. Sign in** at **http://localhost:5173** with `admin` / `admin-demo-password` (local demo only).

**4. Add the demo databases** under **Data sources → Add source**. Test, then save:

| Engine     | Host            | Port  | Database | Username             | Password  |
| ---------- | --------------- | ----- | -------- | -------------------- | --------- |
| PostgreSQL | `demo-postgres` | 5432  | `shop`   | `querypulse_monitor` | `monitor` |
| MongoDB    | `mongo`         | 27017 | `shop`   | (none)               | (none)    |

Data appears within about a minute, and findings after about three. The
[demo walkthrough](src/features/docs/content/demo-walkthrough.md) explains each one.

### Deploy it

The Docker image serves the app with Caddy, proxies the API on the same origin and obtains an HTTPS
certificate for your host name. Start the backend's `compose.prod.yaml` first, then:

```bash
QP_SITE_ADDRESS=qp.example.com docker compose up -d --build
```

The [deployment guide](src/features/docs/content/deployment.md) covers the full setup.

## Architecture

```mermaid
flowchart LR
    B["Browser<br/>React single-page app"] -->|same origin| P["Vite (development)<br/>Caddy (production)"]
    P -->|"/api"| API["FastAPI backend"]
    P -->|"everything else"| S["Static files"]
    SPEC["Backend openapi.json"] -.->|npm run gen:api| T["Generated types"] -.-> B
```

The app is static files; all data comes from the backend API. Serving both from one origin keeps the
session in an HttpOnly cookie, with no tokens in browser storage and no CORS setup.

Each kind of state has one home:

| State                         | Where it lives                   |
| ----------------------------- | -------------------------------- |
| Server data                   | TanStack Query                   |
| Filters, time ranges and tabs | The URL, through TanStack Router |
| Short-lived UI state          | React component state            |

## Tech stack

| Area            | Technology                                    | Why                                                          |
| --------------- | --------------------------------------------- | ------------------------------------------------------------ |
| UI              | React 19, TypeScript (strict)                 | A typed UI from API response to component                    |
| Routing         | TanStack Router                               | Typed routes and validated search params                     |
| Server data     | TanStack Query                                | Caching, background refresh and invalidation                 |
| API client      | openapi-typescript, openapi-fetch             | Generated types and no hand-written request layer            |
| Styling         | Tailwind CSS 4, shadcn-style components       | Components owned by the project, themed by one set of tokens |
| Charts          | ECharts, loaded on demand                     | Log-scale scatter charts without slowing the first load      |
| Tests           | Vitest, Testing Library, MSW, Playwright, axe | Fast component tests and journeys against the real backend   |
| Build and serve | Vite 7, Biome, Docker, Caddy                  | Quick builds, one linter and formatter, automatic HTTPS      |

## Testing

- **Component tests** run against a fake API typed from the same schema as the app. A request the fake
  doesn't expect fails the suite.
- **End-to-end tests** run in a browser against the real backend, its collector and live demo
  databases, not mocks.
- **CI** runs both on every push, along with linting, type checks, a production build and the API
  contract check.

| Task                  | Command                                                    | Needs             |
| --------------------- | ---------------------------------------------------------- | ----------------- |
| Lint and format check | `npm run lint` (fix with `npm run fmt`)                    | Node only         |
| Type check            | `npm run typecheck`                                        | Node only         |
| Component tests       | `npm test`                                                 | Node only         |
| Production build      | `npm run build`                                            | Node only         |
| API types             | `npm run gen:api` (check with `npm run gen:api:check`)     | The backend spec  |
| End-to-end tests      | `npx playwright install chromium` once, then `npm run e2e` | The backend stack |

## Documentation

The product guide is part of the app, at `/documentation`, and needs no sign-in. You can also read it
here: [overview](src/features/docs/content/overview.md) ·
[user guide](src/features/docs/content/user-guide.md) ·
[concepts](src/features/docs/content/concepts.md) ·
[configuration](src/features/docs/content/configuration.md) ·
[security](src/features/docs/content/security.md) ·
[troubleshooting](src/features/docs/content/troubleshooting.md) ·
[FAQ](src/features/docs/content/faq.md)

## Scope and limitations

- The app needs the backend API; it does nothing on its own.
- There is one admin and an optional read-only demo user; no SSO or workspaces.
- It is a focused query performance tool, with no alerting, log analysis or general application
  monitoring.

## Contributing

Query Pulse is open source, and issues and pull requests are welcome. Before opening a pull request:

1. Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run gen:api:check`.
2. Use the design tokens in `src/styles/tokens.css` instead of hard-coded colours.
3. Hide write actions with `useCanWrite()`; the backend enforces the same rule.
4. For an API change, update the backend's `openapi.json` first, then run `npm run gen:api` and commit
   the result. Never edit `src/api/schema.d.ts` by hand.

<details>
<summary><strong>Configuration</strong></summary>

| Variable                                    | Default                               | Purpose                                        |
| ------------------------------------------- | ------------------------------------- | ---------------------------------------------- |
| `QP_BACKEND_URL`                            | `http://localhost:8000`               | Where the dev server proxies the API           |
| `QP_OPENAPI_SOURCE`                         | `../query-pulse-backend/openapi.json` | The spec for `npm run gen:api` (a path or URL) |
| `QP_API_DOCS_URL`                           | `/docs`                               | The Swagger UI link in the product guide       |
| `QP_SITE_ADDRESS`                           | `:80`                                 | Docker image only: the host name Caddy serves  |
| `QP_API_UPSTREAM`                           | `app:8000`                            | Docker image only: where Caddy proxies the API |
| `E2E_ADMIN_USERNAME` / `E2E_ADMIN_PASSWORD` | `admin` / `admin-demo-password`       | The account the end-to-end tests use           |

</details>

<details>
<summary><strong>Project layout</strong></summary>

```
src/
  api/                generated types and the typed client
  routes/             route tree, guards and router setup
  features/
    workload/         explorer, operation page, plan viewers
    findings/         findings page and finding card
    sources/          data source list, form, detail and checklist
    ai/               the AI assistant panel
    docs/             the product guide and its Markdown
    auth/ settings/ shell/ theme/
  components/         charts and shared UI building blocks
  styles/             design tokens and Tailwind setup
tests/                component tests and the typed fake API
e2e/                  Playwright journeys
scripts/gen-api.mjs   API type generation
```

</details>

## License

Query Pulse is open source under the [Apache License 2.0](LICENSE): you can use, modify and
redistribute it, including commercially. If you redistribute it, keep the [NOTICE](NOTICE) file.

To report a vulnerability privately, see [SECURITY.md](SECURITY.md).

Created by **Rishabh Pandey** · [GitHub](https://github.com/zykosince94) ·
[Website](https://zykosince94.github.io)
