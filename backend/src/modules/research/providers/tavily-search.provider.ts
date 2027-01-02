import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProviderError, ProviderErrorCode } from './provider-error';
import {
  SearchProvider,
  SearchProviderRequest,
  SearchProviderResponse,
} from './search-provider.interface';
import { RESEARCH_COUNTRIES } from '../research.enums';

const DEFAULT_TAVILY_SEARCH_URL = 'https://api.tavily.com/search';
const DEFAULT_REQUEST_TIMEOUT_MS = 12_000;
const MAX_TRANSIENT_RETRIES = 2;
const DEFAULT_RETRY_BASE_DELAY_MS = 200;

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

function extractRequestId(response: Response): string | null {
  const headerId =
    response.headers?.get?.('x-request-id') ??
    response.headers?.get?.('x-tavily-request-id') ??
    null;
  return headerId && headerId.trim() ? headerId.trim() : null;
}

@Injectable()
export class TavilySearchProvider implements SearchProvider {
  private readonly logger = new Logger(TavilySearchProvider.name);
  private readonly retryBaseDelayMs: number;

  constructor(
    private readonly configService: ConfigService,
    @Optional() retryBaseDelayMs?: number,
  ) {
    this.retryBaseDelayMs =
      typeof retryBaseDelayMs === 'number' && retryBaseDelayMs >= 0
        ? retryBaseDelayMs
        : DEFAULT_RETRY_BASE_DELAY_MS;
  }

  async search(request: SearchProviderRequest): Promise<SearchProviderResponse> {
    const apiKey = this.configService.get<string>('TAVILY_API_KEY')?.trim();
    if (!apiKey) {
      this.logProviderEvent('warn', {
        statusCode: 503,
        errorCode: 'PROVIDER_NOT_CONFIGURED',
        requestId: null,
        attempt: 0,
      });
      throw new ProviderError(
        'PROVIDER_NOT_CONFIGURED',
        503,
        'Search Provider (Tavily) chưa được cấu hình TAVILY_API_KEY.',
        { provider: 'TAVILY' },
      );
    }

    const searchUrl =
      this.configService.get<string>('TAVILY_BASE_URL')?.trim() ||
      DEFAULT_TAVILY_SEARCH_URL;
    const configuredTimeout = Number(
      this.configService.get<number | string>('TAVILY_TIMEOUT_MS'),
    );
    const timeoutMs =
      Number.isFinite(configuredTimeout) && configuredTimeout >= 1000
        ? configuredTimeout
        : DEFAULT_REQUEST_TIMEOUT_MS;

    const country = request.countryCode
      ? RESEARCH_COUNTRIES[request.countryCode]
      : undefined;
    if (request.countryCode && !country) {
      throw new ProviderError(
        'PROVIDER_INVALID_RESPONSE',
        400,
        'Quốc gia không được hỗ trợ bởi Search Provider.',
        { provider: 'TAVILY' },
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

    const { body: response, headerRequestId } = await this.postWithBackoff(
      searchUrl,
      apiKey,
      payload,
      timeoutMs,
    );
    if (!isRecord(response)) {
      this.logProviderEvent('warn', {
        statusCode: 502,
        errorCode: 'PROVIDER_INVALID_RESPONSE',
        requestId: headerRequestId,
        attempt: 1,
      });
      throw new ProviderError(
        'PROVIDER_INVALID_RESPONSE',
        502,
        'Search Provider trả về dữ liệu không hợp lệ.',
        { provider: 'TAVILY', providerRequestId: headerRequestId },
      );
    }

    const requestId =
      typeof response.request_id === 'string' && response.request_id.trim()
        ? response.request_id.trim()
        : headerRequestId;

    const rawResults = response.results;
    if (!Array.isArray(rawResults)) {
      this.logProviderEvent('warn', {
        statusCode: 502,
        errorCode: 'PROVIDER_INVALID_RESPONSE',
        requestId,
        attempt: 1,
      });
      throw new ProviderError(
        'PROVIDER_INVALID_RESPONSE',
        502,
        'Search Provider không trả về danh sách kết quả.',
        { provider: 'TAVILY', providerRequestId: requestId },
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
          { provider: 'TAVILY', providerRequestId: requestId },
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
          { provider: 'TAVILY', providerRequestId: requestId },
        );
      }
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        throw new ProviderError(
          'PROVIDER_INVALID_RESPONSE',
          502,
          'Search Provider trả về protocol URL không được hỗ trợ.',
          { provider: 'TAVILY', providerRequestId: requestId },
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
      providerRequestId: requestId,
      results,
      appliedFilters: {
        year: request.year !== undefined ? 'STRICT_PUBLISHED_DATE' : 'NOT_REQUESTED',
        country: country ? 'BOOSTED' : 'NOT_REQUESTED',
        unknownPublishedDateExcluded: request.year !== undefined,
      },
    };
  }

  private async postWithBackoff(
    url: string,
    apiKey: string,
    payload: Record<string, unknown>,
    timeoutMs: number,
  ): Promise<{ body: unknown; headerRequestId: string | null }> {
    const maxAttempts = MAX_TRANSIENT_RETRIES + 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      let response: Response;
      try {
        response = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        const isTimeout =
          error instanceof Error &&
          (error.name === 'TimeoutError' || error.name === 'AbortError');
        const errorCode: ProviderErrorCode = isTimeout
          ? 'PROVIDER_TIMEOUT'
          : 'PROVIDER_UNAVAILABLE';
        const httpStatus = isTimeout ? 504 : 503;

        this.logProviderEvent('warn', {
          statusCode: httpStatus,
          errorCode,
          requestId: null,
          attempt,
        });

        if (attempt < maxAttempts) {
          await this.sleepBackoff(attempt);
          continue;
        }
        throw new ProviderError(
          errorCode,
          httpStatus,
          isTimeout
            ? 'Search Provider hết thời gian phản hồi.'
            : 'Không thể kết nối Search Provider.',
          { provider: 'TAVILY' },
        );
      }

      const headerRequestId = extractRequestId(response);

      if (response.status === 401 || response.status === 403) {
        this.logProviderEvent('warn', {
          statusCode: response.status,
          errorCode: 'PROVIDER_AUTH_FAILED',
          requestId: headerRequestId,
          attempt,
        });
        throw new ProviderError(
          'PROVIDER_AUTH_FAILED',
          502,
          'API key của Search Provider (Tavily) thiếu hoặc không hợp lệ.',
          {
            provider: 'TAVILY',
            upstreamStatus: response.status,
            providerRequestId: headerRequestId,
          },
        );
      }

      if (response.status === 429) {
        this.logProviderEvent('warn', {
          statusCode: response.status,
          errorCode: 'PROVIDER_QUOTA_EXCEEDED',
          requestId: headerRequestId,
          attempt,
        });
        throw new ProviderError(
          'PROVIDER_QUOTA_EXCEEDED',
          429,
          'Search Provider (Tavily) đạt giới hạn tần suất (rate limit). Hãy thử lại sau.',
          {
            provider: 'TAVILY',
            upstreamStatus: response.status,
            providerRequestId: headerRequestId,
          },
        );
      }

      if (response.status === 432 || response.status === 433) {
        this.logProviderEvent('warn', {
          statusCode: response.status,
          errorCode: 'PROVIDER_PLAN_LIMIT',
          requestId: headerRequestId,
          attempt,
        });
        throw new ProviderError(
          'PROVIDER_PLAN_LIMIT',
          402,
          'Search Provider (Tavily) vượt giới hạn gói hoặc hạn mức PAYG. Hệ thống không tự chuyển sang gói trả phí.',
          {
            provider: 'TAVILY',
            upstreamStatus: response.status,
            providerRequestId: headerRequestId,
          },
        );
      }

      if (response.status >= 500) {
        this.logProviderEvent('warn', {
          statusCode: response.status,
          errorCode: 'PROVIDER_UPSTREAM_ERROR',
          requestId: headerRequestId,
          attempt,
        });
        if (attempt < maxAttempts) {
          await this.sleepBackoff(attempt);
          continue;
        }
        throw new ProviderError(
          'PROVIDER_UPSTREAM_ERROR',
          502,
          'Search Provider (Tavily) gặp lỗi hệ thống tạm thời (5xx).',
          {
            provider: 'TAVILY',
            upstreamStatus: response.status,
            providerRequestId: headerRequestId,
          },
        );
      }

      if (!response.ok) {
        this.logProviderEvent('warn', {
          statusCode: response.status,
          errorCode: 'PROVIDER_INVALID_RESPONSE',
          requestId: headerRequestId,
          attempt,
        });
        throw new ProviderError(
          'PROVIDER_INVALID_RESPONSE',
          502,
          'Search Provider không thể xử lý yêu cầu tìm kiếm.',
          {
            provider: 'TAVILY',
            upstreamStatus: response.status,
            providerRequestId: headerRequestId,
          },
        );
      }

      try {
        const body = await response.json();
        return { body, headerRequestId };
      } catch {
        this.logProviderEvent('warn', {
          statusCode: 502,
          errorCode: 'PROVIDER_INVALID_RESPONSE',
          requestId: headerRequestId,
          attempt,
        });
        throw new ProviderError(
          'PROVIDER_INVALID_RESPONSE',
          502,
          'Search Provider trả về JSON không hợp lệ.',
          {
            provider: 'TAVILY',
            upstreamStatus: response.status,
            providerRequestId: headerRequestId,
          },
        );
      }
    }

    throw new ProviderError(
      'PROVIDER_UNAVAILABLE',
      503,
      'Search Provider tạm thời không khả dụng.',
      { provider: 'TAVILY' },
    );
  }

  private async sleepBackoff(attempt: number): Promise<void> {
    if (this.retryBaseDelayMs <= 0) return;
    const delayMs = this.retryBaseDelayMs * Math.pow(2, attempt - 1);
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  private logProviderEvent(
    level: 'warn' | 'log',
    details: {
      statusCode: number;
      errorCode: ProviderErrorCode;
      requestId: string | null;
      attempt: number;
    },
  ): void {
    const payload = JSON.stringify({
      provider: 'TAVILY',
      operation: 'search',
      statusCode: details.statusCode,
      errorCode: details.errorCode,
      requestId: details.requestId,
      attempt: details.attempt,
    });
    if (level === 'warn') {
      this.logger.warn(payload);
    } else {
      this.logger.log(payload);
    }
  }
}
