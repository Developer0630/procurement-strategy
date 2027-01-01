import { QueryRunner } from 'typeorm';
import {
  backfillSwotFactors,
  removeBackfilledSwotFactors,
} from './backfill-swot-factors';

describe('SWOT factor legacy backfill', () => {
  const legacyRows: Array<Record<string, unknown>> = [{
    id: 'report-1',
    strengths: ['  Original text  ', 'Second strength'],
    weaknesses: '["Original weakness"]',
    opportunities: [],
    threats: [],
  }];

  it.each([
    ['mysql', '?', 'ON DUPLICATE KEY UPDATE id = id'],
    ['postgres', '$1', 'ON CONFLICT (swot_analysis_id, quadrant, sort_order) DO NOTHING'],
  ] as const)('preserves legacy text and order with %s insert syntax', async (
    dialect,
    placeholder,
    conflictClause,
  ) => {
    const query = jest.fn(async (sql: string, _parameters?: unknown[]) => (
      sql.startsWith('SELECT') ? legacyRows : []
    ));
    await backfillSwotFactors({ query } as unknown as QueryRunner, dialect);

    const insertCalls = query.mock.calls.slice(1);
    expect(insertCalls).toHaveLength(3);
    expect(insertCalls[0][0]).toContain(placeholder);
    expect(insertCalls[0][0]).toContain(conflictClause);
    expect(insertCalls.map(([, parameters]) => parameters?.slice(1, 5))).toEqual([
      ['report-1', 'STRENGTHS', '  Original text  ', 0],
      ['report-1', 'STRENGTHS', 'Second strength', 1],
      ['report-1', 'WEAKNESSES', 'Original weakness', 0],
    ]);
    expect(insertCalls.every(([, parameters]) => parameters?.[5] === 'LEGACY_UNATTRIBUTED')).toBe(true);
    expect(insertCalls.every(([, parameters]) => parameters?.[6] === null)).toBe(true);
  });

  it('fails explicitly instead of rewriting malformed historical arrays', async () => {
    const query = jest.fn(async (sql: string, _parameters?: unknown[]) => (
      sql.startsWith('SELECT')
        ? [{ ...legacyRows[0], threats: '{"not":"an array"}' }]
        : []
    ));

    await expect(backfillSwotFactors(
      { query } as unknown as QueryRunner,
      'postgres',
    )).rejects.toThrow('Cannot backfill SWOT report-1: threats must be an array of strings.');
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('rolls back only factors identified as legacy backfill rows', async () => {
    const query = jest.fn().mockResolvedValue(undefined);
    await removeBackfilledSwotFactors({ query } as unknown as QueryRunner);

    expect(query).toHaveBeenCalledWith(
      "DELETE FROM swot_factors WHERE origin = 'LEGACY_UNATTRIBUTED'",
    );
  });
});
