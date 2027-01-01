import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProviderError } from './provider-error';
import {
  SearchProvider,
  SearchProviderRequest,
  SearchProviderResponse,
} from './search-provider.interface';
import { RESEARCH_COUNTRIES } from '../research.enums';

const TAVILY_SEARCH_URL = 'https://api.tavily.com/search';
const REQUEST_TIMEOUT_MS = 12_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function publishedDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? value
    : null;
}

@Injectable()
export class TavilySearchProvider implements SearchProvider {
  constructor(private readonly configService: ConfigService) {}

  async search(request: SearchProviderRequest): Promise<SearchProviderResponse> {
    const apiKey = this.configService.get<string>('TAVILY_API_KEY')?.trim();
    if (!apiKey) {
      throw new ProviderError(
        'PROVIDER_NOT_CONFIGURED',
        503,
        'Search provider chưa được cấu hình.',
      );
    }

    const country = request.countryCode
      ? RESEARCH_COUNTRIES[request.countryCode]
      : undefined;
    if (request.countryCode && !country) {
      throw new ProviderError(
        'PROVIDER_INVALID_RESPONSE',
        400,
        'Quốc gia không được hỗ trợ bởi Search Provider.',
      );
    }

    const payload = {
      query: request.query,
      search_depth: 'basic',
      max_results: 10,
      topic: 'general',
      include_answer: false,
      include_raw_content: false,
      include_published_date: request.year !== undefined,
      ...(request.year !== undefined
        ? {
            start_date: `${request.year}-01-01`,
            end_date: `${request.year}-12-31`,
            filter_by_published_date: true,
          }
        : {}),
      ...(country ? { country } : {}),
    };

    const response = await this.postWithOneTransientRetry(apiKey, payload);
    if (!isRecord(response)) {
      throw new ProviderError(
        'PROVIDER_INVALID_RESPONSE',
        502,
        'Search Provider trả về dữ liệu không hợp lệ.',
      );
    }

    const rawResults = response.results;
    if (!Array.isArray(rawResults)) {
      throw new ProviderError(
        'PROVIDER_INVALID_RESPONSE',
        502,
        'Search Provider không trả về danh sách kết quả.',
      );
    }

    const results = rawResults.map((result): SearchProviderResponse['results'][number] => {
      if (
        !isRecord(result) ||
        typeof result.title !== 'string' ||
        typeof result.url !== 'string' ||
        typeof result.content !== 'string'
      ) {
        throw new ProviderError(
          'PROVIDER_INVALID_RESPONSE',
          502,
          'Search Provider trả về kết quả thiếu title, URL hoặc snippet.',
        );
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(result.url);
      } catch {
        throw new ProviderError(
          'PROVIDER_INVALID_RESPONSE',
          502,
          'Search Provider trả về URL không hợp lệ.',
        );
      }
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        throw new ProviderError(
          'PROVIDER_INVALID_RESPONSE',
          502,
          'Search Provider trả về protocol URL không được hỗ trợ.',
        );
      }

      return {
        title: result.title,
        url: parsedUrl.toString(),
        snippet: result.content,
        publisher: typeof result.publisher === 'string' ? result.publisher : null,
        domain: parsedUrl.hostname,
        publishedAt: publishedDate(result.published_date),
        providerResultId: typeof result.id === 'string' ? result.id : null,
      };
    });

    return {
      providerRequestId:
        typeof response.request_id === 'string' ? response.request_id : null,
      results,
      appliedFilters: {
        year: request.year !== undefined ? 'STRICT_PUBLISHED_DATE' : 'NOT_REQUESTED',
        country: country ? 'BOOSTED' : 'NOT_REQUESTED',
        unknownPublishedDateExcluded: request.year !== undefined,
      },
    };
  }

  private async postWithOneTransientRetry(
    apiKey: string,
    payload: Record<string, unknown>,
  ): Promise<unknown> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      let response: Response;
      try {
        response = await fetch(TAVILY_SEARCH_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (error) {
        if (error instanceof Error && error.name === 'TimeoutError') {
          throw new ProviderError(
            'PROVIDER_TIMEOUT',
            504,
            'Search Provider hết thời gian phản hồi.',
          );
        }
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 150));
          continue;
        }
        throw new ProviderError(
          'PROVIDER_UNAVAILABLE',
          503,
          'Không thể kết nối Search Provider.',
        );
      }

      if (response.status === 429) {
        throw new ProviderError(
          'PROVIDER_QUOTA_EXCEEDED',
          429,
          'Search Provider đã hết quota hoặc đạt giới hạn request. Không tự chuyển sang provider trả phí.',
        );
      }
      if (response.status === 401 || response.status === 403) {
        throw new ProviderError(
          'PROVIDER_AUTH_FAILED',
          503,
          'Search Provider từ chối credentials đã cấu hình.',
        );
      }
      if (response.status >= 500 && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 150));
        continue;
      }
      if (!response.ok) {
        throw new ProviderError(
          'PROVIDER_UNAVAILABLE',
          502,
          'Search Provider không thể xử lý request.',
        );
      }
      try {
        return await response.json();
      } catch {
        throw new ProviderError(
          'PROVIDER_INVALID_RESPONSE',
          502,
          'Search Provider trả về JSON không hợp lệ.',
        );
      }
    }

    throw new ProviderError(
      'PROVIDER_UNAVAILABLE',
      503,
      'Search Provider tạm thời không khả dụng.',
    );
  }
}
