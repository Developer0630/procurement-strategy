import { MigrationInterface, QueryRunner } from 'typeorm';

interface ColumnMetadataRow {
  column_name?: string;
  data_type?: string;
  max_length?: string | number | null;
  is_nullable?: string;
  datetime_precision?: string | number | null;
}

interface CheckConstraintRow {
  constraint_name?: string;
  check_clause?: string;
}

interface PrimaryKeyRow {
  column_name?: string;
}

interface ForeignKeyRow {
  constraint_name?: string;
  column_name?: string;
  referenced_table_name?: string;
  referenced_column_name?: string;
  delete_rule?: string;
}

interface IndexMetadataRow {
  index_name?: string;
  is_unique?: boolean | string;
  column_name?: string;
}

interface TableMetadataRow {
  table_name?: string;
}

interface ExpectedColumnSpec {
  name: string;
  dataType: string;
  maxLength?: number;
  datetimePrecision?: number;
  nullable: boolean;
}

interface ExpectedCheckSpec {
  name: string;
  requiredTokens: readonly string[];
}

interface ExpectedForeignKeySpec {
  name: string;
  columns: readonly string[];
  referencedTable: string;
  referencedColumns: readonly string[];
  deleteRule: string;
}

interface ExpectedIndexSpec {
  name: string;
  unique: boolean;
  columns: readonly string[];
}

interface ExpectedTableSpec {
  columns: readonly ExpectedColumnSpec[];
  primaryKey: readonly string[];
  foreignKeys: readonly ExpectedForeignKeySpec[];
  indexes: readonly ExpectedIndexSpec[];
  checks: readonly ExpectedCheckSpec[];
}

const MD10_TABLES = [
  'tows_matrices',
  'tows_strategies',
  'tows_strategy_factors',
  'strategy_recommendation_runs',
  'strategy_proposals',
  'strategy_proposal_factors',
  'strategy_proposal_decisions',
] as const;

type Md10TableName = (typeof MD10_TABLES)[number];

const POSTGRES_TABLE_SPECS: Record<Md10TableName, ExpectedTableSpec> = {
  tows_matrices: {
    columns: [
      { name: 'id', dataType: 'uuid', nullable: false },
      { name: 'swot_analysis_id', dataType: 'uuid', nullable: false },
      { name: 'scope', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'item_id', dataType: 'uuid', nullable: true },
      { name: 'period', dataType: 'varchar', maxLength: 30, nullable: false },
      { name: 'version_number', dataType: 'integer', nullable: false },
      { name: 'title', dataType: 'varchar', maxLength: 200, nullable: false },
      { name: 'notes', dataType: 'text', nullable: true },
      { name: 'created_by', dataType: 'varchar', maxLength: 36, nullable: false },
      { name: 'created_at', dataType: 'timestamp with time zone', datetimePrecision: 6, nullable: false },
      { name: 'updated_at', dataType: 'timestamp with time zone', datetimePrecision: 6, nullable: false },
    ],
    primaryKey: ['id'],
    foreignKeys: [
      {
        name: 'FK_tows_matrices_swot',
        columns: ['swot_analysis_id'],
        referencedTable: 'swot_analyses',
        referencedColumns: ['id'],
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_tows_matrices_item',
        columns: ['item_id'],
        referencedTable: 'procurement_items',
        referencedColumns: ['id'],
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_tows_matrices_creator',
        columns: ['created_by'],
        referencedTable: 'users',
        referencedColumns: ['id'],
        deleteRule: 'RESTRICT',
      },
    ],
    indexes: [
      {
        name: 'UQ_tows_matrices_swot_version',
        unique: true,
        columns: ['swot_analysis_id', 'version_number'],
      },
      {
        name: 'UQ_tows_matrices_id_swot',
        unique: true,
        columns: ['id', 'swot_analysis_id'],
      },
      {
        name: 'IDX_tows_matrices_scope_item_period',
        unique: false,
        columns: ['scope', 'item_id', 'period'],
      },
    ],
    checks: [
      {
        name: 'CHK_tows_matrices_scope_item',
        requiredTokens: [
          'scope',
          'company_wide',
          'item_id is null',
          'product',
          'item_id is not null',
        ],
      },
      {
        name: 'CHK_tows_matrices_version',
        requiredTokens: ['version_number', '>= 1'],
      },
    ],
  },
  tows_strategies: {
    columns: [
      { name: 'id', dataType: 'uuid', nullable: false },
      { name: 'matrix_id', dataType: 'uuid', nullable: false },
      { name: 'swot_analysis_id', dataType: 'uuid', nullable: false },
      { name: 'quadrant', dataType: 'varchar', maxLength: 10, nullable: false },
      { name: 'title', dataType: 'varchar', maxLength: 250, nullable: false },
      { name: 'description', dataType: 'text', nullable: false },
      { name: 'rationale', dataType: 'text', nullable: false },
      { name: 'evidence_summary', dataType: 'text', nullable: true },
      { name: 'priority', dataType: 'varchar', maxLength: 10, nullable: false },
      { name: 'origin', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'sort_order', dataType: 'integer', nullable: false },
      { name: 'created_by', dataType: 'varchar', maxLength: 36, nullable: false },
      { name: 'created_at', dataType: 'timestamp with time zone', datetimePrecision: 6, nullable: false },
      { name: 'updated_at', dataType: 'timestamp with time zone', datetimePrecision: 6, nullable: false },
    ],
    primaryKey: ['id'],
    foreignKeys: [
      {
        name: 'FK_tows_strategies_matrix_swot',
        columns: ['matrix_id', 'swot_analysis_id'],
        referencedTable: 'tows_matrices',
        referencedColumns: ['id', 'swot_analysis_id'],
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_tows_strategies_creator',
        columns: ['created_by'],
        referencedTable: 'users',
        referencedColumns: ['id'],
        deleteRule: 'RESTRICT',
      },
    ],
    indexes: [
      {
        name: 'UQ_tows_strategies_id_matrix_swot',
        unique: true,
        columns: ['id', 'matrix_id', 'swot_analysis_id'],
      },
      {
        name: 'UQ_tows_strategies_id_swot',
        unique: true,
        columns: ['id', 'swot_analysis_id'],
      },
      {
        name: 'IDX_tows_strategies_matrix_quadrant_order',
        unique: false,
        columns: ['matrix_id', 'quadrant', 'sort_order'],
      },
    ],
    checks: [
      {
        name: 'CHK_tows_strategies_quadrant',
        requiredTokens: ['quadrant', 'so', 'wo', 'st', 'wt'],
      },
      {
        name: 'CHK_tows_strategies_priority',
        requiredTokens: ['priority', 'high', 'medium', 'low'],
      },
      {
        name: 'CHK_tows_strategies_origin',
        requiredTokens: ['origin', 'rule_suggested', 'user_entered', 'ai_suggested'],
      },
      {
        name: 'CHK_tows_strategies_sort_order',
        requiredTokens: ['sort_order', '>= 0'],
      },
    ],
  },
  tows_strategy_factors: {
    columns: [
      { name: 'tows_strategy_id', dataType: 'uuid', nullable: false },
      { name: 'swot_factor_id', dataType: 'uuid', nullable: false },
      { name: 'swot_analysis_id', dataType: 'uuid', nullable: false },
      { name: 'created_at', dataType: 'timestamp with time zone', datetimePrecision: 6, nullable: false },
    ],
    primaryKey: ['tows_strategy_id', 'swot_factor_id'],
    foreignKeys: [
      {
        name: 'FK_tows_strategy_factors_strategy_swot',
        columns: ['tows_strategy_id', 'swot_analysis_id'],
        referencedTable: 'tows_strategies',
        referencedColumns: ['id', 'swot_analysis_id'],
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_tows_strategy_factors_factor',
        columns: ['swot_factor_id'],
        referencedTable: 'swot_factors',
        referencedColumns: ['id'],
        deleteRule: 'RESTRICT',
      },
    ],
    indexes: [
      {
        name: 'IDX_tows_strategy_factors_swot_factor',
        unique: false,
        columns: ['swot_factor_id'],
      },
    ],
    checks: [],
  },
  strategy_recommendation_runs: {
    columns: [
      { name: 'id', dataType: 'uuid', nullable: false },
      { name: 'scope', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'item_id', dataType: 'uuid', nullable: true },
      { name: 'period', dataType: 'varchar', maxLength: 30, nullable: false },
      { name: 'swot_analysis_id', dataType: 'uuid', nullable: false },
      { name: 'tows_matrix_id', dataType: 'uuid', nullable: true },
      { name: 'company_profile_revision', dataType: 'integer', nullable: true },
      { name: 'context_snapshot', dataType: 'json', nullable: false },
      { name: 'llm_provider', dataType: 'varchar', maxLength: 40, nullable: false },
      { name: 'llm_model', dataType: 'varchar', maxLength: 100, nullable: false },
      { name: 'llm_error_code', dataType: 'varchar', maxLength: 40, nullable: true },
      { name: 'preview_payload', dataType: 'json', nullable: true },
      { name: 'status', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'created_by', dataType: 'varchar', maxLength: 36, nullable: false },
      { name: 'created_at', dataType: 'timestamp with time zone', datetimePrecision: 6, nullable: false },
      { name: 'updated_at', dataType: 'timestamp with time zone', datetimePrecision: 6, nullable: false },
    ],
    primaryKey: ['id'],
    foreignKeys: [
      {
        name: 'FK_strategy_rec_runs_item',
        columns: ['item_id'],
        referencedTable: 'procurement_items',
        referencedColumns: ['id'],
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_strategy_rec_runs_swot',
        columns: ['swot_analysis_id'],
        referencedTable: 'swot_analyses',
        referencedColumns: ['id'],
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_strategy_rec_runs_tows_swot',
        columns: ['tows_matrix_id', 'swot_analysis_id'],
        referencedTable: 'tows_matrices',
        referencedColumns: ['id', 'swot_analysis_id'],
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_strategy_rec_runs_creator',
        columns: ['created_by'],
        referencedTable: 'users',
        referencedColumns: ['id'],
        deleteRule: 'RESTRICT',
      },
    ],
    indexes: [
      {
        name: 'UQ_strategy_rec_runs_id_swot',
        unique: true,
        columns: ['id', 'swot_analysis_id'],
      },
      {
        name: 'IDX_strategy_rec_runs_scope_item_period',
        unique: false,
        columns: ['scope', 'item_id', 'period'],
      },
      {
        name: 'IDX_strategy_rec_runs_creator_created',
        unique: false,
        columns: ['created_by', 'created_at'],
      },
    ],
    checks: [
      {
        name: 'CHK_strategy_rec_runs_scope_item',
        requiredTokens: [
          'scope',
          'company_wide',
          'item_id is null',
          'product',
          'item_id is not null',
        ],
      },
      {
        name: 'CHK_strategy_rec_runs_status',
        requiredTokens: ['status', 'preview_ready', 'failed', 'confirmed'],
      },
    ],
  },
  strategy_proposals: {
    columns: [
      { name: 'id', dataType: 'uuid', nullable: false },
      { name: 'recommendation_run_id', dataType: 'uuid', nullable: true },
      { name: 'swot_analysis_id', dataType: 'uuid', nullable: false },
      { name: 'tows_matrix_id', dataType: 'uuid', nullable: true },
      { name: 'tows_strategy_id', dataType: 'uuid', nullable: true },
      { name: 'scope', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'item_id', dataType: 'uuid', nullable: true },
      { name: 'period', dataType: 'varchar', maxLength: 30, nullable: false },
      { name: 'title', dataType: 'varchar', maxLength: 250, nullable: false },
      { name: 'tows_quadrant', dataType: 'varchar', maxLength: 10, nullable: true },
      { name: 'summary', dataType: 'text', nullable: false },
      { name: 'rationale', dataType: 'text', nullable: false },
      { name: 'factual_basis', dataType: 'json', nullable: false },
      { name: 'ai_inferences', dataType: 'json', nullable: false },
      { name: 'action_plan', dataType: 'text', nullable: true },
      { name: 'priority', dataType: 'varchar', maxLength: 10, nullable: false },
      { name: 'suitability_score', dataType: 'smallint', nullable: true },
      { name: 'impact_score', dataType: 'smallint', nullable: true },
      { name: 'feasibility_score', dataType: 'smallint', nullable: true },
      { name: 'evaluation_notes', dataType: 'text', nullable: true },
      { name: 'status', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'version', dataType: 'integer', nullable: false },
      { name: 'decided_by', dataType: 'varchar', maxLength: 36, nullable: true },
      { name: 'decided_at', dataType: 'timestamp with time zone', datetimePrecision: 6, nullable: true },
      { name: 'created_by', dataType: 'varchar', maxLength: 36, nullable: false },
      { name: 'created_at', dataType: 'timestamp with time zone', datetimePrecision: 6, nullable: false },
      { name: 'updated_at', dataType: 'timestamp with time zone', datetimePrecision: 6, nullable: false },
    ],
    primaryKey: ['id'],
    foreignKeys: [
      {
        name: 'FK_strategy_proposals_run_swot',
        columns: ['recommendation_run_id', 'swot_analysis_id'],
        referencedTable: 'strategy_recommendation_runs',
        referencedColumns: ['id', 'swot_analysis_id'],
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_strategy_proposals_swot',
        columns: ['swot_analysis_id'],
        referencedTable: 'swot_analyses',
        referencedColumns: ['id'],
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_strategy_proposals_tows_swot',
        columns: ['tows_matrix_id', 'swot_analysis_id'],
        referencedTable: 'tows_matrices',
        referencedColumns: ['id', 'swot_analysis_id'],
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_strategy_proposals_tows_strategy',
        columns: ['tows_strategy_id', 'tows_matrix_id', 'swot_analysis_id'],
        referencedTable: 'tows_strategies',
        referencedColumns: ['id', 'matrix_id', 'swot_analysis_id'],
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_strategy_proposals_item',
        columns: ['item_id'],
        referencedTable: 'procurement_items',
        referencedColumns: ['id'],
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_strategy_proposals_decider',
        columns: ['decided_by'],
        referencedTable: 'users',
        referencedColumns: ['id'],
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_strategy_proposals_creator',
        columns: ['created_by'],
        referencedTable: 'users',
        referencedColumns: ['id'],
        deleteRule: 'RESTRICT',
      },
    ],
    indexes: [
      {
        name: 'UQ_strategy_proposals_id_swot',
        unique: true,
        columns: ['id', 'swot_analysis_id'],
      },
      {
        name: 'IDX_strategy_proposals_scope_item_period_status',
        unique: false,
        columns: ['scope', 'item_id', 'period', 'status'],
      },
      {
        name: 'IDX_strategy_proposals_swot',
        unique: false,
        columns: ['swot_analysis_id'],
      },
    ],
    checks: [
      {
        name: 'CHK_strategy_proposals_scope_item',
        requiredTokens: [
          'scope',
          'company_wide',
          'item_id is null',
          'product',
          'item_id is not null',
        ],
      },
      {
        name: 'CHK_strategy_proposals_tows_strategy_matrix',
        requiredTokens: ['tows_strategy_id is null', 'tows_matrix_id is not null'],
      },
      {
        name: 'CHK_strategy_proposals_tows_quadrant',
        requiredTokens: ['tows_quadrant is null', 'so', 'wo', 'st', 'wt'],
      },
      {
        name: 'CHK_strategy_proposals_priority',
        requiredTokens: ['priority', 'high', 'medium', 'low'],
      },
      {
        name: 'CHK_strategy_proposals_status',
        requiredTokens: [
          'status',
          'proposed',
          'under_review',
          'accepted',
          'rejected',
          'revised',
        ],
      },
      {
        name: 'CHK_strategy_proposals_suitability',
        requiredTokens: ['suitability_score is null', '>= 1', '<= 5'],
      },
      {
        name: 'CHK_strategy_proposals_impact',
        requiredTokens: ['impact_score is null', '>= 1', '<= 5'],
      },
      {
        name: 'CHK_strategy_proposals_feasibility',
        requiredTokens: ['feasibility_score is null', '>= 1', '<= 5'],
      },
      {
        name: 'CHK_strategy_proposals_version',
        requiredTokens: ['version', '>= 1'],
      },
    ],
  },
  strategy_proposal_factors: {
    columns: [
      { name: 'proposal_id', dataType: 'uuid', nullable: false },
      { name: 'swot_factor_id', dataType: 'uuid', nullable: false },
      { name: 'swot_analysis_id', dataType: 'uuid', nullable: false },
      { name: 'created_at', dataType: 'timestamp with time zone', datetimePrecision: 6, nullable: false },
    ],
    primaryKey: ['proposal_id', 'swot_factor_id'],
    foreignKeys: [
      {
        name: 'FK_strategy_proposal_factors_proposal_swot',
        columns: ['proposal_id', 'swot_analysis_id'],
        referencedTable: 'strategy_proposals',
        referencedColumns: ['id', 'swot_analysis_id'],
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_strategy_proposal_factors_factor',
        columns: ['swot_factor_id'],
        referencedTable: 'swot_factors',
        referencedColumns: ['id'],
        deleteRule: 'RESTRICT',
      },
    ],
    indexes: [
      {
        name: 'IDX_strategy_proposal_factors_swot_factor',
        unique: false,
        columns: ['swot_factor_id'],
      },
    ],
    checks: [],
  },
  strategy_proposal_decisions: {
    columns: [
      { name: 'id', dataType: 'uuid', nullable: false },
      { name: 'proposal_id', dataType: 'uuid', nullable: false },
      { name: 'previous_status', dataType: 'varchar', maxLength: 20, nullable: true },
      { name: 'new_status', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'action_type', dataType: 'varchar', maxLength: 30, nullable: false },
      { name: 'comment', dataType: 'text', nullable: true },
      { name: 'snapshot_before', dataType: 'json', nullable: true },
      { name: 'snapshot_after', dataType: 'json', nullable: false },
      { name: 'actor_id', dataType: 'varchar', maxLength: 36, nullable: false },
      { name: 'created_at', dataType: 'timestamp with time zone', datetimePrecision: 6, nullable: false },
    ],
    primaryKey: ['id'],
    foreignKeys: [
      {
        name: 'FK_strategy_decisions_proposal',
        columns: ['proposal_id'],
        referencedTable: 'strategy_proposals',
        referencedColumns: ['id'],
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_strategy_decisions_actor',
        columns: ['actor_id'],
        referencedTable: 'users',
        referencedColumns: ['id'],
        deleteRule: 'RESTRICT',
      },
    ],
    indexes: [
      {
        name: 'IDX_strategy_decisions_proposal_created',
        unique: false,
        columns: ['proposal_id', 'created_at'],
      },
      {
        name: 'IDX_strategy_decisions_actor',
        unique: false,
        columns: ['actor_id'],
      },
    ],
    checks: [
      {
        name: 'CHK_strategy_decisions_prev_status',
        requiredTokens: [
          'previous_status is null',
          'proposed',
          'under_review',
          'accepted',
          'rejected',
          'revised',
        ],
      },
      {
        name: 'CHK_strategy_decisions_new_status',
        requiredTokens: [
          'new_status',
          'proposed',
          'under_review',
          'accepted',
          'rejected',
          'revised',
        ],
      },
      {
        name: 'CHK_strategy_decisions_action',
        requiredTokens: [
          'action_type',
          'created',
          'evaluated',
          'edited',
          'submitted_for_review',
          'accepted',
          'rejected',
          'revised',
        ],
      },
    ],
  },
};

function normalizePgType(rawType: string): string {
  const lower = rawType.trim().toLowerCase();
  if (lower === 'character varying') return 'varchar';
  if (lower === 'character') return 'char';
  return lower;
}

export class CreateTowsAndStrategyDecisions1736200000000
  implements MigrationInterface
{
  name = 'CreateTowsAndStrategyDecisions1736200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const existingTableRows = (await queryRunner.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = current_schema()
        AND table_name IN (
          'tows_matrices',
          'tows_strategies',
          'tows_strategy_factors',
          'strategy_recommendation_runs',
          'strategy_proposals',
          'strategy_proposal_factors',
          'strategy_proposal_decisions'
        )
    `)) as TableMetadataRow[];

    const existingTables = new Set(
      existingTableRows
        .map((row) => String(row.table_name ?? '').toLowerCase())
        .filter((name) => (MD10_TABLES as readonly string[]).includes(name)),
    );

    // Strictly verify any pre-existing table before creating remaining tables.
    // Never drop or recreate an existing table to avoid losing data.
    for (const tableName of MD10_TABLES) {
      if (existingTables.has(tableName)) {
        await this.verifyExistingTable(queryRunner, tableName);
      }
    }

    if (!existingTables.has('tows_matrices')) {
      await queryRunner.query(`
        CREATE TABLE "tows_matrices" (
          "id" uuid NOT NULL DEFAULT gen_random_uuid(),
          "swot_analysis_id" uuid NOT NULL,
          "scope" varchar(20) NOT NULL,
          "item_id" uuid,
          "period" varchar(30) NOT NULL,
          "version_number" integer NOT NULL DEFAULT 1,
          "title" varchar(200) NOT NULL,
          "notes" text,
          "created_by" varchar(36) NOT NULL,
          "created_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_tows_matrices" PRIMARY KEY ("id"),
          CONSTRAINT "CHK_tows_matrices_scope_item"
            CHECK (("scope" = 'COMPANY_WIDE' AND "item_id" IS NULL) OR ("scope" = 'PRODUCT' AND "item_id" IS NOT NULL)),
          CONSTRAINT "CHK_tows_matrices_version" CHECK ("version_number" >= 1),
          CONSTRAINT "FK_tows_matrices_swot"
            FOREIGN KEY ("swot_analysis_id") REFERENCES "swot_analyses"("id") ON DELETE RESTRICT,
          CONSTRAINT "FK_tows_matrices_item"
            FOREIGN KEY ("item_id") REFERENCES "procurement_items"("id") ON DELETE RESTRICT,
          CONSTRAINT "FK_tows_matrices_creator"
            FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT,
          CONSTRAINT "UQ_tows_matrices_swot_version" UNIQUE ("swot_analysis_id", "version_number"),
          CONSTRAINT "UQ_tows_matrices_id_swot" UNIQUE ("id", "swot_analysis_id")
        )
      `);
      await queryRunner.query(
        'CREATE INDEX "IDX_tows_matrices_scope_item_period" ON "tows_matrices" ("scope", "item_id", "period")',
      );
    }

    if (!existingTables.has('tows_strategies')) {
      await queryRunner.query(`
        CREATE TABLE "tows_strategies" (
          "id" uuid NOT NULL DEFAULT gen_random_uuid(),
          "matrix_id" uuid NOT NULL,
          "swot_analysis_id" uuid NOT NULL,
          "quadrant" varchar(10) NOT NULL,
          "title" varchar(250) NOT NULL,
          "description" text NOT NULL,
          "rationale" text NOT NULL,
          "evidence_summary" text,
          "priority" varchar(10) NOT NULL DEFAULT 'MEDIUM',
          "origin" varchar(20) NOT NULL DEFAULT 'USER_ENTERED',
          "sort_order" integer NOT NULL DEFAULT 0,
          "created_by" varchar(36) NOT NULL,
          "created_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_tows_strategies" PRIMARY KEY ("id"),
          CONSTRAINT "CHK_tows_strategies_quadrant" CHECK ("quadrant" IN ('SO', 'WO', 'ST', 'WT')),
          CONSTRAINT "CHK_tows_strategies_priority" CHECK ("priority" IN ('HIGH', 'MEDIUM', 'LOW')),
          CONSTRAINT "CHK_tows_strategies_origin" CHECK ("origin" IN ('RULE_SUGGESTED', 'USER_ENTERED', 'AI_SUGGESTED')),
          CONSTRAINT "CHK_tows_strategies_sort_order" CHECK ("sort_order" >= 0),
          CONSTRAINT "FK_tows_strategies_matrix_swot"
            FOREIGN KEY ("matrix_id", "swot_analysis_id") REFERENCES "tows_matrices"("id", "swot_analysis_id") ON DELETE RESTRICT,
          CONSTRAINT "FK_tows_strategies_creator"
            FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT,
          CONSTRAINT "UQ_tows_strategies_id_matrix_swot" UNIQUE ("id", "matrix_id", "swot_analysis_id"),
          CONSTRAINT "UQ_tows_strategies_id_swot" UNIQUE ("id", "swot_analysis_id")
        )
      `);
      await queryRunner.query(
        'CREATE INDEX "IDX_tows_strategies_matrix_quadrant_order" ON "tows_strategies" ("matrix_id", "quadrant", "sort_order")',
      );
    }

    if (!existingTables.has('tows_strategy_factors')) {
      await queryRunner.query(`
        CREATE TABLE "tows_strategy_factors" (
          "tows_strategy_id" uuid NOT NULL,
          "swot_factor_id" uuid NOT NULL,
          "swot_analysis_id" uuid NOT NULL,
          "created_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_tows_strategy_factors" PRIMARY KEY ("tows_strategy_id", "swot_factor_id"),
          CONSTRAINT "FK_tows_strategy_factors_strategy_swot"
            FOREIGN KEY ("tows_strategy_id", "swot_analysis_id") REFERENCES "tows_strategies"("id", "swot_analysis_id") ON DELETE RESTRICT,
          CONSTRAINT "FK_tows_strategy_factors_factor"
            FOREIGN KEY ("swot_factor_id") REFERENCES "swot_factors"("id") ON DELETE RESTRICT
        )
      `);
      await queryRunner.query(
        'CREATE INDEX "IDX_tows_strategy_factors_swot_factor" ON "tows_strategy_factors" ("swot_factor_id")',
      );
    }

    if (!existingTables.has('strategy_recommendation_runs')) {
      await queryRunner.query(`
        CREATE TABLE "strategy_recommendation_runs" (
          "id" uuid NOT NULL DEFAULT gen_random_uuid(),
          "scope" varchar(20) NOT NULL,
          "item_id" uuid,
          "period" varchar(30) NOT NULL,
          "swot_analysis_id" uuid NOT NULL,
          "tows_matrix_id" uuid,
          "company_profile_revision" integer,
          "context_snapshot" json NOT NULL,
          "llm_provider" varchar(40) NOT NULL,
          "llm_model" varchar(100) NOT NULL,
          "llm_error_code" varchar(40),
          "preview_payload" json,
          "status" varchar(20) NOT NULL,
          "created_by" varchar(36) NOT NULL,
          "created_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_strategy_recommendation_runs" PRIMARY KEY ("id"),
          CONSTRAINT "CHK_strategy_rec_runs_scope_item"
            CHECK (("scope" = 'COMPANY_WIDE' AND "item_id" IS NULL) OR ("scope" = 'PRODUCT' AND "item_id" IS NOT NULL)),
          CONSTRAINT "CHK_strategy_rec_runs_status"
            CHECK ("status" IN ('PREVIEW_READY', 'FAILED', 'CONFIRMED')),
          CONSTRAINT "FK_strategy_rec_runs_item"
            FOREIGN KEY ("item_id") REFERENCES "procurement_items"("id") ON DELETE RESTRICT,
          CONSTRAINT "FK_strategy_rec_runs_swot"
            FOREIGN KEY ("swot_analysis_id") REFERENCES "swot_analyses"("id") ON DELETE RESTRICT,
          CONSTRAINT "FK_strategy_rec_runs_tows_swot"
            FOREIGN KEY ("tows_matrix_id", "swot_analysis_id") REFERENCES "tows_matrices"("id", "swot_analysis_id") ON DELETE RESTRICT,
          CONSTRAINT "FK_strategy_rec_runs_creator"
            FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT,
          CONSTRAINT "UQ_strategy_rec_runs_id_swot" UNIQUE ("id", "swot_analysis_id")
        )
      `);
      await queryRunner.query(
        'CREATE INDEX "IDX_strategy_rec_runs_scope_item_period" ON "strategy_recommendation_runs" ("scope", "item_id", "period")',
      );
      await queryRunner.query(
        'CREATE INDEX "IDX_strategy_rec_runs_creator_created" ON "strategy_recommendation_runs" ("created_by", "created_at")',
      );
    }

    if (!existingTables.has('strategy_proposals')) {
      await queryRunner.query(`
        CREATE TABLE "strategy_proposals" (
          "id" uuid NOT NULL DEFAULT gen_random_uuid(),
          "recommendation_run_id" uuid,
          "swot_analysis_id" uuid NOT NULL,
          "tows_matrix_id" uuid,
          "tows_strategy_id" uuid,
          "scope" varchar(20) NOT NULL,
          "item_id" uuid,
          "period" varchar(30) NOT NULL,
          "title" varchar(250) NOT NULL,
          "tows_quadrant" varchar(10),
          "summary" text NOT NULL,
          "rationale" text NOT NULL,
          "factual_basis" json NOT NULL,
          "ai_inferences" json NOT NULL,
          "action_plan" text,
          "priority" varchar(10) NOT NULL DEFAULT 'MEDIUM',
          "suitability_score" smallint,
          "impact_score" smallint,
          "feasibility_score" smallint,
          "evaluation_notes" text,
          "status" varchar(20) NOT NULL DEFAULT 'PROPOSED',
          "version" integer NOT NULL DEFAULT 1,
          "decided_by" varchar(36),
          "decided_at" TIMESTAMP(6) WITH TIME ZONE,
          "created_by" varchar(36) NOT NULL,
          "created_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_strategy_proposals" PRIMARY KEY ("id"),
          CONSTRAINT "CHK_strategy_proposals_scope_item"
            CHECK (("scope" = 'COMPANY_WIDE' AND "item_id" IS NULL) OR ("scope" = 'PRODUCT' AND "item_id" IS NOT NULL)),
          CONSTRAINT "CHK_strategy_proposals_tows_strategy_matrix"
            CHECK ("tows_strategy_id" IS NULL OR "tows_matrix_id" IS NOT NULL),
          CONSTRAINT "CHK_strategy_proposals_tows_quadrant"
            CHECK ("tows_quadrant" IS NULL OR "tows_quadrant" IN ('SO', 'WO', 'ST', 'WT')),
          CONSTRAINT "CHK_strategy_proposals_priority"
            CHECK ("priority" IN ('HIGH', 'MEDIUM', 'LOW')),
          CONSTRAINT "CHK_strategy_proposals_status"
            CHECK ("status" IN ('PROPOSED', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'REVISED')),
          CONSTRAINT "CHK_strategy_proposals_suitability"
            CHECK ("suitability_score" IS NULL OR ("suitability_score" >= 1 AND "suitability_score" <= 5)),
          CONSTRAINT "CHK_strategy_proposals_impact"
            CHECK ("impact_score" IS NULL OR ("impact_score" >= 1 AND "impact_score" <= 5)),
          CONSTRAINT "CHK_strategy_proposals_feasibility"
            CHECK ("feasibility_score" IS NULL OR ("feasibility_score" >= 1 AND "feasibility_score" <= 5)),
          CONSTRAINT "CHK_strategy_proposals_version" CHECK ("version" >= 1),
          CONSTRAINT "FK_strategy_proposals_run_swot"
            FOREIGN KEY ("recommendation_run_id", "swot_analysis_id") REFERENCES "strategy_recommendation_runs"("id", "swot_analysis_id") ON DELETE RESTRICT,
          CONSTRAINT "FK_strategy_proposals_swot"
            FOREIGN KEY ("swot_analysis_id") REFERENCES "swot_analyses"("id") ON DELETE RESTRICT,
          CONSTRAINT "FK_strategy_proposals_tows_swot"
            FOREIGN KEY ("tows_matrix_id", "swot_analysis_id") REFERENCES "tows_matrices"("id", "swot_analysis_id") ON DELETE RESTRICT,
          CONSTRAINT "FK_strategy_proposals_tows_strategy"
            FOREIGN KEY ("tows_strategy_id", "tows_matrix_id", "swot_analysis_id") REFERENCES "tows_strategies"("id", "matrix_id", "swot_analysis_id") ON DELETE RESTRICT,
          CONSTRAINT "FK_strategy_proposals_item"
            FOREIGN KEY ("item_id") REFERENCES "procurement_items"("id") ON DELETE RESTRICT,
          CONSTRAINT "FK_strategy_proposals_decider"
            FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON DELETE RESTRICT,
          CONSTRAINT "FK_strategy_proposals_creator"
            FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT,
          CONSTRAINT "UQ_strategy_proposals_id_swot" UNIQUE ("id", "swot_analysis_id")
        )
      `);
      await queryRunner.query(
        'CREATE INDEX "IDX_strategy_proposals_scope_item_period_status" ON "strategy_proposals" ("scope", "item_id", "period", "status")',
      );
      await queryRunner.query(
        'CREATE INDEX "IDX_strategy_proposals_swot" ON "strategy_proposals" ("swot_analysis_id")',
      );
    }

    if (!existingTables.has('strategy_proposal_factors')) {
      await queryRunner.query(`
        CREATE TABLE "strategy_proposal_factors" (
          "proposal_id" uuid NOT NULL,
          "swot_factor_id" uuid NOT NULL,
          "swot_analysis_id" uuid NOT NULL,
          "created_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_strategy_proposal_factors" PRIMARY KEY ("proposal_id", "swot_factor_id"),
          CONSTRAINT "FK_strategy_proposal_factors_proposal_swot"
            FOREIGN KEY ("proposal_id", "swot_analysis_id") REFERENCES "strategy_proposals"("id", "swot_analysis_id") ON DELETE RESTRICT,
          CONSTRAINT "FK_strategy_proposal_factors_factor"
            FOREIGN KEY ("swot_factor_id") REFERENCES "swot_factors"("id") ON DELETE RESTRICT
        )
      `);
      await queryRunner.query(
        'CREATE INDEX "IDX_strategy_proposal_factors_swot_factor" ON "strategy_proposal_factors" ("swot_factor_id")',
      );
    }

    if (!existingTables.has('strategy_proposal_decisions')) {
      await queryRunner.query(`
        CREATE TABLE "strategy_proposal_decisions" (
          "id" uuid NOT NULL DEFAULT gen_random_uuid(),
          "proposal_id" uuid NOT NULL,
          "previous_status" varchar(20),
          "new_status" varchar(20) NOT NULL,
          "action_type" varchar(30) NOT NULL,
          "comment" text,
          "snapshot_before" json,
          "snapshot_after" json NOT NULL,
          "actor_id" varchar(36) NOT NULL,
          "created_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_strategy_proposal_decisions" PRIMARY KEY ("id"),
          CONSTRAINT "CHK_strategy_decisions_prev_status"
            CHECK ("previous_status" IS NULL OR "previous_status" IN ('PROPOSED', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'REVISED')),
          CONSTRAINT "CHK_strategy_decisions_new_status"
            CHECK ("new_status" IN ('PROPOSED', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'REVISED')),
          CONSTRAINT "CHK_strategy_decisions_action"
            CHECK ("action_type" IN ('CREATED', 'EVALUATED', 'EDITED', 'SUBMITTED_FOR_REVIEW', 'ACCEPTED', 'REJECTED', 'REVISED')),
          CONSTRAINT "FK_strategy_decisions_proposal"
            FOREIGN KEY ("proposal_id") REFERENCES "strategy_proposals"("id") ON DELETE RESTRICT,
          CONSTRAINT "FK_strategy_decisions_actor"
            FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT
        )
      `);
      await queryRunner.query(
        'CREATE INDEX "IDX_strategy_decisions_proposal_created" ON "strategy_proposal_decisions" ("proposal_id", "created_at")',
      );
      await queryRunner.query(
        'CREATE INDEX "IDX_strategy_decisions_actor" ON "strategy_proposal_decisions" ("actor_id")',
      );
    }
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    throw new Error(
      'Automatic rollback of the MD-10 TOWS & Strategy Decisions schema is disabled to preserve decision history and strategy provenance. Restore from a verified pre-migration backup or execute a controlled manual recovery.',
    );
  }

  private async verifyExistingTable(
    queryRunner: QueryRunner,
    tableName: Md10TableName,
  ): Promise<void> {
    const spec = POSTGRES_TABLE_SPECS[tableName];

    const colRows = (await queryRunner.query(
      `SELECT column_name, data_type, character_maximum_length AS max_length, datetime_precision, is_nullable
      FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = $1`,
      [tableName],
    )) as ColumnMetadataRow[];
    const colMap = new Map<string, ColumnMetadataRow>();
    for (const row of colRows) {
      const name = String(row.column_name ?? '').toLowerCase();
      if (name) colMap.set(name, row);
    }

    for (const expectedCol of spec.columns) {
      const actual = colMap.get(expectedCol.name);
      if (!actual) {
        throw new Error(
          `MD-10 migration stopped: existing table "${tableName}" is missing column "${expectedCol.name}". Do not auto-drop or recreate; repair or restore from backup.`,
        );
      }
      const actualType = normalizePgType(String(actual.data_type ?? ''));
      const actualMaxLen = Number(actual.max_length ?? 0);
      const actualNullable =
        String(actual.is_nullable ?? '').toUpperCase() === 'YES';

      if (actualType !== expectedCol.dataType) {
        throw new Error(
          `MD-10 migration stopped: existing table "${tableName}" column "${expectedCol.name}" has type "${actualType}", expected "${expectedCol.dataType}".`,
        );
      }
      if (expectedCol.maxLength !== undefined && actualMaxLen !== expectedCol.maxLength) {
        throw new Error(
          `MD-10 migration stopped: existing table "${tableName}" column "${expectedCol.name}" has length ${actualMaxLen}, expected ${expectedCol.maxLength}.`,
        );
      }
      if (expectedCol.datetimePrecision !== undefined) {
        const rawPrec = actual.datetime_precision;
        const actualPrec = rawPrec === null || rawPrec === undefined ? -1 : Number(rawPrec);
        if (actualPrec !== expectedCol.datetimePrecision) {
          throw new Error(
            `MD-10 migration stopped: existing table "${tableName}" column "${expectedCol.name}" has datetime precision ${actualPrec}, expected ${expectedCol.datetimePrecision}.`,
          );
        }
      }
      if (actualNullable !== expectedCol.nullable) {
        throw new Error(
          `MD-10 migration stopped: existing table "${tableName}" column "${expectedCol.name}" has nullable=${actualNullable}, expected ${expectedCol.nullable}.`,
        );
      }
    }

    const pkRows = (await queryRunner.query(
      `SELECT a.attname AS column_name
      FROM pg_index ix
      JOIN pg_class t ON t.oid = ix.indrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
      JOIN unnest(ix.indkey) WITH ORDINALITY AS k(attnum, ord) ON true
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum
      WHERE n.nspname = current_schema()
        AND t.relname = $1
        AND ix.indisprimary = true
      ORDER BY k.ord`,
      [tableName],
    )) as PrimaryKeyRow[];
    const actualPk = pkRows.map((row) => String(row.column_name ?? '').toLowerCase());
    if (actualPk.join(',') !== spec.primaryKey.join(',')) {
      throw new Error(
        `MD-10 migration stopped: existing table "${tableName}" has primary key (${actualPk.join(', ') || 'none'}), expected (${spec.primaryKey.join(', ')}).`,
      );
    }

    const fkRows = (await queryRunner.query(
      `SELECT
        tc.constraint_name,
        kcu.column_name,
        rcu.table_name AS referenced_table_name,
        rcu.column_name AS referenced_column_name,
        rc.delete_rule
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
        AND tc.table_name = kcu.table_name
      JOIN information_schema.referential_constraints rc
        ON tc.constraint_name = rc.constraint_name
        AND tc.table_schema = rc.constraint_schema
      JOIN information_schema.key_column_usage rcu
        ON rc.unique_constraint_name = rcu.constraint_name
        AND rc.unique_constraint_schema = rcu.constraint_schema
        AND kcu.position_in_unique_constraint = rcu.ordinal_position
      WHERE tc.table_schema = current_schema()
        AND tc.table_name = $1
        AND tc.constraint_type = 'FOREIGN KEY'
      ORDER BY tc.constraint_name, kcu.ordinal_position`,
      [tableName],
    )) as ForeignKeyRow[];

    const fkMap = new Map<
      string,
      {
        columns: string[];
        referencedTable: string;
        referencedColumns: string[];
        deleteRule: string;
      }
    >();
    for (const row of fkRows) {
      const name = String(row.constraint_name ?? '');
      if (!name) continue;
      const entry = fkMap.get(name) ?? {
        columns: [],
        referencedTable: String(row.referenced_table_name ?? '').toLowerCase(),
        referencedColumns: [],
        deleteRule: String(row.delete_rule ?? '').toUpperCase(),
      };
      entry.columns.push(String(row.column_name ?? '').toLowerCase());
      entry.referencedColumns.push(String(row.referenced_column_name ?? '').toLowerCase());
      fkMap.set(name, entry);
    }

    for (const expectedFk of spec.foreignKeys) {
      const actual = fkMap.get(expectedFk.name);
      if (!actual) {
        throw new Error(
          `MD-10 migration stopped: existing table "${tableName}" is missing foreign key "${expectedFk.name}".`,
        );
      }
      if (
        actual.columns.join(',') !== expectedFk.columns.join(',') ||
        actual.referencedTable !== expectedFk.referencedTable ||
        actual.referencedColumns.join(',') !== expectedFk.referencedColumns.join(',') ||
        actual.deleteRule !== expectedFk.deleteRule
      ) {
        throw new Error(
          `MD-10 migration stopped: existing table "${tableName}" foreign key "${expectedFk.name}" does not match expected (${expectedFk.columns.join(', ')} -> ${expectedFk.referencedTable}(${expectedFk.referencedColumns.join(', ')}) ON DELETE ${expectedFk.deleteRule}).`,
        );
      }
    }

    const idxRows = (await queryRunner.query(
      `SELECT
        i.relname AS index_name,
        ix.indisunique AS is_unique,
        a.attname AS column_name
      FROM pg_class t
      JOIN pg_namespace n ON n.oid = t.relnamespace
      JOIN pg_index ix ON ix.indrelid = t.oid
      JOIN pg_class i ON i.oid = ix.indexrelid
      JOIN unnest(ix.indkey) WITH ORDINALITY AS k(attnum, ord) ON true
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum
      WHERE n.nspname = current_schema()
        AND t.relname = $1
      ORDER BY i.relname, k.ord`,
      [tableName],
    )) as IndexMetadataRow[];

    const idxMap = new Map<string, { unique: boolean; columns: string[] }>();
    for (const row of idxRows) {
      const name = String(row.index_name ?? '');
      if (!name) continue;
      const isUnique = row.is_unique === true || row.is_unique === 'true';
      const col = String(row.column_name ?? '').toLowerCase();
      const entry = idxMap.get(name) ?? { unique: isUnique, columns: [] };
      entry.columns.push(col);
      idxMap.set(name, entry);
    }

    for (const expectedIdx of spec.indexes) {
      const actual = idxMap.get(expectedIdx.name);
      if (!actual) {
        throw new Error(
          `MD-10 migration stopped: existing table "${tableName}" is missing index "${expectedIdx.name}".`,
        );
      }
      if (
        actual.unique !== expectedIdx.unique ||
        actual.columns.join(',') !== expectedIdx.columns.join(',')
      ) {
        throw new Error(
          `MD-10 migration stopped: existing table "${tableName}" index "${expectedIdx.name}" has definition (unique=${actual.unique}, columns=[${actual.columns.join(', ')}]), expected (unique=${expectedIdx.unique}, columns=[${expectedIdx.columns.join(', ')}]).`,
        );
      }
    }

    if (spec.checks.length > 0) {
      const checkRows = (await queryRunner.query(
        `SELECT
          c.conname AS constraint_name,
          pg_get_constraintdef(c.oid) AS check_clause
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = current_schema()
          AND t.relname = $1
          AND c.contype = 'c'`,
        [tableName],
      )) as CheckConstraintRow[];

      const checkMap = new Map<string, string>();
      for (const row of checkRows) {
        const name = String(row.constraint_name ?? '');
        const clause = String(row.check_clause ?? '').toLowerCase();
        if (name) checkMap.set(name, clause);
      }

      for (const expectedCheck of spec.checks) {
        const clause = checkMap.get(expectedCheck.name);
        if (!clause) {
          throw new Error(
            `MD-10 migration stopped: existing table "${tableName}" is missing CHECK constraint "${expectedCheck.name}".`,
          );
        }
        const normalized = clause
          .replace(/[`'"]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        for (const token of expectedCheck.requiredTokens) {
          if (!normalized.includes(token.toLowerCase())) {
            throw new Error(
              `MD-10 migration stopped: existing table "${tableName}" CHECK constraint "${expectedCheck.name}" does not match expected definition (missing "${token}").`,
            );
          }
        }
      }
    }
  }
}
