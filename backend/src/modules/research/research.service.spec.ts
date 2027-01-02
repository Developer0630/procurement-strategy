import { BadRequestException, ConflictException, HttpException } from '@nestjs/common';
import { ResearchResult } from './entities/research-result.entity';
import { ResearchRun } from './entities/research-run.entity';
import { ResearchSuggestion } from './entities/research-suggestion.entity';
import { ResearchSuggestionEvidence } from './entities/research-suggestion-evidence.entity';
import { ResearchClaimType, ResearchResultOrigin, ResearchRunStatus } from './research.enums';
import { ResearchService } from './research.service';
import { SwotScope } from '../strategy/entities/swot.enums';

describe('ResearchService synthesis', () => {
  const userId = 'user-1';
  const runId = 'run-1';
  const resultId = 'result-1';
  let service: ResearchService;
  let transaction: jest.Mock;
  let runRepository: {
    findOne: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
  };
  let resultRepository: {
    find: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let suggestionRepository: {
    find: jest.Mock;
    save: jest.Mock;
  };
  let llmProvider: {
    synthesize: jest.Mock;
    suggestQueries: jest.Mock;
  };
  let searchProvider: {
    search: jest.Mock;
  };
  let persistedRun: ResearchRun;
  let selectedResults: ResearchResult[];

  const makeRun = (status: ResearchRunStatus) => Object.assign(new ResearchRun(), {
    id: runId,
    query: 'market supply risks',
    scope: SwotScope.COMPANY_WIDE,
    itemId: null,
    period: '2027',
    createdBy: userId,
    status,
    updatedAt: new Date(),
    providerErrorCode: null,
    llmErrorCode: null,
  });

  const makeResult = (origin = ResearchResultOrigin.MANUAL) =>
    Object.assign(new ResearchResult(), {
      id: resultId,
      runId,
      origin,
      title: 'Source title',
      url: origin === ResearchResultOrigin.UPLOAD ? null : 'https://example.test/report',
      snippet: 'Source excerpt',
      publisher: null,
      publicationDate: null,
    });

  beforeEach(() => {
    persistedRun = makeRun(ResearchRunStatus.CREATED);
    selectedResults = [makeResult()];
    runRepository = {
      findOne: jest.fn().mockResolvedValue(persistedRun),
      save: jest.fn(),
      update: jest.fn(),
    };
    resultRepository = {
      find: jest.fn().mockImplementation(async () => selectedResults),
      create: jest.fn((result) => result),
      save: jest.fn(async (result) => result),
    };
    suggestionRepository = {
      find: jest.fn().mockResolvedValue([]),
      save: jest.fn(),
    };
    llmProvider = {
      synthesize: jest.fn().mockResolvedValue([]),
      suggestQueries: jest.fn().mockResolvedValue([
        'query 1',
        'query 2',
        'query 3',
      ]),
    };
    searchProvider = { search: jest.fn() };

    const txRunRepository = {
      findOne: jest.fn(async ({ where }: { where: { id: string; createdBy: string } }) =>
        where.id === runId && where.createdBy === userId ? persistedRun : null,
      ),
      save: jest.fn(async (run: ResearchRun) => {
        persistedRun = run;
        return run;
      }),
    };
    const txSuggestionRepository = {
      create: jest.fn((suggestion) => suggestion),
      save: jest.fn(async (suggestion) => suggestion),
    };
    const txEvidenceRepository = {
      create: jest.fn((evidence) => evidence),
      save: jest.fn(async (evidence) => evidence),
    };
    const manager = {
      getRepository: (entity: unknown) => {
        if (entity === ResearchRun) return txRunRepository;
        if (entity === ResearchResult) return resultRepository;
        if (entity === ResearchSuggestion) return txSuggestionRepository;
        if (entity === ResearchSuggestionEvidence) return txEvidenceRepository;
        throw new Error('Unexpected repository request in synthesis test.');
      },
    };
    transaction = jest.fn(async (callback: (manager: unknown) => Promise<unknown>) =>
      callback(manager),
    );

    service = new ResearchService(
      { transaction } as never,
      runRepository as never,
      resultRepository as never,
      suggestionRepository as never,
      {} as never,
      searchProvider as never,
      llmProvider as never,
      { get: jest.fn().mockReturnValue('gemini-test') } as never,
      {} as never,
      { log: jest.fn() } as never,
    );
  });

  it('allows synthesis from a CREATED run only after explicit source-content consent', async () => {
    await expect(service.synthesize(
      runId,
      {
        resultIds: [resultId],
        confirmSourceDataSharing: true,
        confirmUploadDataSharing: false,
      },
      userId,
    )).resolves.toMatchObject({
      runId,
      status: ResearchRunStatus.SYNTHESIZED,
      suggestions: [],
    });

    expect(resultRepository.find).toHaveBeenCalledWith({
      where: { runId, id: expect.anything() },
    });
    expect(llmProvider.synthesize).toHaveBeenCalledWith(expect.objectContaining({
      query: 'market supply risks',
      results: [expect.objectContaining({ resultId, origin: ResearchResultOrigin.MANUAL })],
    }));
    expect(persistedRun.status).toBe(ResearchRunStatus.SYNTHESIZED);
    expect(transaction).toHaveBeenCalledTimes(2);
  });

  it.each([
    ResearchResultOrigin.TAVILY,
    ResearchResultOrigin.MANUAL,
    ResearchResultOrigin.UPLOAD,
  ])('does not send %s content to Gemini without general source consent', async (origin) => {
    selectedResults = [makeResult(origin)];

    await expect(service.synthesize(
      runId,
      {
        resultIds: [resultId],
        confirmSourceDataSharing: false,
        confirmUploadDataSharing: origin === ResearchResultOrigin.UPLOAD,
      },
      userId,
    )).rejects.toBeInstanceOf(BadRequestException);

    expect(llmProvider.synthesize).not.toHaveBeenCalled();
    expect(persistedRun.status).toBe(ResearchRunStatus.CREATED);
  });

  it('requires separate consent before sending uploaded content to Gemini', async () => {
    selectedResults = [makeResult(ResearchResultOrigin.UPLOAD)];

    await expect(service.synthesize(
      runId,
      {
        resultIds: [resultId],
        confirmSourceDataSharing: true,
        confirmUploadDataSharing: false,
      },
      userId,
    )).rejects.toBeInstanceOf(BadRequestException);

    expect(llmProvider.synthesize).not.toHaveBeenCalled();
    expect(persistedRun.status).toBe(ResearchRunStatus.CREATED);
  });

  it('rejects result IDs outside the run before calling Gemini', async () => {
    resultRepository.find.mockResolvedValue([]);

    await expect(service.synthesize(
      runId,
      {
        resultIds: [resultId],
        confirmSourceDataSharing: true,
        confirmUploadDataSharing: false,
      },
      userId,
    )).rejects.toBeInstanceOf(BadRequestException);

    expect(llmProvider.synthesize).not.toHaveBeenCalled();
    expect(persistedRun.status).toBe(ResearchRunStatus.CREATED);
  });

  it('rejects adding a manual source after synthesis has acquired the run lock', async () => {
    let resolveSynthesis!: (suggestions: never[]) => void;
    llmProvider.synthesize.mockImplementation(() => new Promise((resolve) => {
      resolveSynthesis = resolve;
    }));
    const synthesis = service.synthesize(
      runId,
      {
        resultIds: [resultId],
        confirmSourceDataSharing: true,
        confirmUploadDataSharing: false,
      },
      userId,
    );
    await waitForProviderCall();

    await expect(service.addManualSource(
      runId,
      {
        title: 'Late source',
        url: 'https://example.test/late',
        excerpt: 'This must not be appended during synthesis.',
      },
      userId,
    )).rejects.toBeInstanceOf(ConflictException);

    resolveSynthesis([]);
    await expect(synthesis).resolves.toMatchObject({ status: ResearchRunStatus.SYNTHESIZED });
    expect(resultRepository.save).not.toHaveBeenCalled();
  });

  it('rejects uploaded source writes after synthesis has acquired the run lock', async () => {
    let resolveSynthesis!: (suggestions: never[]) => void;
    llmProvider.synthesize.mockImplementation(() => new Promise((resolve) => {
      resolveSynthesis = resolve;
    }));
    const synthesis = service.synthesize(
      runId,
      {
        resultIds: [resultId],
        confirmSourceDataSharing: true,
        confirmUploadDataSharing: false,
      },
      userId,
    );
    await waitForProviderCall();

    await expect(service.addTextUpload(runId, {
      originalname: 'internal.txt',
      mimetype: 'text/plain',
      size: Buffer.byteLength('Internal source'),
      buffer: Buffer.from('Internal source'),
    } as Express.Multer.File, userId)).rejects.toBeInstanceOf(ConflictException);

    resolveSynthesis([]);
    await expect(synthesis).resolves.toMatchObject({ status: ResearchRunStatus.SYNTHESIZED });
    expect(resultRepository.save).not.toHaveBeenCalled();
  });

  it('rejects manual source writes while search holds the run operation state', async () => {
    let resolveSearch!: (value: {
      providerRequestId: string | null;
      results: [];
      appliedFilters: {
        year: 'NOT_REQUESTED';
        country: 'NOT_REQUESTED';
        unknownPublishedDateExcluded: boolean;
      };
    }) => void;
    searchProvider.search.mockImplementation(() => new Promise((resolve) => {
      resolveSearch = resolve;
    }));
    const search = service.searchRun(runId, userId);
    await waitForProviderCall();

    await expect(service.addManualSource(
      runId,
      {
        title: 'Late source',
        url: 'https://example.test/late',
        excerpt: 'This must not be appended during search.',
      },
      userId,
    )).rejects.toBeInstanceOf(ConflictException);

    resolveSearch({
      providerRequestId: null,
      results: [],
      appliedFilters: {
        year: 'NOT_REQUESTED',
        country: 'NOT_REQUESTED',
        unknownPublishedDateExcluded: false,
      },
    });
    await expect(search).resolves.toMatchObject({ status: ResearchRunStatus.SEARCHED });
    expect(resultRepository.save).toHaveBeenCalledWith([]);
  });

  it('does not restore a stale pre-operation status over the state read under lock', async () => {
    llmProvider.synthesize.mockImplementation(async () => {
      persistedRun.status = ResearchRunStatus.SEARCHED;
      throw new Error('Unexpected synthesis failure');
    });

    await expect(service.synthesize(
      runId,
      {
        resultIds: [resultId],
        confirmSourceDataSharing: true,
        confirmUploadDataSharing: false,
      },
      userId,
    )).rejects.toThrow('Unexpected synthesis failure');

    expect(persistedRun.status).toBe(ResearchRunStatus.SEARCHED);
  });

  it('marks invalid Gemini citations failed without persisting suggestions', async () => {
    llmProvider.synthesize.mockResolvedValue([{
      quadrant: 'THREATS',
      claimType: ResearchClaimType.FACT,
      suggestedFactor: 'Unsupported claim',
      explanation: 'No source supports this claim.',
      evidenceResultIds: ['foreign-result'],
    }]);

    await expect(service.synthesize(
      runId,
      {
        resultIds: [resultId],
        confirmSourceDataSharing: true,
        confirmUploadDataSharing: false,
      },
      userId,
    )).rejects.toBeInstanceOf(HttpException);

    expect(transaction).toHaveBeenCalledTimes(2);
    expect(suggestionRepository.save).not.toHaveBeenCalled();
    expect(persistedRun.status).toBe(ResearchRunStatus.SYNTHESIS_FAILED);
    expect(persistedRun.llmErrorCode).toBe('PROVIDER_INVALID_RESPONSE');
  });

  it('rejects a blank analysis period before persisting a run', async () => {
    await expect(service.createRun({
      query: 'market supply risks',
      scope: SwotScope.COMPANY_WIDE,
      period: '   ',
    }, userId)).rejects.toBeInstanceOf(BadRequestException);

    expect(runRepository.save).not.toHaveBeenCalled();
  });

  it('returns safe local query suggestions when Gemini provider is unavailable', async () => {
    const { ProviderError } = await import('./providers/provider-error');
    llmProvider.suggestQueries.mockRejectedValue(
      new ProviderError('PROVIDER_NOT_CONFIGURED', 503, 'Gemini chưa được cấu hình.'),
    );

    const result = await service.suggestQueries(
      { scope: SwotScope.COMPANY_WIDE, period: '2027' },
      userId,
    );

    expect(result.source).toBe('LOCAL_FALLBACK');
    expect(result.fallbackReason).toBe('PROVIDER_NOT_CONFIGURED');
    expect(result.suggestions).toHaveLength(3);
    expect(result.suggestions.every((q) => q.includes('2027'))).toBe(true);
  });

  it('surfaces Tavily plan limit (402) on search without pretending search succeeded', async () => {
    const { ProviderError } = await import('./providers/provider-error');
    searchProvider.search.mockRejectedValue(
      new ProviderError(
        'PROVIDER_PLAN_LIMIT',
        402,
        'Search Provider vượt giới hạn gói.',
        { provider: 'TAVILY', upstreamStatus: 432, providerRequestId: 'req-432' },
      ),
    );

    await expect(service.searchRun(runId, userId)).rejects.toMatchObject({
      status: 402,
    });
    expect(persistedRun.status).toBe(ResearchRunStatus.SEARCH_FAILED);
    expect(persistedRun.providerErrorCode).toBe('PROVIDER_PLAN_LIMIT');
  });
});

async function waitForProviderCall(): Promise<void> {
  await new Promise<void>((resolve) => setImmediate(resolve));
}
