import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../src/config/database.config';
import { RbacBootstrapService } from '../src/database/seeders/rbac-bootstrap.service';
import {
  ALL_SYSTEM_ROLE_CODES,
  SystemRoleCode,
} from '../src/modules/users/constants/roles.constant';
import { Role } from '../src/modules/users/entities/role.entity';
import { UserRole } from '../src/modules/users/entities/user-role.entity';
import { User } from '../src/modules/users/entities/user.entity';

/**
 * Real-database integration tests for Task 2 (MySQL 8.4 & PostgreSQL 17).
 * Uses an ephemeral empty schema/database during verification and cleans up all
 * synthetic test rows in afterAll.
 */
describe('RbacBootstrapService (e2e - real DB)', () => {
  let dataSource: DataSource;
  let bootstrapService: RbacBootstrapService;

  const syntheticAdmin = {
    username: 'bootstrap_e2e_admin',
    email: 'bootstrap-e2e@example.invalid',
    password: 'E2eBootstrapPassword1',
    fullName: 'E2E Bootstrap Admin',
    saltRounds: 10,
  };

  async function cleanRbacTables(): Promise<void> {
    await dataSource.getRepository(UserRole).createQueryBuilder().delete().execute();
    await dataSource.getRepository(Role).createQueryBuilder().delete().execute();
    await dataSource.getRepository(User).createQueryBuilder().delete().execute();
  }

  beforeAll(async () => {
    dataSource = new DataSource(
      buildDataSourceOptions(process.env, { useSourcePaths: true }),
    );
    await dataSource.initialize();
    bootstrapService = new RbacBootstrapService(dataSource);
  });

  beforeEach(async () => {
    await cleanRbacTables();
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await cleanRbacTables();
      await dataSource.destroy();
    }
  });

  it('seeds all 4 canonical roles idempotently', async () => {
    const first = await bootstrapService.run({ bootstrapAdmin: false });
    const second = await bootstrapService.run({ bootstrapAdmin: false });

    expect(first.rolesEnsured).toBe(4);
    expect(second.rolesEnsured).toBe(4);
    expect(first.adminCreated).toBe(false);
    expect(second.adminCreated).toBe(false);

    const roles = await dataSource.getRepository(Role).find();
    expect(roles).toHaveLength(4);
    expect(roles.map((r) => r.code).sort()).toEqual(
      [...ALL_SYSTEM_ROLE_CODES].sort(),
    );
  });

  it('bootstraps initial SYSTEM_ADMIN with bcrypt hash and skips on re-run', async () => {
    const first = await bootstrapService.run({
      bootstrapAdmin: true,
      adminInput: syntheticAdmin,
    });
    expect(first.adminCreated).toBe(true);
    expect(first.reason).toBe('created');

    const stored = await dataSource
      .getRepository(User)
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.username = :username', { username: syntheticAdmin.username })
      .getOneOrFail();

    expect(stored.isActive).toBe(true);
    expect(stored.passwordHash).not.toBe(syntheticAdmin.password);
    expect(
      await bcrypt.compare(syntheticAdmin.password, stored.passwordHash),
    ).toBe(true);

    const second = await bootstrapService.run({
      bootstrapAdmin: true,
      adminInput: {
        ...syntheticAdmin,
        username: 'second_admin_attempt',
        email: 'second-attempt@example.invalid',
      },
    });
    expect(second.adminCreated).toBe(false);
    expect(second.reason).toBe('skipped_existing_system_admin_history');

    const userCount = await dataSource.getRepository(User).count();
    expect(userCount).toBe(1);
  });

  it('does NOT auto-create a new admin when existing SYSTEM_ADMIN is disabled', async () => {
    await bootstrapService.run({
      bootstrapAdmin: true,
      adminInput: syntheticAdmin,
    });

    await dataSource
      .getRepository(User)
      .update({ username: syntheticAdmin.username }, { isActive: false });

    const rerun = await bootstrapService.run({
      bootstrapAdmin: true,
      adminInput: {
        ...syntheticAdmin,
        username: 'replacement_after_disable',
        email: 'replacement-disable@example.invalid',
      },
    });

    expect(rerun.adminCreated).toBe(false);
    expect(rerun.reason).toBe('skipped_existing_system_admin_history');
    expect(await dataSource.getRepository(User).count()).toBe(1);
  });

  it('does NOT auto-create a new admin when existing SYSTEM_ADMIN is soft-deleted', async () => {
    await bootstrapService.run({
      bootstrapAdmin: true,
      adminInput: syntheticAdmin,
    });

    await dataSource
      .getRepository(User)
      .softDelete({ username: syntheticAdmin.username });

    const rerun = await bootstrapService.run({
      bootstrapAdmin: true,
      adminInput: {
        ...syntheticAdmin,
        username: 'replacement_after_soft_delete',
        email: 'replacement-softdelete@example.invalid',
      },
    });

    expect(rerun.adminCreated).toBe(false);
    expect(rerun.reason).toBe('skipped_existing_system_admin_history');

    const totalUsersIncludingDeleted = await dataSource
      .getRepository(User)
      .count({ withDeleted: true });
    expect(totalUsersIncludingDeleted).toBe(1);

    const adminRole = await dataSource
      .getRepository(Role)
      .findOneByOrFail({ code: SystemRoleCode.SYSTEM_ADMIN });
    const adminHistoryCount = await dataSource
      .getRepository(UserRole)
      .count({ where: { roleId: adminRole.id } });
    expect(adminHistoryCount).toBe(1);
  });

  it('creates exactly ONE SYSTEM_ADMIN under concurrent bootstrap invocations', async () => {
    // Seed roles first, then race 3 concurrent admin bootstrap attempts
    await bootstrapService.run({ bootstrapAdmin: false });

    const results = await Promise.allSettled([
      bootstrapService.run({
        bootstrapAdmin: true,
        adminInput: {
          ...syntheticAdmin,
          username: 'concurrent_admin_1',
          email: 'concurrent-1@example.invalid',
        },
      }),
      bootstrapService.run({
        bootstrapAdmin: true,
        adminInput: {
          ...syntheticAdmin,
          username: 'concurrent_admin_2',
          email: 'concurrent-2@example.invalid',
        },
      }),
      bootstrapService.run({
        bootstrapAdmin: true,
        adminInput: {
          ...syntheticAdmin,
          username: 'concurrent_admin_3',
          email: 'concurrent-3@example.invalid',
        },
      }),
    ]);

    const rejected = results.filter((r) => r.status === 'rejected');
    expect(rejected).toHaveLength(0);

    const fulfilled = results
      .filter((r): r is PromiseFulfilledResult<Awaited<ReturnType<RbacBootstrapService['run']>>> => r.status === 'fulfilled')
      .map((r) => r.value);

    const createdCount = fulfilled.filter((r) => r.adminCreated).length;
    const skippedCount = fulfilled.filter(
      (r) => !r.adminCreated && r.reason === 'skipped_existing_system_admin_history',
    ).length;

    expect(createdCount).toBe(1);
    expect(skippedCount).toBe(2);

    const adminRole = await dataSource
      .getRepository(Role)
      .findOneByOrFail({ code: SystemRoleCode.SYSTEM_ADMIN });
    const totalAdmins = await dataSource
      .getRepository(UserRole)
      .count({ where: { roleId: adminRole.id } });
    expect(totalAdmins).toBe(1);
  });
});
