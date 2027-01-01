import { ResearchClaimType } from '../research.enums';
import { SwotScope } from '../../strategy/entities/swot.enums';
import { SearchProviderResult } from './search-provider.interface';

export const LLM_PROVIDER = Symbol('LLM_PROVIDER');

export interface LlmSynthesisRequest {
  query: string;
  results: Array<
    Pick<SearchProviderResult, 'title' | 'url' | 'snippet' | 'publisher' | 'publishedAt'> & {
      resultId: string;
      origin: string;
    }
  >;
}

export interface LlmSuggestion {
  quadrant: 'STRENGTHS' | 'WEAKNESSES' | 'OPPORTUNITIES' | 'THREATS';
  claimType: ResearchClaimType;
  suggestedFactor: string;
  explanation: string;
  evidenceResultIds: string[];
}

export interface LlmProvider {
  synthesize(request: LlmSynthesisRequest): Promise<LlmSuggestion[]>;
  suggestQueries(request: { scope: SwotScope; period: string }): Promise<string[]>;
}
