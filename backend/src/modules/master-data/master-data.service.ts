import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ItemCategory } from './entities/item-category.entity';
import { Supplier } from './entities/supplier.entity';
import { ProcurementItem } from './entities/procurement-item.entity';
import { ItemSpendForecast } from './entities/item-spend-forecast.entity';
import { SupplyRiskAssessment } from './entities/supply-risk-assessment.entity';
import {
  CreateItemCategoryDto,
  CreateProcurementItemDto,
  CreateSpendForecastDto,
  CreateSupplierDto,
  CreateSupplyRiskDto,
  UpdateItemCategoryDto,
  UpdateProcurementItemDto,
  UpdateSpendForecastDto,
  UpdateSupplyRiskDto,
  UpdateSupplierDto,
} from './dto/master-data.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const MAX_STORED_SPEND = 1e16;

function calculateTotalSpend(
  unitPrice: number,
  annualQuantity: number,
  logisticsCost: number,
): number {
  const totalSpend = unitPrice * annualQuantity + logisticsCost;
  if (
    [unitPrice, annualQuantity, logisticsCost, totalSpend].some(
      (value) => !Number.isFinite(value) || value < 0 || value >= MAX_STORED_SPEND,
    )
  ) {
    throw new BadRequestException('Tổng chi tiêu vượt quá giới hạn lưu trữ.');
  }
  return Number(totalSpend.toFixed(2));
}

function calculateOverallRiskScore(
  dependencyRate: number,
  marketVolatilityScore: number,
  leadTimeRiskScore: number,
): number {
  const dependencyScore = 1 + (dependencyRate / 100) * 4;
  return Number(
    (
      dependencyScore * 0.4 +
      marketVolatilityScore * 0.3 +
      leadTimeRiskScore * 0.3
    ).toFixed(2),
  );
}

@Injectable()
export class MasterDataService {
  constructor(
    @InjectRepository(ItemCategory)
    private readonly categoryRepo: Repository<ItemCategory>,
    @InjectRepository(Supplier)
    private readonly supplierRepo: Repository<Supplier>,
    @InjectRepository(ProcurementItem)
    private readonly itemRepo: Repository<ProcurementItem>,
    @InjectRepository(ItemSpendForecast)
    private readonly spendRepo: Repository<ItemSpendForecast>,
    @InjectRepository(SupplyRiskAssessment)
    private readonly riskRepo: Repository<SupplyRiskAssessment>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  // ==================== ITEM CATEGORIES ====================
  findAllCategories() {
    return this.categoryRepo.find({ order: { code: 'ASC' } });
  }

  async createCategory(dto: CreateItemCategoryDto, userId?: string) {
    const code = dto.code.trim().toUpperCase();
    const exists = await this.categoryRepo.findOne({ where: { code } });
    if (exists) throw new ConflictException(`Mã nhóm hàng "${code}" đã tồn tại`);

    const saved = await this.categoryRepo.save(
      this.categoryRepo.create({ ...dto, code }),
    );
    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'CREATE_CATEGORY',
      entityType: 'ITEM_CATEGORY',
      entityId: saved.id,
      details: { code: saved.code, name: saved.name },
    });
    return saved;
  }

  async updateCategory(id: string, dto: UpdateItemCategoryDto, userId?: string) {
    const category = await this.categoryRepo.findOne({ where: { id } });
    if (!category) throw new NotFoundException('Không tìm thấy nhóm hàng');

    Object.assign(category, dto);
    const saved = await this.categoryRepo.save(category);
    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'UPDATE_CATEGORY',
      entityType: 'ITEM_CATEGORY',
      entityId: saved.id,
      details: dto as unknown as Record<string, unknown>,
    });
    return saved;
  }

  // ==================== SUPPLIERS ====================
  findAllSuppliers() {
    return this.supplierRepo.find({ order: { code: 'ASC' } });
  }

  async createSupplier(dto: CreateSupplierDto, userId?: string) {
    const code = dto.code.trim().toUpperCase();
    const exists = await this.supplierRepo.findOne({ where: { code } });
    if (exists) throw new ConflictException(`Mã nhà cung cấp "${code}" đã tồn tại`);

    const saved = await this.supplierRepo.save(
      this.supplierRepo.create({ ...dto, code }),
    );
    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'CREATE_SUPPLIER',
      entityType: 'SUPPLIER',
      entityId: saved.id,
      details: { code: saved.code, name: saved.name },
    });
    return saved;
  }

  async updateSupplier(id: string, dto: UpdateSupplierDto, userId?: string) {
    const supplier = await this.supplierRepo.findOne({ where: { id } });
    if (!supplier) throw new NotFoundException('Không tìm thấy nhà cung cấp');

    Object.assign(supplier, dto);
    const saved = await this.supplierRepo.save(supplier);
    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'UPDATE_SUPPLIER',
      entityType: 'SUPPLIER',
      entityId: saved.id,
      details: dto as unknown as Record<string, unknown>,
    });
    return saved;
  }

  // ==================== PROCUREMENT ITEMS ====================
  findAllItems() {
    return this.itemRepo.find({
      relations: ['category', 'primarySupplier'],
      order: { code: 'ASC' },
    });
  }

  async createItem(dto: CreateProcurementItemDto, userId?: string) {
    const code = dto.code.trim().toUpperCase();
    const exists = await this.itemRepo.findOne({ where: { code } });
    if (exists) throw new ConflictException(`Mã hàng hóa "${code}" đã tồn tại`);

    const category = await this.categoryRepo.findOne({
      where: { id: dto.categoryId },
    });
    if (!category) throw new NotFoundException('Không tìm thấy nhóm hàng');

    if (dto.primarySupplierId) {
      const supplier = await this.supplierRepo.findOne({
        where: { id: dto.primarySupplierId },
      });
      if (!supplier) throw new NotFoundException('Không tìm thấy nhà cung cấp');
    }

    const saved = await this.itemRepo.save(this.itemRepo.create({ ...dto, code }));
    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'CREATE_ITEM',
      entityType: 'PROCUREMENT_ITEM',
      entityId: saved.id,
      details: { code: saved.code, name: saved.name },
    });
    return saved;
  }

  async updateItem(id: string, dto: UpdateProcurementItemDto, userId?: string) {
    const item = await this.itemRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Không tìm thấy hàng hóa');

    if (dto.categoryId !== undefined) {
      const category = await this.categoryRepo.findOne({
        where: { id: dto.categoryId },
      });
      if (!category) throw new NotFoundException('Không tìm thấy nhóm hàng');
    }

    if (dto.primarySupplierId) {
      const supplier = await this.supplierRepo.findOne({
        where: { id: dto.primarySupplierId },
      });
      if (!supplier) throw new NotFoundException('Không tìm thấy nhà cung cấp');
    }

    Object.assign(item, dto);
    const saved = await this.itemRepo.save(item);
    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'UPDATE_ITEM',
      entityType: 'PROCUREMENT_ITEM',
      entityId: saved.id,
      details: dto as unknown as Record<string, unknown>,
    });
    return saved;
  }

  // ==================== SPEND & FORECASTS ====================
  findAllSpendForecasts(itemId?: string) {
    return this.spendRepo.find({
      where: itemId ? { itemId } : undefined,
      relations: ['item', 'supplier'],
      order: { createdAt: 'DESC' },
    });
  }

  async createSpendForecast(dto: CreateSpendForecastDto, userId?: string) {
    const item = await this.itemRepo.findOne({ where: { id: dto.itemId } });
    if (!item) throw new NotFoundException('Không tìm thấy hàng hóa');

    const period = dto.period.trim();
    if (!period) throw new BadRequestException('Kỳ dự báo không được để trống.');
    const duplicate = await this.spendRepo.findOne({
      where: { itemId: dto.itemId, period },
    });
    if (duplicate) {
      throw new ConflictException('Đã có dự báo chi tiêu cho hàng hóa và kỳ này.');
    }

    if (dto.supplierId) {
      const supplier = await this.supplierRepo.findOne({
        where: { id: dto.supplierId },
      });
      if (!supplier) throw new NotFoundException('Không tìm thấy nhà cung cấp');
    }

    const logisticsCost = dto.logisticsCost ?? 0;
    const totalSpend = calculateTotalSpend(
      dto.unitPrice,
      dto.annualQuantity,
      logisticsCost,
    );

    const saved = await this.spendRepo.save(
      this.spendRepo.create({
        ...dto,
        period,
        logisticsCost,
        totalSpend,
        forecastQuantity: dto.forecastQuantity ?? dto.annualQuantity,
      }),
    );
    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'CREATE_SPEND_FORECAST',
      entityType: 'ITEM_SPEND_FORECAST',
      entityId: saved.id,
      details: { itemId: dto.itemId, period: dto.period, totalSpend },
    });
    return saved;
  }

  async updateSpendForecast(
    id: string,
    dto: UpdateSpendForecastDto,
    userId?: string,
  ) {
    const forecast = await this.spendRepo.findOne({ where: { id } });
    if (!forecast) throw new NotFoundException('Không tìm thấy dự báo chi tiêu');

    const itemId = dto.itemId ?? forecast.itemId;
    const item = await this.itemRepo.findOne({ where: { id: itemId } });
    if (!item) throw new NotFoundException('Không tìm thấy hàng hóa');

    const period = dto.period === undefined ? forecast.period : dto.period.trim();
    if (!period) throw new BadRequestException('Kỳ dự báo không được để trống.');

    const duplicate = await this.spendRepo.findOne({
      where: { itemId, period },
    });
    if (duplicate && duplicate.id !== forecast.id) {
      throw new ConflictException('Đã có dự báo chi tiêu cho hàng hóa và kỳ này.');
    }

    if (dto.supplierId) {
      const supplier = await this.supplierRepo.findOne({
        where: { id: dto.supplierId },
      });
      if (!supplier) throw new NotFoundException('Không tìm thấy nhà cung cấp');
    }

    const unitPrice =
      dto.unitPrice === undefined ? Number(forecast.unitPrice) : dto.unitPrice;
    const annualQuantity =
      dto.annualQuantity === undefined
        ? Number(forecast.annualQuantity)
        : dto.annualQuantity;
    const logisticsCost =
      dto.logisticsCost === undefined
        ? Number(forecast.logisticsCost)
        : dto.logisticsCost;

    Object.assign(forecast, dto, {
      itemId,
      period,
      logisticsCost,
      totalSpend: calculateTotalSpend(unitPrice, annualQuantity, logisticsCost),
    });
    const saved = await this.spendRepo.save(forecast);
    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'UPDATE_SPEND_FORECAST',
      entityType: 'ITEM_SPEND_FORECAST',
      entityId: saved.id,
      details: { itemId, period, totalSpend: saved.totalSpend },
    });
    return saved;
  }

  // ==================== SUPPLY RISK ASSESSMENTS ====================
  findAllSupplyRisks(itemId?: string) {
    return this.riskRepo.find({
      where: itemId ? { itemId } : undefined,
      relations: ['item'],
      order: { updatedAt: 'DESC', createdAt: 'DESC', id: 'DESC' },
    });
  }

  async createSupplyRisk(dto: CreateSupplyRiskDto, userId?: string) {
    const item = await this.itemRepo.findOne({ where: { id: dto.itemId } });
    if (!item) throw new NotFoundException('Không tìm thấy hàng hóa');

    const overallRiskScore = calculateOverallRiskScore(
      dto.dependencyRate,
      dto.marketVolatilityScore,
      dto.leadTimeRiskScore,
    );

    const saved = await this.riskRepo.save(
      this.riskRepo.create({
        ...dto,
        overallRiskScore,
        assessedAt: new Date(),
      }),
    );
    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'CREATE_SUPPLY_RISK',
      entityType: 'SUPPLY_RISK_ASSESSMENT',
      entityId: saved.id,
      details: { itemId: dto.itemId, overallRiskScore },
    });
    return saved;
  }

  async updateSupplyRisk(
    id: string,
    dto: UpdateSupplyRiskDto,
    userId?: string,
  ) {
    const assessment = await this.riskRepo.findOne({ where: { id } });
    if (!assessment) {
      throw new NotFoundException('Không tìm thấy đánh giá rủi ro cung ứng');
    }

    const itemId = dto.itemId ?? assessment.itemId;
    const item = await this.itemRepo.findOne({ where: { id: itemId } });
    if (!item) throw new NotFoundException('Không tìm thấy hàng hóa');

    const dependencyRate =
      dto.dependencyRate === undefined
        ? Number(assessment.dependencyRate)
        : dto.dependencyRate;
    const marketVolatilityScore =
      dto.marketVolatilityScore === undefined
        ? assessment.marketVolatilityScore
        : dto.marketVolatilityScore;
    const leadTimeRiskScore =
      dto.leadTimeRiskScore === undefined
        ? assessment.leadTimeRiskScore
        : dto.leadTimeRiskScore;

    Object.assign(assessment, dto, {
      itemId,
      overallRiskScore: calculateOverallRiskScore(
        dependencyRate,
        marketVolatilityScore,
        leadTimeRiskScore,
      ),
      assessedAt: new Date(),
    });
    const saved = await this.riskRepo.save(assessment);
    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'UPDATE_SUPPLY_RISK',
      entityType: 'SUPPLY_RISK_ASSESSMENT',
      entityId: saved.id,
      details: { itemId, overallRiskScore: saved.overallRiskScore },
    });
    return saved;
  }
}