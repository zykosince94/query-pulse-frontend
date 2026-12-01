This guide covers a **self-hosted, trusted deployment** for your own team. It does not describe
a public multi-tenant service. Query Pulse has one admin and an optional read-only demo user;
put it behind HTTPS and restrict who can reach the admin UI.

## Deployment model

- **One API process** serves the UI's API.
- **One collector process** polls every enabled source. Do not run two.
- **One PostgreSQL database** stores the app's own data: users, sources, observations, plans and
  findings.
- Monitored PostgreSQL and MongoDB databases are external. The API and collector need network
  access to them; they need nothing from Query Pulse.

The API and collector use the same backend image and environment. The API container runs the
migrations and the account bootstrap on start, so the collector starts after it is healthy.

## What you need

- A Linux host (recommended) with Docker Engine and Compose v2, or the equivalent services.
- A DNS name and a TLS certificate. Caddy can obtain one automatically.
- A PostgreSQL 16+ database for the app. You can use the Compose `app-db` service or a managed
  instance.
- Network access from the host to the databases you monitor.
- Free local port 8000 for the API; the reverse proxy is the only public entry point.

## Quick start (local demo stack)

For a first look or a demo host:

```bash
git clone https://github.com/zykosince94/query-pulse-backend.git
cd query-pulse-backend
docker compose up -d --build --wait
```

This starts the app database, the demo PostgreSQL, MongoDB, the API, the collector and the demo
workload. It is **not** a production configuration: it uses known demo credentials, exposes
database ports on `127.0.0.1`, and includes demo services you do not need.

## A production-shaped deployment

The backend ships `compose.prod.yaml`: the app database, the API and the collector, with no demo
services. Compose refuses to start until the required values are set, and the API refuses
`QP_ENVIRONMENT=prod` while any secret still holds a value published in the repository.

```bash
cd query-pulse-backend
export QP_DB_PASSWORD=…          # letters and digits: it is placed in a URL
export QP_SESSION_SECRET=…       # generated, see below
export QP_FERNET_KEY=…           # generated, see below; back it up
export QP_ADMIN_PASSWORD=…
docker compose -f compose.prod.yaml up -d --build --wait
```

You can also put these in a `.env` file next to the compose file (readable only by the
deployment user). The API listens on `127.0.0.1:8000` only (change the port with
`QP_API_PORT`), so nothing is reachable until the reverse proxy below is in place. The stack's
network is named `query-pulse`; the frontend's compose file joins it.

To use a managed PostgreSQL instead of the `app-db` service, remove that service, and set
`QP_DATABASE_URL` on `app` and `collector` to your database. The `app` service runs
`alembic upgrade head` and the account bootstrap before starting uvicorn. Keep one API instance
during an upgrade so migrations run once, and never run two collectors.

### Required settings

| Setting                     | Value                                                    |
| --------------------------- | -------------------------------------------------------- |
| `QP_ENVIRONMENT`            | `prod`                                                   |
| `QP_SESSION_HTTPS_ONLY`     | `true` (required by `prod`)                              |
| `QP_SESSION_SECRET`         | A long random string, at least 32 characters             |
| `QP_FERNET_KEY`             | A generated Fernet key; back it up                       |
| `QP_ADMIN_PASSWORD`         | A strong password, at least 8 characters                 |
| `QP_DATABASE_URL`           | Your app PostgreSQL                                      |
| `QP_DEMO_ENABLED`           | `false`, unless you deliberately want the read-only demo |
| `QP_DEMO_PASSWORD`          | Required only if the demo is enabled                     |
| `QP_LOG_FORMAT`             | `json`                                                   |
| `QP_AI_ALLOW_FAKE_PROVIDER` | `false` (required by `prod`)                             |

Generate secrets:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Store them in a secret manager or an env file readable only by the deployment user. Never commit
them. The demo defaults in `compose.yaml` (the session secret, Fernet key, admin and demo
passwords, the demo database password) are public, and the API refuses to start in `prod` while
any of them is in use.

### Recommended settings

| Setting                             | Suggested | Why                                                                                       |
| ----------------------------------- | --------- | ----------------------------------------------------------------------------------------- |
| `QP_COLLECTOR_INTERVAL_SECONDS`     | `60`      | The production default. The demo uses 15 seconds for liveliness.                          |
| `QP_RULES_INTERVAL_SECONDS`         | `60`      | The production default.                                                                   |
| `QP_RETENTION_DAYS`                 | `14`      | Bounds the observations, samples and plans on disk.                                       |
| `QP_SOURCE_CONNECT_TIMEOUT_SECONDS` | `5`       | Keeps a bad host from holding a connection test open.                                     |
| `QP_AI_TIMEOUT_SECONDS`             | `60`      | Also set the reverse proxy's read timeout at least this high.                             |
| `QP_ALLOWED_ORIGINS`                | unset     | Set only if a trusted origin other than the site's own must make state-changing requests. |

MongoDB profiling is a database setting, not a Query Pulse setting. Use a `slowms` value that
matches your tolerance (100 ms or more is typical); the demo uses 0 to show every operation.

## Same-origin reverse proxy

Serve the frontend and the API from one origin. The frontend calls `/api`, the session cookie is
same-origin, and no CORS setup is needed.

The API uses the forwarded client address for its sign-in rate limit. `FORWARDED_ALLOW_IPS` controls
which proxies may supply that address. The supplied Compose files default to `*` because the API is
published only on loopback and the proxy joins its private Docker network. Set the actual proxy IP
or subnet instead if the API is reachable through any other route.

### With Docker (recommended)

The frontend repository ships a Dockerfile and a `compose.yaml`: a Caddy image that contains the
built UI, proxies the API on the same origin and, for a real host name, obtains a TLS
certificate automatically. Start the backend first, then:

```bash
cd query-pulse-frontend
QP_SITE_ADDRESS=qp.example.com docker compose up -d --build
```

| Variable          | Default    | Purpose                                                                 |
| ----------------- | ---------- | ----------------------------------------------------------------------- |
| `QP_SITE_ADDRESS` | `:80`      | The public host name (Caddy then serves HTTPS), or `:80` for plain HTTP |
| `QP_API_UPSTREAM` | `app:8000` | Where the API listens, as `host:port`                                   |
| `QP_HTTP_PORT`    | `80`       | Host port for HTTP                                                      |
| `QP_HTTPS_PORT`   | `443`      | Host port for HTTPS                                                     |

Ports 80 and 443 must be reachable from the internet for the certificate to be issued. The
certificates live in the `caddy-data` volume.

### With your own proxy

A minimal Caddy site:

```caddyfile
qp.example.com {
    encode zstd gzip

    # The API, and the backend's own pages. Exact paths: /docs must not capture /documentation.
    handle /api/*       { reverse_proxy 127.0.0.1:8000 }
    handle /docs        { reverse_proxy 127.0.0.1:8000 }
    handle /docs/*      { reverse_proxy 127.0.0.1:8000 }
    handle /openapi.json { reverse_proxy 127.0.0.1:8000 }
    handle /health      { reverse_proxy 127.0.0.1:8000 }
    handle /ready       { reverse_proxy 127.0.0.1:8000 }

    # The React single-page app, including /documentation and every other route.
    handle {
        root * /srv/query-pulse-frontend
        try_files {path} /index.html
        file_server
    }

    header {
        Strict-Transport-Security "max-age=31536000; includeSubDomains"
        X-Content-Type-Options "nosniff"
        Referrer-Policy "strict-origin-when-cross-origin"
        X-Frame-Options "DENY"
    }
}
```

Why the paths are separate:

- `/documentation` is the public guide in the frontend.
- `/docs` is the backend's Swagger UI.
- `/docs/*` matches the Swagger UI's own sub-paths; it does **not** match `/documentation`.
- `/openapi.json` is the schema the Swagger UI loads.

If you use nginx instead of Caddy, proxy `/api/`, `/docs`, `/docs/`, `/openapi.json`, `/health`
and `/ready` to `127.0.0.1:8000`, and serve the frontend with `try_files $uri /index.html`.

### Build and serve the frontend

```bash
git clone https://github.com/zykosince94/query-pulse-frontend.git
cd query-pulse-frontend
npm ci
npm run build
# copy dist/ to /srv/query-pulse-frontend
```

The app uses relative `/api` URLs. If the API is on another origin, you need a proxy on the
frontend's origin; the app does not use CORS. The documentation page's Swagger link defaults to
`/docs`. Set `QP_API_DOCS_URL` at build time if the API docs live elsewhere:

```bash
QP_API_DOCS_URL=https://api.example.com/docs npm run build
```

On PowerShell, set the variable first: `$env:QP_API_DOCS_URL = "https://api.example.com/docs"`.

### TLS and cookies

Terminate TLS at the proxy. Set `QP_ENVIRONMENT=prod` and `QP_SESSION_HTTPS_ONLY=true` so the
session cookie is `Secure`. The proxy should redirect HTTP to HTTPS (Caddy does this
automatically for a public host name).

For monitored PostgreSQL, TLS mode `verify-full` checks the certificate chain and hostname
against the operating system's trusted CAs. Use `require` only when you cannot verify the
certificate but still want encryption; use `disable` only inside a trusted network.

## Backups and restores

Back up the **app database** and the **Fernet key** together. Without the key, stored source
passwords cannot be decrypted, even if the database is intact.

```bash
# App database (adjust the connection)
pg_dump -Fc "postgresql://querypulse:…@db.example.com:5432/querypulse" -f querypulse.dump

# Restore into a new database
pg_restore -d "postgresql://querypulse:…@db.example.com:5432/querypulse" querypulse.dump
```

- The demo PostgreSQL and MongoDB are disposable demo data. Back them up only if the demo
  content matters to you.
- The local `docker compose down -v` command deletes named volumes. Do not use it on a
  deployment whose data you need.
- Rotating `QP_SESSION_SECRET` signs everyone out. Rotating `QP_FERNET_KEY` is supported with a
  comma-separated list (`new,old`): the first key encrypts, all decrypt. Keep the old key until
  every stored credential has been saved again.

## Upgrades

1. Back up the app database and the Fernet key.
2. Pull the new backend and frontend.
3. Rebuild and restart the backend services:

   ```bash
   docker compose -f compose.prod.yaml up -d --build --wait
   ```

   The API runs `alembic upgrade head` on start. If you run the API outside Docker, run
   `uv run alembic upgrade head` before starting it.
4. Rebuild the frontend (`docker compose up -d --build`, or rebuild and copy `dist/`).
5. Check `/ready`, sign in, and confirm the collector status is running.

The collector can restart safely. PostgreSQL baselines and the MongoDB profiler cursor are
stored in the app database, so collection continues. MongoDB shapes lose their in-memory
commands on restart and get a new plan once they are profiled again.

## Monitoring

| Check                       | What it tells you                                                 |
| --------------------------- | ----------------------------------------------------------------- |
| `GET /health`               | The API process is alive                                          |
| `GET /ready`                | The app database answers; the container healthcheck uses it       |
| `GET /api/collector/status` | The collector heartbeat is fresh enough                           |
| Container logs              | JSON records with request IDs; watch for repeated source failures |
| Disk usage                  | Observations and plans grow until retention deletes them          |
| Source status badges        | Healthy, degraded or failing, with the last error                 |

The API logs one JSON object per line and never logs secrets, connection strings or query
strings. Increase `QP_LOG_LEVEL` only while diagnosing a problem.

## Security hardening

- Change every demo credential (production mode refuses the published ones). Disable the demo
  user unless you need it.
- Keep the app, collector and database ports off the public internet. Expose only the reverse
  proxy.
- The proxy examples publish the Swagger UI (`/docs`) and the schema (`/openapi.json`) without
  sign-in. They describe the API but expose no data; remove those routes if you would rather not
  advertise the API surface.
- Use HTTPS and `QP_SESSION_HTTPS_ONLY=true`.
- Restrict admin access with your proxy, VPN or identity-aware proxy. The admin can probe
  network reachability through connection tests; treat that as a trusted-operator capability.
- Give monitored databases least-privilege roles: `pg_monitor` and `SELECT` on planned schemas
  for PostgreSQL; `clusterMonitor` and `read` for MongoDB.
- Restrict outbound network access from the API/collector host to the databases you actually
  monitor.
- Keep the Fernet key and app database backups encrypted and access-controlled.
- Review AI before enabling it: it is off by default, the key is encrypted, and only the admin
  can ask. The evidence bundle contains no literals, hosts or credentials, but the provider
  still receives your workload statistics.
- Keep dependencies and the base images updated; run the project's test suites before upgrading.

## Resource notes

- The API and collector are small Python processes. Most storage is observations and plans in
  the app database.
- Retention (14 days by default) is the main disk control. Lower it for a busy environment.
- The collector plans at most `QP_COLLECTOR_PLAN_TOP_N` (20) operations per source every
  `QP_COLLECTOR_PLAN_SECONDS` (300).
- The MongoDB profiler's own overhead depends on your `slowms` and the write rate. Query Pulse
  only reads it.
- AI requests are billed by your provider and cached by the evidence hash; the same question is
  not paid for twice.

## What this guide does not cover

- A public, multi-tenant hosted service. Query Pulse has one admin and one read-only demo user.
- Automatic network allowlists for connection tests. Restrict egress at the network layer and
  limit who can be admin.
- `EXPLAIN ANALYZE` or any feature that executes a monitored query. Query Pulse does not run
  generated SQL, index changes or database commands.

For errors and their fixes, see **Troubleshooting**.
