import { apiClient} from './client'; // đổi tên import nếu axios instance của bro đặt tên khác

export interface SwotAnalysis {
  id: string;
  title: string;
  period: string;
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
  metricsSnapshot?: Record<string, number> | null;
  notes?: string | null;
  createdAt: string;
}

export interface KraljicItem {
  id: string;
  itemId: string;
  period: string;
  totalSpend: number;
  impactScore: number;
  riskScore: number;
  quadrant: 'STRATEGIC' | 'LEVERAGE' | 'BOTTLENECK' | 'NON_CRITICAL';
  rationale?: string | null;
  item?: { code: string; name: string; category?: { name: string } };
}

export interface OptionCriteriaScores {
  price: number;
  quality: number;
  capacity: number;
  leadTime: number;
  logisticsCost: number;
  risk: number;
}

export interface StrategyOption {
  id: string;
  name: string;
  sourcingType: 'SINGLE_SOURCE' | 'MULTI_SOURCE' | 'DOMESTIC' | 'INTERNATIONAL' | 'HYBRID';
  itemId?: string | null;
  criteriaScores: OptionCriteriaScores;
  weights: OptionCriteriaScores;
  weightedScore: number;
  pros?: string | null;
  cons?: string | null;
  riskNotes?: string | null;
  isRecommended: boolean;
  item?: { code: string; name: string } | null;
}

export interface CreateStrategyOptionInput {
  name: string;
  sourcingType: StrategyOption['sourcingType'];
  itemId?: string;
  criteriaScores: OptionCriteriaScores;
  weights?: OptionCriteriaScores;
  pros?: string;
  cons?: string;
  riskNotes?: string;
}

export interface StrategyRecommendation {
  id: string;
  itemId?: string | null;
  period?: string | null;
  quadrant?: string | null;
  strategyTitle: string;
  strategyType: string;
  rationale: string;
  expectedBenefits: string;
  keyRisks: string;
  actionPlan?: string | null;
  status: string;
  item?: { code: string; name: string } | null;
  selectedOption?: { name: string; weightedScore: number } | null;
}

export interface GenerateRecommendationsInput {
  period: string;
  itemId?: string;
  swotAnalysisId?: string;
}

export const strategyApi = {
  getSwot: () => apiClient.get<SwotAnalysis[]>('/strategy/swot').then((r) => r.data),
  generateSwot: (payload: { title: string; period: string; notes?: string }) =>
    apiClient.post<SwotAnalysis>('/strategy/swot/generate', payload).then((r) => r.data),

  getKraljic: (period?: string) =>
    apiClient.get<KraljicItem[]>('/strategy/kraljic', { params: { period } }).then((r) => r.data),
  classifyKraljic: (period: string) =>
    apiClient.post<KraljicItem[]>('/strategy/kraljic/classify', { period }).then((r) => r.data),

  getOptions: (itemId?: string) =>
    apiClient
      .get<StrategyOption[]>('/strategy/options', { params: { itemId } })
      .then((r) => r.data),
  createOption: (payload: CreateStrategyOptionInput) =>
    apiClient.post<StrategyOption>('/strategy/options', payload).then((r) => r.data),

  getRecommendations: (itemId?: string, period?: string) =>
    apiClient
      .get<StrategyRecommendation[]>('/strategy/recommendations', { params: { itemId, period } })
      .then((r) => r.data),
  generateRecommendations: (period: string, swotAnalysisId?: string, itemId?: string) =>
    apiClient
      .post<StrategyRecommendation[]>('/strategy/recommendations/generate', {
        period,
        swotAnalysisId,
        itemId,
      })
      .then((r) => r.data),
};