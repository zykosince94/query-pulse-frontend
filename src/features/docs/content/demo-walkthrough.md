The demo database is an e-commerce schema with a workload that runs each planted problem next
to a healthy control. The controls matter: they prove the rules stay silent when the pattern is
not there.

The seed uses **20,000 customers**, **5,000 products** and **200,000 orders** in PostgreSQL,
and **50,000 orders** and **20,000 products** in MongoDB. The workload runs about **20 queries
per second** on PostgreSQL and **10 operations per second** on MongoDB. The local stack uses a
15-second collection interval, runs the rules every cycle and samples table and index statistics
every minute, so the tour is quick. Production defaults are slower; see **Configuration**.

## The planted problems

| ID  | Planted problem                                             | Healthy control                            | Expected finding      |
| --- | ----------------------------------------------------------- | ------------------------------------------ | --------------------- |
| P1  | Orders looked up by `customer_id`, which has no index       | Customer by primary key                    | `PG-SEQSCAN-HOT`      |
| P2  | Latest 20 orders sorted by `created_at`, which has no index | Order by primary key                       | `PG-SORT-NO-INDEX`    |
| P3  | Product search with `LIKE '%term%'`                         | Products by indexed category               | `PG-LEADING-WILDCARD` |
| P4  | `idx_orders_legacy_lookup`: a large index nothing uses      | Orders by primary-key range                | `PG-UNUSED-INDEX`     |
| M1  | Orders by `customerId`, which has no index                  | Order by `_id`; order by indexed `orderNo` | `MDB-COLLSCAN`        |
| M2  | Latest 20 orders sorted by `placedAt`, which has no index   | Latest 20 by `_id` (index order)           | `MDB-BLOCKING-SORT`   |
| M3  | Products by an unanchored `$regex` on the indexed `sku`     | Products by an anchored `^SKU-0…` prefix   | `MDB-EXAMINED-RATIO`  |

## 1. Start and add the sources

Follow **Getting started**. Add `Demo PostgreSQL` and `Demo MongoDB`, then give the collector a
couple of minutes.

## 2. The health strip

The Workload home page shows one card per source:

- Status: **Healthy**, **Degraded** or **Failing**.
- The last hour's calls (profiled operations for MongoDB) and execution time.
- A calls-per-minute sparkline.
- When the source was last collected.
- An **Incomplete** badge if PostgreSQL has been evicting statements from
  `pg_stat_statements`, or a profiler warning if MongoDB's `system.profile` overflowed.

If the collector is not running, the page says so. The current unfinished minute is left out of
every trend, so a chart never shows a false drop at its right edge.

## 3. The workload explorer

Open the Workload page and rank by **Total time** over the last hour.

- Row 1 should be the `customer_id` lookup (P1), taking a large share of the source's execution
  time.
- Row 2 should be the latest-orders sort (P2).
- Change the range to **Last 15 minutes**: P1 stays first.
- Rank by **Calls**: the primary-key lookups (the controls) move to the top. They are frequent
  but cheap.
- Type `orders` in **Statement or shape contains** and press Enter: only operations on
  `orders` remain.
- **Lock range**, then **Copy link** and open it in a private window. The same fixed dates,
  ranking and filter reopen. **Show data** on the calls-vs-mean chart lists the same numbers.

## 4. Open P1 and read its plan

Click the P1 row.

- The header shows the statement, its source, and when it was first and last seen.
- The metric tiles show total time with its share, calls, mean time, rows, and the cache hit
  ratio.
- Two charts show execution time and calls per minute. **Show data** lists every minute.
- The **Query plan** shows a **Seq Scan on `orders`**, highlighted "Reads the whole table", with
  an estimated cost, about ten rows, and a filter on `customer_id`.
- **Raw plan** opens the EXPLAIN JSON that was stored.

![The P1 plan: a Seq Scan on orders flagged "Reads the whole table"](/documentation/screenshots/operation-plan-p1.png)

_The plan card, with the AI draft that explains the same finding above it._

Open P2: its plan has a **Sort** on `created_at DESC` under a **Limit**. A healthy control's
plan uses an index instead.

As the read-only demo user, the plan is visible but there are no capture or write buttons.

## 5. Findings

After about three minutes (P4 needs two minutes of index samples), **Findings → Open**, filtered
to the PostgreSQL source, shows exactly four findings:

| Rule                  | Target                                 | Evidence                                                |
| --------------------- | -------------------------------------- | ------------------------------------------------------- |
| `PG-SEQSCAN-HOT`      | The `customer_id` lookup (P1)          | Plan                                                    |
| `PG-SORT-NO-INDEX`    | The latest-orders sort (P2)            | Plan                                                    |
| `PG-LEADING-WILDCARD` | The product search (P3)                | Plan; medium confidence when the pattern is a parameter |
| `PG-UNUSED-INDEX`     | `public.idx_orders_legacy_lookup` (P4) | Statistics heuristic                                    |

None of the controls produces a finding.

![A finding card: the MongoDB collection scan](/documentation/screenshots/findings.png)

_An example card: the rule, confidence, evidence kind, facts and suggested next step._

On each card:

- The facts are the real numbers behind the finding.
- The suggested next step is SQL to review, with **Copy**. Query Pulse never runs it.
- **Evidence** links point at the observation window, the exact cited plan node, and the table
  or index sample.
- **Mark resolved** and **Dismiss** change the status. A dismissed finding stays dismissed
  across later collection cycles. A resolved finding reopens only when new evidence shows the
  problem again. An open finding resolves itself when the problem has not been seen for an hour
  (the default; shorter in the demo).

Click the P1 **Plan #…** link: the operation page opens the exact plan the finding cites, with
the sequential scan outlined as "Cited by the finding". **Show the latest plan** returns to the
current plan.

## 6. MongoDB

A minute or two after adding `Demo MongoDB`:

- The health strip's MongoDB card counts **profiled operations** rather than calls.
- The explorer mixes both engines. Filter to the MongoDB source: the thousands of
  `customerId` lookups, each with a different value, appear as **one** shape:
  `{"find":"orders","filter":{"customerId":"?"}}`.
- Open M1. It is titled **Query shape**, shows `find on shop.orders`, and reports operations,
  documents returned, and **examined per returned** (a full collection scan of about 50,000
  documents for a handful of rows). The plan viewer shows a **COLLSCAN** flagged "Reads the
  whole collection". There is no capture button: MongoDB plans
  come only from the collector, from a command it holds in memory.

![The M1 plan: a COLLSCAN on shop.orders](/documentation/screenshots/mongodb-plan-m1.png)

_The COLLSCAN filter shows the field name with `?` in place of the value._

- The source detail page shows a **Server** panel from `serverStatus`: uptime, replica-set role,
  connections, WiredTiger cache and operations per second. Rates need two samples, so they show
  as "–" right after the first sample or a restart.

Findings filtered to MongoDB show exactly three: `MDB-COLLSCAN` (M1), `MDB-BLOCKING-SORT` (M2)
and `MDB-EXAMINED-RATIO` (M3). M1 and M2 are plan evidence; M3 is a statistics heuristic and is
marked high confidence when the regex is unanchored and the index bounds cover the whole index.
The M1 and M2 cards suggest a `mongosh` `createIndex` command; the M3 card suggests anchoring the
regex or using a text/search index.

### The profiling-off gap

Add a MongoDB source for the `inventory` database (host `mongo`, port `27017`, no credentials)
and test the connection. The capability checklist shows the profiler as unavailable, with the
exact command that would enable it. Filter the explorer to that source: a notice explains that
its operations are not collected, why, and the fix, instead of showing an empty list.

The demo seed turns profiling on for `shop` only. Query Pulse never turns it on for you.

## 7. Sample AI answers

A fresh demo stack has AI **off**, so it makes no provider requests. The demo still stores answers
written in advance for all seven planted problems. Open the AI assistant on P1:

- An explanation and a draft fix, each labelled **Sample answer** ("Written in advance for the
  demo, not generated live").
- Every claim lists the evidence ids it cites; a claim without evidence is flagged.
- The draft is SQL or a `mongosh` command to copy. It is never executed.
- **View what is sent** shows the exact redacted evidence bundle: the rule, facts, plan nodes,
  and table or index samples. It contains no host, username, password or query literal.

![The AI assistant showing a sample explanation and draft](/documentation/screenshots/ai-assistant.png)

_Every claim cites an evidence id; the draft is text to copy, never run._

To get live answers, an admin configures a provider in **Settings** and turns the assistant on.
The demo's sample answers are never overwritten by a real provider.

## 8. Read-only demo

Sign out and choose **Try the demo**. The badge in the header says **Read-only demo**. Everything
is visible; add, edit, delete, capture, dismiss and AI-request buttons are disabled or hidden.
The backend returns **403** on every write for the demo user, so the rule is enforced in both
places.

## 9. Reset

To return to a clean demo:

```bash
docker compose down -v
docker compose up -d --build --wait
```

This deletes the app database, the demo PostgreSQL data and the MongoDB data.
