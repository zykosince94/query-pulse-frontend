The backend generates its OpenAPI schema from code and commits `openapi.json`. This page
summarizes the conventions and endpoint groups; the authoritative, always-current reference is
the interactive **Swagger UI**.

- **Swagger UI:** [Open the interactive API reference]({{API_DOCS_URL}})
- **OpenAPI JSON:** [Download the schema]({{OPENAPI_URL}})

The frontend talks to the API on the same origin under `/api`. In the local setup, Vite proxies
`/api`, `/docs` and `/openapi.json` to the backend. In production, the reverse proxy should do
the same; see **Self-hosting**.

## Authentication and sessions

- Sign-in creates a signed session cookie named `qp_session`. It is `HttpOnly` and
  `SameSite=Lax`, and `Secure` when the backend runs with HTTPS-only cookies.
- The cookie holds only the user id. The server loads the user on every request, so a deleted
  user is signed out immediately.
- Sessions last 12 hours by default.
- The sign-in endpoint returns **429** after 10 failed attempts from one client within 5
  minutes, with `Retry-After`. Successful sign-ins never count.
- Every state-changing request with an `Origin` header from another site is refused with
  **403** before the route runs. Requests without an `Origin` (scripts, curl) are not browser
  cross-site requests and pass.

The sign-in endpoints are public. Every other endpoint requires a session; write endpoints also
require a writer (the demo user is read-only).

```http
POST /api/auth/login
Content-Type: application/json

{"username": "admin", "password": "…"}
```

The user object:

```json
{ "username": "admin", "role": "admin", "read_only": false }
```

| Method and path         | Access  | Purpose                                         |
| ----------------------- | ------- | ----------------------------------------------- |
| `GET /api/auth/config`  | Public  | Whether the demo is enabled                     |
| `POST /api/auth/login`  | Public  | Start a session                                 |
| `POST /api/auth/demo`   | Public  | Start a read-only demo session; 404 if disabled |
| `POST /api/auth/logout` | Public  | End the session                                 |
| `GET /api/auth/me`      | Session | The current user                                |

## Conventions

- Request and response bodies are JSON.
- Errors use FastAPI's shape: `{"detail": "message"}`. Validation errors return **422** with a
  list of field errors in `detail`.
- Path ids are PostgreSQL integers; an id outside 1…2,147,483,647 is a **422**, not a server
  error.
- Every response carries `X-Request-ID`; the same id appears on the request's log line.
- A time window is either `minutes` (the last N minutes) or `start` with an optional `end`
  (ISO 8601; UTC when no zone is given). A window must be between one minute and 31 days. An
  observation belongs to the window when its interval **ended** inside it.

## Ops

| Method and path | Access | Purpose                                                                   |
| --------------- | ------ | ------------------------------------------------------------------------- |
| `GET /health`   | Public | Liveness: the process is up                                               |
| `GET /ready`    | Public | Readiness: `SELECT 1` against the app database; 503 when it cannot answer |

## Data sources

| Method and path                       | Access  | Purpose                                        |
| ------------------------------------- | ------- | ---------------------------------------------- |
| `GET /api/sources`                    | Session | List sources                                   |
| `GET /api/sources/{source_id}`        | Session | One source with its capability checklist       |
| `POST /api/sources/test`              | Admin   | Test a connection; never saves                 |
| `POST /api/sources`                   | Admin   | Create a source (only after a successful test) |
| `PUT /api/sources/{source_id}`        | Admin   | Update a source                                |
| `POST /api/sources/{source_id}/check` | Admin   | Re-check with the stored settings              |
| `DELETE /api/sources/{source_id}`     | Admin   | Delete a source                                |
| `GET /api/collector/status`           | Session | Whether the collector is running               |

A failed connection test is a normal `200` result with `ok: false`; it is not an HTTP error.
The error codes are:

| Code                  | Meaning                                              |
| --------------------- | ---------------------------------------------------- |
| `unreachable`         | Nothing listening, connection refused or DNS failure |
| `timeout`             | No answer within the connect timeout                 |
| `auth_failed`         | Wrong username or password                           |
| `tls`                 | TLS required/refused, or a certificate problem       |
| `database_not_found`  | The database does not exist                          |
| `permission_denied`   | The role cannot read what is needed                  |
| `unsupported_version` | The server is too old for the requested feature      |
| `unknown`             | Anything else, with a message that avoids secrets    |

Credentials are never returned. A source response has `has_password`, not the password. A saved
password is only sent to the engine, host, port and username it was saved for.

## Workload and collector

| Method and path                                 | Access  | Purpose                                                |
| ----------------------------------------------- | ------- | ------------------------------------------------------ |
| `GET /api/workload/health?minutes=60`           | Session | One entry per source with calls, total time and points |
| `GET /api/sources/{source_id}/trend?minutes=60` | Session | Calls and total time per minute                        |
| `GET /api/sources/{source_id}/server`           | Session | The latest MongoDB `serverStatus` sample, or null      |
| `GET /api/collector/status`                     | Session | Collector heartbeat and source count                   |

`minutes` is 5–1440 for trends and health. Every minute in the window has a point, zeros
included; the unfinished current minute is excluded.

## Explorer and plans

| Method and path                            | Access  | Purpose                                                |
| ------------------------------------------ | ------- | ------------------------------------------------------ |
| `GET /api/operations`                      | Session | Ranked operations over a window                        |
| `GET /api/operations/{operation_id}`       | Session | One operation with its metric history                  |
| `GET /api/operations/{operation_id}/plan`  | Session | The latest plan, or why there is none                  |
| `POST /api/operations/{operation_id}/plan` | Admin   | Capture a PostgreSQL plan now                          |
| `GET /api/plans/{plan_id}`                 | Session | One stored plan by id (the exact plan a finding cites) |

List parameters: `sort` = `total_time` (default), `mean_time` or `calls`; `source_id`; `q`
(literal, case-insensitive, up to 200 characters); `limit` 1–200 (default 50). Ties are ordered
by operation id, so the order is stable.

A plan response has a `status`:

| Status         | Meaning                                                     |
| -------------- | ----------------------------------------------------------- |
| `captured`     | A plan is stored, with the raw JSON and a parsed tree       |
| `failed`       | EXPLAIN ran and gave no plan; `reason` says why             |
| `not_captured` | Plans work here, but none has been captured yet             |
| `unavailable`  | The source cannot produce plans; `reason` and `fix` say why |

PostgreSQL plans are generic plans. MongoDB plans use `queryPlanner` verbosity and are redacted.
The admin's capture button for a MongoDB operation returns the stored plan unchanged; only the
collector holds the command needed to explain one.

## Findings

| Method and path                    | Access  | Purpose                                                                               |
| ---------------------------------- | ------- | ------------------------------------------------------------------------------------- |
| `GET /api/findings`                | Session | Findings and status counts; filters: status, source, rule, operation                  |
| `GET /api/findings/{finding_id}`   | Session | One finding                                                                           |
| `PATCH /api/findings/{finding_id}` | Admin   | Set status to `open`, `dismissed` or `resolved`                                       |
| `GET /api/rules`                   | Session | The rule catalogue: id, title, description, evidence strength, confidence, thresholds |

A finding includes its rule, target, title, summary, confidence, evidence strength, suggested
action, action SQL or `mongosh` command (never executed), facts, evidence items, status and
timestamps. Evidence items are operations (a fingerprint and a window), plans (a plan id and a
node path) or relation samples, each with an `available` flag for retention.

## AI and settings

| Method and path                             | Access  | Purpose                                                   |
| ------------------------------------------- | ------- | --------------------------------------------------------- |
| `GET /api/ai/settings`                      | Session | Provider, model, masked key, provider call count          |
| `PUT /api/ai/settings`                      | Admin   | Save the provider, model, key and on/off state            |
| `DELETE /api/ai/settings/key`               | Admin   | Remove the key and turn AI off                            |
| `GET /api/settings`                         | Session | Collection interval, rules interval and window, retention |
| `GET /api/findings/{finding_id}/ai/bundle`  | Session | Exactly what would be sent to the provider                |
| `GET /api/findings/{finding_id}/ai`         | Session | The latest explanation and draft, or null                 |
| `POST /api/findings/{finding_id}/ai/{kind}` | Admin   | Ask for `explain` or `draft`                              |

An answer has a `status` of `ok` or `rejected`. Claim text, cited evidence ids and a `cited`
flag are returned for each claim. A rejected answer includes the reason and is never shown as
advice. Answers are cached by a stable hash of the evidence bundle.

## Pagination and limits

- The explorer returns the top 50 by default and reports `total_count` and the window total.
- `q` is matched literally; `%` and `_` are not wildcards.
- Source names are unique ignoring case.
- A connection test gives up within `QP_SOURCE_CONNECT_TIMEOUT_SECONDS` (default 5 seconds) plus
  a small margin.

## Interactive API docs

Open the **Swagger UI** link above. It loads the OpenAPI schema and lets you send requests with
the browser's session cookie, so sign in to the app first. The API itself still enforces
authentication and the read-only demo rule.
