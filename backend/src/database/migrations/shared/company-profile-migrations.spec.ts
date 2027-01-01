import { QueryRunner } from 'typeorm';
import { CreateCompanyProfile1736000000000 as MysqlCompanyProfile } from '../mysql/1736000000000-CreateCompanyProfile';
import { CreateCompanyProfile1736000000000 as PostgresCompanyProfile } from '../postgres/1736000000000-CreateCompanyProfile';

describe('Company Profile schema migrations', () => {
  it.each([
    {
      name: 'MySQL 8.4',
      migration: new MysqlCompanyProfile(),
      quote: '`',
      timestamp: 'datetime(6)',
    },
    {
      name: 'PostgreSQL 17',
      migration: new PostgresCompanyProfile(),
      quote: '"',
      timestamp: 'timestamptz(6)',
    },
  ])('creates the singleton and immutable revisions schema for $name', async ({
    migration,
    quote,
    timestamp,
  }) => {
    const query = jest.fn().mockResolvedValue([]);
    await migration.up({ query } as unknown as QueryRunner);
    const sql = query.mock.calls.map(([statement]) => statement).join('\n');

    expect(sql).toContain(`CREATE TABLE ${quote}company_profiles${quote}`);
    expect(sql).toContain(`CREATE TABLE ${quote}company_profile_revisions${quote}`);
    expect(sql).toContain('UQ_company_profiles_singleton_key');
    expect(sql).toContain('UQ_company_profile_revisions_profile_number');
    expect(sql).toContain('created_by');
    expect(sql).toContain('updated_by');
    expect(sql).toContain(timestamp);
    expect(sql).toContain('operating_countries');
    expect(sql).toContain('business_constraints');
    if (quote === '`') {
      expect(sql.match(/DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci/g)).toHaveLength(2);
    }
    expect(query).toHaveBeenCalledTimes(quote === '`' ? 2 : 7);
  });

  it.each([
    ['MySQL', new MysqlCompanyProfile()],
    ['PostgreSQL', new PostgresCompanyProfile()],
  ])('%s refuses automatic rollback without executing SQL', async (_name, migration) => {
    const query = jest.fn();

    await expect(migration.down({ query } as unknown as QueryRunner)).rejects.toThrow(
      'Automatic rollback of the Company Profile schema is disabled',
    );
    expect(query).not.toHaveBeenCalled();
  });
});
