import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCompanyProfile1736000000000 implements MigrationInterface {
  name = 'CreateCompanyProfile1736000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "company_profiles" (
        "id" varchar(36) NOT NULL,
        "singleton_key" varchar(20) NOT NULL DEFAULT 'PRIMARY',
        "legal_name" varchar(200) NOT NULL,
        "display_name" varchar(150) NOT NULL,
        "registration_code" varchar(100),
        "industry" varchar(150) NOT NULL,
        "sub_industry" varchar(150),
        "business_description" text,
        "headquarters_country" char(2) NOT NULL,
        "operating_countries" json NOT NULL,
        "company_size_band" varchar(20) NOT NULL,
        "procurement_model" varchar(20) NOT NULL,
        "strategic_priorities" json NOT NULL,
        "business_constraints" json NOT NULL,
        "revision_number" integer NOT NULL DEFAULT 1,
        "created_by" varchar(36),
        "updated_by" varchar(36),
        "created_at" timestamptz(6) NOT NULL DEFAULT now(),
        "updated_at" timestamptz(6) NOT NULL DEFAULT now(),
        "deleted_at" timestamptz(6),
        CONSTRAINT "PK_company_profiles" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_company_profiles_size_band"
          CHECK ("company_size_band" IN ('MICRO', 'SMALL', 'MEDIUM', 'LARGE', 'ENTERPRISE', 'UNSPECIFIED')),
        CONSTRAINT "CHK_company_profiles_procurement_model"
          CHECK ("procurement_model" IN ('CENTRALIZED', 'DECENTRALIZED', 'HYBRID', 'UNSPECIFIED')),
        CONSTRAINT "CHK_company_profiles_revision_number" CHECK ("revision_number" > 0),
        CONSTRAINT "FK_company_profiles_created_by"
          FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_company_profiles_updated_by"
          FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "UQ_company_profiles_singleton_key" UNIQUE ("singleton_key")
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "IDX_company_profiles_deleted_at" ON "company_profiles" ("deleted_at")',
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_company_profiles_created_by" ON "company_profiles" ("created_by")',
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_company_profiles_updated_by" ON "company_profiles" ("updated_by")',
    );

    await queryRunner.query(`
      CREATE TABLE "company_profile_revisions" (
        "id" varchar(36) NOT NULL,
        "profile_id" varchar(36) NOT NULL,
        "revision_number" integer NOT NULL,
        "action" varchar(20) NOT NULL,
        "snapshot" json NOT NULL,
        "changed_by" varchar(36),
        "created_at" timestamptz(6) NOT NULL DEFAULT now(),
        CONSTRAINT "PK_company_profile_revisions" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_company_profile_revisions_number" CHECK ("revision_number" > 0),
        CONSTRAINT "CHK_company_profile_revisions_action"
          CHECK ("action" IN ('CREATED', 'UPDATED', 'DELETED', 'RESTORED')),
        CONSTRAINT "FK_company_profile_revisions_profile"
          FOREIGN KEY ("profile_id") REFERENCES "company_profiles"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_company_profile_revisions_changed_by"
          FOREIGN KEY ("changed_by") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "UQ_company_profile_revisions_profile_number"
          UNIQUE ("profile_id", "revision_number")
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "IDX_company_profile_revisions_created_at" ON "company_profile_revisions" ("created_at")',
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_company_profile_revisions_changed_by" ON "company_profile_revisions" ("changed_by")',
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    throw new Error(
      'Automatic rollback of the Company Profile schema is disabled to prevent data loss. Preserve both tables and use a separately reviewed recovery procedure.',
    );
  }
}
