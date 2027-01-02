import { getMetadataArgsStorage, QueryRunner } from 'typeorm';
import { getDateTimeColumnType } from '../../database.constants';
import { StrategyProposalDecision } from '../../../modules/tows-strategy/entities/strategy-proposal-decision.entity';
import { StrategyProposalFactor } from '../../../modules/tows-strategy/entities/strategy-proposal-factor.entity';
import { StrategyProposal } from '../../../modules/tows-strategy/entities/strategy-proposal.entity';
import { StrategyRecommendationRun } from '../../../modules/tows-strategy/entities/strategy-recommendation-run.entity';
import { TowsMatrix } from '../../../modules/tows-strategy/entities/tows-matrix.entity';
import { TowsStrategyFactor } from '../../../modules/tows-strategy/entities/tows-strategy-factor.entity';
import { TowsStrategy } from '../../../modules/tows-strategy/entities/tows-strategy.entity';
import { CreateTowsAndStrategyDecisions1736200000000 as MysqlMd10 } from '../mysql/1736200000000-CreateTowsAndStrategyDecisions';
import { CreateTowsAndStrategyDecisions1736200000000 as PostgresMd10 } from '../postgres/1736200000000-CreateTowsAndStrategyDecisions';

type DialectCase = {
  name: 'MySQL 8.4' | 'PostgreSQL 17';
  create: () => MysqlMd10 | PostgresMd10;
  quote: '`' | '"';
  idType: string;
  timestamp: string;
  isPostgres: boolean;
};

const DIALECTS: DialectCase[] = [
  {
    name: 'MySQL 8.4',
    create: () => new MysqlMd10(),
    quote: '`',
    idType: 'varchar(36)',
    timestamp: 'datetime(6)',
    isPostgres: false,
  },
  {
    name: 'PostgreSQL 17',
    create: () => new PostgresMd10(),
    quote: '"',
    idType: 'uuid',
    timestamp: 'TIMESTAMP(6) WITH TIME ZONE',
    isPostgres: true,
  },
];

interface FakeTableSchema {
  columns: Array<{
    column_name: string;
    data_type: string;
    max_length?: number | null;
    datetime_precision?: number | null;
    is_nullable: 'YES' | 'NO';
  }>;
  primaryKey: string[];
  foreignKeys: Array<{
    constraint_name: string;
    column_name: string;
    referenced_table_name: string;
    referenced_column_name: string;
    delete_rule: string;
  }>;
  indexes: Array<{
    index_name: string;
    non_unique?: number;
    is_unique?: boolean;
    column_name: string;
  }>;
  checks?: Array<{
    constraint_name: string;
    check_clause: string;
  }>;
}

interface FakeDbState {
  existingTables?: string[];
  tableSchemas?: Record<string, FakeTableSchema>;
  failWhenIncludes?: { pattern: string | RegExp; error: Error };
}

function createValidTowsFactorSchema(isPostgres: boolean): FakeTableSchema {
  return {
    columns: [
      {
        column_name: 'tows_strategy_id',
        data_type: isPostgres ? 'uuid' : 'varchar',
        max_length: isPostgres ? null : 36,
        is_nullable: 'NO',
      },
      {
        column_name: 'swot_factor_id',
        data_type: isPostgres ? 'uuid' : 'varchar',
        max_length: isPostgres ? null : 36,
        is_nullable: 'NO',
      },
      {
        column_name: 'swot_analysis_id',
        data_type: isPostgres ? 'uuid' : 'varchar',
        max_length: isPostgres ? null : 36,
        is_nullable: 'NO',
      },
      {
        column_name: 'created_at',
        data_type: isPostgres ? 'timestamp with time zone' : 'datetime',
        max_length: null,
        datetime_precision: 6,
        is_nullable: 'NO',
      },
    ],
    primaryKey: ['tows_strategy_id', 'swot_factor_id'],
    foreignKeys: [
      {
        constraint_name: 'FK_tows_strategy_factors_strategy_swot',
        column_name: 'tows_strategy_id',
        referenced_table_name: 'tows_strategies',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_tows_strategy_factors_strategy_swot',
        column_name: 'swot_analysis_id',
        referenced_table_name: 'tows_strategies',
        referenced_column_name: 'swot_analysis_id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_tows_strategy_factors_factor',
        column_name: 'swot_factor_id',
        referenced_table_name: 'swot_factors',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
    ],
    indexes: [
      {
        index_name: 'IDX_tows_strategy_factors_swot_factor',
        non_unique: 1,
        is_unique: false,
        column_name: 'swot_factor_id',
      },
    ],
    checks: [],
  };
}

function createValidTowsMatrixSchema(isPostgres: boolean): FakeTableSchema {
  return {
    columns: [
      {
        column_name: 'id',
        data_type: isPostgres ? 'uuid' : 'varchar',
        max_length: isPostgres ? null : 36,
        is_nullable: 'NO',
      },
      {
        column_name: 'swot_analysis_id',
        data_type: isPostgres ? 'uuid' : 'varchar',
        max_length: isPostgres ? null : 36,
        is_nullable: 'NO',
      },
      {
        column_name: 'scope',
        data_type: isPostgres ? 'character varying' : 'varchar',
        max_length: 20,
        is_nullable: 'NO',
      },
      {
        column_name: 'item_id',
        data_type: isPostgres ? 'uuid' : 'varchar',
        max_length: isPostgres ? null : 36,
        is_nullable: 'YES',
      },
      {
        column_name: 'period',
        data_type: isPostgres ? 'character varying' : 'varchar',
        max_length: 30,
        is_nullable: 'NO',
      },
      {
        column_name: 'version_number',
        data_type: isPostgres ? 'integer' : 'int',
        max_length: null,
        is_nullable: 'NO',
      },
      {
        column_name: 'title',
        data_type: isPostgres ? 'character varying' : 'varchar',
        max_length: 200,
        is_nullable: 'NO',
      },
      {
        column_name: 'notes',
        data_type: 'text',
        max_length: null,
        is_nullable: 'YES',
      },
      {
        column_name: 'created_by',
        data_type: isPostgres ? 'character varying' : 'varchar',
        max_length: 36,
        is_nullable: 'NO',
      },
      {
        column_name: 'created_at',
        data_type: isPostgres ? 'timestamp with time zone' : 'datetime',
        max_length: null,
        datetime_precision: 6,
        is_nullable: 'NO',
      },
      {
        column_name: 'updated_at',
        data_type: isPostgres ? 'timestamp with time zone' : 'datetime',
        max_length: null,
        datetime_precision: 6,
        is_nullable: 'NO',
      },
    ],
    primaryKey: ['id'],
    foreignKeys: [
      {
        constraint_name: 'FK_tows_matrices_swot',
        column_name: 'swot_analysis_id',
        referenced_table_name: 'swot_analyses',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_tows_matrices_item',
        column_name: 'item_id',
        referenced_table_name: 'procurement_items',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_tows_matrices_creator',
        column_name: 'created_by',
        referenced_table_name: 'users',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
    ],
    indexes: [
      {
        index_name: 'UQ_tows_matrices_swot_version',
        non_unique: 0,
        is_unique: true,
        column_name: 'swot_analysis_id',
      },
      {
        index_name: 'UQ_tows_matrices_swot_version',
        non_unique: 0,
        is_unique: true,
        column_name: 'version_number',
      },
      {
        index_name: 'UQ_tows_matrices_id_swot',
        non_unique: 0,
        is_unique: true,
        column_name: 'id',
      },
      {
        index_name: 'UQ_tows_matrices_id_swot',
        non_unique: 0,
        is_unique: true,
        column_name: 'swot_analysis_id',
      },
      {
        index_name: 'IDX_tows_matrices_scope_item_period',
        non_unique: 1,
        is_unique: false,
        column_name: 'scope',
      },
      {
        index_name: 'IDX_tows_matrices_scope_item_period',
        non_unique: 1,
        is_unique: false,
        column_name: 'item_id',
      },
      {
        index_name: 'IDX_tows_matrices_scope_item_period',
        non_unique: 1,
        is_unique: false,
        column_name: 'period',
      },
    ],
    checks: [
      {
        constraint_name: 'CHK_tows_matrices_scope_item',
        check_clause: isPostgres
          ? "CHECK (((((scope)::text = 'COMPANY_WIDE'::text) AND (item_id IS NULL)) OR (((scope)::text = 'PRODUCT'::text) AND (item_id IS NOT NULL))))"
          : "(((`scope` = _utf8mb4'COMPANY_WIDE') and (`item_id` is null)) or ((`scope` = _utf8mb4'PRODUCT') and (`item_id` is not null)))",
      },
      {
        constraint_name: 'CHK_tows_matrices_version',
        check_clause: isPostgres
          ? 'CHECK ((version_number >= 1))'
          : '(`version_number` >= 1)',
      },
    ],
  };
}

function createValidStrategyProposalSchema(isPostgres: boolean): FakeTableSchema {
  const idCol = isPostgres
    ? { data_type: 'uuid', max_length: null }
    : { data_type: 'varchar', max_length: 36 };
  const vc = (len: number) => ({
    data_type: isPostgres ? 'character varying' : 'varchar',
    max_length: len,
  });
  const ts = {
    data_type: isPostgres ? 'timestamp with time zone' : 'datetime',
    max_length: null,
    datetime_precision: 6,
  };

  return {
    columns: [
      { column_name: 'id', ...idCol, is_nullable: 'NO' },
      { column_name: 'recommendation_run_id', ...idCol, is_nullable: 'YES' },
      { column_name: 'swot_analysis_id', ...idCol, is_nullable: 'NO' },
      { column_name: 'tows_matrix_id', ...idCol, is_nullable: 'YES' },
      { column_name: 'tows_strategy_id', ...idCol, is_nullable: 'YES' },
      { column_name: 'scope', ...vc(20), is_nullable: 'NO' },
      { column_name: 'item_id', ...idCol, is_nullable: 'YES' },
      { column_name: 'period', ...vc(30), is_nullable: 'NO' },
      { column_name: 'title', ...vc(250), is_nullable: 'NO' },
      { column_name: 'tows_quadrant', ...vc(10), is_nullable: 'YES' },
      { column_name: 'summary', data_type: 'text', max_length: null, is_nullable: 'NO' },
      { column_name: 'rationale', data_type: 'text', max_length: null, is_nullable: 'NO' },
      { column_name: 'factual_basis', data_type: 'json', max_length: null, is_nullable: 'NO' },
      { column_name: 'ai_inferences', data_type: 'json', max_length: null, is_nullable: 'NO' },
      { column_name: 'action_plan', data_type: 'text', max_length: null, is_nullable: 'YES' },
      { column_name: 'priority', ...vc(10), is_nullable: 'NO' },
      { column_name: 'suitability_score', data_type: 'smallint', max_length: null, is_nullable: 'YES' },
      { column_name: 'impact_score', data_type: 'smallint', max_length: null, is_nullable: 'YES' },
      { column_name: 'feasibility_score', data_type: 'smallint', max_length: null, is_nullable: 'YES' },
      { column_name: 'evaluation_notes', data_type: 'text', max_length: null, is_nullable: 'YES' },
      { column_name: 'status', ...vc(20), is_nullable: 'NO' },
      { column_name: 'version', data_type: isPostgres ? 'integer' : 'int', max_length: null, is_nullable: 'NO' },
      { column_name: 'decided_by', ...vc(36), is_nullable: 'YES' },
      { column_name: 'decided_at', ...ts, is_nullable: 'YES' },
      { column_name: 'created_by', ...vc(36), is_nullable: 'NO' },
      { column_name: 'created_at', ...ts, is_nullable: 'NO' },
      { column_name: 'updated_at', ...ts, is_nullable: 'NO' },
    ],
    primaryKey: ['id'],
    foreignKeys: [
      {
        constraint_name: 'FK_strategy_proposals_run_swot',
        column_name: 'recommendation_run_id',
        referenced_table_name: 'strategy_recommendation_runs',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_strategy_proposals_run_swot',
        column_name: 'swot_analysis_id',
        referenced_table_name: 'strategy_recommendation_runs',
        referenced_column_name: 'swot_analysis_id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_strategy_proposals_swot',
        column_name: 'swot_analysis_id',
        referenced_table_name: 'swot_analyses',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_strategy_proposals_tows_swot',
        column_name: 'tows_matrix_id',
        referenced_table_name: 'tows_matrices',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_strategy_proposals_tows_swot',
        column_name: 'swot_analysis_id',
        referenced_table_name: 'tows_matrices',
        referenced_column_name: 'swot_analysis_id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_strategy_proposals_tows_strategy',
        column_name: 'tows_strategy_id',
        referenced_table_name: 'tows_strategies',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_strategy_proposals_tows_strategy',
        column_name: 'tows_matrix_id',
        referenced_table_name: 'tows_strategies',
        referenced_column_name: 'matrix_id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_strategy_proposals_tows_strategy',
        column_name: 'swot_analysis_id',
        referenced_table_name: 'tows_strategies',
        referenced_column_name: 'swot_analysis_id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_strategy_proposals_item',
        column_name: 'item_id',
        referenced_table_name: 'procurement_items',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_strategy_proposals_decider',
        column_name: 'decided_by',
        referenced_table_name: 'users',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_strategy_proposals_creator',
        column_name: 'created_by',
        referenced_table_name: 'users',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
    ],
    indexes: [
      { index_name: 'UQ_strategy_proposals_id_swot', non_unique: 0, is_unique: true, column_name: 'id' },
      { index_name: 'UQ_strategy_proposals_id_swot', non_unique: 0, is_unique: true, column_name: 'swot_analysis_id' },
      { index_name: 'IDX_strategy_proposals_scope_item_period_status', non_unique: 1, is_unique: false, column_name: 'scope' },
      { index_name: 'IDX_strategy_proposals_scope_item_period_status', non_unique: 1, is_unique: false, column_name: 'item_id' },
      { index_name: 'IDX_strategy_proposals_scope_item_period_status', non_unique: 1, is_unique: false, column_name: 'period' },
      { index_name: 'IDX_strategy_proposals_scope_item_period_status', non_unique: 1, is_unique: false, column_name: 'status' },
      { index_name: 'IDX_strategy_proposals_swot', non_unique: 1, is_unique: false, column_name: 'swot_analysis_id' },
    ],
    checks: [
      {
        constraint_name: 'CHK_strategy_proposals_scope_item',
        check_clause: isPostgres
          ? "CHECK (((((scope)::text = 'COMPANY_WIDE'::text) AND (item_id IS NULL)) OR (((scope)::text = 'PRODUCT'::text) AND (item_id IS NOT NULL))))"
          : "(((`scope` = _utf8mb4'COMPANY_WIDE') and (`item_id` is null)) or ((`scope` = _utf8mb4'PRODUCT') and (`item_id` is not null)))",
      },
      {
        constraint_name: 'CHK_strategy_proposals_tows_strategy_matrix',
        check_clause: isPostgres
          ? 'CHECK (((tows_strategy_id IS NULL) OR (tows_matrix_id IS NOT NULL)))'
          : '((`tows_strategy_id` is null) or (`tows_matrix_id` is not null))',
      },
      {
        constraint_name: 'CHK_strategy_proposals_tows_quadrant',
        check_clause: isPostgres
          ? "CHECK (((tows_quadrant IS NULL) OR ((tows_quadrant)::text = ANY ((ARRAY['SO'::character varying, 'WO'::character varying, 'ST'::character varying, 'WT'::character varying])::text[]))))"
          : "((`tows_quadrant` is null) or (`tows_quadrant` in (_utf8mb4'SO',_utf8mb4'WO',_utf8mb4'ST',_utf8mb4'WT')))",
      },
      {
        constraint_name: 'CHK_strategy_proposals_priority',
        check_clause: isPostgres
          ? "CHECK (((priority)::text = ANY ((ARRAY['HIGH'::character varying, 'MEDIUM'::character varying, 'LOW'::character varying])::text[])))"
          : "(`priority` in (_utf8mb4'HIGH',_utf8mb4'MEDIUM',_utf8mb4'LOW'))",
      },
      {
        constraint_name: 'CHK_strategy_proposals_status',
        check_clause: isPostgres
          ? "CHECK (((status)::text = ANY ((ARRAY['PROPOSED'::character varying, 'UNDER_REVIEW'::character varying, 'ACCEPTED'::character varying, 'REJECTED'::character varying, 'REVISED'::character varying])::text[])))"
          : "(`status` in (_utf8mb4'PROPOSED',_utf8mb4'UNDER_REVIEW',_utf8mb4'ACCEPTED',_utf8mb4'REJECTED',_utf8mb4'REVISED'))",
      },
      {
        constraint_name: 'CHK_strategy_proposals_suitability',
        check_clause: isPostgres
          ? 'CHECK (((suitability_score IS NULL) OR ((suitability_score >= 1) AND (suitability_score <= 5))))'
          : '((`suitability_score` is null) or ((`suitability_score` >= 1) and (`suitability_score` <= 5)))',
      },
      {
        constraint_name: 'CHK_strategy_proposals_impact',
        check_clause: isPostgres
          ? 'CHECK (((impact_score IS NULL) OR ((impact_score >= 1) AND (impact_score <= 5))))'
          : '((`impact_score` is null) or ((`impact_score` >= 1) and (`impact_score` <= 5)))',
      },
      {
        constraint_name: 'CHK_strategy_proposals_feasibility',
        check_clause: isPostgres
          ? 'CHECK (((feasibility_score IS NULL) OR ((feasibility_score >= 1) AND (feasibility_score <= 5))))'
          : '((`feasibility_score` is null) or ((`feasibility_score` >= 1) and (`feasibility_score` <= 5)))',
      },
      {
        constraint_name: 'CHK_strategy_proposals_version',
        check_clause: isPostgres ? 'CHECK ((version >= 1))' : '(`version` >= 1)',
      },
    ],
  };
}

function createValidProposalDecisionSchema(isPostgres: boolean): FakeTableSchema {
  const idCol = isPostgres
    ? { data_type: 'uuid', max_length: null }
    : { data_type: 'varchar', max_length: 36 };
  const vc = (len: number) => ({
    data_type: isPostgres ? 'character varying' : 'varchar',
    max_length: len,
  });

  return {
    columns: [
      { column_name: 'id', ...idCol, is_nullable: 'NO' },
      { column_name: 'proposal_id', ...idCol, is_nullable: 'NO' },
      { column_name: 'previous_status', ...vc(20), is_nullable: 'YES' },
      { column_name: 'new_status', ...vc(20), is_nullable: 'NO' },
      { column_name: 'action_type', ...vc(30), is_nullable: 'NO' },
      { column_name: 'comment', data_type: 'text', max_length: null, is_nullable: 'YES' },
      { column_name: 'snapshot_before', data_type: 'json', max_length: null, is_nullable: 'YES' },
      { column_name: 'snapshot_after', data_type: 'json', max_length: null, is_nullable: 'NO' },
      { column_name: 'actor_id', ...vc(36), is_nullable: 'NO' },
      {
        column_name: 'created_at',
        data_type: isPostgres ? 'timestamp with time zone' : 'datetime',
        max_length: null,
        datetime_precision: 6,
        is_nullable: 'NO',
      },
    ],
    primaryKey: ['id'],
    foreignKeys: [
      {
        constraint_name: 'FK_strategy_decisions_proposal',
        column_name: 'proposal_id',
        referenced_table_name: 'strategy_proposals',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_strategy_decisions_actor',
        column_name: 'actor_id',
        referenced_table_name: 'users',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
    ],
    indexes: [
      { index_name: 'IDX_strategy_decisions_proposal_created', non_unique: 1, is_unique: false, column_name: 'proposal_id' },
      { index_name: 'IDX_strategy_decisions_proposal_created', non_unique: 1, is_unique: false, column_name: 'created_at' },
      { index_name: 'IDX_strategy_decisions_actor', non_unique: 1, is_unique: false, column_name: 'actor_id' },
    ],
    checks: [
      {
        constraint_name: 'CHK_strategy_decisions_prev_status',
        check_clause: isPostgres
          ? "CHECK (((previous_status IS NULL) OR ((previous_status)::text = ANY ((ARRAY['PROPOSED'::character varying, 'UNDER_REVIEW'::character varying, 'ACCEPTED'::character varying, 'REJECTED'::character varying, 'REVISED'::character varying])::text[]))))"
          : "((`previous_status` is null) or (`previous_status` in (_utf8mb4'PROPOSED',_utf8mb4'UNDER_REVIEW',_utf8mb4'ACCEPTED',_utf8mb4'REJECTED',_utf8mb4'REVISED')))",
      },
      {
        constraint_name: 'CHK_strategy_decisions_new_status',
        check_clause: isPostgres
          ? "CHECK (((new_status)::text = ANY ((ARRAY['PROPOSED'::character varying, 'UNDER_REVIEW'::character varying, 'ACCEPTED'::character varying, 'REJECTED'::character varying, 'REVISED'::character varying])::text[])))"
          : "(`new_status` in (_utf8mb4'PROPOSED',_utf8mb4'UNDER_REVIEW',_utf8mb4'ACCEPTED',_utf8mb4'REJECTED',_utf8mb4'REVISED'))",
      },
      {
        constraint_name: 'CHK_strategy_decisions_action',
        check_clause: isPostgres
          ? "CHECK (((action_type)::text = ANY ((ARRAY['CREATED'::character varying, 'EVALUATED'::character varying, 'EDITED'::character varying, 'SUBMITTED_FOR_REVIEW'::character varying, 'ACCEPTED'::character varying, 'REJECTED'::character varying, 'REVISED'::character varying])::text[])))"
          : "(`action_type` in (_utf8mb4'CREATED',_utf8mb4'EVALUATED',_utf8mb4'EDITED',_utf8mb4'SUBMITTED_FOR_REVIEW',_utf8mb4'ACCEPTED',_utf8mb4'REJECTED',_utf8mb4'REVISED'))",
      },
    ],
  };
}

function createFakeQueryRunner(state: FakeDbState = {}) {
  const calls: Array<{ sql: string; params?: unknown[] }> = [];

  const query = jest.fn(async (sql: string, params?: unknown[]) => {
    calls.push({ sql, params });

    if (state.failWhenIncludes) {
      const { pattern, error } = state.failWhenIncludes;
      const matches =
        typeof pattern === 'string' ? sql.includes(pattern) : pattern.test(sql);
      if (matches) throw error;
    }

    const targetTable = typeof params?.[0] === 'string' ? params[0] : undefined;

    if (/INFORMATION_SCHEMA.*TABLES/i.test(sql)) {
      return (state.existingTables ?? []).map((table_name) => ({ table_name }));
    }
    if (/INFORMATION_SCHEMA.*COLUMNS/i.test(sql) && targetTable) {
      return state.tableSchemas?.[targetTable]?.columns ?? [];
    }
    if (
      (/KEY_COLUMN_USAGE/i.test(sql) && /CONSTRAINT_NAME.*'PRIMARY'/i.test(sql)) ||
      /indisprimary\s*=\s*true/i.test(sql)
    ) {
      const pk = targetTable ? (state.tableSchemas?.[targetTable]?.primaryKey ?? []) : [];
      return pk.map((column_name) => ({ column_name }));
    }
    if (
      (/REFERENTIAL_CONSTRAINTS/i.test(sql) && /FOREIGN KEY/i.test(sql)) ||
      /REFERENCED_TABLE_NAME.*IS NOT NULL/i.test(sql)
    ) {
      return targetTable ? (state.tableSchemas?.[targetTable]?.foreignKeys ?? []) : [];
    }
    if (
      (/INFORMATION_SCHEMA.*STATISTICS/i.test(sql) || /FROM pg_class t/i.test(sql)) &&
      targetTable
    ) {
      return state.tableSchemas?.[targetTable]?.indexes ?? [];
    }
    if (
      (/CHECK_CONSTRAINTS/i.test(sql) || /pg_get_constraintdef/i.test(sql)) &&
      targetTable
    ) {
      return state.tableSchemas?.[targetTable]?.checks ?? [];
    }
    return [];
  });

  return {
    queryRunner: { query } as unknown as QueryRunner,
    query,
    calls,
  };
}

describe('MD-10 TOWS & Strategy Decisions migrations', () => {
  it.each(DIALECTS)(
    'creates all 7 tables with composite FKs, unique constraints, and CHECK constraints for $name',
    async ({ name, create, quote, idType, timestamp }) => {
      const { queryRunner, calls } = createFakeQueryRunner();
      await create().up(queryRunner);
      const sql = calls.map((c) => c.sql).join('\n');

      for (const table of [
        'tows_matrices',
        'tows_strategies',
        'tows_strategy_factors',
        'strategy_recommendation_runs',
        'strategy_proposals',
        'strategy_proposal_factors',
        'strategy_proposal_decisions',
      ]) {
        expect(sql).toContain(`CREATE TABLE ${quote}${table}${quote}`);
      }

      // Composite FKs preventing cross-SWOT linking
      expect(sql).toContain('FK_tows_strategies_matrix_swot');
      expect(sql).toContain('FK_tows_strategy_factors_strategy_swot');
      expect(sql).toContain('FK_strategy_rec_runs_tows_swot');
      expect(sql).toContain('FK_strategy_proposals_run_swot');
      expect(sql).toContain('FK_strategy_proposals_tows_swot');
      expect(sql).toContain('FK_strategy_proposals_tows_strategy');
      expect(sql).toContain('FK_strategy_proposal_factors_proposal_swot');

      // Unique & CHECK constraints
      expect(sql).toContain('UQ_tows_matrices_swot_version');
      expect(sql).toContain('CHK_tows_matrices_scope_item');
      expect(sql).toContain('CHK_tows_strategies_quadrant');
      expect(sql).toContain('CHK_strategy_rec_runs_status');
      expect(sql).toContain('CHK_strategy_proposals_suitability');
      expect(sql).toContain('CHK_strategy_proposals_impact');
      expect(sql).toContain('CHK_strategy_proposals_feasibility');
      expect(sql).toContain('CHK_strategy_proposals_version');
      expect(sql).toContain('CHK_strategy_proposals_tows_strategy_matrix');
      expect(sql).toContain('CHK_strategy_decisions_action');

      // No hardcoded composite score column
      expect(sql).not.toContain('composite_score');

      // Exact dialect types
      expect(sql).toContain(idType);
      expect(sql).toContain(timestamp);
      if (name === 'MySQL 8.4') {
        expect(sql).toContain(
          'DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
        );
      }
    },
  );

  it.each(DIALECTS)(
    '$name skips pre-existing valid table cleanly on resume without dropping data',
    async ({ isPostgres, create, quote }) => {
      const { queryRunner, calls } = createFakeQueryRunner({
        existingTables: ['tows_strategy_factors'],
        tableSchemas: {
          tows_strategy_factors: createValidTowsFactorSchema(isPostgres),
        },
      });

      await create().up(queryRunner);

      expect(
        calls.some((c) =>
          c.sql.includes(`CREATE TABLE ${quote}tows_strategy_factors${quote}`),
        ),
      ).toBe(false);
      expect(
        calls.some((c) =>
          c.sql.includes(`CREATE TABLE ${quote}tows_matrices${quote}`),
        ),
      ).toBe(true);
      expect(calls.some((c) => /^\s*DROP TABLE\b/i.test(c.sql))).toBe(false);
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when an existing table is missing a column',
    async ({ isPostgres, create }) => {
      const schema = createValidTowsFactorSchema(isPostgres);
      schema.columns = schema.columns.filter(
        (c) => c.column_name !== 'swot_analysis_id',
      );
      const { queryRunner, calls } = createFakeQueryRunner({
        existingTables: ['tows_strategy_factors'],
        tableSchemas: { tows_strategy_factors: schema },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'missing column "swot_analysis_id"',
      );
      expect(calls.some((c) => /^\s*(DROP|CREATE) TABLE\b/i.test(c.sql))).toBe(
        false,
      );
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when an existing table column has wrong type',
    async ({ isPostgres, create }) => {
      const schema = createValidTowsFactorSchema(isPostgres);
      schema.columns[0].data_type = 'text';
      const { queryRunner, calls } = createFakeQueryRunner({
        existingTables: ['tows_strategy_factors'],
        tableSchemas: { tows_strategy_factors: schema },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'has type "text"',
      );
      expect(calls.some((c) => /^\s*(DROP|CREATE) TABLE\b/i.test(c.sql))).toBe(
        false,
      );
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when an existing table is missing a composite foreign key',
    async ({ isPostgres, create }) => {
      const schema = createValidTowsFactorSchema(isPostgres);
      schema.foreignKeys = schema.foreignKeys.filter(
        (fk) => fk.constraint_name !== 'FK_tows_strategy_factors_strategy_swot',
      );
      const { queryRunner, calls } = createFakeQueryRunner({
        existingTables: ['tows_strategy_factors'],
        tableSchemas: { tows_strategy_factors: schema },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'missing foreign key "FK_tows_strategy_factors_strategy_swot"',
      );
      expect(calls.some((c) => /^\s*(DROP|CREATE) TABLE\b/i.test(c.sql))).toBe(
        false,
      );
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when an existing table is missing an index or has wrong uniqueness',
    async ({ isPostgres, create }) => {
      const missingIdx = createValidTowsFactorSchema(isPostgres);
      missingIdx.indexes = [];
      const r1 = createFakeQueryRunner({
        existingTables: ['tows_strategy_factors'],
        tableSchemas: { tows_strategy_factors: missingIdx },
      });
      await expect(create().up(r1.queryRunner)).rejects.toThrow(
        'missing index "IDX_tows_strategy_factors_swot_factor"',
      );

      const wrongUniq = createValidTowsFactorSchema(isPostgres);
      wrongUniq.indexes[0].non_unique = 0;
      wrongUniq.indexes[0].is_unique = true;
      const r2 = createFakeQueryRunner({
        existingTables: ['tows_strategy_factors'],
        tableSchemas: { tows_strategy_factors: wrongUniq },
      });
      await expect(create().up(r2.queryRunner)).rejects.toThrow(
        'IDX_tows_strategy_factors_swot_factor',
      );
    },
  );

  it.each(DIALECTS)(
    '$name propagates CREATE TABLE failure mid-run without creating downstream tables',
    async ({ create, quote }) => {
      const { queryRunner, calls } = createFakeQueryRunner({
        failWhenIncludes: {
          pattern: `CREATE TABLE ${quote}strategy_proposals${quote}`,
          error: new Error('Simulated CREATE TABLE failure'),
        },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'Simulated CREATE TABLE failure',
      );
      expect(
        calls.some((c) =>
          c.sql.includes(`CREATE TABLE ${quote}tows_matrices${quote}`),
        ),
      ).toBe(true);
      expect(
        calls.some((c) =>
          c.sql.includes(
            `CREATE TABLE ${quote}strategy_proposal_decisions${quote}`,
          ),
        ),
      ).toBe(false);
    },
  );

  it.each(DIALECTS)(
    '$name refuses automatic rollback without executing SQL',
    async ({ create }) => {
      const { queryRunner, query } = createFakeQueryRunner();

      await expect(create().down(queryRunner)).rejects.toThrow(
        'Automatic rollback of the MD-10 TOWS & Strategy Decisions schema is disabled',
      );
      expect(query).not.toHaveBeenCalled();
    },
  );

  it('keeps StrategyProposalDecision strictly append-only (no updatedAt or deletedAt)', () => {
    const decisionColumns = getMetadataArgsStorage()
      .columns.filter((c) => c.target === StrategyProposalDecision)
      .map((c) => String(c.propertyName));

    expect(decisionColumns).not.toContain('updatedAt');
    expect(decisionColumns).not.toContain('deletedAt');
    expect(decisionColumns).toContain('createdAt');
    expect(decisionColumns).toContain('snapshotBefore');
    expect(decisionColumns).toContain('snapshotAfter');
    expect(decisionColumns).toContain('actorId');
  });

  it('aligns all 12 MD-10 entity timestamps with dialect column type and precision 6', async () => {
    const entities = [
      TowsMatrix,
      TowsStrategy,
      TowsStrategyFactor,
      StrategyRecommendationRun,
      StrategyProposal,
      StrategyProposalFactor,
      StrategyProposalDecision,
    ];
    const expectedType = getDateTimeColumnType();
    const temporalCols = getMetadataArgsStorage().columns.filter(
      (col) =>
        entities.includes(col.target as typeof TowsMatrix) &&
        ['createdAt', 'updatedAt', 'decidedAt'].includes(String(col.propertyName)),
    );

    expect(temporalCols).toHaveLength(12);
    expect(temporalCols.map((c) => c.options.type)).toEqual(
      Array(12).fill(expectedType),
    );
    expect(temporalCols.every((c) => c.options.precision === 6)).toBe(true);

    const mysql = createFakeQueryRunner();
    const postgres = createFakeQueryRunner();
    await new MysqlMd10().up(mysql.queryRunner);
    await new PostgresMd10().up(postgres.queryRunner);
    const mysqlSql = mysql.calls.map((c) => c.sql).join('\n');
    const postgresSql = postgres.calls.map((c) => c.sql).join('\n');

    expect(mysqlSql.match(/datetime\(6\)/gi) ?? []).toHaveLength(12);
    expect(
      postgresSql.match(/TIMESTAMP\(6\) WITH TIME ZONE/gi) ?? [],
    ).toHaveLength(12);
    expect(postgresSql).not.toMatch(/TIMESTAMP\(6\)(?! WITH TIME ZONE)/);
  });

  it('enforces CHK_strategy_proposals_tows_strategy_matrix consistently in both migrations and StrategyProposal entity metadata', async () => {
    const proposalChecks = getMetadataArgsStorage().checks.filter(
      (c) => c.target === StrategyProposal,
    );
    const matrixGuard = proposalChecks.find(
      (c) => c.name === 'CHK_strategy_proposals_tows_strategy_matrix',
    );
    expect(matrixGuard).toBeDefined();
    expect(matrixGuard?.expression).toBe(
      'tows_strategy_id IS NULL OR tows_matrix_id IS NOT NULL',
    );

    const mysql = createFakeQueryRunner();
    const postgres = createFakeQueryRunner();
    await new MysqlMd10().up(mysql.queryRunner);
    await new PostgresMd10().up(postgres.queryRunner);
    const mysqlSql = mysql.calls.map((c) => c.sql).join('\n');
    const postgresSql = postgres.calls.map((c) => c.sql).join('\n');

    expect(mysqlSql).toMatch(
      /CONSTRAINT\s+`CHK_strategy_proposals_tows_strategy_matrix`\s+CHECK\s*\(`tows_strategy_id`\s+IS\s+NULL\s+OR\s+`tows_matrix_id`\s+IS\s+NOT\s+NULL\)/i,
    );
    expect(postgresSql).toMatch(
      /CONSTRAINT\s+"CHK_strategy_proposals_tows_strategy_matrix"\s+CHECK\s*\("tows_strategy_id"\s+IS\s+NULL\s+OR\s+"tows_matrix_id"\s+IS\s+NOT\s+NULL\)/i,
    );

    // Verify the guard expression rejects tows_strategy_id != NULL when tows_matrix_id IS NULL
    const satisfiesConstraint = (
      towsStrategyId: string | null,
      towsMatrixId: string | null,
    ) => towsStrategyId === null || towsMatrixId !== null;

    expect(satisfiesConstraint('strat-1', null)).toBe(false);
    expect(satisfiesConstraint('strat-1', 'matrix-1')).toBe(true);
    expect(satisfiesConstraint(null, 'matrix-1')).toBe(true);
    expect(satisfiesConstraint(null, null)).toBe(true);
  });

  it('uses gen_random_uuid() without uuid-ossp dependency in PostgreSQL migration and preserves varchar(36) in MySQL', async () => {
    const mysql = createFakeQueryRunner();
    const postgres = createFakeQueryRunner();
    await new MysqlMd10().up(mysql.queryRunner);
    await new PostgresMd10().up(postgres.queryRunner);
    const mysqlSql = mysql.calls.map((c) => c.sql).join('\n');
    const postgresSql = postgres.calls.map((c) => c.sql).join('\n');

    expect(postgresSql.match(/DEFAULT gen_random_uuid\(\)/g) ?? []).toHaveLength(
      5,
    );
    expect(postgresSql).not.toContain('uuid_generate_v4');
    expect(postgresSql).not.toContain('uuid-ossp');
    expect(mysqlSql).toContain('varchar(36)');
    expect(mysqlSql).not.toContain('gen_random_uuid');
    expect(mysqlSql).not.toContain('uuid_generate_v4');
  });

  it.each(DIALECTS)(
    '$name skips pre-existing valid table with CHECK constraints cleanly on resume',
    async ({ isPostgres, create, quote }) => {
      const { queryRunner, calls } = createFakeQueryRunner({
        existingTables: ['tows_matrices'],
        tableSchemas: {
          tows_matrices: createValidTowsMatrixSchema(isPostgres),
        },
      });

      await create().up(queryRunner);

      expect(
        calls.some((c) =>
          c.sql.includes(`CREATE TABLE ${quote}tows_matrices${quote}`),
        ),
      ).toBe(false);
      expect(
        calls.some((c) =>
          c.sql.includes(`CREATE TABLE ${quote}tows_strategies${quote}`),
        ),
      ).toBe(true);
      expect(calls.some((c) => /^\s*DROP TABLE\b/i.test(c.sql))).toBe(false);
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when an existing table temporal column has wrong datetime precision',
    async ({ isPostgres, create }) => {
      const schema = createValidTowsFactorSchema(isPostgres);
      const createdAt = schema.columns.find((c) => c.column_name === 'created_at');
      if (createdAt) createdAt.datetime_precision = 0;

      const { queryRunner, calls } = createFakeQueryRunner({
        existingTables: ['tows_strategy_factors'],
        tableSchemas: { tows_strategy_factors: schema },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'has datetime precision 0, expected 6',
      );
      expect(calls.some((c) => /^\s*(DROP|CREATE) TABLE\b/i.test(c.sql))).toBe(
        false,
      );
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when an existing table is missing a required CHECK constraint',
    async ({ isPostgres, create }) => {
      const schema = createValidTowsMatrixSchema(isPostgres);
      schema.checks = (schema.checks ?? []).filter(
        (c) => c.constraint_name !== 'CHK_tows_matrices_scope_item',
      );

      const { queryRunner, calls } = createFakeQueryRunner({
        existingTables: ['tows_matrices'],
        tableSchemas: { tows_matrices: schema },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'missing CHECK constraint "CHK_tows_matrices_scope_item"',
      );
      expect(calls.some((c) => /^\s*(DROP|CREATE) TABLE\b/i.test(c.sql))).toBe(
        false,
      );
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when an existing table CHECK constraint definition does not match',
    async ({ isPostgres, create }) => {
      const schema = createValidTowsMatrixSchema(isPostgres);
      const scopeCheck = (schema.checks ?? []).find(
        (c) => c.constraint_name === 'CHK_tows_matrices_scope_item',
      );
      if (scopeCheck) scopeCheck.check_clause = '(1 = 1)';

      const { queryRunner, calls } = createFakeQueryRunner({
        existingTables: ['tows_matrices'],
        tableSchemas: { tows_matrices: schema },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'CHECK constraint "CHK_tows_matrices_scope_item" does not match expected definition',
      );
      expect(calls.some((c) => /^\s*(DROP|CREATE) TABLE\b/i.test(c.sql))).toBe(
        false,
      );
    },
  );

  it('PostgreSQL verifyExistingTable uses ordinal-matched key_column_usage join (no constraint_column_usage Cartesian product)', async () => {
    const { queryRunner, calls } = createFakeQueryRunner({
      existingTables: ['strategy_proposals'],
      tableSchemas: {
        strategy_proposals: createValidStrategyProposalSchema(true),
      },
    });

    await new PostgresMd10().up(queryRunner);

    const fkQuery = calls.find(
      (c) =>
        /referential_constraints/i.test(c.sql) && /FOREIGN KEY/i.test(c.sql),
    );
    expect(fkQuery).toBeDefined();
    expect(fkQuery?.sql).toContain('information_schema.key_column_usage rcu');
    expect(fkQuery?.sql).toContain(
      'kcu.position_in_unique_constraint = rcu.ordinal_position',
    );
    expect(fkQuery?.sql).not.toContain('constraint_column_usage');
  });

  it.each(DIALECTS)(
    '$name verifies 2- and 3-column composite FKs and all realistic CHECK catalog clauses cleanly on resume',
    async ({ isPostgres, create, quote }) => {
      const { queryRunner, calls } = createFakeQueryRunner({
        existingTables: ['strategy_proposals', 'strategy_proposal_decisions'],
        tableSchemas: {
          strategy_proposals: createValidStrategyProposalSchema(isPostgres),
          strategy_proposal_decisions:
            createValidProposalDecisionSchema(isPostgres),
        },
      });

      await create().up(queryRunner);

      expect(
        calls.some((c) =>
          c.sql.includes(`CREATE TABLE ${quote}strategy_proposals${quote}`),
        ),
      ).toBe(false);
      expect(
        calls.some((c) =>
          c.sql.includes(
            `CREATE TABLE ${quote}strategy_proposal_decisions${quote}`,
          ),
        ),
      ).toBe(false);
      expect(calls.some((c) => /^\s*DROP TABLE\b/i.test(c.sql))).toBe(false);
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when composite FK has wrong column order, wrong referenced table, wrong ON DELETE rule, or Cartesian duplicate rows',
    async ({ isPostgres, create }) => {
      // 1. Source columns in wrong order
      const wrongSourceOrder = createValidTowsFactorSchema(isPostgres);
      const fkRows1 = wrongSourceOrder.foreignKeys.filter(
        (f) => f.constraint_name === 'FK_tows_strategy_factors_strategy_swot',
      );
      [fkRows1[0].column_name, fkRows1[1].column_name] = [
        fkRows1[1].column_name,
        fkRows1[0].column_name,
      ];
      await expect(
        create().up(
          createFakeQueryRunner({
            existingTables: ['tows_strategy_factors'],
            tableSchemas: { tows_strategy_factors: wrongSourceOrder },
          }).queryRunner,
        ),
      ).rejects.toThrow('FK_tows_strategy_factors_strategy_swot');

      // 2. Referenced columns in wrong order
      const wrongRefOrder = createValidTowsFactorSchema(isPostgres);
      const fkRows2 = wrongRefOrder.foreignKeys.filter(
        (f) => f.constraint_name === 'FK_tows_strategy_factors_strategy_swot',
      );
      [fkRows2[0].referenced_column_name, fkRows2[1].referenced_column_name] = [
        fkRows2[1].referenced_column_name,
        fkRows2[0].referenced_column_name,
      ];
      await expect(
        create().up(
          createFakeQueryRunner({
            existingTables: ['tows_strategy_factors'],
            tableSchemas: { tows_strategy_factors: wrongRefOrder },
          }).queryRunner,
        ),
      ).rejects.toThrow('FK_tows_strategy_factors_strategy_swot');

      // 3. Wrong referenced table
      const wrongRefTable = createValidTowsFactorSchema(isPostgres);
      for (const fk of wrongRefTable.foreignKeys) {
        if (fk.constraint_name === 'FK_tows_strategy_factors_strategy_swot') {
          fk.referenced_table_name = 'wrong_table';
        }
      }
      await expect(
        create().up(
          createFakeQueryRunner({
            existingTables: ['tows_strategy_factors'],
            tableSchemas: { tows_strategy_factors: wrongRefTable },
          }).queryRunner,
        ),
      ).rejects.toThrow('FK_tows_strategy_factors_strategy_swot');

      // 4. Wrong ON DELETE rule
      const wrongDeleteRule = createValidTowsFactorSchema(isPostgres);
      for (const fk of wrongDeleteRule.foreignKeys) {
        if (fk.constraint_name === 'FK_tows_strategy_factors_strategy_swot') {
          fk.delete_rule = 'CASCADE';
        }
      }
      await expect(
        create().up(
          createFakeQueryRunner({
            existingTables: ['tows_strategy_factors'],
            tableSchemas: { tows_strategy_factors: wrongDeleteRule },
          }).queryRunner,
        ),
      ).rejects.toThrow('FK_tows_strategy_factors_strategy_swot');

      // 5. Duplicated rows (Cartesian product symptom on 2-column composite FK)
      const duplicatedRows = createValidTowsFactorSchema(isPostgres);
      duplicatedRows.foreignKeys.push(
        ...duplicatedRows.foreignKeys.filter(
          (f) => f.constraint_name === 'FK_tows_strategy_factors_strategy_swot',
        ),
      );
      await expect(
        create().up(
          createFakeQueryRunner({
            existingTables: ['tows_strategy_factors'],
            tableSchemas: { tows_strategy_factors: duplicatedRows },
          }).queryRunner,
        ),
      ).rejects.toThrow('FK_tows_strategy_factors_strategy_swot');
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when weakened/inverted CHECK definitions share the same constraint name',
    async ({ isPostgres, create }) => {
      // 1. Inverted CHK_strategy_proposals_tows_strategy_matrix
      const invertedGuard = createValidStrategyProposalSchema(isPostgres);
      const guard = invertedGuard.checks?.find(
        (c) => c.constraint_name === 'CHK_strategy_proposals_tows_strategy_matrix',
      );
      if (guard) {
        guard.check_clause =
          '((tows_strategy_id IS NOT NULL) OR (tows_matrix_id IS NULL))';
      }
      await expect(
        create().up(
          createFakeQueryRunner({
            existingTables: ['strategy_proposals'],
            tableSchemas: { strategy_proposals: invertedGuard },
          }).queryRunner,
        ),
      ).rejects.toThrow('CHK_strategy_proposals_tows_strategy_matrix');

      // 2. Wrong score upper bound (1..10 instead of 1..5)
      const wrongScore = createValidStrategyProposalSchema(isPostgres);
      const suit = wrongScore.checks?.find(
        (c) => c.constraint_name === 'CHK_strategy_proposals_suitability',
      );
      if (suit) {
        suit.check_clause =
          '((suitability_score IS NULL) OR ((suitability_score >= 1) AND (suitability_score <= 10)))';
      }
      await expect(
        create().up(
          createFakeQueryRunner({
            existingTables: ['strategy_proposals'],
            tableSchemas: { strategy_proposals: wrongScore },
          }).queryRunner,
        ),
      ).rejects.toThrow('CHK_strategy_proposals_suitability');

      // 3. Wrong version lower bound (>= 0 instead of >= 1)
      const wrongVersion = createValidTowsMatrixSchema(isPostgres);
      const ver = wrongVersion.checks?.find(
        (c) => c.constraint_name === 'CHK_tows_matrices_version',
      );
      if (ver) ver.check_clause = '(version_number >= 0)';
      await expect(
        create().up(
          createFakeQueryRunner({
            existingTables: ['tows_matrices'],
            tableSchemas: { tows_matrices: wrongVersion },
          }).queryRunner,
        ),
      ).rejects.toThrow('CHK_tows_matrices_version');

      // 4. Decision prev_status missing UNDER_REVIEW / REVISED
      const missingStatusEnum = createValidProposalDecisionSchema(isPostgres);
      const prevStatus = missingStatusEnum.checks?.find(
        (c) => c.constraint_name === 'CHK_strategy_decisions_prev_status',
      );
      if (prevStatus) {
        prevStatus.check_clause =
          "(previous_status IS NULL OR previous_status IN ('PROPOSED', 'ACCEPTED', 'REJECTED'))";
      }
      await expect(
        create().up(
          createFakeQueryRunner({
            existingTables: ['strategy_proposal_decisions'],
            tableSchemas: { strategy_proposal_decisions: missingStatusEnum },
          }).queryRunner,
        ),
      ).rejects.toThrow('CHK_strategy_decisions_prev_status');

      // 5. Decision action_type missing EDITED / SUBMITTED_FOR_REVIEW
      const missingActionEnum = createValidProposalDecisionSchema(isPostgres);
      const actionChk = missingActionEnum.checks?.find(
        (c) => c.constraint_name === 'CHK_strategy_decisions_action',
      );
      if (actionChk) {
        actionChk.check_clause =
          "(action_type IN ('CREATED', 'EVALUATED', 'ACCEPTED', 'REJECTED', 'REVISED'))";
      }
      await expect(
        create().up(
          createFakeQueryRunner({
            existingTables: ['strategy_proposal_decisions'],
            tableSchemas: { strategy_proposal_decisions: missingActionEnum },
          }).queryRunner,
        ),
      ).rejects.toThrow('CHK_strategy_decisions_action');
    },
  );
});
