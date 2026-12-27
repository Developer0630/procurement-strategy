import 'dotenv/config';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../config/database.config';

// Force MySQL dialect before entity decorators evaluate
process.env.DB_TYPE = 'mysql';

const isCompiledRuntime = __filename.endsWith('.js');

export const MysqlDataSource = new DataSource(
  buildDataSourceOptions(
    {
      ...process.env,
      DB_TYPE: 'mysql',
      DB_PORT: process.env.DB_PORT ?? '3307',
    },
    {
      useSourcePaths: !isCompiledRuntime,
      dbTypeOverride: 'mysql',
    },
  ),
);
