import { buildDataSourceOptions } from './database.config';
import {
  getDateTimeColumnType,
  MONEY_COLUMN_OPTIONS,
  resolveDbType,
} from '../database/database.constants';

describe('database.config', () => {
  const baseEnv = {
    DB_HOST: '127.0.0.1',
    DB_USERNAME: 'procurement_app',
    DB_PASSWORD: 'test-password-placeholder',
    DB_DATABASE: 'procurement_strategy',
    DB_LOGGING: 'false',
    DB_SSL: 'false',
  };

  it('resolves supported database dialects strictly', () => {
    expect(resolveDbType('mysql')).toBe('mysql');
    expect(resolveDbType('POSTGRES')).toBe('postgres');
    expect(resolveDbType(undefined)).toBe('mysql');
    expect(() => resolveDbType('sqlite')).toThrow(/Unsupported DB_TYPE/);
    expect(() => resolveDbType('memory')).toThrow(/Unsupported DB_TYPE/);
  });

  it('builds MySQL 8.4 options with synchronize disabled and UTC timezone', () => {
    const opts = buildDataSourceOptions({
      ...baseEnv,
      DB_TYPE: 'mysql',
      DB_PORT: '3307',
      DB_ALLOW_PUBLIC_KEY_RETRIEVAL: 'true',
    });

    expect(opts.type).toBe('mysql');
    expect(opts.synchronize).toBe(false);
    expect(opts.migrationsRun).toBe(false);
    if (opts.type === 'mysql') {
      expect(opts.port).toBe(3307);
      expect(opts.charset).toBe('utf8mb4');
      expect(opts.timezone).toBe('Z');
      expect(opts.extra).toEqual({ allowPublicKeyRetrieval: true });
    }
  });

  it('builds PostgreSQL 17 options with synchronize disabled and UTC session', () => {
    const opts = buildDataSourceOptions({
      ...baseEnv,
      DB_TYPE: 'postgres',
      DB_PORT: '5433',
    });

    expect(opts.type).toBe('postgres');
    expect(opts.synchronize).toBe(false);
    expect(opts.migrationsRun).toBe(false);
    if (opts.type === 'postgres') {
      expect(opts.port).toBe(5433);
      expect(opts.extra).toEqual({ options: '-c timezone=UTC' });
    }
  });

  it('throws when required database credentials are missing', () => {
    expect(() =>
      buildDataSourceOptions({
        DB_TYPE: 'mysql',
        DB_HOST: '127.0.0.1',
      }),
    ).toThrow(/Missing required database environment variable/);
  });

  it('selects portable datetime and DECIMAL money column definitions', () => {
    expect(getDateTimeColumnType('mysql')).toBe('datetime');
    expect(getDateTimeColumnType('postgres')).toBe('timestamptz');
    expect(MONEY_COLUMN_OPTIONS).toEqual({
      type: 'decimal',
      precision: 18,
      scale: 2,
    });
  });

  it('parses Render-style PostgreSQL DATABASE_URL and respects DB_SSL_REJECT_UNAUTHORIZED', () => {
    const opts = buildDataSourceOptions({
      DATABASE_URL:
        'postgresql://render_user:s%40cretPass@dpg-abc123.oregon-postgres.render.com:5432/procurefit_prod',
      DB_TYPE: 'postgres',
      DB_SSL: 'true',
      DB_SSL_REJECT_UNAUTHORIZED: 'false',
    });

    expect(opts.type).toBe('postgres');
    expect(opts.synchronize).toBe(false);
    if (opts.type === 'postgres') {
      expect(opts.host).toBe('dpg-abc123.oregon-postgres.render.com');
      expect(opts.port).toBe(5432);
      expect(opts.username).toBe('render_user');
      expect(opts.password).toBe('s@cretPass');
      expect(opts.database).toBe('procurefit_prod');
      expect(opts.ssl).toEqual({ rejectUnauthorized: false });
      expect(opts.extra).toEqual({ options: '-c timezone=UTC' });
    }
  });
});
