import { MigrationInterface, QueryRunner } from 'typeorm';
import { researchUrlFingerprint } from '../../../modules/research/canonical-url';

interface ColumnMetadataRow {
  column_name?: string;
  data_type?: string;
  max_length?: string | number | null;
  is_nullable?: string;
}

interface IndexMetadataRow {
  index_name?: string;
  is_unique?: boolean | string;
  column_name?: string;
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

interface CheckConstraintRow {
  check_clause?: string;
}

interface TableMetadataRow {
  table_name?: string;
}

interface SourceRow {
  id: string;
  url: string | null;
  canonical_url_hash?: string | null;
}

interface CountRow {
  cnt?: string | number;
}

interface DuplicateHashRow {
  canonical_url_hash: string;
  cnt?: string | number;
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

const POSTGRES_TABLE_SPECS: Record<AiResearchTableName, ExpectedTableSpec> = {
  research_runs: {
    columns: [
      { name: 'id', dataType: 'uuid', nullable: false },
      { name: 'query', dataType: 'text', nullable: false },
      { name: 'scope', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'item_id', dataType: 'uuid', nullable: true },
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
      { name: 'retrieved_at', dataType: 'timestamp with time zone', nullable: true },
      { name: 'created_by', dataType: 'varchar', maxLength: 36, nullable: false },
      { name: 'output_swot_id', dataType: 'uuid', nullable: true },
      { name: 'created_at', dataType: 'timestamp with time zone', nullable: false },
      { name: 'updated_at', dataType: 'timestamp with time zone', nullable: false },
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
      { name: 'id', dataType: 'uuid', nullable: false },
      { name: 'run_id', dataType: 'uuid', nullable: false },
      { name: 'origin', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'provider_result_id', dataType: 'varchar', maxLength: 200, nullable: true },
      { name: 'title', dataType: 'varchar', maxLength: 500, nullable: false },
      { name: 'url', dataType: 'varchar', maxLength: 2048, nullable: true },
      { name: 'snippet', dataType: 'text', nullable: false },
      { name: 'publisher', dataType: 'varchar', maxLength: 255, nullable: true },
      { name: 'domain', dataType: 'varchar', maxLength: 255, nullable: true },
      { name: 'publication_date', dataType: 'date', nullable: true },
      { name: 'country_code', dataType: 'varchar', maxLength: 2, nullable: true },
      { name: 'retrieved_at', dataType: 'timestamp with time zone', nullable: false },
      { name: 'result_fingerprint', dataType: 'char', maxLength: 64, nullable: false },
      { name: 'source_id', dataType: 'uuid', nullable: true },
      { name: 'created_at', dataType: 'timestamp with time zone', nullable: false },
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
      { name: 'id', dataType: 'uuid', nullable: false },
      { name: 'run_id', dataType: 'uuid', nullable: false },
      { name: 'quadrant', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'claim_type', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'suggested_factor', dataType: 'text', nullable: false },
      { name: 'explanation', dataType: 'text', nullable: false },
      { name: 'review_status', dataType: 'varchar', maxLength: 20, nullable: false },
      { name: 'reviewed_factor', dataType: 'text', nullable: true },
      { name: 'reviewed_quadrant', dataType: 'varchar', maxLength: 20, nullable: true },
      { name: 'reviewed_evidence_result_ids', dataType: 'json', nullable: true },
      { name: 'reviewed_by', dataType: 'varchar', maxLength: 36, nullable: true },
      { name: 'reviewed_at', dataType: 'timestamp with time zone', nullable: true },
      { name: 'sort_order', dataType: 'integer', nullable: false },
      { name: 'created_at', dataType: 'timestamp with time zone', nullable: false },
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
      { name: 'id', dataType: 'uuid', nullable: false },
      { name: 'suggestion_id', dataType: 'uuid', nullable: false },
      { name: 'result_id', dataType: 'uuid', nullable: false },
      { name: 'excerpt', dataType: 'text', nullable: false },
      { name: 'created_at', dataType: 'timestamp with time zone', nullable: false },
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

function normalizePgType(rawType: string): string {
  const lower = rawType.trim().toLowerCase();
  if (lower === 'character varying') return 'varchar';
  if (lower === 'character') return 'char';
  return lower;
}

export class CreateAiResearch1736100000000 implements MigrationInterface {
  name = 'CreateAiResearch1736100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Validate existing source URLs and canonical duplicates BEFORE acquiring DDL locks
    // or altering schema.
    const initialSources = (await queryRunner.query(
      'SELECT "id", "url" FROM "sources" WHERE "url" IS NOT NULL',
    )) as Array<{ id: string; url: string }>;
    this.validateSourceRows(initialSources);

    // Block concurrent INSERT/UPDATE/DELETE on `sources` for the remainder of this
    // transactional migration. Operational write-quiescence is still required so an old
    // backend cannot write NULL hashes AFTER commit.
    await queryRunner.query(
      'LOCK TABLE "sources" IN SHARE ROW EXCLUSIVE MODE',
    );

    // 2. Inspect existing `sources` columns to support safe resume after partial failure.
    const sourceColumns = (await queryRunner.query(`
      SELECT column_name, data_type, character_maximum_length AS max_length, is_nullable
      FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'sources'
        AND column_name IN ('title', 'canonical_url_hash')
    `)) as ColumnMetadataRow[];

    const columnMap = new Map<string, ColumnMetadataRow>();
    for (const row of sourceColumns) {
      const name = String(row.column_name ?? '').toLowerCase();
      if (name) {
        columnMap.set(name, row);
      }
    }

    const titleCol = columnMap.get('title');
    const titleMaxLen = Number(titleCol?.max_length ?? 0);
    const titleType = normalizePgType(String(titleCol?.data_type ?? ''));
    if (!titleCol || titleType !== 'varchar' || titleMaxLen < 500) {
      await queryRunner.query(
        'ALTER TABLE "sources" ALTER COLUMN "title" TYPE varchar(500)',
      );
    }

    const hashCol = columnMap.get('canonical_url_hash');
    if (hashCol) {
      const hashType = normalizePgType(String(hashCol.data_type ?? ''));
      const hashMaxLen = Number(hashCol.max_length ?? 0);
      if (hashType !== 'char' || hashMaxLen !== 64) {
        throw new Error(
          `AI Research migration stopped: existing column "sources.canonical_url_hash" has unexpected type "${hashType}(${hashMaxLen})"; expected char(64).`,
        );
      }
    } else {
      await queryRunner.query(
        'ALTER TABLE "sources" ADD COLUMN "canonical_url_hash" char(64)',
      );
    }

    // 3. Re-read ALL sources under table lock so any resumed or late rows are validated
    // and backfilled without relying on a stale snapshot.
    const currentSources = (await queryRunner.query(
      'SELECT "id", "url", "canonical_url_hash" FROM "sources"',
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
          'UPDATE "sources" SET "canonical_url_hash" = $1 WHERE "id" = $2',
          [expectedHash, source.id],
        );
      }
    }

    // 4. Verify post-backfill invariants BEFORE creating the unique index.
    const nullHashRows = (await queryRunner.query(
      'SELECT COUNT(*) AS "cnt" FROM "sources" WHERE "url" IS NOT NULL AND "canonical_url_hash" IS NULL',
    )) as CountRow[];
    const remainingNullCount = Number(nullHashRows[0]?.cnt ?? 0);
    if (remainingNullCount > 0) {
      throw new Error(
        `AI Research migration stopped before creating unique index: ${remainingNullCount} source row(s) with URL still have NULL canonical_url_hash. Confirm write-quiescence and re-run migration.`,
      );
    }

    const duplicateHashRows = (await queryRunner.query(`
      SELECT "canonical_url_hash", COUNT(*) AS "cnt"
      FROM "sources"
      WHERE "canonical_url_hash" IS NOT NULL
      GROUP BY "canonical_url_hash"
      HAVING COUNT(*) > 1
    `)) as DuplicateHashRow[];
    if (duplicateHashRows.length > 0) {
      throw new Error(
        `AI Research migration stopped before creating unique index: duplicate canonical_url_hash detected (${duplicateHashRows[0].canonical_url_hash}). Do not auto-delete or merge sources; resolve manually.`,
      );
    }

    // 5. Ensure unique index exists and matches expected UNIQUE(canonical_url_hash) definition.
    const indexRows = (await queryRunner.query(`
      SELECT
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
        AND t.relname = 'sources'
        AND i.relname = 'UQ_sources_canonical_url_hash'
      ORDER BY k.ord
    `)) as IndexMetadataRow[];

    if (indexRows.length > 0) {
      const isUnique =
        indexRows[0].is_unique === true || indexRows[0].is_unique === 'true';
      const isValidUniqueIndex =
        indexRows.length === 1 &&
        isUnique &&
        String(indexRows[0].column_name ?? '').toLowerCase() ===
          'canonical_url_hash';
      if (!isValidUniqueIndex) {
        throw new Error(
          'AI Research migration stopped: existing index "UQ_sources_canonical_url_hash" does not match expected UNIQUE(canonical_url_hash) definition.',
        );
      }
    } else {
      await queryRunner.query(
        'CREATE UNIQUE INDEX "UQ_sources_canonical_url_hash" ON "sources" ("canonical_url_hash")',
      );
    }

    // 6. Ensure `CHK_swot_factors_origin` includes AI_RESEARCH.
    const checkRows = (await queryRunner.query(`
      SELECT pg_get_constraintdef(c.oid) AS check_clause
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
      WHERE n.nspname = current_schema()
        AND t.relname = 'swot_factors'
        AND c.conname = 'CHK_swot_factors_origin'
    `)) as CheckConstraintRow[];
    const checkClause = String(checkRows[0]?.check_clause ?? '');
    const hasAiResearchOrigin = checkClause.includes('AI_RESEARCH');

    if (!hasAiResearchOrigin) {
      if (checkRows.length > 0) {
        await queryRunner.query(
          'ALTER TABLE "swot_factors" DROP CONSTRAINT "CHK_swot_factors_origin"',
        );
      }
      await queryRunner.query(`
        ALTER TABLE "swot_factors"
          ADD CONSTRAINT "CHK_swot_factors_origin"
          CHECK ("origin" IN ('RULE_GENERATED', 'USER_ENTERED', 'AI_RESEARCH', 'LEGACY_UNATTRIBUTED'))
      `);
    }

    // 7. Create missing AI Research tables, or strictly verify any pre-existing table schema
    // (columns, types, nullability, PK, FKs, and indexes with column order/uniqueness).
    // Never auto-drop or recreate an existing table.
    const existingTableRows = (await queryRunner.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = current_schema()
        AND table_name IN ('research_runs', 'research_results', 'research_suggestions', 'research_suggestion_evidence')
    `)) as TableMetadataRow[];
    const existingTables = new Set(
      existingTableRows
        .map((row) => String(row.table_name ?? '').toLowerCase())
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
        CREATE TABLE "research_runs" (
          "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
          "query" text NOT NULL,
          "scope" varchar(20) NOT NULL,
          "item_id" uuid,
          "period" varchar(20) NOT NULL,
          "requested_filters" json,
          "applied_filters" json,
          "synthesis_result_ids" json,
          "status" varchar(20) NOT NULL DEFAULT 'CREATED',
          "search_provider" varchar(40) NOT NULL DEFAULT 'TAVILY',
          "provider_request_id" varchar(200),
          "provider_error_code" varchar(40),
          "llm_provider" varchar(40),
          "llm_model" varchar(100),
          "llm_error_code" varchar(40),
          "retrieved_at" TIMESTAMP(6) WITH TIME ZONE,
          "created_by" varchar(36) NOT NULL,
          "output_swot_id" uuid,
          "created_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_research_runs" PRIMARY KEY ("id"),
          CONSTRAINT "CHK_research_run_scope_item"
            CHECK (("scope" = 'COMPANY_WIDE' AND "item_id" IS NULL) OR ("scope" = 'PRODUCT' AND "item_id" IS NOT NULL)),
          CONSTRAINT "CHK_research_run_status"
            CHECK ("status" IN ('CREATED', 'SEARCHING', 'SEARCHED', 'SYNTHESIZING', 'SYNTHESIZED', 'SEARCH_FAILED', 'SYNTHESIS_FAILED')),
          CONSTRAINT "FK_research_runs_item"
            FOREIGN KEY ("item_id") REFERENCES "procurement_items"("id") ON DELETE RESTRICT,
          CONSTRAINT "FK_research_runs_creator"
            FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT,
          CONSTRAINT "FK_research_runs_output_swot"
            FOREIGN KEY ("output_swot_id") REFERENCES "swot_analyses"("id") ON DELETE RESTRICT
        )
      `);
      await queryRunner.query(
        'CREATE INDEX "IDX_research_runs_owner_created" ON "research_runs" ("created_by", "created_at")',
      );
      await queryRunner.query(
        'CREATE INDEX "IDX_research_runs_scope_item_period" ON "research_runs" ("scope", "item_id", "period")',
      );
    }

    if (!existingTables.has('research_results')) {
      await queryRunner.query(`
        CREATE TABLE "research_results" (
          "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
          "run_id" uuid NOT NULL,
          "origin" varchar(20) NOT NULL,
          "provider_result_id" varchar(200),
          "title" varchar(500) NOT NULL,
          "url" varchar(2048),
          "snippet" text NOT NULL,
          "publisher" varchar(255),
          "domain" varchar(255),
          "publication_date" date,
          "country_code" varchar(2),
          "retrieved_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL,
          "result_fingerprint" char(64) NOT NULL,
          "source_id" uuid,
          "created_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_research_results" PRIMARY KEY ("id"),
          CONSTRAINT "CHK_research_result_origin" CHECK ("origin" IN ('TAVILY', 'MANUAL', 'UPLOAD')),
          CONSTRAINT "FK_research_results_run"
            FOREIGN KEY ("run_id") REFERENCES "research_runs"("id") ON DELETE RESTRICT,
          CONSTRAINT "FK_research_results_source"
            FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE RESTRICT,
          CONSTRAINT "UQ_research_results_run_fingerprint" UNIQUE ("run_id", "result_fingerprint")
        )
      `);
      await queryRunner.query(
        'CREATE INDEX "IDX_research_results_source" ON "research_results" ("source_id")',
      );
    }

    if (!existingTables.has('research_suggestions')) {
      await queryRunner.query(`
        CREATE TABLE "research_suggestions" (
          "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
          "run_id" uuid NOT NULL,
          "quadrant" varchar(20) NOT NULL,
          "claim_type" varchar(20) NOT NULL,
          "suggested_factor" text NOT NULL,
          "explanation" text NOT NULL,
          "review_status" varchar(20) NOT NULL DEFAULT 'PENDING',
          "reviewed_factor" text,
          "reviewed_quadrant" varchar(20),
          "reviewed_evidence_result_ids" json,
          "reviewed_by" varchar(36),
          "reviewed_at" TIMESTAMP(6) WITH TIME ZONE,
          "sort_order" integer NOT NULL,
          "created_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_research_suggestions" PRIMARY KEY ("id"),
          CONSTRAINT "CHK_research_suggestion_quadrant"
            CHECK ("quadrant" IN ('STRENGTHS', 'WEAKNESSES', 'OPPORTUNITIES', 'THREATS')),
          CONSTRAINT "CHK_research_suggestion_claim_type"
            CHECK ("claim_type" IN ('FACT', 'INFERENCE', 'UNVERIFIED')),
          CONSTRAINT "CHK_research_suggestion_review_status"
            CHECK ("review_status" IN ('PENDING', 'ACCEPTED', 'REJECTED')),
          CONSTRAINT "FK_research_suggestions_run"
            FOREIGN KEY ("run_id") REFERENCES "research_runs"("id") ON DELETE RESTRICT,
          CONSTRAINT "FK_research_suggestions_reviewer"
            FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL
        )
      `);
      await queryRunner.query(
        'CREATE INDEX "IDX_research_suggestions_run_order" ON "research_suggestions" ("run_id", "sort_order")',
      );
    }

    if (!existingTables.has('research_suggestion_evidence')) {
      await queryRunner.query(`
        CREATE TABLE "research_suggestion_evidence" (
          "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
          "suggestion_id" uuid NOT NULL,
          "result_id" uuid NOT NULL,
          "excerpt" text NOT NULL,
          "created_at" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_research_suggestion_evidence" PRIMARY KEY ("id"),
          CONSTRAINT "FK_research_suggestion_evidence_suggestion"
            FOREIGN KEY ("suggestion_id") REFERENCES "research_suggestions"("id") ON DELETE RESTRICT,
          CONSTRAINT "FK_research_suggestion_evidence_result"
            FOREIGN KEY ("result_id") REFERENCES "research_results"("id") ON DELETE RESTRICT,
          CONSTRAINT "UQ_research_suggestion_evidence_pair" UNIQUE ("suggestion_id", "result_id")
        )
      `);
      await queryRunner.query(
        'CREATE INDEX "IDX_research_suggestion_evidence_result" ON "research_suggestion_evidence" ("result_id")',
      );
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
    const spec = POSTGRES_TABLE_SPECS[tableName];

    // Columns (name, type, maxLength, nullability)
    const colRows = (await queryRunner.query(
      `SELECT column_name, data_type, character_maximum_length AS max_length, is_nullable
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
          `AI Research migration stopped: existing table "${tableName}" is missing column "${expectedCol.name}". Do not auto-drop or recreate; repair or restore from backup.`,
        );
      }
      const actualType = normalizePgType(String(actual.data_type ?? ''));
      const actualMaxLen = Number(actual.max_length ?? 0);
      const actualNullable =
        String(actual.is_nullable ?? '').toUpperCase() === 'YES';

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
        `AI Research migration stopped: existing table "${tableName}" has primary key (${actualPk.join(', ') || 'none'}), expected (${spec.primaryKey.join(', ')}).`,
      );
    }

    // Foreign Keys
    const fkRows = (await queryRunner.query(
      `SELECT
        tc.constraint_name,
        kcu.column_name,
        ccu.table_name AS referenced_table_name,
        ccu.column_name AS referenced_column_name,
        rc.delete_rule
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
      JOIN information_schema.referential_constraints rc
        ON tc.constraint_name = rc.constraint_name
        AND tc.table_schema = rc.constraint_schema
      JOIN information_schema.constraint_column_usage ccu
        ON rc.unique_constraint_name = ccu.constraint_name
        AND rc.unique_constraint_schema = ccu.constraint_schema
      WHERE tc.table_schema = current_schema()
        AND tc.table_name = $1
        AND tc.constraint_type = 'FOREIGN KEY'`,
      [tableName],
    )) as ForeignKeyRow[];
    const fkMap = new Map<string, ForeignKeyRow>();
    for (const row of fkRows) {
      const name = String(row.constraint_name ?? '');
      if (name) fkMap.set(name, row);
    }

    for (const expectedFk of spec.foreignKeys) {
      const actual = fkMap.get(expectedFk.name);
      if (!actual) {
        throw new Error(
          `AI Research migration stopped: existing table "${tableName}" is missing foreign key "${expectedFk.name}".`,
        );
      }
      const col = String(actual.column_name ?? '').toLowerCase();
      const refTable = String(actual.referenced_table_name ?? '').toLowerCase();
      const refCol = String(actual.referenced_column_name ?? '').toLowerCase();
      const deleteRule = String(actual.delete_rule ?? '').toUpperCase();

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
