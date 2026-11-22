This guide walks through the screens in the order you are likely to use them.

## Sign-in and roles

There is no sign-up. Two accounts can exist, created from the backend's environment:

| Role    | Signs in with                                  | Can read   | Can write                     |
| ------- | ---------------------------------------------- | ---------- | ----------------------------- |
| `admin` | Username and password                          | Everything | Everything                    |
| `demo`  | **Try the demo**, or its username and password | Everything | Nothing (the API returns 403) |

- A wrong username and a wrong password return the same message, "Invalid username or
  password", and take the same time.
- **Try the demo** appears only when the backend enables the demo user. It opens a read-only
  session without a password.
- Sessions last 12 hours by default. A signed-out request returns 401 and the app returns you
  to the sign-in screen.
- Signing out ends the server session and clears cached data in the browser.

## The app shell

The sidebar (a horizontal bar on narrow screens) links to:

- **Workload** — the home page: source health, explorer, operation detail.
- **Data sources** — add, inspect, re-check and delete monitored databases.
- **Findings** — rule-based findings, with the open count in the navigation.
- **Documentation** — this public guide. It works signed out.
- **Settings** — AI assistant, collection/retention values and appearance.

The header shows the signed-in user, a **Read-only demo** badge for the demo user, and **Sign
out**. The current page is highlighted and marked `aria-current="page"`.

## Workload home

### Source health strip

One card per source with:

- Name, engine badge and status (**Healthy**, **Degraded**, **Failing**). Hover the status for
  its meaning.
- The last hour's **calls** (or **profiled operations** for MongoDB) and **execution time**.
- A calls-per-minute sparkline.
- When it was last collected.
- An **Incomplete** badge when PostgreSQL has been evicting statements, or a MongoDB profiler
  warning when `system.profile` overflowed.
- For MongoDB, a note when profiling is off, and for a disabled source, that collection is off.

The page also says whether the collector is running. Data refreshes every 30 seconds. The
unfinished current minute is excluded from every chart.

### Workload explorer

One table of PostgreSQL statements and MongoDB query shapes, ranked by:

- **Total time** (default)
- **Mean time**
- **Calls**

Filters:

- **Time range**: last 15 minutes, hour (default), 6 hours, 24 hours or 7 days.
- **Source**.
- **Statement or shape contains**: literal, case-insensitive text, applied on Enter or
  **Filter**.

Every filter and the time range live in the URL, so a copied link reopens the same view.
**Lock range** turns a relative range into fixed dates for sharing. **Copy link** copies the
page URL.

Rows show rank, the operation (a PostgreSQL statement with `$1` placeholders, or a MongoDB
shape as compact JSON with every value as `?`), engine badge, source, total time, its share of
the source's total, calls, mean time and rows. The explorer shows the top 50.

Above the table, when at least three operations are listed, a **calls vs mean time** scatter
uses logarithmic axes. Dot size is total time; dashed lines mark the medians. The top-right
area is "frequent and slow": the best things to fix. Click a dot to open the operation. **Show
data** lists the same numbers in a table.

For MongoDB sources whose profiler is off, a notice explains the gap and shows the exact fix
instead of an empty list.

### Operation detail

The operation page shows:

- The full normalized statement, or the MongoDB query shape as indented JSON, with its source
  and first/last seen times.
- Metrics over the selected range:
  - PostgreSQL: total time and its share, calls, mean time, rows (and per call), cache hit
    ratio and blocks read.
  - MongoDB: profiled operations, mean time, documents returned (and per operation), and
    examined per returned, with index keys and documents examined.
- Two charts: execution time and calls, per minute up to six hours and per hour beyond, each
  with a **Show data** table.
- The operation's findings.
- A plan viewer for its engine.

![The operation page for the hot orders lookup](/documentation/screenshots/operation-p1.png)

_The operation page: the normalized statement, the window's metrics, per-minute history and the findings that cite it._

### PostgreSQL plan viewer

The generic plan is a node tree. Each node shows its type, table and alias, index, estimated
cost (`startup..total`), rows, width, and its share of the plan cost. Filters, index conditions,
join conditions and sort keys are shown. **Seq Scan** nodes are highlighted "Reads the whole
table". The raw EXPLAIN JSON is available under **Raw plan**.

![The PostgreSQL plan viewer highlighting a sequential scan on orders](/documentation/screenshots/operation-plan-p1.png)

_The Seq Scan is flagged "Reads the whole table"; the same card shows the finding's AI draft above the plan._

When there is no plan, the viewer says why:

- Not captured yet. The admin can **Capture plan now**.
- Planning failed, with PostgreSQL's reason (for example, a missing `SELECT` grant).
- The source cannot produce plans (for example, PostgreSQL older than 16), with the fix.

The admin can re-capture a plan. The demo user cannot.

### MongoDB plan viewer

The winning plan is shown as stages from the root down to the scan:

- Stage name, index name and key pattern, direction, filter, index bounds and sort pattern.
  Values appear as `?`.
- Flags for **Reads the whole collection** (`COLLSCAN`), **Sorts in memory** (`SORT`) and
  **Scans the whole index** (an `IXSCAN` whose bounds cover every key).
- Aggregation stages that run after the query engine, how many rejected plans MongoDB
  considered, when the plan was captured, and the stored redacted explain JSON.

There is no capture button. MongoDB plans come from the collector, from a command it holds in
memory; a missing plan explains that.

![The MongoDB plan viewer showing a COLLSCAN](/documentation/screenshots/mongodb-plan-m1.png)

_A filtered find on `shop.orders` with no index becomes a COLLSCAN, flagged "Reads the whole collection"._

## Findings

The Findings page has status tabs **Open**, **Dismissed** and **Resolved**, each with a count,
plus **Source** and **Rule** filters. The filters live in the URL.

![The Findings page with an open collection-scan finding](/documentation/screenshots/findings.png)

_Each card carries its rule, confidence, evidence kind, facts and suggested next step._

A finding card shows:

- The rule id, confidence (high, medium, low), and evidence kind: **Plan evidence** or
  **Statistics heuristic**. A heuristic is inferred from counters and should be checked before
  acting.
- A plain-language title and summary with the real numbers.
- The target (the operation, linking to its page, or the index name), engine and source.
- **Facts**: the values behind the finding, kept with it so it stays readable after retention.
- **Suggested next step**: SQL for PostgreSQL or a `mongosh` command for MongoDB, with
  **Copy**, and the note that Query Pulse never runs it.
- **Evidence** links: the observation window, the exact cited plan (with the cited node
  outlined), and table or index samples. A link whose data retention has deleted says
  "(no longer stored)".
- First and last seen.
- For the admin, **Mark resolved**, **Dismiss** or **Reopen**. The demo user sees no status
  buttons.

### Finding lifecycle

There is one finding row per source, rule and target.

| Situation                | What happens                                                |
| ------------------------ | ----------------------------------------------------------- |
| Detected, no finding yet | Created, open                                               |
| Detected, open           | Evidence, facts and last seen refreshed                     |
| Detected, dismissed      | Refreshed, **stays dismissed**                              |
| Detected, resolved       | Reopens only if evidence was collected after the resolution |
| Not detected, open       | Resolves automatically when not seen for an hour (default)  |

## AI assistant

AI is **off by default** and makes no provider request until an admin saves a provider, model
and key in Settings and turns it on.

On a finding, the AI assistant is collapsed until opened. It can:

- **Explain this finding** in plain language.
- **Draft a fix** to review, as SQL or a `mongosh` command.

![The AI assistant showing a sample explanation and a drafted fix](/documentation/screenshots/ai-assistant.png)

_Sample answers are labelled and cite the evidence they came from; the drafted SQL is text to copy, never run._

Every answer is advisory. The panel shows the provider and model, each claim with the evidence
ids it cites, and a flag on claims that cite nothing. **View what is sent** shows the exact
redacted evidence bundle. An answer that cites evidence not in the bundle, or drafts a
destructive statement, is rejected and shown as an error, never as advice.

The demo's sample answers are labelled **Sample answer** and are not live model output. Only the
admin can ask; everyone can read the answers that exist.

## Data sources

### List

A table of sources with name, engine badge, `host:port/database`, server version, status and
when it was last checked. On narrow screens only name, engine and status are shown. **Add
source** is disabled for the demo user.

### Add and edit

Fields: name, engine, TLS mode, host, port, database, username, password, description and an
**Enabled** checkbox.

- **Test connection** must succeed before **Save** is enabled. Changing host, port, database,
  username, password, TLS mode or engine afterwards disables Save and says "Test again before
  saving". Changing only the name or description does not.
- When editing, if the connection settings are unchanged, Save needs no test. A source whose
  database is down can still be renamed, described or disabled.
- The password field starts empty. Leaving it blank keeps the saved password. A new value
  replaces it. If the engine, host, port or username changes, the saved password cannot be
  reused: the field asks for it again. A saved password is only ever sent to the server it was
  saved for.
- A source with missing capabilities can still be saved; the result says how many features are
  unavailable and that they can be fixed later.

### Capability checklist

Each source detail page shows what works and what does not, with the reason and the exact fix:

| Engine     | Feature              | Typical fix                                                                      |
| ---------- | -------------------- | -------------------------------------------------------------------------------- |
| PostgreSQL | `pg_stat_statements` | Add it to `shared_preload_libraries`, restart, then `CREATE EXTENSION` if needed |
| PostgreSQL | `read_all_stats`     | `GRANT pg_monitor TO "<user>";`                                                  |
| PostgreSQL | `generic_plans`      | Upgrade to PostgreSQL 16+                                                        |
| MongoDB    | `server_status`      | Grant `clusterMonitor`                                                           |
| MongoDB    | `explain`            | Grant `read` on the database                                                     |
| MongoDB    | `profiler`           | `db.setProfilingLevel(1, { slowms: 100 })`; Query Pulse never runs it            |

The fix box has a **Copy** button. The checklist reflects the last successful check; a failing
source still shows its last known capabilities.

![A source detail page with collection charts and the capability checklist](/documentation/screenshots/source-capabilities.png)

_The checklist names exactly which feature is unavailable and what to change; the collection panel sits above it._

### Collection and server panels

The collection panel shows the last collection, eviction or profiler warnings, and two charts
over the last 60 minutes: calls (profiled operations for MongoDB) and execution time, each with
a **Show data** table.

The MongoDB server panel shows uptime, replica-set role, connections, WiredTiger cache, and
operations per second since the previous sample next to totals since the server started. Rates
need two samples from the same server run.

## Settings

### AI assistant

- On/Off badge.
- Provider (OpenAI, or an OpenAI-compatible gateway configured through
  `QP_OPENAI_BASE_URL`).
- Model id.
- API key. When saved it shows only its last four characters; leaving the field empty keeps it.
- **Turn the AI assistant on** and **Save**. Saving checks the key and model with the provider
  before storing anything.
- **Delete the key** turns AI off.
- The number of provider requests this server has made since it started.

### Collection and retention

The collection interval, how often rules run and how far back they look, and retention are
shown read-only. They come from the backend's environment; see **Configuration**.

### Appearance

Light or dark mode and three colour themes: **Pulse** (blue), **Lagoon** (teal) and **Dusk**
(violet). Until you choose a mode, the app follows the operating system. The choice is stored
in the browser and applied before first paint. It affects this browser only, including the
read-only demo user.

## Background refresh and errors

A small pill at the bottom right shows when data is refreshing, how fresh it is, and when a
refresh failed or the browser is offline. Click it to refresh now. A 401 returns you to
sign-in; an unreachable backend shows a "Can't reach the Query Pulse server" screen with
**Try again**.

## Accessibility

Every main screen is checked with axe in light and dark mode in the end-to-end suite. Focus is
visible, charts have a table view, and status is never conveyed by colour alone. Keyboard users
can reach the navigation, forms, findings and AI controls.

## This documentation page

The guide is public and does not need a session. Use the search box to filter sections. Each
section has its own URL (`/documentation?section=api`), and headings can be linked directly.
The **API reference** section links to the backend's Swagger UI.
