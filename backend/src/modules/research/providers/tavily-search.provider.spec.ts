import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProviderError } from './provider-error';
import { TavilySearchProvider } from './tavily-search.provider';

describe('TavilySearchProvider', () => {
  const secretKey = 'tvly-server-only-secret-key';
  const createConfig = (overrides: Record<string, unknown> = {}) =>
    ({
      get: jest.fn((key: string) => {
        const defaults: Record<string, unknown> = {
          TAVILY_API_KEY: secretKey,
          TAVILY_BASE_URL: 'https://api.tavily.com/search',
          TAVILY_TIMEOUT_MS: 12000,
          ...overrides,
        };
        return defaults[key];
      }),
    }) as unknown as ConfigService;

  let provider: TavilySearchProvider;
  let fetchSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    provider = new TavilySearchProvider(createConfig(), 0);
    fetchSpy = jest.spyOn(globalThis, 'fetch');
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    warnSpy.mockRestore();
    jest.clearAllMocks();
  });

  it('requests a strict published-date window and records country as a boost', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'x-request-id': 'hdr-req-1' }),
      json: async () => ({
        request_id: 'request-1',
        results: [
          {
            title: 'Market report',
            url: 'https://example.test/report',
            content: 'Tavily source excerpt',
            published_date: '2026-05-10',
          },
        ],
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
          Authorization: `Bearer ${secretKey}`,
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
      status: 200,
      headers: new Headers(),
      json: async () => ({
        results: [
          {
            title: 'Undated source',
            url: 'https://example.test/undated',
            content: 'Snippet',
            published_date: null,
          },
        ],
      }),
    });

    const result = await provider.search({ query: 'query' });

    expect(result.results[0].publishedAt).toBeNull();
    expect(result.results[0].providerResultId).toBeNull();
  });

  it('returns PROVIDER_NOT_CONFIGURED (503) without calling fetch when API key is missing', async () => {
    const unconfigured = new TavilySearchProvider(
      createConfig({ TAVILY_API_KEY: '   ' }),
      0,
    );

    await expect(unconfigured.search({ query: 'query' })).rejects.toMatchObject<
      Partial<ProviderError>
    >({
      code: 'PROVIDER_NOT_CONFIGURED',
      httpStatus: 503,
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('maps 401 to PROVIDER_AUTH_FAILED (502) without retrying and never logs API key', async () => {
    fetchSpy.mockResolvedValue({
      ok: false,
      status: 401,
      headers: new Headers({ 'x-request-id': 'tavily-req-401' }),
    });

    await expect(provider.search({ query: 'query' })).rejects.toMatchObject<
      Partial<ProviderError>
    >({
      code: 'PROVIDER_AUTH_FAILED',
      httpStatus: 502,
      upstreamStatus: 401,
      providerRequestId: 'tavily-req-401',
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const logged = warnSpy.mock.calls.map(([msg]) => String(msg)).join('\n');
    expect(logged).toContain('"provider":"TAVILY"');
    expect(logged).toContain('"statusCode":401');
    expect(logged).toContain('"errorCode":"PROVIDER_AUTH_FAILED"');
    expect(logged).toContain('"requestId":"tavily-req-401"');
    expect(logged).not.toContain(secretKey);
  });

  it('maps 429 rate limit without retrying or switching providers', async () => {
    fetchSpy.mockResolvedValue({
      ok: false,
      status: 429,
      headers: new Headers({ 'x-request-id': 'tavily-req-429' }),
    });

    await expect(provider.search({ query: 'query' })).rejects.toMatchObject<
      Partial<ProviderError>
    >({
      code: 'PROVIDER_QUOTA_EXCEEDED',
      httpStatus: 429,
      upstreamStatus: 429,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it.each([432, 433])(
    'maps %i plan/PAYG limit to PROVIDER_PLAN_LIMIT (402) without retrying',
    async (status) => {
      fetchSpy.mockResolvedValue({
        ok: false,
        status,
        headers: new Headers({ 'x-request-id': `tavily-req-${status}` }),
      });

      await expect(provider.search({ query: 'query' })).rejects.toMatchObject<
        Partial<ProviderError>
      >({
        code: 'PROVIDER_PLAN_LIMIT',
        httpStatus: 402,
        upstreamStatus: status,
        providerRequestId: `tavily-req-${status}`,
      });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    },
  );

  it('retries transient 500 errors with bounded attempts then maps to PROVIDER_UPSTREAM_ERROR (502)', async () => {
    fetchSpy.mockResolvedValue({
      ok: false,
      status: 500,
      headers: new Headers({ 'x-request-id': 'tavily-req-500' }),
    });

    await expect(provider.search({ query: 'query' })).rejects.toMatchObject<
      Partial<ProviderError>
    >({
      code: 'PROVIDER_UPSTREAM_ERROR',
      httpStatus: 502,
      upstreamStatus: 500,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('succeeds when a transient 500 recovers on retry', async () => {
    fetchSpy
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        headers: new Headers(),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          request_id: 'recovered-1',
          results: [
            {
              title: 'Recovered result',
              url: 'https://example.test/recovered',
              content: 'Valid snippet',
            },
          ],
        }),
      });

    const res = await provider.search({ query: 'query' });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(res.providerRequestId).toBe('recovered-1');
    expect(res.results).toHaveLength(1);
  });

  it('retries timeout errors then maps to PROVIDER_TIMEOUT (504)', async () => {
    const timeoutErr = new Error('The operation timed out');
    timeoutErr.name = 'TimeoutError';
    fetchSpy.mockRejectedValue(timeoutErr);

    await expect(provider.search({ query: 'query' })).rejects.toMatchObject<
      Partial<ProviderError>
    >({
      code: 'PROVIDER_TIMEOUT',
      httpStatus: 504,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('maps malformed JSON and invalid response payloads to PROVIDER_INVALID_RESPONSE (502) without retrying', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => {
        throw new SyntaxError('Unexpected token');
      },
    });

    await expect(provider.search({ query: 'query' })).rejects.toMatchObject<
      Partial<ProviderError>
    >({
      code: 'PROVIDER_INVALID_RESPONSE',
      httpStatus: 502,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => ({ results: 'not-an-array' }),
    });

    await expect(provider.search({ query: 'query' })).rejects.toMatchObject<
      Partial<ProviderError>
    >({
      code: 'PROVIDER_INVALID_RESPONSE',
      httpStatus: 502,
    });
  });
});
