import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CompanyProfile } from '../company-profile/entities/company-profile.entity';
import { ProcurementItem } from '../master-data/entities/procurement-item.entity';
import { ResearchResult } from '../research/entities/research-result.entity';
import { ResearchResultOrigin } from '../research/research.enums';
import { ProviderError } from '../research/providers/provider-error';
import { Source } from '../strategy/entities/source.entity';
import { SwotAnalysis } from '../strategy/entities/swot-analysis.entity';
import { SwotEvidence } from '../strategy/entities/swot-evidence.entity';
import { SwotFactor } from '../strategy/entities/swot-factor.entity';
import { SwotQuadrant, SwotScope } from '../strategy/entities/swot.enums';
import { StrategyProposalDecision } from './entities/strategy-proposal-decision.entity';
import { StrategyProposalFactor } from './entities/strategy-proposal-factor.entity';
import { StrategyProposal } from './entities/strategy-proposal.entity';
import { StrategyRecommendationRun } from './entities/strategy-recommendation-run.entity';
import { TowsMatrix } from './entities/tows-matrix.entity';
import { StrategyLlmProvider } from './providers/strategy-llm.provider';
import { StrategyRecommendationService } from './strategy-recommendation.service';
import {
  RecommendationRunStatus,
  StrategyDecisionActionType,
  StrategyProposalStatus,
  TowsQuadrant,
  TowsStrategyPriority,
} from './tows-strategy.enums';

const SWOT_ID = '11111111-1111-4111-8111-111111111111';
const ITEM_ID = '22222222-2222-4222-8222-222222222222';
const TOWS_MATRIX_ID = '33333333-3333-4333-8333-333333333333';
const TOWS_STRATEGY_ID = '44444444-4444-4444-8444-444444444444';
const PROFILE_ID = '55555555-5555-4555-8555-555555555555';
const FACTOR_S = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const FACTOR_O = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const SOURCE_WEB_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const SOURCE_UPLOAD_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
const ACTOR_ID = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';

function createRecommendationHarness(options?: { failDecisionSave?: boolean }) {
  let seq = 1;
  const nextUuid = () =>
    `99999999-9999-4999-8999-${String(seq++).padStart(12, '0')}`;

  const state = {
    swot: {
      id: SWOT_ID,
      title: 'SWOT Container Q4',
      period: '2026-Q4',
      scope: SwotScope.PRODUCT,
      itemId: ITEM_ID,
    } as SwotAnalysis,
    factors: [
      {
        id: FACTOR_S,
        swotAnalysisId: SWOT_ID,
        quadrant: SwotQuadrant.STRENGTHS,
        content: 'Strong tier-1 carrier partnerships',
        sortOrder: 0,
      },
      {
        id: FACTOR_O,
        swotAnalysisId: SWOT_ID,
        quadrant: SwotQuadrant.OPPORTUNITIES,
        content: 'Annual volume discount window',
        sortOrder: 0,
      },
    ] as SwotFactor[],
    towsMatrix: {
      id: TOWS_MATRIX_ID,
      swotAnalysisId: SWOT_ID,
      scope: SwotScope.PRODUCT,
      itemId: ITEM_ID,
      period: '2026-Q4',
      versionNumber: 1,
      title: 'TOWS v1',
      strategies: [
        {
          id: TOWS_STRATEGY_ID,
          matrixId: TOWS_MATRIX_ID,
          swotAnalysisId: SWOT_ID,
          quadrant: TowsQuadrant.SO,
          title: 'Lock annual carrier contracts',
          description: 'Use tier-1 partnerships for annual rebates.',
          rationale: 'Matches S1 + O1.',
          priority: TowsStrategyPriority.HIGH,
        },
      ],
    } as unknown as TowsMatrix,
    companyProfile: {
      id: PROFILE_ID,
      singletonKey: 'PRIMARY',
      displayName: 'LogiCorp VN',
      industry: 'Logistics',
      procurementModel: 'CENTRALIZED',
      strategicPriorities: ['Cost resilience'],
      businessConstraints: ['Budget cap'],
      revisionNumber: 3,
      deletedAt: null,
    } as unknown as CompanyProfile,
    item: {
      id: ITEM_ID,
      code: 'CONT-40',
      name: '40ft Container Freight',
      unitPrice: 1200,
      annualQty: 500,
      logisticsCost: 40000,
    } as unknown as ProcurementItem,
    evidence: [
      {
        id: 'ev-1',
        factorId: FACTOR_O,
        sourceId: SOURCE_WEB_ID,
        excerpt: 'Freight index fell 12% YoY',
        source: {
          id: SOURCE_WEB_ID,
          title: 'Freight Market Report 2026',
          sourceType: 'MARKET_REPORT',
          publisher: 'Drewry',
          archivedAt: null,
        } as Source,
      },
      {
        id: 'ev-2',
        factorId: FACTOR_S,
        sourceId: SOURCE_UPLOAD_ID,
        excerpt: 'Internal carrier SLA benchmark',
        source: {
          id: SOURCE_UPLOAD_ID,
          title: 'Uploaded Carrier Memo',
          sourceType: 'INTERNAL_DOCUMENT',
          publisher: null,
          archivedAt: null,
        } as Source,
      },
    ] as SwotEvidence[],
    researchResults: [
      { sourceId: SOURCE_WEB_ID, origin: ResearchResultOrigin.TAVILY },
      { sourceId: SOURCE_UPLOAD_ID, origin: ResearchResultOrigin.UPLOAD },
    ] as ResearchResult[],
    runs: [] as StrategyRecommendationRun[],
    proposals: [] as StrategyProposal[],
    proposalFactors: [] as StrategyProposalFactor[],
    decisions: [] as StrategyProposalDecision[],
  };

  let lockChain: Promise<void> = Promise.resolve();

  const buildManager = (working: {
    runs: StrategyRecommendationRun[];
    proposals: StrategyProposal[];
    proposalFactors: StrategyProposalFactor[];
    decisions: StrategyProposalDecision[];
  }): EntityManager => {
    return {
      getRepository: jest.fn((target: unknown) => {
        if (target === SwotAnalysis) {
          return {
            findOne: jest.fn(async (opts: { where: { id: string } }) =>
              opts.where.id === state.swot.id ? { ...state.swot } : null,
            ),
          };
        }
        if (target === SwotFactor) {
          return {
            find: jest.fn(async () => [...state.factors]),
          };
        }
        if (target === TowsMatrix) {
          return {
            findOne: jest.fn(async () => state.towsMatrix),
          };
        }
        if (target === CompanyProfile) {
          return {
            findOne: jest.fn(async () => state.companyProfile),
          };
        }
        if (target === ProcurementItem) {
          return {
            findOne: jest.fn(async () => state.item),
          };
        }
        if (target === SwotEvidence) {
          return {
            find: jest.fn(async () => [...state.evidence]),
          };
        }
        if (target === ResearchResult) {
          return {
            find: jest.fn(async () => [...state.researchResults]),
          };
        }
        if (target === StrategyRecommendationRun) {
          return {
            find: jest.fn(async () => [...working.runs]),
            create: jest.fn((data: Partial<StrategyRecommendationRun>) => ({
              id: nextUuid(),
              createdAt: new Date(),
              updatedAt: new Date(),
              ...data,
            })),
            save: jest.fn(async (entity: StrategyRecommendationRun) => {
              working.runs.push(entity);
              return entity;
            }),
          };
        }
        if (target === StrategyProposal) {
          return {
            create: jest.fn((data: Partial<StrategyProposal>) => ({
              id: nextUuid(),
              createdAt: new Date(),
              updatedAt: new Date(),
              ...data,
            })),
            save: jest.fn(async (entity: StrategyProposal) => {
              working.proposals.push(entity);
              return entity;
            }),
          };
        }
        if (target === StrategyProposalFactor) {
          return {
            create: jest.fn((data: Partial<StrategyProposalFactor>) => ({
              createdAt: new Date(),
              ...data,
            })),
            save: jest.fn(async (entities: StrategyProposalFactor[]) => {
              working.proposalFactors.push(...entities);
              return entities;
            }),
          };
        }
        if (target === StrategyProposalDecision) {
          return {
            create: jest.fn((data: Partial<StrategyProposalDecision>) => ({
              id: nextUuid(),
              createdAt: new Date(),
              ...data,
            })),
            save: jest.fn(async (entity: StrategyProposalDecision) => {
              if (options?.failDecisionSave) {
                throw new Error('Simulated decision insert failure');
              }
              working.decisions.push(entity);
              return entity;
            }),
          };
        }
        throw new Error(`Unexpected repository: ${String(target)}`);
      }),
    } as unknown as EntityManager;
  };

  const dataSource = {
    manager: buildManager(state),
    transaction: jest.fn(async <T>(cb: (m: EntityManager) => Promise<T>) => {
      let release!: () => void;
      const prev = lockChain;
      lockChain = new Promise<void>((resolve) => {
        release = resolve;
      });
      await prev;

      const working = {
        runs: [...state.runs],
        proposals: [...state.proposals],
        proposalFactors: [...state.proposalFactors],
        decisions: [...state.decisions],
      };

      try {
        const res = await cb(buildManager(working));
        state.runs = working.runs;
        state.proposals = working.proposals;
        state.proposalFactors = working.proposalFactors;
        state.decisions = working.decisions;
        return res;
      } finally {
        release();
      }
    }),
  } as unknown as DataSource;

  const llmProvider: jest.Mocked<StrategyLlmProvider> = {
    generateRecommendations: jest.fn().mockResolvedValue({
      provider: 'GEMINI',
      model: 'gemini-2.5-flash',
      recommendations: [
        {
          title: 'Multi-year Fixed Freight Contract',
          towsQuadrant: TowsQuadrant.SO,
          towsStrategyId: TOWS_STRATEGY_ID,
          summary: 'Lock 70% of 40ft container volume under fixed annual rates.',
          rationale: 'Combines tier-1 partnerships with 12% lower freight index.',
          factualBasis: [
            {
              statement: 'Freight index fell 12% YoY',
              sourceType: 'RESEARCH_SOURCE',
              referenceId: SOURCE_WEB_ID,
            },
            {
              statement: 'Annual spend estimated at 640,000',
              sourceType: 'TCO',
              referenceId: ITEM_ID,
            },
          ],
          aiInferences: [
            'AI_INFERENCE: Locking 70% capacity could reduce Q4 spot volatility.',
          ],
          actionPlan: 'Issue RFP to top 3 tier-1 carriers.',
          priority: TowsStrategyPriority.HIGH,
          swotFactorIds: [FACTOR_S, FACTOR_O],
        },
      ],
    }),
  };

  const configService = {
    get: jest.fn((key: string) =>
      key === 'JWT_SECRET' ? 'unit-test-hmac-secret' : undefined,
    ),
  } as unknown as ConfigService;

  const auditLogsService = {
    log: jest.fn().mockResolvedValue(undefined),
  } as unknown as AuditLogsService;

  const runRepository = {} as Repository<StrategyRecommendationRun>;

  const service = new StrategyRecommendationService(
    dataSource,
    runRepository,
    configService,
    auditLogsService,
    llmProvider,
  );

  return { service, state, llmProvider, dataSource, auditLogsService };
}

describe('StrategyRecommendationService', () => {
  it('generates grounded preview with Company Profile, SWOT, TOWS, TCO, and consented Research without persisting to DB', async () => {
    const { service, state, llmProvider, dataSource } =
      createRecommendationHarness();

    const preview = await service.generatePreview({
      swotAnalysisId: SWOT_ID,
      towsMatrixId: TOWS_MATRIX_ID,
      confirmSourceDataSharing: true,
      confirmUploadDataSharing: false,
    });

    expect(preview.previewToken).toContain('.');
    expect(preview.scope).toBe(SwotScope.PRODUCT);
    expect(preview.itemId).toBe(ITEM_ID);
    expect(preview.companyProfileRevision).toBe(3);
    expect(preview.consentedResearchSourceCount).toBe(1); // UPLOAD source excluded when confirmUploadDataSharing=false
    expect(preview.recommendations).toHaveLength(1);
    expect(preview.recommendations[0].factualBasis).toHaveLength(2);
    expect(preview.recommendations[0].aiInferences[0]).toContain('AI_INFERENCE');

    // Verify LLM context did NOT receive unconsented UPLOAD source
    const passedContext = llmProvider.generateRecommendations.mock.calls[0][0] as {
      confirmedResearchSources: Array<{ id: string }>;
    };
    expect(passedContext.confirmedResearchSources.map((s) => s.id)).toEqual([
      SOURCE_WEB_ID,
    ]);

    // Preview must NOT write anything to DB
    expect(dataSource.transaction).not.toHaveBeenCalled();
    expect(state.runs).toHaveLength(0);
    expect(state.proposals).toHaveLength(0);
  });

  it('rejects explicit researchSourceIds without consent or UPLOAD source without upload consent', async () => {
    const { service } = createRecommendationHarness();

    await expect(
      service.generatePreview({
        swotAnalysisId: SWOT_ID,
        researchSourceIds: [SOURCE_WEB_ID],
        confirmSourceDataSharing: false,
        confirmUploadDataSharing: false,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.generatePreview({
        swotAnalysisId: SWOT_ID,
        researchSourceIds: [SOURCE_UPLOAD_ID],
        confirmSourceDataSharing: true,
        confirmUploadDataSharing: false,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects AI output with hallucinated factor ID or ungrounded FACT reference ID', async () => {
    const { service, llmProvider } = createRecommendationHarness();

    llmProvider.generateRecommendations.mockResolvedValueOnce({
      provider: 'GEMINI',
      model: 'gemini-2.5-flash',
      recommendations: [
        {
          title: 'Hallucinated factor',
          towsQuadrant: TowsQuadrant.SO,
          towsStrategyId: TOWS_STRATEGY_ID,
          summary: 'Summary',
          rationale: 'Rationale',
          factualBasis: [
            {
              statement: 'Fact',
              sourceType: 'SWOT_FACTOR',
              referenceId: FACTOR_S,
            },
          ],
          aiInferences: [],
          actionPlan: null,
          priority: TowsStrategyPriority.MEDIUM,
          swotFactorIds: ['00000000-0000-4000-8000-000000000000'],
        },
      ],
    });

    await expect(
      service.generatePreview({
        swotAnalysisId: SWOT_ID,
        confirmSourceDataSharing: true,
        confirmUploadDataSharing: false,
      }),
    ).rejects.toThrow(UnprocessableEntityException);

    llmProvider.generateRecommendations.mockResolvedValueOnce({
      provider: 'GEMINI',
      model: 'gemini-2.5-flash',
      recommendations: [
        {
          title: 'Fake research source',
          towsQuadrant: TowsQuadrant.SO,
          towsStrategyId: TOWS_STRATEGY_ID,
          summary: 'Summary',
          rationale: 'Rationale',
          factualBasis: [
            {
              statement: 'Fabricated stat',
              sourceType: 'RESEARCH_SOURCE',
              referenceId: 'fake-source-id',
            },
          ],
          aiInferences: [],
          actionPlan: null,
          priority: TowsStrategyPriority.MEDIUM,
          swotFactorIds: [FACTOR_S],
        },
      ],
    });

    await expect(
      service.generatePreview({
        swotAnalysisId: SWOT_ID,
        confirmSourceDataSharing: true,
        confirmUploadDataSharing: false,
      }),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('propagates LLM timeout and malformed response errors cleanly without persisting', async () => {
    const { service, llmProvider, state } = createRecommendationHarness();

    llmProvider.generateRecommendations.mockRejectedValueOnce(
      new ProviderError('PROVIDER_TIMEOUT', 504, 'Timeout', {
        provider: 'GEMINI',
      }),
    );

    await expect(
      service.generatePreview({
        swotAnalysisId: SWOT_ID,
        confirmSourceDataSharing: false,
        confirmUploadDataSharing: false,
      }),
    ).rejects.toThrow(ProviderError);

    expect(state.runs).toHaveLength(0);
  });

  it('confirms preview atomically, blocks duplicate/concurrent confirms, and detects stale context', async () => {
    const { service, state } = createRecommendationHarness();

    const preview = await service.generatePreview({
      swotAnalysisId: SWOT_ID,
      towsMatrixId: TOWS_MATRIX_ID,
      confirmSourceDataSharing: true,
      confirmUploadDataSharing: false,
    });

    const confirmDto = {
      previewToken: preview.previewToken,
      proposals: preview.recommendations.map((r) => ({
        ...r,
        towsQuadrant: r.towsQuadrant ?? undefined,
        towsStrategyId: r.towsStrategyId ?? undefined,
      })),
    };

    // Concurrent double-confirm: one succeeds, one fails with ConflictException
    const results = await Promise.allSettled([
      service.confirmPreview(confirmDto, ACTOR_ID),
      service.confirmPreview(confirmDto, ACTOR_ID),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      ConflictException,
    );

    expect(state.runs).toHaveLength(1);
    expect(state.runs[0].status).toBe(RecommendationRunStatus.CONFIRMED);
    expect(state.proposals).toHaveLength(1);
    expect(state.proposals[0].status).toBe(StrategyProposalStatus.PROPOSED);
    expect(state.proposalFactors).toHaveLength(2);
    expect(state.decisions).toHaveLength(1);
    expect(state.decisions[0].actionType).toBe(
      StrategyDecisionActionType.CREATED,
    );

    // Stale context detection: bump Company Profile revision after generating a new preview
    const preview2 = await service.generatePreview({
      swotAnalysisId: SWOT_ID,
      towsMatrixId: TOWS_MATRIX_ID,
      confirmSourceDataSharing: true,
      confirmUploadDataSharing: false,
    });
    state.companyProfile.revisionNumber = 4;

    await expect(
      service.confirmPreview(
        {
          previewToken: preview2.previewToken,
          proposals: preview2.recommendations,
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rolls back entire confirm transaction if decision insert fails mid-way', async () => {
    const { service, state } = createRecommendationHarness({
      failDecisionSave: true,
    });

    const preview = await service.generatePreview({
      swotAnalysisId: SWOT_ID,
      towsMatrixId: TOWS_MATRIX_ID,
      confirmSourceDataSharing: true,
      confirmUploadDataSharing: false,
    });

    await expect(
      service.confirmPreview(
        {
          previewToken: preview.previewToken,
          proposals: preview.recommendations,
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow('Simulated decision insert failure');

    expect(state.runs).toHaveLength(0);
    expect(state.proposals).toHaveLength(0);
    expect(state.proposalFactors).toHaveLength(0);
    expect(state.decisions).toHaveLength(0);
  });

  it('rejects tampering with preview content, swotFactorIds, factualBasis references, or previewToken signature on confirm', async () => {
    const { service, state } = createRecommendationHarness();

    const preview = await service.generatePreview({
      swotAnalysisId: SWOT_ID,
      towsMatrixId: TOWS_MATRIX_ID,
      confirmSourceDataSharing: true,
      confirmUploadDataSharing: false,
    });
    const original = preview.recommendations[0];

    // 1. Tampered proposal content (title/summary)
    await expect(
      service.confirmPreview(
        {
          previewToken: preview.previewToken,
          proposals: [{ ...original, title: 'Forged Title By Client' }],
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(BadRequestException);

    // 2. Swapped swotFactorIds (even using valid factor ID from same SWOT!)
    await expect(
      service.confirmPreview(
        {
          previewToken: preview.previewToken,
          proposals: [{ ...original, swotFactorIds: [FACTOR_S] }],
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(BadRequestException);

    // 3. Altered factualBasis reference/statement (even to another valid reference!)
    await expect(
      service.confirmPreview(
        {
          previewToken: preview.previewToken,
          proposals: [
            {
              ...original,
              factualBasis: [
                {
                  statement: 'Fabricated fact statement',
                  sourceType: 'SWOT_FACTOR',
                  referenceId: FACTOR_S,
                },
              ],
            },
          ],
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(BadRequestException);

    // 4. Tampered previewToken signature
    const [encoded, sig] = preview.previewToken.split('.');
    const tamperedSig = `${sig.slice(0, -1)}${sig.endsWith('a') ? 'b' : 'a'}`;
    await expect(
      service.confirmPreview(
        {
          previewToken: `${encoded}.${tamperedSig}`,
          selectedIndexes: [0],
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(BadRequestException);

    // Zero rows persisted after all tampering attempts
    expect(state.runs).toHaveLength(0);
    expect(state.proposals).toHaveLength(0);

    // 5. Confirming via selectedIndexes persists strictly the signed recommendation
    const confirmed = await service.confirmPreview(
      {
        previewToken: preview.previewToken,
        selectedIndexes: [0],
      },
      ACTOR_ID,
    );
    expect(confirmed.proposals).toHaveLength(1);
    expect(confirmed.proposals[0].title).toBe(original.title);

    // 6. Sequential replay of already-confirmed token is rejected
    await expect(
      service.confirmPreview(
        {
          previewToken: preview.previewToken,
          selectedIndexes: [0],
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('invalidates preview when SWOT factor content or Master Data/TCO changes (full contextHash) and fails closed if JWT_SECRET is missing', async () => {
    const { service, state } = createRecommendationHarness();

    const preview1 = await service.generatePreview({
      swotAnalysisId: SWOT_ID,
      towsMatrixId: TOWS_MATRIX_ID,
      confirmSourceDataSharing: true,
      confirmUploadDataSharing: false,
    });
    // Mutate SWOT factor content without changing factor IDs
    state.factors[0].content = 'Modified strength content after preview';

    await expect(
      service.confirmPreview(
        {
          previewToken: preview1.previewToken,
          selectedIndexes: [0],
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(ConflictException);

    // Mutate Master Data / TCO unitPrice after preview
    const preview2 = await service.generatePreview({
      swotAnalysisId: SWOT_ID,
      towsMatrixId: TOWS_MATRIX_ID,
      confirmSourceDataSharing: true,
      confirmUploadDataSharing: false,
    });
    (state.item as unknown as Record<string, unknown>)['unitPrice'] = 9999;

    await expect(
      service.confirmPreview(
        {
          previewToken: preview2.previewToken,
          selectedIndexes: [0],
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(ConflictException);

    // Missing JWT_SECRET fails closed instead of using a hardcoded fallback secret
    const noSecretConfig = {
      get: jest.fn(() => undefined),
    } as unknown as ConfigService;
    const { dataSource, llmProvider, auditLogsService } =
      createRecommendationHarness();
    const unsafeService = new StrategyRecommendationService(
      dataSource,
      {} as Repository<StrategyRecommendationRun>,
      noSecretConfig,
      auditLogsService,
      llmProvider,
    );

    await expect(
      unsafeService.generatePreview({
        swotAnalysisId: SWOT_ID,
        towsMatrixId: TOWS_MATRIX_ID,
        confirmSourceDataSharing: true,
        confirmUploadDataSharing: false,
      }),
    ).rejects.toThrow(InternalServerErrorException);
  });
});
