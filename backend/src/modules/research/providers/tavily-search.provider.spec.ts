import { ConfigService } from '@nestjs/config';
import { ProviderError } from './provider-error';
import { TavilySearchProvider } from './tavily-search.provider';

describe('TavilySearchProvider', () => {
  const config = {
    get: jest.fn().mockReturnValue('server-only-tavily-key'),
  } as unknown as ConfigService;
  let provider: TavilySearchProvider;
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    provider = new TavilySearchProvider(config);
    fetchSpy = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    jest.clearAllMocks();
  });

  it('requests a strict published-date window and records country as a boost', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      json: async () => ({
        request_id: 'request-1',
        results: [{
          title: 'Market report',
          url: 'https://example.test/report',
          content: 'Tavily source excerpt',
          published_date: '2026-05-10',
        }],
      }),
    });

    const result = await provider.search({
      query: 'natural language procurement query',
      year: 2026,
      countryCode: 'VN',
    });
    const [, init] = fetchSpy.mock.calls[0];
    const request = JSON.parse(String(init?.body)) as Record<string, unknown>;

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://api.tavily.com/search',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer server-only-tavily-key',
        }),
      }),
    );
    expect(request).toMatchObject({
      query: 'natural language procurement query',
      topic: 'general',
      country: 'vietnam',
      start_date: '2026-01-01',
      end_date: '2026-12-31',
      include_published_date: true,
      filter_by_published_date: true,
      include_answer: false,
      include_raw_content: false,
    });
    expect(result.appliedFilters).toEqual({
      year: 'STRICT_PUBLISHED_DATE',
      country: 'BOOSTED',
      unknownPublishedDateExcluded: true,
    });
    expect(result.results[0]).toMatchObject({
      publisher: null,
      domain: 'example.test',
      publishedAt: '2026-05-10',
      providerResultId: null,
    });
  });

  it('does not invent publication dates when Tavily returns none', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      json: async () => ({
        results: [{
          title: 'Undated source',
          url: 'https://example.test/undated',
          content: 'Snippet',
          published_date: null,
        }],
      }),
    });

    const result = await provider.search({ query: 'query' });

    expect(result.results[0].publishedAt).toBeNull();
    expect(result.results[0].providerResultId).toBeNull();
  });

  it('maps quota exhaustion without retrying or switching providers', async () => {
    fetchSpy.mockResolvedValue({ ok: false, status: 429 });

    await expect(provider.search({ query: 'query' })).rejects.toMatchObject<
      Partial<ProviderError>
    >({
      code: 'PROVIDER_QUOTA_EXCEEDED',
      httpStatus: 429,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
