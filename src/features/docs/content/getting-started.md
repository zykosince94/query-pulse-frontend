The fastest path is the local demo stack: Docker starts the app database, a demo PostgreSQL, a
MongoDB replica set, the API, the collector and a workload that keeps the demo problems visible.

## Prerequisites

- **Docker Engine with Compose v2** (Docker Desktop on Windows or macOS).
- **Node.js 24** and npm for the frontend. The repository has a `.nvmrc`.
- **Python 3.12 and [uv](https://docs.astral.sh/uv/)** only if you run the backend outside Docker.
- Free ports **8000**, **5432**, **5433** and **27017**. The local stack binds them to
  `127.0.0.1` only.

## 1. Start the backend stack

Clone the backend and start it from the repository root:

```bash
git clone https://github.com/zykosince94/query-pulse-backend.git
cd query-pulse-backend
docker compose up -d --build --wait
```

`make demo` runs the same command if `make` is available. When it finishes, check readiness:

```bash
curl http://127.0.0.1:8000/ready
# {"status":"ready","database":"ok"}
```

The stack includes:

| Service         | Address                                                   | Purpose                                                                       |
| --------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------- |
| API             | `http://127.0.0.1:8000` (interactive API docs at `/docs`) | FastAPI application                                                           |
| `app-db`        | `127.0.0.1:5432`                                          | The app's own PostgreSQL database                                             |
| `demo-postgres` | `127.0.0.1:5433`, database `shop`                         | A monitored PostgreSQL with `pg_stat_statements` and a read-only monitor role |
| `mongo`         | `127.0.0.1:27017`, database `shop`                        | A monitored MongoDB single-node replica set                                   |
| `collector`     | —                                                         | Polls enabled sources, captures plans, runs the rules                         |
| `demo-workload` | —                                                         | Seeds the demo databases and runs the planted-problem workload                |

## 2. Start the frontend

In a second checkout:

```bash
git clone https://github.com/zykosince94/query-pulse-frontend.git
cd query-pulse-frontend
npm ci
npm run dev
```

Open **http://localhost:5173**. Vite proxies `/api` to `QP_BACKEND_URL` (default
`http://localhost:8000`), so the browser talks to one origin and the session cookie works
without CORS.

## 3. Sign in

| Account          | Username | Password              |
| ---------------- | -------- | --------------------- |
| Admin            | `admin`  | `admin-demo-password` |
| Demo (read-only) | `demo`   | `demo-password`       |

Or choose **Try the demo** on the sign-in screen for a read-only session without a password.
The demo user can explore everything but change nothing.

## 4. Add the demo sources

The collector only polls sources you add. The demo seed does not add them for you, because
adding a source is part of the product's own flow.

**PostgreSQL**

1. Open **Data sources → Add source**.
2. Choose PostgreSQL and enter:
   - Name: `Demo PostgreSQL` (any name works)
   - Host: `demo-postgres`
   - Port: `5432`
   - Database: `shop`
   - Username: `querypulse_monitor`
   - Password: `monitor`
   - TLS mode: `disable` (inside the local Docker network)
3. Choose **Test connection**. Every capability should be available. Then **Save**.

**MongoDB**

1. Open **Data sources → Add source** again.
2. Choose MongoDB and enter:
   - Name: `Demo MongoDB`
   - Host: `mongo`
   - Port: `27017`
   - Database: `shop`
   - Username: leave blank
   - TLS mode: `disable`
3. **Test connection** and **Save**.

The demo seed has already turned profiling on for `shop`. Query Pulse only reads the profiler;
it never turns profiling on or off.

## 5. See it work

- Within about a minute, the **Workload** page shows a health card for each source with calls
  and execution time. The collector takes a baseline on its first cycle and records activity
  from the next one.
- After a few cycles, the planted PostgreSQL problem **P1** (orders looked up by `customer_id`,
  which has no index) ranks first by total time. Open it: the plan viewer shows a sequential
  scan on `orders`, flagged "Reads the whole table".
- After a few minutes, **Findings** shows one finding for each planted problem P1–P4 and none
  for the healthy controls. The MongoDB source adds M1–M3.
- Each planted problem also has **sample AI answers** written in advance, so you can see the AI
  panel without configuring a provider.

The **Demo walkthrough** section explains every planted problem and what to look for.

## Run the backend outside Docker

Useful while developing the API or collector:

```bash
cd query-pulse-backend
uv sync
cp .env.example .env          # then set QP_FERNET_KEY and a strong QP_SESSION_SECRET
docker compose up -d app-db  # or point QP_DATABASE_URL at another PostgreSQL
uv run alembic upgrade head
uv run python -m query_pulse.accounts.bootstrap
uv run uvicorn query_pulse.main:create_app --factory --reload
```

In another terminal, run the collector:

```bash
uv run python -m query_pulse.collector
```

The app refuses to start when a required secret is missing or malformed. See
**Configuration** for every setting.

## Reset the demo

The local stack stores data in named Docker volumes. To start from empty volumes:

```bash
docker compose down -v
docker compose up -d --build --wait
```

This deletes the app database, the demo PostgreSQL data and the MongoDB data. It is the
reliable way to return the planted problems to their initial state.

## Windows notes

- Use **`127.0.0.1`**, not `localhost`, for Docker ports. `localhost` can resolve to `::1`
  first and stall.
- `make` is not installed everywhere. Use the `docker compose` command directly.
- PowerShell environment variables use `$env:NAME = "value"` for the current session.
- psycopg's async mode needs the selector event loop on Windows. The collector and the test
  suite set it; the Docker stack runs the API on Linux. For API development outside Docker on
  Windows, set `WindowsSelectorEventLoopPolicy` in your entry point.
- Node 24 is the tested version (`.nvmrc`). The `engines` field accepts newer versions, but CI
  uses 24.

## Next

- **Demo walkthrough** for the guided tour.
- **User guide** for every screen.
- **Self-hosting** for a deployment beyond your laptop.
