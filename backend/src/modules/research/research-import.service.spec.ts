import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ResearchResult } from './entities/research-result.entity';
import { ResearchRun } from './entities/research-run.entity';
import { ResearchSuggestion } from './entities/research-suggestion.entity';
import { ResearchSuggestionEvidence } from './entities/research-suggestion-evidence.entity';
import { ResearchResultOrigin, ResearchReviewStatus, ResearchRunStatus } from './research.enums';
import { ResearchService } from './research.service';
import { researchUrlFingerprint } from './canonical-url';
import { SwotFactor } from '../strategy/entities/swot-factor.entity';
import { SwotAnalysis } from '../strategy/entities/swot-analysis.entity';
import { SwotEvidence } from '../strategy/entities/swot-evidence.entity';
import { Source } from '../strategy/entities/source.entity';
import { SwotQuadrant, SwotScope } from '../strategy/entities/swot.enums';

type FailureStage = 'source' | 'report' | 'factor' | 'evidence' | 'output';

function createHarness(failureStage?: FailureStage) {
  const userId = 'owner-1';
  const runId = 'run-1';
  const resultId = 'result-1';
  const run: ResearchRun = Object.assign(new ResearchRun(), {
    id: runId,
    query: 'supplier market risks',
    scope: SwotScope.COMPANY_WIDE,
    itemId: null,
    period: '2027',
    createdBy: userId,
    status: ResearchRunStatus.SYNTHESIZED,
    searchProvider: 'TAVILY',
    llmProvider: 'GEMINI',
    llmModel: 'gemini-test',
    outputSwotId: null,
  });
  const evidence: ResearchSuggestionEvidence = Object.assign(new ResearchSuggestionEvidence(), {
    id: 'suggestion-evidence-1',
    suggestionId: 'suggestion-1',
    resultId,
    excerpt: 'Supported source excerpt',
  });
  const suggestion: ResearchSuggestion = Object.assign(new ResearchSuggestion(), {
    id: 'suggestion-1',
    runId,
    quadrant: SwotQuadrant.THREATS,
    claimType: 'FACT',
    suggestedFactor: 'Initial factor',
    explanation: 'Source says the risk is increasing.',
    reviewStatus: ResearchReviewStatus.ACCEPTED,
    reviewedFactor: 'Reviewed factor',
    reviewedQuadrant: SwotQuadrant.THREATS,
    reviewedEvidenceResultIds: [resultId],
    sortOrder: 0,
    evidence: [evidence],
  });
  const result: ResearchResult = Object.assign(new ResearchResult(), {
    id: resultId,
    runId,
    origin: ResearchResultOrigin.TAVILY,
    title: 'Supplier report',
    url: 'https://example.test/report?utm_source=campaign',
    publisher: 'Example',
    publicationDate: null,
    retrievedAt: new Date('2027-01-01T00:00:00.000Z'),
    sourceId: null,
  });
  const state = {
    run,
    suggestions: [suggestion],
    results: [result],
    sources: [] as Array<Record<string, unknown>>,
    reports: [{ id: 'historic-report', period: '2026', scope: SwotScope.COMPANY_WIDE }] as
      Array<Record<string, unknown>>,
    factors: [] as Array<Record<string, unknown>>,
    swotEvidence: [] as Array<Record<string, unknown>>,
  };
  let nextId = 0;
  const fail = (stage: FailureStage) => {
    if (failureStage === stage) throw new Error(`injected ${stage} failure`);
  };
  const sourceRepository = {
    create: jest.fn((value) => value),
    findOne: jest.fn(async ({ where }: { where: Record<string, string> }) => {
      if (where.id) return state.sources.find((source) => source.id === where.id) ?? null;
      return state.sources.find((source) => source.canonicalUrlHash === where.canonicalUrlHash) ?? null;
    }),
    save: jest.fn(async (source: Record<string, unknown>) => {
      fail('source');
      const saved = { ...source, id: `source-${++nextId}` };
      state.sources.push(saved);
      return saved;
    }),
  };
  const resultRepository = {
    find: jest.fn(async ({ where }: { where: { runId: string; id: { _value: string[] } } }) =>
      state.results.filter((row) => row.runId === where.runId && where.id._value.includes(row.id)),
    ),
    save: jest.fn(async (value: ResearchResult | ResearchResult[]) => {
      const rows = Array.isArray(value) ? value : [value];
      return rows.map((row) => {
        const index = state.results.findIndex((existing) => existing.id === row.id);
        if (index >= 0) state.results[index] = row;
        return row;
      });
    }),
  };
  const runRepository = {
    findOne: jest.fn(async ({ where }: { where: { id: string; createdBy: string } }) =>
      state.run.id === where.id && state.run.createdBy === where.createdBy ? state.run : null,
    ),
    save: jest.fn(async (value: ResearchRun) => {
      state.run = value;
      fail('output');
      return value;
    }),
  };
  const suggestionRepository = {
    find: jest.fn(async ({ where }: { where: { runId: string } }) =>
      state.suggestions.filter((row) =>
        row.runId === where.runId && row.reviewStatus === ResearchReviewStatus.ACCEPTED,
      ),
    ),
  };
  const reportRepository = {
    create: jest.fn((value) => value),
    save: jest.fn(async (value: Record<string, unknown>) => {
      const report = { ...value, id: `report-${++nextId}` };
      state.reports.push(report);
      fail('report');
      return report;
    }),
  };
  const factorRepository = {
    create: jest.fn((value) => value),
    save: jest.fn(async (value: Record<string, unknown> | Array<Record<string, unknown>>) => {
      const rows = (Array.isArray(value) ? value : [value]).map((factor) => ({
        ...factor,
        id: `factor-${++nextId}`,
      }));
      state.factors.push(...rows);
      fail('factor');
      return Array.isArray(value) ? rows : rows[0];
    }),
  };
  const swotEvidenceRepository = {
    create: jest.fn((value) => value),
    save: jest.fn(async (value: Array<Record<string, unknown>>) => {
      state.swotEvidence.push(...value.map((row) => ({ ...row, id: `swot-evidence-${++nextId}` })));
      fail('evidence');
      return value;
    }),
  };
  const manager = {
    getRepository: (entity: unknown) => {
      if (entity === ResearchRun) return runRepository;
      if (entity === ResearchSuggestion) return suggestionRepository;
      if (entity === ResearchResult) return resultRepository;
      if (entity === Source) return sourceRepository;
      if (entity === SwotAnalysis) return reportRepository;
      if (entity === SwotFactor) return factorRepository;
      if (entity === SwotEvidence) return swotEvidenceRepository;
      throw new Error('Unexpected repository request in import test.');
    },
  };
  let transactionTail = Promise.resolve();
  const transaction = jest.fn(async (callback: (manager: unknown) => Promise<unknown>) => {
    const previous = transactionTail;
    let release!: () => void;
    transactionTail = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    const before = {
      run: { ...state.run },
      results: state.results.map((row) => ({ ...row })),
      sources: [...state.sources],
      reports: [...state.reports],
      factors: [...state.factors],
      swotEvidence: [...state.swotEvidence],
    };
    try {
      return await callback(manager);
    } catch (error) {
      state.run = Object.assign(new ResearchRun(), before.run);
      state.results = before.results as ResearchResult[];
      state.sources = before.sources;
      state.reports = before.reports;
      state.factors = before.factors;
      state.swotEvidence = before.swotEvidence;
      throw error;
    } finally {
      release();
    }
  });
  const strategyService = {
    buildResearchSwotDraft: jest.fn(async (scope, period, itemId) => ({
      title: 'New Research SWOT',
      scope,
      period,
      itemId: itemId ?? null,
      strengths: [],
      weaknesses: [],
      opportunities: [],
      threats: [],
      metricsSnapshot: null,
      factors: [],
    })),
    persistResearchSwotVersion: jest.fn(async (txManager, draft, factors, actorId) => {
      const report = await txManager.getRepository(SwotAnalysis).save({
        ...draft,
        createdBy: actorId,
      });
      for (const factor of factors) {
        const savedFactor = await txManager.getRepository(SwotFactor).save({
          ...factor,
          swotAnalysisId: report.id,
          createdBy: actorId,
        });
        await txManager.getRepository(SwotEvidence).save(
          factor.evidence.map((entry: { sourceId: string; excerpt: string }) => ({
            ...entry,
            factorId: savedFactor.id,
            createdBy: actorId,
          })),
        );
      }
      return report;
    }),
  };
  const auditLogsService = { log: jest.fn().mockResolvedValue(undefined) };
  const service = new ResearchService(
    { transaction } as never,
    runRepository as never,
    resultRepository as never,
    suggestionRepository as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    strategyService as never,
    auditLogsService as never,
  );

  return {
    service,
    state,
    transaction,
    strategyService,
    auditLogsService,
    sourceRepository,
    runRepository,
    userId,
    runId,
    resultId,
  };
}

describe('ResearchService SWOT import', () => {
  it('creates a new version from accepted, evidenced suggestions using stored run scope', async () => {
    const harness = createHarness();
    await expect(
      harness.service.importReviewedSwot(harness.runId, harness.userId),
    ).resolves.toMatchObject({
      runId: harness.runId,
      reportId: 'report-2',
      scope: SwotScope.COMPANY_WIDE,
      itemId: null,
      period: '2027',
      alreadyImported: false,
    });

    expect(harness.strategyService.buildResearchSwotDraft).toHaveBeenCalledWith(
      SwotScope.COMPANY_WIDE,
      '2027',
      undefined,
    );
    expect(harness.state.reports).toHaveLength(2);
    expect(harness.state.reports[0]).toMatchObject({ id: 'historic-report', period: '2026' });
    expect(harness.state.factors).toHaveLength(1);
    expect(harness.state.swotEvidence).toHaveLength(1);
    expect(harness.state.run.outputSwotId).toBe('report-2');
    expect(harness.state.results[0].sourceId).toBe('source-1');
    expect(harness.auditLogsService.log).toHaveBeenCalledTimes(1);
  });

  it('rejects an accepted suggestion from another run without creating source or SWOT data', async () => {
    const harness = createHarness();
    harness.state.suggestions[0].runId = 'foreign-run';

    await expect(
      harness.service.importReviewedSwot(harness.runId, harness.userId),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(harness.state.sources).toHaveLength(0);
    expect(harness.state.reports).toHaveLength(1);
    expect(harness.auditLogsService.log).not.toHaveBeenCalled();
  });

  it('rejects evidence not linked to the accepted suggestion', async () => {
    const harness = createHarness();
    harness.state.suggestions[0].evidence = [];

    await expect(
      harness.service.importReviewedSwot(harness.runId, harness.userId),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(harness.state.sources).toHaveLength(0);
    expect(harness.state.reports).toHaveLength(1);
  });

  it('uses the persisted PRODUCT item and period rather than client-selected scope data', async () => {
    const harness = createHarness();
    harness.state.run.scope = SwotScope.PRODUCT;
    harness.state.run.itemId = 'stored-item';
    harness.state.run.period = '2027-Q2';

    await harness.service.importReviewedSwot(harness.runId, harness.userId);

    expect(harness.strategyService.buildResearchSwotDraft).toHaveBeenCalledWith(
      SwotScope.PRODUCT,
      '2027-Q2',
      'stored-item',
    );
    expect(harness.state.reports[1]).toMatchObject({
      scope: SwotScope.PRODUCT,
      period: '2027-Q2',
      itemId: 'stored-item',
    });
  });

  it('rejects another owner before returning import history', async () => {
    const harness = createHarness();

    await expect(
      harness.service.importReviewedSwot(harness.runId, 'other-user'),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(harness.state.sources).toHaveLength(0);
    expect(harness.strategyService.persistResearchSwotVersion).not.toHaveBeenCalled();
  });

  it('reuses an existing canonical source and reports an archived source conflict', async () => {
    const dedupeHarness = createHarness();
    dedupeHarness.state.sources.push({
      id: 'existing-source',
      canonicalUrlHash: researchUrlFingerprint('https://example.test/report'),
      archivedAt: null,
    });
    await dedupeHarness.service.importReviewedSwot(dedupeHarness.runId, dedupeHarness.userId);
    expect(dedupeHarness.state.sources).toHaveLength(1);
    expect(dedupeHarness.state.results[0].sourceId).toBe('existing-source');
    expect(dedupeHarness.sourceRepository.save).not.toHaveBeenCalled();

    const archivedHarness = createHarness();
    archivedHarness.state.sources.push({
      id: 'archived-source',
      canonicalUrlHash: researchUrlFingerprint('https://example.test/report'),
      archivedAt: new Date(),
    });
    await expect(
      archivedHarness.service.importReviewedSwot(
        archivedHarness.runId,
        archivedHarness.userId,
      ),
    ).rejects.toMatchObject({
      constructor: ConflictException,
      response: expect.objectContaining({ error: 'SOURCE_ARCHIVED' }),
    });
    expect(archivedHarness.state.reports).toHaveLength(1);
    expect(archivedHarness.state.run.outputSwotId).toBeNull();
  });

  it.each(['source', 'report', 'factor', 'evidence', 'output'] as const)(
    'rolls back Source, SWOT, evidence, and run changes when %s persistence fails',
    async (failureStage) => {
      const harness = createHarness(failureStage);

      await expect(
        harness.service.importReviewedSwot(harness.runId, harness.userId),
      ).rejects.toThrow(`injected ${failureStage} failure`);

      expect(harness.state.sources).toHaveLength(0);
      expect(harness.state.reports).toHaveLength(1);
      expect(harness.state.factors).toHaveLength(0);
      expect(harness.state.swotEvidence).toHaveLength(0);
      expect(harness.state.results[0].sourceId).toBeNull();
      expect(harness.state.run.outputSwotId).toBeNull();
      expect(harness.auditLogsService.log).not.toHaveBeenCalled();
    },
  );

  it('serializes concurrent imports so only one SWOT version is created', async () => {
    const harness = createHarness();
    const imports = await Promise.all([
      harness.service.importReviewedSwot(harness.runId, harness.userId),
      harness.service.importReviewedSwot(harness.runId, harness.userId),
    ]);

    expect(imports.filter((result) => result.alreadyImported)).toHaveLength(1);
    expect(harness.strategyService.persistResearchSwotVersion).toHaveBeenCalledTimes(1);
    expect(harness.state.reports).toHaveLength(2);
    expect(harness.state.factors).toHaveLength(1);
    expect(harness.auditLogsService.log).toHaveBeenCalledTimes(1);
  });
});
