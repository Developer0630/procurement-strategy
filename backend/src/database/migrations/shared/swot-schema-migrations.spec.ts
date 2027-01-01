import { QueryRunner } from 'typeorm';
import { AddSwotScopesSourcesEvidence1735800000000 as MysqlSwotSchema } from '../mysql/1735800000000-AddSwotScopesSourcesEvidence';
import { AddSwotScopesSourcesEvidence1735800000000 as PostgresSwotSchema } from '../postgres/1735800000000-AddSwotScopesSourcesEvidence';

describe('MD-08 schema migrations', () => {
  it.each([
    {
      name: 'MySQL 8.4',
      migration: new MysqlSwotSchema(),
      quote: '`',
      idType: 'varchar(36)',
      captureType: 'timestamp(6)',
    },
    {
      name: 'PostgreSQL 17',
      migration: new PostgresSwotSchema(),
      quote: '"',
      idType: 'uuid',
      captureType: 'TIMESTAMP(6)',
    },
  ])('emits dialect-specific schema SQL for $name', async ({
    migration,
    quote,
    idType,
    captureType,
  }) => {
    const query = jest.fn().mockResolvedValue([]);
    await migration.up({ query } as unknown as QueryRunner);
    const statements = query.mock.calls.map(([sql]) => sql).join('\n');

    expect(statements).toContain(`CREATE TABLE ${quote}sources${quote}`);
    expect(statements).toContain(`CREATE TABLE ${quote}swot_factors${quote}`);
    expect(statements).toContain(`CREATE TABLE ${quote}swot_evidence${quote}`);
    expect(statements).toContain(idType);
    expect(statements).toContain(captureType);
    expect(statements).toContain('created_by');
    expect(statements).toContain('FK_swot_evidence_creator');
    expect(statements).toContain('UQ_swot_evidence_fingerprint');
    if (quote === '"') expect(statements).toContain('DEFAULT uuid_generate_v4()');
    expect(query).toHaveBeenCalledTimes(quote === '`' ? 6 : 10);
  });

  describe.each([
    { name: 'MySQL', migration: new MysqlSwotSchema() },
    { name: 'PostgreSQL', migration: new PostgresSwotSchema() },
  ])('rollback guards for $name', ({ migration }) => {
    it.each([
      ['source records', [{ sourceCount: 1 }, { productReportCount: 0 }, { generatedFactorCount: 0 }]],
      ['product reports', [{ sourceCount: 0 }, { productReportCount: 1 }, { generatedFactorCount: 0 }]],
      ['generated factors', [{ sourceCount: 0 }, { productReportCount: 0 }, { generatedFactorCount: 1 }]],
    ])('refuses destructive rollback with %s', async (_dataType, rows) => {
      const queryRows = [...rows];
      const query = jest.fn().mockImplementation(async () => [queryRows.shift()]);

      await expect(migration.down({ query } as unknown as QueryRunner)).rejects.toThrow(
        'Refusing to revert MD-08 schema',
      );
      expect(query).toHaveBeenCalledTimes(3);
      expect(query.mock.calls[0][0]).toContain('SELECT COUNT(*)');
      expect(query.mock.calls.every(([sql]) => !sql.includes('DROP TABLE'))).toBe(true);
    });
  });
});
