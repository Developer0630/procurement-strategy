import { MigrationInterface, QueryRunner } from 'typeorm';
import {
  backfillSwotFactors,
  removeBackfilledSwotFactors,
} from '../shared/backfill-swot-factors';

export class BackfillSwotFactorsFromLegacyArrays1735900000000
  implements MigrationInterface
{
  name = 'BackfillSwotFactorsFromLegacyArrays1735900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await backfillSwotFactors(queryRunner, 'postgres');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await removeBackfilledSwotFactors(queryRunner);
  }
}
