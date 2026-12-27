import { randomUUID } from 'crypto';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Generates an RFC 4122 UUIDv4 in application code so primary keys work
 * identically on MySQL 8.4 and PostgreSQL 17 without DB extension dependencies.
 */
export function generateUuid(): string {
  return randomUUID();
}

export function isValidUuidV4(value: string): boolean {
  return UUID_V4_REGEX.test(value);
}
