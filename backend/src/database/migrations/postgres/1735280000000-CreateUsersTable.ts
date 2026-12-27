import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * PostgreSQL 17 initial structural migration for the `users` skeleton table.
 * - Dialect-specific migration kept separate from MySQL migrations.
 * - No authentication columns (password hash, tokens) until Phase 1.
 * - No business seed data.
 * - UUIDv4 stored as VARCHAR(36), UTC timestamps stored as TIMESTAMPTZ(6).
 */
export class CreateUsersTable1735280000000 implements MigrationInterface {
  name = 'CreateUsersTable1735280000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" VARCHAR(36) NOT NULL,
        "email" VARCHAR(255) NOT NULL,
        "full_name" VARCHAR(150) NOT NULL,
        "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
        "created_at" TIMESTAMPTZ(6) NOT NULL,
        "updated_at" TIMESTAMPTZ(6) NOT NULL,
        "deleted_at" TIMESTAMPTZ(6) NULL,
        CONSTRAINT "PK_users_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_users_email" UNIQUE ("email")
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_users_deleted_at" ON "users" ("deleted_at");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS "users";');
  }
}
