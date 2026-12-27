import 'dotenv/config';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../config/database.config';
import { resolveDbType } from './database.constants';

const dbType = resolveDbType(process.env.DB_TYPE);
process.env.DB_TYPE = dbType;

const isCompiledRuntime = __filename.endsWith('.js');

export const AppDataSource = new DataSource(
  buildDataSourceOptions(process.env, {
    useSourcePaths: !isCompiledRuntime,
    dbTypeOverride: dbType,
  }),
);
