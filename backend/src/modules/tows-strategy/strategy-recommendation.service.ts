import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'crypto';
import { DataSource, EntityManager, In, IsNull, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CompanyProfile } from '../company-profile/entities/company-profile.entity';
import { ProcurementItem } from '../master-data/entities/procurement-item.entity';
import { ResearchResult } from '../research/entities/research-result.entity';
import { ResearchResultOrigin } from '../research/research.enums';
import { Source } from '../strategy/entities/source.entity';
import { SwotAnalysis } from '../strategy/entities/swot-analysis.entity';
import { SwotEvidence } from '../strategy/entities/swot-evidence.entity';
import { SwotFactor } from '../strategy/entities/swot-factor.entity';
import { SwotScope } from '../strategy/entities/swot.enums';
import {
  ConfirmRecommendationPreviewDto,
  GenerateRecommendationPreviewDto,
  QueryRecommendationRunsDto,
} from './dto/recommendation-proposal.dto';
import { StrategyProposalDecision } from './entities/strategy-proposal-decision.entity';
import { StrategyProposalFactor } from './entities/strategy-proposal-factor.entity';
import { StrategyProposal } from './entities/strategy-proposal.entity';
import { StrategyRecommendationRun } from './entities/strategy-recommendation-run.entity';
import { TowsMatrix } from './entities/tows-matrix.entity';
import {
  FactualBasisSourceType,
  STRATEGY_LLM_PROVIDER,
  StrategyFactualBasisItem,
  StrategyLlmProvider,
  StrategyRecommendationDraft,
} from './providers/strategy-llm.provider';
import {
  RecommendationRunStatus,
  StrategyDecisionActionType,
  StrategyProposalStatus,
  TowsStrategyPriority,
} from './tows-strategy.enums';

const PREVIEW_TTL_MS = 30 * 60 * 1000;
const SINGLETON_PROFILE_KEY = 'PRIMARY';

interface SignedPreviewTokenPayload {
  previewId: string;
  swotAnalysisId: string;
  towsMatrixId: string | null;
  companyProfileRevision: number | null;
  contextHash: string;
  llmProvider: string;
  llmModel: string;
  consentedSourceIds: string[];
  confirmSourceDataSharing: boolean;
  confirmUploadDataSharing: boolean;
  recommendationsHash: string;
  recommendations: StrategyRecommendationDraft[];
  expiresAt: string;
}

function canonicalizeJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeJson);
  }
  if (value !== null && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = canonicalizeJson((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

function normalizeDraftForHash(
  draft: StrategyRecommendationDraft,
): StrategyRecommendationDraft {
  return {
    title: draft.title.trim(),
    towsQuadrant: draft.towsQuadrant ?? null,
    towsStrategyId: draft.towsStrategyId ?? null,
    summary: draft.summary.trim(),
    rationale: draft.rationale.trim(),
    factualBasis: draft.factualBasis.map((f) => ({
      statement: f.statement.trim(),
      sourceType: f.sourceType,
      referenceId: f.referenceId.trim(),
    })),
    aiInferences: (draft.aiInferences ?? [])
      .map((x) => x.trim())
      .filter(Boolean),
    actionPlan: draft.actionPlan?.trim() || null,
    priority: draft.priority,
    swotFactorIds: Array.from(new Set(draft.swotFactorIds.map((id) => id.trim()))),
  };
}

function hashDraft(draft: StrategyRecommendationDraft): string {
  return createHash('sha256')
    .update(JSON.stringify(canonicalizeJson(normalizeDraftForHash(draft))))
    .digest('hex');
}

function hashRecommendationsList(list: StrategyRecommendationDraft[]): string {
  return createHash('sha256')
    .update(
      JSON.stringify(
        canonicalizeJson(list.map((item) => normalizeDraftForHash(item))),
      ),
    )
    .digest('hex');
}

export interface StrategyRecommendationPreviewResponse {
  previewToken: string;
  previewId: string;
  expiresAt: string;
  swotAnalysisId: string;
  towsMatrixId: string | null;
  scope: SwotScope;
  itemId: string | null;
  period: string;
  companyProfileRevision: number | null;
  llmProvider: string;
  llmModel: string;
  consentedResearchSourceCount: number;
  recommendations: StrategyRecommendationDraft[];
}

export interface StrategyRecommendationConfirmResponse {
  run: StrategyRecommendationRun;
  proposals: StrategyProposal[];
}

interface ValidatedContextBundle {
  swot: SwotAnalysis;
  factors: SwotFactor[];
  towsMatrix: TowsMatrix | null;
  companyProfile: CompanyProfile | null;
  item: ProcurementItem | null;
  tcoSummary: Record<string, unknown> | null;
  consentedSources: Array<{
    id: string;
    title: string;
    sourceType: string;
    publisher: string | null;
    excerpts: string[];
  }>;
  validRefs: Record<FactualBasisSourceType, Set<string>>;
  contextHash: string;
  llmPayload: Record<string, unknown>;
}

@Injectable()
export class StrategyRecommendationService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(StrategyRecommendationRun)
    private readonly runRepository: Repository<StrategyRecommendationRun>,
    private readonly configService: ConfigService,
    private readonly auditLogsService: AuditLogsService,
    @Inject(STRATEGY_LLM_PROVIDER)
    private readonly strategyLlmProvider: StrategyLlmProvider,
  ) {}

  /**
   * Generates an AI strategy recommendation preview WITHOUT persisting any run or proposal.
   */
  async generatePreview(
    dto: GenerateRecommendationPreviewDto,
  ): Promise<StrategyRecommendationPreviewResponse> {
    const bundle = await this.assembleContext(this.dataSource.manager, {
      swotAnalysisId: dto.swotAnalysisId,
      towsMatrixId: dto.towsMatrixId,
      requestedResearchSourceIds: dto.researchSourceIds,
      confirmSourceDataSharing: dto.confirmSourceDataSharing,
      confirmUploadDataSharing: dto.confirmUploadDataSharing,
      lockSwot: false,
    });

    const llmResult = await this.strategyLlmProvider.generateRecommendations(
      bundle.llmPayload,
    );

    if (llmResult.recommendations.length === 0) {
      throw new UnprocessableEntityException(
        'AI không tạo được đề xuất chiến lược hợp lệ từ ngữ cảnh hiện tại.',
      );
    }

    const validatedRecommendations = llmResult.recommendations.map((rec) =>
      normalizeDraftForHash(
        this.validateRecommendationAgainstContext(rec, bundle),
      ),
    );

    const previewId = randomUUID();
    const expiresAt = new Date(Date.now() + PREVIEW_TTL_MS).toISOString();
    const tokenPayload: SignedPreviewTokenPayload = {
      previewId,
      swotAnalysisId: bundle.swot.id,
      towsMatrixId: bundle.towsMatrix?.id ?? null,
      companyProfileRevision: bundle.companyProfile?.revisionNumber ?? null,
      contextHash: bundle.contextHash,
      llmProvider: llmResult.provider,
      llmModel: llmResult.model,
      consentedSourceIds: bundle.consentedSources.map((s) => s.id),
      confirmSourceDataSharing: dto.confirmSourceDataSharing,
      confirmUploadDataSharing: dto.confirmUploadDataSharing,
      recommendationsHash: hashRecommendationsList(validatedRecommendations),
      recommendations: validatedRecommendations,
      expiresAt,
    };

    const previewToken = this.signPreviewToken(tokenPayload);

    return {
      previewToken,
      previewId,
      expiresAt,
      swotAnalysisId: bundle.swot.id,
      towsMatrixId: bundle.towsMatrix?.id ?? null,
      scope: bundle.swot.scope,
      itemId:
        bundle.swot.scope === SwotScope.PRODUCT
          ? (bundle.swot.itemId ?? null)
          : null,
      period: bundle.swot.period,
      companyProfileRevision: bundle.companyProfile?.revisionNumber ?? null,
      llmProvider: llmResult.provider,
      llmModel: llmResult.model,
      consentedResearchSourceCount: bundle.consentedSources.length,
      recommendations: validatedRecommendations,
    };
  }

  /**
   * Persists the recommendation run, confirmed proposals, SWOT factor links, and
   * initial append-only decision history records atomically in a single transaction.
   */
  async confirmPreview(
    dto: ConfirmRecommendationPreviewDto,
    actorId: string,
  ): Promise<StrategyRecommendationConfirmResponse> {
    const token = this.verifyPreviewToken(dto.previewToken);

    if (Date.now() > new Date(token.expiresAt).getTime()) {
      throw new BadRequestException(
        'Preview đề xuất chiến lược đã hết hiệu lực. Vui lòng tạo lại preview mới.',
      );
    }

    // Verify internal cryptographic binding of all previewed recommendations
    const expectedRecsHash = hashRecommendationsList(token.recommendations);
    if (expectedRecsHash !== token.recommendationsHash) {
      throw new BadRequestException(
        'previewToken có chữ ký nội dung không khớp.',
      );
    }

    // Resolve the exact proposals to persist strictly from the HMAC-signed token.
    // Never trust client-supplied proposal bodies, factor IDs, or factual references.
    const selectedFromSignedToken = this.resolveConfirmedDraftsFromSignedToken(
      dto,
      token.recommendations,
    );

    const result = await this.dataSource.transaction(async (manager) => {
      const bundle = await this.assembleContext(manager, {
        swotAnalysisId: token.swotAnalysisId,
        towsMatrixId: token.towsMatrixId ?? undefined,
        requestedResearchSourceIds: token.consentedSourceIds,
        confirmSourceDataSharing: token.confirmSourceDataSharing,
        confirmUploadDataSharing: token.confirmUploadDataSharing,
        lockSwot: true,
      });

      // Prevent duplicate confirmation of the same preview (serialized by SWOT pessimistic_write lock)
      const existingRuns = await manager
        .getRepository(StrategyRecommendationRun)
        .find({
          where: { swotAnalysisId: bundle.swot.id },
          select: ['id', 'contextSnapshot'],
        });
      const alreadyConfirmed = existingRuns.some(
        (run) =>
          run.contextSnapshot &&
          run.contextSnapshot['previewId'] === token.previewId,
      );
      if (alreadyConfirmed) {
        throw new ConflictException(
          'Preview đề xuất chiến lược này đã được xác nhận trước đó.',
        );
      }

      if (bundle.contextHash !== token.contextHash) {
        throw new ConflictException(
          'Ngữ cảnh nguồn (SWOT, TOWS, Master Data/TCO, Research hoặc Hồ sơ doanh nghiệp) đã thay đổi kể từ lúc tạo preview. Vui lòng tạo lại preview mới.',
        );
      }

      const validatedProposals = selectedFromSignedToken.map((item) =>
        this.validateRecommendationAgainstContext(item, bundle),
      );

      const runsRepo = manager.getRepository(StrategyRecommendationRun);
      const proposalsRepo = manager.getRepository(StrategyProposal);
      const factorLinksRepo = manager.getRepository(StrategyProposalFactor);
      const decisionsRepo = manager.getRepository(StrategyProposalDecision);

      const runEntity = runsRepo.create({
        scope: bundle.swot.scope,
        itemId:
          bundle.swot.scope === SwotScope.PRODUCT
            ? (bundle.swot.itemId ?? null)
            : null,
        period: bundle.swot.period,
        swotAnalysisId: bundle.swot.id,
        towsMatrixId: bundle.towsMatrix?.id ?? null,
        companyProfileRevision: bundle.companyProfile?.revisionNumber ?? null,
        contextSnapshot: {
          previewId: token.previewId,
          contextHash: bundle.contextHash,
          swotAnalysisId: bundle.swot.id,
          towsMatrixId: bundle.towsMatrix?.id ?? null,
          towsVersionNumber: bundle.towsMatrix?.versionNumber ?? null,
          companyProfileRevision: bundle.companyProfile?.revisionNumber ?? null,
          consentedResearchSourceIds: token.consentedSourceIds,
          tcoIncluded: bundle.tcoSummary !== null,
        },
        llmProvider: token.llmProvider,
        llmModel: token.llmModel,
        llmErrorCode: null,
        previewPayload: {
          confirmedCount: validatedProposals.length,
          proposals: validatedProposals,
        },
        status: RecommendationRunStatus.CONFIRMED,
        createdBy: actorId,
      });
      const savedRun = await runsRepo.save(runEntity);

      const savedProposals: StrategyProposal[] = [];

      for (const item of validatedProposals) {
        const proposal = proposalsRepo.create({
          recommendationRunId: savedRun.id,
          swotAnalysisId: bundle.swot.id,
          towsMatrixId: bundle.towsMatrix?.id ?? null,
          towsStrategyId: item.towsStrategyId ?? null,
          scope: bundle.swot.scope,
          itemId:
            bundle.swot.scope === SwotScope.PRODUCT
              ? (bundle.swot.itemId ?? null)
              : null,
          period: bundle.swot.period,
          title: item.title,
          towsQuadrant: item.towsQuadrant ?? null,
          summary: item.summary,
          rationale: item.rationale,
          factualBasis: item.factualBasis as unknown as Record<string, unknown>[],
          aiInferences: item.aiInferences,
          actionPlan: item.actionPlan ?? null,
          priority: item.priority,
          suitabilityScore: null,
          impactScore: null,
          feasibilityScore: null,
          evaluationNotes: null,
          status: StrategyProposalStatus.PROPOSED,
          version: 1,
          decidedBy: null,
          decidedAt: null,
          createdBy: actorId,
        });
        const savedProposal = await proposalsRepo.save(proposal);

        const links = item.swotFactorIds.map((factorId) =>
          factorLinksRepo.create({
            proposalId: savedProposal.id,
            swotFactorId: factorId,
            swotAnalysisId: bundle.swot.id,
          }),
        );
        await factorLinksRepo.save(links);

        const initialDecision = decisionsRepo.create({
          proposalId: savedProposal.id,
          previousStatus: null,
          newStatus: StrategyProposalStatus.PROPOSED,
          actionType: StrategyDecisionActionType.CREATED,
          comment: 'Xác nhận từ AI Recommendation preview.',
          snapshotBefore: null,
          snapshotAfter: {
            title: savedProposal.title,
            status: savedProposal.status,
            priority: savedProposal.priority,
            version: savedProposal.version,
            swotFactorIds: item.swotFactorIds,
          },
          actorId,
        });
        await decisionsRepo.save(initialDecision);

        savedProposals.push(savedProposal);
      }

      return {
        run: savedRun,
        proposals: savedProposals,
      };
    });

    await this.auditLogsService.log({
      userId: actorId,
      action: 'STRATEGY_RECOMMENDATION_CONFIRMED',
      entityType: 'STRATEGY_RECOMMENDATION_RUN',
      entityId: result.run.id,
      details: {
        swotAnalysisId: result.run.swotAnalysisId,
        towsMatrixId: result.run.towsMatrixId,
        proposalCount: result.proposals.length,
        llmProvider: result.run.llmProvider,
        llmModel: result.run.llmModel,
      },
    });

    return result;
  }

  async listRuns(
    query: QueryRecommendationRunsDto,
  ): Promise<StrategyRecommendationRun[]> {
    const qb = this.runRepository
      .createQueryBuilder('run')
      .orderBy('run.createdAt', 'DESC')
      .take(query.limit ?? 50);

    if (query.swotAnalysisId) {
      qb.andWhere('run.swotAnalysisId = :swotAnalysisId', {
        swotAnalysisId: query.swotAnalysisId,
      });
    }
    if (query.scope) {
      qb.andWhere('run.scope = :scope', { scope: query.scope });
    }
    if (query.itemId) {
      qb.andWhere('run.itemId = :itemId', { itemId: query.itemId });
    }
    if (query.period) {
      qb.andWhere('run.period = :period', { period: query.period });
    }

    return qb.getMany();
  }

  async getRunDetail(runId: string): Promise<StrategyRecommendationRun> {
    const run = await this.runRepository.findOne({ where: { id: runId } });
    if (!run) {
      throw new NotFoundException(
        `Không tìm thấy AI Recommendation Run "${runId}".`,
      );
    }
    return run;
  }

  private async assembleContext(
    manager: EntityManager,
    params: {
      swotAnalysisId: string;
      towsMatrixId?: string;
      requestedResearchSourceIds?: string[];
      confirmSourceDataSharing: boolean;
      confirmUploadDataSharing: boolean;
      lockSwot: boolean;
    },
  ): Promise<ValidatedContextBundle> {
    const swotRepo = manager.getRepository(SwotAnalysis);
    const swot = await swotRepo.findOne({
      where: { id: params.swotAnalysisId },
      ...(params.lockSwot ? { lock: { mode: 'pessimistic_write' } } : {}),
    });

    if (!swot) {
      throw new NotFoundException(
        `Không tìm thấy SWOT Analysis "${params.swotAnalysisId}".`,
      );
    }
    if (
      (swot.scope === SwotScope.COMPANY_WIDE && swot.itemId != null) ||
      (swot.scope === SwotScope.PRODUCT && !swot.itemId)
    ) {
      throw new BadRequestException(
        'SWOT Analysis có scope/itemId không hợp lệ.',
      );
    }

    const factors = await manager.getRepository(SwotFactor).find({
      where: { swotAnalysisId: swot.id },
      order: { quadrant: 'ASC', sortOrder: 'ASC' },
    });
    if (factors.length === 0) {
      throw new BadRequestException(
        'SWOT Analysis chưa có SWOT factors chuẩn hóa để đề xuất chiến lược.',
      );
    }

    let towsMatrix: TowsMatrix | null = null;
    const towsRepo = manager.getRepository(TowsMatrix);
    if (params.towsMatrixId) {
      towsMatrix = await towsRepo.findOne({
        where: { id: params.towsMatrixId },
        relations: { strategies: { factorLinks: true } },
      });
      if (!towsMatrix) {
        throw new NotFoundException(
          `Không tìm thấy TOWS Matrix "${params.towsMatrixId}".`,
        );
      }
      if (towsMatrix.swotAnalysisId !== swot.id) {
        throw new BadRequestException(
          'TOWS Matrix không thuộc cùng SWOT Analysis được chọn.',
        );
      }
    } else {
      towsMatrix = await towsRepo.findOne({
        where: { swotAnalysisId: swot.id },
        relations: { strategies: { factorLinks: true } },
        order: { versionNumber: 'DESC' },
      });
    }

    const companyProfile = await manager.getRepository(CompanyProfile).findOne({
      where: { singletonKey: SINGLETON_PROFILE_KEY, deletedAt: IsNull() },
    });

    let item: ProcurementItem | null = null;
    let tcoSummary: Record<string, unknown> | null = null;
    if (swot.scope === SwotScope.PRODUCT && swot.itemId) {
      item = await manager.getRepository(ProcurementItem).findOne({
        where: { id: swot.itemId },
      });
      if (item) {
        const unitPrice = Number((item as unknown as Record<string, unknown>)['unitPrice'] ?? 0);
        const annualQty = Number((item as unknown as Record<string, unknown>)['annualQty'] ?? 0);
        const logisticsCost = Number((item as unknown as Record<string, unknown>)['logisticsCost'] ?? 0);
        if (unitPrice > 0 && annualQty > 0) {
          tcoSummary = {
            itemId: item.id,
            unitPrice,
            annualQty,
            logisticsCost,
            estimatedAnnualSpend: unitPrice * annualQty + logisticsCost,
          };
        }
      }
    }

    // Confirmed Research Sources linked via SwotEvidence with strict MD-09 consent enforcement
    const factorIds = factors.map((f) => f.id);
    const evidenceRows = await manager.getRepository(SwotEvidence).find({
      where: { factorId: In(factorIds) },
      relations: { source: true },
    });

    const confirmedSourceMap = new Map<
      string,
      { source: Source; excerpts: string[] }
    >();
    for (const ev of evidenceRows) {
      if (!ev.source || ev.source.archivedAt) continue;
      const existing = confirmedSourceMap.get(ev.source.id) ?? {
        source: ev.source,
        excerpts: [],
      };
      if (ev.excerpt) existing.excerpts.push(ev.excerpt);
      confirmedSourceMap.set(ev.source.id, existing);
    }

    const confirmedSourceIds = Array.from(confirmedSourceMap.keys());
    const uploadSourceIds = new Set<string>();
    if (confirmedSourceIds.length > 0) {
      const researchResults = await manager.getRepository(ResearchResult).find({
        where: { sourceId: In(confirmedSourceIds) },
        select: ['sourceId', 'origin'],
      });
      for (const rr of researchResults) {
        if (rr.sourceId && rr.origin === ResearchResultOrigin.UPLOAD) {
          uploadSourceIds.add(rr.sourceId);
        }
      }
    }

    const consentedSources: ValidatedContextBundle['consentedSources'] = [];
    const explicitlyRequested = params.requestedResearchSourceIds;

    if (explicitlyRequested && explicitlyRequested.length > 0) {
      if (!params.confirmSourceDataSharing) {
        throw new BadRequestException(
          'Cần xác nhận chia sẻ dữ liệu nguồn Research (confirmSourceDataSharing) trước khi gửi sang LLM.',
        );
      }
      for (const sourceId of explicitlyRequested) {
        const entry = confirmedSourceMap.get(sourceId);
        if (!entry) {
          throw new BadRequestException(
            `Nguồn Research "${sourceId}" chưa được xác nhận hoặc không thuộc SWOT Analysis này.`,
          );
        }
        if (
          uploadSourceIds.has(sourceId) &&
          !params.confirmUploadDataSharing
        ) {
          throw new BadRequestException(
            `Nguồn Research upload "${sourceId}" yêu cầu xác nhận chia sẻ nội dung upload (confirmUploadDataSharing).`,
          );
        }
        consentedSources.push({
          id: entry.source.id,
          title: entry.source.title,
          sourceType: entry.source.sourceType,
          publisher: entry.source.publisher ?? null,
          excerpts: entry.excerpts.slice(0, 3),
        });
      }
    } else if (params.confirmSourceDataSharing) {
      for (const [sourceId, entry] of confirmedSourceMap.entries()) {
        if (
          uploadSourceIds.has(sourceId) &&
          !params.confirmUploadDataSharing
        ) {
          continue;
        }
        consentedSources.push({
          id: entry.source.id,
          title: entry.source.title,
          sourceType: entry.source.sourceType,
          publisher: entry.source.publisher ?? null,
          excerpts: entry.excerpts.slice(0, 3),
        });
      }
    }

    const validRefs: Record<FactualBasisSourceType, Set<string>> = {
      SWOT_FACTOR: new Set(factors.map((f) => f.id)),
      TOWS_STRATEGY: new Set((towsMatrix?.strategies ?? []).map((s) => s.id)),
      COMPANY_PROFILE: new Set(companyProfile ? [companyProfile.id] : []),
      MASTER_DATA: new Set(item ? [item.id] : []),
      TCO: new Set(tcoSummary && item ? [item.id] : []),
      RESEARCH_SOURCE: new Set(consentedSources.map((s) => s.id)),
    };

    const llmPayload: Record<string, unknown> = {
      scope: swot.scope,
      itemId: swot.itemId ?? null,
      period: swot.period,
      swotAnalysis: {
        id: swot.id,
        title: swot.title,
        factors: [...factors]
          .sort((a, b) => a.id.localeCompare(b.id))
          .map((f) => ({
            id: f.id,
            quadrant: f.quadrant,
            content: f.content,
          })),
      },
      towsMatrix: towsMatrix
        ? {
            id: towsMatrix.id,
            versionNumber: towsMatrix.versionNumber,
            strategies: [...(towsMatrix.strategies ?? [])]
              .sort((a, b) => a.id.localeCompare(b.id))
              .map((s) => ({
                id: s.id,
                quadrant: s.quadrant,
                title: s.title,
                description: s.description,
                rationale: s.rationale,
                priority: s.priority,
              })),
          }
        : null,
      companyProfile: companyProfile
        ? {
            id: companyProfile.id,
            revisionNumber: companyProfile.revisionNumber,
            displayName: companyProfile.displayName,
            industry: companyProfile.industry,
            procurementModel: companyProfile.procurementModel,
            strategicPriorities: companyProfile.strategicPriorities,
            businessConstraints: companyProfile.businessConstraints,
          }
        : null,
      masterData: item
        ? {
            id: item.id,
            code: (item as unknown as Record<string, unknown>)['code'] ?? null,
            name: (item as unknown as Record<string, unknown>)['name'] ?? null,
          }
        : null,
      tcoSummary,
      confirmedResearchSources: [...consentedSources].sort((a, b) =>
        a.id.localeCompare(b.id),
      ),
    };

    // Hash the entire canonical LLM context payload so any mutation to SWOT content,
    // TOWS strategies, Company Profile, Master Data/TCO, or Research excerpts invalidates stale previews.
    const contextHash = createHash('sha256')
      .update(JSON.stringify(canonicalizeJson(llmPayload)))
      .digest('hex');

    return {
      swot,
      factors,
      towsMatrix,
      companyProfile,
      item,
      tcoSummary,
      consentedSources,
      validRefs,
      contextHash,
      llmPayload,
    };
  }

  private validateRecommendationAgainstContext(
    rec: StrategyRecommendationDraft,
    bundle: ValidatedContextBundle,
  ): StrategyRecommendationDraft {
    if (!rec.swotFactorIds || rec.swotFactorIds.length === 0) {
      throw new UnprocessableEntityException(
        `Đề xuất "${rec.title}" thiếu liên kết SWOT factors căn cứ.`,
      );
    }

    const uniqueFactorIds = Array.from(new Set(rec.swotFactorIds));
    for (const factorId of uniqueFactorIds) {
      if (!bundle.validRefs.SWOT_FACTOR.has(factorId)) {
        throw new UnprocessableEntityException(
          `AI trả về SWOT factor ID không tồn tại hoặc không thuộc SWOT Analysis hiện tại: "${factorId}".`,
        );
      }
    }

    if (rec.towsStrategyId) {
      if (!bundle.towsMatrix || !bundle.validRefs.TOWS_STRATEGY.has(rec.towsStrategyId)) {
        throw new UnprocessableEntityException(
          `AI trả về TOWS strategy ID không hợp lệ: "${rec.towsStrategyId}".`,
        );
      }
    }

    if (!rec.factualBasis || rec.factualBasis.length === 0) {
      throw new UnprocessableEntityException(
        `Đề xuất "${rec.title}" phải có ít nhất một căn cứ FACT với nguồn tham chiếu hợp lệ.`,
      );
    }

    const validatedFacts: StrategyFactualBasisItem[] = rec.factualBasis.map(
      (fact) => {
        if (!fact.statement?.trim() || !fact.referenceId?.trim()) {
          throw new UnprocessableEntityException(
            `Mục FACT trong đề xuất "${rec.title}" thiếu nội dung hoặc referenceId.`,
          );
        }
        const allowedSet = bundle.validRefs[fact.sourceType];
        if (!allowedSet || !allowedSet.has(fact.referenceId)) {
          throw new UnprocessableEntityException(
            `Mục FACT tham chiếu nguồn không hợp lệ (${fact.sourceType}: "${fact.referenceId}").`,
          );
        }
        return {
          statement: fact.statement.trim(),
          sourceType: fact.sourceType,
          referenceId: fact.referenceId.trim(),
        };
      },
    );

    return {
      ...rec,
      swotFactorIds: uniqueFactorIds,
      factualBasis: validatedFacts,
    };
  }

  private resolveConfirmedDraftsFromSignedToken(
    dto: ConfirmRecommendationPreviewDto,
    signedRecommendations: StrategyRecommendationDraft[],
  ): StrategyRecommendationDraft[] {
    if (dto.selectedIndexes && dto.selectedIndexes.length > 0) {
      const seen = new Set<number>();
      const selected: StrategyRecommendationDraft[] = [];
      for (const idx of dto.selectedIndexes) {
        if (
          !Number.isInteger(idx) ||
          idx < 0 ||
          idx >= signedRecommendations.length
        ) {
          throw new BadRequestException(
            `Chỉ mục đề xuất selectedIndexes[${idx}] không hợp lệ.`,
          );
        }
        if (seen.has(idx)) {
          throw new BadRequestException(
            'selectedIndexes không được chứa phần tử trùng lặp.',
          );
        }
        seen.add(idx);
        selected.push(signedRecommendations[idx]);
      }
      return selected;
    }

    if (!dto.proposals || dto.proposals.length === 0) {
      throw new BadRequestException(
        'Cần cung cấp danh sách proposals hoặc selectedIndexes khớp với bản preview đã ký.',
      );
    }

    // Build a multiset of cryptographic hashes of the signed preview items
    const signedByHash = new Map<string, StrategyRecommendationDraft[]>();
    for (const rec of signedRecommendations) {
      const h = hashDraft(rec);
      const bucket = signedByHash.get(h) ?? [];
      bucket.push(rec);
      signedByHash.set(h, bucket);
    }

    const matched: StrategyRecommendationDraft[] = [];
    for (const submitted of dto.proposals) {
      const candidate: StrategyRecommendationDraft = {
        title: submitted.title,
        towsQuadrant: submitted.towsQuadrant ?? null,
        towsStrategyId: submitted.towsStrategyId ?? null,
        summary: submitted.summary,
        rationale: submitted.rationale,
        factualBasis: submitted.factualBasis,
        aiInferences: submitted.aiInferences ?? [],
        actionPlan: submitted.actionPlan ?? null,
        priority: submitted.priority ?? TowsStrategyPriority.MEDIUM,
        swotFactorIds: submitted.swotFactorIds,
      };
      const candidateHash = hashDraft(candidate);
      const bucket = signedByHash.get(candidateHash);
      if (!bucket || bucket.length === 0) {
        throw new BadRequestException(
          'Nội dung đề xuất gửi lên không khớp với bản AI preview đã được hệ thống ký. Hãy xác nhận bản preview gốc và chỉnh sửa sau thông qua API chỉnh sửa có lưu lịch sử.',
        );
      }
      // Consume from signed token so we persist strictly the signed object
      matched.push(bucket.shift()!);
    }

    return matched;
  }

  private getSigningSecret(): string {
    const secret = this.configService.get<string>('JWT_SECRET')?.trim();
    if (!secret) {
      throw new InternalServerErrorException(
        'Thiếu cấu hình JWT_SECRET để ký và xác thực AI recommendation previewToken.',
      );
    }
    return secret;
  }

  private signPreviewToken(payload: SignedPreviewTokenPayload): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
      'base64url',
    );
    const sig = createHmac('sha256', this.getSigningSecret())
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  private verifyPreviewToken(token: string): SignedPreviewTokenPayload {
    const parts = token.split('.');
    if (parts.length !== 2) {
      throw new BadRequestException('previewToken không đúng định dạng.');
    }
    const [encoded, providedSig] = parts;
    const expectedSig = createHmac('sha256', this.getSigningSecret())
      .update(encoded)
      .digest('base64url');

    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new BadRequestException('previewToken không hợp lệ hoặc đã bị thay đổi.');
    }

    try {
      const parsed = JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8'),
      ) as SignedPreviewTokenPayload;
      if (
        !parsed.previewId ||
        !parsed.swotAnalysisId ||
        !parsed.contextHash ||
        !parsed.recommendationsHash ||
        !Array.isArray(parsed.recommendations) ||
        parsed.recommendations.length === 0
      ) {
        throw new Error('incomplete');
      }
      return parsed;
    } catch {
      throw new BadRequestException('Không thể giải mã previewToken.');
    }
  }
}
