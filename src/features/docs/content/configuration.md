The backend reads `QP_`-prefixed environment variables (and a local `.env` file) at startup and
validates them. A missing or invalid required value stops the process with a clear message
instead of failing later during a request. `.env` is local and ignored; never commit secrets.

The values below describe version {{VERSION}}. The backend's `settings.py` and `.env.example`
are authoritative for your build.

## Required values

| Variable            | Why it is required                                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `QP_SESSION_SECRET` | Signs the session cookie. At least 32 characters. Rotating it signs everyone out.                                                                |
| `QP_FERNET_KEY`     | Encrypts stored source passwords. One Fernet key, or several comma-separated keys for rotation. **Losing it makes stored passwords unreadable.** |
| `QP_ADMIN_PASSWORD` | The admin account. At least 8 characters.                                                                                                        |
| `QP_DEMO_PASSWORD`  | Required when `QP_DEMO_ENABLED=true`.                                                                                                            |

Generate them:

```bash
# Session secret
python -c "import secrets; print(secrets.token_urlsafe(48))"

# Fernet key
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Several comma-separated Fernet keys rotate credentials: the first encrypts, all decrypt.

## Core

| Variable                            | Default                                                                | Purpose                                                                   |
| ----------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `QP_ENVIRONMENT`                    | `dev`                                                                  | `dev`, `test` or `prod`. `prod` adds safety checks.                       |
| `QP_DATABASE_URL`                   | `postgresql+psycopg://querypulse:querypulse@localhost:5432/querypulse` | The app's own PostgreSQL database                                         |
| `QP_SESSION_SECRET`                 | — (required)                                                           | Signs session cookies                                                     |
| `QP_SESSION_HTTPS_ONLY`             | `false`                                                                | Adds the `Secure` cookie flag. Must be `true` when `QP_ENVIRONMENT=prod`. |
| `QP_SESSION_MAX_AGE_SECONDS`        | `43200` (12 hours)                                                     | Session lifetime                                                          |
| `QP_FERNET_KEY`                     | — (required)                                                           | Encrypts stored credentials; comma-separate keys to rotate                |
| `QP_SOURCE_CONNECT_TIMEOUT_SECONDS` | `5`                                                                    | How long a connection test or check waits (maximum 60)                    |

`QP_ENVIRONMENT=prod` also refuses the fake AI provider and any secret that still holds a value
published in the repository's demo files. It never changes the API's behaviour beyond these
safety checks.

## Collector

| Variable                                | Default | Purpose                                                                            |
| --------------------------------------- | ------- | ---------------------------------------------------------------------------------- |
| `QP_COLLECTOR_INTERVAL_SECONDS`         | `60`    | Collection interval per source                                                     |
| `QP_COLLECTOR_CYCLE_TIMEOUT_SECONDS`    | `30`    | Time limit for one collection cycle                                                |
| `QP_COLLECTOR_MAX_BACKOFF_SECONDS`      | `300`   | Longest wait between attempts after failures                                       |
| `QP_COLLECTOR_RELATION_STATS_SECONDS`   | `300`   | How often table and index statistics are sampled                                   |
| `QP_COLLECTOR_CAPABILITY_CHECK_SECONDS` | `900`   | How often capabilities are re-checked                                              |
| `QP_COLLECTOR_REFRESH_SECONDS`          | `30`    | How often the collector picks up added/removed sources and writes its heartbeat    |
| `QP_COLLECTOR_PLAN_SECONDS`             | `300`   | How often each source's busiest operations are all re-planned                      |
| `QP_COLLECTOR_PLAN_TOP_N`               | `20`    | How many of each source's busiest operations are planned (1–200)                   |
| `QP_COLLECTOR_PROFILE_MAX_ENTRIES`      | `10000` | MongoDB: profiler entries read per cycle at most                                   |
| `QP_COLLECTOR_SAMPLE_CACHE_SIZE`        | `500`   | MongoDB: read shapes per source whose newest command is held in memory for explain |
| `QP_RETENTION_DAYS`                     | `14`    | Delete observations, samples and stale plans older than this, once a day           |

## Findings

| Variable                                 | Default | Purpose                                                   |
| ---------------------------------------- | ------- | --------------------------------------------------------- |
| `QP_RULES_INTERVAL_SECONDS`              | `60`    | How often each source's rules run                         |
| `QP_RULES_WINDOW_MINUTES`                | `60`    | The window the rules look at                              |
| `QP_RULES_UNUSED_INDEX_MIN_SPAN_SECONDS` | `3600`  | How long an index must show zero scans to count as unused |
| `QP_RULES_UNUSED_INDEX_WINDOW_HOURS`     | `24`    | How far back index samples are read                       |
| `QP_FINDING_RESOLVE_AFTER_SECONDS`       | `3600`  | An open finding not seen for this long resolves itself    |

## AI assistant

| Variable                    | Default                     | Purpose                                                                 |
| --------------------------- | --------------------------- | ----------------------------------------------------------------------- |
| `QP_OPENAI_BASE_URL`        | `https://api.openai.com/v1` | OpenAI or an OpenAI-compatible gateway                                  |
| `QP_AI_TIMEOUT_SECONDS`     | `60`                        | How long one provider request may take (maximum 300)                    |
| `QP_AI_ALLOW_FAKE_PROVIDER` | `false`                     | Offers the fake provider for tests. Refused when `QP_ENVIRONMENT=prod`. |

The provider key itself is not an environment variable: an admin saves it in **Settings**,
where it is encrypted and shown only by its last four characters.

For a gateway, point `QP_OPENAI_BASE_URL` at it (for example
`https://openrouter.ai/api/v1`). The provider stays "OpenAI" in Settings, and model ids may look
like `author/model:tag`. Prefer a model whose provider supports structured outputs.

## Logging and security

| Variable                  | Default                             | Purpose                                                                   |
| ------------------------- | ----------------------------------- | ------------------------------------------------------------------------- |
| `QP_LOG_FORMAT`           | `json`                              | `json` (one object per line) or `text`                                    |
| `QP_LOG_LEVEL`            | `INFO`                              | `DEBUG`, `INFO`, `WARNING` or `ERROR`. PyMongo's loggers stay at WARNING. |
| `QP_ALLOWED_ORIGINS`      | —                                   | Comma-separated extra origins allowed to make state-changing requests     |
| `FORWARDED_ALLOW_IPS`     | `*` in the supplied Compose network | Proxy addresses trusted to supply forwarded client IPs to the Docker API  |
| `QP_LOGIN_MAX_FAILURES`   | `10`                                | Failed sign-ins per client before sign-in is refused                      |
| `QP_LOGIN_WINDOW_SECONDS` | `300`                               | The window those failures are counted in                                  |

The `FORWARDED_ALLOW_IPS` wildcard trusts the private proxy network because the supplied API port
is loopback-only. Set the actual proxy IP or subnet if the API can be reached directly or through
another network.

## Accounts

| Variable            | Default                      | Purpose                                            |
| ------------------- | ---------------------------- | -------------------------------------------------- |
| `QP_ADMIN_USERNAME` | `admin`                      | Admin username                                     |
| `QP_ADMIN_PASSWORD` | — (required)                 | Admin password, at least 8 characters              |
| `QP_DEMO_ENABLED`   | `false`                      | Creates the demo user and enables **Try the demo** |
| `QP_DEMO_USERNAME`  | `demo`                       | Must differ from the admin username                |
| `QP_DEMO_PASSWORD`  | — (required if demo enabled) | Demo user's password                               |

The environment is the only source of truth for accounts. The bootstrap command creates what
the environment names and removes admin or demo accounts it does not name. Renaming the admin
username creates the new account and removes the old one; the removed account's sessions stop
working on their next request.

## Frontend

| Variable             | Default                               | Purpose                                                                                                   |
| -------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `QP_BACKEND_URL`     | `http://localhost:8000`               | Where the Vite dev server proxies `/api`, `/docs` and `/openapi.json`                                     |
| `QP_OPENAPI_SOURCE`  | `../query-pulse-backend/openapi.json` | Spec used by `npm run gen:api` (a path or URL)                                                            |
| `QP_API_DOCS_URL`    | `/docs`                               | The Swagger UI link used by this documentation page. Use an absolute URL if the API is on another origin. |
| `QP_SITE_ADDRESS`    | `:80`                                 | Container image only: the public host name Caddy serves (HTTPS) or `:80` for plain HTTP                   |
| `QP_API_UPSTREAM`    | `app:8000`                            | Container image only: where Caddy proxies `/api`, `/docs` and `/openapi.json`                             |
| `E2E_ADMIN_USERNAME` | `admin`                               | Playwright admin username                                                                                 |
| `E2E_ADMIN_PASSWORD` | `admin-demo-password`                 | Playwright admin password                                                                                 |

## Development, tests and CI

These are not product settings, but they are useful when working on the project.

| Variable                                  | Default               | Purpose                                                     |
| ----------------------------------------- | --------------------- | ----------------------------------------------------------- |
| `QP_ACCEPTANCE_URL`                       | unset                 | Runs the acceptance tests over HTTP against a running stack |
| `QP_ACCEPTANCE_ADMIN_PASSWORD`            | `admin-demo-password` | Password for those tests                                    |
| `QP_ACCEPTANCE_WAIT_SECONDS`              | `240`                 | How long they wait for collection                           |
| `QP_TEST_POSTGRES_IMAGE`                  | `postgres:16`         | Image for the integration tests                             |
| `QP_TEST_MONGO_IMAGE`                     | `mongo:7`             | Image for the integration tests                             |
| `QP_FUZZ_EXAMPLES`                        | `20`                  | Schemathesis examples per API operation                     |
| `QP_AI_EVAL_API_KEY` / `QP_AI_EVAL_MODEL` | unset                 | The manual AI evaluation run                                |

The demo stack adds its own values for the seed and workload:

| Variable                   | Default in the demo                                                 | Purpose                                |
| -------------------------- | ------------------------------------------------------------------- | -------------------------------------- |
| `QP_DEMO_DSN`              | `postgresql://postgres:postgres@demo-postgres:5432/shop`            | Where the seed connects                |
| `QP_DEMO_WORKLOAD_DSN`     | `postgresql://shop_app:shop-app@demo-postgres:5432/shop`            | The workload's role                    |
| `QP_DEMO_RATE`             | `20`                                                                | PostgreSQL queries per second          |
| `QP_DEMO_CUSTOMERS`        | `20000`                                                             | Seeded customers                       |
| `QP_DEMO_PRODUCTS`         | `5000`                                                              | Seeded products                        |
| `QP_DEMO_ORDERS`           | `200000`                                                            | Seeded orders                          |
| `QP_DEMO_MONGO_URL`        | `mongodb://mongo:27017/?directConnection=true`                      | Where the MongoDB seed connects        |
| `QP_DEMO_MONGO_RATE`       | `10`                                                                | MongoDB operations per second          |
| `QP_DEMO_MONGO_ORDERS`     | `50000`                                                             | Seeded MongoDB orders                  |
| `QP_DEMO_MONGO_PRODUCTS`   | `20000`                                                             | Seeded MongoDB products                |
| `QP_DEMO_APP_DATABASE_URL` | `postgresql+psycopg://querypulse:querypulse@app-db:5432/querypulse` | Lets the demo attach sample AI answers |

The compose demo also shortens the collection interval to 15 seconds, runs the rules every
cycle, samples relation statistics every minute and treats an index as unused after two
minutes. Those are demo values, not production defaults.

## Validation rules worth knowing

- `QP_SESSION_SECRET` must be at least 32 characters.
- `QP_FERNET_KEY` must be one or more valid Fernet keys.
- `QP_ADMIN_PASSWORD` must be at least 8 characters.
- `QP_DEMO_USERNAME` must differ from `QP_ADMIN_USERNAME`.
- `QP_ENVIRONMENT=prod` requires `QP_SESSION_HTTPS_ONLY=true`.
- `QP_ENVIRONMENT=prod` refuses `QP_AI_ALLOW_FAKE_PROVIDER=true`.
- `QP_ENVIRONMENT=prod` refuses the demo session secret, Fernet key, admin and demo passwords,
  and the demo database password from `compose.yaml` and `.env.example`; the message names the
  variables to change.
- Connection timeouts are capped at 60 seconds; AI timeouts at 300 seconds.

## Where settings are shown

The **Settings** page shows the AI provider, model and masked key, and the collection interval,
rules interval, rules window and retention read-only. The read-only values come from the
backend's environment; change them there and restart the API.
