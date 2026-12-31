import { DataSource, DeepPartial, ObjectLiteral, QueryRunner, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ItemSpendForecast } from '../master-data/entities/item-spend-forecast.entity';
import { ProcurementItem } from '../master-data/entities/procurement-item.entity';
import { Supplier } from '../master-data/entities/supplier.entity';
import { SupplyRiskAssessment } from '../master-data/entities/supply-risk-assessment.entity';
import { KraljicClassification } from './entities/kraljic-classification.entity';
import { StrategyOption } from './entities/strategy-option.entity';
import { StrategyRecommendation } from './entities/strategy-recommendation.entity';
import { SwotAnalysis } from './entities/swot-analysis.entity';
import { StrategyService } from './strategy.service';

const COMPANY_WIDE_TITLE = 'Phân tích SWOT toàn doanh nghiệp';

function emptyRepository<T extends ObjectLiteral>(): Repository<T> {
  return {
    find: jest.fn().mockResolvedValue([]),
  } as unknown as Repository<T>;
}

function createService(databaseType: 'mysql' | 'postgres' = 'mysql') {
  let persisted: SwotAnalysis | null = null;
  const findSwot = jest.fn().mockResolvedValue([]);
  const findOneSwot = jest.fn(async () => persisted);
  const createSwot = jest.fn((input: DeepPartial<SwotAnalysis>) =>
    Object.assign(new SwotAnalysis(), input, { id: 'new-report-id' }),
  );
  const saveSwot = jest.fn(async (entity: SwotAnalysis) => {
    persisted = entity;
    return entity;
  });
  const swotRepository = {
    find: findSwot,
    findOne: findOneSwot,
    create: createSwot,
    save: saveSwot,
  } as unknown as Repository<SwotAnalysis>;
  const query = jest.fn().mockResolvedValue([{ acquired: 1 }]);
  const queryRunner = {
    connect: jest.fn().mockResolvedValue(undefined),
    startTransaction: jest.fn().mockResolvedValue(undefined),
    query,
    manager: {
      getRepository: jest.fn().mockReturnValue(swotRepository),
    },
    isTransactionActive: true,
    commitTransaction: jest.fn().mockResolvedValue(undefined),
    rollbackTransaction: jest.fn().mockResolvedValue(undefined),
    release: jest.fn().mockResolvedValue(undefined),
  } as unknown as QueryRunner;
  const dataSource = {
    options: { type: databaseType },
    createQueryRunner: jest.fn().mockReturnValue(queryRunner),
  } as unknown as DataSource;
  const auditLogsService = {
    log: jest.fn().mockResolvedValue(undefined),
  } as unknown as AuditLogsService;
  const itemRepository = emptyRepository<ProcurementItem>();
  const spendRepository = emptyRepository<ItemSpendForecast>();
  const riskRepository = emptyRepository<SupplyRiskAssessment>();
  const classificationRepository = {
    find: jest.fn().mockResolvedValue([]),
    delete: jest.fn().mockResolvedValue(undefined),
    create: jest.fn((input: DeepPartial<KraljicClassification>) =>
      Object.assign(new KraljicClassification(), input),
    ),
    save: jest.fn(async (records: KraljicClassification[]) => records),
  } as unknown as Repository<KraljicClassification>;
  const service = new StrategyService(
    dataSource,
    swotRepository,
    classificationRepository,
    emptyRepository<StrategyOption>(),
    emptyRepository<StrategyRecommendation>(),
    itemRepository,
    emptyRepository<Supplier>(),
    spendRepository,
    riskRepository,
    auditLogsService,
  );

  return {
    service,
    findSwot,
    findOneSwot,
    createSwot,
    saveSwot,
    query,
    queryRunner,
    auditLogsService,
    itemRepository,
    spendRepository,
    riskRepository,
    classificationRepository,
  };
}

describe('StrategyService company-wide SWOT', () => {
  it('creates once, then updates the same report on later generations', async () => {
    const {
      service,
      findOneSwot,
      createSwot,
      saveSwot,
      query,
      auditLogsService,
    } = createService();

    const first = await service.generateSwot({ title: COMPANY_WIDE_TITLE }, 'user-1');
    const second = await service.generateSwot(
      { title: COMPANY_WIDE_TITLE, notes: 'Updated report' },
      'user-2',
    );
    const secondNotes = second.notes;
    const third = await service.generateSwot({ title: COMPANY_WIDE_TITLE }, 'user-3');

    expect([first.id, second.id, third.id]).toEqual([
      'new-report-id',
      'new-report-id',
      'new-report-id',
    ]);
    expect(createSwot).toHaveBeenCalledTimes(1);
    expect(saveSwot).toHaveBeenCalledTimes(3);
    expect(findOneSwot).toHaveBeenCalledTimes(3);
    expect(findOneSwot).toHaveBeenCalledWith({
      where: { title: COMPANY_WIDE_TITLE },
      order: { createdAt: 'DESC' },
    });
    expect(secondNotes).toBe('Updated report');
    expect(third.notes).toBeNull();
    expect(third.createdBy).toBe('user-1');
    expect(query).toHaveBeenCalledTimes(6);
    expect(auditLogsService.log).toHaveBeenCalledTimes(3);
    expect(auditLogsService.log).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: 'GENERATE_SWOT',
        entityId: 'new-report-id',
      }),
    );
  });

  it('returns only the latest canonical report when requested and keeps the history query unchanged', async () => {
    const { service, findSwot } = createService();

    await service.findAllSwot(true);
    expect(findSwot).toHaveBeenLastCalledWith({
      where: { title: COMPANY_WIDE_TITLE },
      order: { createdAt: 'DESC' },
      take: 1,
    });

    await service.findAllSwot();
    expect(findSwot).toHaveBeenLastCalledWith({
      order: { createdAt: 'DESC' },
    });
  });

  it('uses a transaction-scoped advisory lock for PostgreSQL generation', async () => {
    const { service, query } = createService('postgres');

    await service.generateSwot({ title: COMPANY_WIDE_TITLE }, 'user-1');

    expect(query).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtext($1))',
      ['procurefit:company-wide-swot'],
    );
  });

  it('fails generation without saving when the MySQL lock cannot be acquired', async () => {
    const { service, query, saveSwot, queryRunner } = createService();
    query.mockResolvedValueOnce([{ acquired: 0 }]);

    await expect(
      service.generateSwot({ title: COMPANY_WIDE_TITLE }, 'user-1'),
    ).rejects.toThrow('Could not acquire the company-wide SWOT generation lock.');

    expect(saveSwot).not.toHaveBeenCalled();
    expect(queryRunner.rollbackTransaction).toHaveBeenCalledTimes(1);
  });

  it('classifies with the same most-recently-updated assessment shown as current', async () => {
    const {
      service,
      itemRepository,
      riskRepository,
    } = createService();
    itemRepository.find = jest.fn().mockResolvedValue([
      Object.assign(new ProcurementItem(), {
        id: 'item-1',
        productionImpactScore: 3,
      }),
    ]);
    riskRepository.find = jest.fn().mockResolvedValue([
      Object.assign(new SupplyRiskAssessment(), {
        id: 'created-later',
        itemId: 'item-1',
        createdAt: new Date('2026-01-03T00:00:00.000Z'),
        updatedAt: new Date('2026-01-04T00:00:00.000Z'),
        overallRiskScore: 2,
      }),
      Object.assign(new SupplyRiskAssessment(), {
        id: 'updated-later',
        itemId: 'item-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-05T00:00:00.000Z'),
        overallRiskScore: 4.5,
      }),
    ]);

    const [classification] = await service.classifyKraljic();

    expect(classification.riskScore).toBe(4.5);
  });
});
