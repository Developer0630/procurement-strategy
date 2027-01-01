export const SEARCH_PROVIDER = Symbol('SEARCH_PROVIDER');

export interface SearchProviderRequest {
  query: string;
  year?: number;
  countryCode?: string;
}

export interface SearchProviderResult {
  title: string;
  url: string;
  snippet: string;
  publisher: string | null;
  domain: string;
  publishedAt: string | null;
  providerResultId: string | null;
}

export interface SearchProviderResponse {
  providerRequestId: string | null;
  results: SearchProviderResult[];
  appliedFilters: {
    year: 'STRICT_PUBLISHED_DATE' | 'NOT_REQUESTED';
    country: 'BOOSTED' | 'NOT_REQUESTED';
    unknownPublishedDateExcluded: boolean;
  };
}

export interface SearchProvider {
  search(request: SearchProviderRequest): Promise<SearchProviderResponse>;
}
