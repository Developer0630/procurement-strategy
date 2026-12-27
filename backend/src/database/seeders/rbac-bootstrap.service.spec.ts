import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import {
  RbacBootstrapService,
  validateBootstrapAdminInput,
} from './rbac-bootstrap.service';
import { CANONICAL_ROLES } from '../../modules/users/constants/roles.constant';
import { UserRole } from '../../modules/users/entities/user-role.entity';
import { User } from '../../modules/users/entities/user.entity';

describe('RbacBootstrapService (unit)', () => {
  const validAdminInput = {
    username: 'Root.Admin',
    email: 'Admin@Example.Invalid',
    password: 'StrongPassword123',
    fullName: 'Initial System Admin',
    saltRounds: 10,
  };

  function createMockDataSource(options: {
    dbType: 'mysql' | 'postgres';
    existingHistoryRows?: Array<{ user_id: string }>;
  }) {
    const savedUsers: unknown[] = [];
    const savedAssignments: unknown[] = [];
    const executedSql: string[] = [];

    const userRepo = {
      create: jest.fn((data: unknown) => data),
      save: jest.fn(async (data: Record<string, unknown>) => {
        const saved = { id: 'generated-user-id', ...data };
        savedUsers.push(saved);
        return saved;
      }),
    };
    const userRoleRepo = {
      create: jest.fn((data: unknown) => data),
      save: jest.fn(async (data: unknown) => {
        savedAssignments.push(data);
        return data;
      }),
    };

    const queryRunner = {
      isTransactionActive: false,
      connect: jest.fn(async () => undefined),
      startTransaction: jest.fn(async () => {
        queryRunner.isTransactionActive = true;
      }),
      commitTransaction: jest.fn(async () => {
        queryRunner.isTransactionActive = false;
      }),
      rollbackTransaction: jest.fn(async () => {
        queryRunner.isTransactionActive = false;
      }),
      release: jest.fn(async () => undefined),
      query: jest.fn(async (sql: string) => {
        executedSql.push(sql);
        if (sql.includes('FROM "roles"') || sql.includes('FROM `roles`')) {
          return [{ id: 'admin-role-id' }];
        }
        if (sql.includes('FROM "user_roles"') || sql.includes('FROM `user_roles`')) {
          return options.existingHistoryRows ?? [];
        }
        return [];
      }),
      manager: {
        getRepository: jest.fn((entity: unknown) => {
          if (entity === User) return userRepo;
          if (entity === UserRole) return userRoleRepo;
          throw new Error('Unexpected repository');
        }),
      },
    };

    const dataSource = {
      options: { type: options.dbType },
      query: jest.fn(async (sql: string) => {
        executedSql.push(sql);
        return [];
      }),
      createQueryRunner: jest.fn(() => queryRunner),
    } as unknown as DataSource;

    return {
      dataSource,
      queryRunner,
      savedUsers,
      savedAssignments,
      executedSql,
    };
  }

  it('validates and normalizes bootstrap administrator env input', () => {
    const validated = validateBootstrapAdminInput(validAdminInput);
    expect(validated.username).toBe('root.admin');
    expect(validated.email).toBe('admin@example.invalid');
    expect(validated.password).toBe('StrongPassword123');
    expect(validated.saltRounds).toBe(10);
  });

  it('rejects missing or weak bootstrap credentials without defaults', () => {
    expect(() => validateBootstrapAdminInput({})).toThrow(
      /Missing required bootstrap administrator environment variable/,
    );
    expect(() =>
      validateBootstrapAdminInput({ ...validAdminInput, password: 'weak' }),
    ).toThrow(/at least 10 characters/);
  });

  it('seeds 4 canonical roles and skips admin creation when bootstrapAdmin is false', async () => {
    const mock = createMockDataSource({ dbType: 'postgres' });
    const service = new RbacBootstrapService(mock.dataSource);

    const result = await service.run({ bootstrapAdmin: false });

    expect(result).toEqual({
      rolesEnsured: CANONICAL_ROLES.length,
      adminCreated: false,
      reason: 'skipped_admin_bootstrap_disabled',
    });
    expect(mock.savedUsers).toHaveLength(0);
    expect(mock.queryRunner.startTransaction).not.toHaveBeenCalled();
    const insertCount = mock.executedSql.filter((s) =>
      s.includes('ON CONFLICT ("code") DO NOTHING'),
    ).length;
    expect(insertCount).toBe(4);
  });

  it('creates initial SYSTEM_ADMIN with bcrypt hash when no history exists (MySQL locking reads)', async () => {
    const mock = createMockDataSource({
      dbType: 'mysql',
      existingHistoryRows: [],
    });
    const service = new RbacBootstrapService(mock.dataSource);

    const result = await service.run({
      bootstrapAdmin: true,
      adminInput: validAdminInput,
    });

    expect(result.adminCreated).toBe(true);
    expect(result.reason).toBe('created');
    expect(mock.savedUsers).toHaveLength(1);
    expect(mock.savedAssignments).toEqual([
      { userId: 'generated-user-id', roleId: 'admin-role-id' },
    ]);

    const createdUser = mock.savedUsers[0] as { passwordHash: string };
    expect(createdUser.passwordHash).not.toBe(validAdminInput.password);
    expect(
      await bcrypt.compare(validAdminInput.password, createdUser.passwordHash),
    ).toBe(true);

    expect(
      mock.executedSql.some((s) =>
        s.includes('SELECT `id` FROM `roles` WHERE `code` = ? FOR UPDATE'),
      ),
    ).toBe(true);
    expect(
      mock.executedSql.some((s) =>
        s.includes('FROM `user_roles` WHERE `role_id` = ? LIMIT 1 FOR UPDATE'),
      ),
    ).toBe(true);
  });

  it('skips creating a new admin when any SYSTEM_ADMIN history exists', async () => {
    const mock = createMockDataSource({
      dbType: 'postgres',
      existingHistoryRows: [{ user_id: 'prior-disabled-or-deleted-admin' }],
    });
    const service = new RbacBootstrapService(mock.dataSource);

    const result = await service.run({
      bootstrapAdmin: true,
      adminInput: validAdminInput,
    });

    expect(result).toEqual({
      rolesEnsured: 4,
      adminCreated: false,
      reason: 'skipped_existing_system_admin_history',
    });
    expect(mock.savedUsers).toHaveLength(0);
    expect(mock.savedAssignments).toHaveLength(0);
    expect(mock.queryRunner.commitTransaction).toHaveBeenCalledTimes(1);
  });
});
