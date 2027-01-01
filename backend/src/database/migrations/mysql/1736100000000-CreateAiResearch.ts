import { MigrationInterface, QueryRunner } from 'typeorm';
import { researchUrlFingerprint } from '../../../modules/research/canonical-url';

interface ColumnMetadataRow {
  column_name?: string;
  COLUMN_NAME?: string;
  data_type?: string;
  DATA_TYPE?: string;
  max_length?: string | number | null;
  CHARACTER_MAXIMUM_LENGTH?: string | number | null;
  is_nullable?: string;
  IS_NULLABLE?: string;
}

interface IndexMetadataRow {
  index_name?: string;
  INDEX_NAME?: string;
  non_unique?: string | number;
  NON_UNIQUE?: string | number;
  column_name?: string;
  COLUMN_NAME?: string;
}

interface PrimaryKeyRow {
  column_name?: string;
  COLUMN_NAME?: string;
}

interface ForeignKeyRow {
  constraint_name?: string;
  CONSTRAINT_NAME?: string;
  column_name?: string;
  COLUMN_NAME?: string;
  referenced_table_name?: string;
  REFERENCED_TABLE_NAME?: string;
  referenced_column_name?: string;
  REFERENCED_COLUMN_NAME?: string;
  delete_rule?: string;
  DELETE_RULE?: string;
}

interface CheckConstraintRow {
  check_clause?: string;
  CHECK_CLAUSE?: string;
}

interface TableMetadataRow {
  table_name?: string;
  TABLE_NAME?: string;
}

interface SourceRow {
  id: string;
  url: string | null;
  canonical_url_hash?: string | null;
}

interface CountRow {
  cnt?: string | number;
  CNT?: string | number;
}

interface DuplicateHashRow {
  canonical_url_hash: string;
  cnt?: string | number;
  CNT?: string | number;
}

interface ExpectedColumnSpec {
  name: string;
  dataType: string;
  maxLength?: number;
  nullable: boolean;
}

interface ExpectedForeignKeySpec {
  name: string;
  column: string;
  referencedTable: string;
  referencedColumn: string;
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
}

const AI_RESEARCH_TABLES = [
  'research_runs',
  'research_results',
  'research_suggestions',
  'research_suggestion_evidence',
] as const;

type AiResearchTableName = (typeof AI_RESEARCH_TABLES)[number];

const MYSQL_TABLE_SPECS: Record<AiResearchTableName, ExpectedTableSpec> = {
  research_runs: {
    columns: [
      { name: 'id', dataType: 'varchar', maxLength: 36, nullable: false },
      { name: 'query', dataType: 'text', nullable: false },
      { name: 'scope', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'item_id', dataType: 'varchar', maxLength: 36, nullable: true },
      { name: 'period', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'requested_filters', dataType: 'json', nullable: true },
      { name: 'applied_filters', dataType: 'json', nullable: true },
      { name: 'synthesis_result_ids', dataType: 'json', nullable: true },
      { name: 'status', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'search_provider', dataType: 'varchar', maxLength: 40, nullable: false },
      { name: 'provider_request_id', dataType: 'varchar', maxLength: 200, nullable: true },
      { name: 'provider_error_code', dataType: 'varchar', maxLength: 40, nullable: true },
      { name: 'llm_provider', dataType: 'varchar', maxLength: 40, nullable: true },
      { name: 'llm_model', dataType: 'varchar', maxLength: 100, nullable: true },
      { name: 'llm_error_code', dataType: 'varchar', maxLength: 40, nullable: true },
      { name: 'retrieved_at', dataType: 'datetime', nullable: true },
      { name: 'created_by', dataType: 'varchar', maxLength: 36, nullable: false },
      { name: 'output_swot_id', dataType: 'varchar', maxLength: 36, nullable: true },
      { name: 'created_at', dataType: 'datetime', nullable: false },
      { name: 'updated_at', dataType: 'datetime', nullable: false },
    ],
    primaryKey: ['id'],
    foreignKeys: [
      {
        name: 'FK_research_runs_item',
        column: 'item_id',
        referencedTable: 'procurement_items',
        referencedColumn: 'id',
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_research_runs_creator',
        column: 'created_by',
        referencedTable: 'users',
        referencedColumn: 'id',
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_research_runs_output_swot',
        column: 'output_swot_id',
        referencedTable: 'swot_analyses',
        referencedColumn: 'id',
        deleteRule: 'RESTRICT',
      },
    ],
    indexes: [
      {
        name: 'IDX_research_runs_owner_created',
        unique: false,
        columns: ['created_by', 'created_at'],
      },
      {
        name: 'IDX_research_runs_scope_item_period',
        unique: false,
        columns: ['scope', 'item_id', 'period'],
      },
    ],
  },
  research_results: {
    columns: [
      { name: 'id', dataType: 'varchar', maxLength: 36, nullable: false },
      { name: 'run_id', dataType: 'varchar', maxLength: 36, nullable: false },
      { name: 'origin', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'provider_result_id', dataType: 'varchar', maxLength: 200, nullable: true },
      { name: 'title', dataType: 'varchar', maxLength: 500, nullable: false },
      { name: 'url', dataType: 'varchar', maxLength: 2048, nullable: true },
      { name: 'snippet', dataType: 'text', nullable: false },
      { name: 'publisher', dataType: 'varchar', maxLength: 255, nullable: true },
      { name: 'domain', dataType: 'varchar', maxLength: 255, nullable: true },
      { name: 'publication_date', dataType: 'date', nullable: true },
      { name: 'country_code', dataType: 'varchar', maxLength: 2, nullable: true },
      { name: 'retrieved_at', dataType: 'datetime', nullable: false },
      { name: 'result_fingerprint', dataType: 'char', maxLength: 64, nullable: false },
      { name: 'source_id', dataType: 'varchar', maxLength: 36, nullable: true },
      { name: 'created_at', dataType: 'datetime', nullable: false },
    ],
    primaryKey: ['id'],
    foreignKeys: [
      {
        name: 'FK_research_results_run',
        column: 'run_id',
        referencedTable: 'research_runs',
        referencedColumn: 'id',
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_research_results_source',
        column: 'source_id',
        referencedTable: 'sources',
        referencedColumn: 'id',
        deleteRule: 'RESTRICT',
      },
    ],
    indexes: [
      {
        name: 'UQ_research_results_run_fingerprint',
        unique: true,
        columns: ['run_id', 'result_fingerprint'],
      },
      {
        name: 'IDX_research_results_source',
        unique: false,
        columns: ['source_id'],
      },
    ],
  },
  research_suggestions: {
    columns: [
      { name: 'id', dataType: 'varchar', maxLength: 36, nullable: false },
      { name: 'run_id', dataType: 'varchar', maxLength: 36, nullable: false },
      { name: 'quadrant', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'claim_type', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'suggested_factor', dataType: 'text', nullable: false },
      { name: 'explanation', dataType: 'text', nullable: false },
      { name: 'review_status', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'reviewed_factor', dataType: 'text', nullable: true },
      { name: 'reviewed_quadrant', dataType: 'varchar', maxLength: 20, nullable: true },
      { name: 'reviewed_evidence_result_ids', dataType: 'json', nullable: true },
      { name: 'reviewed_by', dataType: 'varchar', maxLength: 36, nullable: true },
      { name: 'reviewed_at', dataType: 'datetime', nullable: true },
      { name: 'sort_order', dataType: 'int', nullable: false },
      { name: 'created_at', dataType: 'datetime', nullable: false },
    ],
    primaryKey: ['id'],
    foreignKeys: [
      {
        name: 'FK_research_suggestions_run',
        column: 'run_id',
        referencedTable: 'research_runs',
        referencedColumn: 'id',
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_research_suggestions_reviewer',
        column: 'reviewed_by',
        referencedTable: 'users',
        referencedColumn: 'id',
        deleteRule: 'SET NULL',
      },
    ],
    indexes: [
      {
        name: 'IDX_research_suggestions_run_order',
        unique: false,
        columns: ['run_id', 'sort_order'],
      },
    ],
  },
  research_suggestion_evidence: {
    columns: [
      { name: 'id', dataType: 'varchar', maxLength: 36, nullable: false },
      { name: 'suggestion_id', dataType: 'varchar', maxLength: 36, nullable: false },
      { name: 'result_id', dataType: 'varchar', maxLength: 36, nullable: false },
      { name: 'excerpt', dataType: 'text', nullable: false },
      { name: 'created_at', dataType: 'datetime', nullable: false },
    ],
    primaryKey: ['id'],
    foreignKeys: [
      {
        name: 'FK_research_suggestion_evidence_suggestion',
        column: 'suggestion_id',
        referencedTable: 'research_suggestions',
        referencedColumn: 'id',
        deleteRule: 'RESTRICT',
      },
      {
        name: 'FK_research_suggestion_evidence_result',
        column: 'result_id',
        referencedTable: 'research_results',
        referencedColumn: 'id',
        deleteRule: 'RESTRICT',
      },
    ],
    indexes: [
      {
        name: 'UQ_research_suggestion_evidence_pair',
        unique: true,
        columns: ['suggestion_id', 'result_id'],
      },
      {
        name: 'IDX_research_suggestion_evidence_result',
        unique: false,
        columns: ['result_id'],
      },
    ],
  },
};

export class CreateAiResearch1736100000000 implements MigrationInterface {
  name = 'CreateAiResearch1736100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Validate existing source URLs and canonical duplicates BEFORE any DDL.
    // MySQL 8.4 executes implicit commits around DDL, so operational write-quiescence
    // (stopping old backend writers) is mandatory during this migration window.
    const initialSources = (await queryRunner.query(
      'SELECT `id`, `url` FROM `sources` WHERE `url` IS NOT NULL',
    )) as Array<{ id: string; url: string }>;
    this.validateSourceRows(initialSources);

    // 2. Inspect existing `sources` columns to support safe resume after partial failure.
    const sourceColumns = (await queryRunner.query(`
      SELECT
        \`COLUMN_NAME\` AS \`column_name\`,
        \`DATA_TYPE\` AS \`data_type\`,
        \`CHARACTER_MAXIMUM_LENGTH\` AS \`max_length\`,
        \`IS_NULLABLE\` AS \`is_nullable\`
      FROM \`INFORMATION_SCHEMA\`.\`COLUMNS\`
      WHERE \`TABLE_SCHEMA\` = DATABASE()
        AND \`TABLE_NAME\` = 'sources'
        AND \`COLUMN_NAME\` IN ('title', 'canonical_url_hash')
    `)) as ColumnMetadataRow[];

    const columnMap = new Map<string, ColumnMetadataRow>();
    for (const row of sourceColumns) {
      const name = String(row.column_name ?? row.COLUMN_NAME ?? '').toLowerCase();
      if (name) {
        columnMap.set(name, row);
      }
    }

    const titleCol = columnMap.get('title');
    const titleMaxLen = Number(
      titleCol?.max_length ?? titleCol?.CHARACTER_MAXIMUM_LENGTH ?? 0,
    );
    const titleType = String(
      titleCol?.data_type ?? titleCol?.DATA_TYPE ?? '',
    ).toLowerCase();
    if (!titleCol || titleType !== 'varchar' || titleMaxLen < 500) {
      await queryRunner.query(
        'ALTER TABLE `sources` MODIFY COLUMN `title` varchar(500) NOT NULL',
      );
    }

    const hashCol = columnMap.get('canonical_url_hash');
    if (hashCol) {
      const hashType = String(
        hashCol.data_type ?? hashCol.DATA_TYPE ?? '',
      ).toLowerCase();
      const hashMaxLen = Number(
        hashCol.max_length ?? hashCol.CHARACTER_MAXIMUM_LENGTH ?? 0,
      );
      if (hashType !== 'char' || hashMaxLen !== 64) {
        throw new Error(
          `AI Research migration stopped: existing column "sources.canonical_url_hash" has unexpected type "${hashType}(${hashMaxLen})"; expected char(64).`,
        );
      }
    } else {
      await queryRunner.query(
        'ALTER TABLE `sources` ADD COLUMN `canonical_url_hash` char(64) NULL',
      );
    }

    // 3. Re-read ALL sources after schema step so any resumed or late rows are validated
    // and backfilled without trusting a stale pre-DDL snapshot.
    const currentSources = (await queryRunner.query(
      'SELECT `id`, `url`, `canonical_url_hash` FROM `sources`',
    )) as SourceRow[];
    const urlSources = currentSources.filter(
      (row): row is { id: string; url: string; canonical_url_hash?: string | null } =>
        row.url !== null && row.url !== undefined,
    );

    const orphanedHashes = currentSources.filter(
      (row) =>
        (row.url === null || row.url === undefined) &&
        row.canonical_url_hash !== null &&
        row.canonical_url_hash !== undefined,
    );
    if (orphanedHashes.length > 0) {
      throw new Error(
        `AI Research migration stopped: source ${orphanedHashes[0].id} has canonical_url_hash set while url is NULL. Resolve manually without deleting provenance.`,
      );
    }

    const expectedHashes = this.validateSourceRows(urlSources);
    for (const source of urlSources) {
      const expectedHash = expectedHashes.get(source.id)!;
      if (source.canonical_url_hash !== expectedHash) {
        await queryRunner.query(
          'UPDATE `sources` SET `canonical_url_hash` = ? WHERE `id` = ?',
          [expectedHash, source.id],
        );
      }
    }

    // 4. Verify post-backfill invariants BEFORE creating the unique index.
    const nullHashRows = (await queryRunner.query(
      'SELECT COUNT(*) AS `cnt` FROM `sources` WHERE `url` IS NOT NULL AND `canonical_url_hash` IS NULL',
    )) as CountRow[];
    const remainingNullCount = Number(
      nullHashRows[0]?.cnt ?? nullHashRows[0]?.CNT ?? 0,
    );
    if (remainingNullCount > 0) {
      throw new Error(
        `AI Research migration stopped before creating unique index: ${remainingNullCount} source row(s) with URL still have NULL canonical_url_hash. Confirm write-quiescence and re-run migration.`,
      );
    }

    const duplicateHashRows = (await queryRunner.query(`
      SELECT \`canonical_url_hash\`, COUNT(*) AS \`cnt\`
      FROM \`sources\`
      WHERE \`canonical_url_hash\` IS NOT NULL
      GROUP BY \`canonical_url_hash\`
      HAVING COUNT(*) > 1
    `)) as DuplicateHashRow[];
    if (duplicateHashRows.length > 0) {
      throw new Error(
        `AI Research migration stopped before creating unique index: duplicate canonical_url_hash detected (${duplicateHashRows[0].canonical_url_hash}). Do not auto-delete or merge sources; resolve manually.`,
      );
    }

    // 5. Ensure unique index exists and matches the expected UNIQUE(canonical_url_hash) definition.
    const indexRows = (await queryRunner.query(`
      SELECT
        \`INDEX_NAME\` AS \`index_name\`,
        \`NON_UNIQUE\` AS \`non_unique\`,
        \`COLUMN_NAME\` AS \`column_name\`
      FROM \`INFORMATION_SCHEMA\`.\`STATISTICS\`
      WHERE \`TABLE_SCHEMA\` = DATABASE()
        AND \`TABLE_NAME\` = 'sources'
        AND \`INDEX_NAME\` = 'UQ_sources_canonical_url_hash'
      ORDER BY \`SEQ_IN_INDEX\`
    `)) as IndexMetadataRow[];

    if (indexRows.length > 0) {
      const isValidUniqueIndex =
        indexRows.length === 1 &&
        Number(indexRows[0].non_unique ?? indexRows[0].NON_UNIQUE ?? 1) === 0 &&
        String(indexRows[0].column_name ?? indexRows[0].COLUMN_NAME ?? '').toLowerCase() ===
          'canonical_url_hash';
      if (!isValidUniqueIndex) {
        throw new Error(
          'AI Research migration stopped: existing index "UQ_sources_canonical_url_hash" does not match expected UNIQUE(canonical_url_hash) definition.',
        );
      }
    } else {
      await queryRunner.query(
        'CREATE UNIQUE INDEX `UQ_sources_canonical_url_hash` ON `sources` (`canonical_url_hash`)',
      );
    }

    // 6. Ensure `CHK_swot_factors_origin` includes AI_RESEARCH (resumable if prior run dropped it).
    const checkRows = (await queryRunner.query(`
      SELECT \`CHECK_CLAUSE\` AS \`check_clause\`
      FROM \`INFORMATION_SCHEMA\`.\`CHECK_CONSTRAINTS\`
      WHERE \`CONSTRAINT_SCHEMA\` = DATABASE()
        AND \`CONSTRAINT_NAME\` = 'CHK_swot_factors_origin'
    `)) as CheckConstraintRow[];
    const checkClause = String(
      checkRows[0]?.check_clause ?? checkRows[0]?.CHECK_CLAUSE ?? '',
    );
    const hasAiResearchOrigin = checkClause.includes('AI_RESEARCH');

    if (!hasAiResearchOrigin) {
      if (checkRows.length > 0) {
        await queryRunner.query(
          'ALTER TABLE `swot_factors` DROP CHECK `CHK_swot_factors_origin`',
        );
      }
      await queryRunner.query(`
        ALTER TABLE \`swot_factors\`
          ADD CONSTRAINT \`CHK_swot_factors_origin\`
          CHECK (\`origin\` IN ('RULE_GENERATED', 'USER_ENTERED', 'AI_RESEARCH', 'LEGACY_UNATTRIBUTED'))
      `);
    }

    // 7. Create missing AI Research tables, or strictly verify any pre-existing table schema
    // (columns, types, nullability, PK, FKs, and indexes with column order/uniqueness).
    // Never auto-drop or recreate an existing table.
    const existingTableRows = (await queryRunner.query(`
      SELECT \`TABLE_NAME\` AS \`table_name\`
      FROM \`INFORMATION_SCHEMA\`.\`TABLES\`
      WHERE \`TABLE_SCHEMA\` = DATABASE()
        AND \`TABLE_NAME\` IN ('research_runs', 'research_results', 'research_suggestions', 'research_suggestion_evidence')
    `)) as TableMetadataRow[];
    const existingTables = new Set(
      existingTableRows
        .map((row) => String(row.table_name ?? row.TABLE_NAME ?? '').toLowerCase())
        .filter((name) =>
          (AI_RESEARCH_TABLES as readonly string[]).includes(name),
        ),
    );

    for (const tableName of AI_RESEARCH_TABLES) {
      if (existingTables.has(tableName)) {
        await this.verifyExistingTable(queryRunner, tableName);
      }
    }

    if (!existingTables.has('research_runs')) {
      await queryRunner.query(`
        CREATE TABLE \`research_runs\` (
          \`id\` varchar(36) NOT NULL,
          \`query\` text NOT NULL,
          \`scope\` varchar(20) NOT NULL,
          \`item_id\` varchar(36) NULL,
          \`period\` varchar(20) NOT NULL,
          \`requested_filters\` json NULL,
          \`applied_filters\` json NULL,
          \`synthesis_result_ids\` json NULL,
          \`status\` varchar(20) NOT NULL DEFAULT 'CREATED',
          \`search_provider\` varchar(40) NOT NULL DEFAULT 'TAVILY',
          \`provider_request_id\` varchar(200) NULL,
          \`provider_error_code\` varchar(40) NULL,
          \`llm_provider\` varchar(40) NULL,
          \`llm_model\` varchar(100) NULL,
          \`llm_error_code\` varchar(40) NULL,
          \`retrieved_at\` datetime(6) NULL,
          \`created_by\` varchar(36) NOT NULL,
          \`output_swot_id\` varchar(36) NULL,
          \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
          \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
          PRIMARY KEY (\`id\`),
          CONSTRAINT \`CHK_research_run_scope_item\`
            CHECK ((\`scope\` = 'COMPANY_WIDE' AND \`item_id\` IS NULL) OR (\`scope\` = 'PRODUCT' AND \`item_id\` IS NOT NULL)),
          CONSTRAINT \`CHK_research_run_status\`
            CHECK (\`status\` IN ('CREATED', 'SEARCHING', 'SEARCHED', 'SYNTHESIZING', 'SYNTHESIZED', 'SEARCH_FAILED', 'SYNTHESIS_FAILED')),
          CONSTRAINT \`FK_research_runs_item\`
            FOREIGN KEY (\`item_id\`) REFERENCES \`procurement_items\`(\`id\`) ON DELETE RESTRICT,
          CONSTRAINT \`FK_research_runs_creator\`
            FOREIGN KEY (\`created_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT,
          CONSTRAINT \`FK_research_runs_output_swot\`
            FOREIGN KEY (\`output_swot_id\`) REFERENCES \`swot_analyses\`(\`id\`) ON DELETE RESTRICT,
          INDEX \`IDX_research_runs_owner_created\` (\`created_by\`, \`created_at\`),
          INDEX \`IDX_research_runs_scope_item_period\` (\`scope\`, \`item_id\`, \`period\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    }

    if (!existingTables.has('research_results')) {
      await queryRunner.query(`
        CREATE TABLE \`research_results\` (
          \`id\` varchar(36) NOT NULL,
          \`run_id\` varchar(36) NOT NULL,
          \`origin\` varchar(20) NOT NULL,
          \`provider_result_id\` varchar(200) NULL,
          \`title\` varchar(500) NOT NULL,
          \`url\` varchar(2048) NULL,
          \`snippet\` text NOT NULL,
          \`publisher\` varchar(255) NULL,
          \`domain\` varchar(255) NULL,
          \`publication_date\` date NULL,
          \`country_code\` varchar(2) NULL,
          \`retrieved_at\` datetime(6) NOT NULL,
          \`result_fingerprint\` char(64) NOT NULL,
          \`source_id\` varchar(36) NULL,
          \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
          PRIMARY KEY (\`id\`),
          CONSTRAINT \`CHK_research_result_origin\`
            CHECK (\`origin\` IN ('TAVILY', 'MANUAL', 'UPLOAD')),
          CONSTRAINT \`FK_research_results_run\`
            FOREIGN KEY (\`run_id\`) REFERENCES \`research_runs\`(\`id\`) ON DELETE RESTRICT,
          CONSTRAINT \`FK_research_results_source\`
            FOREIGN KEY (\`source_id\`) REFERENCES \`sources\`(\`id\`) ON DELETE RESTRICT,
          UNIQUE INDEX \`UQ_research_results_run_fingerprint\` (\`run_id\`, \`result_fingerprint\`),
          INDEX \`IDX_research_results_source\` (\`source_id\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    }

    if (!existingTables.has('research_suggestions')) {
      await queryRunner.query(`
        CREATE TABLE \`research_suggestions\` (
          \`id\` varchar(36) NOT NULL,
          \`run_id\` varchar(36) NOT NULL,
          \`quadrant\` varchar(20) NOT NULL,
          \`claim_type\` varchar(20) NOT NULL,
          \`suggested_factor\` text NOT NULL,
          \`explanation\` text NOT NULL,
          \`review_status\` varchar(20) NOT NULL DEFAULT 'PENDING',
          \`reviewed_factor\` text NULL,
          \`reviewed_quadrant\` varchar(20) NULL,
          \`reviewed_evidence_result_ids\` json NULL,
          \`reviewed_by\` varchar(36) NULL,
          \`reviewed_at\` datetime(6) NULL,
          \`sort_order\` int NOT NULL,
          \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
          PRIMARY KEY (\`id\`),
          CONSTRAINT \`CHK_research_suggestion_quadrant\`
            CHECK (\`quadrant\` IN ('STRENGTHS', 'WEAKNESSES', 'OPPORTUNITIES', 'THREATS')),
          CONSTRAINT \`CHK_research_suggestion_claim_type\`
            CHECK (\`claim_type\` IN ('FACT', 'INFERENCE', 'UNVERIFIED')),
          CONSTRAINT \`CHK_research_suggestion_review_status\`
            CHECK (\`review_status\` IN ('PENDING', 'ACCEPTED', 'REJECTED')),
          CONSTRAINT \`FK_research_suggestions_run\`
            FOREIGN KEY (\`run_id\`) REFERENCES \`research_runs\`(\`id\`) ON DELETE RESTRICT,
          CONSTRAINT \`FK_research_suggestions_reviewer\`
            FOREIGN KEY (\`reviewed_by\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL,
          INDEX \`IDX_research_suggestions_run_order\` (\`run_id\`, \`sort_order\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    }

    if (!existingTables.has('research_suggestion_evidence')) {
      await queryRunner.query(`
        CREATE TABLE \`research_suggestion_evidence\` (
          \`id\` varchar(36) NOT NULL,
          \`suggestion_id\` varchar(36) NOT NULL,
          \`result_id\` varchar(36) NOT NULL,
          \`excerpt\` text NOT NULL,
          \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
          PRIMARY KEY (\`id\`),
          CONSTRAINT \`FK_research_suggestion_evidence_suggestion\`
            FOREIGN KEY (\`suggestion_id\`) REFERENCES \`research_suggestions\`(\`id\`) ON DELETE RESTRICT,
          CONSTRAINT \`FK_research_suggestion_evidence_result\`
            FOREIGN KEY (\`result_id\`) REFERENCES \`research_results\`(\`id\`) ON DELETE RESTRICT,
          UNIQUE INDEX \`UQ_research_suggestion_evidence_pair\` (\`suggestion_id\`, \`result_id\`),
          INDEX \`IDX_research_suggestion_evidence_result\` (\`result_id\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    }
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    throw new Error(
      'Automatic rollback of the AI Research schema is disabled; preserve research provenance and use a controlled manual rollback.',
    );
  }

  private async verifyExistingTable(
    queryRunner: QueryRunner,
    tableName: AiResearchTableName,
  ): Promise<void> {
    const spec = MYSQL_TABLE_SPECS[tableName];

    // Columns (name, type, maxLength, nullability)
    const colRows = (await queryRunner.query(
      `SELECT
        \`COLUMN_NAME\` AS \`column_name\`,
        \`DATA_TYPE\` AS \`data_type\`,
        \`CHARACTER_MAXIMUM_LENGTH\` AS \`max_length\`,
        \`IS_NULLABLE\` AS \`is_nullable\`
      FROM \`INFORMATION_SCHEMA\`.\`COLUMNS\`
      WHERE \`TABLE_SCHEMA\` = DATABASE()
        AND \`TABLE_NAME\` = ?`,
      [tableName],
    )) as ColumnMetadataRow[];
    const colMap = new Map<string, ColumnMetadataRow>();
    for (const row of colRows) {
      const name = String(row.column_name ?? row.COLUMN_NAME ?? '').toLowerCase();
      if (name) colMap.set(name, row);
    }

    for (const expectedCol of spec.columns) {
      const actual = colMap.get(expectedCol.name);
      if (!actual) {
        throw new Error(
          `AI Research migration stopped: existing table "${tableName}" is missing column "${expectedCol.name}". Do not auto-drop or recreate; repair or restore from backup.`,
        );
      }
      const actualType = String(actual.data_type ?? actual.DATA_TYPE ?? '').toLowerCase();
      const actualMaxLen = Number(
        actual.max_length ?? actual.CHARACTER_MAXIMUM_LENGTH ?? 0,
      );
      const actualNullable =
        String(actual.is_nullable ?? actual.IS_NULLABLE ?? '').toUpperCase() === 'YES';

      if (actualType !== expectedCol.dataType) {
        throw new Error(
          `AI Research migration stopped: existing table "${tableName}" column "${expectedCol.name}" has type "${actualType}", expected "${expectedCol.dataType}".`,
        );
      }
      if (expectedCol.maxLength !== undefined && actualMaxLen !== expectedCol.maxLength) {
        throw new Error(
          `AI Research migration stopped: existing table "${tableName}" column "${expectedCol.name}" has length ${actualMaxLen}, expected ${expectedCol.maxLength}.`,
        );
      }
      if (actualNullable !== expectedCol.nullable) {
        throw new Error(
          `AI Research migration stopped: existing table "${tableName}" column "${expectedCol.name}" has nullable=${actualNullable}, expected ${expectedCol.nullable}.`,
        );
      }
    }

    // Primary Key
    const pkRows = (await queryRunner.query(
      `SELECT \`COLUMN_NAME\` AS \`column_name\`
      FROM \`INFORMATION_SCHEMA\`.\`KEY_COLUMN_USAGE\`
      WHERE \`TABLE_SCHEMA\` = DATABASE()
        AND \`TABLE_NAME\` = ?
        AND \`CONSTRAINT_NAME\` = 'PRIMARY'
      ORDER BY \`ORDINAL_POSITION\``,
      [tableName],
    )) as PrimaryKeyRow[];
    const actualPk = pkRows.map((row) =>
      String(row.column_name ?? row.COLUMN_NAME ?? '').toLowerCase(),
    );
    if (actualPk.join(',') !== spec.primaryKey.join(',')) {
      throw new Error(
        `AI Research migration stopped: existing table "${tableName}" has primary key (${actualPk.join(', ') || 'none'}), expected (${spec.primaryKey.join(', ')}).`,
      );
    }

    // Foreign Keys
    const fkRows = (await queryRunner.query(
      `SELECT
        kcu.\`CONSTRAINT_NAME\` AS \`constraint_name\`,
        kcu.\`COLUMN_NAME\` AS \`column_name\`,
        kcu.\`REFERENCED_TABLE_NAME\` AS \`referenced_table_name\`,
        kcu.\`REFERENCED_COLUMN_NAME\` AS \`referenced_column_name\`,
        rc.\`DELETE_RULE\` AS \`delete_rule\`
      FROM \`INFORMATION_SCHEMA\`.\`KEY_COLUMN_USAGE\` kcu
      JOIN \`INFORMATION_SCHEMA\`.\`REFERENTIAL_CONSTRAINTS\` rc
        ON rc.\`CONSTRAINT_SCHEMA\` = kcu.\`CONSTRAINT_SCHEMA\`
        AND rc.\`CONSTRAINT_NAME\` = kcu.\`CONSTRAINT_NAME\`
      WHERE kcu.\`TABLE_SCHEMA\` = DATABASE()
        AND kcu.\`TABLE_NAME\` = ?
        AND kcu.\`REFERENCED_TABLE_NAME\` IS NOT NULL`,
      [tableName],
    )) as ForeignKeyRow[];
    const fkMap = new Map<string, ForeignKeyRow>();
    for (const row of fkRows) {
      const name = String(row.constraint_name ?? row.CONSTRAINT_NAME ?? '');
      if (name) fkMap.set(name, row);
    }

    for (const expectedFk of spec.foreignKeys) {
      const actual = fkMap.get(expectedFk.name);
      if (!actual) {
        throw new Error(
          `AI Research migration stopped: existing table "${tableName}" is missing foreign key "${expectedFk.name}".`,
        );
      }
      const col = String(actual.column_name ?? actual.COLUMN_NAME ?? '').toLowerCase();
      const refTable = String(
        actual.referenced_table_name ?? actual.REFERENCED_TABLE_NAME ?? '',
      ).toLowerCase();
      const refCol = String(
        actual.referenced_column_name ?? actual.REFERENCED_COLUMN_NAME ?? '',
      ).toLowerCase();
      const deleteRule = String(actual.delete_rule ?? actual.DELETE_RULE ?? '').toUpperCase();

      if (
        col !== expectedFk.column ||
        refTable !== expectedFk.referencedTable ||
        refCol !== expectedFk.referencedColumn ||
        deleteRule !== expectedFk.deleteRule
      ) {
        throw new Error(
          `AI Research migration stopped: existing table "${tableName}" foreign key "${expectedFk.name}" does not match expected (${expectedFk.column} -> ${expectedFk.referencedTable}.${expectedFk.referencedColumn} ON DELETE ${expectedFk.deleteRule}).`,
        );
      }
    }

    // Indexes (uniqueness, exact columns, and column order)
    const idxRows = (await queryRunner.query(
      `SELECT
        \`INDEX_NAME\` AS \`index_name\`,
        \`NON_UNIQUE\` AS \`non_unique\`,
        \`COLUMN_NAME\` AS \`column_name\`
      FROM \`INFORMATION_SCHEMA\`.\`STATISTICS\`
      WHERE \`TABLE_SCHEMA\` = DATABASE()
        AND \`TABLE_NAME\` = ?
      ORDER BY \`INDEX_NAME\`, \`SEQ_IN_INDEX\``,
      [tableName],
    )) as IndexMetadataRow[];
    const idxMap = new Map<string, { unique: boolean; columns: string[] }>();
    for (const row of idxRows) {
      const name = String(row.index_name ?? row.INDEX_NAME ?? '');
      if (!name) continue;
      const isUnique = Number(row.non_unique ?? row.NON_UNIQUE ?? 1) === 0;
      const col = String(row.column_name ?? row.COLUMN_NAME ?? '').toLowerCase();
      const entry = idxMap.get(name) ?? { unique: isUnique, columns: [] };
      entry.columns.push(col);
      idxMap.set(name, entry);
    }

    for (const expectedIdx of spec.indexes) {
      const actual = idxMap.get(expectedIdx.name);
      if (!actual) {
        throw new Error(
          `AI Research migration stopped: existing table "${tableName}" is missing index "${expectedIdx.name}".`,
        );
      }
      if (
        actual.unique !== expectedIdx.unique ||
        actual.columns.join(',') !== expectedIdx.columns.join(',')
      ) {
        throw new Error(
          `AI Research migration stopped: existing table "${tableName}" index "${expectedIdx.name}" has definition (unique=${actual.unique}, columns=[${actual.columns.join(', ')}]), expected (unique=${expectedIdx.unique}, columns=[${expectedIdx.columns.join(', ')}]).`,
        );
      }
    }
  }

  private validateSourceRows(
    sources: Array<{ id: string; url: string }>,
  ): Map<string, string> {
    const hashToSourceId = new Map<string, string>();
    const sourceIdToHash = new Map<string, string>();

    for (const source of sources) {
      let fingerprint: string;
      try {
        fingerprint = researchUrlFingerprint(source.url);
      } catch {
        throw new Error(
          `AI Research migration stopped before schema changes: source ${source.id} has an invalid URL.`,
        );
      }
      const previousId = hashToSourceId.get(fingerprint);
      if (previousId) {
        throw new Error(
          `AI Research migration stopped before schema changes: sources ${previousId} and ${source.id} resolve to the same canonical URL.`,
        );
      }
      hashToSourceId.set(fingerprint, source.id);
      sourceIdToHash.set(source.id, fingerprint);
    }

    return sourceIdToHash;
  }
}
