import { apiClient } from './client';

export type TowsQuadrant = 'SO' | 'WO' | 'ST' | 'WT';
export type TowsStrategyPriority = 'HIGH' | 'MEDIUM' | 'LOW';
export type StrategyProposalStatus =
  | 'PROPOSED'
  | 'UNDER_REVIEW'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'REVISED';

export type FactualBasisSourceType =
  | 'SWOT_FACTOR'
  | 'TOWS_STRATEGY'
  | 'COMPANY_PROFILE'
  | 'TCO'
  | 'MASTER_DATA'
  | 'RESEARCH_SOURCE';

export interface StrategyFactualBasisItem {
  statement: string;
  sourceType: FactualBasisSourceType;
  referenceId: string;
}

export interface StrategyRecommendationDraft {
  title: string;
  towsQuadrant: TowsQuadrant | null;
  towsStrategyId: string | null;
  summary: string;
  rationale: string;
  factualBasis: StrategyFactualBasisItem[];
  aiInferences: string[];
  actionPlan: string | null;
  priority: TowsStrategyPriority;
  swotFactorIds: string[];
}

export interface StrategyRecommendationPreview {
  previewToken: string;
  previewId: string;
  expiresAt: string;
  swotAnalysisId: string;
  towsMatrixId: string | null;
  scope: 'COMPANY_WIDE' | 'PRODUCT';
  itemId: string | null;
  period: string;
  companyProfileRevision: number | null;
  llmProvider: string;
  llmModel: string;
  consentedResearchSourceCount: number;
  recommendations: StrategyRecommendationDraft[];
}

export interface TowsStrategyItem {
  id: string;
  matrixId: string;
  swotAnalysisId: string;
  quadrant: TowsQuadrant;
  title: string;
  description: string;
  rationale: string;
  priority: TowsStrategyPriority;
  sortOrder: number;
}

export interface TowsMatrixItem {
  id: string;
  swotAnalysisId: string;
  scope: 'COMPANY_WIDE' | 'PRODUCT';
  itemId: string | null;
  period: string;
  versionNumber: number;
  title: string;
  notes?: string | null;
  strategies: TowsStrategyItem[];
  createdAt: string;
}

export interface StrategyProposalDecisionItem {
  id: string;
  proposalId: string;
  previousStatus: StrategyProposalStatus | null;
  newStatus: StrategyProposalStatus;
  actionType: string;
  comment?: string | null;
  actorId: string;
  createdAt: string;
}

export interface StrategyProposalItem {
  id: string;
  recommendationRunId?: string | null;
  swotAnalysisId: string;
  towsMatrixId?: string | null;
  towsStrategyId?: string | null;
  scope: 'COMPANY_WIDE' | 'PRODUCT';
  itemId?: string | null;
  period: string;
  title: string;
  towsQuadrant?: TowsQuadrant | null;
  summary: string;
  rationale: string;
  factualBasis: StrategyFactualBasisItem[];
  aiInferences: string[];
  actionPlan?: string | null;
  priority: TowsStrategyPriority;
  suitabilityScore?: number | null;
  impactScore?: number | null;
  feasibilityScore?: number | null;
  evaluationNotes?: string | null;
  status: StrategyProposalStatus;
  version: number;
  decidedBy?: string | null;
  decidedAt?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  decisions?: StrategyProposalDecisionItem[];
}

export interface SwotReportSummary {
  id: string;
  title: string;
  scope: 'COMPANY_WIDE' | 'PRODUCT';
  itemId?: string | null;
  period: string;
}

export const towsStrategyApi = {
  async listSwotReports(params?: {
    scope?: 'COMPANY_WIDE' | 'PRODUCT';
    itemId?: string;
    period?: string;
  }): Promise<SwotReportSummary[]> {
    const res = await apiClient.get<SwotReportSummary[]>('/strategy/swot/reports', {
      params,
    });
    return Array.isArray(res.data) ? res.data : [];
  },

  async listTowsMatrices(params?: {
    swotAnalysisId?: string;
  }): Promise<TowsMatrixItem[]> {
    const res = await apiClient.get<TowsMatrixItem[]>('/strategy/tows/matrices', {
      params,
    });
    return Array.isArray(res.data) ? res.data : [];
  },

  async createTowsMatrix(input: {
    swotAnalysisId: string;
    title?: string;
    notes?: string;
  }): Promise<TowsMatrixItem> {
    const res = await apiClient.post<TowsMatrixItem>('/strategy/tows/matrices', input);
    return res.data;
  },

  async generateRecommendationPreview(input: {
    swotAnalysisId: string;
    towsMatrixId?: string;
    confirmSourceDataSharing: boolean;
    confirmUploadDataSharing: boolean;
  }): Promise<StrategyRecommendationPreview> {
    const res = await apiClient.post<StrategyRecommendationPreview>(
      '/strategy/recommendations/preview',
      input,
    );
    return res.data;
  },

  async confirmRecommendationPreview(input: {
    previewToken: string;
    proposals: StrategyRecommendationDraft[];
  }): Promise<{ run: { id: string }; proposals: StrategyProposalItem[] }> {
    const res = await apiClient.post<{
      run: { id: string };
      proposals: StrategyProposalItem[];
    }>('/strategy/recommendations/confirm', input);
    return res.data;
  },

  async listProposals(params?: {
    swotAnalysisId?: string;
    status?: StrategyProposalStatus;
  }): Promise<StrategyProposalItem[]> {
    const res = await apiClient.get<StrategyProposalItem[]>('/strategy/proposals', {
      params,
    });
    return Array.isArray(res.data) ? res.data : [];
  },

  async getProposalDecisions(
    proposalId: string,
  ): Promise<StrategyProposalDecisionItem[]> {
    const res = await apiClient.get<StrategyProposalDecisionItem[]>(
      `/strategy/proposals/${proposalId}/decisions`,
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async evaluateProposal(
    proposalId: string,
    input: {
      expectedVersion: number;
      suitabilityScore: number;
      impactScore: number;
      feasibilityScore: number;
      evaluationNotes?: string;
    },
  ): Promise<StrategyProposalItem> {
    const res = await apiClient.patch<StrategyProposalItem>(
      `/strategy/proposals/${proposalId}/evaluate`,
      input,
    );
    return res.data;
  },

  async submitForReview(
    proposalId: string,
    input: { expectedVersion: number; comment?: string },
  ): Promise<StrategyProposalItem> {
    const res = await apiClient.post<StrategyProposalItem>(
      `/strategy/proposals/${proposalId}/submit-review`,
      input,
    );
    return res.data;
  },

  async decideProposal(
    proposalId: string,
    input: {
      expectedVersion: number;
      decision: 'ACCEPTED' | 'REJECTED';
      comment?: string;
    },
  ): Promise<StrategyProposalItem> {
    const res = await apiClient.post<StrategyProposalItem>(
      `/strategy/proposals/${proposalId}/decide`,
      input,
    );
    return res.data;
  },

  async reviseProposal(
    proposalId: string,
    input: {
      expectedVersion: number;
      title?: string;
      summary?: string;
      comment?: string;
    },
  ): Promise<StrategyProposalItem> {
    const res = await apiClient.post<StrategyProposalItem>(
      `/strategy/proposals/${proposalId}/revise`,
      input,
    );
    return res.data;
  },
};
