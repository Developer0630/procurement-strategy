import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * PostgreSQL 17 additive migration for Phase 1 Auth, RBAC, and Audit Logging.
 * - Does NOT modify Phase 0 migration (CreateUsersTable1735280000000).
 * - Fails fast if `users` already contains rows before adding NOT NULL columns
 *   (never creates default passwords, never deletes or overwrites data).
 * - Uses ON DELETE RESTRICT on `user_roles` to protect soft-delete-only user
 *   history so Initial Bootstrap can detect any prior SYSTEM_ADMIN account.
 */
export class AddAuthRbacAuditTables1735300000000 implements MigrationInterface {
  name = 'AddAuthRbacAuditTables1735300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const countRows = (await queryRunner.query(
      'SELECT COUNT(*) AS cnt FROM "users";',
    )) as Array<{ cnt?: string | number; CNT?: string | number }>;
    const existingUsersCount = Number(
      countRows[0]?.cnt ?? countRows[0]?.CNT ?? 0,
    );

    if (existingUsersCount > 0) {
      throw new Error(
        `Migration AddAuthRbacAuditTables1735300000000 aborted: table "users" already contains ${existingUsersCount} existing row(s). ` +
          'Refusing to add NOT NULL columns ("username", "password_hash") using default passwords or to overwrite/delete existing records. ' +
          'Explicitly inspect and backfill legacy records before re-running this migration.',
      );
    }

    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN "username" VARCHAR(100) NOT NULL,
        ADD COLUMN "password_hash" VARCHAR(255) NOT NULL,
        ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 0,
        ADD CONSTRAINT "UQ_users_username" UNIQUE ("username");
    `);

    await queryRunner.query(`
      CREATE TABLE "roles" (
        "id" VARCHAR(36) NOT NULL,
        "code" VARCHAR(64) NOT NULL,
        "name" VARCHAR(120) NOT NULL,
        "description" VARCHAR(500) NULL,
        "created_at" TIMESTAMPTZ(6) NOT NULL,
        "updated_at" TIMESTAMPTZ(6) NOT NULL,
        CONSTRAINT "PK_roles_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_roles_code" UNIQUE ("code")
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "user_roles" (
        "user_id" VARCHAR(36) NOT NULL,
        "role_id" VARCHAR(36) NOT NULL,
        "created_at" TIMESTAMPTZ(6) NOT NULL,
        CONSTRAINT "PK_user_roles" PRIMARY KEY ("user_id", "role_id"),
        CONSTRAINT "FK_user_roles_user_id"
          FOREIGN KEY ("user_id") REFERENCES "users" ("id")
          ON DELETE RESTRICT ON UPDATE CASCADE,
        CONSTRAINT "FK_user_roles_role_id"
          FOREIGN KEY ("role_id") REFERENCES "roles" ("id")
          ON DELETE RESTRICT ON UPDATE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_user_roles_role_id" ON "user_roles" ("role_id");
    `);

    await queryRunner.query(`
      CREATE TABLE "audit_logs" (
        "id" VARCHAR(36) NOT NULL,
        "user_id" VARCHAR(36) NULL,
        "action" VARCHAR(64) NOT NULL,
        "entity_type" VARCHAR(64) NULL,
        "entity_id" VARCHAR(36) NULL,
        "details" TEXT NULL,
        "ip_address" VARCHAR(45) NULL,
        "user_agent" VARCHAR(512) NULL,
        "created_at" TIMESTAMPTZ(6) NOT NULL,
        CONSTRAINT "PK_audit_logs_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_audit_logs_user_id"
          FOREIGN KEY ("user_id") REFERENCES "users" ("id")
          ON DELETE SET NULL ON UPDATE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_audit_logs_user_id" ON "audit_logs" ("user_id");
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_audit_logs_action" ON "audit_logs" ("action");
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_audit_logs_created_at" ON "audit_logs" ("created_at");
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_audit_logs_entity" ON "audit_logs" ("entity_type", "entity_id");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const tablesToCheck = ['audit_logs', 'user_roles', 'roles', 'users'];
    const nonEmpty: string[] = [];

    for (const table of tablesToCheck) {
      const rows = (await queryRunner.query(
        `SELECT COUNT(*) AS cnt FROM "${table}";`,
      )) as Array<{ cnt?: string | number; CNT?: string | number }>;
      const count = Number(rows[0]?.cnt ?? rows[0]?.CNT ?? 0);
      if (count > 0) {
        nonEmpty.push(`${table} (${count} row(s))`);
      }
    }

    if (nonEmpty.length > 0) {
      throw new Error(
        `Rollback of AddAuthRbacAuditTables1735300000000 aborted: existing data found in ${nonEmpty.join(', ')}. ` +
          'Refusing to drop authentication, RBAC, or audit data. ' +
          'Back up and explicitly handle existing records before reverting this migration.',
      );
    }

    await queryRunner.query('DROP TABLE IF EXISTS "audit_logs";');
    await queryRunner.query('DROP TABLE IF EXISTS "user_roles";');
    await queryRunner.query('DROP TABLE IF EXISTS "roles";');
    await queryRunner.query(`
      ALTER TABLE "users"
        DROP CONSTRAINT IF EXISTS "UQ_users_username",
        DROP COLUMN IF EXISTS "token_version",
        DROP COLUMN IF EXISTS "password_hash",
        DROP COLUMN IF EXISTS "username";
    `);
  }
}
