import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateStrategyTables1735600000000 implements MigrationInterface {
  name = 'CreateStrategyTables1735600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "swot_analyses" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "title" varchar(200) NOT NULL,
        "period" varchar(30) NOT NULL DEFAULT '2026-Q4',
        "strengths" json NOT NULL,
        "weaknesses" json NOT NULL,
        "opportunities" json NOT NULL,
        "threats" json NOT NULL,
        "metrics_snapshot" json,
        "notes" text,
        "created_by" uuid,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_swot_analyses" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "kraljic_classifications" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "item_id" uuid NOT NULL,
        "period" varchar(30) NOT NULL DEFAULT '2026-Q4',
        "total_spend" numeric(18,2) NOT NULL DEFAULT '0.00',
        "impact_score" numeric(4,2) NOT NULL DEFAULT '3.00',
        "risk_score" numeric(4,2) NOT NULL DEFAULT '3.00',
        "quadrant" varchar(30) NOT NULL,
        "rationale" text,
        "classified_at" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_kraljic_classifications" PRIMARY KEY ("id"),
        CONSTRAINT "FK_kraljic_item" FOREIGN KEY ("item_id") REFERENCES "procurement_items"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "strategy_options" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "name" varchar(200) NOT NULL,
        "sourcing_type" varchar(30) NOT NULL,
        "item_id" uuid,
        "criteria_scores" json NOT NULL,
        "weights" json NOT NULL,
        "weighted_score" numeric(5,2) NOT NULL DEFAULT '0.00',
        "pros" text,
        "cons" text,
        "risk_notes" text,
        "is_recommended" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_strategy_options" PRIMARY KEY ("id"),
        CONSTRAINT "FK_strategy_options_item" FOREIGN KEY ("item_id") REFERENCES "procurement_items"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "strategy_recommendations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "item_id" uuid,
        "swot_analysis_id" uuid,
        "selected_option_id" uuid,
        "quadrant" varchar(30),
        "strategy_title" varchar(200) NOT NULL,
        "strategy_type" varchar(50) NOT NULL,
        "rationale" text NOT NULL,
        "expected_benefits" text NOT NULL,
        "key_risks" text NOT NULL,
        "action_plan" text,
        "status" varchar(30) NOT NULL DEFAULT 'PROPOSED',
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_strategy_recommendations" PRIMARY KEY ("id"),
        CONSTRAINT "FK_strategy_rec_item" FOREIGN KEY ("item_id") REFERENCES "procurement_items"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_strategy_rec_swot" FOREIGN KEY ("swot_analysis_id") REFERENCES "swot_analyses"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_strategy_rec_option" FOREIGN KEY ("selected_option_id") REFERENCES "strategy_options"("id") ON DELETE SET NULL
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "strategy_recommendations"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "strategy_options"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "kraljic_classifications"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "swot_analyses"`);
  }
}