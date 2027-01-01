# AI Research Migration Runbook (`CreateAiResearch1736100000000`)

This document defines mandatory operational procedures for running and recovering `CreateAiResearch1736100000000` on **MySQL 8.4** and **PostgreSQL 17**.

## 1. Why Operational Write-Quiescence Is Mandatory

- **Migration code alone cannot stop an old backend version from writing `sources.canonical_url_hash = NULL`.**
- Both MySQL 8.4 and PostgreSQL 17 allow multiple `NULL` values inside a `UNIQUE` index (`UQ_sources_canonical_url_hash`).
- **PostgreSQL 17:** the migration acquires `LOCK TABLE "sources" IN SHARE ROW EXCLUSIVE MODE` inside its transaction to block concurrent writes between validation, backfill, and index creation. However, once the migration commits, an old backend instance left running can still insert `canonical_url_hash = NULL`.
- **MySQL 8.4:** DDL statements (`ALTER TABLE`, `CREATE UNIQUE INDEX`, `CREATE TABLE`) cause implicit commits. The migration **cannot** hold a single atomic lock across all DDL steps.

Therefore, **always** enforce write-quiescence before running this migration.

## 2. Pre-Migration Checklist

1. **Take a verified full database backup** (and verify restore procedure is available):
   - MySQL 8.4: `mysqldump --single-transaction --routines --triggers ...`
   - PostgreSQL 17: `pg_dump -Fc ...`
2. **Stop or drain all old backend instances** writing to `sources` (maintenance mode / scale backend replicas to `0`).
3. **Confirm no active write connections** are modifying `sources`.
4. **Dry-check existing URLs** for invalid URLs or canonical URL duplicates (the migration also fails fast on these without deleting or merging rows).

## 3. Running & Cutover

1. Keep old backend stopped.
2. Run `migration:run` (or `migration:run:prod`) for the target dialect.
3. Verify invariants:
   - `SELECT COUNT(*) FROM sources WHERE url IS NOT NULL AND canonical_url_hash IS NULL;` → must be **`0`**.
   - `SELECT canonical_url_hash, COUNT(*) FROM sources WHERE canonical_url_hash IS NOT NULL GROUP BY canonical_url_hash HAVING COUNT(*) > 1;` → must return **`0` rows**.
   - All 4 tables exist: `research_runs`, `research_results`, `research_suggestions`, `research_suggestion_evidence`.
   - `CHK_swot_factors_origin` includes `'AI_RESEARCH'`.
   - `UQ_sources_canonical_url_hash` exists as a `UNIQUE` index on `canonical_url_hash`.
4. **Deploy the new backend version** (which always computes `canonical_url_hash` when writing `sources`) **before** re-enabling traffic.

## 4. Partial-Failure Resume & Recovery

Because MySQL 8.4 DDL is non-transactional, a failure mid-run may leave partial schema changes. `CreateAiResearch1736100000000` is designed for controlled resume:

1. **Keep write-quiescence active** (do not start old backend instances).
2. Inspect the exact error message:
   - **Invalid URL / duplicate canonical URL / orphaned hash:** fix the offending `sources` data manually (do **not** auto-delete or merge provenance; preserve original URLs).
   - **Column or index type mismatch (`sources.canonical_url_hash` or `UQ_sources_canonical_url_hash`):** compare schema against the migration definition; resolve manually or restore from backup before resuming.
   - **Transient DDL error during `ADD COLUMN`, `UPDATE` backfill, `CREATE UNIQUE INDEX`, `CHK_swot_factors_origin`, or `CREATE TABLE`:** re-run `migration:run` — already-valid columns, hashes, unique index, check constraint, and existing tables are preserved and skipped cleanly.
3. If the schema cannot be verified cleanly, **restore from the pre-migration backup** instead of running destructive SQL.
4. **Automatic rollback (`down()`) is intentionally disabled** to prevent losing research provenance.
