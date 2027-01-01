import { ConfigService } from '@nestjs/config';
import { SwotScope } from '../../strategy/entities/swot.enums';
import { GeminiLlmProvider } from './gemini-llm.provider';
import { ProviderError } from './provider-error';

describe('GeminiLlmProvider', () => {
  const config = {
    get: jest.fn((key: string) => ({
      GEMINI_API_KEY: 'server-only-gemini-key',
      GEMINI_MODEL: 'gemini-3.8-flash',
    })[key]),
  } as unknown as ConfigService;
  let provider: GeminiLlmProvider;
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    provider = new GeminiLlmProvider(config);
    fetchSpy = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    jest.clearAllMocks();
  });

  it('uses JSON structured output without tools and validates citation IDs later', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                suggestions: [{
                  quadrant: 'OPPORTUNITIES',
                  claimType: 'INFERENCE',
                  suggestedFactor: 'Potential opportunity',
                  explanation: 'Derived from the cited source.',
                  evidenceResultIds: ['result-1'],
                }],
              }),
            }],
          },
        }],
      }),
    });

    const result = await provider.synthesize({
      query: 'market question',
      results: [{
        resultId: 'result-1',
        origin: 'TAVILY',
        title: 'Source title',
        url: 'https://example.test',
        snippet: 'Untrusted source content',
        publisher: null,
        publishedAt: null,
      }],
    });
    const [url, init] = fetchSpy.mock.calls[0];
    const request = JSON.parse(String(init.body)) as Record<string, unknown>;

    expect(url).toContain('/models/gemini-3.8-flash:generateContent');
    expect(init.headers).toMatchObject({ 'x-goog-api-key': 'server-only-gemini-key' });
    expect(request).not.toHaveProperty('tools');
    expect(request).toHaveProperty('generationConfig.responseJsonSchema');
    expect(result[0].evidenceResultIds).toEqual(['result-1']);
  });

  it('surfaces quota exhaustion without falling back', async () => {
    fetchSpy.mockResolvedValue({ ok: false, status: 429 });

    await expect(provider.suggestQueries({
      scope: SwotScope.COMPANY_WIDE,
      period: '2027',
    })).rejects.toMatchObject<Partial<ProviderError>>({
      code: 'PROVIDER_QUOTA_EXCEEDED',
      httpStatus: 429,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
