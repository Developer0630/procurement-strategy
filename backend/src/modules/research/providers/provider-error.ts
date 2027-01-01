export type ProviderErrorCode =
  | 'PROVIDER_NOT_CONFIGURED'
  | 'PROVIDER_QUOTA_EXCEEDED'
  | 'PROVIDER_TIMEOUT'
  | 'PROVIDER_UNAVAILABLE'
  | 'PROVIDER_AUTH_FAILED'
  | 'PROVIDER_INVALID_RESPONSE'
  | 'PROVIDER_CONTENT_BLOCKED';

export class ProviderError extends Error {
  constructor(
    readonly code: ProviderErrorCode,
    readonly httpStatus: number,
    message: string,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}
