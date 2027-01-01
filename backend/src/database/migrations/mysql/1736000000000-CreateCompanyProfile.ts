import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCompanyProfile1736000000000 implements MigrationInterface {
  name = 'CreateCompanyProfile1736000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`company_profiles\` (
        \`id\` varchar(36) NOT NULL,
        \`singleton_key\` varchar(20) NOT NULL DEFAULT 'PRIMARY',
        \`legal_name\` varchar(200) NOT NULL,
        \`display_name\` varchar(150) NOT NULL,
        \`registration_code\` varchar(100) NULL,
        \`industry\` varchar(150) NOT NULL,
        \`sub_industry\` varchar(150) NULL,
        \`business_description\` text NULL,
        \`headquarters_country\` char(2) NOT NULL,
        \`operating_countries\` json NOT NULL,
        \`company_size_band\` varchar(20) NOT NULL,
        \`procurement_model\` varchar(20) NOT NULL,
        \`strategic_priorities\` json NOT NULL,
        \`business_constraints\` json NOT NULL,
        \`revision_number\` int NOT NULL DEFAULT 1,
        \`created_by\` varchar(36) NULL,
        \`updated_by\` varchar(36) NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`deleted_at\` datetime(6) NULL,
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`CHK_company_profiles_size_band\`
          CHECK (\`company_size_band\` IN ('MICRO', 'SMALL', 'MEDIUM', 'LARGE', 'ENTERPRISE', 'UNSPECIFIED')),
        CONSTRAINT \`CHK_company_profiles_procurement_model\`
          CHECK (\`procurement_model\` IN ('CENTRALIZED', 'DECENTRALIZED', 'HYBRID', 'UNSPECIFIED')),
        CONSTRAINT \`CHK_company_profiles_revision_number\` CHECK (\`revision_number\` > 0),
        CONSTRAINT \`FK_company_profiles_created_by\`
          FOREIGN KEY (\`created_by\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`FK_company_profiles_updated_by\`
          FOREIGN KEY (\`updated_by\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL,
        UNIQUE INDEX \`UQ_company_profiles_singleton_key\` (\`singleton_key\`),
        INDEX \`IDX_company_profiles_deleted_at\` (\`deleted_at\`),
        INDEX \`IDX_company_profiles_created_by\` (\`created_by\`),
        INDEX \`IDX_company_profiles_updated_by\` (\`updated_by\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`company_profile_revisions\` (
        \`id\` varchar(36) NOT NULL,
        \`profile_id\` varchar(36) NOT NULL,
        \`revision_number\` int NOT NULL,
        \`action\` varchar(20) NOT NULL,
        \`snapshot\` json NOT NULL,
        \`changed_by\` varchar(36) NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`CHK_company_profile_revisions_number\` CHECK (\`revision_number\` > 0),
        CONSTRAINT \`CHK_company_profile_revisions_action\`
          CHECK (\`action\` IN ('CREATED', 'UPDATED', 'DELETED', 'RESTORED')),
        CONSTRAINT \`FK_company_profile_revisions_profile\`
          FOREIGN KEY (\`profile_id\`) REFERENCES \`company_profiles\`(\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_company_profile_revisions_changed_by\`
          FOREIGN KEY (\`changed_by\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL,
        UNIQUE INDEX \`UQ_company_profile_revisions_profile_number\`
          (\`profile_id\`, \`revision_number\`),
        INDEX \`IDX_company_profile_revisions_created_at\` (\`created_at\`),
        INDEX \`IDX_company_profile_revisions_changed_by\` (\`changed_by\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    throw new Error(
      'Automatic rollback of the Company Profile schema is disabled to prevent data loss. Preserve both tables and use a separately reviewed recovery procedure.',
    );
  }
}
