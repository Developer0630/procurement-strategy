import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  CreateStrategyOptionDto,
  GenerateRecommendationsDto,
  QueryStrategyRecommendationsDto,
} from './dto/strategy.dto';
import { TcoSimulateDto } from './dto/procurefit.dto';

describe('Strategy workflow DTO contracts', () => {
  it('requires product and annual-period identity for TCO requests', async () => {
    const tcoRequest = {
      itemId: '35b8cb2b-5ffc-49f6-9059-045f10b288f2',
      period: '2027',
      unitPrice: 100,
      annualQty: 365,
      leadTimeGlobalDays: 10,
      localSharePct: 30,
      localDeltaPct: 4,
      leadTimeLocalDays: 7,
      holdRatePct: 18,
      safetyStockADays: 20,
      safetyStockBDays: 12,
      adminPerSupplier: 10,
      downtimePerDay: 10,
      probA: 0.2,
      daysA: 10,
      probB: 0.1,
      daysB: 5,
      swQa: 1,
      swTrial: 1,
      swAudit: 1,
    };
    const valid = plainToInstance(TcoSimulateDto, tcoRequest);
    const missingScope = plainToInstance(TcoSimulateDto, {
      ...tcoRequest,
      itemId: undefined,
      period: undefined,
    });

    await expect(validate(valid)).resolves.toHaveLength(0);
    const invalidLeadTime = plainToInstance(TcoSimulateDto, {
      ...tcoRequest,
      leadTimeGlobalDays: -1,
    });
    const leadTimeErrors = await validate(invalidLeadTime);
    expect(leadTimeErrors.map((error) => error.property)).toContain('leadTimeGlobalDays');

    const missingScopeErrors = await validate(missingScope);
    expect(missingScopeErrors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['itemId', 'period']),
    );
  });

  it('accepts product-scoped option and recommendation requests', async () => {
    const option = plainToInstance(CreateStrategyOptionDto, {
      itemId: '35b8cb2b-5ffc-49f6-9059-045f10b288f2',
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
    const recommendation = plainToInstance(GenerateRecommendationsDto, {
      itemId: '35b8cb2b-5ffc-49f6-9059-045f10b288f2',
      period: '2026-Q4',
    });
    const recommendationQuery = plainToInstance(QueryStrategyRecommendationsDto, {
      itemId: '35b8cb2b-5ffc-49f6-9059-045f10b288f2',
      period: '2026-Q4',
    });

    await expect(validate(option)).resolves.toHaveLength(0);
    await expect(validate(recommendation)).resolves.toHaveLength(0);
    await expect(validate(recommendationQuery)).resolves.toHaveLength(0);
  });

  it('rejects invalid item identity and option criteria', async () => {
    const option = plainToInstance(CreateStrategyOptionDto, {
      itemId: 'not-an-id',
      name: 'Dual source',
      sourcingType: 'UNSUPPORTED',
      criteriaScores: {
        price: 11,
        quality: 8,
        capacity: 6,
        leadTime: 7,
        logisticsCost: 6,
        risk: 8,
      },
    });
    const recommendation = plainToInstance(GenerateRecommendationsDto, {
      itemId: 'not-an-id',
      period: '2026-Q4',
    });
    const recommendationQuery = plainToInstance(QueryStrategyRecommendationsDto, {
      itemId: 'not-an-id',
      period: 2026,
    });

    const optionErrors = await validate(option);
    const recommendationErrors = await validate(recommendation);
    const queryErrors = await validate(recommendationQuery);

    expect(optionErrors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['itemId', 'sourcingType', 'criteriaScores']),
    );
    expect(recommendationErrors.map((error) => error.property)).toContain('itemId');
    expect(queryErrors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['itemId', 'period']),
    );
  });
});
