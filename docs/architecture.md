# Architecture & Database Portability Guide (Phase 0)

## 1. Architecture Pattern: Modular Monolith

Procurement Strategy is structured as a **Modular Monolith** within a single monorepo:

- **Frontend (`frontend/`):** React 18 + TypeScript + Vite SPA using an Enterprise Light UI design system.
- **Backend (`backend/`):** NestJS 10 + TypeScript REST API prefixed at `/api/v1` with Swagger/OpenAPI at `/api/docs`.
- **Database Layer:** TypeORM with `synchronize: false` permanently enforced and explicit, dialect-specific migrations.
- **Infrastructure (`infrastructure/`):** Database container initialization scripts and Docker Compose stacks.

No microservices, message brokers, AI/ML pipelines, or business domain modules (SWOT, Kraljic Matrix, Strategy Evaluation, Recommendation Engine) are introduced in Phase 0.

## 2. Database Portability Rules (MySQL 8.4 ↔ PostgreSQL 17)

MySQL 8.4 is the default local development database; PostgreSQL 17 is the target production database.

| Concern | Strategy |
| --- | --- |
| Primary Keys (UUID) | Generated in application code (`crypto.randomUUID()`) inside `BaseEntity.@BeforeInsert()`, stored as `VARCHAR(36)` on both engines. Avoids PostgreSQL extension requirements and MySQL `CHAR(36)`/`BINARY(16)` driver discrepancies. |
| Timestamps (UTC) | MySQL uses `DATETIME(6)` with driver `timezone: 'Z'` and server `--default-time-zone=+00:00`. PostgreSQL uses `TIMESTAMPTZ(6)` with session `options: '-c timezone=UTC'`. |
| Currency / Monetary | Always `DECIMAL(18, 2)` via `MONEY_COLUMN_OPTIONS`. Never `FLOAT` or `DOUBLE`. |
| Booleans | TypeORM `boolean` maps cleanly to `TINYINT(1)` (MySQL) and `BOOLEAN` (PostgreSQL). |
| JSON / JSONB | Not used in core business logic or portable entity schemas. |
| Migrations | Maintained separately under `src/database/migrations/mysql/` and `src/database/migrations/postgres/`. Never assume MySQL DDL runs unmodified on PostgreSQL. |
| Schema Sync | `synchronize: false` is hardcoded and cannot be overridden via environment variables. |

## 3. Environment Configuration

All database credentials and connection parameters are injected via environment variables:

- `DB_TYPE` (`mysql` or `postgres`)
- `DB_HOST`
- `DB_PORT`
- `DB_USERNAME`
- `DB_PASSWORD`
- `DB_DATABASE`
- `DB_LOGGING` (optional, default `false`)
- `DB_SSL` (optional, default `false`)

`env.validation.ts` uses Joi to validate all required variables at startup and reject unsupported `DB_TYPE` values (such as SQLite or in-memory backends).

## 4. Phase Roadmap

- **Phase 0 (Current):** Monorepo foundation, NestJS/React skeletons, dual-DB TypeORM config & migrations, Docker Compose stacks, health probes, Swagger, tests.
- **Phase 1:** Authentication & authorization (`AuthModule`, `UsersModule`, password hashing, JWT/sessions, RBAC).
- **Phase 2+:** Core Logistics Procurement Strategy modules.
