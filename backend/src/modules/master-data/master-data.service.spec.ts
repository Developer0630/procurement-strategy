import { ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DeepPartial, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ItemCategory } from './entities/item-category.entity';
import { ItemSpendForecast } from './entities/item-spend-forecast.entity';
import { ProcurementItem } from './entities/procurement-item.entity';
import { Supplier } from './entities/supplier.entity';
import { SupplyRiskAssessment } from './entities/supply-risk-assessment.entity';
import {
  CreateProcurementItemDto,
  CreateSpendForecastDto,
  CreateSupplyRiskDto,
  UpdateProcurementItemDto,
  UpdateSpendForecastDto,
  UpdateSupplyRiskDto,
} from './dto/master-data.dto';
import { MasterDataService } from './master-data.service';

const CATEGORY_ID = 'e89a1253-7fa0-481a-a8bc-15676cbff65e';
const SUPPLIER_ID = '1c3548df-42c1-4eb6-84c7-bb7fc7c2703e';
const ITEM_ID = '6b47dbaf-37fa-4f69-812d-f2085f2d7569';

function createService() {
  const category = Object.assign(new ItemCategory(), {
    id: CATEGORY_ID,
    code: 'RAW',
    name: 'Raw materials',
  });
  const supplier = Object.assign(new Supplier(), {
    id: SUPPLIER_ID,
    code: 'SUP-1',
    name: 'Supplier 1',
  });
  const itemRepoMock = {
    findOne: jest.fn(),
    create: jest.fn((input: DeepPartial<ProcurementItem>) =>
      Object.assign(new ProcurementItem(), input, { id: 'item-id' }),
    ),
    save: jest.fn(async (item: ProcurementItem) => item),
  };
  const categoryRepoMock = {
    findOne: jest.fn().mockResolvedValue(category),
  };
  const supplierRepoMock = {
    findOne: jest.fn().mockResolvedValue(supplier),
  };
  const spendRepoMock = {
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn(),
    create: jest.fn((input: DeepPartial<ItemSpendForecast>) =>
      Object.assign(new ItemSpendForecast(), input, { id: 'forecast-id' }),
    ),
    save: jest.fn(async (forecast: ItemSpendForecast) => forecast),
  };
  const riskRepoMock = {
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn(),
    create: jest.fn((input: DeepPartial<SupplyRiskAssessment>) =>
      Object.assign(new SupplyRiskAssessment(), input, { id: 'risk-id' }),
    ),
    save: jest.fn(async (assessment: SupplyRiskAssessment) => assessment),
  };
  const auditLogsService = {
    log: jest.fn().mockResolvedValue(undefined),
  } as unknown as AuditLogsService;
  const service = new MasterDataService(
    categoryRepoMock as unknown as Repository<ItemCategory>,
    supplierRepoMock as unknown as Repository<Supplier>,
    itemRepoMock as unknown as Repository<ProcurementItem>,
    spendRepoMock as unknown as Repository<ItemSpendForecast>,
    riskRepoMock as unknown as Repository<SupplyRiskAssessment>,
    auditLogsService,
  );

  return {
    service,
    categoryRepoMock,
    supplierRepoMock,
    itemRepoMock,
    spendRepoMock,
    riskRepoMock,
    auditLogsService,
  };
}

const validCreateDto: CreateProcurementItemDto = {
  code: ' item-01 ',
  name: 'Item 1',
  categoryId: CATEGORY_ID,
  primarySupplierId: SUPPLIER_ID,
};

describe('MasterDataService procurement item CRUD', () => {
  it('creates a normalized item after verifying category and primary supplier', async () => {
    const {
      service,
      categoryRepoMock,
      supplierRepoMock,
      itemRepoMock,
      auditLogsService,
    } = createService();
    itemRepoMock.findOne.mockResolvedValueOnce(null);

    const result = await service.createItem(validCreateDto, 'user-id');

    expect(categoryRepoMock.findOne).toHaveBeenCalledWith({
      where: { id: CATEGORY_ID },
    });
    expect(supplierRepoMock.findOne).toHaveBeenCalledWith({
      where: { id: SUPPLIER_ID },
    });
    expect(itemRepoMock.create).toHaveBeenCalledWith({
      ...validCreateDto,
      code: 'ITEM-01',
    });
    expect(result.id).toBe('item-id');
    expect(auditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CREATE_ITEM', entityId: 'item-id' }),
    );
  });

  it('rejects duplicate codes before saving', async () => {
    const { service, itemRepoMock } = createService();
    itemRepoMock.findOne.mockResolvedValueOnce(new ProcurementItem());

    await expect(service.createItem(validCreateDto)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(itemRepoMock.save).not.toHaveBeenCalled();
  });

  it('rejects missing category and supplier references', async () => {
    const {
      service,
      categoryRepoMock,
      supplierRepoMock,
      itemRepoMock,
    } = createService();
    itemRepoMock.findOne.mockResolvedValue(null);
    categoryRepoMock.findOne.mockResolvedValueOnce(null);

    await expect(service.createItem(validCreateDto)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(itemRepoMock.save).not.toHaveBeenCalled();

    categoryRepoMock.findOne.mockResolvedValueOnce(new ItemCategory());
    supplierRepoMock.findOne.mockResolvedValueOnce(null);
    await expect(service.createItem(validCreateDto)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(itemRepoMock.save).not.toHaveBeenCalled();
  });

  it('validates update references and allows clearing the optional primary supplier', async () => {
    const {
      service,
      categoryRepoMock,
      supplierRepoMock,
      itemRepoMock,
    } = createService();
    const existing = Object.assign(new ProcurementItem(), {
      id: 'item-id',
      code: 'ITEM-01',
      name: 'Item 1',
      categoryId: CATEGORY_ID,
      primarySupplierId: SUPPLIER_ID,
    });
    itemRepoMock.findOne.mockResolvedValue(existing);
    categoryRepoMock.findOne.mockResolvedValueOnce(null);

    await expect(
      service.updateItem('item-id', { categoryId: CATEGORY_ID }),
    ).rejects.toBeInstanceOf(NotFoundException);

    categoryRepoMock.findOne.mockResolvedValueOnce(new ItemCategory());
    supplierRepoMock.findOne.mockResolvedValueOnce(null);
    await expect(
      service.updateItem('item-id', { primarySupplierId: SUPPLIER_ID }),
    ).rejects.toBeInstanceOf(NotFoundException);

    await service.updateItem('item-id', { primarySupplierId: null });
    expect(existing.primarySupplierId).toBeNull();
    expect(itemRepoMock.save).toHaveBeenCalledWith(existing);
  });
});

describe('procurement item DTO validation', () => {
  it('rejects null for required category and non-nullable update fields', async () => {
    const dto = plainToInstance(UpdateProcurementItemDto, {
      categoryId: null,
      unit: null,
      productionImpactScore: null,
    });

    const errors = await validate(dto);

    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['categoryId', 'unit', 'productionImpactScore']),
    );
  });

  it('allows clearing the nullable primary supplier reference', async () => {
    const dto = plainToInstance(UpdateProcurementItemDto, {
      primarySupplierId: null,
    });

    expect(await validate(dto)).toHaveLength(0);
  });
});

const validForecastDto: CreateSpendForecastDto = {
  itemId: ITEM_ID,
  period: '2026-Q4',
  unitPrice: 12.5,
  annualQuantity: 4,
  logisticsCost: 3,
  currency: 'VND',
};

describe('MasterDataService spend forecast CRUD', () => {
  it('creates a forecast with backend-calculated total spend', async () => {
    const { service, itemRepoMock, spendRepoMock, auditLogsService } = createService();
    itemRepoMock.findOne.mockResolvedValue(new ProcurementItem());
    spendRepoMock.findOne.mockResolvedValue(null);

    const result = await service.createSpendForecast(validForecastDto, 'user-id');

    expect(spendRepoMock.create).toHaveBeenCalledWith(
      expect.objectContaining({
        itemId: ITEM_ID,
        period: '2026-Q4',
        unitPrice: 12.5,
        annualQuantity: 4,
        logisticsCost: 3,
        totalSpend: 53,
        forecastQuantity: 4,
      }),
    );
    expect(result.totalSpend).toBe(53);
    expect(auditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CREATE_SPEND_FORECAST' }),
    );
  });

  it('rejects duplicate item-period pairs and missing items', async () => {
    const { service, itemRepoMock, spendRepoMock } = createService();
    itemRepoMock.findOne.mockResolvedValueOnce(null);
    await expect(service.createSpendForecast(validForecastDto)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    itemRepoMock.findOne.mockResolvedValueOnce(new ProcurementItem());
    spendRepoMock.findOne.mockResolvedValueOnce(new ItemSpendForecast());
    await expect(service.createSpendForecast(validForecastDto)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(spendRepoMock.save).not.toHaveBeenCalled();
  });

  it('updates forecast values and recalculates total spend', async () => {
    const { service, itemRepoMock, spendRepoMock, auditLogsService } = createService();
    const existing = Object.assign(new ItemSpendForecast(), {
      id: 'forecast-id',
      itemId: ITEM_ID,
      period: '2026-Q4',
      unitPrice: '10.50',
      annualQuantity: '4.00',
      logisticsCost: '2.00',
      totalSpend: '44.00',
      currency: 'VND',
    });
    itemRepoMock.findOne.mockResolvedValue(new ProcurementItem());
    spendRepoMock.findOne
      .mockResolvedValueOnce(existing)
      .mockResolvedValueOnce(existing);

    const result = await service.updateSpendForecast('forecast-id', {
      annualQuantity: 5,
    });

    expect(result.totalSpend).toBe(54.5);
    expect(spendRepoMock.save).toHaveBeenCalledWith(existing);
    expect(auditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'UPDATE_SPEND_FORECAST' }),
    );
  });

  it('rejects an update that collides with another forecast period', async () => {
    const { service, itemRepoMock, spendRepoMock } = createService();
    const existing = Object.assign(new ItemSpendForecast(), {
      id: 'forecast-id',
      itemId: ITEM_ID,
      period: '2026-Q3',
      unitPrice: 10,
      annualQuantity: 2,
      logisticsCost: 0,
    });
    itemRepoMock.findOne.mockResolvedValue(new ProcurementItem());
    spendRepoMock.findOne
      .mockResolvedValueOnce(existing)
      .mockResolvedValueOnce(Object.assign(new ItemSpendForecast(), { id: 'other-id' }));

    await expect(
      service.updateSpendForecast('forecast-id', { period: '2026-Q4' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(spendRepoMock.save).not.toHaveBeenCalled();
  });
});

describe('spend forecast DTO validation', () => {
  it('rejects negative values, blank numbers, excessive precision, and blank periods', async () => {
    const dto = plainToInstance(CreateSpendForecastDto, {
      itemId: ITEM_ID,
      period: ' ',
      unitPrice: -1,
      annualQuantity: '',
      logisticsCost: 1.234,
      currency: '',
    });

    const errors = await validate(dto);

    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining([
        'period',
        'unitPrice',
        'annualQuantity',
        'logisticsCost',
        'currency',
      ]),
    );
  });

  it('rejects null values in optional update fields but allows omitted fields', async () => {
    const emptyDto = plainToInstance(UpdateSpendForecastDto, {});
    expect(await validate(emptyDto)).toHaveLength(0);

    const nullDto = plainToInstance(UpdateSpendForecastDto, {
      unitPrice: null,
      period: null,
    });
    const errors = await validate(nullDto);
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['unitPrice', 'period']),
    );
  });
});

const validRiskDto: CreateSupplyRiskDto = {
  itemId: ITEM_ID,
  supplierCount: 2,
  dependencyRate: 75,
  marketVolatilityScore: 5,
  leadTimeRiskScore: 2,
  notes: 'Supplier base exposure',
};

describe('MasterDataService supply risk assessment CRUD', () => {
  it('creates an assessment with backend-calculated overall risk score', async () => {
    const { service, itemRepoMock, riskRepoMock, auditLogsService } = createService();
    itemRepoMock.findOne.mockResolvedValue(new ProcurementItem());

    const result = await service.createSupplyRisk(validRiskDto, 'user-id');

    expect(riskRepoMock.create).toHaveBeenCalledWith(
      expect.objectContaining({
        itemId: ITEM_ID,
        supplierCount: 2,
        dependencyRate: 75,
        marketVolatilityScore: 5,
        leadTimeRiskScore: 2,
        overallRiskScore: 3.7,
      }),
    );
    expect(result.overallRiskScore).toBe(3.7);
    expect(auditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CREATE_SUPPLY_RISK' }),
    );
  });

  it('rejects creation for an item that does not exist', async () => {
    const { service, itemRepoMock, riskRepoMock } = createService();
    itemRepoMock.findOne.mockResolvedValue(null);

    await expect(service.createSupplyRisk(validRiskDto)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(riskRepoMock.save).not.toHaveBeenCalled();
  });

  it('updates assessment inputs and recalculates overall risk score', async () => {
    const { service, itemRepoMock, riskRepoMock, auditLogsService } = createService();
    const existing = Object.assign(new SupplyRiskAssessment(), {
      id: 'risk-id',
      itemId: ITEM_ID,
      supplierCount: 1,
      dependencyRate: '25.00',
      marketVolatilityScore: 3,
      leadTimeRiskScore: 4,
      overallRiskScore: '2.90',
      notes: 'Existing note',
    });
    riskRepoMock.findOne.mockResolvedValue(existing);
    itemRepoMock.findOne.mockResolvedValue(new ProcurementItem());

    const result = await service.updateSupplyRisk('risk-id', {
      marketVolatilityScore: 5,
      notes: null,
    });

    expect(result.overallRiskScore).toBe(3.5);
    expect(result.notes).toBeNull();
    expect(riskRepoMock.save).toHaveBeenCalledWith(existing);
    expect(auditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'UPDATE_SUPPLY_RISK' }),
    );
  });

  it('rejects updates for a missing assessment or item', async () => {
    const { service, itemRepoMock, riskRepoMock } = createService();
    riskRepoMock.findOne.mockResolvedValue(null);
    await expect(
      service.updateSupplyRisk('risk-id', { supplierCount: 2 }),
    ).rejects.toBeInstanceOf(NotFoundException);

    const existing = Object.assign(new SupplyRiskAssessment(), {
      id: 'risk-id',
      itemId: ITEM_ID,
      dependencyRate: 50,
      marketVolatilityScore: 3,
      leadTimeRiskScore: 3,
    });
    riskRepoMock.findOne.mockResolvedValue(existing);
    itemRepoMock.findOne.mockResolvedValue(null);
    await expect(
      service.updateSupplyRisk('risk-id', { itemId: '4c9f8c56-b09e-4e1f-b66f-9f714ff35fa0' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(riskRepoMock.save).not.toHaveBeenCalled();
  });

  it('orders risk assessments by the current-assessment recency rule', () => {
    const { service, riskRepoMock } = createService();

    service.findAllSupplyRisks(ITEM_ID);

    expect(riskRepoMock.find).toHaveBeenCalledWith({
      where: { itemId: ITEM_ID },
      relations: ['item'],
      order: { updatedAt: 'DESC', createdAt: 'DESC', id: 'DESC' },
    });
  });
});

describe('supply risk DTO validation', () => {
  it('rejects missing, negative, and out-of-range assessment inputs', async () => {
    const dto = plainToInstance(CreateSupplyRiskDto, {
      itemId: ITEM_ID,
      supplierCount: '',
      dependencyRate: -1,
      marketVolatilityScore: 6,
      leadTimeRiskScore: 0,
    });

    const errors = await validate(dto);

    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining([
        'supplierCount',
        'dependencyRate',
        'marketVolatilityScore',
        'leadTimeRiskScore',
      ]),
    );
  });

  it('rejects an attempt to submit overallRiskScore from a patch request', async () => {
    const dto = plainToInstance(UpdateSupplyRiskDto, {
      overallRiskScore: 5,
    });

    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors.map((error) => error.property)).toContain('overallRiskScore');
  });

  it('allows clearing notes with null, omitting notes, and rejects other non-string values', async () => {
    const omittedDto = plainToInstance(UpdateSupplyRiskDto, {});
    const clearDto = plainToInstance(UpdateSupplyRiskDto, { notes: null });
    const invalidDto = plainToInstance(UpdateSupplyRiskDto, { notes: 42 });

    expect(await validate(omittedDto)).toHaveLength(0);
    expect(await validate(clearDto)).toHaveLength(0);
    expect((await validate(invalidDto)).map((error) => error.property)).toContain('notes');
  });
});
