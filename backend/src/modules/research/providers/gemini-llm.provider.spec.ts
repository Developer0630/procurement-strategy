import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SwotScope } from '../../strategy/entities/swot.enums';
import { GeminiLlmProvider } from './gemini-llm.provider';
import { ProviderError } from './provider-error';

describe('GeminiLlmProvider', () => {
  const secretKey = 'server-only-gemini-key';
  const createConfig = (overrides: Record<string, unknown> = {}) =>
    ({
      get: jest.fn((key: string) => {
        const defaults: Record<string, unknown> = {
          GEMINI_API_KEY: secretKey,
          GEMINI_MODEL: 'gemini-3.8-flash',
          ...overrides,
        };
        return defaults[key];
      }),
    }) as unknown as ConfigService;

  let provider: GeminiLlmProvider;
  let fetchSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    provider = new GeminiLlmProvider(createConfig(), 0);
    fetchSpy = jest.spyOn(globalThis, 'fetch');
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    warnSpy.mockRestore();
    jest.clearAllMocks();
  });

  it('uses JSON structured output without tools and validates citation IDs later', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    suggestions: [
                      {
                        quadrant: 'OPPORTUNITIES',
                        claimType: 'INFERENCE',
                        suggestedFactor: 'Potential opportunity',
                        explanation: 'Derived from the cited source.',
                        evidenceResultIds: ['result-1'],
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
    });

    const result = await provider.synthesize({
      query: 'market question',
      results: [
        {
          resultId: 'result-1',
          origin: 'TAVILY',
          title: 'Source title',
          url: 'https://example.test',
          snippet: 'Untrusted source content',
          publisher: null,
          publishedAt: null,
        },
      ],
    });
    const [url, init] = fetchSpy.mock.calls[0];
    const request = JSON.parse(String(init.body)) as Record<string, unknown>;

    expect(url).toContain('/models/gemini-3.8-flash:generateContent');
    expect(init.headers).toMatchObject({ 'x-goog-api-key': secretKey });
    expect(request).not.toHaveProperty('tools');
    expect(request).toHaveProperty('generationConfig.responseJsonSchema');
    expect(result[0].evidenceResultIds).toEqual(['result-1']);
  });

  it('returns PROVIDER_NOT_CONFIGURED (503) without calling fetch when API key is missing', async () => {
    const unconfigured = new GeminiLlmProvider(
      createConfig({ GEMINI_API_KEY: '' }),
      0,
    );

    await expect(
      unconfigured.suggestQueries({
        scope: SwotScope.COMPANY_WIDE,
        period: '2027',
      }),
    ).rejects.toMatchObject<Partial<ProviderError>>({
      code: 'PROVIDER_NOT_CONFIGURED',
      httpStatus: 503,
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('maps 401 to PROVIDER_AUTH_FAILED (502) without retrying or leaking key', async () => {
    fetchSpy.mockResolvedValue({
      ok: false,
      status: 401,
      headers: new Headers({ 'x-request-id': 'gem-401' }),
    });

    await expect(
      provider.suggestQueries({
        scope: SwotScope.COMPANY_WIDE,
        period: '2027',
      }),
    ).rejects.toMatchObject<Partial<ProviderError>>({
      code: 'PROVIDER_AUTH_FAILED',
      httpStatus: 502,
      upstreamStatus: 401,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const logged = warnSpy.mock.calls.map(([msg]) => String(msg)).join('\n');
    expect(logged).not.toContain(secretKey);
  });

  it('surfaces 429 quota exhaustion without falling back or retrying', async () => {
    fetchSpy.mockResolvedValue({
      ok: false,
      status: 429,
      headers: new Headers(),
    });

    await expect(
      provider.suggestQueries({
        scope: SwotScope.COMPANY_WIDE,
        period: '2027',
      }),
    ).rejects.toMatchObject<Partial<ProviderError>>({
      code: 'PROVIDER_QUOTA_EXCEEDED',
      httpStatus: 429,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('retries 500 errors up to 3 attempts then maps to PROVIDER_UPSTREAM_ERROR (502)', async () => {
    fetchSpy.mockResolvedValue({
      ok: false,
      status: 500,
      headers: new Headers(),
    });

    await expect(
      provider.suggestQueries({
        scope: SwotScope.COMPANY_WIDE,
        period: '2027',
      }),
    ).rejects.toMatchObject<Partial<ProviderError>>({
      code: 'PROVIDER_UPSTREAM_ERROR',
      httpStatus: 502,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });
});
