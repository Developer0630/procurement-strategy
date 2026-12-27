import 'dotenv/config';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../config/database.config';

// Force PostgreSQL dialect before entity decorators evaluate
process.env.DB_TYPE = 'postgres';

const isCompiledRuntime = __filename.endsWith('.js');

export const PostgresDataSource = new DataSource(
  buildDataSourceOptions(
    {
      ...process.env,
      DB_TYPE: 'postgres',
      DB_PORT: process.env.DB_PORT ?? '5433',
    },
    {
      useSourcePaths: !isCompiledRuntime,
      dbTypeOverride: 'postgres',
    },
  ),
);
