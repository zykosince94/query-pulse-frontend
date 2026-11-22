Query Pulse is not a sampler. It reads the statistics the database already records, turns them
into per-interval activity, and then reasons over that activity and the plans behind it.

## PostgreSQL: from counters to intervals

`pg_stat_statements` keeps **cumulative** counters per normalized statement. `calls` only goes
up. To know what happened in the last minute, Query Pulse takes a snapshot now, compares it with
the previous one, and subtracts:

```
delta = current − previous
mean time for the interval = Δtotal_exec_time ÷ Δcalls
```

That sounds simple; the hard part is knowing when subtraction would lie.

| Situation                                                                        | What Query Pulse does                                                                                                                                                          |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| First snapshot for a source                                                      | Stores a **baseline** and records nothing yet. There is no interval to measure.                                                                                                |
| Normal interval                                                                  | Stores one observation per statement that ran: Δcalls, Δtotal time, Δrows, Δshared buffer hits and reads.                                                                      |
| `pg_stat_statements_reset()`                                                     | Detects `stats_reset` changing, or any counter decreasing, and discards the interval. The current snapshot becomes the new baseline. No negative or inflated number is stored. |
| A statement new since the last snapshot                                          | All of its counters belong to this interval, so its delta is its current value.                                                                                                |
| Evictions (`dealloc` rose)                                                       | Some activity was lost. The source shows a warning for an hour and becomes **degraded**, with the fix: raise `pg_stat_statements.max`.                                         |
| Collector restart                                                                | The last snapshot is persisted in the app database, so the next interval is correct.                                                                                           |
| A source's engine, host, port, username or database changes, or it is re-enabled | The baseline is cleared, so the next cycle starts fresh instead of counting a lifetime as one interval.                                                                        |

Statement identity is PostgreSQL's own `(dbid, userid, queryid, toplevel)`. The same normalized
query is tracked separately per database, per role, and for top-level versus nested execution.
`queryid` is the fingerprint; Query Pulse does not build a custom SQL normalizer.

### Relation statistics

Every five minutes by default, the collector samples `pg_stat_user_tables` and
`pg_stat_user_indexes`: sequential and index scans, live and dead rows, sizes, and whether an
index is unique or a primary key. These samples feed `PG-UNUSED-INDEX` and give the plan rules
the table sizes they need.

## MongoDB: from profiler entries to shapes

MongoDB's profiler records each operation with its real values. Query Pulse never stores those
values. It normalizes each entry into a **query shape**:

```
{"find": "orders", "filter": {"customerId": 42}, "limit": 20, "lsid": …, "$db": "shop"}
→ {"find": "orders", "filter": {"customerId": "?"}, "limit": "?"}
```

The rule: every value becomes `?`; every field name and operator stays. Two operations that
differ only in values share a shape. A different field or operator gives a different shape. The
shape's SHA-256 is the fingerprint.

The normalizer uses three contexts:

| Context                                                       | What stays                                                                                |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Filter (`find.filter`, `$match`, `count.query`, …)            | Field names and operators; every scalar is a value, including strings that start with `$` |
| Expression (`$project`, `$group`, `$expr`, …)                 | `"$field"` paths are structure and stay; other scalars become `?`                         |
| Literal (sort, hint, key pattern, index and collection names) | Directions, names and patterns stay                                                       |

Lists of values (`$in: [1, 2, 3]`) become one `?`, so list length does not split a shape. Sort
patterns, hints and index or collection names are kept as structure. `limit` and `skip` become
`?`. Session metadata (`lsid`, `$clusterTime`, `$db`, `$readPreference`, …) is dropped. Each
aggregation stage is normalized in its own context.

The collector reads `system.profile` after a stored cursor (a server timestamp), up to one
second before the server's current time, oldest first. It excludes its own operations by
`appName`. It sums one observation per shape per cycle: profiled operations, milliseconds,
documents returned, and documents and index keys examined. `getMore`, administrative commands
and `system.*` collections are skipped.

**No values are stored or logged.** The newest command of each read shape is held only in the
collector's memory, long enough to run `explain`. Plans are redacted before storage. Errors keep
only MongoDB's error code. After a collector restart the in-memory commands start empty, so a
shape gets a new plan only once the profiler records it again.

## Plans: estimates, never execution

### PostgreSQL

Query Pulse runs `EXPLAIN (GENERIC_PLAN, FORMAT JSON)` on the normalized statement text. This
works with the `$1` placeholders `pg_stat_statements` stores, needs no parameter values, and
does not execute the statement. It requires PostgreSQL 16 or later.

The plan text comes from `pg_stat_statements`, which any user of that database can influence. A
semicolon (other than a trailing one) is refused, as are non-plannable statements and text cut
off at 10,000+ characters. The statement is run with `prepare=False`, because psycopg
auto-prepares after five executions and a prepared EXPLAIN breaks `$1`. The session is
read-only.

The collector plans each source's 20 busiest operations every five minutes by total time, and
new hot operations within a cycle. Plans are stored as **immutable evidence**: a new row only
when the plan changes; an identical plan just moves its "last checked" time. A statement that
cannot be planned gets a row with the reason.

### MongoDB

The collector runs `explain` at `queryPlanner` verbosity, so nothing executes. It rebuilds the
command from the query fields only (no session metadata) and gives it a five-second
`maxTimeMS`. Only reads are explained (`find`, `aggregate`, `count`, `distinct`; not pipelines
ending in `$out` or `$merge`). A write gets a plan row saying why.

The output is redacted before storage: filters are normalized, index bounds are kept only when
they are full ranges, limit amounts are dropped, and SBE plan text is dropped.

## Findings: rules over evidence

A rule is data plus one pure function over a `RuleContext`. The context is built from what the
collector stored:

- Operation facts over the rules window (default: the last 60 minutes).
- The latest captured plan of each operation.
- The latest table sample of each table.
- Every index sample in the unused-index window (default: 24 hours).

The function returns zero or more `Detection`s. It does not touch the database, so every rule is
unit-tested with fixture evidence, including a healthy control that must stay silent.

Two kinds of evidence are labelled differently:

| Evidence kind            | Meaning                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| **Plan evidence**        | Read from a captured plan: strong evidence of what the database will do.                                                       |
| **Statistics heuristic** | Inferred from counters, such as an index with zero scans. Check before acting; replicas and statistics resets are not visible. |

Confidence is **high**, **medium** or **low** depending on the rule and what is visible. For
example, `PG-LEADING-WILDCARD` is high confidence when the plan shows a literal starting with
`%`, and medium when the pattern is a parameter whose value is not recorded. The finding says
so either way.

Rules are **disjoint**, so one problem produces one finding:

- `PG-SEQSCAN-HOT` owns a filtered sequential scan that is not a `LIKE` scan.
- `PG-SORT-NO-INDEX` owns a full scan under a sort under a limit.
- `PG-LEADING-WILDCARD` owns a scan answering a `LIKE`/`ILIKE`.
- `PG-UNUSED-INDEX` owns the index sample, not an operation.
- `MDB-COLLSCAN` owns a filtered collection scan.
- `MDB-BLOCKING-SORT` owns an in-memory sort whose input is not such a scan.
- `MDB-EXAMINED-RATIO` owns what is left: an index scan that reads far more than it returns.

### Thresholds

The exact thresholds are in the rule catalogue and in the backend code. Representative values:

| Rule                  | Main conditions                                                                                                             |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `PG-SEQSCAN-HOT`      | At least 10% of the source's time, at least 10 calls, table of at least 10,000 rows, keeps at most 5% of it                 |
| `PG-SORT-NO-INDEX`    | At least 10 calls; a Limit above a Sort above a full scan of a table of at least 10,000 rows                                |
| `PG-LEADING-WILDCARD` | At least 10 calls; a LIKE/ILIKE scan of a table of at least 1,000 rows; anchored literals do not fire                       |
| `PG-UNUSED-INDEX`     | A non-unique index of at least 1 MB with zero scans in every sample over at least an hour (24-hour window)                  |
| `MDB-COLLSCAN`        | At least 10 operations; at least 100 documents examined per returned and at least 1,000 per operation                       |
| `MDB-BLOCKING-SORT`   | At least 10 operations; an in-memory SORT whose input is not a filtered collection scan                                     |
| `MDB-EXAMINED-RATIO`  | At least 10 operations; at least 50 examined per returned and at least 1,000 per operation; no COLLSCAN or SORT in the plan |

The rules run after a successful collection cycle, about once a minute by default (every cycle
in the demo), over the last 60 minutes. They run in their own session after the cycle commits,
so a rule failure never affects collection.

## Windows and histories

An observation belongs to a window when its interval **ended** inside it: the window is
`(start, end]` on `interval_end`. Mean time over a window is `Σtotal ÷ Σcalls`, never an average
of per-minute averages.

Histories are bucketed in SQL with `date_trunc(..., 'UTC')`: per minute for windows up to six
hours, per hour beyond that. Every bucket has a point, zeros included. Minute histories stop at
the last complete minute, so charts do not show a false drop at the right edge. Hour histories
include the current hour.

Retention deletes observations, relation samples, server samples and stale plans older than 14
days by default. A finding keeps its facts after its evidence ages out; an evidence link then
reports itself unavailable.

## AI: explain and draft, never decide

The AI assistant is a second step after the rules, not a detector.

- **Evidence bundle.** Built by code from the finding: the rule, the finding's facts, the
  operation's metrics over the finding's window, the cited plan node by node or stage by stage,
  and the table or index samples it cites. Every item has an id such as `fact:table_rows` or
  `plan:0.1`.
- **Redaction.** SQL literals become `?`; MongoDB shapes and plans are already redacted.
  Bundles contain no credentials, hosts, ports, usernames, database names or connection
  strings. The source is described by engine and version only. The finding's free-text summary
  is not sent.
- **Checked citations.** The model must return JSON and cite evidence ids. The server rejects
  any answer that cites an id not in the bundle. Claims without a citation are kept but flagged
  as uncited.
- **No actions.** Drafts are text to copy. Destructive statements are rejected: `DROP TABLE`,
  `DROP DATABASE`, `DROP SCHEMA`, `DROP ROLE`, `TRUNCATE`, `DELETE`, `UPDATE`, `INSERT`, `ALTER
  SYSTEM`, `ALTER ROLE`, `GRANT`, `REVOKE`, and MongoDB `drop`, `dropDatabase`, data-changing
  calls or setting changes. `DROP INDEX` is allowed, because it is the unused-index fix.
- **Caching.** A successful answer is cached by a stable hash of the bundle (numbers rounded to
  two significant figures, sample timestamps left out), so per-minute drift does not make an
  answer stale. Rejected answers are not stored.
- **Off by default.** No provider request is made until an admin saves a key and turns the
  assistant on. The key is encrypted, shown only by its last four characters, and never logged.

The demo ships sample answers for the seven planted problems. They pass the same checks and are
labelled as written in advance. A real provider's answer is never overwritten by a sample.
