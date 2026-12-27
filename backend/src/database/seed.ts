import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../config/database.config';
import { resolveDbType } from './database.constants';
import {
  RbacBootstrapService,
  readBootstrapAdminEnv,
} from './seeders/rbac-bootstrap.service';

async function main(): Promise<void> {
  const logger = new Logger('RbacSeedCLI');
  const dbType = resolveDbType(process.env.DB_TYPE);
  process.env.DB_TYPE = dbType;

  const isCompiledRuntime = __filename.endsWith('.js');
  const dataSource = new DataSource(
    buildDataSourceOptions(process.env, {
      useSourcePaths: !isCompiledRuntime,
      dbTypeOverride: dbType,
    }),
  );

  await dataSource.initialize();
  try {
    const bootstrapAdmin = process.env.ENABLE_ADMIN_BOOTSTRAP === 'true';
    const service = new RbacBootstrapService(dataSource);
    const result = await service.run({
      bootstrapAdmin,
      adminInput: readBootstrapAdminEnv(process.env),
    });

    logger.log(
      `Seed completed: rolesEnsured=${result.rolesEnsured}, adminCreated=${result.adminCreated}, reason=${result.reason}`,
    );
  } finally {
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  }
}

void main().catch((error: unknown) => {
  const logger = new Logger('RbacSeedCLI');
  logger.error(
    error instanceof Error ? error.message : 'RBAC seed failed with unknown error',
  );
  process.exit(1);
});
