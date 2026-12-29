import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMasterDataTables1735500000000 implements MigrationInterface {
  name = 'CreateMasterDataTables1735500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`item_categories\` (
        \`id\` varchar(36) NOT NULL,
        \`code\` varchar(50) NOT NULL,
        \`name\` varchar(150) NOT NULL,
        \`description\` text NULL,
        \`is_active\` tinyint NOT NULL DEFAULT 1,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_item_categories_code\` (\`code\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`suppliers\` (
        \`id\` varchar(36) NOT NULL,
        \`code\` varchar(50) NOT NULL,
        \`name\` varchar(200) NOT NULL,
        \`country\` varchar(100) NOT NULL DEFAULT 'Vietnam',
        \`is_domestic\` tinyint NOT NULL DEFAULT 1,
        \`contact_email\` varchar(255) NULL,
        \`contact_phone\` varchar(50) NULL,
        \`quality_score\` decimal(5,2) NOT NULL DEFAULT '0.00',
        \`on_time_delivery_rate\` decimal(5,2) NOT NULL DEFAULT '0.00',
        \`avg_lead_time_days\` int NOT NULL DEFAULT 0,
        \`capacity_score\` decimal(5,2) NOT NULL DEFAULT '0.00',
        \`is_active\` tinyint NOT NULL DEFAULT 1,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_suppliers_code\` (\`code\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`procurement_items\` (
        \`id\` varchar(36) NOT NULL,
        \`code\` varchar(50) NOT NULL,
        \`name\` varchar(200) NOT NULL,
        \`category_id\` varchar(36) NOT NULL,
        \`unit\` varchar(50) NOT NULL DEFAULT 'unit',
        \`is_critical_to_production\` tinyint NOT NULL DEFAULT 0,
        \`production_impact_score\` int NOT NULL DEFAULT 3,
        \`primary_supplier_id\` varchar(36) NULL,
        \`status\` varchar(30) NOT NULL DEFAULT 'ACTIVE',
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_procurement_items_code\` (\`code\`),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`FK_procurement_items_category\` FOREIGN KEY (\`category_id\`) REFERENCES \`item_categories\`(\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_procurement_items_supplier\` FOREIGN KEY (\`primary_supplier_id\`) REFERENCES \`suppliers\`(\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`item_spend_forecasts\` (
        \`id\` varchar(36) NOT NULL,
        \`item_id\` varchar(36) NOT NULL,
        \`supplier_id\` varchar(36) NULL,
        \`period\` varchar(20) NOT NULL,
        \`unit_price\` decimal(18,2) NOT NULL DEFAULT '0.00',
        \`annual_quantity\` decimal(18,2) NOT NULL DEFAULT '0.00',
        \`total_spend\` decimal(18,2) NOT NULL DEFAULT '0.00',
        \`logistics_cost\` decimal(18,2) NOT NULL DEFAULT '0.00',
        \`forecast_quantity\` decimal(18,2) NOT NULL DEFAULT '0.00',
        \`currency\` varchar(10) NOT NULL DEFAULT 'VND',
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`FK_spend_forecasts_item\` FOREIGN KEY (\`item_id\`) REFERENCES \`procurement_items\`(\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_spend_forecasts_supplier\` FOREIGN KEY (\`supplier_id\`) REFERENCES \`suppliers\`(\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`supply_risk_assessments\` (
        \`id\` varchar(36) NOT NULL,
        \`item_id\` varchar(36) NOT NULL,
        \`supplier_count\` int NOT NULL DEFAULT 1,
        \`dependency_rate\` decimal(5,2) NOT NULL DEFAULT '100.00',
        \`market_volatility_score\` int NOT NULL DEFAULT 3,
        \`lead_time_risk_score\` int NOT NULL DEFAULT 3,
        \`overall_risk_score\` decimal(4,2) NOT NULL DEFAULT '3.00',
        \`notes\` text NULL,
        \`assessed_at\` timestamp NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`FK_supply_risks_item\` FOREIGN KEY (\`item_id\`) REFERENCES \`procurement_items\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`supply_risk_assessments\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`item_spend_forecasts\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`procurement_items\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`suppliers\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`item_categories\``);
  }
}