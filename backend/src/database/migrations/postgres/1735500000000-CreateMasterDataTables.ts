import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMasterDataTables1735500000000 implements MigrationInterface {
  name = 'CreateMasterDataTables1735500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "item_categories" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "code" varchar(50) NOT NULL,
        "name" varchar(150) NOT NULL,
        "description" text,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_item_categories_code" UNIQUE ("code"),
        CONSTRAINT "PK_item_categories" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "suppliers" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "code" varchar(50) NOT NULL,
        "name" varchar(200) NOT NULL,
        "country" varchar(100) NOT NULL DEFAULT 'Vietnam',
        "is_domestic" boolean NOT NULL DEFAULT true,
        "contact_email" varchar(255),
        "contact_phone" varchar(50),
        "quality_score" numeric(5,2) NOT NULL DEFAULT '0.00',
        "on_time_delivery_rate" numeric(5,2) NOT NULL DEFAULT '0.00',
        "avg_lead_time_days" integer NOT NULL DEFAULT 0,
        "capacity_score" numeric(5,2) NOT NULL DEFAULT '0.00',
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_suppliers_code" UNIQUE ("code"),
        CONSTRAINT "PK_suppliers" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "procurement_items" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "code" varchar(50) NOT NULL,
        "name" varchar(200) NOT NULL,
        "category_id" uuid NOT NULL,
        "unit" varchar(50) NOT NULL DEFAULT 'unit',
        "is_critical_to_production" boolean NOT NULL DEFAULT false,
        "production_impact_score" integer NOT NULL DEFAULT 3,
        "primary_supplier_id" uuid,
        "status" varchar(30) NOT NULL DEFAULT 'ACTIVE',
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_procurement_items_code" UNIQUE ("code"),
        CONSTRAINT "PK_procurement_items" PRIMARY KEY ("id"),
        CONSTRAINT "FK_procurement_items_category" FOREIGN KEY ("category_id") REFERENCES "item_categories"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_procurement_items_supplier" FOREIGN KEY ("primary_supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "item_spend_forecasts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "item_id" uuid NOT NULL,
        "supplier_id" uuid,
        "period" varchar(20) NOT NULL,
        "unit_price" numeric(18,2) NOT NULL DEFAULT '0.00',
        "annual_quantity" numeric(18,2) NOT NULL DEFAULT '0.00',
        "total_spend" numeric(18,2) NOT NULL DEFAULT '0.00',
        "logistics_cost" numeric(18,2) NOT NULL DEFAULT '0.00',
        "forecast_quantity" numeric(18,2) NOT NULL DEFAULT '0.00',
        "currency" varchar(10) NOT NULL DEFAULT 'VND',
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_item_spend_forecasts" PRIMARY KEY ("id"),
        CONSTRAINT "FK_spend_forecasts_item" FOREIGN KEY ("item_id") REFERENCES "procurement_items"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_spend_forecasts_supplier" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "supply_risk_assessments" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "item_id" uuid NOT NULL,
        "supplier_count" integer NOT NULL DEFAULT 1,
        "dependency_rate" numeric(5,2) NOT NULL DEFAULT '100.00',
        "market_volatility_score" integer NOT NULL DEFAULT 3,
        "lead_time_risk_score" integer NOT NULL DEFAULT 3,
        "overall_risk_score" numeric(4,2) NOT NULL DEFAULT '3.00',
        "notes" text,
        "assessed_at" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_supply_risk_assessments" PRIMARY KEY ("id"),
        CONSTRAINT "FK_supply_risks_item" FOREIGN KEY ("item_id") REFERENCES "procurement_items"("id") ON DELETE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "supply_risk_assessments"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "item_spend_forecasts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "procurement_items"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "suppliers"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "item_categories"`);
  }
}