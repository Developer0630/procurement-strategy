# Procurement Strategy

Enterprise decision-support platform for **Logistics Procurement Strategy**.

> **Current Stage:** Phase 0 – Foundation & Architecture  
> Architecture: **Modular Monolith** (React + TypeScript + Vite | NestJS + TypeScript + TypeORM | MySQL 8.4 & PostgreSQL 17)

---

## Project Structure

```text
procurement-strategy/
├── frontend/                   # React + TypeScript + Vite (Enterprise Light UI)
├── backend/                    # NestJS + TypeScript + TypeORM REST API (/api/v1)
├── infrastructure/             # MySQL & PostgreSQL container init scripts
├── docs/                       # Architecture & portability guidelines
├── docker-compose.yml          # Default stack (MySQL 8.4 on host port 3307)
├── docker-compose.postgres.yml # Independent PostgreSQL 17 stack (host port 5433)
├── .env.example                # Root environment template
├── .nvmrc                      # Node.js 22 LTS pin
└── README.md
```

---

## Prerequisites

- **Node.js:** `22.x LTS` (see `.nvmrc`)
- **npm:** `10.x+`
- **Docker & Docker Compose:** Docker Desktop / Engine with Compose v2

---

## 1. Environment Configuration (`.env`)

Copy the example environment file and replace the placeholder passwords before starting Docker or the backend:

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Required database variables (no credentials are hardcoded in source):

- `DB_TYPE` (`mysql` or `postgres`)
- `DB_HOST`
- `DB_PORT`
- `DB_USERNAME`
- `DB_PASSWORD`
- `DB_DATABASE`
- `DB_ROOT_PASSWORD` (required for the MySQL Docker container)
- `DB_ALLOW_PUBLIC_KEY_RETRIEVAL` (optional; set `true` for MySQL 8.4 non-TLS local/Docker networks due to `caching_sha2_password`, keep `false` when `DB_SSL=true`)

For local non-Docker backend development, also copy `backend/.env.example` to `backend/.env` and update its values.

---

## 2. Running with Docker Compose

### Default Stack (MySQL 8.4)

MySQL is mapped to **host port `3307` -> container port `3306`** to avoid conflicting with an existing local MySQL/MariaDB installation on port `3306`.

```bash
docker compose up -d --build
docker compose ps
```

Services:
- Frontend UI: `http://localhost:5173`
- Backend API: `http://localhost:3000/api/v1`
- Health Check: `http://localhost:3000/api/v1/health`
- Swagger UI: `http://localhost:3000/api/docs`
- MySQL 8.4: `127.0.0.1:3307` (persistent volume: `procurement_mysql_data`)

Stop without losing data:

```bash
docker compose down
```

### PostgreSQL 17 Stack (Independent Volume & Network)

```bash
docker compose -f docker-compose.postgres.yml up -d --build
docker compose -f docker-compose.postgres.yml ps
```

Services:
- Frontend UI: `http://localhost:5174`
- Backend API: `http://localhost:3001/api/v1`
- Health Check: `http://localhost:3001/api/v1/health`
- Swagger UI: `http://localhost:3001/api/docs`
- PostgreSQL 17: `127.0.0.1:5433` (persistent volume: `procurement_postgres_data`)

Stop without losing data:

```bash
docker compose -f docker-compose.postgres.yml down
```

> Both stacks run pending TypeORM migrations automatically on backend container startup (`synchronize: false`).

---

## 3. Running Frontend & Backend Locally (Dev Mode)

### Backend

```bash
cd backend
npm install
cp .env.example .env   # Configure DB_HOST, DB_PORT=3307, DB_PASSWORD, etc.
npm run migration:run
npm run start:dev
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Vite dev server proxies `/api/*` requests to `http://localhost:3000` by default.

---

## 4. Database Migrations

TypeORM `synchronize` is permanently disabled (`false`). Migrations are maintained separately for each database dialect:

- `backend/src/database/migrations/mysql/`
- `backend/src/database/migrations/postgres/`

Commands (run from `backend/`):

```bash
# Active DB_TYPE from .env
npm run migration:show
npm run migration:run
npm run migration:revert

# Explicit MySQL 8.4
npm run migration:show:mysql
npm run migration:run:mysql
npm run migration:revert:mysql

# Explicit PostgreSQL 17
npm run migration:show:postgres
npm run migration:run:postgres
npm run migration:revert:postgres
```

---

## 5. Switching Between MySQL 8.4 and PostgreSQL 17

Update `backend/.env` (or pass environment variables):

```env
# MySQL 8.4
DB_TYPE=mysql
DB_HOST=127.0.0.1
DB_PORT=3307
DB_DATABASE=procurement_strategy
DB_USERNAME=procurement_app
DB_PASSWORD=<your_mysql_password>
```

```env
# PostgreSQL 17
DB_TYPE=postgres
DB_HOST=127.0.0.1
DB_PORT=5433
DB_DATABASE=procurement_strategy
DB_USERNAME=procurement_app
DB_PASSWORD=<your_postgres_password>
```

Then run the dialect's migration command (`npm run migration:run:postgres` or `npm run migration:run:mysql`) before starting the backend.

See [docs/architecture.md](docs/architecture.md) for UUID, UTC timestamp, and DECIMAL portability rules.

---

## 6. Testing & Builds

```bash
# Backend
cd backend
npm run typecheck
npm run build
npm test
npm run test:e2e   # Requires running database with migrations applied

# Frontend
cd frontend
npm run typecheck
npm run build
```

---

## 7. Security Notes

- Never commit `.env` files containing real passwords or secrets.
- `docker-compose.yml` and `docker-compose.postgres.yml` fail fast if required database passwords are missing.
- Authentication & RBAC are intentionally deferred to **Phase 1**.
