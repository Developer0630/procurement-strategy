import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateStrategyTables1735600000000 implements MigrationInterface {
  name = 'CreateStrategyTables1735600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`swot_analyses\` (
        \`id\` varchar(36) NOT NULL,
        \`title\` varchar(200) NOT NULL,
        \`period\` varchar(30) NOT NULL DEFAULT '2026-Q4',
        \`strengths\` json NOT NULL,
        \`weaknesses\` json NOT NULL,
        \`opportunities\` json NOT NULL,
        \`threats\` json NOT NULL,
        \`metrics_snapshot\` json NULL,
        \`notes\` text NULL,
        \`created_by\` varchar(36) NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`kraljic_classifications\` (
        \`id\` varchar(36) NOT NULL,
        \`item_id\` varchar(36) NOT NULL,
        \`period\` varchar(30) NOT NULL DEFAULT '2026-Q4',
        \`total_spend\` decimal(18,2) NOT NULL DEFAULT '0.00',
        \`impact_score\` decimal(4,2) NOT NULL DEFAULT '3.00',
        \`risk_score\` decimal(4,2) NOT NULL DEFAULT '3.00',
        \`quadrant\` varchar(30) NOT NULL,
        \`rationale\` text NULL,
        \`classified_at\` timestamp NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`FK_kraljic_item\` FOREIGN KEY (\`item_id\`) REFERENCES \`procurement_items\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`strategy_options\` (
        \`id\` varchar(36) NOT NULL,
        \`name\` varchar(200) NOT NULL,
        \`sourcing_type\` varchar(30) NOT NULL,
        \`item_id\` varchar(36) NULL,
        \`criteria_scores\` json NOT NULL,
        \`weights\` json NOT NULL,
        \`weighted_score\` decimal(5,2) NOT NULL DEFAULT '0.00',
        \`pros\` text NULL,
        \`cons\` text NULL,
        \`risk_notes\` text NULL,
        \`is_recommended\` tinyint NOT NULL DEFAULT 0,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`FK_strategy_options_item\` FOREIGN KEY (\`item_id\`) REFERENCES \`procurement_items\`(\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`strategy_recommendations\` (
        \`id\` varchar(36) NOT NULL,
        \`item_id\` varchar(36) NULL,
        \`swot_analysis_id\` varchar(36) NULL,
        \`selected_option_id\` varchar(36) NULL,
        \`quadrant\` varchar(30) NULL,
        \`strategy_title\` varchar(200) NOT NULL,
        \`strategy_type\` varchar(50) NOT NULL,
        \`rationale\` text NOT NULL,
        \`expected_benefits\` text NOT NULL,
        \`key_risks\` text NOT NULL,
        \`action_plan\` text NULL,
        \`status\` varchar(30) NOT NULL DEFAULT 'PROPOSED',
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`FK_strategy_rec_item\` FOREIGN KEY (\`item_id\`) REFERENCES \`procurement_items\`(\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`FK_strategy_rec_swot\` FOREIGN KEY (\`swot_analysis_id\`) REFERENCES \`swot_analyses\`(\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`FK_strategy_rec_option\` FOREIGN KEY (\`selected_option_id\`) REFERENCES \`strategy_options\`(\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`strategy_recommendations\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`strategy_options\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`kraljic_classifications\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`swot_analyses\``);
  }
}