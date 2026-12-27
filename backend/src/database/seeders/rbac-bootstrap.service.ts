import { Injectable, Logger } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { DataSource, QueryRunner } from 'typeorm';
import { generateUuid } from '../../common/utils/uuid.util';
import {
  CANONICAL_ROLES,
  SystemRoleCode,
} from '../../modules/users/constants/roles.constant';
import { UserRole } from '../../modules/users/entities/user-role.entity';
import { User } from '../../modules/users/entities/user.entity';
import { resolveDbType, SupportedDbType } from '../database.constants';

export interface BootstrapAdminEnvInput {
  username?: string;
  email?: string;
  password?: string;
  fullName?: string;
  saltRounds?: number;
}

export interface BootstrapResult {
  rolesEnsured: number;
  adminCreated: boolean;
  reason:
    | 'created'
    | 'skipped_existing_system_admin_history'
    | 'skipped_admin_bootstrap_disabled';
}

const USERNAME_REGEX = /^[a-z0-9._-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function readBootstrapAdminEnv(
  env: NodeJS.ProcessEnv = process.env,
): BootstrapAdminEnvInput {
  const parsedRounds = env.BCRYPT_SALT_ROUNDS
    ? Number.parseInt(env.BCRYPT_SALT_ROUNDS, 10)
    : 10;

  return {
    username: env.BOOTSTRAP_ADMIN_USERNAME,
    email: env.BOOTSTRAP_ADMIN_EMAIL,
    password: env.BOOTSTRAP_ADMIN_PASSWORD,
    fullName: env.BOOTSTRAP_ADMIN_FULL_NAME,
    saltRounds: parsedRounds,
  };
}

export function validateBootstrapAdminInput(
  input: BootstrapAdminEnvInput,
): {
  username: string;
  email: string;
  password: string;
  fullName: string;
  saltRounds: number;
} {
  const missing: string[] = [];
  if (!input.username?.trim()) missing.push('BOOTSTRAP_ADMIN_USERNAME');
  if (!input.email?.trim()) missing.push('BOOTSTRAP_ADMIN_EMAIL');
  if (!input.password) missing.push('BOOTSTRAP_ADMIN_PASSWORD');
  if (!input.fullName?.trim()) missing.push('BOOTSTRAP_ADMIN_FULL_NAME');

  if (missing.length > 0) {
    throw new Error(
      `Missing required bootstrap administrator environment variable(s): ${missing.join(', ')}. ` +
        'No default credentials are hardcoded.',
    );
  }

  const username = input.username!.trim().toLowerCase();
  const email = input.email!.trim().toLowerCase();
  const fullName = input.fullName!.trim();
  const password = input.password!;
  const saltRounds = input.saltRounds ?? 10;

  if (username.length < 3 || username.length > 100 || !USERNAME_REGEX.test(username)) {
    throw new Error(
      'Invalid BOOTSTRAP_ADMIN_USERNAME: must be 3-100 characters using only letters, digits, ".", "_", or "-".',
    );
  }

  if (email.length > 255 || !EMAIL_REGEX.test(email)) {
    throw new Error('Invalid BOOTSTRAP_ADMIN_EMAIL format.');
  }

  if (fullName.length < 2 || fullName.length > 150) {
    throw new Error('Invalid BOOTSTRAP_ADMIN_FULL_NAME: must be 2-150 characters.');
  }

  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  if (password.length < 10 || !hasUpper || !hasLower || !hasDigit) {
    throw new Error(
      'Invalid BOOTSTRAP_ADMIN_PASSWORD: must be at least 10 characters and include uppercase, lowercase, and numeric characters.',
    );
  }

  if (!Number.isInteger(saltRounds) || saltRounds < 10 || saltRounds > 14) {
    throw new Error('Invalid BCRYPT_SALT_ROUNDS: must be an integer between 10 and 14.');
  }

  return { username, email, password, fullName, saltRounds };
}

/**
 * Concurrency-safe, idempotent RBAC role seeder & initial SYSTEM_ADMIN bootstrap.
 *
 * Security guarantees:
 * - Never hardcodes credentials and never logs username, email, password, or hash.
 * - Initial Bootstrap creates a SYSTEM_ADMIN ONLY when zero historical assignments
 *   exist in `user_roles` for SYSTEM_ADMIN (including disabled or soft-deleted users).
 * - Uses pessimistic row locking (`SELECT ... FOR UPDATE` on the SYSTEM_ADMIN role row)
 *   to serialize concurrent startups across both MySQL 8.4 and PostgreSQL 17.
 * - Administrative recovery (when an existing SYSTEM_ADMIN is disabled/soft-deleted)
 *   must be performed via a separate, deliberate operator procedure — never automatically here.
 */
@Injectable()
export class RbacBootstrapService {
  private readonly logger = new Logger(RbacBootstrapService.name);

  constructor(private readonly dataSource: DataSource) {}

  async run(options?: {
    bootstrapAdmin?: boolean;
    adminInput?: BootstrapAdminEnvInput;
  }): Promise<BootstrapResult> {
    const dbType = resolveDbType(this.dataSource.options.type);
    const shouldBootstrapAdmin = options?.bootstrapAdmin ?? false;

    // Step 1: Seed canonical roles in standalone auto-committed statements FIRST.
    // Running INSERT IGNORE inside the same transaction as `SELECT ... FOR UPDATE`
    // causes InnoDB S-lock -> X-lock upgrade deadlocks under concurrent startups.
    await this.seedCanonicalRoles(dbType);

    if (!shouldBootstrapAdmin) {
      this.logger.log(
        `RBAC roles ensured (${CANONICAL_ROLES.length}). Initial admin bootstrap skipped (disabled).`,
      );
      return {
        rolesEnsured: CANONICAL_ROLES.length,
        adminCreated: false,
        reason: 'skipped_admin_bootstrap_disabled',
      };
    }

    // Step 2: Acquire a clean exclusive lock (no prior S-lock) in a dedicated transaction.
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const adminRoleId = await this.lockSystemAdminRole(queryRunner, dbType);
      const hasHistoricalAdmin = await this.hasAnySystemAdminHistory(
        queryRunner,
        dbType,
        adminRoleId,
      );

      if (hasHistoricalAdmin) {
        await queryRunner.commitTransaction();
        this.logger.warn(
          'Initial SYSTEM_ADMIN bootstrap skipped: a SYSTEM_ADMIN account history already exists ' +
            '(including active, disabled, or soft-deleted accounts). Use a separate controlled recovery procedure if needed.',
        );
        return {
          rolesEnsured: CANONICAL_ROLES.length,
          adminCreated: false,
          reason: 'skipped_existing_system_admin_history',
        };
      }

      const validated = validateBootstrapAdminInput(
        options?.adminInput ?? readBootstrapAdminEnv(),
      );

      const passwordHash = await bcrypt.hash(
        validated.password,
        validated.saltRounds,
      );

      const userRepo = queryRunner.manager.getRepository(User);
      const userRoleRepo = queryRunner.manager.getRepository(UserRole);

      const adminUser = userRepo.create({
        username: validated.username,
        email: validated.email,
        passwordHash,
        fullName: validated.fullName,
        isActive: true,
        tokenVersion: 0,
      });

      const savedUser = await userRepo.save(adminUser);

      const assignment = userRoleRepo.create({
        userId: savedUser.id,
        roleId: adminRoleId,
      });
      await userRoleRepo.save(assignment);

      await queryRunner.commitTransaction();
      this.logger.log(
        `RBAC roles ensured (${CANONICAL_ROLES.length}). Initial SYSTEM_ADMIN account created.`,
      );

      return {
        rolesEnsured: CANONICAL_ROLES.length,
        adminCreated: true,
        reason: 'created',
      };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private async seedCanonicalRoles(dbType: SupportedDbType): Promise<void> {
    const nowUtc = new Date();

    for (const role of CANONICAL_ROLES) {
      const id = generateUuid();
      if (dbType === 'postgres') {
        await this.dataSource.query(
          `INSERT INTO "roles" ("id", "code", "name", "description", "created_at", "updated_at")
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT ("code") DO NOTHING`,
          [id, role.code, role.name, role.description, nowUtc, nowUtc],
        );
      } else {
        await this.dataSource.query(
          `INSERT IGNORE INTO \`roles\` (\`id\`, \`code\`, \`name\`, \`description\`, \`created_at\`, \`updated_at\`)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [id, role.code, role.name, role.description, nowUtc, nowUtc],
        );
      }
    }
  }

  private async lockSystemAdminRole(
    queryRunner: QueryRunner,
    dbType: SupportedDbType,
  ): Promise<string> {
    const sql =
      dbType === 'postgres'
        ? 'SELECT "id" FROM "roles" WHERE "code" = $1 FOR UPDATE'
        : 'SELECT `id` FROM `roles` WHERE `code` = ? FOR UPDATE';

    const rows = (await queryRunner.query(sql, [
      SystemRoleCode.SYSTEM_ADMIN,
    ])) as Array<{ id?: string }>;

    const roleId = rows[0]?.id;
    if (!roleId) {
      throw new Error(
        `Required role "${SystemRoleCode.SYSTEM_ADMIN}" not found after seeding.`,
      );
    }
    return roleId;
  }

  /**
   * Checks whether ANY user has ever been assigned SYSTEM_ADMIN (active, disabled,
   * or soft-deleted). Uses a locking read on MySQL InnoDB to avoid stale REPEATABLE READ snapshots.
   */
  private async hasAnySystemAdminHistory(
    queryRunner: QueryRunner,
    dbType: SupportedDbType,
    adminRoleId: string,
  ): Promise<boolean> {
    const sql =
      dbType === 'postgres'
        ? 'SELECT "user_id" FROM "user_roles" WHERE "role_id" = $1 LIMIT 1'
        : 'SELECT `user_id` FROM `user_roles` WHERE `role_id` = ? LIMIT 1 FOR UPDATE';

    const rows = (await queryRunner.query(sql, [adminRoleId])) as Array<{
      user_id?: string;
    }>;
    return rows.length > 0;
  }
}
