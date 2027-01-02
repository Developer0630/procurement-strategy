import * as path from 'path';
import { DataSourceOptions } from 'typeorm';
import {
  DEFAULT_DB_PORTS,
  SupportedDbType,
  resolveDbType,
} from '../database/database.constants';

export interface DatabaseEnv {
  DATABASE_URL?: string;
  DB_TYPE?: string;
  DB_HOST?: string;
  DB_PORT?: string;
  DB_USERNAME?: string;
  DB_PASSWORD?: string;
  DB_DATABASE?: string;
  DB_LOGGING?: string;
  DB_SSL?: string;
  DB_SSL_REJECT_UNAUTHORIZED?: string;
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL?: string;
}

function parseDatabaseUrl(rawUrl: string): {
  dbType: SupportedDbType;
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
} {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid DATABASE_URL format');
  }

  const protocol = parsed.protocol.replace(/:$/, '').toLowerCase();
  const dbType: SupportedDbType =
    protocol === 'postgres' || protocol === 'postgresql'
      ? 'postgres'
      : protocol === 'mysql'
        ? 'mysql'
        : resolveDbType(protocol);

  const host = parsed.hostname;
  const port = parsed.port
    ? Number.parseInt(parsed.port, 10)
    : DEFAULT_DB_PORTS[dbType];
  const username = decodeURIComponent(parsed.username);
  const password = decodeURIComponent(parsed.password);
  const database = parsed.pathname.replace(/^\/+/, '');

  if (!host || !username || !password || !database) {
    throw new Error(
      'DATABASE_URL must include host, username, password, and database name',
    );
  }

  return { dbType, host, port, username, password, database };
}

function requireEnv(env: DatabaseEnv, key: keyof DatabaseEnv): string {
  const value = env[key];
  if (!value || value.trim().length === 0) {
    throw new Error(`Missing required database environment variable: ${key}`);
  }
  return value;
}

/**
 * Builds portable TypeORM DataSourceOptions for MySQL 8.4 or PostgreSQL 17.
 * Schema synchronization is permanently disabled (synchronize: false).
 */
export function buildDataSourceOptions(
  env: DatabaseEnv = process.env,
  options?: {
    useSourcePaths?: boolean;
    dbTypeOverride?: SupportedDbType;
    includeEntitiesGlob?: boolean;
  },
): DataSourceOptions {
  const rawUrl = env.DATABASE_URL?.trim();
  const parsedUrl = rawUrl ? parseDatabaseUrl(rawUrl) : null;

  const dbType =
    options?.dbTypeOverride ??
    (env.DB_TYPE ? resolveDbType(env.DB_TYPE) : parsedUrl?.dbType ?? resolveDbType(undefined));
  const host = parsedUrl ? parsedUrl.host : requireEnv(env, 'DB_HOST');
  const port = parsedUrl
    ? parsedUrl.port
    : env.DB_PORT
      ? Number.parseInt(env.DB_PORT, 10)
      : DEFAULT_DB_PORTS[dbType];
  const username = parsedUrl
    ? parsedUrl.username
    : requireEnv(env, 'DB_USERNAME');
  const password = parsedUrl
    ? parsedUrl.password
    : requireEnv(env, 'DB_PASSWORD');
  const database = parsedUrl
    ? parsedUrl.database
    : requireEnv(env, 'DB_DATABASE');
  const logging = env.DB_LOGGING === 'true';
  const sslEnabled = env.DB_SSL === 'true';
  const sslRejectUnauthorized = env.DB_SSL_REJECT_UNAUTHORIZED !== 'false';
  const allowPublicKeyRetrieval =
    env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true';

  if (Number.isNaN(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid DB_PORT value: ${env.DB_PORT}`);
  }

  const useSourcePaths = options?.useSourcePaths ?? false;
  const includeEntitiesGlob = options?.includeEntitiesGlob ?? true;
  const entitiesGlob = includeEntitiesGlob
    ? useSourcePaths
      ? [path.resolve(__dirname, '..', '**', '*.entity.ts')]
      : [path.resolve(__dirname, '..', '**', '*.entity.js')]
    : [];

  const migrationsGlob = useSourcePaths
    ? [path.resolve(__dirname, '..', 'database', 'migrations', dbType, '*.ts')]
    : [path.resolve(__dirname, '..', 'database', 'migrations', dbType, '*.js')];

  const commonOptions = {
    host,
    port,
    username,
    password,
    database,
    entities: entitiesGlob,
    migrations: migrationsGlob,
    migrationsTableName: 'typeorm_migrations',
    synchronize: false as const,
    migrationsRun: false as const,
    logging,
  };

  if (dbType === 'postgres') {
    return {
      ...commonOptions,
      type: 'postgres',
      ssl: sslEnabled ? { rejectUnauthorized: sslRejectUnauthorized } : false,
      extra: {
        // Ensure every PostgreSQL session operates strictly in UTC.
        options: '-c timezone=UTC',
      },
    };
  }

  return {
    ...commonOptions,
    type: 'mysql',
    charset: 'utf8mb4',
    // Enforce UTC interpretation in mysql2 driver for DATETIME(6) values.
    timezone: 'Z',
    ssl: sslEnabled ? { rejectUnauthorized: sslRejectUnauthorized } : undefined,
    // Required for MySQL 8.4 caching_sha2_password over non-TLS local/private Docker networks.
    extra:
      !sslEnabled && allowPublicKeyRetrieval
        ? { allowPublicKeyRetrieval: true }
        : undefined,
  };
}
