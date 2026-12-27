import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * MySQL 8.4 initial structural migration for the `users` skeleton table.
 * - No authentication columns (password hash, tokens) until Phase 1.
 * - No business seed data.
 * - UUIDv4 stored as VARCHAR(36), UTC timestamps stored as DATETIME(6).
 */
export class CreateUsersTable1735280000000 implements MigrationInterface {
  name = 'CreateUsersTable1735280000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`users\` (
        \`id\` VARCHAR(36) NOT NULL,
        \`email\` VARCHAR(255) NOT NULL,
        \`full_name\` VARCHAR(150) NOT NULL,
        \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
        \`created_at\` DATETIME(6) NOT NULL,
        \`updated_at\` DATETIME(6) NOT NULL,
        \`deleted_at\` DATETIME(6) NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_users_email\` (\`email\`),
        INDEX \`IDX_users_deleted_at\` (\`deleted_at\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS `users`;');
  }
}
