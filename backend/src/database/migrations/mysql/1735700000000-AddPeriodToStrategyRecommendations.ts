import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPeriodToStrategyRecommendations1735700000000
  implements MigrationInterface
{
  name = 'AddPeriodToStrategyRecommendations1735700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`strategy_recommendations\`
        ADD COLUMN \`period\` varchar(30) NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`strategy_recommendations\`
        DROP COLUMN \`period\`
    `);
  }
}
