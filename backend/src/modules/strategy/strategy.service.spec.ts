import { DataSource, DeepPartial, ObjectLiteral, QueryFailedError, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ItemSpendForecast } from '../master-data/entities/item-spend-forecast.entity';
import { ProcurementItem } from '../master-data/entities/procurement-item.entity';
import { Supplier } from '../master-data/entities/supplier.entity';
import { SupplyRiskAssessment } from '../master-data/entities/supply-risk-assessment.entity';
import { KraljicClassification } from './entities/kraljic-classification.entity';
import { StrategyOption } from './entities/strategy-option.entity';
import { StrategyRecommendation } from './entities/strategy-recommendation.entity';
import { SwotAnalysis } from './entities/swot-analysis.entity';
import { Source } from './entities/source.entity';
import { SwotEvidence } from './entities/swot-evidence.entity';
import { SwotFactor } from './entities/swot-factor.entity';
import { SourceType, SwotFactorOrigin, SwotQuadrant, SwotScope } from './entities/swot.enums';
import { StrategyService } from './strategy.service';

const COMPANY_WIDE_TITLE = 'Phân tích SWOT toàn doanh nghiệp';

function emptyRepository<T extends ObjectLiteral>(
  extra: Record<string, unknown> = {},
): Repository<T> {
  return {
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((input: DeepPartial<T>) => Object.assign({}, input)),
    save: jest.fn(async (entity: T) => entity),
    ...extra,
  } as unknown as Repository<T>;
}

function createService() {
  let reportCount = 0;
  const findSwot = jest.fn().mockResolvedValue([]);
  const findOneSwot = jest.fn().mockResolvedValue(null);
  const createSwot = jest.fn((input: DeepPartial<SwotAnalysis>) =>
    Object.assign(new SwotAnalysis(), input),
  );
  const saveSwot = jest.fn(async (entity: SwotAnalysis) => {
    reportCount += 1;
    return Object.assign(entity, { id: `report-${reportCount}` });
  });
  const swotRepository = {
    find: findSwot,
    findOne: findOneSwot,
    create: createSwot,
    save: saveSwot,
  } as unknown as Repository<SwotAnalysis>;
  const factorRepository = emptyRepository<SwotFactor>({
    create: jest.fn((input: DeepPartial<SwotFactor>) =>
      Object.assign(new SwotFactor(), input),
    ),
    save: jest.fn(async (records: SwotFactor[]) =>
      records.map((record, index) => Object.assign(record, { id: `factor-${index + 1}` })),
    ),
  });
  const sourceRepository = emptyRepository<Source>({
    create: jest.fn((input: DeepPartial<Source>) => Object.assign(new Source(), input)),
    save: jest.fn(async (entity: Source) => Object.assign(entity, { id: 'source-1' })),
  });
  const evidenceRepository = emptyRepository<SwotEvidence>({
    create: jest.fn((input: DeepPartial<SwotEvidence>) =>
      Object.assign(new SwotEvidence(), input),
    ),
    save: jest.fn(async (entity: SwotEvidence) =>
      Object.assign(entity, { id: 'evidence-1' }),
    ),
  });
  const repositories = new Map<Function, unknown>([
    [SwotAnalysis, swotRepository],
    [SwotFactor, factorRepository],
  ]);
  const transaction = jest.fn(
    async (
      work: (manager: { getRepository: (entity: Function) => unknown }) => Promise<unknown>,
    ) => work({ getRepository: (entity) => repositories.get(entity) }),
  );
  const dataSource = {
    transaction,
  } as unknown as DataSource;
  const auditLogsService = {
    log: jest.fn().mockResolvedValue(undefined),
  } as unknown as AuditLogsService;
  const itemRepository = emptyRepository<ProcurementItem>();
  const supplierRepository = emptyRepository<Supplier>();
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
    factorRepository,
    sourceRepository,
    evidenceRepository,
    classificationRepository,
    optionRepository,
    recommendationRepository,
    itemRepository,
    supplierRepository,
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
    transaction,
    auditLogsService,
    itemRepository,
    supplierRepository,
    spendRepository,
    findSpendForecasts,
    riskRepository,
    classificationRepository,
    optionRepository,
    recommendationRepository,
    factorRepository,
    sourceRepository,
    evidenceRepository,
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

  it('creates a new immutable report version for each generation', async () => {
    const {
      service,
      findOneSwot,
      createSwot,
      saveSwot,
      transaction,
      auditLogsService,
    } = createService();

    const first = await service.generateSwot({ title: COMPANY_WIDE_TITLE }, 'user-1');
    const second = await service.generateSwot(
      { title: COMPANY_WIDE_TITLE, notes: 'Updated report' },
      'user-2',
    );
    const secondNotes = second.notes;
    const third = await service.generateSwot({ title: COMPANY_WIDE_TITLE }, 'user-3');

    expect([first.id, second.id, third.id]).toEqual(['report-1', 'report-2', 'report-3']);
    expect(createSwot).toHaveBeenCalledTimes(3);
    expect(saveSwot).toHaveBeenCalledTimes(3);
    expect(findOneSwot).not.toHaveBeenCalled();
    expect(transaction).toHaveBeenCalledTimes(3);
    expect(secondNotes).toBe('Updated report');
    expect(third.notes).toBeNull();
    expect(third.createdBy).toBe('user-3');
    expect(auditLogsService.log).toHaveBeenCalledTimes(3);
    expect(auditLogsService.log).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: 'GENERATE_SWOT',
        entityId: 'report-3',
      }),
    );
  });

  it('scopes product SWOT inputs to the selected item and exact period', async () => {
    const { service, itemRepository, findSpendForecasts, riskRepository } = createService();
    itemRepository.findOne = jest.fn().mockResolvedValue(
      Object.assign(new ProcurementItem(), {
        id: 'item-2',
        code: 'P-2',
        name: 'Product 2',
        categoryId: null,
        category: null,
        primarySupplier: null,
      }),
    );
    findSpendForecasts.mockResolvedValue([
      Object.assign(new ItemSpendForecast(), {
        id: 'forecast-item-2-2027',
        itemId: 'item-2',
        period: '2027',
        supplierId: null,
        totalSpend: 250,
        currency: 'VND',
      }),
    ]);
    riskRepository.find = jest.fn().mockResolvedValue([]);

    const report = await service.generateSwot(
      { scope: SwotScope.PRODUCT, itemId: 'item-2', period: '2027', title: 'Product SWOT' },
      'user-1',
    );

    expect(itemRepository.findOne).toHaveBeenCalledWith({
      where: { id: 'item-2' },
      relations: ['category', 'primarySupplier'],
    });
    expect(findSpendForecasts).toHaveBeenCalledWith({
      where: { itemId: 'item-2', period: '2027' },
      relations: ['supplier'],
    });
    expect(riskRepository.find).toHaveBeenCalledWith({ where: { itemId: 'item-2' } });
    expect(report.itemId).toBe('item-2');
    expect(report.period).toBe('2027');
    expect(report.scope).toBe(SwotScope.PRODUCT);
  });

  it('filters report history by requested scope, period, and item', () => {
    const { service, findSwot } = createService();

    service.findSwotReports({
      scope: SwotScope.PRODUCT,
      itemId: 'item-2',
      period: '2027',
    });
    expect(findSwot).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { scope: SwotScope.PRODUCT, period: '2027', itemId: 'item-2' },
    }));

    service.findSwotReports({ scope: SwotScope.COMPANY_WIDE, period: '2027' });
    expect(findSwot).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { scope: SwotScope.COMPANY_WIDE, period: '2027' },
    }));
    expect(() => service.findSwotReports({
      scope: SwotScope.PRODUCT,
      period: '2027',
    } as Parameters<StrategyService['findSwotReports']>[0])).toThrow(
      'itemId is required for PRODUCT SWOT reports.',
    );
    expect(() => service.findSwotReports({
      scope: SwotScope.COMPANY_WIDE,
      period: '2027',
      itemId: 'item-2',
    })).toThrow('itemId must not be supplied for COMPANY_WIDE SWOT reports.');
  });

  it('persists generated factor text separately from provenance', async () => {
    const { service, supplierRepository, factorRepository } = createService();
    supplierRepository.find = jest.fn().mockResolvedValue([
      Object.assign(new Supplier(), {
        id: 'supplier-1',
        name: 'Supplier 1',
        isActive: true,
        isDomestic: true,
        qualityScore: 90,
        onTimeDeliveryRate: 95,
        avgLeadTimeDays: 5,
      }),
    ]);

    await service.generateSwot({
      title: 'Company report',
      scope: SwotScope.COMPANY_WIDE,
      period: '2027',
    }, 'user-1');

    const savedFactors = (factorRepository.save as jest.Mock).mock.calls[0][0] as SwotFactor[];
    expect(savedFactors).toHaveLength(2);
    expect(savedFactors.map((factor) => factor.content)).toEqual([
      'Điểm chất lượng trung bình hiện tại của nhà cung cấp đang hoạt động là 90/100.',
      'Tỷ lệ giao hàng đúng hạn trung bình hiện tại là 95%.',
    ]);
    expect(savedFactors[0]).toEqual(expect.objectContaining({
      quadrant: SwotQuadrant.STRENGTHS,
      origin: SwotFactorOrigin.RULE_GENERATED,
      provenance: expect.objectContaining({ basis: 'CURRENT_SUPPLIER_SNAPSHOT' }),
    }));
  });

  it('does not quantify ambiguous product forecasts and labels risk as a current snapshot', async () => {
    const { service, itemRepository, findSpendForecasts, riskRepository } = createService();
    itemRepository.findOne = jest.fn().mockResolvedValue(
      Object.assign(new ProcurementItem(), {
        id: 'item-2',
        code: 'P-2',
        name: 'Product 2',
        categoryId: null,
        category: null,
        primarySupplier: null,
      }),
    );
    findSpendForecasts.mockResolvedValue([
      Object.assign(new ItemSpendForecast(), {
        id: 'forecast-1',
        itemId: 'item-2',
        period: '2027',
        totalSpend: 100,
        currency: 'VND',
      }),
      Object.assign(new ItemSpendForecast(), {
        id: 'forecast-2',
        itemId: 'item-2',
        period: '2027',
        totalSpend: 200,
        currency: 'VND',
      }),
    ]);
    riskRepository.find = jest.fn().mockResolvedValue([
      Object.assign(new SupplyRiskAssessment(), {
        id: 'risk-current',
        itemId: 'item-2',
        assessedAt: new Date('2027-03-10T10:00:00.000Z'),
        overallRiskScore: 4,
      }),
    ]);

    const report = await service.generateSwot({
      title: 'Product report',
      scope: SwotScope.PRODUCT,
      itemId: 'item-2',
      period: '2027',
    }, 'user-1');

    expect(report.metricsSnapshot).toEqual(expect.objectContaining({
      forecastStatus: 'MULTIPLE_UNAGGREGATED',
      totalSpend: null,
      forecastRecordCount: 2,
      riskAssessmentProvenance: expect.objectContaining({
        assessmentId: 'risk-current',
        itemId: 'item-2',
        assessedAt: '2027-03-10T10:00:00.000Z',
        basis: 'CURRENT_SNAPSHOT',
      }),
    }));
    expect(report.opportunities).toEqual([]);
    expect(report.threats[0]).toContain('đây không phải snapshot lịch sử');
  });

  it('validates source metadata and links evidence idempotently', async () => {
    const { service, sourceRepository, evidenceRepository, factorRepository } = createService();

    await expect(service.createSource({
      sourceType: SourceType.WEBSITE,
      title: 'Market page',
    }, 'user-1')).rejects.toThrow('url is required for WEBSITE sources.');
    expect(sourceRepository.save).not.toHaveBeenCalled();

    factorRepository.findOne = jest.fn().mockResolvedValue(
      Object.assign(new SwotFactor(), { id: 'factor-1' }),
    );
    sourceRepository.findOne = jest.fn().mockResolvedValue(
      Object.assign(new Source(), { id: 'source-1', archivedAt: null }),
    );
    evidenceRepository.findOne = jest.fn().mockResolvedValue(null);
    const created = await service.addSwotEvidence('factor-1', {
      sourceId: 'source-1',
      excerpt: '  Market demand grew  ',
      locator: '  page 4  ',
    }, 'user-1');

    expect(evidenceRepository.save).toHaveBeenCalledWith(expect.objectContaining({
      factorId: 'factor-1',
      sourceId: 'source-1',
      excerpt: 'Market demand grew',
      locator: 'page 4',
      createdBy: 'user-1',
      evidenceFingerprint: expect.stringMatching(/^[a-f0-9]{64}$/),
    }));
    expect(created.id).toBe('evidence-1');

    evidenceRepository.findOne = jest.fn().mockResolvedValue(created);
    await service.addSwotEvidence('factor-1', {
      sourceId: 'source-1',
      excerpt: 'Market demand grew',
      locator: 'page 4',
    }, 'user-1');
    expect(evidenceRepository.save).toHaveBeenCalledTimes(1);

    const concurrentDuplicate = Object.assign(new SwotEvidence(), { id: 'existing-evidence' });
    evidenceRepository.findOne = jest.fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(concurrentDuplicate);
    evidenceRepository.save = jest.fn().mockRejectedValue(
      new QueryFailedError(
        'INSERT',
        [],
        Object.assign(new Error('duplicate'), { code: '23505' }),
      ),
    );
    await expect(service.addSwotEvidence('factor-1', {
      sourceId: 'source-1',
      excerpt: 'Concurrent request',
    }, 'user-1')).resolves.toBe(concurrentDuplicate);
  });

  it('deduplicates concurrent Source creation by canonical URL', async () => {
    const { service, sourceRepository, auditLogsService } = createService();
    const existing = Object.assign(new Source(), { id: 'source-existing', archivedAt: null });
    sourceRepository.findOne = jest.fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existing);
    sourceRepository.save = jest.fn().mockRejectedValue(
      new QueryFailedError(
        'INSERT',
        [],
        Object.assign(new Error('duplicate'), { code: 'ER_DUP_ENTRY' }),
      ),
    );

    await expect(service.createSource({
      sourceType: SourceType.WEBSITE,
      title: 'Market page',
      url: 'https://example.test/report?utm_source=campaign&z=2&a=1',
    }, 'user-1')).resolves.toBe(existing);

    expect(sourceRepository.save).toHaveBeenCalledWith(expect.objectContaining({
      url: 'https://example.test/report?a=1&z=2',
      canonicalUrlHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    }));
    expect(sourceRepository.findOne).toHaveBeenCalledTimes(2);
    expect(auditLogsService.log).not.toHaveBeenCalled();
  });

  it('retrieves evidence from both the factor and source directions, including archived sources', async () => {
    const { service, factorRepository, sourceRepository, evidenceRepository } = createService();
    factorRepository.findOne = jest.fn().mockResolvedValue(
      Object.assign(new SwotFactor(), { id: 'factor-1' }),
    );
    sourceRepository.findOne = jest.fn().mockResolvedValue(
      Object.assign(new Source(), {
        id: 'source-1',
        archivedAt: new Date('2027-01-01T00:00:00.000Z'),
      }),
    );
    const findEvidence = jest.fn().mockResolvedValue([]);
    evidenceRepository.find = findEvidence;

    await service.findFactorEvidence('factor-1');
    expect(findEvidence).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { factorId: 'factor-1' },
      withDeleted: true,
    }));
    await service.findSourceEvidence('source-1');
    expect(sourceRepository.findOne).toHaveBeenCalledWith({
      where: { id: 'source-1' },
      withDeleted: true,
    });
    expect(findEvidence).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { sourceId: 'source-1' },
      withDeleted: true,
    }));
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
