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
  const findSpendForecasts = jest.fn().mockResolvedValue([]);
  const spendRepository = {
    find: findSpendForecasts,
  } as unknown as Repository<ItemSpendForecast>;
  const riskRepository = emptyRepository<SupplyRiskAssessment>();
  const classificationRepository = {
    find: jest.fn().mockResolvedValue([]),
    delete: jest.fn().mockResolvedValue(undefined),
    create: jest.fn((input: DeepPartial<KraljicClassification>) =>
      Object.assign(new KraljicClassification(), input),
    ),
    save: jest.fn(async (records: KraljicClassification[]) => records),
  } as unknown as Repository<KraljicClassification>;
  const optionRepository = {
    find: jest.fn().mockResolvedValue([]),
    create: jest.fn((input: DeepPartial<StrategyOption>) =>
      Object.assign(new StrategyOption(), input, { id: 'new-option-id' }),
    ),
    save: jest.fn(async (entity: StrategyOption) => entity),
  } as unknown as Repository<StrategyOption>;
  const recommendationRepository = {
    find: jest.fn().mockResolvedValue([]),
    create: jest.fn((input: DeepPartial<StrategyRecommendation>) =>
      Object.assign(new StrategyRecommendation(), input, { id: 'new-recommendation-id' }),
    ),
    save: jest.fn(async (records: StrategyRecommendation[]) => records),
    delete: jest.fn(),
  } as unknown as Repository<StrategyRecommendation>;
  const service = new StrategyService(
    dataSource,
    swotRepository,
    classificationRepository,
    optionRepository,
    recommendationRepository,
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
    findSpendForecasts,
    riskRepository,
    classificationRepository,
    optionRepository,
    recommendationRepository,
  };
}

describe('StrategyService', () => {
  describe('TCO simulation', () => {
    const request = {
      itemId: '4e4dcb2e-3bba-4c50-9b11-4a7b870f4c9b',
      period: '2027',
      unitPrice: 999,
      annualQty: 999,
      leadTimeGlobalDays: 10,
      localSharePct: 0,
      localDeltaPct: 0,
      leadTimeLocalDays: 5,
      holdRatePct: 10,
      safetyStockADays: 2,
      safetyStockBDays: 3,
      adminPerSupplier: 7,
      downtimePerDay: 100,
      probA: 0.2,
      daysA: 4,
      probB: 0.1,
      daysB: 3,
      swQa: 10,
      swTrial: 20,
      swAudit: 30,
    };

    it('uses only the unique VND forecast for the requested item and period', async () => {
      const { service, findSpendForecasts } = createService();
      findSpendForecasts.mockResolvedValue([{
        itemId: request.itemId,
        period: request.period,
        unitPrice: '100.00',
        annualQuantity: '365.00',
        currency: 'vnd',
      }]);

      const result = await service.simulateTco(request);

      expect(findSpendForecasts).toHaveBeenCalledWith({
        where: { itemId: request.itemId, period: request.period },
      });
      expect(result).toMatchObject({
        status: 'available',
        itemId: request.itemId,
        period: request.period,
        unitPrice: 100,
        annualQty: 365,
        currency: 'VND',
      });
      if (result.status === 'available') {
        expect(result.scenarioA.purchaseA).toBe(36500);
      }
    });

    it('rejects missing, duplicate, and unsupported-currency forecasts', async () => {
      const { service, findSpendForecasts } = createService();

      findSpendForecasts.mockResolvedValue([]);
      await expect(service.simulateTco(request)).rejects.toThrow(
        'No Spend Forecast found for the selected item and period.',
      );

      findSpendForecasts.mockResolvedValue([{ currency: 'VND' }, { currency: 'VND' }]);
      await expect(service.simulateTco(request)).rejects.toThrow(
        'Multiple Spend Forecast records exist for the selected item and period.',
      );

      findSpendForecasts.mockResolvedValue([{
        unitPrice: 100,
        annualQuantity: 365,
        currency: 'USD',
      }]);
      await expect(service.simulateTco(request)).rejects.toThrow(
        'TCO requires a VND Spend Forecast. The selected forecast currency is not supported.',
      );

      findSpendForecasts.mockResolvedValue([{
        unitPrice: 0,
        annualQuantity: 365,
        currency: 'VND',
      }]);
      await expect(service.simulateTco(request)).rejects.toThrow(
        'The selected Spend Forecast must have a valid unitPrice greater than zero.',
      );

      findSpendForecasts.mockResolvedValue([{
        unitPrice: 100,
        annualQuantity: 0,
        currency: 'VND',
      }]);
      await expect(service.simulateTco(request)).rejects.toThrow(
        'The selected Spend Forecast must have a valid annualQuantity greater than zero.',
      );
    });

    it('requires an annual period and refuses to convert month or quarter forecasts', async () => {
      const { service, findSpendForecasts } = createService();

      await expect(service.simulateTco({ ...request, itemId: '' })).rejects.toThrow(
        'itemId and period must be provided together.',
      );
      await expect(service.simulateTco({ ...request, period: '2027-Q1' })).rejects.toThrow(
        'TCO requires an annual Spend Forecast period (YYYY). Monthly and quarterly periods are not converted.',
      );
      await expect(service.simulateTco({ ...request, period: '2027-01' })).rejects.toThrow(
        'TCO requires an annual Spend Forecast period (YYYY). Monthly and quarterly periods are not converted.',
      );

      expect(findSpendForecasts).not.toHaveBeenCalled();
    });
  });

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

  describe('item-scoped strategy workflows', () => {
    it('persists a strategy option with its selected item association', async () => {
      const { service, optionRepository } = createService();

      await service.createOption({
        itemId: 'item-1',
        name: 'Dual source',
        sourcingType: 'HYBRID',
        criteriaScores: {
          price: 7,
          quality: 8,
          capacity: 6,
          leadTime: 7,
          logisticsCost: 6,
          risk: 8,
        },
      });

      expect(optionRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ itemId: 'item-1', name: 'Dual source' }),
      );
      expect(optionRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ itemId: 'item-1' }),
      );
    });

    it('filters recommendation retrieval to the requested item', async () => {
      const { service, recommendationRepository } = createService();

      await service.findAllRecommendations('item-1');

      expect(recommendationRepository.find).toHaveBeenCalledWith({
        where: { itemId: 'item-1' },
        relations: ['item', 'swotAnalysis', 'selectedOption'],
        order: { createdAt: 'DESC' },
      });
    });

    it('filters recommendations by both item and period, excluding other periods and legacy rows', async () => {
      const { service, recommendationRepository } = createService();
      const current = Object.assign(new StrategyRecommendation(), {
        id: 'current',
        itemId: 'item-1',
        period: '2026-Q4',
      });
      const otherPeriod = Object.assign(new StrategyRecommendation(), {
        id: 'other-period',
        itemId: 'item-1',
        period: '2026-Q3',
      });
      const legacy = Object.assign(new StrategyRecommendation(), {
        id: 'legacy',
        itemId: 'item-1',
        period: null,
      });
      const records = [current, otherPeriod, legacy];
      recommendationRepository.find = jest.fn().mockImplementation(
        ({ where }: { where?: { itemId?: string; period?: string } }) =>
          Promise.resolve(records.filter((record) =>
            (where?.itemId === undefined || record.itemId === where.itemId) &&
            (where?.period === undefined || record.period === where.period),
          )),
      );

      const result = await service.findAllRecommendations('item-1', '2026-Q4');

      expect(recommendationRepository.find).toHaveBeenCalledWith({
        where: { itemId: 'item-1', period: '2026-Q4' },
        relations: ['item', 'swotAnalysis', 'selectedOption'],
        order: { createdAt: 'DESC' },
      });
      expect(result).toEqual([current]);
    });

    it('generates recommendations only for the requested item and period', async () => {
      const {
        service,
        classificationRepository,
        optionRepository,
        recommendationRepository,
        auditLogsService,
      } = createService();
      const itemOption = Object.assign(new StrategyOption(), {
        id: 'option-1',
        itemId: 'item-1',
      });
      optionRepository.find = jest.fn().mockResolvedValue([itemOption]);
      classificationRepository.find = jest.fn().mockResolvedValue([
        Object.assign(new KraljicClassification(), {
          id: 'classification-1',
          itemId: 'item-1',
          item: { name: 'Item One' },
          period: '2026-Q4',
          quadrant: 'STRATEGIC',
          impactScore: 4,
          riskScore: 4,
        }),
      ]);

      const recommendations = await service.generateRecommendations(
        { itemId: 'item-1', period: '2026-Q4' },
        'user-1',
      );

      expect(classificationRepository.find).toHaveBeenCalledWith({
        where: { period: '2026-Q4', itemId: 'item-1' },
        relations: ['item'],
      });
      expect(optionRepository.find).toHaveBeenCalledWith({
        where: { itemId: 'item-1' },
        order: { weightedScore: 'DESC' },
      });
      expect(recommendationRepository.save).toHaveBeenCalledTimes(1);
      expect(recommendationRepository.delete).not.toHaveBeenCalled();
      expect(recommendations).toHaveLength(1);
      expect(recommendations[0].itemId).toBe('item-1');
      expect(recommendations[0].period).toBe('2026-Q4');
      expect(recommendations[0].selectedOptionId).toBe('option-1');
      expect(recommendationRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ itemId: 'item-1', period: '2026-Q4' }),
      );
      expect(auditLogsService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'GENERATE_RECOMMENDATIONS',
          details: expect.objectContaining({ itemId: 'item-1', generatedCount: 1 }),
        }),
      );
    });

    it('preserves existing recommendations and reports a missing item classification', async () => {
      const {
        service,
        classificationRepository,
        recommendationRepository,
      } = createService();
      classificationRepository.find = jest.fn().mockResolvedValue([]);

      await expect(
        service.generateRecommendations({ itemId: 'item-1', period: '2026-Q4' }),
      ).rejects.toThrow('No Kraljic classification found for the selected item and period.');
      expect(recommendationRepository.save).not.toHaveBeenCalled();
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
