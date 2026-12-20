## Does Query Pulse change my database?

No. Monitoring sessions are read-only (`default_transaction_read_only` for PostgreSQL), with a
five-second `statement_timeout`. Query Pulse never applies generated SQL, creates an index,
changes a setting or turns on MongoDB profiling. Drafts are text for you to review and run.

## Does it store MongoDB query values?

No. Profiler entries become shapes with every value replaced by `?`. The command needed for
`explain` lives only in collector memory. Explain output is redacted before storage, and errors
keep only MongoDB's error code.

## What overhead should I expect?

- **PostgreSQL:** `pg_stat_statements` has a small, well-understood overhead when enabled. Query
  Pulse reads it; the main extra work is `EXPLAIN (GENERIC_PLAN)` for each source's 20 busiest
  operations every five minutes, plus table and index statistics. Plans are estimates and do
  not execute queries.
- **MongoDB:** the profiler has overhead, and **you** choose it. The demo uses level 1 with
  `slowms: 0` so every operation is visible; a real deployment should use `slowms: 100` or
  higher. Query Pulse only reads `system.profile`; it never changes the level.
- The API and collector are lightweight. The app database grows with observations, plans and
  findings; retention (14 days by default) bounds it.

## Which versions are supported?

PostgreSQL **16 or later** (generic plans need 16) and MongoDB **7.0 or later**. The code is
tested against the oldest supported versions and newer releases in CI.

## Can I monitor RDS, Cloud SQL, Azure Database or Atlas?

Yes, if the required roles and settings are available and the API/collector host can reach the
database:

- PostgreSQL: `pg_stat_statements` loaded and created, `pg_monitor`, and `SELECT` on the schemas
  you want to plan. `verify-full` TLS uses the operating system's trusted CAs
  (`sslrootcert=system`), which is what managed providers use.
- MongoDB: `clusterMonitor` and `read` on the database, plus profiling enabled by you.

Some managed services restrict `shared_preload_libraries` or certain roles. The capability
checklist reports exactly what is missing and the fix.

## Do I need a superuser?

No. PostgreSQL needs the `pg_monitor` role and `SELECT` on the schemas you plan;
`pg_stat_statements` must exist in the database. MongoDB needs `clusterMonitor` and `read` on
the monitored database. Creating the extension or enabling profiling is a one-time setup step
for a database owner, not something Query Pulse does.

## Why is there no PostgreSQL plan?

Common reasons:

- The server is older than 16, so generic plans are unavailable.
- The monitoring user lacks `SELECT` on the table or schema.
- The statement text is cut off at 10,000+ characters, contains a semicolon, or is not a
  plannable statement (for example, a utility command).
- No capture has run yet. The admin can use **Capture plan now**.

The plan viewer shows the reason and, when relevant, the fix.

## Why are there no MongoDB operations?

Check, in order:

1. Profiling is on for that database (`db.getProfilingLevel()`), and the monitoring user can
   read it.
2. The source is enabled and the collector is running.
3. The selected time range contains collected data. The first cycle sets a cursor and records
   nothing; activity starts with the next cycle.
4. `system.profile` has not overflowed. The source shows a warning if it did; make it larger.

## Why is there no MongoDB plan?

MongoDB plans come only from the collector, from a recent profiled command held in memory. A
shape gets a plan after it is profiled again following a collector restart. Writes are not
explained; they get a plan row saying why. A user without `read` on the database cannot explain.

## Why are there no findings?

The rules are deliberately conservative:

- The problem must cross the rule's thresholds (calls, share of time, table size, selectivity,
  or examined-per-returned).
- Plans must have been captured, and the rules need the last 60 minutes of observations by
  default.
- `PG-UNUSED-INDEX` needs index samples over at least an hour (two minutes in the demo).
- A resolved finding reopens only on evidence collected after the resolution.

A healthy control is expected to produce nothing.

## What does "Not backed by evidence" mean on an AI claim?

The model answered with a claim but did not cite an evidence id. The claim is kept and flagged
so you can judge it; the answer is not rejected for that alone. An answer **is** rejected when it
cites an id that was not in the bundle, or drafts a destructive statement.

## Can I run Query Pulse without Docker?

Yes. You need Python 3.12 with uv, a PostgreSQL database for the app, Node 24 for the frontend,
and network access to the databases you monitor. Run migrations, bootstrap the accounts, start
the API and start the collector. See **Getting started** and **Configuration**.

## Is there a public hosted demo?

Yes: a read-only [online demo](https://zykosince94.github.io/demos/query-pulse/) with sample data.
There is no public instance to connect your own databases to. The local demo stack runs the whole
product on your machine; **Self-hosting** covers a deployment for your own team.

## Is it a replacement for `pg_stat_statements`, pgBadger or MongoDB Compass?

No. It builds on the statistics those tools expose. Query Pulse adds a combined ranking across
PostgreSQL and MongoDB, generic plans, rule-based findings with evidence, and an optional
explanation layer. It is not a log analyzer, a general APM, or a database GUI.

## Does it support MySQL, SQL Server or another engine?

Not in this release. PostgreSQL and MongoDB are the supported engines.

## Can several people use it?

One admin and an optional read-only demo user. There are no workspaces, roles, SSO or billing.
The demo user can read everything and write nothing.

## How do I reset the demo?

```bash
docker compose down -v
docker compose up -d --build --wait
```

This deletes the app database, the demo PostgreSQL data and the MongoDB data.

## Where is the source code?

- Backend: <https://github.com/zykosince94/query-pulse-backend>
- Frontend: <https://github.com/zykosince94/query-pulse-frontend>

Bug reports and feature requests belong in the repository's issue tracker.
