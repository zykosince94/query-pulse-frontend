Start with the obvious checks: the stack is running, the source is enabled, the collector is
running, and the selected time range contains data.

```bash
docker compose ps
docker compose logs app
docker compose logs collector
curl http://127.0.0.1:8000/health
curl http://127.0.0.1:8000/ready
```

## Connection test errors

A failed connection test is a normal result, not an HTTP error. The code tells you what to fix.

| Code                  | Likely cause                                            | What to do                                                                                           |
| --------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `unreachable`         | Nothing is listening, the port is closed, or DNS failed | Check the host and port from the API/collector host, not just your laptop.                           |
| `timeout`             | No answer within `QP_SOURCE_CONNECT_TIMEOUT_SECONDS`    | Check the network path, firewall and database load.                                                  |
| `auth_failed`         | Wrong username or password                              | Re-enter the password. A saved password is only reused for the same engine, host, port and username. |
| `tls`                 | TLS required or refused, or a certificate problem       | Try `require` or `verify-full` as appropriate. `verify-full` uses the system's trusted CAs.          |
| `database_not_found`  | The database name is wrong or the role cannot see it    | Check the database name and the role's access.                                                       |
| `permission_denied`   | The role cannot read what the check needs               | Apply the fixes in the capability checklist.                                                         |
| `unsupported_version` | PostgreSQL < 16 or MongoDB < 7.0                        | Upgrade, or accept that plans are unavailable.                                                       |

A connection test never saves a source. A source is saved only after a successful test; an
update that changes only the name, description or enabled flag needs no test.

## PostgreSQL capability gaps

The source detail page shows each gap with the exact fix.

| Gap                                                       | Fix                                                                                                                                                                   |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pg_stat_statements` is not in `shared_preload_libraries` | Add it to `shared_preload_libraries`, restart PostgreSQL, then `CREATE EXTENSION pg_stat_statements;` in the database if needed.                                      |
| The extension is loaded but not created in the database   | `CREATE EXTENSION pg_stat_statements;` in that database.                                                                                                              |
| The user cannot see all statistics                        | `GRANT pg_monitor TO "<user>";`                                                                                                                                       |
| Generic plans are unavailable                             | PostgreSQL 16+ is required.                                                                                                                                           |
| A statement has no plan                                   | The user may lack `SELECT` on the table or schema; the plan viewer shows PostgreSQL's reason. The statement may be cut off, contain a semicolon, or not be plannable. |
| The source shows `Incomplete`                             | `pg_stat_statements` has been evicting entries. Raise `pg_stat_statements.max` and restart PostgreSQL.                                                                |

## MongoDB capability gaps

| Gap                               | Fix                                                                                                    |
| --------------------------------- | ------------------------------------------------------------------------------------------------------ |
| No server metrics                 | Grant `clusterMonitor` to the monitoring user.                                                         |
| No plans                          | Grant `read` on the database.                                                                          |
| Profiling is off                  | `db.setProfilingLevel(1, { slowms: 100 })` on the database. Query Pulse never runs this.               |
| `system.profile` overflowed       | Make the capped collection larger; the source shows a warning for an hour.                             |
| No operations for a shape         | The first cycle sets a cursor. Wait for the next cycle. Check the time range and the profiler level.   |
| No plan after a collector restart | The command needed for `explain` lived in memory. The shape gets a new plan once it is profiled again. |
| A write has no plan               | Writes are not explained; the plan row says why.                                                       |

## No workload data

| Check             | Detail                                                                                                    |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| Source enabled    | Disabled sources are not collected.                                                                       |
| Collector running | The Workload page and `/api/collector/status` say whether it is running.                                  |
| First cycle       | A new source stores a baseline first; observations start with the next cycle.                             |
| Time range        | The explorer only shows observations whose interval ended inside the window.                              |
| Last minute       | Minute charts exclude the unfinished current minute.                                                      |
| Retention         | Observations older than 14 days (default) are deleted.                                                    |
| Capability        | If `pg_stat_statements` or the profiler is unavailable, nothing is collected; the checklist explains why. |

## No findings

The rules are conservative by design.

- The problem must cross the rule's thresholds: calls, share of execution time, table size,
  selectivity, or examined-per-returned. See **Concepts**.
- The rules need the last 60 minutes of observations and a captured plan (for plan rules).
- `PG-UNUSED-INDEX` needs samples over at least an hour (two minutes in the demo) with zero
  scans.
- A dismissed finding stays dismissed. A resolved finding reopens only on newer evidence.
- The healthy controls are expected to produce nothing.

If a rule should have fired, check that the plan was captured, that the table sample is present,
and that the operation is inside the rules window.

## No plans

| Engine     | Check                                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PostgreSQL | Version 16+, `SELECT` on the schema, plannable statement text, and a capture has run. The admin can use **Capture plan now**.                          |
| MongoDB    | The collector needs a recent profiled command in memory. A shape gets a plan after it is profiled again following a restart. Writes are not explained. |

The plan viewer shows the reason and the fix when it can.

## AI assistant

| Symptom                              | What to do                                                                                                 |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| "AI is off"                          | An admin enables it in Settings. The demo still shows sample answers.                                      |
| The key is refused                   | Check the key and model id. For a gateway, check `QP_OPENAI_BASE_URL` and the model naming.                |
| Rate limit or quota                  | Wait, or use a different key/model. The message says what the provider reported.                           |
| "Not backed by evidence" on a claim  | The model did not cite an evidence id. The claim is kept but flagged.                                      |
| The answer is rejected               | It cited an evidence id that was not sent, or drafted a destructive statement. The panel shows the reason. |
| The same answer comes back instantly | It is cached by the evidence hash. That is intended.                                                       |
| A gateway wraps JSON in a code fence | It is read as plain JSON if it matches the schema. Prefer a model that supports structured outputs.        |

## Sign-in and access

| Status                  | Meaning                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 401                     | No session, session expired, or the session secret changed. Sign in again.                                         |
| 403 on a write          | The demo user is read-only, or the request's `Origin` is another site.                                             |
| 429                     | Too many failed sign-ins from this client. Wait for `Retry-After`.                                                 |
| 404 on **Try the demo** | The backend has `QP_DEMO_ENABLED=false`.                                                                           |
| Cookie not sent         | The app is not on the same origin as the API, or the cookie is `Secure` over plain HTTP. Use one origin and HTTPS. |

## Frontend and deployment

| Symptom                            | Check                                                                                                                                                       |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The frontend cannot reach the API  | Vite proxies `/api` to `QP_BACKEND_URL` (default `http://localhost:8000`). In production, the reverse proxy must send `/api` to the API on the same origin. |
| The Swagger link 404s              | Proxy `/docs` and `/openapi.json` to the backend. If the API is on another origin, build with `QP_API_DOCS_URL`.                                            |
| `/documentation` shows the backend | The proxy is matching `/docs` as a prefix and capturing `/documentation`. Use exact `/docs` and `/docs/*` handlers.                                         |
| The frontend build is stale        | Run `npm ci && npm run build` and redeploy `dist/`.                                                                                                         |
| Windows connection stalls          | Use `127.0.0.1`, not `localhost`, for Docker ports.                                                                                                         |

## Reading the logs

- `docker compose logs app` and `docker compose logs collector` show JSON lines.
- Every request has an `X-Request-ID`; the same id is on its log line.
- Health checks are not logged.
- Never paste logs containing connection strings or secrets into an issue. The app avoids
  logging them, but check before sharing.

## Reset

```bash
docker compose down -v
docker compose up -d --build --wait
```

This deletes the app database, the demo PostgreSQL data and the MongoDB data. Use it for local
demo recovery, not for a deployment whose data you need.
