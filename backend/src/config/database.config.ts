import * as path from 'path';
import { DataSourceOptions } from 'typeorm';
import {
  DEFAULT_DB_PORTS,
  SupportedDbType,
  resolveDbType,
} from '../database/database.constants';

export interface DatabaseEnv {
  DB_TYPE?: string;
  DB_HOST?: string;
  DB_PORT?: string;
  DB_USERNAME?: string;
  DB_PASSWORD?: string;
  DB_DATABASE?: string;
  DB_LOGGING?: string;
  DB_SSL?: string;
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL?: string;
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
  const dbType = options?.dbTypeOverride ?? resolveDbType(env.DB_TYPE);
  const host = requireEnv(env, 'DB_HOST');
  const port = env.DB_PORT
    ? Number.parseInt(env.DB_PORT, 10)
    : DEFAULT_DB_PORTS[dbType];
  const username = requireEnv(env, 'DB_USERNAME');
  const password = requireEnv(env, 'DB_PASSWORD');
  const database = requireEnv(env, 'DB_DATABASE');
  const logging = env.DB_LOGGING === 'true';
  const sslEnabled = env.DB_SSL === 'true';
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
      ssl: sslEnabled ? { rejectUnauthorized: true } : false,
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
    ssl: sslEnabled ? { rejectUnauthorized: true } : undefined,
    // Required for MySQL 8.4 caching_sha2_password over non-TLS local/private Docker networks.
    extra:
      !sslEnabled && allowPublicKeyRetrieval
        ? { allowPublicKeyRetrieval: true }
        : undefined,
  };
}
