export type ProviderErrorCode =
  | 'PROVIDER_NOT_CONFIGURED'
  | 'PROVIDER_QUOTA_EXCEEDED'
  | 'PROVIDER_PLAN_LIMIT'
  | 'PROVIDER_TIMEOUT'
  | 'PROVIDER_UNAVAILABLE'
  | 'PROVIDER_UPSTREAM_ERROR'
  | 'PROVIDER_AUTH_FAILED'
  | 'PROVIDER_INVALID_RESPONSE'
  | 'PROVIDER_CONTENT_BLOCKED';

export interface ProviderErrorMetadata {
  provider?: string;
  upstreamStatus?: number;
  providerRequestId?: string | null;
}

export class ProviderError extends Error {
  readonly provider?: string;
  readonly upstreamStatus?: number;
  readonly providerRequestId?: string | null;

  constructor(
    readonly code: ProviderErrorCode,
    readonly httpStatus: number,
    message: string,
    metadata?: ProviderErrorMetadata,
  ) {
    super(message);
    this.name = 'ProviderError';
    this.provider = metadata?.provider;
    this.upstreamStatus = metadata?.upstreamStatus;
    this.providerRequestId = metadata?.providerRequestId ?? null;
  }
}
