import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { DataSource, EntityManager, QueryFailedError, Repository } from 'typeorm';
import { SwotAnalysis } from './entities/swot-analysis.entity';
import { SwotFactor } from './entities/swot-factor.entity';
import { Source } from './entities/source.entity';
import { SwotEvidence } from './entities/swot-evidence.entity';
import {
  SourceType,
  SwotFactorOrigin,
  SwotQuadrant,
  SwotScope,
} from './entities/swot.enums';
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
  CreateSourceDto,
  CreateSwotEvidenceDto,
  GenerateRecommendationsDto,
  GenerateSwotDto,
  QuerySourcesDto,
  QuerySwotReportsDto,
} from './dto/strategy.dto';
import { TcoSimulateDto } from './dto/procurefit.dto';
import { ProcureFitCalculator } from './procurefit-calculator';
import { canonicalizeResearchUrl, researchUrlFingerprint } from '../research/canonical-url';

const DEFAULT_WEIGHTS: OptionCriteriaScores = {
  price: 25,
  quality: 20,
  capacity: 15,
  leadTime: 15,
  logisticsCost: 15,
  risk: 10,
};

const COMPANY_WIDE_SWOT_TITLE = 'Phân tích SWOT toàn doanh nghiệp';
type SwotFactorDraft = Pick<
  SwotFactor,
  'quadrant' | 'content' | 'sortOrder' | 'origin' | 'provenance' | 'createdBy'
>;

export interface ResearchSwotDraft {
  title: string;
  period: string;
  scope: SwotScope;
  itemId: string | null;
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
  metricsSnapshot: Record<string, unknown>;
  factors: Array<Pick<SwotFactorDraft, 'quadrant' | 'content' | 'sortOrder' | 'origin' | 'provenance'>>;
}

export interface AcceptedResearchSwotFactor {
  quadrant: SwotQuadrant;
  content: string;
  provenance: Record<string, unknown>;
  evidence: Array<{ sourceId: string; excerpt: string }>;
}

const SWOT_REPORT_RELATIONS = [
  'item',
  'item.category',
  'factors',
  'factors.evidence',
  'factors.evidence.source',
  'factors.evidence.source.supplier',
];

function assessmentDate(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function isUniqueConstraintViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = error.driverError;
  if (typeof driverError !== 'object' || driverError === null) return false;
  const code = 'code' in driverError ? driverError.code : undefined;
  const errno = 'errno' in driverError ? driverError.errno : undefined;
  return code === '23505' || code === 'ER_DUP_ENTRY' || errno === 1062;
}

@Injectable()
export class StrategyService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(SwotAnalysis)
    private readonly swotRepo: Repository<SwotAnalysis>,
    @InjectRepository(SwotFactor)
    private readonly swotFactorRepo: Repository<SwotFactor>,
    @InjectRepository(Source)
    private readonly sourceRepo: Repository<Source>,
    @InjectRepository(SwotEvidence)
    private readonly evidenceRepo: Repository<SwotEvidence>,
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

  findSwotReports(query: QuerySwotReportsDto) {
    if (query.scope === SwotScope.PRODUCT && !query.itemId) {
      throw new BadRequestException('itemId is required for PRODUCT SWOT reports.');
    }
    if (query.scope === SwotScope.COMPANY_WIDE && query.itemId) {
      throw new BadRequestException('itemId must not be supplied for COMPANY_WIDE SWOT reports.');
    }

    return this.swotRepo.find({
      where: {
        scope: query.scope,
        period: query.period,
        ...(query.scope === SwotScope.PRODUCT ? { itemId: query.itemId } : {}),
      },
      relations: SWOT_REPORT_RELATIONS,
      order: { createdAt: 'DESC', factors: { sortOrder: 'ASC' } },
      withDeleted: true,
    });
  }

  async findSources(query: QuerySourcesDto) {
    const sources = await this.sourceRepo.find({
      where: query.sourceType ? { sourceType: query.sourceType } : undefined,
      relations: ['supplier'],
      order: { createdAt: 'DESC' },
    });
    const term = query.search?.trim().toLocaleLowerCase();
    return term
      ? sources.filter((source) =>
          [source.title, source.publisher, source.referenceCode, source.url]
            .some((value) => value?.toLocaleLowerCase().includes(term)),
        )
      : sources;
  }

  async createSource(dto: CreateSourceDto, userId?: string) {
    if (dto.sourceType === SourceType.WEBSITE && !dto.url) {
      throw new BadRequestException('url is required for WEBSITE sources.');
    }
    let url: string | null = null;
    let canonicalUrlHash: string | null = null;
    if (dto.url?.trim()) {
      try {
        url = canonicalizeResearchUrl(dto.url.trim());
        canonicalUrlHash = researchUrlFingerprint(url);
      } catch (error) {
        throw new BadRequestException(
          error instanceof Error ? error.message : 'URL không hợp lệ.',
        );
      }
      const existing = await this.sourceRepo.findOne({
        where: { canonicalUrlHash },
        withDeleted: true,
      });
      if (existing?.archivedAt) {
        throw new ConflictException({
          error: 'SOURCE_ARCHIVED',
          message: `URL đã thuộc Source archived (${existing.id}); hệ thống không tự khôi phục hoặc tạo bản sao.`,
        });
      }
      if (existing) return existing;
    }
    if (dto.supplierId) {
      const supplier = await this.supplierRepo.findOne({
        where: { id: dto.supplierId },
      });
      if (!supplier) throw new NotFoundException('Không tìm thấy nhà cung cấp');
    }

    let source: Source;
    try {
      source = await this.sourceRepo.save(
        this.sourceRepo.create({
          ...dto,
          url,
          canonicalUrlHash,
          publisher: dto.publisher?.trim() || null,
          referenceCode: dto.referenceCode?.trim() || null,
          createdBy: userId ?? null,
        }),
      );
    } catch (error) {
      if (!isUniqueConstraintViolation(error) || !canonicalUrlHash) throw error;
      const concurrentSource = await this.sourceRepo.findOne({
        where: { canonicalUrlHash },
        withDeleted: true,
      });
      if (!concurrentSource) throw error;
      if (concurrentSource.archivedAt) {
        throw new ConflictException({
          error: 'SOURCE_ARCHIVED',
          message: `URL đã thuộc Source archived (${concurrentSource.id}); hệ thống không tự khôi phục hoặc tạo bản sao.`,
        });
      }
      return concurrentSource;
    }
    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'CREATE_SOURCE',
      entityType: 'SOURCE',
      entityId: source.id,
      details: { sourceType: source.sourceType, title: source.title },
    });
    return source;
  }

  async archiveSource(sourceId: string, userId?: string) {
    const source = await this.sourceRepo.findOne({ where: { id: sourceId }, withDeleted: true });
    if (!source) throw new NotFoundException('Không tìm thấy nguồn');
    if (source.archivedAt) return source;

    source.archivedAt = new Date();
    const saved = await this.sourceRepo.save(source);
    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'ARCHIVE_SOURCE',
      entityType: 'SOURCE',
      entityId: source.id,
      details: { sourceType: source.sourceType },
    });
    return saved;
  }

  async findFactorEvidence(factorId: string) {
    const factor = await this.swotFactorRepo.findOne({ where: { id: factorId } });
    if (!factor) throw new NotFoundException('Không tìm thấy nhận định SWOT');
    return this.evidenceRepo.find({
      where: { factorId },
      relations: ['source', 'source.supplier'],
      order: { createdAt: 'ASC' },
      withDeleted: true,
    });
  }

  async findSourceEvidence(sourceId: string) {
    const source = await this.sourceRepo.findOne({ where: { id: sourceId }, withDeleted: true });
    if (!source) throw new NotFoundException('Không tìm thấy nguồn');
    return this.evidenceRepo.find({
      where: { sourceId },
      relations: ['factor', 'factor.swotAnalysis'],
      order: { createdAt: 'ASC' },
      withDeleted: true,
    });
  }

  async addSwotEvidence(
    factorId: string,
    dto: CreateSwotEvidenceDto,
    userId?: string,
  ) {
    if (!userId) throw new ForbiddenException('Không xác định được người tạo liên kết evidence.');
    const [factor, source] = await Promise.all([
      this.swotFactorRepo.findOne({ where: { id: factorId } }),
      this.sourceRepo.findOne({ where: { id: dto.sourceId }, withDeleted: true }),
    ]);
    if (!factor) throw new NotFoundException('Không tìm thấy nhận định SWOT');
    if (!source) throw new NotFoundException('Không tìm thấy nguồn');
    if (source.archivedAt) {
      throw new BadRequestException('Không thể liên kết nguồn đã archive với nhận định mới.');
    }

    const excerpt = dto.excerpt.trim();
    const locator = dto.locator?.trim() || null;
    const evidenceFingerprint = createHash('sha256')
      .update(`${locator ?? ''}\0${excerpt}`)
      .digest('hex');
    const existing = await this.evidenceRepo.findOne({
      where: { factorId, sourceId: source.id, evidenceFingerprint },
      relations: ['source'],
    });
    if (existing) return existing;

    let evidence: SwotEvidence;
    try {
      evidence = await this.evidenceRepo.save(
        this.evidenceRepo.create({
          factorId,
          sourceId: source.id,
          excerpt,
          locator,
          evidenceFingerprint,
          createdBy: userId,
        }),
      );
    } catch (error) {
      if (!isUniqueConstraintViolation(error)) throw error;
      const duplicate = await this.evidenceRepo.findOne({
        where: { factorId, sourceId: source.id, evidenceFingerprint },
        relations: ['source'],
      });
      if (duplicate) return duplicate;
      throw error;
    }
    await this.auditLogsService.log({
      userId,
      action: 'LINK_SWOT_EVIDENCE',
      entityType: 'SWOT_EVIDENCE',
      entityId: evidence.id,
      details: { factorId, sourceId: source.id },
    });
    return evidence;
  }

  async generateSwot(dto: GenerateSwotDto, userId?: string) {
    const legacyRequest = dto.scope === undefined && dto.itemId === undefined;
    const scope = dto.scope ?? SwotScope.COMPANY_WIDE;
    if (scope === SwotScope.PRODUCT && !dto.itemId) {
      throw new BadRequestException('itemId is required for PRODUCT SWOT generation.');
    }
    if (scope === SwotScope.COMPANY_WIDE && dto.itemId) {
      throw new BadRequestException('itemId must not be supplied for COMPANY_WIDE SWOT generation.');
    }
    if (!legacyRequest && !dto.period) {
      throw new BadRequestException('period is required for scoped SWOT generation.');
    }
    const period = dto.period ?? '2026-Q4';
    const generated = scope === SwotScope.PRODUCT
      ? await this.generateProductSwot(dto.itemId!, period)
      : await this.generateCompanySwot(period);
    const categories = {
      strengths: [...generated.strengths, ...(dto.extraStrengths ?? [])],
      weaknesses: [...generated.weaknesses, ...(dto.extraWeaknesses ?? [])],
      opportunities: [...generated.opportunities, ...(dto.extraOpportunities ?? [])],
      threats: [...generated.threats, ...(dto.extraThreats ?? [])],
    };
    const factors: SwotFactorDraft[] = [];
    for (const [quadrant, field] of [
      [SwotQuadrant.STRENGTHS, 'strengths'],
      [SwotQuadrant.WEAKNESSES, 'weaknesses'],
      [SwotQuadrant.OPPORTUNITIES, 'opportunities'],
      [SwotQuadrant.THREATS, 'threats'],
    ] as const) {
      const autoFactors = generated[field];
      const autoProvenance = generated.provenance[field];
      const userFactors = dto[`extra${field[0].toUpperCase()}${field.slice(1)}` as
        | 'extraStrengths'
        | 'extraWeaknesses'
        | 'extraOpportunities'
        | 'extraThreats'] ?? [];
      [...autoFactors, ...userFactors].forEach((content, sortOrder) => {
        const isRuleGenerated = sortOrder < autoFactors.length;
        factors.push({
          quadrant,
          content,
          sortOrder,
          origin: isRuleGenerated
            ? SwotFactorOrigin.RULE_GENERATED
            : SwotFactorOrigin.USER_ENTERED,
          provenance: isRuleGenerated
            ? autoProvenance[sortOrder] ?? null
            : null,
          createdBy: userId ?? null,
        });
      });
    }

    const report = {
      title: dto.title,
      period,
      scope,
      itemId: scope === SwotScope.PRODUCT ? dto.itemId : null,
      ...categories,
      metricsSnapshot: generated.metricsSnapshot,
      notes: dto.notes ?? null,
      createdBy: userId ?? null,
    };
    const saved = await this.dataSource.transaction(async (manager) => {
      const reportRepository = manager.getRepository(SwotAnalysis);
      const factorRepository = manager.getRepository(SwotFactor);
      const createdReport = await reportRepository.save(
        reportRepository.create(report),
      );
      const savedFactors = factors.length
        ? await factorRepository.save(
            factors.map((factor) =>
              factorRepository.create({
                ...factor,
                swotAnalysisId: createdReport.id,
              }),
            ),
          )
        : [];
      createdReport.factors = savedFactors;
      return createdReport;
    });

    await this.auditLogsService.log({
      userId: userId ?? null,
      action: 'GENERATE_SWOT',
      entityType: 'SWOT_ANALYSIS',
      entityId: saved.id,
      details: {
        period: saved.period,
        title: saved.title,
        scope,
        itemId: saved.itemId ?? null,
        factorCount: factors.length,
      },
    });

    return saved;
  }

  async buildResearchSwotDraft(
    scope: SwotScope,
    period: string,
    itemId?: string,
  ): Promise<ResearchSwotDraft> {
    if (!period.trim()) throw new BadRequestException('period is required.');
    if (scope === SwotScope.PRODUCT && !itemId) {
      throw new BadRequestException('itemId is required for PRODUCT SWOT generation.');
    }
    if (scope === SwotScope.COMPANY_WIDE && itemId) {
      throw new BadRequestException('itemId must not be supplied for COMPANY_WIDE SWOT generation.');
    }

    const generated = scope === SwotScope.PRODUCT
      ? await this.generateProductSwot(itemId!, period)
      : await this.generateCompanySwot(period);
    const factors: ResearchSwotDraft['factors'] = [];
    for (const [quadrant, field] of [
      [SwotQuadrant.STRENGTHS, 'strengths'],
      [SwotQuadrant.WEAKNESSES, 'weaknesses'],
      [SwotQuadrant.OPPORTUNITIES, 'opportunities'],
      [SwotQuadrant.THREATS, 'threats'],
    ] as const) {
      generated[field].forEach((content, sortOrder) => {
        factors.push({
          quadrant,
          content,
          sortOrder,
          origin: SwotFactorOrigin.RULE_GENERATED,
          provenance: generated.provenance[field][sortOrder] ?? null,
        });
      });
    }

    const categories = {
      strengths: [...generated.strengths],
      weaknesses: [...generated.weaknesses],
      opportunities: [...generated.opportunities],
      threats: [...generated.threats],
    };
    return {
      title: `${scope === SwotScope.PRODUCT ? 'SWOT sản phẩm' : 'SWOT toàn doanh nghiệp'} — ${period} — AI Research`,
      period,
      scope,
      itemId: scope === SwotScope.PRODUCT ? itemId! : null,
      ...categories,
      metricsSnapshot: generated.metricsSnapshot,
      factors,
    };
  }

  async persistResearchSwotVersion(
    manager: EntityManager,
    draft: ResearchSwotDraft,
    acceptedFactors: AcceptedResearchSwotFactor[],
    userId: string,
  ): Promise<SwotAnalysis> {
    const categories = {
      strengths: [...draft.strengths],
      weaknesses: [...draft.weaknesses],
      opportunities: [...draft.opportunities],
      threats: [...draft.threats],
    };
    const factorField: Record<SwotQuadrant, keyof typeof categories> = {
      [SwotQuadrant.STRENGTHS]: 'strengths',
      [SwotQuadrant.WEAKNESSES]: 'weaknesses',
      [SwotQuadrant.OPPORTUNITIES]: 'opportunities',
      [SwotQuadrant.THREATS]: 'threats',
    };
    const nextSortOrder = new Map<SwotQuadrant, number>();
    for (const factor of draft.factors) {
      nextSortOrder.set(
        factor.quadrant,
        Math.max(nextSortOrder.get(factor.quadrant) ?? 0, factor.sortOrder + 1),
      );
    }
    for (const factor of acceptedFactors) {
      categories[factorField[factor.quadrant]].push(factor.content);
    }

    const reportRepository = manager.getRepository(SwotAnalysis);
    const factorRepository = manager.getRepository(SwotFactor);
    const evidenceRepository = manager.getRepository(SwotEvidence);
    const report = await reportRepository.save(
      reportRepository.create({
        title: draft.title,
        period: draft.period,
        scope: draft.scope,
        itemId: draft.itemId,
        ...categories,
        metricsSnapshot: draft.metricsSnapshot,
        notes: 'AI Research factors were reviewed by a user; linked sources are not independently verified.',
        createdBy: userId,
      }),
    );

    const baseFactors = draft.factors.map((factor) =>
      factorRepository.create({
        ...factor,
        swotAnalysisId: report.id,
        createdBy: userId,
      }),
    );
    const savedBaseFactors = baseFactors.length
      ? await factorRepository.save(baseFactors)
      : [];

    const savedResearchFactors: SwotFactor[] = [];
    for (const accepted of acceptedFactors) {
      const factor = await factorRepository.save(
        factorRepository.create({
          swotAnalysisId: report.id,
          quadrant: accepted.quadrant,
          content: accepted.content,
          sortOrder: nextSortOrder.get(accepted.quadrant) ?? 0,
          origin: SwotFactorOrigin.AI_RESEARCH,
          provenance: accepted.provenance,
          createdBy: userId,
        }),
      );
      nextSortOrder.set(accepted.quadrant, factor.sortOrder + 1);
      savedResearchFactors.push(factor);
      if (accepted.evidence.length) {
        await evidenceRepository.save(
          accepted.evidence.map(({ sourceId, excerpt }) =>
            evidenceRepository.create({
              factorId: factor.id,
              sourceId,
              excerpt,
              locator: null,
              evidenceFingerprint: createHash('sha256')
                .update(`\0${excerpt.trim()}`)
                .digest('hex'),
              createdBy: userId,
            }),
          ),
        );
      }
    }

    report.factors = [...savedBaseFactors, ...savedResearchFactors];
    return report;
  }

  private async generateCompanySwot(period: string) {
    const [suppliers, items, spends, risks] = await Promise.all([
      this.supplierRepo.find({ where: { isActive: true } }),
      this.itemRepo.find(),
      this.spendRepo.find({ where: { period } }),
      this.riskRepo.find(),
    ]);
    const avgQuality = suppliers.length
      ? Number((suppliers.reduce((sum, supplier) => sum + Number(supplier.qualityScore), 0) / suppliers.length).toFixed(2))
      : 0;
    const avgOtd = suppliers.length
      ? Number((suppliers.reduce((sum, supplier) => sum + Number(supplier.onTimeDeliveryRate), 0) / suppliers.length).toFixed(2))
      : 0;
    const avgLeadTime = suppliers.length
      ? Number((suppliers.reduce((sum, supplier) => sum + Number(supplier.avgLeadTimeDays), 0) / suppliers.length).toFixed(1))
      : 0;
    const domesticCount = suppliers.filter((supplier) => supplier.isDomestic).length;
    const intlCount = suppliers.length - domesticCount;
    const latestRisks = this.latestDatedRiskAssessments(risks);
    const highRiskAssessments = latestRisks.filter(
      (risk) => Number(risk.overallRiskScore) >= 3.5,
    );
    const highRiskCount = highRiskAssessments.length;
    const forecast = this.summarizeCompanyForecast(items, spends);

    const result = this.emptyGeneratedSwot();
    if (suppliers.length && avgQuality >= 85) {
      this.addRuleFactor(result, SwotQuadrant.STRENGTHS,
        `Điểm chất lượng trung bình hiện tại của nhà cung cấp đang hoạt động là ${avgQuality}/100.`,
        { basis: 'CURRENT_SUPPLIER_SNAPSHOT', supplierCount: suppliers.length });
    } else if (suppliers.length) {
      this.addRuleFactor(result, SwotQuadrant.WEAKNESSES,
        `Điểm chất lượng trung bình hiện tại của nhà cung cấp đang hoạt động là ${avgQuality}/100.`,
        { basis: 'CURRENT_SUPPLIER_SNAPSHOT', supplierCount: suppliers.length });
    }
    if (suppliers.length && avgOtd >= 90) {
      this.addRuleFactor(result, SwotQuadrant.STRENGTHS,
        `Tỷ lệ giao hàng đúng hạn trung bình hiện tại là ${avgOtd}%.`,
        { basis: 'CURRENT_SUPPLIER_SNAPSHOT', supplierCount: suppliers.length });
    } else if (suppliers.length) {
      this.addRuleFactor(result, SwotQuadrant.WEAKNESSES,
        `Tỷ lệ giao hàng đúng hạn trung bình hiện tại là ${avgOtd}%.`,
        { basis: 'CURRENT_SUPPLIER_SNAPSHOT', supplierCount: suppliers.length });
    }
    if (domesticCount >= 2) {
      this.addRuleFactor(result, SwotQuadrant.STRENGTHS,
        `Có ${domesticCount} nhà cung cấp nội địa đang hoạt động trong snapshot hiện tại.`,
        { basis: 'CURRENT_SUPPLIER_SNAPSHOT', supplierCount: suppliers.length });
    }
    if (intlCount >= 1) {
      this.addRuleFactor(result, SwotQuadrant.OPPORTUNITIES,
        `Có ${intlCount} nhà cung cấp quốc tế đang hoạt động trong snapshot hiện tại.`,
        { basis: 'CURRENT_SUPPLIER_SNAPSHOT', supplierCount: suppliers.length });
    }
    if (forecast.status === 'COMPLETE' && forecast.totalSpend !== null) {
      this.addRuleFactor(result, SwotQuadrant.OPPORTUNITIES,
        `Forecast chi tiêu company-wide cho kỳ ${period} là ${forecast.totalSpend.toLocaleString('vi-VN')} ${forecast.currency}; có dữ liệu kỳ để hỗ trợ phân tích đàm phán.`,
        { basis: 'PERIOD_FORECAST', period, recordCount: spends.length });
    }
    if (suppliers.length && avgLeadTime > 14) {
      this.addRuleFactor(result, SwotQuadrant.THREATS,
        `Lead time trung bình hiện tại của nhà cung cấp đang hoạt động là ${avgLeadTime} ngày.`,
        { basis: 'CURRENT_SUPPLIER_SNAPSHOT', supplierCount: suppliers.length });
    }
    if (highRiskCount > 0) {
      this.addRuleFactor(result, SwotQuadrant.THREATS,
        `Có ${highRiskCount} assessment rủi ro hiện tại của mặt hàng đạt ngưỡng cao (≥ 3.5/5); assessedAt được lưu trong provenance.`,
        {
          basis: 'CURRENT_ITEM_RISK_SNAPSHOTS',
          riskAssessmentIds: highRiskAssessments.map((risk) => risk.id),
        });
    }

    result.metricsSnapshot = {
      supplierCount: suppliers.length,
      itemCount: items.length,
      domesticCount,
      intlCount,
      avgQuality,
      avgOtd,
      avgLeadTime,
      totalSpend: forecast.totalSpend,
      forecastStatus: forecast.status,
      forecastCurrency: forecast.currency,
      forecastRecordCount: spends.length,
      forecastProvenance: spends.map((spend) => ({
        forecastId: spend.id,
        itemId: spend.itemId,
        supplierId: spend.supplierId ?? null,
        period: spend.period,
      })),
      supplierSnapshot: suppliers.map((supplier) => ({
        supplierId: supplier.id,
        updatedAt: assessmentDate(supplier.updatedAt),
        basis: 'CURRENT_SNAPSHOT',
      })),
      riskAssessmentProvenance: latestRisks.map((risk) => ({
        assessmentId: risk.id,
        itemId: risk.itemId,
        assessedAt: assessmentDate(risk.assessedAt),
        basis: 'CURRENT_SNAPSHOT',
      })),
      highRiskCount,
    };
    return result;
  }

  private async generateProductSwot(itemId: string, period: string) {
    const item = await this.itemRepo.findOne({
      where: { id: itemId },
      relations: ['category', 'primarySupplier'],
    });
    if (!item) throw new NotFoundException('Không tìm thấy mặt hàng được chọn.');

    const [spends, risks] = await Promise.all([
      this.spendRepo.find({ where: { itemId, period }, relations: ['supplier'] }),
      this.riskRepo.find({ where: { itemId } }),
    ]);
    const latestRisk = this.latestDatedRiskAssessments(risks)[0] ?? null;
    const supplier = item.primarySupplier ?? null;
    const forecast = this.summarizeProductForecast(spends);
    const result = this.emptyGeneratedSwot();

    if (supplier?.isActive) {
      const quality = Number(supplier.qualityScore);
      const qualityQuadrant = quality >= 85
        ? SwotQuadrant.STRENGTHS
        : SwotQuadrant.WEAKNESSES;
      this.addRuleFactor(
        result,
        qualityQuadrant,
        `Nhà cung cấp chính hiện tại ${supplier.name} có điểm chất lượng ${quality}/100 (snapshot, cập nhật ${assessmentDate(supplier.updatedAt) ?? 'không rõ ngày'}).`,
        {
          basis: 'CURRENT_SUPPLIER_SNAPSHOT',
          supplierId: supplier.id,
          updatedAt: assessmentDate(supplier.updatedAt),
        },
      );
      const onTimeRate = Number(supplier.onTimeDeliveryRate);
      const onTimeQuadrant = onTimeRate >= 90
        ? SwotQuadrant.STRENGTHS
        : SwotQuadrant.WEAKNESSES;
      this.addRuleFactor(
        result,
        onTimeQuadrant,
        `Nhà cung cấp chính hiện tại ${supplier.name} có tỷ lệ giao hàng đúng hạn ${onTimeRate}% (snapshot, cập nhật ${assessmentDate(supplier.updatedAt) ?? 'không rõ ngày'}).`,
        {
          basis: 'CURRENT_SUPPLIER_SNAPSHOT',
          supplierId: supplier.id,
          updatedAt: assessmentDate(supplier.updatedAt),
        },
      );
      if (Number(supplier.avgLeadTimeDays) > 14) {
        this.addRuleFactor(
          result,
          SwotQuadrant.THREATS,
          `Lead time của nhà cung cấp chính hiện tại là ${supplier.avgLeadTimeDays} ngày (snapshot, cập nhật ${assessmentDate(supplier.updatedAt) ?? 'không rõ ngày'}).`,
          {
            basis: 'CURRENT_SUPPLIER_SNAPSHOT',
            supplierId: supplier.id,
            updatedAt: assessmentDate(supplier.updatedAt),
          },
        );
      }
    }
    if (forecast.status === 'SINGLE_UNLINKED' && forecast.totalSpend !== null) {
      this.addRuleFactor(
        result,
        SwotQuadrant.OPPORTUNITIES,
        `Forecast chi tiêu của mặt hàng trong kỳ ${period} là ${forecast.totalSpend.toLocaleString('vi-VN')} ${forecast.currency}; số liệu chỉ phản ánh forecast không gắn supplier.`,
        {
          basis: 'PERIOD_FORECAST',
          period,
          forecastId: spends[0].id,
          itemId,
        },
      );
    }
    if (latestRisk && Number(latestRisk.overallRiskScore) >= 3.5) {
      this.addRuleFactor(
        result,
        SwotQuadrant.THREATS,
        `Assessment rủi ro hiện tại của mặt hàng đạt ${latestRisk.overallRiskScore}/5 (assessedAt ${assessmentDate(latestRisk.assessedAt)}); đây không phải snapshot lịch sử của kỳ ${period}.`,
        {
          basis: 'CURRENT_ITEM_RISK_SNAPSHOT',
          assessmentId: latestRisk.id,
          itemId,
          assessedAt: assessmentDate(latestRisk.assessedAt),
        },
      );
    }

    result.metricsSnapshot = {
      item: {
        itemId: item.id,
        code: item.code,
        name: item.name,
        categoryId: item.categoryId,
        categoryName: item.category?.name ?? null,
      },
      period,
      forecastStatus: forecast.status,
      forecastRecordCount: spends.length,
      forecastCurrency: forecast.currency,
      totalSpend: forecast.totalSpend,
      forecastProvenance: spends.map((spend) => ({
        forecastId: spend.id,
        itemId: spend.itemId,
        supplierId: spend.supplierId ?? null,
        period: spend.period,
      })),
      supplierSnapshot: supplier
        ? {
            supplierId: supplier.id,
            supplierCode: supplier.code,
            supplierName: supplier.name,
            isActive: supplier.isActive,
            qualityScore: Number(supplier.qualityScore),
            onTimeDeliveryRate: Number(supplier.onTimeDeliveryRate),
            avgLeadTimeDays: Number(supplier.avgLeadTimeDays),
            updatedAt: assessmentDate(supplier.updatedAt),
            basis: 'CURRENT_SNAPSHOT',
          }
        : null,
      riskAssessmentProvenance: latestRisk
        ? {
            assessmentId: latestRisk.id,
            itemId: latestRisk.itemId,
            assessedAt: assessmentDate(latestRisk.assessedAt),
            overallRiskScore: Number(latestRisk.overallRiskScore),
            basis: 'CURRENT_SNAPSHOT',
          }
        : null,
      limitations: forecast.status === 'MULTIPLE_UNAGGREGATED'
        ? ['Có nhiều forecast cho cùng item/period; không áp dụng phép tổng hợp định lượng.']
        : [],
    };
    return result;
  }

  private latestDatedRiskAssessments(
    risks: SupplyRiskAssessment[],
  ): SupplyRiskAssessment[] {
    const sorted = risks
      .filter((risk) => assessmentDate(risk.assessedAt) !== null)
      .sort((a, b) =>
        new Date(b.assessedAt!).getTime() - new Date(a.assessedAt!).getTime(),
      );
    const latestByItem = new Map<string, SupplyRiskAssessment>();
    for (const risk of sorted) {
      if (!latestByItem.has(risk.itemId)) latestByItem.set(risk.itemId, risk);
    }
    return [...latestByItem.values()];
  }

  private summarizeCompanyForecast(
    items: ProcurementItem[],
    spends: ItemSpendForecast[],
  ): {
    status: string;
    totalSpend: number | null;
    currency: string | null;
  } {
    if (spends.length === 0) {
      return { status: 'MISSING', totalSpend: null, currency: null };
    }
    const byItem = new Map<string, ItemSpendForecast[]>();
    for (const spend of spends) {
      byItem.set(spend.itemId, [...(byItem.get(spend.itemId) ?? []), spend]);
    }
    if ([...byItem.values()].some((records) => records.length > 1)) {
      return { status: 'MULTIPLE_UNAGGREGATED', totalSpend: null, currency: null };
    }
    if (spends.some((spend) => spend.supplierId != null)) {
      return { status: 'SUPPLIER_LINKED_UNDEFINED', totalSpend: null, currency: null };
    }
    if (items.length === 0 || byItem.size !== items.length) {
      return { status: 'INCOMPLETE', totalSpend: null, currency: null };
    }
    const currencies = new Set(
      spends.map((spend) => spend.currency?.trim().toUpperCase()).filter(Boolean),
    );
    if (currencies.size !== 1 || spends.some((spend) => !spend.currency?.trim())) {
      return { status: 'MIXED_OR_MISSING_CURRENCY', totalSpend: null, currency: null };
    }
    const totalSpend = spends.reduce((sum, spend) => sum + Number(spend.totalSpend), 0);
    if (!Number.isFinite(totalSpend)) {
      return { status: 'INVALID_VALUES', totalSpend: null, currency: null };
    }
    return {
      status: 'COMPLETE',
      totalSpend: Number(totalSpend.toFixed(2)),
      currency: [...currencies][0],
    };
  }

  private summarizeProductForecast(spends: ItemSpendForecast[]): {
    status: string;
    totalSpend: number | null;
    currency: string | null;
  } {
    if (spends.length === 0) {
      return { status: 'MISSING', totalSpend: null, currency: null };
    }
    if (spends.length > 1) {
      return { status: 'MULTIPLE_UNAGGREGATED', totalSpend: null, currency: null };
    }
    const [spend] = spends;
    if (spend.supplierId != null) {
      return { status: 'SUPPLIER_LINKED_UNDEFINED', totalSpend: null, currency: null };
    }
    const totalSpend = Number(spend.totalSpend);
    const currency = spend.currency?.trim().toUpperCase() || null;
    if (!Number.isFinite(totalSpend) || !currency) {
      return { status: 'INVALID_VALUES', totalSpend: null, currency: null };
    }
    return { status: 'SINGLE_UNLINKED', totalSpend, currency };
  }

  private emptyGeneratedSwot() {
    return {
      strengths: [] as string[],
      weaknesses: [] as string[],
      opportunities: [] as string[],
      threats: [] as string[],
      provenance: {
        strengths: [] as Array<Record<string, unknown>>,
        weaknesses: [] as Array<Record<string, unknown>>,
        opportunities: [] as Array<Record<string, unknown>>,
        threats: [] as Array<Record<string, unknown>>,
      },
      metricsSnapshot: {} as Record<string, unknown>,
    };
  }

  private addRuleFactor(
    generated: ReturnType<StrategyService['emptyGeneratedSwot']>,
    quadrant: SwotQuadrant,
    content: string,
    provenance: Record<string, unknown>,
  ) {
    const field = {
      [SwotQuadrant.STRENGTHS]: 'strengths',
      [SwotQuadrant.WEAKNESSES]: 'weaknesses',
      [SwotQuadrant.OPPORTUNITIES]: 'opportunities',
      [SwotQuadrant.THREATS]: 'threats',
    }[quadrant] as 'strengths' | 'weaknesses' | 'opportunities' | 'threats';
    generated[field].push(content);
    generated.provenance[field].push(provenance);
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