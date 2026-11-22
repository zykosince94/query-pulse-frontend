Query Pulse explains why a PostgreSQL or MongoDB workload is slow or expensive. It connects
with **read-only credentials**, collects workload statistics, ranks the most expensive
operations, shows their query plans, and turns the evidence into **rule-based findings**. An
optional AI assistant explains a finding and drafts a fix; it never decides, and nothing it
produces is executed.

It is built for backend engineers, DBAs and platform teams who need to answer three questions
quickly:

1. Which operation is costing the most time?
2. Why is it slow? What does the plan do?
3. What should I change, and what evidence supports that?

![The Workload page with source health, the ranked explorer and the calls-vs-mean chart](/documentation/screenshots/workload-home.png)

_The Workload page: source health, one ranking across PostgreSQL and MongoDB, and the calls-vs-mean chart._

## What it does

| Area                  | What you get                                                                                                                                                          |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PostgreSQL collection | Per-interval deltas from `pg_stat_statements`: calls, total and mean time, rows and shared buffer reads/hits. Table and index statistics too.                         |
| MongoDB collection    | Query **shapes** from the profiler (every value becomes `?`), with operations, time, documents returned and documents/index keys examined. `serverStatus` samples.    |
| Workload explorer     | PostgreSQL statements and MongoDB shapes in one ranking, by total time, mean time or calls over a time window. Filters and the window live in the URL.                |
| Plans                 | PostgreSQL generic plans (`EXPLAIN (GENERIC_PLAN)`) and MongoDB winning plans (`explain` at `queryPlanner` verbosity). Nothing is executed.                           |
| Findings              | Seven rules over collected evidence: four for PostgreSQL, three for MongoDB. Each finding has a confidence, its evidence, a suggested fix to review, and a lifecycle. |
| AI assistant          | Optional and off by default. Explains a finding or drafts a fix from a redacted evidence bundle, with every claim's citations checked.                                |
| Demo stack            | A local PostgreSQL and MongoDB with seeded data, planted problems and healthy controls, so the whole journey is visible in minutes.                                   |

### The rules

| Engine     | Rule                  | Detects                                                                                                    |
| ---------- | --------------------- | ---------------------------------------------------------------------------------------------------------- |
| PostgreSQL | `PG-SEQSCAN-HOT`      | A hot query whose plan scans a whole large table with a selective filter: a likely missing index.          |
| PostgreSQL | `PG-SORT-NO-INDEX`    | A `LIMIT` over a `Sort` over a full scan: an index in the sort order would return the first rows directly. |
| PostgreSQL | `PG-LEADING-WILDCARD` | A `LIKE`/`ILIKE` answered by a table scan; a leading `%` cannot use a b-tree index.                        |
| PostgreSQL | `PG-UNUSED-INDEX`     | A non-unique index of meaningful size with zero scans across the window.                                   |
| MongoDB    | `MDB-COLLSCAN`        | A filtered query whose winning plan is a collection scan, examining far more documents than it returns.    |
| MongoDB    | `MDB-BLOCKING-SORT`   | An in-memory `SORT` stage: no index provides the requested order.                                          |
| MongoDB    | `MDB-EXAMINED-RATIO`  | An indexed query that examines far more keys or documents than it returns, such as an unanchored `$regex`. |

The rules are deliberately disjoint, so one problem produces one finding. Each engine's rules
read only that engine's plans.

## Supported databases

| Engine     | Minimum      | What Query Pulse needs                                                                                                                                                                             |
| ---------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PostgreSQL | 16 or later  | `pg_stat_statements` in `shared_preload_libraries` and created in the database, the `pg_monitor` role, and `SELECT` on the schemas you want to plan. PostgreSQL 16+ is required for generic plans. |
| MongoDB    | 7.0 or later | `clusterMonitor` for server metrics, `read` on the databases you monitor, and profiling enabled by you for the databases whose operations you want. Query Pulse never enables profiling itself.    |

The SQL and driver code work with the versions listed above. Older database versions may work
for some features, but plans on PostgreSQL before 16 show as unavailable rather than failing
silently.

## What it does not do

- **It never changes a monitored database.** Monitoring sessions are read-only with a short
  `statement_timeout`. No generated SQL, index change or database command is ever applied.
  Drafts are text to copy and review.
- **It does not store MongoDB query values.** Shapes replace values with `?`; explain output is
  redacted before storage; the command needed for explain lives only in collector memory.
- **It is not a general APM or a replacement for `pg_stat_statements`.** It adds ranking, plans,
  findings and explanations on top of the statistics the database already records.
- **There is no multi-tenant workspace, SSO, billing or alerting.** One admin and an optional
  read-only demo user.
- **There is no distributed deployment.** One API process and one collector instance, by design.
- **It does not execute `EXPLAIN ANALYZE`.** Only generic plans and `queryPlanner` explains, so
  no monitored query is run to produce a plan.

## How it fits together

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

Two processes from one backend codebase share one PostgreSQL database: the API serves the UI,
and the collector polls monitored databases. The React frontend talks only to the API.

## Principles

- **Evidence first.** Every finding cites the observations, plan or relation sample behind it.
  Confidence and evidence kind (plan vs. statistics) are shown, not hidden.
- **Rules before AI.** Deterministic rules decide what the problem is. AI only explains and
  drafts, and its answer is rejected if it cites evidence that was not sent.
- **Honest capability reporting.** When a feature cannot work (missing extension, missing role,
  profiling off, old PostgreSQL), the UI says why and gives the exact fix.
- **Read-only by construction.** Nothing generated is executed; the admin decides what to run.
- **Few moving parts.** The local stack is one API, one collector and the databases it needs.

## Where to go next

- **Getting started** for the fastest path to a running demo.
- **Demo walkthrough** for the planted problems and what each finding means.
- **User guide** for every screen.
- **Self-hosting** for deployment, backups and production settings.
