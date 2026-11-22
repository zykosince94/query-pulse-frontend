Query Pulse has two processes from one backend codebase, one PostgreSQL database for its own
data, and read-only connections to the databases it monitors.

```
React app ──/api──▶ FastAPI API ──────────────────────▶ PostgreSQL
                       │    │                          (sources, observations, plans, findings)
                       │    └─ optional, admin-enabled ─▶ AI provider
                       │                                  (redacted evidence only)
                       │ test connection, capabilities
                       ▼
                   adapters ◀──────────── collector (asyncio, one task per source)
                       │                    PostgreSQL: pg_stat_statements → deltas
                       ▼                    MongoDB: profiler → query shapes
        monitored PostgreSQL / MongoDB       plans, rules → findings
        (read-only credentials)
```

## The API

FastAPI serves the UI and the JSON API. It owns:

- Session authentication, the admin/demo roles, the Origin check, the login rate limit and
  request IDs.
- Data-source CRUD and connection tests, with capability checks and encrypted credentials.
- Workload read endpoints: source health, trends, the explorer, operation detail, plans and
  collector status.
- Findings endpoints and status changes.
- AI settings, evidence bundles, answers and citation checks.

The API never writes to a monitored database. It opens a monitored connection only to test it,
re-check capabilities, or capture a plan on demand.

Every write endpoint depends on a writer guard. The frontend hides write actions from the demo
user, and the API returns 403 for them regardless.

## The collector

`python -m query_pulse.collector` runs **one instance**, with one asyncio task per enabled
source. It:

- Starts each source at a random offset so they do not all poll at once.
- Picks up added, removed and disabled sources every 30 seconds.
- Gives each cycle a time limit and backs off exponentially (with jitter) after failures.
  Recovery is automatic.
- Re-checks capabilities every 15 minutes, so enabling an extension later turns its feature on.
- Deletes data older than the retention setting once a day.
- Writes a heartbeat, which the container healthcheck and the UI use.

For PostgreSQL it snapshots `pg_stat_statements`, computes deltas against a persisted baseline,
stores observations, samples relation statistics, captures generic plans for the busiest
operations and runs the rules.

For MongoDB it reads `system.profile` after a persisted cursor, normalizes entries into shapes,
stores one observation per shape per cycle, samples `serverStatus`, explains busy read shapes
from in-memory commands, and runs the rules.

Collecting and planning are separated by timeouts: planning gets at most a third of a cycle,
and a planning failure never fails collection. The collector never cancels an app-database
flush halfway.

## Adapters

A thin shared contract covers connection parameters, a probe result and capabilities. Everything
else is engine-specific:

- PostgreSQL: `pg_stat_statements`, relation statistics, generic plans.
- MongoDB: `serverStatus`, the profiler, shape normalization, `queryPlanner` explains.

There is no generic adapter that hides engine differences, and MongoDB operations are never
presented as SQL. Driver errors become codes (`auth_failed`, `timeout`, `unreachable`, `tls`,
`database_not_found`, `permission_denied`, `unsupported_version`, `unknown`) with a message
saying what to fix.

Monitoring sessions are read-only. PostgreSQL sets `default_transaction_read_only`, a
five-second `statement_timeout` and `application_name=query-pulse`; every monitoring query
carries a `/* query-pulse */` comment, which is how the collector excludes its own statements.
MongoDB connects directly to the given node and excludes its own operations by `appName`.

## The app database

One PostgreSQL database stores users, sources, credentials (encrypted), capabilities, collector
state, observations, relation samples, plans, findings and AI settings. Plain tables,
time-indexed; no separate telemetry store.

| Entity             | Holds                                                                                                                                                                      |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User               | Admin or read-only demo; argon2id hash; sessions                                                                                                                           |
| DataSource         | Engine, name (unique ignoring case), host, port, database, username, encrypted credential, TLS mode, enabled, version, status, last checked, last error                    |
| SourceCapability   | Source, feature, label, available, reason, fix, checked at                                                                                                                 |
| CollectorState     | Source, last raw snapshot, stats reset, dealloc, last attempt/success, last error, consecutive failures, evictions                                                         |
| CollectorHeartbeat | Started, last beat, host, last retention run                                                                                                                               |
| Fingerprint        | Source, PostgreSQL `(dbid, userid, queryid, toplevel)` or MongoDB shape hash, representative text or shape, first and last seen                                            |
| Observation        | Fingerprint, source, interval start/end, Δcalls, Δtotal time, mean, Δrows or documents, Δblocks; indexed on `(fingerprint, interval_start)` and `(source, interval_start)` |
| RelationStat       | Source, table or index (or collection), time, scans, live/dead rows, size                                                                                                  |
| Plan               | Fingerprint, engine, raw plan JSON, captured at                                                                                                                            |
| Finding            | Rule id, fingerprint or relation, evidence, confidence, suggested action, status                                                                                           |
| AISettings         | Provider, model, encrypted key, masked display, enabled                                                                                                                    |

PostgreSQL and MongoDB share the `fingerprints` table; an engine column separates them and
PostgreSQL identity columns are null for MongoDB shapes.

## Read path

The explorer aggregates observations in SQL. A window is either relative (`minutes`) or
absolute (`start`, optional `end`). An observation belongs to a window when its interval ended
inside it: `(start, end]` on `interval_end`.

- Mean time is `Σtotal ÷ Σcalls` over the window, never an average of averages.
- Ties are ordered by operation id, so ranking is stable.
- `q` is matched literally and case-insensitively in SQL, so `%` and `_` are not wildcards.
- Histories use `date_trunc(..., 'UTC')` per minute up to six hours and per hour beyond.
- The unfinished current minute is excluded from minute histories.

The API returns typed Pydantic schemas; the frontend types are generated from `openapi.json`.

## Plans as evidence

Plans are append-only. A new row is written only when the plan changes; an identical plan just
moves its "last checked" time. A finding cites the exact plan id and node path, so later plans
do not change the evidence behind an existing finding.

PostgreSQL plans are generic plans on normalized `$1` text. The planner never executes the
statement. MongoDB plans are `queryPlanner` explains of a recent profiled command, redacted
before storage.

## Rules and findings

After a successful collection cycle, the rules run for that source in their own session, over
the rules window. The rule engine:

1. Builds a context from observations, the latest captured plans, table samples and index
   samples.
2. Runs the pure rule functions.
3. Reconciles detections with stored findings: one row per source, rule and target; dismissed
   stays dismissed; resolved reopens only on newer evidence; open auto-resolves after a quiet
   period.

A rule failure never affects collection.

## AI

The AI layer is optional and off by default. The evidence bundle is built by code, redacted, and
shown to the user. The provider is a two-method interface (complete, check). OpenAI and
OpenAI-compatible gateways use Chat Completions with a strict JSON schema; a fake provider is
available only when explicitly enabled and is refused in production.

The server validates the answer's schema and citations, rejects unknown evidence ids and
destructive drafts, and caches successful answers by a stable hash of the bundle. Nothing in an
answer is executed.

## The frontend

The React app is a single-page app. TanStack Router owns the route tree and URL state; TanStack
Query owns server state. Every request goes through one typed `openapi-fetch` client generated
from `openapi.json`.

The search params on the explorer, operation, findings and documentation pages are validated
totally: every key is returned, invalid values fall back to defaults, and nothing throws.

Charts use ECharts, loaded on demand, with one measure per chart and a "Show data" table for
accessibility and tests. The documentation page is public and static; it does not call the API.

## Key decisions

These choices shape the system:

| Decision                                                        | Why                                                                                   |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| One PostgreSQL for app data and telemetry                       | Nothing else to operate; right-sized for a single-tenant tool                         |
| Store per-interval deltas, not cumulative totals                | Resets and evictions are detected instead of producing negative or inflated numbers   |
| PostgreSQL's `queryid` is the fingerprint                       | A stable identity for a normalised statement, with no text parsing of our own         |
| Generic plans only; never `EXPLAIN ANALYZE` by default          | Planning needs no parameter values and never executes the monitored statement         |
| Signed cookie sessions, same origin, no tokens                  | No credentials in browser storage; no CORS setup                                      |
| One collector instance                                          | One writer per source means no duplicate deltas and nothing to coordinate             |
| Fernet for stored credentials                                   | Authenticated encryption, with key rotation by listing several keys                   |
| Rules detect problems; AI only explains                         | The product works fully with AI off, and every finding is reproducible                |
| One finding per rule and target; dismissals stick               | The list never fills with duplicates, and a dismissal is not undone by the next cycle |
| MongoDB: store shapes and redacted plans, never values          | A monitoring tool should not become another copy of a customer's data                 |
| AI: one provider interface, evidence bundles, checked citations | Answers are limited to evidence the bundle contains, and every citation is verified   |

Each decision is written up, with its context and what it costs, in the backend repository's
[decisions folder](https://github.com/zykosince94/query-pulse-backend/tree/main/docs/decisions).

## Further reading

- [Backend README](https://github.com/zykosince94/query-pulse-backend#readme)
- [Demo checklist](https://github.com/zykosince94/query-pulse-backend/blob/main/DEMO_CHECKLIST.md)
- [Frontend README](https://github.com/zykosince94/query-pulse-frontend#readme)
