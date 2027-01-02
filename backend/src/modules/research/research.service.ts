import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import {
  DataSource,
  EntityManager,
  In,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ProcurementItem } from '../master-data/entities/procurement-item.entity';
import { Source } from '../strategy/entities/source.entity';
import { SwotQuadrant, SwotScope, SourceType } from '../strategy/entities/swot.enums';
import { StrategyService } from '../strategy/strategy.service';
import { ResearchResult } from './entities/research-result.entity';
import { ResearchRun } from './entities/research-run.entity';
import { ResearchSuggestion } from './entities/research-suggestion.entity';
import { ResearchSuggestionEvidence } from './entities/research-suggestion-evidence.entity';
import {
  ResearchClaimType,
  ResearchResultOrigin,
  ResearchReviewStatus,
  ResearchRunStatus,
} from './research.enums';
import {
  CreateManualResearchSourceDto,
  CreateResearchRunDto,
  ResearchDecisionDto,
  ResearchHistoryQueryDto,
  ReviewResearchSuggestionsDto,
  SaveResearchSourcesDto,
  SuggestResearchQueriesDto,
  SynthesizeResearchDto,
} from './dto/research.dto';
import { canonicalizeResearchUrl, researchUrlFingerprint } from './canonical-url';
import { LLM_PROVIDER, LlmProvider } from './providers/llm-provider.interface';
import { ProviderError } from './providers/provider-error';
import { SEARCH_PROVIDER, SearchProvider } from './providers/search-provider.interface';

const MAX_RUN_RESULTS = 10;
const MAX_UPLOAD_BYTES = 128 * 1024;
const MAX_UPLOAD_CHARACTERS = 50_000;
const STALE_OPERATION_MS = 2 * 60 * 1000;
const LOGGER = new Logger('ResearchService');

interface ResearchOperation {
  run: ResearchRun;
  previousStatus: ResearchRunStatus;
  previousProviderErrorCode?: string | null;
  previousLlmErrorCode?: string | null;
}

function isUniqueConstraintViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = error.driverError;
  if (typeof driverError !== 'object' || driverError === null) return false;
  const code = 'code' in driverError ? driverError.code : undefined;
  const errno = 'errno' in driverError ? driverError.errno : undefined;
  return code === '23505' || code === 'ER_DUP_ENTRY' || errno === 1062;
}

function normalizeDate(value?: string): string | null {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException('publicationDate phải dùng định dạng YYYY-MM-DD.');
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException('publicationDate không phải ngày hợp lệ.');
  }
  return value;
}

@Injectable()
export class ResearchService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(ResearchRun)
    private readonly runRepository: Repository<ResearchRun>,
    @InjectRepository(ResearchResult)
    private readonly resultRepository: Repository<ResearchResult>,
    @InjectRepository(ResearchSuggestion)
    private readonly suggestionRepository: Repository<ResearchSuggestion>,
    @InjectRepository(ProcurementItem)
    private readonly itemRepository: Repository<ProcurementItem>,
    @Inject(SEARCH_PROVIDER)
    private readonly searchProvider: SearchProvider,
    @Inject(LLM_PROVIDER)
    private readonly llmProvider: LlmProvider,
    private readonly configService: ConfigService,
    private readonly strategyService: StrategyService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async createRun(dto: CreateResearchRunDto, userId?: string) {
    if (!userId) throw new ForbiddenException('Không xác định được người dùng đã đăng nhập.');
    const query = dto.query.trim();
    if (!query) throw new BadRequestException('query không được để trống.');
    const period = dto.period.trim();
    if (!period) throw new BadRequestException('period không được để trống.');
    if (dto.scope === SwotScope.PRODUCT && !dto.itemId) {
      throw new BadRequestException('itemId là bắt buộc với scope PRODUCT.');
    }
    if (dto.scope === SwotScope.COMPANY_WIDE && dto.itemId) {
      throw new BadRequestException('Không chấp nhận itemId với scope COMPANY_WIDE.');
    }
    if (dto.scope === SwotScope.PRODUCT) {
      const item = await this.itemRepository.findOne({ where: { id: dto.itemId } });
      if (!item) throw new NotFoundException('Không tìm thấy sản phẩm được chọn.');
    }

    return this.runRepository.save(
      this.runRepository.create({
        query,
        scope: dto.scope,
        itemId: dto.scope === SwotScope.PRODUCT ? dto.itemId : null,
        period,
        requestedFilters: dto.filters ? { ...dto.filters } : {},
        status: ResearchRunStatus.CREATED,
        searchProvider: 'TAVILY',
        createdBy: userId,
      }),
    );
  }

  async findRuns(query: ResearchHistoryQueryDto, userId?: string) {
    if (!userId) throw new ForbiddenException('Không xác định được người dùng đã đăng nhập.');
    return this.runRepository.find({
      where: { createdBy: userId },
      order: { createdAt: 'DESC' },
      take: query.limit ?? 20,
    });
  }

  async suggestQueries(dto: SuggestResearchQueriesDto, userId?: string) {
    if (!userId) throw new ForbiddenException('Không xác định được người dùng đã đăng nhập.');
    const period = dto.period.trim();
    if (!period) throw new BadRequestException('period không được để trống.');
    if (dto.scope === SwotScope.PRODUCT && !dto.itemId) {
      throw new BadRequestException('itemId là bắt buộc với scope PRODUCT.');
    }
    if (dto.scope === SwotScope.COMPANY_WIDE && dto.itemId) {
      throw new BadRequestException('Không chấp nhận itemId với scope COMPANY_WIDE.');
    }
    let item: ProcurementItem | null = null;
    if (dto.scope === SwotScope.PRODUCT) {
      item = await this.itemRepository.findOne({ where: { id: dto.itemId } });
      if (!item) throw new NotFoundException('Không tìm thấy sản phẩm được chọn.');
    }
    try {
      return {
        suggestions: await this.llmProvider.suggestQueries({
          scope: dto.scope,
          period,
        }),
        source: 'GEMINI' as const,
      };
    } catch (error) {
      if (error instanceof ProviderError) {
        LOGGER.warn(
          JSON.stringify({
            provider: error.provider ?? 'GEMINI',
            operation: 'suggestQueries',
            statusCode: error.upstreamStatus ?? error.httpStatus,
            errorCode: error.code,
            requestId: error.providerRequestId ?? null,
            fallback: 'LOCAL_FALLBACK',
          }),
        );
        return {
          suggestions: this.buildLocalQuerySuggestions(dto.scope, period, item),
          source: 'LOCAL_FALLBACK' as const,
          fallbackReason: error.code,
        };
      }
      this.throwProviderHttpError(error, 'Không thể tạo gợi ý truy vấn.');
    }
  }

  private buildLocalQuerySuggestions(
    scope: SwotScope,
    period: string,
    item: ProcurementItem | null,
  ): string[] {
    if (scope === SwotScope.PRODUCT && item?.name?.trim()) {
      const subject = item.name.trim();
      return [
        `${subject} supply chain risks and price trend ${period}`,
        `${subject} supplier market capacity and lead time ${period}`,
        `${subject} procurement cost drivers and alternatives ${period}`,
      ];
    }
    return [
      `logistics procurement market risks and freight rate trends ${period}`,
      `supply chain disruption and supplier resilience outlook ${period}`,
      `strategic sourcing cost optimization opportunities ${period}`,
    ];
  }

  async findRun(runId: string, userId?: string) {
    const run = await this.findOwnedRun(runId, userId, [
      'results',
      'suggestions',
      'suggestions.evidence',
    ]);
    return run;
  }

  async searchRun(runId: string, userId?: string) {
    if (!userId) throw new ForbiddenException('Không xác định được người dùng đã đăng nhập.');
    const operation = await this.acquireOperation(runId, userId, 'search');
    if (!operation) return this.findRun(runId, userId);
    const { run } = operation;

    try {
      const filters = (run.requestedFilters ?? {}) as { year?: number; countryCode?: string };
      const result = await this.searchProvider.search({
        query: run.query,
        ...(typeof filters.year === 'number' ? { year: filters.year } : {}),
        ...(filters.countryCode ? { countryCode: filters.countryCode } : {}),
      });
      const retrievedAt = new Date();
      const seenUrls = new Set<string>();
      const normalizedResults = result.results.slice(0, MAX_RUN_RESULTS).filter((item) => {
        const fingerprint = researchUrlFingerprint(item.url);
        if (seenUrls.has(fingerprint)) return false;
        seenUrls.add(fingerprint);
        return true;
      });

      await this.dataSource.transaction(async (manager) => {
        const lockedRun = await manager.getRepository(ResearchRun).findOne({
          where: { id: run.id, createdBy: userId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!lockedRun || lockedRun.status !== ResearchRunStatus.SEARCHING) {
          throw new ConflictException('ResearchRun không còn ở trạng thái search.');
        }
        const resultRepo = manager.getRepository(ResearchResult);
        await resultRepo.save(
          normalizedResults.map((item) => resultRepo.create({
            runId: lockedRun.id,
            origin: ResearchResultOrigin.TAVILY,
            providerResultId: item.providerResultId,
            title: item.title,
            url: canonicalizeResearchUrl(item.url),
            snippet: item.snippet,
            publisher: item.publisher,
            domain: item.domain,
            publicationDate: item.publishedAt,
            retrievedAt,
            resultFingerprint: researchUrlFingerprint(item.url),
          })),
        );
        lockedRun.status = ResearchRunStatus.SEARCHED;
        lockedRun.providerRequestId = result.providerRequestId;
        lockedRun.appliedFilters = result.appliedFilters;
        lockedRun.providerErrorCode = null;
        lockedRun.retrievedAt = retrievedAt;
        await manager.getRepository(ResearchRun).save(lockedRun);
      });
      return this.findRun(run.id, userId);
    } catch (error) {
      if (error instanceof ProviderError) {
        await this.markOperationFailed(
          run.id,
          userId,
          ResearchRunStatus.SEARCHING,
          ResearchRunStatus.SEARCH_FAILED,
          error,
        );
        this.throwProviderHttpError(error, 'Không thể thực hiện web search.');
      }
      await this.restoreOperationStatus(
        run.id,
        userId,
        ResearchRunStatus.SEARCHING,
        operation,
      );
      throw error;
    }
  }

  async addManualSource(
    runId: string,
    dto: CreateManualResearchSourceDto,
    userId?: string,
  ) {
    if (!userId) throw new ForbiddenException('Không xác định được người dùng đã đăng nhập.');
    const title = dto.title.trim();
    const excerpt = dto.excerpt.trim();
    if (!title || !excerpt) throw new BadRequestException('title và excerpt không được để trống.');
    let url: string;
    try {
      url = canonicalizeResearchUrl(dto.url);
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : 'URL không hợp lệ.');
    }
    const retrievedAt = new Date();
    const resultData = {
      origin: ResearchResultOrigin.MANUAL,
      title,
      url,
      snippet: excerpt,
      publisher: dto.publisher?.trim() || null,
      domain: new URL(url).hostname,
      publicationDate: normalizeDate(dto.publicationDate),
      countryCode: dto.countryCode ?? null,
      retrievedAt,
      resultFingerprint: createHash('sha256')
        .update(`${researchUrlFingerprint(url)}\0${excerpt}`)
        .digest('hex'),
    };
    return this.withWritableRun(runId, userId, async (manager, run) => {
      const resultRepository = manager.getRepository(ResearchResult);
      return resultRepository.save(resultRepository.create({
        ...resultData,
        runId: run.id,
      }));
    });
  }

  async addTextUpload(runId: string, file: Express.Multer.File | undefined, userId?: string) {
    if (!userId) throw new ForbiddenException('Không xác định được người dùng đã đăng nhập.');
    if (!file) throw new BadRequestException('Cần chọn một file .txt.');
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('File .txt không được vượt quá 128 KiB.');
    }
    if (!/\.txt$/i.test(file.originalname) || file.mimetype !== 'text/plain') {
      throw new BadRequestException('Chỉ hỗ trợ file .txt có MIME text/plain.');
    }
    let content: string;
    try {
      content = new TextDecoder('utf-8', { fatal: true }).decode(file.buffer);
    } catch {
      throw new BadRequestException('File phải là văn bản UTF-8 hợp lệ.');
    }
    content = content.replace(/^\uFEFF/, '').trim();
    if (
      !content ||
      content.length > MAX_UPLOAD_CHARACTERS ||
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(content)
    ) {
      throw new BadRequestException('Nội dung .txt rỗng, vượt giới hạn 50.000 ký tự hoặc chứa control character.');
    }
    const fileName = file.originalname.replace(/\\/g, '/').split('/').pop()?.trim() ?? '';
    if (!fileName || fileName.length > 500) {
      throw new BadRequestException('Tên file không hợp lệ hoặc vượt giới hạn 500 ký tự.');
    }

    const resultData = {
      origin: ResearchResultOrigin.UPLOAD,
      title: fileName,
      url: null,
      snippet: content,
      publisher: null,
      domain: null,
      publicationDate: null,
      countryCode: null,
      retrievedAt: new Date(),
      resultFingerprint: createHash('sha256')
        .update(`${fileName}\0${content}`)
        .digest('hex'),
    };
    return this.withWritableRun(runId, userId, async (manager, run) => {
      const resultRepository = manager.getRepository(ResearchResult);
      return resultRepository.save(resultRepository.create({
        ...resultData,
        runId: run.id,
      }));
    });
  }

  async synthesize(
    runId: string,
    dto: SynthesizeResearchDto,
    userId?: string,
  ) {
    if (!userId) throw new ForbiddenException('Không xác định được người dùng đã đăng nhập.');
    const ids = [...new Set(dto.resultIds)];
    if (ids.length !== dto.resultIds.length) {
      throw new BadRequestException('resultIds không được trùng lặp.');
    }
    const operation = await this.acquireOperation(runId, userId, 'synthesis');
    if (!operation) return this.findRun(runId, userId);
    const { run } = operation;

    try {
      const results = await this.resultRepository.find({
        where: { runId, id: In(ids) },
      });
      if (results.length !== ids.length) {
        throw new BadRequestException('Một hoặc nhiều resultId không thuộc ResearchRun này.');
      }
      if (!dto.confirmSourceDataSharing) {
        throw new BadRequestException(
          'Cần xác nhận rõ ràng trước khi gửi nội dung các nguồn đã chọn tới Gemini.',
        );
      }
      const includesUpload = results.some((result) => result.origin === ResearchResultOrigin.UPLOAD);
      if (includesUpload && !dto.confirmUploadDataSharing) {
        throw new BadRequestException(
          'Cần xác nhận rõ ràng trước khi gửi nội dung file nội bộ tới Gemini.',
        );
      }

      const suggestions = await this.llmProvider.synthesize({
        query: run.query,
        results: results.map((result) => ({
          resultId: result.id,
          origin: result.origin,
          title: result.title,
          url: result.url ?? '',
          snippet: result.snippet.slice(0, 2500),
          publisher: result.publisher ?? null,
          publishedAt: result.publicationDate ?? null,
        })),
      });
      const selectedIds = new Set(ids);
      const normalizedSuggestions = suggestions.slice(0, 20).map((suggestion) => {
        const evidenceIds = [...new Set(suggestion.evidenceResultIds)];
        if (evidenceIds.some((id) => !selectedIds.has(id))) {
          throw new ProviderError(
            'PROVIDER_INVALID_RESPONSE',
            502,
            'Gemini tham chiếu kết quả không thuộc request hiện tại.',
          );
        }
        const hasEvidence = evidenceIds.length > 0;
        return {
          ...suggestion,
          claimType:
            suggestion.claimType !== ResearchClaimType.UNVERIFIED && !hasEvidence
              ? ResearchClaimType.UNVERIFIED
              : suggestion.claimType,
          evidenceResultIds: evidenceIds,
        };
      });
      const resultById = new Map(results.map((result) => [result.id, result]));
      await this.dataSource.transaction(async (manager) => {
        const runRepo = manager.getRepository(ResearchRun);
        const lockedRun = await runRepo.findOne({
          where: { id: run.id, createdBy: userId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!lockedRun || lockedRun.status !== ResearchRunStatus.SYNTHESIZING) {
          throw new ConflictException('ResearchRun không còn ở trạng thái synthesis.');
        }
        const suggestionRepo = manager.getRepository(ResearchSuggestion);
        const evidenceRepo = manager.getRepository(ResearchSuggestionEvidence);
        for (const [index, suggestion] of normalizedSuggestions.entries()) {
          const row = await suggestionRepo.save(
            suggestionRepo.create({
              runId: lockedRun.id,
              quadrant: suggestion.quadrant as SwotQuadrant,
              claimType: suggestion.claimType,
              suggestedFactor: suggestion.suggestedFactor.trim(),
              explanation: suggestion.explanation.trim(),
              reviewStatus: ResearchReviewStatus.PENDING,
              sortOrder: index,
            }),
          );
          const evidence = suggestion.evidenceResultIds.map((resultId) => {
            const result = resultById.get(resultId);
            if (!result) {
              throw new ProviderError(
                'PROVIDER_INVALID_RESPONSE',
                502,
                'Gemini citation không thể xác thực.',
              );
            }
            return evidenceRepo.create({
              suggestionId: row.id,
              resultId,
              excerpt: result.snippet,
            });
          });
          if (evidence.length) await evidenceRepo.save(evidence);
        }
        lockedRun.status = ResearchRunStatus.SYNTHESIZED;
        lockedRun.llmProvider = 'GEMINI';
        lockedRun.llmModel = this.configService.get<string>('GEMINI_MODEL') ?? null;
        lockedRun.llmErrorCode = null;
        lockedRun.synthesisResultIds = ids;
        await runRepo.save(lockedRun);
      });

      return {
        runId,
        status: ResearchRunStatus.SYNTHESIZED,
        suggestions: await this.suggestionRepository.find({
          where: { runId },
          relations: ['evidence'],
          order: { sortOrder: 'ASC' },
        }),
      };
    } catch (error) {
      if (error instanceof ProviderError) {
        await this.markOperationFailed(
          run.id,
          userId,
          ResearchRunStatus.SYNTHESIZING,
          ResearchRunStatus.SYNTHESIS_FAILED,
          error,
        );
        this.throwProviderHttpError(error, 'Không thể tổng hợp kết quả nghiên cứu.');
      }
      await this.restoreOperationStatus(
        run.id,
        userId,
        ResearchRunStatus.SYNTHESIZING,
        operation,
      );
      throw error;
    }
  }

  async reviewSuggestions(
    runId: string,
    dto: ReviewResearchSuggestionsDto,
    userId?: string,
  ) {
    if (!userId) throw new ForbiddenException('Không xác định được người dùng đã đăng nhập.');
    const decisionIds = dto.decisions.map((decision) => decision.suggestionId);
    if (new Set(decisionIds).size !== decisionIds.length) {
      throw new BadRequestException('Mỗi suggestion chỉ được review một lần trong request.');
    }
    await this.dataSource.transaction(async (manager) => {
      const run = await manager.getRepository(ResearchRun).findOne({
        where: { id: runId, createdBy: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!run) throw new NotFoundException('Không tìm thấy ResearchRun.');
      if (run.status !== ResearchRunStatus.SYNTHESIZED || run.outputSwotId) {
        throw new ConflictException('ResearchRun chưa sẵn sàng để review hoặc đã được import.');
      }
      const suggestions = await manager.getRepository(ResearchSuggestion).find({
        where: { runId, id: In(decisionIds) },
        relations: ['evidence'],
      });
      if (suggestions.length !== decisionIds.length) {
        throw new BadRequestException('Suggestion không thuộc ResearchRun này.');
      }
      const suggestionMap = new Map(suggestions.map((suggestion) => [suggestion.id, suggestion]));
      for (const decision of dto.decisions) {
        this.applyDecision(
          suggestionMap.get(decision.suggestionId)!,
          decision,
          userId,
        );
      }
      await manager.getRepository(ResearchSuggestion).save([...suggestionMap.values()]);
    });
    return this.findRun(runId, userId);
  }

  async saveSelectedSources(
    runId: string,
    dto: SaveResearchSourcesDto,
    userId?: string,
  ) {
    if (!userId) throw new ForbiddenException('Không xác định được người dùng đã đăng nhập.');
    const ids = [...new Set(dto.resultIds)];
    if (ids.length !== dto.resultIds.length) {
      throw new BadRequestException('resultIds không được trùng lặp.');
    }
    const save = () =>
      this.dataSource.transaction(async (manager) => {
        const run = await manager.getRepository(ResearchRun).findOne({
          where: { id: runId, createdBy: userId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!run) throw new NotFoundException('Không tìm thấy ResearchRun.');
        const results = await manager.getRepository(ResearchResult).find({
          where: { runId, id: In(ids) },
        });
        if (results.length !== ids.length) {
          throw new BadRequestException('Một hoặc nhiều resultId không thuộc ResearchRun này.');
        }
        const sources: Source[] = [];
        for (const result of results) {
          sources.push(await this.getOrCreateSource(manager, result, userId));
        }
        return sources;
      });

    let sources: Source[];
    try {
      sources = await save();
    } catch (error) {
      if (!isUniqueConstraintViolation(error)) throw error;
      sources = await save();
    }
    await this.auditLogsService.log({
      userId,
      action: 'SAVE_RESEARCH_SOURCES',
      entityType: 'RESEARCH_RUN',
      entityId: runId,
      details: { resultCount: ids.length, sourceIds: sources.map((source) => source.id) },
    });
    return sources;
  }

  async importReviewedSwot(runId: string, userId?: string) {
    if (!userId) throw new ForbiddenException('Không xác định được người dùng đã đăng nhập.');
    const initialRun = await this.findOwnedRun(runId, userId);
    if (initialRun.outputSwotId) {
      return {
        runId,
        reportId: initialRun.outputSwotId,
        scope: initialRun.scope,
        itemId: initialRun.itemId ?? null,
        period: initialRun.period,
        alreadyImported: true,
      };
    }
    if (initialRun.status !== ResearchRunStatus.SYNTHESIZED) {
      throw new ConflictException('Chỉ ResearchRun đã tổng hợp mới có thể import vào SWOT.');
    }
    const draft = await this.strategyService.buildResearchSwotDraft(
      initialRun.scope,
      initialRun.period,
      initialRun.itemId ?? undefined,
    );

    const persist = () =>
      this.dataSource.transaction(async (manager) => {
        const runRepo = manager.getRepository(ResearchRun);
        const run = await runRepo.findOne({
          where: { id: runId, createdBy: userId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!run) throw new NotFoundException('Không tìm thấy ResearchRun.');
        if (run.outputSwotId) {
          return { reportId: run.outputSwotId, alreadyImported: true };
        }
        if (run.status !== ResearchRunStatus.SYNTHESIZED) {
          throw new ConflictException('ResearchRun không còn sẵn sàng để import.');
        }

        const acceptedSuggestions = await manager.getRepository(ResearchSuggestion).find({
          where: { runId, reviewStatus: ResearchReviewStatus.ACCEPTED },
          relations: ['evidence'],
          order: { sortOrder: 'ASC' },
        });
        if (!acceptedSuggestions.length) {
          throw new BadRequestException('Cần chấp nhận ít nhất một suggestion trước khi import.');
        }

        const resultIds = [...new Set(
          acceptedSuggestions.flatMap((suggestion) => suggestion.reviewedEvidenceResultIds ?? []),
        )];
        if (!resultIds.length) {
          throw new BadRequestException('Suggestion được chấp nhận phải có evidence.');
        }
        const results = await manager.getRepository(ResearchResult).find({
          where: { runId, id: In(resultIds) },
        });
        if (results.length !== resultIds.length) {
          throw new BadRequestException('Evidence không thuộc ResearchRun này.');
        }
        const resultMap = new Map(results.map((result) => [result.id, result]));
        const sourceMap = new Map<string, Source>();
        for (const result of results) {
          sourceMap.set(result.id, await this.getOrCreateSource(manager, result, userId));
        }

        const factors = acceptedSuggestions.map((suggestion) => {
          const evidenceIds = suggestion.reviewedEvidenceResultIds ?? [];
          const allowedEvidence = new Map(
            suggestion.evidence.map((evidence) => [evidence.resultId, evidence]),
          );
          if (
            suggestion.claimType === ResearchClaimType.UNVERIFIED ||
            evidenceIds.length === 0 ||
            evidenceIds.some((id) => !allowedEvidence.has(id))
          ) {
            throw new BadRequestException('Suggestion thiếu evidence đã được review hợp lệ.');
          }
          const quadrant = suggestion.reviewedQuadrant ?? suggestion.quadrant;
          const content = suggestion.reviewedFactor?.trim();
          if (!content) throw new BadRequestException('Suggestion được chấp nhận cần nội dung.');
          return {
            quadrant,
            content,
            provenance: {
              researchRunId: run.id,
              suggestionId: suggestion.id,
              claimType: suggestion.claimType,
              searchProvider: run.searchProvider,
              llmProvider: run.llmProvider,
              llmModel: run.llmModel,
              resultIds: evidenceIds,
            },
            evidence: evidenceIds.map((resultId) => {
              const evidence = allowedEvidence.get(resultId)!;
              if (!resultMap.has(resultId)) {
                throw new BadRequestException('Evidence result không tồn tại trong ResearchRun.');
              }
              return {
                sourceId: sourceMap.get(resultId)!.id,
                excerpt: evidence.excerpt,
              };
            }),
          };
        });

        const report = await this.strategyService.persistResearchSwotVersion(
          manager,
          draft,
          factors,
          userId,
        );
        run.outputSwotId = report.id;
        await runRepo.save(run);
        return { reportId: report.id, alreadyImported: false };
      });

    let result: { reportId: string; alreadyImported: boolean };
    try {
      result = await persist();
    } catch (error) {
      if (!isUniqueConstraintViolation(error)) throw error;
      result = await persist();
    }
    if (!result.alreadyImported) {
      await this.auditLogsService.log({
        userId,
        action: 'IMPORT_RESEARCH_SWOT',
        entityType: 'SWOT_ANALYSIS',
        entityId: result.reportId,
        details: { runId, scope: initialRun.scope, itemId: initialRun.itemId, period: initialRun.period },
      });
    }
    return {
      runId,
      reportId: result.reportId,
      scope: initialRun.scope,
      itemId: initialRun.itemId ?? null,
      period: initialRun.period,
      alreadyImported: result.alreadyImported,
    };
  }

  private applyDecision(
    suggestion: ResearchSuggestion,
    decision: ResearchDecisionDto,
    userId: string,
  ) {
    if (decision.status === ResearchReviewStatus.PENDING) {
      throw new BadRequestException('Review decision phải là ACCEPTED hoặc REJECTED.');
    }
    const evidenceIds = [...new Set(decision.evidenceResultIds)];
    if (evidenceIds.length !== decision.evidenceResultIds.length) {
      throw new BadRequestException('evidenceResultIds không được trùng lặp.');
    }
    const availableIds = new Set(suggestion.evidence.map((evidence) => evidence.resultId));
    if (evidenceIds.some((id) => !availableIds.has(id))) {
      throw new BadRequestException('Evidence không thuộc suggestion này.');
    }
    if (decision.status === ResearchReviewStatus.ACCEPTED) {
      if (suggestion.claimType === ResearchClaimType.UNVERIFIED) {
        throw new BadRequestException('Không thể import claim UNVERIFIED vào SWOT.');
      }
      if (!evidenceIds.length) {
        throw new BadRequestException('Suggestion được chấp nhận phải có ít nhất một evidence.');
      }
    }

    suggestion.reviewStatus = decision.status;
    suggestion.reviewedFactor = decision.reviewedFactor?.trim() || suggestion.suggestedFactor;
    suggestion.reviewedQuadrant = decision.quadrant ?? suggestion.quadrant;
    suggestion.reviewedEvidenceResultIds = evidenceIds;
    suggestion.reviewedBy = userId;
    suggestion.reviewedAt = new Date();
  }

  private async acquireOperation(
    runId: string,
    userId: string,
    operation: 'search' | 'synthesis',
  ): Promise<ResearchOperation | null> {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(ResearchRun);
      const run = await repository.findOne({
        where: { id: runId, createdBy: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!run) throw new NotFoundException('Không tìm thấy ResearchRun.');
      const completeStatus =
        operation === 'search'
          ? [ResearchRunStatus.SEARCHED, ResearchRunStatus.SYNTHESIZED]
          : [ResearchRunStatus.SYNTHESIZED];
      if (completeStatus.includes(run.status)) return null;
      const inProgressStatus =
        operation === 'search' ? ResearchRunStatus.SEARCHING : ResearchRunStatus.SYNTHESIZING;
      if (
        run.status === inProgressStatus &&
        Date.now() - run.updatedAt.getTime() < STALE_OPERATION_MS
      ) {
        throw new ConflictException('Request Research đang được xử lý.');
      }
      const allowedStatuses =
        operation === 'search'
          ? [ResearchRunStatus.CREATED, ResearchRunStatus.SEARCH_FAILED, inProgressStatus]
          : [
            ResearchRunStatus.CREATED,
            ResearchRunStatus.SEARCHED,
            ResearchRunStatus.SEARCH_FAILED,
            ResearchRunStatus.SYNTHESIS_FAILED,
            inProgressStatus,
          ];
      if (!allowedStatuses.includes(run.status)) {
        throw new ConflictException('ResearchRun chưa sẵn sàng cho thao tác này.');
      }
      const previousStatus = run.status;
      const previousProviderErrorCode = run.providerErrorCode;
      const previousLlmErrorCode = run.llmErrorCode;
      run.status = inProgressStatus;
      if (operation === 'search') run.providerErrorCode = null;
      else run.llmErrorCode = null;
      return {
        run: await repository.save(run),
        previousStatus,
        previousProviderErrorCode,
        previousLlmErrorCode,
      };
    });
  }

  private async markOperationFailed(
    runId: string,
    userId: string,
    inProgressStatus: ResearchRunStatus.SEARCHING | ResearchRunStatus.SYNTHESIZING,
    status: ResearchRunStatus.SEARCH_FAILED | ResearchRunStatus.SYNTHESIS_FAILED,
    error?: unknown,
  ) {
    const code = error instanceof ProviderError ? error.code : 'PROVIDER_UNAVAILABLE';
    await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(ResearchRun);
      const run = await repository.findOne({
        where: { id: runId, createdBy: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!run || run.status !== inProgressStatus) return;
      run.status = status;
      if (status === ResearchRunStatus.SEARCH_FAILED) run.providerErrorCode = code;
      else run.llmErrorCode = code;
      await repository.save(run);
    });
    const provider =
      error instanceof ProviderError
        ? error.provider ?? (status === ResearchRunStatus.SEARCH_FAILED ? 'TAVILY' : 'GEMINI')
        : status === ResearchRunStatus.SEARCH_FAILED
          ? 'TAVILY'
          : 'GEMINI';
    LOGGER.warn(
      JSON.stringify({
        runId,
        provider,
        statusCode:
          error instanceof ProviderError
            ? error.upstreamStatus ?? error.httpStatus
            : 503,
        errorCode: code,
        requestId: error instanceof ProviderError ? error.providerRequestId ?? null : null,
      }),
    );
  }

  private async restoreOperationStatus(
    runId: string,
    userId: string,
    inProgressStatus: ResearchRunStatus.SEARCHING | ResearchRunStatus.SYNTHESIZING,
    operation: ResearchOperation,
  ) {
    await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(ResearchRun);
      const run = await repository.findOne({
        where: { id: runId, createdBy: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!run || run.status !== inProgressStatus) return;
      run.status = operation.previousStatus;
      run.providerErrorCode = operation.previousProviderErrorCode ?? null;
      run.llmErrorCode = operation.previousLlmErrorCode ?? null;
      await repository.save(run);
    });
  }

  private throwProviderHttpError(error: unknown, fallbackMessage: string): never {
    if (error instanceof HttpException) throw error;
    if (error instanceof ProviderError) {
      throw new HttpException(
        {
          error: error.code,
          message: error.message,
          ...(error.provider ? { provider: error.provider } : {}),
          ...(error.providerRequestId ? { requestId: error.providerRequestId } : {}),
        },
        error.httpStatus,
      );
    }
    throw new HttpException(
      { error: 'PROVIDER_UNAVAILABLE', message: fallbackMessage },
      503,
    );
  }

  private async findOwnedRun(
    runId: string,
    userId?: string,
    relations: string[] = [],
  ): Promise<ResearchRun> {
    if (!userId) throw new ForbiddenException('Không xác định được người dùng đã đăng nhập.');
    const run = await this.runRepository.findOne({
      where: { id: runId, createdBy: userId },
      relations,
    });
    if (!run) throw new NotFoundException('Không tìm thấy ResearchRun.');
    return run;
  }

  private assertCanAddResearchMaterial(run: ResearchRun) {
    if (
      run.status !== ResearchRunStatus.CREATED &&
      run.status !== ResearchRunStatus.SEARCHED &&
      run.status !== ResearchRunStatus.SEARCH_FAILED
    ) {
      throw new ConflictException('Không thể thêm nguồn sau khi synthesis đã bắt đầu.');
    }
  }

  private async withWritableRun<T>(
    runId: string,
    userId: string,
    persist: (manager: EntityManager, run: ResearchRun) => Promise<T>,
  ): Promise<T> {
    return this.dataSource.transaction(async (manager) => {
      const run = await manager.getRepository(ResearchRun).findOne({
        where: { id: runId, createdBy: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!run) throw new NotFoundException('Không tìm thấy ResearchRun.');
      this.assertCanAddResearchMaterial(run);
      return persist(manager, run);
    });
  }

  private async getOrCreateSource(
    manager: EntityManager,
    result: ResearchResult,
    userId: string,
  ): Promise<Source> {
    const sourceRepository = manager.getRepository(Source);
    if (result.sourceId) {
      const linked = await sourceRepository.findOne({
        where: { id: result.sourceId },
        withDeleted: true,
      });
      if (!linked) throw new NotFoundException('Source liên kết với kết quả không còn tồn tại.');
      if (linked.archivedAt) this.throwArchivedSourceConflict(linked.id);
      return linked;
    }

    const canonicalUrl = result.url ? canonicalizeResearchUrl(result.url) : null;
    const fingerprint = canonicalUrl ? researchUrlFingerprint(canonicalUrl) : null;
    let existing: Source | null = null;
    if (fingerprint) {
      existing = await sourceRepository.findOne({
        where: { canonicalUrlHash: fingerprint },
        withDeleted: true,
      });
    }
    if (existing?.archivedAt) this.throwArchivedSourceConflict(existing.id);
    const source = existing ?? await sourceRepository.save(
      sourceRepository.create({
        sourceType:
          result.origin === ResearchResultOrigin.UPLOAD
            ? SourceType.INTERNAL_DOCUMENT
            : SourceType.WEBSITE,
        title: result.title,
        publisher: result.publisher ?? null,
        publicationDate: result.publicationDate ?? null,
        url: canonicalUrl,
        canonicalUrlHash: fingerprint,
        referenceCode:
          result.origin === ResearchResultOrigin.UPLOAD
            ? `UPLOAD:${result.id}`.slice(0, 120)
            : null,
        capturedAt: result.retrievedAt,
        createdBy: userId,
      }),
    );
    result.sourceId = source.id;
    await manager.getRepository(ResearchResult).save(result);
    return source;
  }

  private throwArchivedSourceConflict(sourceId: string): never {
    throw new ConflictException({
      error: 'SOURCE_ARCHIVED',
      message: `URL đã thuộc Source archived (${sourceId}); hệ thống không tự khôi phục hoặc tạo bản sao.`,
    });
  }
}
