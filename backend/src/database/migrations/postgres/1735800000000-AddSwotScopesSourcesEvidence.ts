import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSwotScopesSourcesEvidence1735800000000
  implements MigrationInterface
{
  name = 'AddSwotScopesSourcesEvidence1735800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "swot_analyses"
        ADD COLUMN "scope" varchar(20) NOT NULL DEFAULT 'COMPANY_WIDE',
        ADD COLUMN "item_id" uuid,
        ADD CONSTRAINT "CHK_swot_scope_item"
          CHECK (
            ("scope" = 'COMPANY_WIDE' AND "item_id" IS NULL) OR
            ("scope" = 'PRODUCT' AND "item_id" IS NOT NULL)
          ),
        ADD CONSTRAINT "FK_swot_analysis_item"
          FOREIGN KEY ("item_id") REFERENCES "procurement_items"("id")
          ON DELETE RESTRICT
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_swot_scope_period_created"
        ON "swot_analyses" ("scope", "period", "created_at")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_swot_item_period_created"
        ON "swot_analyses" ("item_id", "period", "created_at")
    `);

    await queryRunner.query(`
      CREATE TABLE "sources" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "source_type" varchar(40) NOT NULL,
        "title" varchar(200) NOT NULL,
        "publisher" varchar(255),
        "publication_date" date,
        "url" varchar(2048),
        "reference_code" varchar(120),
        "supplier_id" uuid,
        "captured_at" TIMESTAMP(6),
        "created_by" varchar(36),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "archived_at" TIMESTAMP,
        CONSTRAINT "PK_sources" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_sources_type"
          CHECK ("source_type" IN (
            'INTERNAL_DOCUMENT', 'MARKET_REPORT', 'WEBSITE',
            'SUPPLIER_REPORT', 'EXTERNAL_RESEARCH', 'OTHER'
          )),
        CONSTRAINT "FK_sources_supplier"
          FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id")
          ON DELETE SET NULL,
        CONSTRAINT "FK_sources_creator"
          FOREIGN KEY ("created_by") REFERENCES "users"("id")
          ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_sources_type_publication"
        ON "sources" ("source_type", "publication_date")
    `);
    await queryRunner.query('CREATE INDEX "IDX_sources_supplier" ON "sources" ("supplier_id")');
    await queryRunner.query('CREATE INDEX "IDX_sources_archived_at" ON "sources" ("archived_at")');

    await queryRunner.query(`
      CREATE TABLE "swot_factors" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "swot_analysis_id" uuid NOT NULL,
        "quadrant" varchar(20) NOT NULL,
        "content" text NOT NULL,
        "sort_order" integer NOT NULL,
        "origin" varchar(30) NOT NULL,
        "provenance" json,
        "created_by" varchar(36),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_swot_factors" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_swot_factors_quadrant"
          CHECK ("quadrant" IN ('STRENGTHS', 'WEAKNESSES', 'OPPORTUNITIES', 'THREATS')),
        CONSTRAINT "CHK_swot_factors_origin"
          CHECK ("origin" IN ('RULE_GENERATED', 'USER_ENTERED', 'LEGACY_UNATTRIBUTED')),
        CONSTRAINT "CHK_swot_factors_sort_order" CHECK ("sort_order" >= 0),
        CONSTRAINT "FK_swot_factors_report"
          FOREIGN KEY ("swot_analysis_id") REFERENCES "swot_analyses"("id")
          ON DELETE RESTRICT,
        CONSTRAINT "FK_swot_factors_creator"
          FOREIGN KEY ("created_by") REFERENCES "users"("id")
          ON DELETE SET NULL,
        CONSTRAINT "UQ_swot_factors_report_quadrant_order"
          UNIQUE ("swot_analysis_id", "quadrant", "sort_order")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "swot_evidence" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "factor_id" uuid NOT NULL,
        "source_id" uuid NOT NULL,
        "excerpt" text NOT NULL,
        "locator" varchar(500),
        "evidence_fingerprint" char(64) NOT NULL,
        "created_by" varchar(36) NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_swot_evidence" PRIMARY KEY ("id"),
        CONSTRAINT "FK_swot_evidence_factor"
          FOREIGN KEY ("factor_id") REFERENCES "swot_factors"("id")
          ON DELETE RESTRICT,
        CONSTRAINT "FK_swot_evidence_source"
          FOREIGN KEY ("source_id") REFERENCES "sources"("id")
          ON DELETE RESTRICT,
        CONSTRAINT "FK_swot_evidence_creator"
          FOREIGN KEY ("created_by") REFERENCES "users"("id")
          ON DELETE RESTRICT,
        CONSTRAINT "UQ_swot_evidence_fingerprint"
          UNIQUE ("factor_id", "source_id", "evidence_fingerprint")
      )
    `);
    await queryRunner.query('CREATE INDEX "IDX_swot_evidence_source" ON "swot_evidence" ("source_id")');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const [{ sourceCount }] = await queryRunner.query('SELECT COUNT(*) AS "sourceCount" FROM "sources"');
    const [{ productReportCount }] = await queryRunner.query(
      `SELECT COUNT(*) AS "productReportCount" FROM "swot_analyses" WHERE "scope" = 'PRODUCT'`,
    );
    const [{ generatedFactorCount }] = await queryRunner.query(
      `SELECT COUNT(*) AS "generatedFactorCount" FROM "swot_factors" WHERE "origin" <> 'LEGACY_UNATTRIBUTED'`,
    );
    if (
      Number(sourceCount) > 0 ||
      Number(productReportCount) > 0 ||
      Number(generatedFactorCount) > 0
    ) {
      throw new Error(
        'Refusing to revert MD-08 schema while source, product SWOT, or generated factor data exists.',
      );
    }

    await queryRunner.query('DROP TABLE "swot_evidence"');
    await queryRunner.query('DROP TABLE "swot_factors"');
    await queryRunner.query('DROP TABLE "sources"');
    await queryRunner.query(`
      ALTER TABLE "swot_analyses"
        DROP CONSTRAINT "FK_swot_analysis_item",
        DROP CONSTRAINT "CHK_swot_scope_item",
        DROP COLUMN "item_id",
        DROP COLUMN "scope"
    `);
  }
}
