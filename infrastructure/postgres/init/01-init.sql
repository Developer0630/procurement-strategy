-- PostgreSQL 17 initialization hook (Phase 0)
-- Container environment sets TZ=UTC and PGTZ=UTC, and backend sessions enforce timezone=UTC.
-- No business seed data is inserted in Phase 0.
SELECT current_database() AS database_name, current_setting('TimeZone') AS time_zone;
