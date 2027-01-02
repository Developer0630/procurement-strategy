import type { DataSource as DataSourceType } from 'typeorm';
import { SupportedDbType } from './database.constants';

describe('TypeORM entity metadata cross-database compatibility', () => {
  const originalDbType = process.env.DB_TYPE;

  afterEach(() => {
    if (originalDbType === undefined) {
      delete process.env.DB_TYPE;
    } else {
      process.env.DB_TYPE = originalDbType;
    }
    jest.resetModules();
  });

  it.each<SupportedDbType>(['postgres', 'mysql'])(
    'builds metadata for all entities without driver errors on %s',
    async (dbType) => {
      jest.resetModules();
      process.env.DB_TYPE = dbType;

      // Freshly load TypeORM & config so dialect-sensitive column decorators
      // (e.g. getDateTimeColumnType()) evaluate for the target DB_TYPE.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { DataSource } = require('typeorm') as typeof import('typeorm');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { buildDataSourceOptions } =
        require('../config/database.config') as typeof import('../config/database.config');

      class InspectableDataSource extends DataSource {
        public async buildAllMetadatas(): Promise<void> {
          await this.buildMetadatas();
        }
      }

      const options = buildDataSourceOptions(
        {
          DB_TYPE: dbType,
          DB_HOST: '127.0.0.1',
          DB_PORT: dbType === 'postgres' ? '5432' : '3306',
          DB_USERNAME: 'test_user',
          DB_PASSWORD: 'test_password',
          DB_DATABASE: 'test_db',
        },
        {
          useSourcePaths: true,
          dbTypeOverride: dbType,
          includeEntitiesGlob: true,
        },
      );

      const dataSource = new InspectableDataSource(
        options,
      ) as InspectableDataSource & DataSourceType;
      await expect(dataSource.buildAllMetadatas()).resolves.toBeUndefined();

      expect(dataSource.entityMetadatas.length).toBeGreaterThanOrEqual(25);

      const expectedUuidCols: Array<[string, string]> = [
        ['KraljicClassification', 'itemId'],
        ['StrategyOption', 'itemId'],
        ['StrategyRecommendation', 'itemId'],
        ['StrategyRecommendation', 'swotAnalysisId'],
        ['StrategyRecommendation', 'selectedOptionId'],
      ];

      for (const [entityName, propName] of expectedUuidCols) {
        const meta = dataSource.entityMetadatas.find(
          (m) => m.name === entityName,
        );
        expect(meta).toBeDefined();
        const col = meta?.columns.find((c) => c.propertyName === propName);
        expect(col?.type).toBe('uuid');
        expect(col?.length).toBe('');
      }

      // Ensure no entity has length set on uuid columns in either dialect
      for (const meta of dataSource.entityMetadatas) {
        for (const col of meta.columns) {
          if (col.type === 'uuid') {
            expect(col.length).toBe('');
          }
        }
      }
    },
  );
});
