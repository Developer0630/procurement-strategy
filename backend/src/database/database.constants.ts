export type SupportedDbType = 'mysql' | 'postgres';

export const SUPPORTED_DB_TYPES: readonly SupportedDbType[] = [
  'mysql',
  'postgres',
] as const;

export const DEFAULT_DB_PORTS: Record<SupportedDbType, number> = {
  mysql: 3306,
  postgres: 5432,
};

/**
 * Resolves the active database dialect strictly to mysql or postgres.
 * Never allows SQLite or in-memory fallbacks.
 */
export function resolveDbType(raw?: string): SupportedDbType {
  const normalized = (raw ?? 'mysql').trim().toLowerCase();
  if (normalized === 'mysql' || normalized === 'postgres') {
    return normalized;
  }
  throw new Error(
    `Unsupported DB_TYPE "${raw}". Allowed values: ${SUPPORTED_DB_TYPES.join(', ')}.`,
  );
}

/**
 * Portable UTC timestamp column type helper:
 * - MySQL 8.4: DATETIME(6) paired with connection timezone 'Z' (avoids TIMESTAMP 2038 limit & implicit TZ conversion)
 * - PostgreSQL 17: TIMESTAMPTZ(6) paired with session timezone 'UTC'
 */
export function getDateTimeColumnType(
  dbType: SupportedDbType = resolveDbType(process.env.DB_TYPE),
): 'datetime' | 'timestamptz' {
  return dbType === 'postgres' ? 'timestamptz' : 'datetime';
}

/**
 * Standard SQL DECIMAL options for monetary values across MySQL 8.4 and PostgreSQL 17.
 * Never use floating-point columns (FLOAT/DOUBLE) for currency.
 */
export const MONEY_COLUMN_OPTIONS = {
  type: 'decimal' as const,
  precision: 18,
  scale: 2,
};
