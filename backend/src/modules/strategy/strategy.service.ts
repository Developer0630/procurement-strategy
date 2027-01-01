import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { SwotAnalysis } from './entities/swot-analysis.entity';
import { KraljicClassification, KraljicQuadrant } from './entities/kraljic-classification.entity';
import { OptionCriteriaScores, StrategyOption } from './entities/strategy-option.entity';
import { StrategyRecommendation } from './entities/strategy-recommendation.entity';
import { ProcurementItem } from '../master-data/entities/procurement-item.entity';
import { Supplier } from '../master-data/entities/supplier.entity';
import { ItemSpendForecast } from '../master-data/entities/item-spend-forecast.entity';
import { SupplyRiskAssessment } from '../master-data/entities/supply-risk-assessment.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  CreateStrategyOptionDto,
  GenerateRecommendationsDto,
  GenerateSwotDto,
} from './dto/strategy.dto';
import { TcoSimulateDto } from './dto/procurefit.dto';
import { ProcureFitCalculator } from './procurefit-calculator';

const DEFAULT_WEIGHTS: OptionCriteriaScores = {
  price: 25,
  quality: 20,
  capacity: 15,
  leadTime: 15,
  logisticsCost: 15,
  risk: 10,
};

const COMPANY_WIDE_SWOT_TITLE = 'Phân tích SWOT toàn doanh nghiệp';
const COMPANY_WIDE_SWOT_LOCK = 'procurefit:company-wide-swot';

@Injectable()
export class StrategyService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(SwotAnalysis)
    private readonly swotRepo: Repository<SwotAnalysis>,
    @InjectRepository(KraljicClassification)
    private readonly kraljicRepo: Repository<KraljicClassification>,
    @InjectRepository(StrategyOption)
    private readonly optionRepo: Repository<StrategyOption>,
    @InjectRepository(StrategyRecommendation)
    private readonly recRepo: Repository<StrategyRecommendation>,
    @InjectRepository(ProcurementItem)
    private readonly itemRepo: Repository<ProcurementItem>,
    @InjectRepository(Supplier)
    private readonly supplierRepo: Repository<Supplier>,
    @InjectRepository(ItemSpendForecast)
    private readonly spendRepo: Repository<ItemSpendForecast>,
    @InjectRepository(SupplyRiskAssessment)
    private readonly riskRepo: Repository<SupplyRiskAssessment>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async simulateTco(dto: TcoSimulateDto) {
    if (!dto.itemId || !dto.period) {
      throw new BadRequestException('itemId and period must be provided together.');
    }
    if (!/^\d{4}$/.test(dto.period)) {
      throw new BadRequestException(
        'TCO requires an annual Spend Forecast period (YYYY). Monthly and quarterly periods are not converted.',
      );
    }

    const forecasts = await this.spendRepo.find({
      where: { itemId: dto.itemId, period: dto.period },
    });
    if (forecasts.length === 0) {
      throw new NotFoundException('No Spend Forecast found for the selected item and period.');
    }
    if (forecasts.length > 1) {
      throw new BadRequestException('Multiple Spend Forecast records exist for the selected item and period.');
    }

    const [forecast] = forecasts;
    const currency = typeof forecast.currency === 'string' ? forecast.currency.trim().toUpperCase() : '';
    if (currency !== 'VND') {
      throw new BadRequestException(
        'TCO requires a VND Spend Forecast. The selected forecast currency is not supported.',
      );
    }

    const unitPrice = Number(forecast.unitPrice);
    const annualQty = Number(forecast.annualQuantity);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw new BadRequestException('The selected Spend Forecast must have a valid unitPrice greater than zero.');
    }
    if (!Number.isFinite(annualQty) || annualQty <= 0) {
      throw new BadRequestException('The selected Spend Forecast must have a valid annualQuantity greater than zero.');
    }

    const result = ProcureFitCalculator.computeTco({ ...dto, unitPrice, annualQty });
    return {
      ...result,
      itemId: dto.itemId,
      period: dto.period,
      unitPrice,
      annualQty,
      currency,
    };
  }

  // ==================== 1. SWOT ANALYSIS ====================
  findAllSwot(companyWideOnly = false) {
    if (companyWideOnly) {
      return this.swotRepo.find({
        where: { title: COMPANY_WIDE_SWOT_TITLE },
        order: { createdAt: 'DESC' },
        take: 1,
      });
    }

    return this.swotRepo.find({ order: { createdAt: 'DESC' } });
  }

  async generateSwot(dto: GenerateSwotDto, userId?: string) {
    const [suppliers, items, spends, risks] = await Promise.all([
      this.supplierRepo.find(),
      this.itemRepo.find(),
      this.spendRepo.find(),
      this.riskRepo.find(),
    ]);

    const avgQuality = suppliers.length
      ? Number((suppliers.reduce((s, x) => s + Number(x.qualityScore), 0) / suppliers.length).toFixed(2))
      : 0;
    const avgOtd = suppliers.length
      ? Number((suppliers.reduce((s, x) => s + Number(x.onTimeDeliveryRate), 0) / suppliers.length).toFixed(2))
      : 0;
    const avgLeadTime = suppliers.length
      ? Number((suppliers.reduce((s, x) => s + Number(x.avgLeadTimeDays), 0) / suppliers.length).toFixed(1))
      : 0;
    const domesticCount = suppliers.filter((s) => s.isDomestic).length;
    const intlCount = suppliers.length - domesticCount;
    const totalSpend = Number(spends.reduce((s, x) => s + Number(x.totalSpend), 0).toFixed(2));
    const highRiskCount = risks.filter((r) => Number(r.overallRiskScore) >= 3.5).length;

    const strengths: string[] = [];
    const weaknesses: string[] = [];
    const opportunities: string[] = [];
    const threats: string[] = [];

    if (avgQuality >= 85) {
      strengths.push(`Chất lượng nhà cung cấp trung bình tốt (${avgQuality}/100).`);
    } else if (suppliers.length) {
      weaknesses.push(`Điểm chất lượng nhà cung cấp chưa cao (${avgQuality}/100), cần siết tiêu chuẩn đầu vào.`);
    }

    if (avgOtd >= 90) {
      strengths.push(`Tỷ lệ giao hàng đúng hạn ổn định (${avgOtd}%).`);
    } else if (suppliers.length) {
      weaknesses.push(`Tỷ lệ giao hàng đúng hạn trung bình còn thấp (${avgOtd}%).`);
    }

    if (domesticCount >= 2) {
      strengths.push(`Có sẵn mạng lưới ${domesticCount} nhà cung cấp nội địa giúp rút ngắn thời gian phản ứng.`);
    }
    if (intlCount >= 1) {
      opportunities.push(`Có thể tận dụng ${intlCount} nhà cung cấp quốc tế để tối ưu giá hoặc công nghệ.`);
    }
    if (items.length > 0 && spends.length > 0) {
      opportunities.push(`Dữ liệu chi tiêu tập trung (${totalSpend.toLocaleString('vi-VN')} VND) hỗ trợ đàm phán chiết khấu theo sản lượng.`);
    }

    if (avgLeadTime > 14) {
      threats.push(`Thời gian giao hàng trung bình dài (${avgLeadTime} ngày), dễ bị ảnh hưởng khi gián đoạn vận tải.`);
    }
    if (highRiskCount > 0) {
      threats.push(`Có ${highRiskCount} đánh giá rủi ro nguồn cung ở mức cao (≥ 3.5/5).`);
    }

    const report = {
      title: dto.title,
      period: dto.period ?? '2026-Q4',
      strengths: [...strengths, ...(dto.extraStrengths ?? [])],
      weaknesses: [...weaknesses, ...(dto.extraWeaknesses ?? [])],
      opportunities: [...opportunities, ...(dto.extraOpportunities ?? [])],
      threats: [...threats, ...(dto.extraThreats ?? [])],
      metricsSnapshot: {
        supplierCount: suppliers.length,
        itemCount: items.length,
        domesticCount,
        intlCount,
        avgQuality,
        avgOtd,
        avgLeadTime,
        totalSpend,
        highRiskCount,
      },
      notes: dto.notes ?? null,
      createdBy: userId ?? null,
    };
    const saved = await this.saveGeneratedSwot(
      report,
      dto.title === COMPANY_WIDE_SWOT_TITLE,
    );

    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'GENERATE_SWOT',
      entityType: 'SWOT_ANALYSIS',
      entityId: saved.id,
      details: { period: saved.period, title: saved.title },
    });

    return saved;
  }

  private async saveGeneratedSwot(
    report: Omit<SwotAnalysis, 'id' | 'createdAt' | 'updatedAt'>,
    companyWide: boolean,
  ): Promise<SwotAnalysis> {
    const queryRunner = this.dataSource.createQueryRunner();
    let connected = false;
    let mysqlLockAcquired = false;

    try {
      await queryRunner.connect();
      connected = true;
      await queryRunner.startTransaction();

      if (companyWide && this.dataSource.options.type === 'mysql') {
        const result: unknown = await queryRunner.query(
          'SELECT GET_LOCK(?, 10) AS acquired',
          [COMPANY_WIDE_SWOT_LOCK],
        );
        const lockRow = Array.isArray(result) ? result[0] : undefined;
        if (
          typeof lockRow !== 'object' ||
          lockRow === null ||
          !('acquired' in lockRow) ||
          Number(lockRow.acquired) !== 1
        ) {
          throw new Error('Could not acquire the company-wide SWOT generation lock.');
        }
        mysqlLockAcquired = true;
      } else if (companyWide && this.dataSource.options.type === 'postgres') {
        await queryRunner.query(
          'SELECT pg_advisory_xact_lock(hashtext($1))',
          [COMPANY_WIDE_SWOT_LOCK],
        );
      } else if (companyWide) {
        throw new Error(
          `Company-wide SWOT locking is unsupported for database type "${this.dataSource.options.type}".`,
        );
      }

      const repository = queryRunner.manager.getRepository(SwotAnalysis);
      const existing = companyWide
        ? await repository.findOne({
            where: { title: COMPANY_WIDE_SWOT_TITLE },
            order: { createdAt: 'DESC' },
          })
        : null;
      const entity = existing
        ? Object.assign(existing, report, { createdBy: existing.createdBy })
        : repository.create(report);
      const saved = await repository.save(entity);

      await queryRunner.commitTransaction();
      return saved;
    } catch (error) {
      if (connected && queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      throw error;
    } finally {
      try {
        if (connected && mysqlLockAcquired) {
          await queryRunner.query('SELECT RELEASE_LOCK(?)', [
            COMPANY_WIDE_SWOT_LOCK,
          ]);
        }
      } finally {
        if (connected) {
          await queryRunner.release();
        }
      }
    }
  }

  // ==================== 2. KRALJIC MATRIX ====================
  findAllKraljic(period?: string) {
    return this.kraljicRepo.find({
      where: period ? { period } : undefined,
      relations: ['item', 'item.category', 'item.primarySupplier'],
      order: { quadrant: 'ASC', impactScore: 'DESC' },
    });
  }

  async classifyKraljic(period = '2026-Q4', userId?: string) {
    const [items, spends, risks] = await Promise.all([
      this.itemRepo.find({ relations: ['primarySupplier'] }),
      this.spendRepo.find(),
      this.riskRepo.find(),
    ]);

    const spendByItem = new Map<string, number>();
    for (const s of spends) {
      spendByItem.set(s.itemId, (spendByItem.get(s.itemId) ?? 0) + Number(s.totalSpend));
    }
    const maxSpend = Math.max(...Array.from(spendByItem.values()), 1);

    const latestRiskByItem = new Map<string, SupplyRiskAssessment>();
    const risksByRecency = [...risks].sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime() ||
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
        b.id.localeCompare(a.id),
    );
    for (const risk of risksByRecency) {
      if (!latestRiskByItem.has(risk.itemId)) {
        latestRiskByItem.set(risk.itemId, risk);
      }
    }

    // Xóa phân loại cũ cùng kỳ để tránh trùng lặp
    await this.kraljicRepo.delete({ period });

    const records: KraljicClassification[] = items.map((item) => {
      const totalSpend = spendByItem.get(item.id) ?? 0;
      const spendScore = totalSpend > 0 ? 1 + (totalSpend / maxSpend) * 4 : Number(item.productionImpactScore);
      const impactScore = Number(
        (spendScore * 0.5 + Number(item.productionImpactScore) * 0.5).toFixed(2),
      );

      const riskEntry = latestRiskByItem.get(item.id);
      const riskScore = riskEntry
        ? Number(riskEntry.overallRiskScore)
        : item.primarySupplier && !item.primarySupplier.isDomestic
          ? 3.5
          : 2.5;

      const highImpact = impactScore >= 3.0;
      const highRisk = riskScore >= 3.0;

      let quadrant: KraljicQuadrant = 'NON_CRITICAL';
      if (highImpact && highRisk) quadrant = 'STRATEGIC';
      else if (highImpact && !highRisk) quadrant = 'LEVERAGE';
      else if (!highImpact && highRisk) quadrant = 'BOTTLENECK';

      return this.kraljicRepo.create({
        itemId: item.id,
        period,
        totalSpend,
        impactScore,
        riskScore,
        quadrant,
        rationale: `Tác động lợi nhuận/giá trị: ${impactScore}/5 | Rủi ro cung ứng: ${riskScore}/5 | Chi tiêu ghi nhận: ${totalSpend.toLocaleString('vi-VN')} VND.`,
        classifiedAt: new Date(),
      });
    });

    const saved = records.length ? await this.kraljicRepo.save(records) : [];
    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'CLASSIFY_KRALJIC',
      entityType: 'KRALJIC_CLASSIFICATION',
      details: { period, classifiedCount: saved.length },
    });

    return saved;
  }

  // ==================== 3. STRATEGY OPTIONS ====================
  findAllOptions(itemId?: string) {
    return this.optionRepo.find({
      where: itemId ? { itemId } : undefined,
      relations: ['item'],
      order: { weightedScore: 'DESC', createdAt: 'DESC' },
    });
  }

  async createOption(dto: CreateStrategyOptionDto, userId?: string) {
    const weights = dto.weights ?? DEFAULT_WEIGHTS;
    const totalWeight =
      weights.price +
      weights.quality +
      weights.capacity +
      weights.leadTime +
      weights.logisticsCost +
      weights.risk || 1;

    const s = dto.criteriaScores;
    const weightedScore = Number(
      (
        (s.price * weights.price +
          s.quality * weights.quality +
          s.capacity * weights.capacity +
          s.leadTime * weights.leadTime +
          s.logisticsCost * weights.logisticsCost +
          s.risk * weights.risk) /
        totalWeight
      ).toFixed(2),
    );

    const saved = await this.optionRepo.save(
      this.optionRepo.create({
        ...dto,
        weights,
        weightedScore,
        isRecommended: weightedScore >= 7.5,
      }),
    );

    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'CREATE_STRATEGY_OPTION',
      entityType: 'STRATEGY_OPTION',
      entityId: saved.id,
      details: { name: saved.name, weightedScore },
    });

    return saved;
  }

  // ==================== 4. RECOMMENDATIONS ====================
  findAllRecommendations(itemId?: string, period?: string) {
    const where = {
      ...(itemId !== undefined ? { itemId } : {}),
      ...(period !== undefined ? { period } : {}),
    };
    return this.recRepo.find({
      where: Object.keys(where).length > 0 ? where : undefined,
      relations: ['item', 'swotAnalysis', 'selectedOption'],
      order: { createdAt: 'DESC' },
    });
  }

  async generateRecommendations(dto: GenerateRecommendationsDto, userId?: string) {
    const period = dto.period ?? '2026-Q4';
    const [classifications, options] = await Promise.all([
      this.kraljicRepo.find({
        where: dto.itemId ? { period, itemId: dto.itemId } : { period },
        relations: ['item'],
      }),
      this.optionRepo.find({
        where: dto.itemId ? { itemId: dto.itemId } : undefined,
        order: { weightedScore: 'DESC' },
      }),
    ]);

    if (dto.itemId && classifications.length === 0) {
      throw new NotFoundException(
        'No Kraljic classification found for the selected item and period.',
      );
    }

    const templates: Record<
      KraljicQuadrant,
      { type: string; title: string; benefits: string; risks: string; plan: string }
    > = {
      STRATEGIC: {
        type: 'LONG_TERM_PARTNERSHIP',
        title: 'Hợp tác dài hạn & Liên minh chiến lược',
        benefits: 'Ổn định nguồn cung cốt lõi, giảm rủi ro gián đoạn sản xuất, ưu tiên năng lực từ NCC.',
        risks: 'Rủi ro phụ thuộc vào đối tác chính, chi phí chuyển đổi nhà cung cấp cao.',
        plan: 'Ký hợp đồng khung dài hạn kèm SLA, đồng phát triển NCC dự phòng cấp 2.',
      },
      LEVERAGE: {
        type: 'PRICE_NEGOTIATION',
        title: 'Đàm phán giá & Tối ưu chi phí theo sản lượng',
        benefits: 'Tận dụng sức mua lớn để hạ đơn giá và giảm chi phí logistics đáng kể.',
        risks: 'Ép giá quá mức có thể ảnh hưởng chất lượng hoặc mức độ ưu tiên giao hàng.',
        plan: 'Tổ chức đấu thầu cạnh tranh định kỳ và gom sản lượng theo quý.',
      },
      BOTTLENECK: {
        type: 'DIVERSIFY_SUPPLIERS',
        title: 'Đa dạng hóa & Duy trì nguồn cung dự phòng',
        benefits: 'Giảm phụ thuộc đơn nguồn, hạn chế rủi ro đứt gãy chuỗi cung ứng.',
        risks: 'Tăng chi phí tồn kho an toàn và chi phí quản lý thêm nhà cung cấp.',
        plan: 'Tìm kiếm thêm tối thiểu 1–2 NCC thay thế và thiết lập tồn kho an toàn.',
      },
      NON_CRITICAL: {
        type: 'COST_OPTIMIZATION',
        title: 'Tự động hóa & Đơn giản hóa quy trình mua hàng',
        benefits: 'Tiết kiệm thời gian vận hành và giảm chi phí hành chính mua sắm.',
        risks: 'Ít rủi ro trọng yếu nhưng cần theo dõi định kỳ tránh đội chi phí nhỏ lẻ.',
        plan: 'Áp dụng hợp đồng trọn gói, mua qua catalogue hoặc đặt hàng định kỳ tự động.',
      },
    };

    const records: StrategyRecommendation[] = classifications.map((cls) => {
      const tpl = templates[cls.quadrant];
      const matchedOption =
        options.find((o) => o.itemId === cls.itemId) ?? options[0] ?? null;

      return this.recRepo.create({
        itemId: cls.itemId,
        period,
        swotAnalysisId: dto.swotAnalysisId ?? null,
        selectedOptionId: matchedOption?.id ?? null,
        quadrant: cls.quadrant,
        strategyTitle: `${tpl.title} — ${cls.item?.name ?? cls.itemId}`,
        strategyType: tpl.type,
        rationale: `Mặt hàng thuộc nhóm ${cls.quadrant} (tác động ${cls.impactScore}/5, rủi ro ${cls.riskScore}/5). ${cls.rationale ?? ''}`,
        expectedBenefits: tpl.benefits,
        keyRisks: tpl.risks,
        actionPlan: tpl.plan,
        status: 'PROPOSED',
      });
    });

    const saved = records.length ? await this.recRepo.save(records) : [];
    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'GENERATE_RECOMMENDATIONS',
      entityType: 'STRATEGY_RECOMMENDATION',
      details: { period, itemId: dto.itemId ?? null, generatedCount: saved.length },
    });

    return saved;
  }
}