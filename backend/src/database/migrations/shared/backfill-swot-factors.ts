import { randomUUID } from 'crypto';
import { QueryRunner } from 'typeorm';

type LegacySwotRow = {
  id: string;
  strengths: unknown;
  weaknesses: unknown;
  opportunities: unknown;
  threats: unknown;
};

const QUADRANTS = [
  ['STRENGTHS', 'strengths'],
  ['WEAKNESSES', 'weaknesses'],
  ['OPPORTUNITIES', 'opportunities'],
  ['THREATS', 'threats'],
] as const;

function readStringArray(value: unknown, field: string, reportId: string): string[] {
  let parsed = value;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      throw new Error(`Cannot backfill SWOT ${reportId}: ${field} is not valid JSON.`);
    }
  }

  if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === 'string')) {
    throw new Error(`Cannot backfill SWOT ${reportId}: ${field} must be an array of strings.`);
  }
  return parsed;
}

export async function backfillSwotFactors(
  queryRunner: QueryRunner,
  dialect: 'mysql' | 'postgres',
): Promise<void> {
  const rows = (await queryRunner.query(
    'SELECT id, strengths, weaknesses, opportunities, threats FROM swot_analyses',
  )) as LegacySwotRow[];
  const normalizedRows = rows.map((row) => ({
    id: row.id,
    quadrants: QUADRANTS.map(([quadrant, field]) => ({
      quadrant,
      values: readStringArray(row[field], field, row.id),
    })),
  }));

  for (const row of normalizedRows) {
    for (const { quadrant, values } of row.quadrants) {
      for (const [sortOrder, content] of values.entries()) {
        const valuesToInsert = [
          randomUUID(),
          row.id,
          quadrant,
          content,
          sortOrder,
          'LEGACY_UNATTRIBUTED',
          null,
        ];
        if (dialect === 'mysql') {
          await queryRunner.query(
            `INSERT INTO swot_factors
              (id, swot_analysis_id, quadrant, content, sort_order, origin, provenance)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE id = id`,
            valuesToInsert,
          );
        } else {
          await queryRunner.query(
            `INSERT INTO swot_factors
              (id, swot_analysis_id, quadrant, content, sort_order, origin, provenance)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             ON CONFLICT (swot_analysis_id, quadrant, sort_order) DO NOTHING`,
            valuesToInsert,
          );
        }
      }
    }
  }
}

export async function removeBackfilledSwotFactors(
  queryRunner: QueryRunner,
): Promise<void> {
  await queryRunner.query(
    `DELETE FROM swot_factors WHERE origin = 'LEGACY_UNATTRIBUTED'`,
  );
}
