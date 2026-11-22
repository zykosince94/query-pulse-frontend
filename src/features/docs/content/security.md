Query Pulse is designed to look at databases without changing them, and to keep the credentials
it needs out of sight.

## Read-only monitoring

- PostgreSQL sessions set `default_transaction_read_only`, a five-second `statement_timeout` and
  `application_name=query-pulse`.
- Every monitoring query carries a `/* query-pulse */` comment, which is how the collector
  excludes its own statements from `pg_stat_statements`.
- MongoDB connections go directly to the given node and only read the profiling level, the
  profiler and `serverStatus`. Query Pulse never changes the profiling level.
- Query plans use `EXPLAIN (GENERIC_PLAN)` and `explain` at `queryPlanner` verbosity. Neither
  executes the monitored query.
- The only statement text that reaches `EXPLAIN` is collected text, and it goes through a
  guard: a semicolon (other than a trailing one), a non-plannable statement or cut-off text is
  refused.
- Nothing generated — SQL, an index change, a `mongosh` command or an AI draft — is ever
  executed.

## Credentials

- Source passwords are encrypted at rest with Fernet (AES-128-CBC + HMAC-SHA256).
- The ciphertext is decrypted only in `sources/service.py`, immediately before an adapter
  connects. It is never returned by the API and never logged.
- A source response says `has_password`; it never includes the password.
- A saved password is only sent to the engine, host, port and username it was saved for. Changing
  any of those requires the password to be entered again.
- The Fernet key can be rotated with a comma-separated list: the first key encrypts, all decrypt.
- The demo stack's secrets are public. With `QP_ENVIRONMENT=prod` the API refuses to start while
  the session secret, Fernet key, admin or demo password, or the database password is one of
  them.
- The marker-secret test saves a known password and checks every API response and log record for
  it. It must not appear.
- The AI provider key is Fernet-encrypted, shown only by its last four characters, only sent to
  the provider it was saved for, and never returned or logged.

## Sessions and cookies

| Property         | Behaviour                                                                         |
| ---------------- | --------------------------------------------------------------------------------- |
| Storage          | A signed cookie, `qp_session`, holding only the user id                           |
| Flags            | `HttpOnly`; `SameSite=Lax`; `Secure` when `QP_SESSION_HTTPS_ONLY=true`            |
| Lifetime         | 12 hours by default, checked by the server                                        |
| Sign-in          | A fresh session every time, so a session set before sign-in cannot be reused      |
| Each request     | The user is loaded from the database, so a deleted user is signed out immediately |
| Passwords        | argon2id; upgraded on sign-in if the hashing parameters change                    |
| Username probing | Wrong username and wrong password take the same time and return the same response |

## Access control

- Every endpoint except health and the sign-in endpoints returns **401** without a session.
- The demo user is read-only: every write endpoint returns **403**. Write endpoints depend on a
  writer guard, and the access test walks `openapi.json`, so a new endpoint is covered
  automatically.
- The frontend hides or disables write actions for the demo user. The backend enforces the same
  rule either way.
- The admin can read everything and write everything within the app. There is no finer role
  model.

## Cross-site requests and rate limits

- Besides `SameSite=Lax`, every state-changing request with an `Origin` header from another site
  is refused with **403** before any route runs. Requests without an `Origin` (scripts, curl) are
  not browser cross-site requests and pass.
- `QP_ALLOWED_ORIGINS` can add trusted origins.
- Sign-in is rate-limited: after 10 failures from one client within 5 minutes, it returns **429**
  with `Retry-After`. The password is not checked while locked out. The limiter is in memory, so
  it is per API process.

## TLS

| Mode          | What it does                                                                                                                                               |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `disable`     | No encryption. Use only inside a trusted network.                                                                                                          |
| `require`     | Encrypts but does not verify the certificate.                                                                                                              |
| `verify-full` | Checks the certificate chain and hostname. PostgreSQL uses the operating system's trusted CAs (`sslrootcert=system`), which is what managed providers use. |

The app itself should be served over HTTPS in production. Set `QP_ENVIRONMENT=prod` and
`QP_SESSION_HTTPS_ONLY=true`; the API refuses to start in `prod` without the secure-cookie
setting.

## AI safeguards

- **Off by default.** No provider request is made until an admin saves a provider, model and key
  and turns the assistant on.
- **Evidence bundle.** Built by code from the finding. SQL literals become `?`; the Mongo shapes
  and plans are already redacted. No credentials, hosts, ports, usernames, database names or
  connection strings. The finding's free-text summary is not included.
- **Checked citations.** The answer's JSON must match the schema. A cited evidence id that was
  not in the bundle rejects the answer.
- **No destructive drafts.** Drafts containing `DROP TABLE`, `DROP DATABASE`, `DROP SCHEMA`,
  `DROP ROLE`, `TRUNCATE`, `DELETE`, `UPDATE`, `INSERT`, `ALTER SYSTEM`, `ALTER ROLE`, `GRANT`,
  `REVOKE`, or MongoDB `drop`, `dropDatabase`, data-changing calls or setting changes are
  rejected. `DROP INDEX` is allowed because it is the unused-index fix.
- **No execution.** Drafts are text to copy; nothing is run.
- **Caching.** Successful answers are cached by a stable hash of the bundle; rejected answers are
  not stored.
- **The fake provider** is for tests only, is offered only when explicitly enabled, and is
  refused in production.

## MongoDB: no stored query values

MongoDB's profiler records operations with their real values. Query Pulse normalizes each entry
into a shape with every value replaced by `?`. The command needed for `explain` lives only in
collector memory, plans are redacted before storage, and errors keep only MongoDB's error code.
An integration test uses a marker value in profiled queries and checks that it appears nowhere
in the app database or logs.

## Logging

- One JSON object per line, with a request id on every line written while handling a request.
- The request id is also returned in `X-Request-ID`.
- Access lines contain the method, path (never the query string), status and duration.
- Logs never contain secrets, connection strings or query strings.
- PyMongo's debug loggers are held at WARNING whatever the configured log level, because they
  print whole commands and replies.

## Accepted risks

These are known and documented; decide whether they are acceptable for your deployment.

| Risk                                                                                                                                | Mitigation                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| The admin can probe network reachability through connection tests, and different error codes reveal whether a host and port answer. | Treat admin access as trusted. Restrict egress at the network layer. There is no in-app network allowlist in this release. |
| Sessions cannot be revoked individually.                                                                                            | Rotating `QP_SESSION_SECRET` signs everyone out. Sessions expire after 12 hours by default.                                |
| The local demo stack uses known credentials and exposes database ports on `127.0.0.1`.                                              | Use it for local evaluation only. Replace every credential and remove the demo services for a real deployment.             |
| The documentation page is public.                                                                                                   | It contains no secrets. If you need it private, restrict it at the reverse proxy.                                          |
| The Swagger UI and OpenAPI schema are served by the backend.                                                                        | Restrict them at the proxy if you do not want them reachable. The API endpoints still require a session.                   |
| The AI provider receives workload statistics (not literals, hosts or credentials).                                                  | Leave AI off if that is not acceptable. The evidence bundle can be viewed before asking.                                   |

## Hardening checklist

- [ ] Replace the demo session secret, Fernet key and admin password.
- [ ] Set `QP_ENVIRONMENT=prod` and `QP_SESSION_HTTPS_ONLY=true`.
- [ ] Disable the demo user unless you need it.
- [ ] Serve the app over HTTPS and keep the API and database ports off the public internet.
- [ ] Give monitored databases least-privilege roles.
- [ ] Back up the app database and the Fernet key, encrypted and access-controlled.
- [ ] Restrict who can reach the admin UI and which networks the host can reach.
- [ ] Keep the collector at one instance and the API at one instance.
- [ ] Review the AI decision before enabling it, and keep the key out of logs and source control.
- [ ] Keep dependencies and base images updated; run the test suites before upgrading.
