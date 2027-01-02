import { QueryRunner } from 'typeorm';
import { getMetadataArgsStorage } from 'typeorm';
import { getDateTimeColumnType } from '../../database.constants';
import { researchUrlFingerprint } from '../../../modules/research/canonical-url';
import { ResearchResult } from '../../../modules/research/entities/research-result.entity';
import { ResearchRun } from '../../../modules/research/entities/research-run.entity';
import { ResearchSuggestion } from '../../../modules/research/entities/research-suggestion.entity';
import { ResearchSuggestionEvidence } from '../../../modules/research/entities/research-suggestion-evidence.entity';
import { CreateAiResearch1736100000000 as MysqlAiResearch } from '../mysql/1736100000000-CreateAiResearch';
import { CreateAiResearch1736100000000 as PostgresAiResearch } from '../postgres/1736100000000-CreateAiResearch';

type DialectCase = {
  name: 'MySQL 8.4' | 'PostgreSQL 17';
  create: () => MysqlAiResearch | PostgresAiResearch;
  quote: '`' | '"';
  idType: string;
  timestamp: string;
  titleType: string;
  hashType: string;
};

const DIALECTS: DialectCase[] = [
  {
    name: 'MySQL 8.4',
    create: () => new MysqlAiResearch(),
    quote: '`',
    idType: 'varchar(36)',
    timestamp: 'datetime(6)',
    titleType: 'varchar',
    hashType: 'char',
  },
  {
    name: 'PostgreSQL 17',
    create: () => new PostgresAiResearch(),
    quote: '"',
    idType: 'uuid',
    timestamp: 'TIMESTAMP(6) WITH TIME ZONE',
    titleType: 'character varying',
    hashType: 'character',
  },
];

interface FakeTableSchema {
  columns: Array<{
    column_name: string;
    data_type: string;
    max_length?: number | null;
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
}

interface FakeDbState {
  initialSources?: Array<{ id: string; url: string }>;
  currentSources?: Array<{
    id: string;
    url: string | null;
    canonical_url_hash: string | null;
  }>;
  columns?: Array<{
    column_name: string;
    data_type: string;
    max_length: number;
    is_nullable: string;
  }>;
  nullHashCount?: number;
  duplicateHashes?: Array<{ canonical_url_hash: string; cnt: number }>;
  uniqueIndexRows?: Array<{
    index_name: string;
    non_unique?: number;
    is_unique?: boolean;
    column_name: string;
  }>;
  checkRows?: Array<{ check_clause: string }>;
  existingTables?: string[];
  tableSchemas?: Record<string, FakeTableSchema>;
  existingIndexes?: string[];
  failWhenIncludes?: { pattern: string | RegExp; error: Error };
}

function createValidEvidenceSchema(isPostgres: boolean): FakeTableSchema {
  return {
    columns: [
      {
        column_name: 'id',
        data_type: isPostgres ? 'uuid' : 'varchar',
        max_length: isPostgres ? null : 36,
        is_nullable: 'NO',
      },
      {
        column_name: 'suggestion_id',
        data_type: isPostgres ? 'uuid' : 'varchar',
        max_length: isPostgres ? null : 36,
        is_nullable: 'NO',
      },
      {
        column_name: 'result_id',
        data_type: isPostgres ? 'uuid' : 'varchar',
        max_length: isPostgres ? null : 36,
        is_nullable: 'NO',
      },
      {
        column_name: 'excerpt',
        data_type: 'text',
        max_length: null,
        is_nullable: 'NO',
      },
      {
        column_name: 'created_at',
        data_type: isPostgres ? 'timestamp with time zone' : 'datetime',
        max_length: null,
        is_nullable: 'NO',
      },
    ],
    primaryKey: ['id'],
    foreignKeys: [
      {
        constraint_name: 'FK_research_suggestion_evidence_suggestion',
        column_name: 'suggestion_id',
        referenced_table_name: 'research_suggestions',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
      {
        constraint_name: 'FK_research_suggestion_evidence_result',
        column_name: 'result_id',
        referenced_table_name: 'research_results',
        referenced_column_name: 'id',
        delete_rule: 'RESTRICT',
      },
    ],
    indexes: [
      {
        index_name: 'UQ_research_suggestion_evidence_pair',
        non_unique: 0,
        is_unique: true,
        column_name: 'suggestion_id',
      },
      {
        index_name: 'UQ_research_suggestion_evidence_pair',
        non_unique: 0,
        is_unique: true,
        column_name: 'result_id',
      },
      {
        index_name: 'IDX_research_suggestion_evidence_result',
        non_unique: 1,
        is_unique: false,
        column_name: 'result_id',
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
      if (matches) {
        throw error;
      }
    }

    const targetTable =
      typeof params?.[0] === 'string' ? params[0] : undefined;

    if (/SELECT\s+[`"]id[`"],\s*[`"]url[`"]\s+FROM\s+[`"]sources[`"]/i.test(sql)) {
      return state.initialSources ?? [];
    }
    if (
      /INFORMATION_SCHEMA.*COLUMNS/i.test(sql) &&
      /IN\s*\('title',\s*'canonical_url_hash'\)/i.test(sql)
    ) {
      return state.columns ?? [];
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
      /SELECT\s+[`"]id[`"],\s*[`"]url[`"],\s*[`"]canonical_url_hash[`"]\s+FROM\s+[`"]sources[`"]/i.test(
        sql,
      )
    ) {
      return state.currentSources ?? [];
    }
    if (/SELECT\s+COUNT\(\*\)\s+AS\s+[`"]cnt[`"]\s+FROM\s+[`"]sources[`"]/i.test(sql)) {
      return [{ cnt: state.nullHashCount ?? 0 }];
    }
    if (/GROUP BY\s+[`"]canonical_url_hash[`"]/i.test(sql)) {
      return state.duplicateHashes ?? [];
    }
    if (
      (/INFORMATION_SCHEMA.*STATISTICS/i.test(sql) || /FROM pg_class t/i.test(sql)) &&
      /UQ_sources_canonical_url_hash/i.test(sql)
    ) {
      return state.uniqueIndexRows ?? [];
    }
    if (
      (/INFORMATION_SCHEMA.*STATISTICS/i.test(sql) || /FROM pg_class t/i.test(sql)) &&
      targetTable
    ) {
      return state.tableSchemas?.[targetTable]?.indexes ?? [];
    }
    if (/CHECK_CONSTRAINTS/i.test(sql) || /pg_get_constraintdef/i.test(sql)) {
      return state.checkRows ?? [];
    }
    if (/INFORMATION_SCHEMA.*TABLES/i.test(sql)) {
      return (state.existingTables ?? []).map((table_name) => ({ table_name }));
    }
    if (/FROM pg_indexes/i.test(sql)) {
      return (state.existingIndexes ?? []).map((index_name) => ({ index_name }));
    }
    return [];
  });

  return {
    queryRunner: { query } as unknown as QueryRunner,
    query,
    calls,
  };
}

function getDdlStatements(calls: Array<{ sql: string }>): string[] {
  return calls
    .map((c) => c.sql.trim())
    .filter((sql) => /^(ALTER|CREATE|DROP)\b/i.test(sql));
}

describe('AI Research schema migrations', () => {
  it.each(DIALECTS)(
    'creates provider history, review, and provenance schema for $name',
    async ({ name, create, quote, idType, timestamp }) => {
      const { queryRunner, calls } = createFakeQueryRunner();
      await create().up(queryRunner);
      const sql = calls.map(({ sql: stmt }) => stmt).join('\n');

      expect(sql).toContain(`CREATE TABLE ${quote}research_runs${quote}`);
      expect(sql).toContain(`CREATE TABLE ${quote}research_results${quote}`);
      expect(sql).toContain(`CREATE TABLE ${quote}research_suggestions${quote}`);
      expect(sql).toContain(
        `CREATE TABLE ${quote}research_suggestion_evidence${quote}`,
      );
      expect(sql).toContain('synthesis_result_ids');
      expect(sql).toContain('reviewed_evidence_result_ids');
      expect(sql).toContain('CHK_research_run_scope_item');
      expect(sql).toContain('CHK_research_result_origin');
      expect(sql).toContain('AI_RESEARCH');
      expect(sql).toContain('UQ_sources_canonical_url_hash');
      expect(sql).toContain(idType);
      expect(sql).toContain(timestamp);
      if (name === 'MySQL 8.4') {
        expect(sql).toContain(
          'DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
        );
      } else {
        expect(sql).toContain('LOCK TABLE "sources" IN SHARE ROW EXCLUSIVE MODE');
      }
    },
  );

  it.each(DIALECTS)(
    '$name detects canonical URL duplicates before DDL without deleting or merging rows',
    async ({ create }) => {
      const { queryRunner, calls } = createFakeQueryRunner({
        initialSources: [
          { id: 'source-1', url: 'https://example.test/?utm_source=campaign' },
          { id: 'source-2', url: 'https://example.test/' },
        ],
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'resolve to the same canonical URL',
      );
      expect(getDdlStatements(calls)).toHaveLength(0);
      expect(
        calls.some((c) => /^\s*(DELETE|UPDATE|LOCK)\b/i.test(c.sql)),
      ).toBe(false);
    },
  );

  it.each(DIALECTS)(
    '$name rejects invalid URLs before DDL',
    async ({ create }) => {
      const { queryRunner, calls } = createFakeQueryRunner({
        initialSources: [{ id: 'source-bad', url: 'ftp://example.test/file' }],
      });

      await expect(create().up(queryRunner)).rejects.toThrow('invalid URL');
      expect(getDdlStatements(calls)).toHaveLength(0);
    },
  );

  it.each(DIALECTS)(
    '$name fails cleanly when ADD COLUMN fails without creating unique index or tables',
    async ({ create }) => {
      const { queryRunner, calls } = createFakeQueryRunner({
        failWhenIncludes: {
          pattern: 'ADD COLUMN',
          error: new Error('Simulated ADD COLUMN failure'),
        },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'Simulated ADD COLUMN failure',
      );
      expect(calls.some((c) => c.sql.includes('CREATE UNIQUE INDEX'))).toBe(false);
      expect(calls.some((c) => c.sql.includes('CREATE TABLE'))).toBe(false);
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when existing canonical_url_hash column has wrong type',
    async ({ create, titleType }) => {
      const { queryRunner, calls } = createFakeQueryRunner({
        columns: [
          {
            column_name: 'title',
            data_type: titleType,
            max_length: 500,
            is_nullable: 'NO',
          },
          {
            column_name: 'canonical_url_hash',
            data_type: 'varchar',
            max_length: 32,
            is_nullable: 'YES',
          },
        ],
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'unexpected type "varchar(32)"',
      );
      expect(getDdlStatements(calls)).toHaveLength(0);
    },
  );

  it.each(DIALECTS)(
    '$name resumes partial backfill without re-adding existing columns or altering original URL',
    async ({ create, titleType, hashType }) => {
      const urlA = 'https://a.example.test/?utm_source=x';
      const urlB = 'https://b.example.test/';
      const urlC = 'https://c.example.test/';
      const hashA = researchUrlFingerprint(urlA);
      const hashB = researchUrlFingerprint(urlB);
      const hashC = researchUrlFingerprint(urlC);

      const { queryRunner, calls } = createFakeQueryRunner({
        columns: [
          {
            column_name: 'title',
            data_type: titleType,
            max_length: 500,
            is_nullable: 'NO',
          },
          {
            column_name: 'canonical_url_hash',
            data_type: hashType,
            max_length: 64,
            is_nullable: 'YES',
          },
        ],
        initialSources: [
          { id: 's-1', url: urlA },
          { id: 's-2', url: urlB },
          { id: 's-3', url: urlC },
        ],
        currentSources: [
          { id: 's-1', url: urlA, canonical_url_hash: hashA }, // already valid
          { id: 's-2', url: urlB, canonical_url_hash: null }, // needs backfill
          { id: 's-3', url: urlC, canonical_url_hash: '0'.repeat(64) }, // mismatched hash
        ],
      });

      await create().up(queryRunner);

      expect(calls.some((c) => c.sql.includes('ADD COLUMN'))).toBe(false);
      const updates = calls.filter((c) => /^\s*UPDATE\b/i.test(c.sql));
      expect(updates).toHaveLength(2);
      expect(updates[0].params).toEqual([hashB, 's-2']);
      expect(updates[1].params).toEqual([hashC, 's-3']);
      expect(updates.every((u) => !u.sql.includes('`url`') && !u.sql.includes('"url"'))).toBe(
        true,
      );
    },
  );

  it.each(DIALECTS)(
    '$name aborts before creating unique index when backfill UPDATE fails',
    async ({ create }) => {
      const { queryRunner, calls } = createFakeQueryRunner({
        initialSources: [{ id: 's-1', url: 'https://a.example.test/' }],
        currentSources: [
          { id: 's-1', url: 'https://a.example.test/', canonical_url_hash: null },
        ],
        failWhenIncludes: {
          pattern: /^\s*UPDATE\b/i,
          error: new Error('Simulated backfill UPDATE failure'),
        },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'Simulated backfill UPDATE failure',
      );
      expect(calls.some((c) => c.sql.includes('CREATE UNIQUE INDEX'))).toBe(false);
      expect(calls.some((c) => c.sql.includes('CREATE TABLE'))).toBe(false);
    },
  );

  it.each(DIALECTS)(
    '$name refuses to create unique index if NULL canonical_url_hash remains after backfill',
    async ({ create }) => {
      const { queryRunner, calls } = createFakeQueryRunner({
        nullHashCount: 2,
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        '2 source row(s) with URL still have NULL canonical_url_hash',
      );
      expect(calls.some((c) => c.sql.includes('CREATE UNIQUE INDEX'))).toBe(false);
    },
  );

  it.each(DIALECTS)(
    '$name refuses to create unique index if duplicate canonical_url_hash appears post-backfill',
    async ({ create }) => {
      const { queryRunner, calls } = createFakeQueryRunner({
        duplicateHashes: [{ canonical_url_hash: 'a'.repeat(64), cnt: 2 }],
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'duplicate canonical_url_hash detected',
      );
      expect(calls.some((c) => c.sql.includes('CREATE UNIQUE INDEX'))).toBe(false);
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when url is NULL but canonical_url_hash is populated',
    async ({ create }) => {
      const { queryRunner, calls } = createFakeQueryRunner({
        currentSources: [
          { id: 'orphan-1', url: null, canonical_url_hash: 'f'.repeat(64) },
        ],
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'has canonical_url_hash set while url is NULL',
      );
      expect(calls.some((c) => c.sql.includes('CREATE UNIQUE INDEX'))).toBe(false);
    },
  );

  it.each(DIALECTS)(
    '$name aborts when CREATE UNIQUE INDEX fails without altering check constraints or creating tables',
    async ({ create }) => {
      const { queryRunner, calls } = createFakeQueryRunner({
        failWhenIncludes: {
          pattern: 'CREATE UNIQUE INDEX',
          error: new Error('Simulated CREATE UNIQUE INDEX failure'),
        },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'Simulated CREATE UNIQUE INDEX failure',
      );
      expect(calls.some((c) => c.sql.includes('CHK_swot_factors_origin'))).toBe(
        false,
      );
      expect(calls.some((c) => c.sql.includes('CREATE TABLE'))).toBe(false);
    },
  );

  it.each(DIALECTS)(
    '$name skips valid existing unique index and fails on mismatched non-unique index',
    async ({ create }) => {
      const valid = createFakeQueryRunner({
        uniqueIndexRows: [
          {
            index_name: 'UQ_sources_canonical_url_hash',
            non_unique: 0,
            is_unique: true,
            column_name: 'canonical_url_hash',
          },
        ],
      });
      await create().up(valid.queryRunner);
      expect(
        valid.calls.some((c) => c.sql.includes('CREATE UNIQUE INDEX')),
      ).toBe(false);

      const invalid = createFakeQueryRunner({
        uniqueIndexRows: [
          {
            index_name: 'UQ_sources_canonical_url_hash',
            non_unique: 1,
            is_unique: false,
            column_name: 'canonical_url_hash',
          },
        ],
      });
      await expect(create().up(invalid.queryRunner)).rejects.toThrow(
        'does not match expected UNIQUE(canonical_url_hash)',
      );
    },
  );

  it.each(DIALECTS)(
    '$name handles partial CHK_swot_factors_origin states safely',
    async ({ create }) => {
      // Already updated
      const updated = createFakeQueryRunner({
        checkRows: [
          {
            check_clause:
              "origin IN ('RULE_GENERATED', 'USER_ENTERED', 'AI_RESEARCH', 'LEGACY_UNATTRIBUTED')",
          },
        ],
      });
      await create().up(updated.queryRunner);
      expect(
        updated.calls.some((c) => c.sql.includes('DROP CHECK') || c.sql.includes('DROP CONSTRAINT')),
      ).toBe(false);

      // Legacy without AI_RESEARCH -> drop and re-add
      const legacy = createFakeQueryRunner({
        checkRows: [
          { check_clause: "origin IN ('RULE_GENERATED', 'USER_ENTERED')" },
        ],
      });
      await create().up(legacy.queryRunner);
      expect(
        legacy.calls.some((c) => c.sql.includes('DROP CHECK') || c.sql.includes('DROP CONSTRAINT')),
      ).toBe(true);
      expect(
        legacy.calls.some((c) => c.sql.includes('ADD CONSTRAINT') && c.sql.includes('AI_RESEARCH')),
      ).toBe(true);
    },
  );

  it.each(DIALECTS)(
    '$name skips pre-existing research table only when columns, PK, FKs, and indexes all match',
    async ({ name, create, quote }) => {
      const isPostgres = name === 'PostgreSQL 17';
      const { queryRunner, calls } = createFakeQueryRunner({
        existingTables: ['research_suggestion_evidence'],
        tableSchemas: {
          research_suggestion_evidence: createValidEvidenceSchema(isPostgres),
        },
      });

      await create().up(queryRunner);

      expect(
        calls.some((c) =>
          c.sql.includes(
            `CREATE TABLE ${quote}research_suggestion_evidence${quote}`,
          ),
        ),
      ).toBe(false);
      expect(
        calls.some((c) =>
          c.sql.includes(`CREATE TABLE ${quote}research_runs${quote}`),
        ),
      ).toBe(true);
      expect(calls.some((c) => /^\s*DROP TABLE\b/i.test(c.sql))).toBe(false);
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when an existing research table is missing a column',
    async ({ name, create }) => {
      const schema = createValidEvidenceSchema(name === 'PostgreSQL 17');
      schema.columns = schema.columns.filter((c) => c.column_name !== 'excerpt');

      const { queryRunner, calls } = createFakeQueryRunner({
        existingTables: ['research_suggestion_evidence'],
        tableSchemas: { research_suggestion_evidence: schema },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'missing column "excerpt"',
      );
      expect(calls.some((c) => /^\s*(DROP|CREATE) TABLE\b/i.test(c.sql))).toBe(
        false,
      );
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when an existing research table is missing a foreign key',
    async ({ name, create }) => {
      const schema = createValidEvidenceSchema(name === 'PostgreSQL 17');
      schema.foreignKeys = schema.foreignKeys.filter(
        (fk) => fk.constraint_name !== 'FK_research_suggestion_evidence_result',
      );

      const { queryRunner, calls } = createFakeQueryRunner({
        existingTables: ['research_suggestion_evidence'],
        tableSchemas: { research_suggestion_evidence: schema },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'missing foreign key "FK_research_suggestion_evidence_result"',
      );
      expect(calls.some((c) => /^\s*(DROP|CREATE) TABLE\b/i.test(c.sql))).toBe(
        false,
      );
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when an existing research table is missing an index',
    async ({ name, create }) => {
      const schema = createValidEvidenceSchema(name === 'PostgreSQL 17');
      schema.indexes = schema.indexes.filter(
        (idx) => idx.index_name !== 'IDX_research_suggestion_evidence_result',
      );

      const { queryRunner, calls } = createFakeQueryRunner({
        existingTables: ['research_suggestion_evidence'],
        tableSchemas: { research_suggestion_evidence: schema },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'missing index "IDX_research_suggestion_evidence_result"',
      );
      expect(calls.some((c) => /^\s*(DROP|CREATE) TABLE\b/i.test(c.sql))).toBe(
        false,
      );
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when an existing research table index has wrong column order or uniqueness',
    async ({ name, create }) => {
      const schema = createValidEvidenceSchema(name === 'PostgreSQL 17');
      schema.indexes = [
        {
          index_name: 'UQ_research_suggestion_evidence_pair',
          non_unique: 1, // wrong uniqueness
          is_unique: false,
          column_name: 'result_id', // wrong order
        },
        {
          index_name: 'UQ_research_suggestion_evidence_pair',
          non_unique: 1,
          is_unique: false,
          column_name: 'suggestion_id',
        },
        {
          index_name: 'IDX_research_suggestion_evidence_result',
          non_unique: 1,
          is_unique: false,
          column_name: 'result_id',
        },
      ];

      const { queryRunner, calls } = createFakeQueryRunner({
        existingTables: ['research_suggestion_evidence'],
        tableSchemas: { research_suggestion_evidence: schema },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'UQ_research_suggestion_evidence_pair',
      );
      expect(calls.some((c) => /^\s*(DROP|CREATE) TABLE\b/i.test(c.sql))).toBe(
        false,
      );
    },
  );

  it.each(DIALECTS)(
    '$name fails fast when an existing research table has wrong primary key',
    async ({ name, create }) => {
      const schema = createValidEvidenceSchema(name === 'PostgreSQL 17');
      schema.primaryKey = ['suggestion_id', 'result_id'];

      const { queryRunner, calls } = createFakeQueryRunner({
        existingTables: ['research_suggestion_evidence'],
        tableSchemas: { research_suggestion_evidence: schema },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'has primary key (suggestion_id, result_id), expected (id)',
      );
      expect(calls.some((c) => /^\s*(DROP|CREATE) TABLE\b/i.test(c.sql))).toBe(
        false,
      );
    },
  );

  it.each(DIALECTS)(
    '$name propagates CREATE TABLE failure mid-way',
    async ({ create, quote }) => {
      const { queryRunner, calls } = createFakeQueryRunner({
        failWhenIncludes: {
          pattern: `CREATE TABLE ${quote}research_suggestions${quote}`,
          error: new Error('Simulated CREATE TABLE failure'),
        },
      });

      await expect(create().up(queryRunner)).rejects.toThrow(
        'Simulated CREATE TABLE failure',
      );
      expect(
        calls.some((c) => c.sql.includes(`CREATE TABLE ${quote}research_runs${quote}`)),
      ).toBe(true);
      expect(
        calls.some((c) => c.sql.includes(`CREATE TABLE ${quote}research_results${quote}`)),
      ).toBe(true);
      expect(
        calls.some((c) =>
          c.sql.includes(`CREATE TABLE ${quote}research_suggestion_evidence${quote}`),
        ),
      ).toBe(false);
    },
  );

  it.each(DIALECTS)(
    '$name refuses automatic rollback without executing SQL',
    async ({ create }) => {
      const { queryRunner, query } = createFakeQueryRunner();

      await expect(create().down(queryRunner)).rejects.toThrow(
        'Automatic rollback of the AI Research schema is disabled',
      );
      expect(query).not.toHaveBeenCalled();
    },
  );

  it('keeps every Research entity timestamp aligned with its migration precision and timezone', () => {
    const entities = [
      ResearchRun,
      ResearchResult,
      ResearchSuggestion,
      ResearchSuggestionEvidence,
    ];
    const expectedTimestampType = getDateTimeColumnType();
    const temporalColumns = getMetadataArgsStorage().columns.filter(
      (column) =>
        entities.includes(column.target as typeof ResearchRun) &&
        ['createdAt', 'updatedAt', 'retrievedAt', 'reviewedAt'].includes(
          String(column.propertyName),
        ),
    );

    expect(temporalColumns).toHaveLength(8);
    expect(temporalColumns.map((column) => column.options.type)).toEqual(
      Array(8).fill(expectedTimestampType),
    );
    expect(
      temporalColumns.every((column) => column.options.precision === 6),
    ).toBe(true);
  });

  it('maps ResearchRun JSON filter properties to snake_case migration columns', () => {
    const columns = getMetadataArgsStorage().columns.filter(
      (column) => column.target === ResearchRun,
    );
    const byProperty = new Map(
      columns.map((column) => [String(column.propertyName), column.options.name]),
    );

    expect(byProperty.get('requestedFilters')).toBe('requested_filters');
    expect(byProperty.get('appliedFilters')).toBe('applied_filters');
    expect(byProperty.get('synthesisResultIds')).toBe('synthesis_result_ids');
  });

  it('uses DB-specific timestamp types for every Research timestamp in both migrations', async () => {
    const mysql = createFakeQueryRunner();
    const postgres = createFakeQueryRunner();
    await new MysqlAiResearch().up(mysql.queryRunner);
    await new PostgresAiResearch().up(postgres.queryRunner);
    const mysqlSql = mysql.calls.map(({ sql }) => sql).join('\n');
    const postgresSql = postgres.calls.map(({ sql }) => sql).join('\n');
    const mysqlTimestampColumns = mysqlSql.match(/datetime\(6\)/gi) ?? [];
    const postgresTimestampColumns =
      postgresSql.match(/TIMESTAMP\(6\) WITH TIME ZONE/gi) ?? [];

    expect(mysqlTimestampColumns).toHaveLength(8);
    expect(postgresTimestampColumns).toHaveLength(8);
    expect(postgresSql).not.toMatch(/TIMESTAMP\(6\)(?! WITH TIME ZONE)/);
  });
});
